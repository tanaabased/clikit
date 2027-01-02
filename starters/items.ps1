[CmdletBinding(PositionalBinding = $false)]
param(
  [switch]$Auto,
  [switch]$Force,
  [string[]]$Item,
  [switch]$Json,
  [Alias('h')][switch]$Usage,
  [switch]$Help,
  [switch]$Version
)

Set-StrictMode -Version 3
$ErrorActionPreference = 'Stop'
$CLI_NAME = Split-Path -Leaf $PSCommandPath
$SCRIPT_VERSION = ''

function Test-Enabled([string]$Value, [string]$Name) {
  switch ($Value.Trim().ToLowerInvariant()) {
    { $_ -in '1', 'true', 'yes', 'on', 'enabled' } { return $true }
    { $_ -in '', '0', 'false', 'no', 'off', 'disabled' } { return $false }
    default { throw "expected on or off for $Name" }
  }
}

function Format-Style([string]$Code, [string]$Text) {
  if ($env:NO_COLOR -or ([Console]::IsOutputRedirected -and $env:FORCE_COLOR -ne '1')) {
    return $Text
  }
  return '{0}[{1}m{2}{0}[0m' -f [char]27, $Code, $Text
}

function bold($Text) { Format-Style '1' $Text }
function dim($Text) { Format-Style '2' $Text }
function tp($Text) { Format-Style '38;2;0;200;138' $Text }
function ts($Text) { Format-Style '38;2;219;39;119' $Text }

# pwsh -File strips ANSI when redirected. Keep native pipelines intact for script callers.
$forceConsole = -not $MyInvocation.Line -and [Console]::IsOutputRedirected -and
  $env:FORCE_COLOR -eq '1' -and -not $env:NO_COLOR

function Write-Result([string]$Text) {
  if ($forceConsole) { [Console]::Out.WriteLine($Text) }
  else { Write-Output $Text }
}

function Show-Usage {
  if (-not $Help) {
    @"
$(tp 'USAGE:')
  $(bold $CLI_NAME) $(dim '[options]')

$(tp 'OPTIONS:')
  $(bold '-Auto')              use defaults without prompting
  $(bold '-Force')             keep duplicate items
  $(bold '-Item <String[]>')   supply an array of items
  $(bold '-Json')              print JSON; use $(dim '-Json:$false') for text

  $(bold '-Debug')             show native diagnostics
  $(bold '-Usage / -Help')     show quick / full help
  $(bold '-Version')           show the version
"@
    return
  }
  @"
$(tp 'USAGE:')

  $(bold $CLI_NAME)
    $(dim '[-Auto]')
    $(dim '[-Force]')
    $(dim '[-Item <String[]>]')
    $(dim '[-Json]')
    $(dim '[-Debug]')
    $(dim '[-Usage]')
    $(dim '[-Help]')
    $(dim '[-Version]')

$(tp 'DESCRIPTION:')

  count items, dropping duplicates by default.

$(tp 'OPTIONS:')

  $(bold '-Auto')

  skip the optional item prompt. overrides $(dim 'TANAAB_AUTO'). defaults to off.

  $(bold '-Force')

  keep duplicate items. overrides $(dim 'TANAAB_FORCE'). defaults to off.

  $(bold '-Item <String[]>')

  pass an array to replace the comma-separated list in $(dim 'TANAAB_ITEM').

  $(bold '-Json')

  print the count as JSON without prompting. overrides $(dim 'TANAAB_JSON').
  use $(dim '-Json:$false') to restore text output. defaults to off.

  $(bold '-Debug')

  show native diagnostics. overrides $(dim 'TANAAB_DEBUG').
  use $(dim '-Debug:$false') to silence inherited diagnostics.

  $(bold '-Usage / -Help')

  use $(dim '-Usage') (alias $(dim '-h')) for quick help or $(dim '-Help') for this reference.

  $(bold '-Version')

  print the version and exit.

$(tp 'ENVIRONMENT:')

  $(bold 'CI')

  enable to skip prompts in automated runs.

  $(bold 'FORCE_COLOR')

  set to $(dim '1') to enable styling in redirected output.

  $(bold 'NONINTERACTIVE')

  enable to skip prompts even in a terminal.

  $(bold 'NO_COLOR')

  set a nonempty value to disable terminal styling.

  $(bold 'RUNNER_DEBUG')

  set to $(dim '1') to enable diagnostics unless overridden.

$(tp 'EXAMPLES:')

  $(dim '# should collect a and b once each')
  ./$(bold $CLI_NAME) $(dim '-Force:$false -Item a,a,b')

$(tp 'NOTES:')

  • explicit $(dim '-Force:$false') drops duplicates even with $(dim 'TANAAB_FORCE=1').
"@
}

if ($Usage -or $Help) {
  Write-Result (Show-Usage)
  return
}
if ($Version) {
  $displayVersion = $SCRIPT_VERSION
  if (-not $displayVersion -and (Split-Path -Leaf $PSScriptRoot) -eq 'starters' -and
      (Test-Path -LiteralPath "$PSScriptRoot/../.git")) {
    try {
      $description = & git -C "$PSScriptRoot/.." describe --tags --match 'v[0-9]*' --always 2>$null
      if ($LASTEXITCODE -eq 0) { $displayVersion = $description }
    } catch {
      # allow source use without git
    }
  }
  if (-not $displayVersion) { $displayVersion = '0.0.0-unreleased' }
  return 'v' + $displayVersion.TrimStart('v')
}

# native common parameters take priority, including an explicit -Debug:$false
if (-not $PSBoundParameters.ContainsKey('Debug')) {
  if ($null -ne $env:TANAAB_DEBUG) {
    $DebugPreference = if (Test-Enabled $env:TANAAB_DEBUG 'TANAAB_DEBUG') { 'Continue' } else { 'SilentlyContinue' }
  } elseif ($env:RUNNER_DEBUG -eq '1' -and $DebugPreference -eq 'SilentlyContinue') {
    $DebugPreference = 'Continue'
  }
}
if (-not $PSBoundParameters.ContainsKey('Force')) {
  $Force = Test-Enabled $env:TANAAB_FORCE 'TANAAB_FORCE'
}
if (-not $PSBoundParameters.ContainsKey('Auto')) {
  $Auto = Test-Enabled $env:TANAAB_AUTO 'TANAAB_AUTO'
}
if (-not $PSBoundParameters.ContainsKey('Json')) {
  $Json = Test-Enabled $env:TANAAB_JSON 'TANAAB_JSON'
}
if (-not $PSBoundParameters.ContainsKey('Item')) {
  $Item = @(([string]$env:TANAAB_ITEM) -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
}

function Invoke-RunCli {
  $items = @($Item)
  if (-not $Json -and -not $Auto -and -not $items.Count -and
      -not [Console]::IsInputRedirected -and -not [Console]::IsErrorRedirected -and
      -not (Test-Enabled $env:CI 'CI') -and -not (Test-Enabled $env:NONINTERACTIVE 'NONINTERACTIVE')) {
    $answer = Read-Host 'optional item'
    if ($answer) { $items = @($answer) }
  }
  Write-Debug ('items={0}' -f $items.Count)
  if (-not $Force) {
    $seen = [System.Collections.Generic.HashSet[string]]::new()
    $items = @($items | Where-Object { $seen.Add($_) })
  }
  if ($Json) {
    return @{ count = $items.Count } | ConvertTo-Json -Compress
  }
  Write-Result ('{0} {1}' -f (tp 'collected'), (ts $items.Count))
}

# pwsh -File merges native debug output into stdout unless redirected here.
if ($Json) {
  Invoke-RunCli 5>&1 | ForEach-Object {
    if ($_ -is [System.Management.Automation.DebugRecord]) {
      [Console]::Error.WriteLine($_.Message)
    } else { $_ }
  }
} else {
  Invoke-RunCli
}
