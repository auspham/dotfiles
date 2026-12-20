#!/usr/bin/env bash
set -euo pipefail
unset HERDR_ROLE HERDR_COORD HERDR_COORDINATOR

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
hook="$repo_root/claude/hooks/herdr-team-hermes.sh"
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
bin="$root/bin" fx="$root/fx"
mkdir -p "$bin" "$fx"

# A stub hc over fixture files: fx/<address>.json is a terminal; label edits the fixture.
cat > "$bin/hc" <<'STUB'
#!/usr/bin/env bash
fx="$(dirname "$0")/../fx"
case "$1" in
  get) cat "$fx/$2.json" ;;
  ls)
    shift; filter='true'
    while [ $# -gt 0 ]; do
      if [ "$1" = --label ]; then k="${2%%=*}"; v="${2#*=}"; filter="$filter and (.labels[\"$k\"] == \"$v\")"; shift; fi
      shift
    done
    jq -s "{terminals: map(select($filter))}" "$fx"/*.json ;;
  label)
    t="$2"; shift 2
    for kv in "$@"; do
      k="${kv%%=*}"; v="${kv#*=}"
      jq --arg k "$k" --arg v "$v" 'if $v == "" then del(.labels[$k]) else .labels[$k] = $v end' "$fx/$t.json" > "$fx/$t.tmp" && mv "$fx/$t.tmp" "$fx/$t.json"
    done ;;
esac
STUB
chmod +x "$bin/hc"

terminal() { # address space [role]
  jq -n --arg a "$1" --arg sp "$2" --arg r "${3:-}" \
    '{address: $a, status: {app: "hermes"}, labels: ({"herdr.space": $sp, where: "alpha / 1"} + (if $r != "" then {role: $r} else {} end))}' > "$fx/$1.json"
}
role_of() { jq -r '.labels.role // ""' "$fx/$1.json"; }
reset() { rm -rf "$root/state" "$root/coord" "$root/settings.json"; rm -f "$fx"/*.json; }
disable() { printf '{"spaces":{"%s":{"enabled":false}}}' "$1" > "$root/settings.json"; }
run() { # session
  env PATH="$bin:$PATH" XDG_STATE_HOME="$root/state" COORDINATOR_HOME="$root/coord" COORDINATOR_PREFERENCES="$root/prefs.md" \
    HERDR_TEAM_SETTINGS="$root/settings.json" HC_TERMINAL_ID="${TEST_ME-t1}" "$hook" "$1"
}
fail() { echo "FAIL: $*" >&2; exit 1; }

# A Hermes agent alone in a space with the mode on becomes its coordinator.
reset; terminal t1 spA
out=$(run s1)
[ "$(role_of t1)" = coordinator ] || fail "a Hermes agent in a space with the mode on is labelled coordinator"
grep -q 'You are a coordinator of this herdr space' <<<"$out" || fail "it gets the coordinator charter"
grep -q 'Hermes agent (terminal t1)' <<<"$out" || fail "it is told its own terminal"
grep -qF "hc send <terminal>" <<<"$out" || fail "it is told how to message a child without SendMessage"
grep -qF "[child <name>]" <<<"$out" || fail "it is told how child reports arrive"
grep -q "$root/coord/spaces/spA" <<<"$out" || fail "it is told its knowledge dir"
[ -z "$(run s1)" ] || fail "an unchanged group is told only once per session"
[ -n "$(run s2)" ] || fail "a new session is told again"

# Another coordinator joining is news; it is named by terminal.
terminal t2 spA coordinator
grep -q 'Other coordinators here: \[t2\]' <<<"$(run s1)" || fail "a coordinator is told when another joins the space"

# The mode switched off: the label goes and the agent is told once.
disable spA
out=$(run s1)
[ -z "$(role_of t1)" ] || fail "the coordinator label is removed when the mode goes off"
grep -q 'Coordinator mode is now off' <<<"$out" || fail "the agent is told the mode went off"
[ -z "$(run s1)" ] || fail "and only once"

# Off from the start, or outside herdr: nothing at all.
reset; disable spA; terminal t1 spA
[ -z "$(run s1)" ] && [ -z "$(role_of t1)" ] || fail "a space with the mode off gets no coordinator"
reset; terminal t1 spA
[ -z "$(TEST_ME='' run s1)" ] || fail "outside a herdr terminal the hook says nothing"

echo "herdr-team-hermes: all checks passed"
