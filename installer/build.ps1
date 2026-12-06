param([string]$PackedApp = '', [string]$Destination = '')

$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot -Parent
$version = (Get-Content (Join-Path $project 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'The installer requires a numeric major.minor.patch version' }
if (!$Destination) { $Destination = Join-Path $project 'release' }
if (!$PackedApp) {
    Push-Location $project
    try {
        & node node_modules/electron-builder/cli.js --dir --win --x64
        if ($LASTEXITCODE -ne 0) { throw 'Electron packaging failed' }
    } finally { Pop-Location }
    $PackedApp = Join-Path $project 'release\win-unpacked'
}
$PackedApp = (Resolve-Path -LiteralPath $PackedApp).Path
if (!(Test-Path -LiteralPath (Join-Path $PackedApp 'Pip.exe'))) { throw 'Pip.exe is missing from the packaged app' }
$tempBuild = (New-Item -ItemType Directory -Force -Path (Join-Path $Destination 'setup-build')).FullName
$zip = Join-Path $tempBuild 'PipPayload.zip'
$uninstaller = Join-Path $tempBuild 'PipUninstall.exe'
$setup = Join-Path (Split-Path $tempBuild -Parent) "Pip-Setup-$version-x64.exe"
$source = Join-Path $PSScriptRoot 'Setup.cs'
$versionSource = Join-Path $tempBuild 'SetupVersion.cs'
Set-Content -LiteralPath $versionSource -Encoding ASCII -Value @"
static class SetupVersion
{
    public const string Product = "$version";
    public const string Assembly = "$version.0";
}
"@
$icon = Join-Path $project 'ui\pip.ico'
$csc = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$common = @('/nologo','/target:winexe','/platform:x64','/optimize+','/reference:System.IO.Compression.dll',
    '/reference:System.IO.Compression.FileSystem.dll','/reference:Microsoft.CSharp.dll',"/win32icon:$icon")

Copy-Item -LiteralPath $icon -Destination (Join-Path $PackedApp 'pip.ico') -Force
Compress-Archive -Path (Join-Path $PackedApp '*') -DestinationPath $zip -CompressionLevel Optimal -Force
& $csc @common /define:UNINSTALL "/out:$uninstaller" $source $versionSource
if ($LASTEXITCODE -ne 0) { throw 'Pip uninstaller compilation failed' }
& $csc @common "/out:$setup" "/resource:$zip,PipPayload.zip" "/resource:$uninstaller,PipUninstall.exe" $source $versionSource
if ($LASTEXITCODE -ne 0) { throw 'Pip installer compilation failed' }
Get-Item -LiteralPath $setup
