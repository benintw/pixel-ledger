"""Install an explicitly selected public encryption key on an ephemeral CI runner."""

from __future__ import annotations

import os
import re
import subprocess
from pathlib import Path


def install_public_key() -> None:
    """Reject private key material and select the exact expected fingerprint."""
    armor = os.environ.get("BACKUP_GPG_PUBLIC_KEY", "").strip()
    fingerprint = os.environ.get("BACKUP_GPG_FINGERPRINT", "").strip().upper()
    runner_temp = os.environ.get("RUNNER_TEMP", "")
    if not runner_temp or not re.fullmatch(r"[A-F0-9]{40,64}", fingerprint):
        raise ValueError("Missing runner directory or full public-key fingerprint.")
    if not armor.startswith("-----BEGIN PGP PUBLIC KEY BLOCK-----") or "PRIVATE KEY" in armor:
        raise ValueError("Provide only the armored backup public key, never a private key.")
    home = Path(runner_temp) / "pixel-backup-gnupg"
    home.mkdir(mode=0o700, parents=False, exist_ok=True)
    home.chmod(0o700)
    env = {**os.environ, "GNUPGHOME": str(home)}
    subprocess.run(
        ["gpg", "--batch", "--import"], input=armor, text=True,
        capture_output=True, check=True, env=env,
    )
    result = subprocess.run(
        ["gpg", "--batch", "--with-colons", "--list-keys"], text=True,
        capture_output=True, check=True, env=env,
    )
    fingerprints = {
        line.split(":")[9].upper()
        for line in result.stdout.splitlines()
        if line.startswith("fpr:")
    }
    if fingerprint not in fingerprints:
        raise ValueError("Public key fingerprint does not match the selected recipient.")
    # GITHUB_ENV is a runner-provided file; no key material or credentials enter it.
    with Path(os.environ["GITHUB_ENV"]).open("a", encoding="utf-8") as file:
        file.write(f"GNUPGHOME={home}\n")


def main() -> None:
    """Report only generic setup errors, without printing keys or addresses."""
    try:
        install_public_key()
    except (OSError, ValueError, subprocess.CalledProcessError):
        raise SystemExit("Public backup key setup failed. Verify the key and fingerprint.")
    print("Public backup encryption key verified; no private key installed.")


if __name__ == "__main__":
    main()
