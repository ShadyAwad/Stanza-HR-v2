param([Parameter(Mandatory)][string]$OutputDirectory,[string]$ModelVolume='stanza-report-qwen3-1a773722',[string]$OpenSslBinary='openssl',[switch]$VerifiedAnswers,[switch]$RateLimitAware)
$ErrorActionPreference='Stop'
if($RateLimitAware){$VerifiedAnswers=$true;$env:STANZA_EVAL_BUDGET='1'}
if($VerifiedAnswers){
 $free=(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory
 if(!$free -or $free -lt 8388608){throw 'Insufficient available RAM to start the guarded fixture'}
 $env:STANZA_EVAL_MODE='guarded'
 $env:STANZA_EVAL_PROFILE='interactive'
}
if(Test-Path -LiteralPath $OutputDirectory){throw 'Use a new evidence directory'}
$dest=New-Item -ItemType Directory -Path $OutputDirectory
$OutputDirectory=$dest.FullName
if(-not (Test-Path scripts/fresh-database-rehearsal.mjs)){throw 'Run from the Stanza checkout'}
docker volume inspect $ModelVolume |Out-Null
if($LASTEXITCODE -ne 0){throw 'Model volume not found'}
$m=docker run --pull never --rm -d --gpus all -e OLLAMA_NO_CLOUD=1 -v ($ModelVolume+':/root/.ollama') -p 127.0.0.1::11434 ollama/ollama:latest
try{
$env:STANZA_LOCAL_MODEL_ORIGIN='http://'+(docker port $m 11434/tcp).Trim()
foreach($i in 1..30){try{$tags=Invoke-RestMethod ($env:STANZA_LOCAL_MODEL_ORIGIN+'/api/tags');break}catch{Start-Sleep 1}}
if($tags.models.name -notcontains 'qwen3:4b'){throw 'Cached model missing'}
$cache=docker run --pull never --rm -d -p 127.0.0.1::6379 redis:7-alpine
try{
$env:REDIS_URL='redis://'+(docker port $cache 6379/tcp).Trim()
$env:OPENSSL_BINARY=$OpenSslBinary
$env:STANZA_EVAL_OUTPUT=$OutputDirectory
$tags.models|where-object name -eq 'qwen3:4b'|ConvertTo-Json -Depth 6|Out-File (Join-Path $env:STANZA_EVAL_OUTPUT 'model.json') -NoClobber
$job=Start-Job -ArgumentList $env:STANZA_EVAL_OUTPUT -ScriptBlock {param($dir) while($true){ nvidia-smi --query-gpu=timestamp,name,utilization.gpu,memory.used,memory.total,power.draw --format=csv,noheader,nounits |Add-Content (Join-Path $dir 'gpu.csv');Start-Sleep 10}}
try{
if($VerifiedAnswers){
 $monitor=Start-Job -ArgumentList $OutputDirectory -ScriptBlock {param($dir)
  while($true){
   $free=(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory
   if(!$free -or $free -lt 2097152){New-Item -Type File -Path "$dir/memory-pressure.stop" -Force|Out-Null}
   $vm=(Get-Process -Name 'vmmem*' -ErrorAction SilentlyContinue|Measure-Object WorkingSet64 -Sum).Sum
   $stats=docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
   [pscustomobject]@{utc=[DateTime]::UtcNow.ToString('o');freeKiB=$free;wslBytes=$vm;containers=@($stats)}|ConvertTo-Json -Compress|Add-Content "$dir/memory.jsonl"
   Start-Sleep 5
  }
 }
}
$src=(Get-Content -Raw scripts/fresh-database-rehearsal.mjs).Replace("'./development-environment.mjs'","'./scripts/development-environment.mjs'").Replace("'report-ai-demo.mjs'","'report-evaluation.mjs'")
if(-not $src.Contains("['report-evaluation.mjs']")){throw 'Unsupported fixture harness version'}
$src | node --input-type=module - --report-ai *> (Join-Path $env:STANZA_EVAL_OUTPUT 'run.log')
$result=$LASTEXITCODE
Get-Content (Join-Path $env:STANZA_EVAL_OUTPUT 'run.log') -Tail 8
}finally{if($monitor){Stop-Job $monitor;Remove-Job $monitor};Stop-Job $job;Remove-Job $job}
}finally{docker stop $cache|Out-Null}
}finally{docker stop $m|Out-Null}
exit $result
