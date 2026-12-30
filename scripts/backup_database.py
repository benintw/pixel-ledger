"""Create an encrypted logical backup. Connection credentials use libpq env vars.

Requires PostgreSQL 17+ pg_dump and GnuPG. Never uploads data or stores plaintext.
Usage: python scripts/backup_database.py --recipient FULL_GPG_FINGERPRINT --output DIR
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path

SCHEMAS = ("public", "private", "auth", "storage", "supabase_migrations")


def backup_database(recipient: str, output: Path) -> Path:
    """Dump an existing database through GPG, publishing only after both succeed."""
    if not re.fullmatch(r"[A-Fa-f0-9]{40,64}", recipient):
        raise ValueError("Use the full fingerprint of your backup public key.")
    if not all(os.environ.get(key) for key in ("PGHOST", "PGDATABASE", "PGUSER")):
        raise ValueError("Set PGHOST, PGDATABASE and PGUSER; use PGPASSFILE for credentials.")
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    destination = output / f"pixel-ledger-{timestamp}.dump.gpg"
    fd, temporary = tempfile.mkstemp(prefix=".incomplete-", dir=output)
    os.close(fd)
    dump_args = ["pg_dump", "--format=custom", "--no-owner"]
    for schema in SCHEMAS:
        dump_args.append(f"--schema={schema}")
    # Restore requires fresh sign-in, rather than replaying active session tokens.
    dump_args += [
        "--exclude-table-data=auth.sessions",
        "--exclude-table-data=auth.refresh_tokens",
        "--exclude-table-data=auth.one_time_tokens",
    ]
    try:
        with tempfile.TemporaryFile() as dump_errors, tempfile.TemporaryFile() as gpg_errors:
            dump = subprocess.Popen(dump_args, stdout=subprocess.PIPE, stderr=dump_errors)
            assert dump.stdout is not None
            try:
                encrypted = subprocess.run(
                    ["gpg", "--batch", "--yes", "--trust-model", "always",
                     "--encrypt", "--recipient", recipient, "--output", temporary],
                    stdin=dump.stdout, stdout=subprocess.DEVNULL, stderr=gpg_errors,
                    check=False,
                )
            finally:
                dump.stdout.close()
                dump_status = dump.wait()
            if dump_status or encrypted.returncode:
                # Do not print connection strings, addresses, usernames, or provider errors.
                raise RuntimeError("Backup failed; verify pg_dump version, connection and GPG key.")
        os.replace(temporary, destination)
        digest = hashlib.sha256()
        with destination.open("rb") as source:
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                digest.update(chunk)
        manifest = {
            "created_at": datetime.now(timezone.utc).isoformat(),
            "encrypted_file": destination.name,
            "sha256": digest.hexdigest(),
            "bytes": destination.stat().st_size,
            "schemas": SCHEMAS,
            "session_tokens_excluded": True,
        }
        manifest_path = destination.with_suffix(".json")
        with manifest_path.open("x", encoding="utf-8") as file:
            json.dump(manifest, file, ensure_ascii=False, indent=2)
        manifest_path.chmod(0o600)
        return destination
    finally:
        Path(temporary).unlink(missing_ok=True)


def main() -> None:
    """Parse options without accepting credentials on the command line."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recipient", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        path = backup_database(args.recipient, args.output)
    except (OSError, ValueError, RuntimeError):
        parser.exit(1, "Backup failed. Check local tools, environment and public key. No complete backup was reported.\n")
    print(f"Encrypted backup created: {path}")


if __name__ == "__main__":
    main()
