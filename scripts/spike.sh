#!/usr/bin/env bash
# One-command spike runner for GitHub Codespaces.
# Run AFTER you have: registered the app once (forge register) and put the app id in manifest.yml.
# Needs these Codespaces secrets (set in GitHub > Settings > Codespaces > Secrets):
#   FORGE_EMAIL, FORGE_API_TOKEN  (used by the Forge CLI)
#   JIRA_SITE (https://<site>.atlassian.net), JIRA_EMAIL, JIRA_TOKEN (used by probe.mjs)
# Use a test-only token and revoke it afterwards. Nothing here prints a token.
# Note: the forge flags below follow the CLI docs but were NOT run by Claude. If a step fails,
# copy the exact error text and send it; do not retry with guessed flags.
set -u
cd "$(dirname "$0")/.."

need() { [ -n "${!1:-}" ] || { echo "MISSING secret/env: $1"; exit 1; }; }
for v in FORGE_EMAIL FORGE_API_TOKEN JIRA_SITE JIRA_EMAIL JIRA_TOKEN; do need "$v"; done

if grep -q 'REPLACE_WITH_forge_register_ID' manifest.yml; then
  echo "manifest.yml app.id is still the placeholder. Run: forge register (name: DeskSafe), then put the printed id in manifest.yml."
  exit 1
fi

SITE_HOST="${JIRA_SITE#https://}"; SITE_HOST="${SITE_HOST%/}"
ISSUE="${1:-HELP-1}"
LOG="docs/SPIKE_RESULTS.md"
mkdir -p docs
{ echo "# Spike results ($(date -u +%FT%TZ))"; echo; } > "$LOG"

step() { # name, command...
  local name="$1"; shift
  echo ">>> $name"
  local out; out=$("$@" 2>&1); local rc=$?
  echo "$out" | tail -25
  { echo "## $name  ->  $([ $rc -eq 0 ] && echo PASS || echo "FAIL (exit $rc)")"; echo '```'; echo "$out" | tail -25; echo '```'; echo; } >> "$LOG"
  return $rc
}

step "1 unit tests" npm test --silent
step "2 forge lint" forge lint
step "3 forge deploy" forge deploy -e development --non-interactive
step "4 forge install" forge install --non-interactive -e development --site "$SITE_HOST" --product jira \
  || step "4b forge install --upgrade (if already installed)" forge install --upgrade --non-interactive -e development --site "$SITE_HOST" --product jira
step "5 probe on $ISSUE (test request only)" node scripts/probe.mjs "$ISSUE"

echo
echo "Done. Results saved in $LOG (contains no tokens). Paste its content to Claude."
echo "Next, by hand: open $ISSUE > DeskSafe panel > tick 'This is a test request' > Run Live Check > screenshot."
