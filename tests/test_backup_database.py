"""Encrypted backup failure checks and an opt-in, synthetic database restore drill."""

from __future__ import annotations

import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

import pytest

spec = importlib.util.spec_from_file_location(
    "backup_database", Path(__file__).parents[1] / "scripts" / "backup_database.py"
)
assert spec and spec.loader
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


def test_requires_full_fingerprint(tmp_path: Path) -> None:
    with pytest.raises(ValueError):
        backup.backup_database("short-key-id", tmp_path / "backup")


def test_requires_explicit_connection(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.delenv("PGHOST", raising=False)
    with pytest.raises(ValueError):
        backup.backup_database("A" * 40, tmp_path / "backup")


def test_failed_encryption_leaves_no_success_artifact(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    # Real dump bytes, intentionally unavailable recipient; synthetic tools only.
    monkeypatch.setenv("PGHOST", "localhost")
    monkeypatch.setenv("PGDATABASE", "synthetic")
    monkeypatch.setenv("PGUSER", "synthetic")
    tools = tmp_path / "bin"
    tools.mkdir()
    for name, text in {
        "pg_dump": "#!/bin/sh\nprintf synthetic\n",
        "gpg": "#!/bin/sh\ncat >/dev/null\nexit 1\n",
    }.items():
        path = tools / name
        path.write_text(text)
        path.chmod(0o700)
    monkeypatch.setenv("PATH", str(tools) + os.pathsep + os.environ["PATH"])
    output = tmp_path / "backups"
    with pytest.raises(RuntimeError):
        backup.backup_database("A" * 40, output)
    assert list(output.iterdir()) == []


@pytest.mark.skipif(
    os.environ.get("PIXEL_BACKUP_DRILL") != "1",
    reason="Requires an explicitly disposable database, pg_dump, pg_restore and GPG.",
)
def test_encrypted_backup_restores_synthetic_database(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Never set PIXEL_BACKUP_DRILL for a production database."""
    if os.environ.get("PGHOST") not in ("localhost", "127.0.0.1") and not os.environ.get("PGHOST", "").startswith("/tmp/"):
        pytest.fail("Restore drill is restricted to local disposable PostgreSQL.")
    if not all(shutil.which(tool) for tool in ("pg_dump", "pg_restore", "psql", "gpg")):
        pytest.fail("Missing tools for restore drill.")
    home = tmp_path / "gnupg"
    home.mkdir(mode=0o700)
    monkeypatch.setenv("GNUPGHOME", str(home))
    subprocess.run(
        ["gpg", "--batch", "--pinentry-mode", "loopback", "--passphrase", "",
         "--quick-generate-key", "Synthetic Backup Drill <drill@example.invalid>",
         "rsa2048", "encr", "1d"],
        check=True, capture_output=True,
    )
    listed = subprocess.run(
        ["gpg", "--batch", "--with-colons", "--list-keys"],
        check=True, text=True, capture_output=True,
    ).stdout
    fingerprint = next(line.split(":")[9] for line in listed.splitlines() if line.startswith("fpr:"))
    encrypted = backup.backup_database(fingerprint, tmp_path / "backups")
    assert encrypted.stat().st_size > 0
    assert not any(encrypted.parent.glob("*.dump"))
    metadata = json.loads(encrypted.with_suffix(".json").read_text())
    assert metadata["session_tokens_excluded"] is True

    target = "pixel_restore_" + uuid4().hex
    def sql(query: str, database: str | None = None) -> str:
        args = ["psql", "-v", "ON_ERROR_STOP=1", "-At"]
        if database:
            args += ["-d", database]
        return subprocess.run(args + ["-c", query], check=True, text=True, capture_output=True).stdout.strip()

    source_summary = sql("""
      SELECT jsonb_build_object(
        'transactions', (SELECT count(*) FROM public.transactions),
        'total', (SELECT coalesce(sum(original_amount),0)::text FROM public.transactions),
        'ledgers', (SELECT count(*) FROM public.ledgers),
        'users', (SELECT count(*) FROM auth.users),
        'categories', (SELECT count(*) FROM public.categories),
        'budgets', (SELECT count(*) FROM public.category_budgets)
      )::text;
    """)
    sql(f'CREATE DATABASE "{target}"')
    try:
        sql("DROP SCHEMA public CASCADE", target)
        decrypted = subprocess.Popen(
            ["gpg", "--batch", "--decrypt", str(encrypted)], stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
        assert decrypted.stdout is not None
        restored = subprocess.run(
            ["pg_restore", "--exit-on-error", "--no-owner", "-d", target],
            stdin=decrypted.stdout, capture_output=True,
        )
        decrypted.stdout.close()
        assert decrypted.wait() == 0
        assert restored.returncode == 0, restored.stderr.decode()
        summary_query = """
          SELECT jsonb_build_object(
            'transactions', (SELECT count(*) FROM public.transactions),
            'total', (SELECT coalesce(sum(original_amount),0)::text FROM public.transactions),
            'ledgers', (SELECT count(*) FROM public.ledgers),
            'users', (SELECT count(*) FROM auth.users),
            'categories', (SELECT count(*) FROM public.categories),
            'budgets', (SELECT count(*) FROM public.category_budgets)
          )::text;
        """
        assert json.loads(sql(summary_query, target)) == json.loads(source_summary)
        assert sql("SELECT relrowsecurity FROM pg_class WHERE oid='public.transactions'::regclass", target) == "t"
        assert sql("SELECT has_function_privilege('anon','public.handle_new_user()','execute')", target) == "f"
    finally:
        sql(f'DROP DATABASE "{target}" WITH (FORCE)')
        subprocess.run(["gpgconf", "--kill", "gpg-agent"], check=False, capture_output=True)
