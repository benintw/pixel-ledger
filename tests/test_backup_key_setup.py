"""Validate key setup before allowing backup runners to use a selected recipient."""

from __future__ import annotations

import importlib.util
import os
import subprocess
from pathlib import Path

import pytest

spec = importlib.util.spec_from_file_location(
    "install_backup_key", Path(__file__).parents[1] / "scripts/install_backup_key.py"
)
assert spec and spec.loader
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def test_rejects_private_key_before_invoking_gpg(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("RUNNER_TEMP", str(tmp_path))
    monkeypatch.setenv("BACKUP_GPG_FINGERPRINT", "A" * 40)
    monkeypatch.setenv("BACKUP_GPG_PUBLIC_KEY", "-----BEGIN PGP PRIVATE KEY BLOCK-----")
    def never_run(*args: object, **kwargs: object) -> None:
        pytest.fail("Must not invoke gpg for private key input.")
    monkeypatch.setattr(subprocess, "run", never_run)
    with pytest.raises(ValueError):
        module.install_public_key()


def test_rejects_missing_full_fingerprint(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("RUNNER_TEMP", str(tmp_path))
    monkeypatch.setenv("BACKUP_GPG_FINGERPRINT", "short")
    with pytest.raises(ValueError):
        module.install_public_key()


@pytest.mark.skipif(
    os.environ.get("PIXEL_BACKUP_DRILL") != "1",
    reason="Requires an explicitly disposable CI runner with a working GPG agent.",
)
def test_accepts_only_matching_public_recipient(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Use a disposable synthetic key, never any production private key."""
    source = tmp_path / "source-keyring"
    source.mkdir(mode=0o700)
    env = {**os.environ, "GNUPGHOME": str(source)}
    subprocess.run(
        ["gpg", "--batch", "--pinentry-mode", "loopback", "--passphrase", "",
         "--quick-generate-key", "Synthetic Setup Check <fixture@example.invalid>",
         "rsa2048", "encr", "1d"],
        env=env, capture_output=True, check=True,
    )
    try:
        listing = subprocess.run(
            ["gpg", "--batch", "--with-colons", "--list-keys"],
            env=env, capture_output=True, text=True, check=True,
        ).stdout
        fingerprint = next(line.split(":")[9] for line in listing.splitlines() if line.startswith("fpr:"))
        armor = subprocess.run(
            ["gpg", "--batch", "--armor", "--export", fingerprint],
            env=env, capture_output=True, text=True, check=True,
        ).stdout
        monkeypatch.setenv("RUNNER_TEMP", str(tmp_path))
        monkeypatch.setenv("GITHUB_ENV", str(tmp_path / "github-env"))
        monkeypatch.setenv("BACKUP_GPG_PUBLIC_KEY", armor)
        monkeypatch.setenv("BACKUP_GPG_FINGERPRINT", "A" * 40)
        with pytest.raises(ValueError):
            module.install_public_key()
        assert not (tmp_path / "github-env").exists()
        monkeypatch.setenv("BACKUP_GPG_FINGERPRINT", fingerprint)
        module.install_public_key()
        assert (tmp_path / "github-env").read_text().startswith("GNUPGHOME=")
        result = subprocess.run(
            ["gpg", "--batch", "--list-secret-keys", "--with-colons"],
            env={**env, "GNUPGHOME": str(tmp_path / "pixel-backup-gnupg")},
            capture_output=True, text=True, check=True,
        )
        assert "sec:" not in result.stdout
    finally:
        subprocess.run(["gpgconf", "--kill", "gpg-agent"], env=env, capture_output=True)
