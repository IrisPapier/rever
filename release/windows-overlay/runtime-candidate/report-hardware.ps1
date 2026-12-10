# SPDX-License-Identifier: AGPL-3.0-only
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
$names = @(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name)
[pscustomobject]@{
  name = $os.Caption
  version = $os.Version
  build = $os.BuildNumber
  graphics = $names
} | ConvertTo-Json -Compress
