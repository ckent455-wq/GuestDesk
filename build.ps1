$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$version=(Get-Content GuestDesk/package.json -Raw | ConvertFrom-Json).version
$node='node-v24.24.0-win-x64'
$file=Join-Path $env:TEMP 'gd-node-v24.24.0.zip'
if(!(Test-Path $file)){Invoke-WebRequest -Uri "https://nodejs.org/dist/v24.24.0/$node.zip" -OutFile $file}
if((Get-FileHash $file).Hash -ne '97CDE0E6F2BFC44422CDB37EA507CA06F257B8BD70852EE532D44684E46561FC'){throw 'Invalid Node runtime checksum'}
$stage=Join-Path $env:TEMP ("GuestDesk-build-"+[guid]::NewGuid())
New-Item -ItemType Directory -Path "$stage/runtime","$stage/GuestDesk" | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($file)
try{foreach($item in 'node.exe','LICENSE'){[IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("$node/$item"),"$stage/runtime/$item")}}finally{$archive.Dispose()}
Copy-Item 'Start GuestDesk.cmd',README.md -Destination $stage
Get-ChildItem GuestDesk -File | Where-Object {$_.Extension -in '.js','.html','.css','.jpg','.png','.csv','.txt','.json' -or $_.Name -eq 'server.cjs'} | Where-Object {$_.Name -notmatch '^(calendar-preview|housekeeping|overview|inbox|import-preview|guest-mobile)\.png$'} | Copy-Item -Destination "$stage/GuestDesk"
New-Item -ItemType Directory -Path dist -Force | Out-Null
$zip=Join-Path $PSScriptRoot "dist/GuestDesk-v$version-Windows-x64.zip"
Compress-Archive -Path "$stage/*" -DestinationPath $zip -Force
(Get-FileHash $zip).Hash.ToLower()+'  '+[IO.Path]::GetFileName($zip)|Set-Content -Encoding ascii "$zip.sha256"
Write-Output $stage
