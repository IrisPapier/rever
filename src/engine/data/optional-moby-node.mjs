// SPDX-License-Identifier: AGPL-3.0-only
import {readFile} from 'node:fs/promises';

// Only the absence of the optional payload is recoverable. Corrupt or
// unreadable packs must still fail the calling loader's integrity checks.
export async function readOptionalMoby(url) {
  try {
    return await readFile(url);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
