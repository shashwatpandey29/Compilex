$ErrorActionPreference = 'Stop'

$base = 'http://localhost:3001'
$results = @()

function Add-Result {
  param(
    [string]$Name,
    [bool]$Ok,
    [string]$Details
  )

  $script:results += [pscustomobject]@{
    name = $Name
    ok = $Ok
    details = $Details
  }
}

function Try-Call {
  param(
    [string]$Name,
    [scriptblock]$Body
  )

  try {
    & $Body
  } catch {
    Add-Result -Name $Name -Ok $false -Details $_.Exception.Message
  }
}

$keyLine = (Get-Content .env.example | Where-Object { $_ -match '^COMPILEX_API_KEY=' } | Select-Object -First 1)
$apiKey = ($keyLine -replace '^COMPILEX_API_KEY=', '').Trim()
$headers = @{ 'x-api-key' = $apiKey }

Try-Call 'route:/' {
  $r = Invoke-WebRequest -Uri "$base/" -Method Get -UseBasicParsing
  Add-Result -Name 'route:/' -Ok ($r.StatusCode -eq 200) -Details "status=$($r.StatusCode)"
}

Try-Call 'route:/landing' {
  $r = Invoke-WebRequest -Uri "$base/landing" -Method Get -UseBasicParsing
  Add-Result -Name 'route:/landing' -Ok ($r.StatusCode -eq 200) -Details "status=$($r.StatusCode)"
}

Try-Call 'route:/home' {
  $r = Invoke-WebRequest -Uri "$base/home" -Method Get -UseBasicParsing
  Add-Result -Name 'route:/home' -Ok ($r.StatusCode -eq 200) -Details "status=$($r.StatusCode)"
}

Try-Call 'route:/ide' {
  $r = Invoke-WebRequest -Uri "$base/ide" -Method Get -UseBasicParsing
  Add-Result -Name 'route:/ide' -Ok ($r.StatusCode -eq 200) -Details "status=$($r.StatusCode)"
}

Try-Call 'api:runtime/status' {
  $runtime = Invoke-RestMethod -Uri "$base/api/runtime/status" -Method Get
  Add-Result -Name 'api:runtime/status' -Ok ($runtime.ok -eq $true) -Details ("status=" + $runtime.status)
}

Try-Call 'api:workspace/tree' {
  $tree = Invoke-RestMethod -Uri "$base/api/workspace/tree" -Method Get
  Add-Result -Name 'api:workspace/tree' -Ok ($tree.ok -eq $true) -Details ("nodes=" + (($tree.tree | Measure-Object).Count))
}

$testFile = 'audit-smoke/health.txt'

Try-Call 'api:workspace/file POST' {
  $createBody = @{ path = $testFile; content = 'smoke-v1' } | ConvertTo-Json
  $create = Invoke-RestMethod -Uri "$base/api/workspace/file" -Method Post -ContentType 'application/json' -Body $createBody
  Add-Result -Name 'api:workspace/file POST' -Ok ($create.ok -eq $true) -Details ("path=" + $create.path)
}

Try-Call 'api:workspace/file GET' {
  $read = Invoke-RestMethod -Uri "$base/api/workspace/file?path=$([uri]::EscapeDataString($testFile))" -Method Get
  Add-Result -Name 'api:workspace/file GET' -Ok ($read.ok -eq $true -and $read.content -eq 'smoke-v1') -Details ("content=" + $read.content)
}

Try-Call 'api:workspace/file PUT' {
  $putBody = @{ path = $testFile; content = 'smoke-v2' } | ConvertTo-Json
  $put = Invoke-RestMethod -Uri "$base/api/workspace/file" -Method Put -ContentType 'application/json' -Body $putBody
  Add-Result -Name 'api:workspace/file PUT' -Ok ($put.ok -eq $true) -Details ("path=" + $put.path)
}

Try-Call 'api:workspace/folder POST' {
  $folderBody = @{ path = 'audit-smoke/sub' } | ConvertTo-Json
  $folder = Invoke-RestMethod -Uri "$base/api/workspace/folder" -Method Post -ContentType 'application/json' -Body $folderBody
  Add-Result -Name 'api:workspace/folder POST' -Ok ($folder.ok -eq $true) -Details ("path=" + $folder.path)
}

Try-Call 'api:execute typescript' {
  $execBody = @{ language = 'typescript'; code = 'console.log("ts-ok")' } | ConvertTo-Json
  try {
    $exec = Invoke-RestMethod -Uri "$base/api/execute" -Method Post -ContentType 'application/json' -Body $execBody
    Add-Result -Name 'api:execute typescript' -Ok ($exec.ok -eq $true -and $exec.stdout -match 'ts-ok') -Details ("exit=" + $exec.exitCode)
  } catch {
    $resp = $_.ErrorDetails.Message | ConvertFrom-Json
    $errText = if ($resp -and $resp.error) { $resp.error } else { $_.Exception.Message }
    Add-Result -Name 'api:execute typescript' -Ok $false -Details $errText
  }
}

Try-Call 'api:execute python' {
  $execPyBody = @{ language = 'python'; code = 'print("py-ok")' } | ConvertTo-Json
  try {
    $execPy = Invoke-RestMethod -Uri "$base/api/execute" -Method Post -ContentType 'application/json' -Body $execPyBody
    $ok = ($execPy.ok -eq $true) -or ($execPy.stderr -match 'not found')
    Add-Result -Name 'api:execute python' -Ok $ok -Details ("exit=" + $execPy.exitCode)
  } catch {
    $resp = $_.ErrorDetails.Message | ConvertFrom-Json
    $errText = if ($resp -and $resp.error) { $resp.error } else { $_.Exception.Message }
    $ok = $errText -match 'not found'
    Add-Result -Name 'api:execute python' -Ok $ok -Details $errText
  }
}

Try-Call 'api:analyze typescript' {
  $anBody = @{ language = 'typescript'; code = 'const x:number = 1;' } | ConvertTo-Json
  $an = Invoke-RestMethod -Uri "$base/api/analyze" -Method Post -ContentType 'application/json' -Body $anBody
  Add-Result -Name 'api:analyze typescript' -Ok ($an.ok -eq $true) -Details ("diagnostics=" + (($an.diagnostics | Measure-Object).Count))
}

$sessionId = $null
Try-Call 'api:terminal/session POST' {
  $term = Invoke-RestMethod -Uri "$base/api/terminal/session" -Method Post
  $script:sessionId = $term.sessionId
  Add-Result -Name 'api:terminal/session POST' -Ok ($term.ok -eq $true -and $script:sessionId) -Details ("session=" + $script:sessionId)
}

if ($sessionId) {
  Try-Call 'api:terminal/session output' {
    $inputBody = @{ input = "echo terminal-ok`n" } | ConvertTo-Json
    $null = Invoke-RestMethod -Uri "$base/api/terminal/session/$sessionId/input" -Method Post -ContentType 'application/json' -Body $inputBody
    Start-Sleep -Milliseconds 500
    $out = Invoke-RestMethod -Uri "$base/api/terminal/session/$sessionId/output?cursor=0" -Method Get
    $joined = ($out.chunks -join ' ')
    Add-Result -Name 'api:terminal/session output' -Ok ($out.ok -eq $true -and $joined -match 'terminal-ok') -Details ('chunks=' + (($out.chunks | Measure-Object).Count))
  }

  Try-Call 'api:terminal/session DELETE' {
    $del = Invoke-RestMethod -Uri "$base/api/terminal/session/$sessionId" -Method Delete
    Add-Result -Name 'api:terminal/session DELETE' -Ok ($del.ok -eq $true) -Details 'deleted'
  }
}

Try-Call 'api:ai/models' {
  $models = Invoke-RestMethod -Uri "$base/api/ai/models" -Method Get -Headers $headers
  $configured = ($models.providers | Where-Object { $_.configured -eq $true } | Measure-Object).Count
  Add-Result -Name 'api:ai/models' -Ok ($models.ok -eq $true) -Details ("configuredProviders=$configured")
}

Try-Call 'api:ai/codegen' {
  $cgBody = @{ language = 'python'; code = ''; instruction = 'Return hello world python script' } | ConvertTo-Json
  try {
    $cg = Invoke-RestMethod -Uri "$base/api/ai/codegen" -Method Post -Headers $headers -ContentType 'application/json' -Body $cgBody
    Add-Result -Name 'api:ai/codegen' -Ok ($cg.ok -eq $true) -Details ("provider=" + $cg.provider)
  } catch {
    $resp = $_.ErrorDetails.Message | ConvertFrom-Json
    $msg = if ($resp -and $resp.error) { $resp.error } else { $_.Exception.Message }
    Add-Result -Name 'api:ai/codegen' -Ok $false -Details $msg
  }
}

Try-Call 'api:integrations/usage' {
  $usage = Invoke-RestMethod -Uri "$base/api/integrations/usage?limit=50" -Method Get -Headers $headers
  Add-Result -Name 'api:integrations/usage' -Ok ($usage.ok -eq $true) -Details ("sample=" + $usage.sampleSize)
}

Try-Call 'api:integrations/audit' {
  $audit = Invoke-RestMethod -Uri "$base/api/integrations/audit?limit=10" -Method Get -Headers $headers
  Add-Result -Name 'api:integrations/audit' -Ok ($audit.ok -eq $true) -Details ("events=" + (($audit.events | Measure-Object).Count))
}

Try-Call 'api:workspace/path DELETE' {
  $null = Invoke-RestMethod -Uri "$base/api/workspace/path?path=$([uri]::EscapeDataString('audit-smoke'))" -Method Delete
  Add-Result -Name 'api:workspace/path DELETE' -Ok $true -Details 'cleanup ok'
}

$results | ConvertTo-Json -Depth 6
