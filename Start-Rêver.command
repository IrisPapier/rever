#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
cd -- "$(dirname -- "$0")" || exit 1
./runtime/node/node runtime-candidate/launch.mjs
status=$?
if [ "$status" -ne 0 ]; then
  printf '\nPress Return to close this window.\n'
  read -r unused
fi
exit "$status"
