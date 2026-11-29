#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Recompile the Heard switch firmware and copy the .hex into public/firmware/.
#
# Needs arduino-cli (brew install arduino-cli). Build output goes to a temp dir.
# The arduino:avr 1.8.8 toolchain for macOS is Intel-only. On Apple Silicon
# without Rosetta, this script compiles inside a Linux arm64 Docker container
# instead (Docker must be running). Set HEARD_BUILD_DOCKER=1 to force that.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SKETCH="$ROOT/firmware/heard-switch"
FQBN="arduino:avr:uno"
CORE="arduino:avr@1.8.8"
CLI_VERSION="1.6.0"
OUT="$(mktemp -d "${TMPDIR:-/tmp}/heard-switch-build.XXXXXX")"
trap 'rm -rf "$OUT"' EXIT

use_docker="${HEARD_BUILD_DOCKER:-0}"
if [[ "$use_docker" != "1" && "$(uname -s)" == "Darwin" && "$(uname -m)" == "arm64" ]]; then
  if ! arch -x86_64 /usr/bin/true 2>/dev/null; then
    echo "Apple Silicon without Rosetta: compiling in Docker."
    use_docker=1
  fi
fi

if [[ "$use_docker" == "1" ]]; then
  docker run --rm \
    -v "$SKETCH:/src/heard-switch:ro" \
    -v "$OUT:/out" \
    debian:bookworm-slim bash -c "
      set -e
      apt-get update -qq >/dev/null
      apt-get install -y -qq curl ca-certificates >/dev/null
      curl -fsSL https://downloads.arduino.cc/arduino-cli/arduino-cli_${CLI_VERSION}_Linux_ARM64.tar.gz \
        | tar -xz -C /usr/local/bin arduino-cli
      arduino-cli core update-index >/dev/null
      arduino-cli core install $CORE
      arduino-cli compile --fqbn $FQBN --warnings all --output-dir /out /src/heard-switch
    "
else
  arduino-cli core update-index
  arduino-cli core install "$CORE"
  arduino-cli compile --fqbn "$FQBN" --warnings all --output-dir "$OUT" "$SKETCH"
fi

mkdir -p "$ROOT/public/firmware"
cp "$OUT/heard-switch.ino.hex" "$ROOT/public/firmware/heard-switch.hex"
echo "Wrote public/firmware/heard-switch.hex"
