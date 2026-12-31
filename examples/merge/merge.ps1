#!/usr/bin/env pwsh
[CmdletBinding(PositionalBinding = $false)]
param(
  [string[]]$Source,
  [string]$Arrays,
  [switch]$Compact,
  [Alias('h')][switch]$Usage,
  [switch]$Help,
  [switch]$Version,
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Files
)
Set-StrictMode -Version 3
$ErrorActionPreference = 'Stop'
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
  $(bold './merge.ps1') $(dim '[options]') <file> <file>...

$(tp 'OPTIONS:')
  $(bold '-Arrays <mode>')       choose an array strategy $(dim '[default: auto]')
  $(bold '-Compact')             print JSON on one line
  $(bold '-Source <String[]>')   supply a PowerShell array

  $(bold '-Debug')               send diagnostics to stderr
  $(bold '-h / -Help')           show quick / full help
  $(bold '-Version')             show the version
"@
    return
  }
  @"
$(tp 'USAGE:')

  $(bold './merge.ps1') <file> <file>... $(dim '[options]')
  $(bold './merge.ps1') -Source <String[]> $(dim '[options]')

  $(bold './merge.ps1') <file> <file>...
    $(dim '[-Arrays <mode>]')
    $(dim '[-Compact]')
    $(dim '[-Debug]')
    $(dim '[-Usage]')
    $(dim '[-Help]')
    $(dim '[-Version]')

$(tp 'DESCRIPTION:')

  merge two or more JSON files from left to right. later files override
  earlier values. the merged object goes to $(dim 'stdout').

$(tp 'OPTIONS:')

  $(bold '-Arrays <mode>')

  choose how to combine arrays. the default $(dim 'auto') matches objects by $(dim 'id') and
  other values by index. use $(dim 'concat') to append both lists. also accepts
  $(dim 'first'), $(dim 'last'), $(dim 'replace'), $(dim 'aoa'), $(dim 'merge') and $(dim 'merge:<key>'). overrides $(dim 'MERGE_ARRAYS').

  $(bold '-Compact')

  print JSON on one line. use $(dim '-Compact:$false') to restore indentation when
  $(dim 'MERGE_COMPACT') is on. the default is off.

  $(bold '-Source <String[]>')

  pass an array in PowerShell or list the paths as positional arguments.
  either form replaces the comma-separated list in $(dim 'MERGE_INPUT').

  $(bold '-Debug')

  send diagnostics to $(dim 'stderr'). use $(dim '-Debug:$false') to override $(dim 'MERGE_DEBUG').

  $(bold '-h / -Help')

  use $(dim '-Usage') (alias $(dim '-h')) for a quick summary or $(dim '-Help') for the full reference.

  $(bold '-Version')

  print the version and exit.

$(tp 'ENVIRONMENT:')

  $(bold 'FORCE_COLOR')

  set to $(dim '1') to style redirected help unless $(dim 'NO_COLOR') is nonempty.

  $(bold 'NO_COLOR')

  set a nonempty value to turn off terminal styling.

  $(bold 'RUNNER_DEBUG')

  set to $(dim '1') to enable diagnostics when no other debug setting applies.

$(tp 'EXAMPLES:')

  $(dim '# should keep the name atlas and switch to port 8080')
  $(bold './merge.ps1') base.json local.json

  $(dim '# should keep the tags stable, api and local in order')
  $(bold './merge.ps1') base.json local.json$(dim ' -Arrays concat')

$(tp 'NOTES:')

  • $(dim 'replace') updates entries by index. to replace an entire array, use $(dim 'last').

  • redirect $(dim 'stdout') to a new file to save the result. keep the inputs
    intact.
"@
}

if ($Version) {
  $displayVersion = $SCRIPT_VERSION
  if (-not $displayVersion -and (Test-Path "$PSScriptRoot/../../.git") -and (Get-Command git -ErrorAction SilentlyContinue)) {
    $displayVersion = git -C "$PSScriptRoot/../.." describe --tags --match 'v[0-9]*' --always 2>$null
  }
  if (-not $displayVersion) { $displayVersion = '0.0.0-unreleased' }
  return 'v' + $displayVersion.TrimStart('v')
}
if ($Help -or $Usage) {
  Write-Result (Show-Usage)
  return
}

try {
  foreach ($file in $Files) {
    if ($file.StartsWith('-')) { throw "unknown option $file. try ./merge.ps1 -h" }
  }
  if ($PSBoundParameters.ContainsKey('Source') -and $Files) {
    throw 'use either -Source or positional files'
  }
  if (-not $PSBoundParameters.ContainsKey('Source')) {
    $Source = if ($Files) { $Files } else {
      ([string]$env:MERGE_INPUT).Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ }
    }
  }
  if (-not $Source -or $Source.Count -lt 2) {
    throw "provide at least two JSON files`n`nUSAGE:`n  ./merge.ps1 [options] <file> <file>...`n`ntry ./merge.ps1 -h"
  }
  if (-not $PSBoundParameters.ContainsKey('Arrays')) { $Arrays = $env:MERGE_ARRAYS ?? 'auto' }
  if (-not $PSBoundParameters.ContainsKey('Compact')) {
    $Compact = Test-Enabled $env:MERGE_COMPACT 'MERGE_COMPACT'
  }
  if (-not $PSBoundParameters.ContainsKey('Debug')) {
    if ($null -ne $env:MERGE_DEBUG) {
      $DebugPreference = if (Test-Enabled $env:MERGE_DEBUG 'MERGE_DEBUG') { 'Continue' } else { 'SilentlyContinue' }
    } elseif ($env:RUNNER_DEBUG -eq '1') { $DebugPreference = 'Continue' }
  }
  $mode = if ($Compact) { 'on' } else { 'off' }
  Write-Debug "files=$($Source.Count) arrays=$Arrays compact=$mode" 5>&1 |
    ForEach-Object { [Console]::Error.WriteLine("debug merge: $($_.Message)") }
  & bun "$PSScriptRoot/worker.ts" $Arrays $mode @Source
  exit $LASTEXITCODE
} catch {
  [Console]::Error.WriteLine("error: " + $_.Exception.Message)
  exit 1
}
