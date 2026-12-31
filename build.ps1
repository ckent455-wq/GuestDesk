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
Copy-Item 'Start GuestDesk.cmd',README.md,HOTEL-REVIEW.md -Destination $stage
Get-ChildItem GuestDesk -File | Where-Object {$_.Extension -in '.js','.html','.css','.jpg','.png','.csv','.txt','.json','.pem' -or $_.Name -in 'server.cjs','updater.cjs','weekly.cjs','directory.cjs','gmail.cjs','gmail-calendar.cjs','vault.cjs','staff.cjs','employees.cjs','ledger.cjs'} | Where-Object {$_.Name -notmatch '^(calendar-preview|housekeeping|overview|inbox|import-preview|guest-mobile)\.png$'} | Copy-Item -Destination "$stage/GuestDesk"
New-Item -ItemType Directory -Path dist -Force | Out-Null
# Use npm from the verified Node archive and the committed dependency lock.
$tools=Join-Path $env:TEMP ("GuestDesk-npm-"+[guid]::NewGuid())
New-Item -ItemType Directory -Path $tools | Out-Null
tar.exe -xf $file -C $tools --strip-components 1 "$node/node_modules/npm"
if($LASTEXITCODE){throw 'Unable to extract build tools'}
& "$stage/runtime/node.exe" "$tools/node_modules/npm/bin/npm-cli.js" ci --prefix "$stage/GuestDesk" --ignore-scripts --omit=dev --no-audit --no-fund --loglevel=error | Out-Host
if($LASTEXITCODE){throw 'Mail dependency installation failed'}

$compiler=Join-Path $env:windir 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$src=Join-Path $env:TEMP ("GuestDesk-"+[guid]::NewGuid()+".cs")
(Get-Content Launcher.cs -Raw).Replace('BUILD_VERSION',$version)|Set-Content -Encoding UTF8 $src
$compilerArgs=@('/nologo','/target:exe','/platform:x64','/optimize+','/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:Microsoft.CSharp.dll')
& $compiler @compilerArgs "/out:$stage/GuestDesk.exe" $src
if($LASTEXITCODE){throw 'Launcher build failed'}
$zip=Join-Path $PSScriptRoot "dist/GuestDesk-v$version-Windows-x64.zip"
Compress-Archive -Path "$stage/*" -DestinationPath $zip -Force
(Get-FileHash $zip).Hash.ToLower()+'  '+[IO.Path]::GetFileName($zip)|Set-Content -Encoding ascii "$zip.sha256"
Write-Output $stage

$setup=Join-Path $PSScriptRoot "dist/GuestDesk-Setup-v$version-Windows-x64.exe"
& $compiler @compilerArgs "/resource:$zip,GuestDesk.zip" "/out:$setup" $src
if($LASTEXITCODE){throw 'Setup build failed'}
(Get-FileHash $setup).Hash.ToLower()+'  '+[IO.Path]::GetFileName($setup)|Set-Content -Encoding ascii "$setup.sha256"
