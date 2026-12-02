param([Parameter(Mandatory)][string]$OutputDirectory,[string]$ModelVolume='stanza-report-qwen3-1a773722',[string]$OpenSslBinary='openssl')
$ErrorActionPreference='Stop'
if(Test-Path $OutputDirectory){throw 'Use a new output directory'}
$root=(New-Item -ItemType Directory -Path $OutputDirectory).FullName
$repo=(Get-Location).Path
$model=docker run --pull never --rm -d --gpus all -e OLLAMA_NO_CLOUD=1 -v ($ModelVolume+':/root/.ollama') -p 127.0.0.1::11434 ollama/ollama:latest
if($LASTEXITCODE -ne 0){throw 'Local model startup failed'}
try{
 $url='http://'+(docker port $model 11434/tcp).Trim()
 foreach($i in 1..30){try{$tags=Invoke-RestMethod ($url+'/api/tags');break}catch{Start-Sleep 1}}
 if($tags.models.name -notcontains 'qwen3:4b'){throw 'Cached model missing'}
 $tags.models|Where-Object name -eq 'qwen3:4b'|ConvertTo-Json -Depth 6|Out-File -NoClobber "$root/model.json"
 $gpu=Start-Job -ArgumentList $root -ScriptBlock {param($root) while($true){nvidia-smi --query-gpu=timestamp,name,utilization.gpu,memory.used,memory.total,power.draw --format=csv,noheader,nounits|Add-Content "$root/gpu.csv";Start-Sleep 10}}
 $jobs=@()
 try {
  foreach($lane in 0,1){
   $jobs+=Start-Job -ArgumentList $root,$repo,$url,$lane,$OpenSslBinary -ScriptBlock {
    param($root,$repo,$url,$lane,$ssl)
    $ErrorActionPreference='Stop';Set-Location -LiteralPath $repo
    foreach($i in 1..7|Where-Object {($_ % 2) -eq $lane}){
     $dir=(New-Item -ItemType Directory -Path "$root/day-$i").FullName
     $cache=docker run --pull never --rm -d -p 127.0.0.1::6379 redis:7-alpine
     if($LASTEXITCODE -ne 0){throw 'Disposable Redis startup failed'}
     try{
      $env:REDIS_URL='redis://'+(docker port $cache 6379/tcp).Trim();$env:OPENSSL_BINARY=$ssl
      $env:STANZA_EVAL_PROFILE='interactive';$env:STANZA_EVAL_COHORT=[string]$i
      $env:STANZA_LOCAL_MODEL_ORIGIN=$url;$env:STANZA_EVAL_OUTPUT=$dir
      $src=(Get-Content -Raw scripts/fresh-database-rehearsal.mjs).Replace("'./development-environment.mjs'","'./scripts/development-environment.mjs'").Replace("'report-ai-demo.mjs'","'report-evaluation.mjs'")
      if(-not $src.Contains("['report-evaluation.mjs']")){throw 'Unsupported fixture harness version'}
      $src|node --input-type=module - --report-ai *> "$dir/run.log"
      if($LASTEXITCODE -ne 0){throw "Cohort $i failed; see its log"}
     }finally{docker stop $cache|Out-Null}
    }
   }
  }
  $jobs|Wait-Job|Out-Null
  $failed=@($jobs|Where-Object State -ne 'Completed')
  $jobs|Receive-Job
  if($failed.Count){throw 'Cohort failure'}
  $cases=foreach($i in 1..7){Get-Content -Raw "$root/day-$i/cases.json"|ConvertFrom-Json|ForEach-Object {$_}}
  $cases|ConvertTo-Json -Depth 8|Out-File -NoClobber "$root/cases.json"
  foreach($i in 1..7){Get-Content "$root/day-$i/results.jsonl"|Add-Content "$root/results.jsonl"}
 }finally{foreach($j in $jobs){Stop-Job $j;Remove-Job $j};Stop-Job $gpu;Remove-Job $gpu}
}finally{docker stop $model|Out-Null}
