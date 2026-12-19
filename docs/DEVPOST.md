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
5. Reply Guard checks every draft before a person can send it: other-project issue keys, internal links, secrets and internal markers block the send; emails and private IPs need confirmation.
6. Leak Scan (read-only) checks a request's existing public comments for likely leaks, and an agent tool exposes it.
7. Every write is stored in a hash-chained audit log on the request (HMAC-signed with a key you set). Editing or deleting an entry is detected.
8. Customer View shows, comment by comment, what the customer would see and what is hidden, with leak flags on the comment. The audit history can be downloaded as a report that states whether it was edited. The panel follows Jira's light or dark theme.
9. Live Check asks the real Jira site, as the app and as the user, whether it keeps a DeskSafe note internal, and shows the answer. Safety Check replays 8 attacks against the real code with a fake in-memory Jira, so a judge can watch each one stopped.

**What it is not:** a firewall for the whole site. It protects writes that go through its own tools; another app or tool can bypass it. A comment Jira wrongly publishes is removed within seconds, but an email already sent cannot be recalled.

**Compared with Marketplace apps:** AI reply assistants such as AI Agent Assist and Onviya draft replies with their own AI. DeskSafe does not write replies for you; it makes whatever Rovo agents write safe to put in front of a customer. [VERIFY wording after checking the listings again before submitting]

## How we built it
- Forge app: 5 `action` modules shared by one `rovo:skill`, one `rovo:agent` and one `rovo:mcp` server.
- Deterministic core, no LLM in the write path, so no Forge LLM cost and no non-determinism where safety matters.
- Custom UI issue panel (React) with Leak Shield, draft approval and the agent activity timeline.
- Runs on Atlassian: no external servers, no egress [VERIFY with `forge lint`].
- 24 automated tests cover fail-closed logic, idempotency, Reply Guard, Leak Scan and audit tamper detection.
- Deterministic rules only: Reply Guard and Leak Scan use patterns and phrase matching, not an LLM.

## Challenges
- Comment visibility on JSM is split across two APIs. We use the platform comment API with the
  `sd.public.comment` property and verify by read-back rather than trusting a success response.
- External MCP exposure is Preview and has a known tool-listing issue [VERIFY].

## Accomplishments
[FILL after the spike, only with captured evidence] A note that Jira publishes by mistake is detected by read-back and removed. Offline we tested the logic against a simulated Jira; the live result goes here.

## What we learned
A success response is not proof. For anything customer-facing, read the result back.

## What's next
Per-project policies, scheduled leak scans, Marketplace listing.

## Instructions for judges
1. Use a Forge demo site (`forge site provision`) or any site with Rovo and JSM. [VERIFY exact wording]
2. Open the installation link, choose Jira, accept the scopes.
3. Create a request in a JSM project, then open Rovo Chat > DeskSafe Triage and say "Triage HELP-1".
4. Open the request: the DeskSafe panel shows the Leak Shield, the draft reply and the activity timeline.
5. The reply is only sent when you press Approve and send.

## Technology requirement
Forge app with a manifest and Forge modules: `rovo:agent`, `rovo:skill`, `action` (5), `rovo:mcp`,
`jira:issuePanel`, `function`.
