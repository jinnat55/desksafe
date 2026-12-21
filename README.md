# DeskSafe

A safety layer for Rovo agents in Jira Service Management: internal notes are verified internal, customer replies
need a human, and nothing leaves without a check. Codegeist 2026 entry (Business Teams, bonus: Best Agents).

## Status (16 Dec 2026)
- Logic is tested offline: `npm test` runs 34 tests; `app.rovo` metadata is set. The panel builds with `cd static/panel && npm run build`.
- **Not yet verified on a real site**: everything that talks to Jira, Rovo, Forms API and MCP. Run `docs/SPIKE.md`
  (Codespaces ready: `.devcontainer`) and `node scripts/probe.mjs HELP-1`.

## What it does
- Fail-closed internal notes: write, read back, delete and error if not confirmed internal. Idempotent (no duplicate on retry).
- Field updates: editable check, write, read back, before/after diff.
- Agents can only draft replies. A human approves in the panel, as themselves.
- Reply Guard: blocks drafts with other-project issue keys, internal links, secrets, internal markers; warns on emails and private IPs.
- Leak Scan (read-only): flags existing public comments that look like leaks.
- Hash-chained audit log (HMAC-signed if `DESKSAFE_AUDIT_KEY` is set). Tamper-evident, not tamper-proof.
- Live Check: on the real site, writes a test note as the app and as the user, reads it back, deletes it, and reports what Jira says (also tests Forms API and comment list).
- Customer View: lists a request's comments the way the customer would meet them (visible, hidden, unknown) with any Leak Scan flags on the comment.
- Audit report: one click downloads the request's audit history as JSON with the chain check result.
- Safety Check: replays 8 attacks against the real code with a fake in-memory Jira.
- Panel follows Jira's light and dark theme. It has four tabs (Overview, Customer, Checks, Activity) and a 3D Leak Shield scene made with CSS only (violet palette by default; `ocean` and `gold` palettes are in `depth.css`) (no WebGL), which sways, follows the pointer and respects reduced-motion.

## How it fits together
```mermaid
flowchart LR
  A[Rovo agent or any MCP client] -->|actions: internal note, fields, draft, leak scan| B[DeskSafe actions]
  B --> C[safeWrite: write, read back, delete if not internal]
  C --> D[(Jira request: comments and properties)]
  C --> E[Hash-chained audit log on the request]
  F[Person in the issue panel] -->|Approve and send, as themselves| G[Reply Guard]
  G -->|clean or acknowledged| D
  F --> H[Leak Scan, Customer View, Live Check]
  H --> D
```
Agents can only reach the left side. The only path to a public customer reply goes through a person and Reply Guard.

## Limits (we state these everywhere)
- DeskSafe protects writes that go through its own tools. Another app or tool can bypass it.
- A leaked comment is removed within seconds, but an email Jira already sent cannot be recalled.
- Jira properties have no atomic compare-and-set. The audit log re-reads after each write and retries if another writer overwrote it. The 10-minute duplicate-note guard is not atomic, so two identical calls at the same instant could both write.
- Rules catch common patterns, not every possible leak. "No findings" is not proof.

## Layout
- `manifest.yml` agent, skill, 5 actions, MCP server, issue panel
- `src/lib/safeWrite.js`, `audit.js`, `replyGuard.js`, `leakScan.js`, `safetyCheck.js` tested logic
- `src/lib/jiraPort.js` Forge API calls (verified in the spike)
- `src/index.js` action handlers and panel resolver
- `skills/jsm-safe-triage/SKILL.md` the reusable skill
- `static/panel` Custom UI panel (`dist/index.html?preview=1` shows demo data)
- `scripts/probe.mjs` live API probe, `.devcontainer` Codespaces setup, `docs/` plans and drafts
