#!/bin/bash
set -euo pipefail

CLI_NAME="${0##*/}"
# keep one assignment for release stamping
SCRIPT_VERSION=""

show_version() {
  local version="$SCRIPT_VERSION" bin
  if [[ -z "$version" ]]; then
    bin="$(CDPATH='' cd -P -- "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    if [[ "${bin##*/}" == starters && -e "$bin/../.git" ]]; then
      version="$(git -C "$bin/.." describe --tags --match 'v[0-9]*' --always 2>/dev/null)" || version=''
    fi
  fi
  version="${version:-0.0.0-unreleased}"
  printf 'v%s\n' "${version#v}"
}

fail() {
  printf '%serror%s: %s\n' "$tty_red" "$tty_err_reset" "$1" >&2
  exit 1
}

switch_value() {
  local value="$1"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  case "$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|on|enabled) printf 'on' ;;
    ''|0|false|no|off|disabled) printf 'off' ;;
    *) fail "expected on or off for $2" ;;
  esac
}

tty_bold='' tty_dim='' tty_reset='' tty_tp='' tty_ts=''
tty_red='' tty_err_dim='' tty_err_reset=''
if [[ -z "${NO_COLOR:-}" ]]; then
  if [[ -t 1 || "${FORCE_COLOR:-0}" == 1 ]]; then
    tty_bold=$'\033[1m' tty_dim=$'\033[2m' tty_reset=$'\033[0m'
    tty_tp=$'\033[38;2;0;200;138m' tty_ts=$'\033[38;2;219;39;119m'
  fi
  if [[ -t 2 || "${FORCE_COLOR:-0}" == 1 ]]; then
    tty_red=$'\033[31m'
    tty_err_dim=$'\033[2m' tty_err_reset=$'\033[0m'
  fi
fi

usage() {
  if [[ "$1" == -h ]]; then
    cat <<EOF_HELP
${tty_tp}USAGE:${tty_reset}
  ${tty_bold}${CLI_NAME}${tty_reset} ${tty_dim}[options]${tty_reset}

${tty_tp}OPTIONS:${tty_reset}
  ${tty_bold}--auto${tty_reset}           use defaults without prompting
  ${tty_bold}--force${tty_reset}          keep duplicate items
  ${tty_bold}--item <value>${tty_reset}   add an item (repeatable)
  ${tty_bold}--json${tty_reset}           print JSON; use ${tty_dim}--json=false${tty_reset} for text

  ${tty_bold}--debug${tty_reset}          send diagnostics to stderr
  ${tty_bold}-h / --help${tty_reset}      show quick / full help
  ${tty_bold}--version${tty_reset}        show the version
EOF_HELP
    return
  fi
  cat <<EOF_HELP
${tty_tp}USAGE:${tty_reset}

  ${tty_bold}${CLI_NAME}${tty_reset}
    ${tty_dim}[--auto]${tty_reset}
    ${tty_dim}[--force]${tty_reset}
    ${tty_dim}[--item <value>...]${tty_reset}
    ${tty_dim}[--json]${tty_reset}
    ${tty_dim}[--debug]${tty_reset}
    ${tty_dim}[-h]${tty_reset}
    ${tty_dim}[--help]${tty_reset}
    ${tty_dim}[--version]${tty_reset}

${tty_tp}DESCRIPTION:${tty_reset}

  count items, dropping duplicates by default.

${tty_tp}OPTIONS:${tty_reset}

  ${tty_bold}--auto${tty_reset}

  skip the optional item prompt. overrides ${tty_dim}TANAAB_AUTO${tty_reset}. defaults to off.

  ${tty_bold}--force${tty_reset}

  keep duplicate items. overrides ${tty_dim}TANAAB_FORCE${tty_reset}. defaults to off.

  ${tty_bold}--item <value>${tty_reset}

  repeat this flag to replace the comma-separated list in ${tty_dim}TANAAB_ITEM${tty_reset}.

  ${tty_bold}--json${tty_reset}

  print the count as JSON without prompting. overrides ${tty_dim}TANAAB_JSON${tty_reset}.
  use ${tty_dim}--json=false${tty_reset} to restore text output. defaults to off.

  ${tty_bold}--debug${tty_reset}

  send diagnostics to ${tty_dim}stderr${tty_reset}. overrides ${tty_dim}TANAAB_DEBUG${tty_reset}.
  use ${tty_dim}--debug=false${tty_reset} to silence inherited diagnostics.

  ${tty_bold}-h / --help${tty_reset}

  use ${tty_dim}-h${tty_reset} for quick help or ${tty_dim}--help${tty_reset} for this reference.

  ${tty_bold}--version${tty_reset}

  print the version and exit.

${tty_tp}ENVIRONMENT:${tty_reset}

  ${tty_bold}CI${tty_reset}

  enable to skip prompts in automated runs.

  ${tty_bold}FORCE_COLOR${tty_reset}

  set to ${tty_dim}1${tty_reset} to enable styling in redirected output.

  ${tty_bold}NONINTERACTIVE${tty_reset}

  enable to skip prompts even in a terminal.

  ${tty_bold}NO_COLOR${tty_reset}

  set a nonempty value to disable terminal styling.

  ${tty_bold}RUNNER_DEBUG${tty_reset}

  set to ${tty_dim}1${tty_reset} to enable diagnostics unless overridden.

${tty_tp}EXAMPLES:${tty_reset}

  ${tty_dim}# should collect a and b once each${tty_reset}
  ./${tty_bold}${CLI_NAME}${tty_reset} ${tty_dim}--force=false --item a --item a --item b${tty_reset}

${tty_tp}NOTES:${tty_reset}

  • explicit ${tty_dim}--force=false${tty_reset} drops duplicates even with ${tty_dim}TANAAB_FORCE=1${tty_reset}.
EOF_HELP
}

items=()
json="${TANAAB_JSON-0}"
auto="${TANAAB_AUTO-}"
force="${TANAAB_FORCE-}"
debug=0
if [[ "${RUNNER_DEBUG:-}" == 1 ]]; then debug=1; fi
debug="${TANAAB_DEBUG-$debug}"

while (( $# )); do
  case "$1" in
    -h|--help) usage "$1"; exit 0 ;;
    --version) show_version; exit 0 ;;
    --auto) auto=1 ;;
    --json) json=1 ;;
    --json=*) json="${1#*=}" ;;
    --auto=*) auto="${1#*=}" ;;
    --force) force=1 ;;
    --force=*) force="${1#*=}" ;;
    --debug) debug=1 ;;
    --debug=*) debug="${1#*=}" ;;
    --item)
      [[ $# -gt 1 && "$2" != -* ]] || fail '--item requires a value'
      shift
      items+=("$1") ;;
    --item=*) items+=("${1#*=}") ;;
    --) shift; (( $# == 0 )) || fail "unexpected argument"; break ;;
    -*) fail "unrecognized option $1. try $CLI_NAME -h" ;;
    *) fail "unexpected argument. try $CLI_NAME -h" ;;
  esac
  shift
done

json="$(switch_value "$json" --json)"
auto="$(switch_value "$auto" --auto)"
force="$(switch_value "$force" --force)"
debug="$(switch_value "$debug" --debug)"

if (( ! ${#items[@]} )) && [[ -n "${TANAAB_ITEM:-}" ]]; then
  IFS=, read -r -a entries <<< "$TANAAB_ITEM"
  for entry in "${entries[@]}"; do
    entry="${entry#"${entry%%[![:space:]]*}"}"
    entry="${entry%"${entry##*[![:space:]]}"}"
    if [[ -n "$entry" ]]; then items+=("$entry"); fi
  done
fi

run_cli() {
  local item existing duplicate
  local -a selected=()
  if [[ "$auto" == off && -t 0 && -t 2 && ${#items[@]} == 0 && $json == off ]]; then
    local ci noninteractive
    ci="$(switch_value "${CI-}" CI)"
    noninteractive="$(switch_value "${NONINTERACTIVE-}" NONINTERACTIVE)"
    if [[ "$ci" == off && "$noninteractive" == off ]]; then
      if read -r -p 'optional item: ' item && [[ -n "$item" ]]; then items+=("$item"); fi
    fi
  fi
  if [[ "$debug" == on ]]; then
    printf '%sdebug%s force=%s auto=%s items=%s\n' "$tty_err_dim" "$tty_err_reset" "$force" "$auto" "${#items[@]}" >&2
  fi
  # guard empty array expansion with nounset in BASH 3.2
  for item in ${items[@]+"${items[@]}"}; do
    duplicate=0
    for existing in ${selected[@]+"${selected[@]}"}; do
      if [[ "$existing" == "$item" ]]; then duplicate=1; break; fi
    done
    if [[ "$force" == on || "$duplicate" == 0 ]]; then selected+=("$item"); fi
  done
  if [[ "$json" == on ]]; then
    printf '{"count":%s}\n' "${#selected[@]}"
  else
    printf '%scollected%s %s%s%s\n' "$tty_tp" "$tty_reset" "$tty_ts" "${#selected[@]}" "$tty_reset"
  fi
}

run_cli
