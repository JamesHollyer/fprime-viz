#!/bin/sh
# Prints every FPP file needed to analyse this deployment:
# the F Prime framework (with this project's config override) plus the project itself.
# usage: files.sh [project-dir]   (defaults to the directory of this script)
here="$(cd "$(dirname "$0")" && pwd)"
proj="${1:-$here}"
fprime="${FPRIME_ROOT:-$here/../../upstream/fprime}"
( cd "$fprime" && find Fpp Fw Svc Drv Os Utils CFDP default/config cmake/platform/unix/Platform -name '*.fpp' \
    | grep -vi '/test/\|/ut/\|Tester\|/docs/' \
    | grep -Ev '/(AcConstants|CdhCoreConfig)\.fpp$' \
    | sed "s|^|$fprime/|" )
find "$proj" -name '*.fpp' -not -path '*/build-*'
