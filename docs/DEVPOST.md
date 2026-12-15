# Devpost submission draft (English). Facts marked [VERIFY] must be filled after the spike.

**Name:** DeskSafe
**Tagline:** Let AI agents work in your service desk without ever leaking an internal note.
**Category:** Apps for Business Teams (support)
**Bonus:** Best Agents (reusable `rovo:skill` + `rovo:action` modules, plus a `rovo:agent`)
**Also uses:** `rovo:mcp` (Preview), `jira:issuePanel` (Custom UI)

## Inspiration
Rovo comments on Jira Service Management requests have been reported to post as public when the agent was
asked for an internal note (Atlassian issue ROVO-297, still reported in September 2026; the Atlassian MCP
server has the same report in issue 139). A customer can receive an email with the support team's private
thinking. Teams that want agents in their service desk need writes they can trust.

## What it does
1. A DeskSafe Triage agent reads a request including the customer's form answers [VERIFY form read].
2. It writes an internal note. DeskSafe reads the comment back and only accepts the write if Jira confirms it is
   internal. If not, the comment is deleted and the agent receives a clear error (fail-closed).
3. Fields are validated as editable, updated, read back, and returned as a before/after diff.
4. Agents can only draft customer replies. A human approves and sends from the DeskSafe panel, as themselves.
5. Every write is stored in an audit log on the request, shown as the panel's activity timeline.

## How we built it
- Forge app: 4 `action` modules shared by one `rovo:skill`, one `rovo:agent` and one `rovo:mcp` server.
- Deterministic core, no LLM in the write path, so no Forge LLM cost and no non-determinism where safety matters.
- Custom UI issue panel (React) with Leak Shield, draft approval and the agent activity timeline.
- Runs on Atlassian: no external servers, no egress [VERIFY with `forge lint`].
- 11 automated tests cover the fail-closed logic, including the simulated leak.

## Challenges
- Comment visibility on JSM is split across two APIs. We use the platform comment API with the
  `sd.public.comment` property and verify by read-back rather than trusting a success response.
- External MCP exposure is Preview and has a known tool-listing issue [VERIFY].

## Accomplishments
Verified fail-closed behaviour: a note that Jira publishes by mistake is removed before it matters.

## What we learned
A success response is not proof. For anything customer-facing, read the result back.

## What's next
Retroactive leak scan of existing requests, per-project policies, Marketplace listing.

## Instructions for judges
1. Use a Forge demo site (`forge site provision`) or any site with Rovo and JSM. [VERIFY exact wording]
2. Open the installation link, choose Jira, accept the scopes.
3. Create a request in a JSM project, then open Rovo Chat > DeskSafe Triage and say "Triage HELP-1".
4. Open the request: the DeskSafe panel shows the Leak Shield, the draft reply and the activity timeline.
5. The reply is only sent when you press Approve and send.

## Technology requirement
Forge app with a manifest and Forge modules: `rovo:agent`, `rovo:skill`, `action` (4), `rovo:mcp`,
`jira:issuePanel`, `function`.
