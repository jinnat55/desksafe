# DeskSafe

Fail-closed write layer for Rovo agents in Jira Service Management. Codegeist 2026 entry.

## Status (15 Dec 2026)
- Written offline. **Never deployed**: Forge CLI and a site were not available.
- Verified here: logic tests (`npm test`, 11 pass) and the panel UI build (`npm run ui:build`).
- Not verified: everything that talks to Jira, Rovo, the Forms API and MCP. See `docs/SPIKE.md`.

## Layout
- `manifest.yml` agent, skill, 4 actions, MCP server, issue panel
- `src/lib/safeWrite.js` the safety logic (tested)
- `src/lib/jiraPort.js` Forge API calls (to be verified in the spike)
- `src/index.js` action handlers and panel resolver
- `skills/jsm-safe-triage/SKILL.md` the reusable skill
- `static/panel` Custom UI panel (open `dist/index.html?preview=1` to see it with demo data)
- `docs/` spike plan, demo script, Devpost draft, panel screenshot
