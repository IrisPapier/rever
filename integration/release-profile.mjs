// SPDX-License-Identifier: AGPL-3.0-only
// The receipt pins the strategy. The live service must advertise the same build,
// package profile and primary model before the host forwards any workbench request.
export function matchesRelease(lock, capabilities) {
  return capabilities?.build === lock.build &&
    capabilities.releaseProfile === lock.releaseProfile &&
    capabilities.version === lock.api &&
    capabilities.model?.id === lock.modelId &&
    capabilities.model.revision === lock.modelRevision &&
    capabilities.model.runtime === lock.modelRuntime &&
    (lock.modelRuntime !== 'llama.cpp' || capabilities.model.sha256 === lock.modelSHA256);
}
