#!/bin/bash
set -euo pipefail
SCRIPT_VERSION=""

show_version() {
  local version="$SCRIPT_VERSION" bin
  if [[ -z "$version" ]]; then
    bin="$(CDPATH='' cd -P -- "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    if [[ -e "$bin/../../.git" ]]; then
      version="$(git -C "$bin/../.." describe --tags --match 'v[0-9]*' --always 2>/dev/null)" || version=''
    fi
  fi
  version="${version:-0.0.0-unreleased}"
  printf 'v%s\n' "${version#v}"
}

bold='' dim='' tp='' reset='' err='' edim='' ereset=''
if [[ -z "${NO_COLOR:-}" ]]; then
  if [[ -t 1 || "${FORCE_COLOR:-}" == 1 ]]; then
    bold=$'\033[1m' dim=$'\033[2m' tp=$'\033[38;2;0;200;138m' reset=$'\033[0m'
  fi
  if [[ -t 2 || "${FORCE_COLOR:-}" == 1 ]]; then
    err=$'\033[31m' edim=$'\033[2m' ereset=$'\033[0m'
  fi
fi

fail() { printf '%serror%s: %s\n' "$err" "$ereset" "$1" >&2; exit 1; }

switch_value() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  case "$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|on|enabled) echo on ;;
    0|false|no|off|disabled|'') echo off ;;
    *) fail "expected on or off for $2" ;;
  esac
}

usage() {
  if [[ "$1" == -h ]]; then
    cat <<EOF_HELP
${tp}USAGE:${reset}
  ${bold}./merge.sh${reset} ${dim}[options]${reset} <file> <file>...

${tp}OPTIONS:${reset}
  ${bold}-a, --arrays <mode>${reset}   choose an array strategy ${dim}[default: auto]${reset}
  ${bold}--compact${reset}             print JSON on one line
  ${bold}-i, --input <file>${reset}    add a file (repeatable)

  ${bold}--debug${reset}               send diagnostics to stderr
  ${bold}-h / --help${reset}           show quick / full help
  ${bold}-V, --version${reset}         show the version
EOF_HELP
    return
  fi
  cat <<EOF_HELP
${tp}USAGE:${reset}

  ${bold}./merge.sh${reset} <file> <file>... ${dim}[options]${reset}
  ${bold}./merge.sh${reset} --input <file> --input <file>... ${dim}[options]${reset}

  ${bold}./merge.sh${reset} <file> <file>...
    ${dim}[--arrays <mode>]${reset}
    ${dim}[--compact]${reset}
    ${dim}[--debug]${reset}
    ${dim}[-h]${reset}
    ${dim}[--help]${reset}
    ${dim}[--version]${reset}

${tp}DESCRIPTION:${reset}

  merge two or more JSON files from left to right. later files override
  earlier values. the merged object goes to ${dim}stdout${reset}.

${tp}OPTIONS:${reset}

  ${bold}-a, --arrays <mode>${reset}

  choose how to combine arrays. the default ${dim}auto${reset} matches objects by ${dim}id${reset} and
  other values by index. use ${dim}concat${reset} to append both lists. also accepts
  ${dim}first${reset}, ${dim}last${reset}, ${dim}replace${reset}, ${dim}aoa${reset}, ${dim}merge${reset} and ${dim}merge:<key>${reset}. overrides ${dim}MERGE_ARRAYS${reset}.

  ${bold}--compact${reset}

  print JSON on one line. use ${dim}--compact=false${reset} to restore indentation when
  ${dim}MERGE_COMPACT${reset} is on. the default is off.

  ${bold}-i, --input <file>${reset}

  repeat ${dim}--input${reset} for each file or list the paths as positional arguments.
  either form replaces the comma-separated list in ${dim}MERGE_INPUT${reset}.

  ${bold}--debug${reset}

  send diagnostics to ${dim}stderr${reset}. use ${dim}--debug=false${reset} to override ${dim}MERGE_DEBUG${reset}.

  ${bold}-h / --help${reset}

  use ${dim}-h${reset} for a quick summary or ${dim}--help${reset} for the full reference.

  ${bold}-V, --version${reset}

  print the version and exit.

${tp}ENVIRONMENT:${reset}

  ${bold}FORCE_COLOR${reset}

  set to ${dim}1${reset} to style redirected help unless ${dim}NO_COLOR${reset} is nonempty.

  ${bold}NO_COLOR${reset}

  set a nonempty value to turn off terminal styling.

  ${bold}RUNNER_DEBUG${reset}

  set to ${dim}1${reset} to enable diagnostics when no other debug setting applies.

${tp}EXAMPLES:${reset}

  ${dim}# should keep the name atlas and switch to port 8080${reset}
  ${bold}./merge.sh${reset} base.json local.json

  ${dim}# should keep the tags stable, api and local in order${reset}
  ${bold}./merge.sh${reset} base.json local.json${dim} --arrays concat${reset}

${tp}NOTES:${reset}

  • ${dim}replace${reset} updates entries by index. to replace an entire array, use ${dim}last${reset}.

  • redirect ${dim}stdout${reset} to a new file to save the result. keep the inputs
    intact.
EOF_HELP
}

files=()
mode=''
arrays="${MERGE_ARRAYS-auto}"
compact="${MERGE_COMPACT-0}"
debug=0
if [[ "${RUNNER_DEBUG:-}" == 1 ]]; then debug=1; fi
debug="${MERGE_DEBUG-$debug}"

add_file() {
  [[ -z "$mode" || "$mode" == "$1" ]] || fail 'use either --input or positional files'
  mode=$1
  files+=("$2")
}

while (( $# )); do
  case "$1" in
    -h|--help) usage "$1"; exit 0 ;;
    -V|--version) show_version; exit 0 ;;
    --compact) compact=1 ;;
    --compact=*) compact="${1#*=}" ;;
    --debug) debug=1 ;;
    --debug=*) debug="${1#*=}" ;;
    --arrays=*) arrays="${1#*=}" ;;
    --input=*) add_file option "${1#*=}" ;;
    -a|--arrays|-i|--input)
      [[ $# -ge 2 && "$2" != -* ]] || fail "$1 requires a value"
      if [[ "$1" == -a || "$1" == --arrays ]]; then arrays=$2; else add_file option "$2"; fi
      shift ;;
    --) shift; for file in "$@"; do add_file positional "$file"; done; break ;;
    -*) fail "unknown option $1. try ./merge.sh -h" ;;
    *) add_file positional "$1" ;;
  esac
  shift
done

if [[ -z "$mode" && -n "${MERGE_INPUT:-}" ]]; then
  IFS=, read -r -a entries <<< "$MERGE_INPUT"
  for file in "${entries[@]}"; do
    file="${file#"${file%%[![:space:]]*}"}"
    file="${file%"${file##*[![:space:]]}"}"
    if [[ -n "$file" ]]; then files+=("$file"); fi
  done
fi
compact=$(switch_value "$compact" --compact)
debug=$(switch_value "$debug" --debug)
if [[ "$debug" == on ]]; then
  printf '%sdebug merge%s: files=%s arrays=%s compact=%s\n' "$edim" "$ereset" "${#files[@]}" "$arrays" "$compact" >&2
fi
if (( ${#files[@]} < 2 )); then
  printf '%serror%s: provide at least two JSON files\n\nUSAGE:\n  ./merge.sh [options] <file> <file>...\n\ntry ./merge.sh -h\n' "$err" "$ereset" >&2
  exit 1
fi
exec bun "$(dirname "$0")/worker.ts" "$arrays" "$compact" "${files[@]}"
