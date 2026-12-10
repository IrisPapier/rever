#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
cd -- "$(dirname -- "$0")" || exit 1
./runtime/node/node runtime-candidate/launch.mjs --diagnostics
status=$?
printf '\nPress Return to close this window.\n'
read -r unused
exit "$status"
