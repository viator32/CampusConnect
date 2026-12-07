#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 ]] || { echo 'Usage: verify-release-manifest.sh IMAGES_ENV' >&2; exit 2; }
# A manifest is data, never shell-sourced. Restrict exact repositories to
# prevent accidental pulls from another account, and require immutable digests.
python3 - "$1" <<'PY'
import re
import sys
from pathlib import Path

expected = {
    "CAMPUS_POSTGRES_IMAGE": r"(?:docker\.io/library/|library/)?postgres",
    **{f"CAMPUS_{role.upper()}_IMAGE": re.escape(f"ghcr.io/viator32/campusconnect-{role}")
       for role in ("minio", "backend", "web")},
}
try:
    file = Path(sys.argv[1])
    if not file.is_file() or file.stat().st_size > 2048:
        raise ValueError("invalid file")
    seen = set()
    for line in file.read_text(encoding="ascii").splitlines():
        key, value = line.split("=", 1)
        if key in seen or key not in expected or not re.fullmatch(expected[key] + r"@sha256:[a-f0-9]{64}", value):
            raise ValueError("invalid image reference")
        seen.add(key)
    if seen != set(expected):
        raise ValueError("missing image references")
except (ValueError, OSError):
    raise SystemExit("Invalid release manifest. Use an unmodified verified GitHub Actions artifact.")
print("Release manifest has all four expected digest-pinned images.")
PY
