#!/usr/bin/env python3
"""Sign or verify a Grayjay plugin script + config pair.

Usage:
  sign-plugin.py --key /path/to/private.pem [--bump] Script.js Config.json
  sign-plugin.py --verify Script.js Config.json

Signature format: SHA512withRSA, base64 (same as DuoplayConfig.json /
UnifiedConfig.json in this repo). The private key is never stored in the
repo; pass its path explicitly. --verify needs only the public key from
the config, so it is safe to run in CI without any secrets.
"""
import argparse
import base64
import json
import pathlib
import subprocess
import sys
import tempfile


def public_key_b64(key_path: str) -> str:
    der = subprocess.run(
        ["openssl", "rsa", "-pubout", "-outform", "DER", "-in", key_path],
        capture_output=True, check=True,
    ).stdout
    pem = subprocess.run(
        ["openssl", "pkey", "-pubin", "-inform", "DER", "-outform", "PEM"],
        input=der, capture_output=True, check=True,
    ).stdout.decode()
    return "".join(
        line.strip()
        for line in pem.splitlines()
        if line.strip() and "BEGIN" not in line and "END" not in line
    )


def verify(script: pathlib.Path, cfg: dict) -> int:
    pub_b64 = cfg.get("scriptPublicKey") or ""
    sig_b64 = cfg.get("scriptSignature") or ""
    if not pub_b64 or not sig_b64:
        print(f"FAIL {script.name}: missing signature/public key in config")
        return 1
    pem_text = (
        "-----BEGIN PUBLIC KEY-----\n"
        + "\n".join(pub_b64[i:i + 64] for i in range(0, len(pub_b64), 64))
        + "\n-----END PUBLIC KEY-----\n"
    )
    with tempfile.TemporaryDirectory() as tmp:
        pub_path = pathlib.Path(tmp) / "pub.pem"
        sig_path = pathlib.Path(tmp) / "sig.bin"
        pub_path.write_text(pem_text, encoding="utf-8")
        sig_path.write_bytes(base64.b64decode(sig_b64))
        result = subprocess.run(
            ["openssl", "dgst", "-sha512", "-verify", str(pub_path),
             "-signature", str(sig_path), str(script)],
            capture_output=True, text=True,
        )
    ok = result.returncode == 0 and "Verified OK" in result.stdout
    print(f"{'PASS' if ok else 'FAIL'} {script.name}: signature "
          f"{'valid' if ok else 'INVALID'}")
    return 0 if ok else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("script", help="Path to plugin script (.js)")
    parser.add_argument("config", help="Path to plugin config (.json)")
    parser.add_argument("--key", help="Path to RSA private key (for signing)")
    parser.add_argument("--bump", action="store_true",
                        help="Increment config version when signing")
    parser.add_argument("--verify", action="store_true",
                        help="Only verify signature with public key from config")
    args = parser.parse_args()

    script = pathlib.Path(args.script)
    config_path = pathlib.Path(args.config)
    cfg = json.loads(config_path.read_text(encoding="utf-8"))

    if args.verify:
        return verify(script, cfg)

    if not args.key:
        parser.error("--key is required for signing (or use --verify)")

    sig = subprocess.run(
        ["openssl", "dgst", "-sha512", "-sign", args.key, str(script)],
        capture_output=True, check=True,
    ).stdout
    cfg["scriptSignature"] = base64.b64encode(sig).decode()
    cfg["scriptPublicKey"] = public_key_b64(args.key)
    if args.bump:
        cfg["version"] = int(cfg.get("version", 1)) + 1
    config_path.write_text(
        json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"signed {script.name} -> {config_path.name} "
          f"(version {cfg.get('version')})")
    return verify(script, cfg)


if __name__ == "__main__":
    sys.exit(main())
