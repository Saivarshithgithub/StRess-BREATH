#!/usr/bin/env bash
# Extracts Chromium's missing shared libraries into ./.cache/system-libs WITHOUT
# sudo, apt install, or any system-wide change. Only needed on minimal Linux
# hosts where Chromium fails to launch with errors such as:
#   "libnspr4.so: cannot open shared object file"
#
# Usage: npm run e2e:setup-libs
# The libraries are picked up automatically by playwright.config.ts.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE="$ROOT/.cache/system-libs"
DEBS="$BASE/debs"
ROOTFS="$BASE/root"
LIBDIR="$BASE/lib"

mkdir -p "$DEBS" "$ROOTFS" "$LIBDIR"

if ! command -v apt-get >/dev/null 2>&1 || ! command -v dpkg-deb >/dev/null 2>&1; then
  echo "This helper needs apt-get and dpkg-deb (Debian/Ubuntu). Skipping." >&2
  exit 0
fi

# Download (not install) the runtime packages Chromium links against.
(
  cd "$DEBS"
  apt-get download libnspr4 libnss3 libasound2t64
)

for deb in "$DEBS"/*.deb; do
  dpkg-deb -x "$deb" "$ROOTFS"
done

# Flatten into a single directory so LD_LIBRARY_PATH is a single entry.
find "$ROOTFS" -name '*.so*' \( -type f -o -type l \) -exec cp -a {} "$LIBDIR/" \;

echo "Local Chromium libraries ready in $LIBDIR"
echo "playwright.config.ts will add them to LD_LIBRARY_PATH automatically."
