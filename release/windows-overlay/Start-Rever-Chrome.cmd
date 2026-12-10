@echo off
@rem SPDX-License-Identifier: AGPL-3.0-only
setlocal
cd /d "%~dp0"
"%~dp0runtime\node\node.exe" "%~dp0runtime-candidate\launch.mjs" --chrome
if errorlevel 1 pause
