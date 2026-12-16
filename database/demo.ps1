param([ValidateSet("Seed","Start","Access","Check","Test")][string]$Action="Seed")
$ErrorActionPreference="Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
if ((Get-Content supabase/config.toml -Raw) -notmatch '(?m)^project_id = "sbo-foundation-local"') { throw 'Progetto non valido' }
$dir=Join-Path $env:LOCALAPPDATA 'SBO-Review-21'
$null=New-Item -ItemType Directory -Force -Path $dir
$path=Join-Path $dir 'access.dpapi'
if ($Action -eq "Access") {
 if ([Console]::IsOutputRedirected) { throw 'Aprire un terminale privato' }
 [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
 $Host.UI.RawUI.WindowTitle="SBO 3.0 - Daniele - Accessi privati"
}
if ($Action -ne "Access") {
 $engine=docker context inspect --format '{{.Endpoints.docker.Host}}'
 if($LASTEXITCODE -or $env:DOCKER_HOST -or $engine -notmatch '^npipe:/{4}\./pipe/(docker_engine|dockerDesktopLinuxEngine)$'){ throw 'Docker Desktop locale richiesto' }
 foreach($port in 58421,58422,58424){
  $listeners=@(Get-NetTCPConnection -LocalPort $port -State Listen)
  if(!$listeners.Count -or ($listeners | Where-Object { ![Net.IPAddress]::IsLoopback([Net.IPAddress]::Parse($_.LocalAddress)) })){throw 'Stack non isolato'}
 }
 $cli=(Get-Command supabase -ErrorAction SilentlyContinue | Select-Object -First 1).Source
 if(!$cli){$cli=(Get-ChildItem "$env:LOCALAPPDATA/npm-cache/_npx/*/node_modules/@supabase/cli-windows-x64/bin/supabase.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName}
 if(!$cli){throw 'CLI locale non disponibile'}
 $ErrorActionPreference="Continue"
 $local=& $cli status -o json 2>$null | ConvertFrom-Json
 $ErrorActionPreference="Stop"
 if($local.API_URL -ne "http://127.0.0.1:58421" -or !$local.SERVICE_ROLE_KEY){throw 'Stack inatteso'}
 $env:SBO_SUPABASE_URL=$local.API_URL
 $env:SBO_GOOGLE_ENABLED="false"
 $env:SBO_MAIL_ENABLED="false"
 $env:SBO_MAIL_AUTOMATIC_ENABLED="false"
 $env:SBO_ANON_KEY=$local.ANON_KEY
 $env:SBO_SERVICE_KEY=$local.SERVICE_ROLE_KEY
}
try {
 if($Action -eq "Start"){
  if(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue){throw 'Porta occupata'}
  $process=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @("node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3000") -WindowStyle Hidden -PassThru
  $ready=$false
  for($n=0;$n -lt 45 -and !$process.HasExited;$n++){
   Start-Sleep -Milliseconds 750
   $listener=Get-NetTCPConnection -State Listen -LocalPort 3000 -OwningProcess $process.Id -ErrorAction SilentlyContinue
   if($listener -and $listener.LocalAddress -eq '127.0.0.1'){$ready=$true;break}
  }
  if(!$ready){throw 'Avvio fallito'}
  Write-Output "SBO 3.0 attivo sul solo loopback. PID $($process.Id)"
  return
 }
 if($Action -eq "Test"){
  node database/http.mjs --browser
  if($LASTEXITCODE){throw 'HTTP/browser'}
  node database/auth-limit.mjs
  if($LASTEXITCODE){throw 'Auth'}
  return
 }
 if(!(Test-Path -LiteralPath $path)){
  if($Action -ne "Seed"){throw 'Prima eseguire Seed'}
  $bytes=New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secure=ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
  ConvertFrom-SecureString $secure | Out-File -LiteralPath $path -NoClobber -Encoding ascii
 }
 $secret=Get-Content -LiteralPath $path | ConvertTo-SecureString
 $env:SBO_REVIEW_SEED=[Net.NetworkCredential]::new('',$secret).Password
 node database/demo.mjs $Action
 if($LASTEXITCODE){throw 'Verifica demo non riuscita'}
 if($Action -eq "Access"){Get-Date -Format o | Set-Content -LiteralPath (Join-Path $dir 'access-ready')}
} finally {
 Remove-Item Env:SBO_REVIEW_SEED,Env:SBO_ANON_KEY,Env:SBO_SERVICE_KEY -ErrorAction SilentlyContinue
}
