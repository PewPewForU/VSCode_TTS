# Source build alternative to the downloadable setup app. Never called by VS Code.
[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$installer=& "$PSScriptRoot\windows\build.ps1"
Start-Process -FilePath $installer -Wait
