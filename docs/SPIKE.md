# Platform spike: run this first (about 2 hours, in GitHub Codespaces)

Goal: replace every assumption with a verified fact **before** more building. The app in this folder is the test rig.
Record each result as PASS / FAIL + one line in `docs/SPIKE_RESULTS.md`, then paste the results to Claude.

## Setup (once, nothing on your laptop)
0. On GitHub open the `desksafe` repo > Code > Codespaces > Create codespace on main. Wait until the terminal is ready
   (it installs Node 22, the Forge CLI and builds the panel).
1. Create an Atlassian API token for this test only (id.atlassian.com > Security > API tokens). You will revoke it at the end.
2. In the terminal: `forge login` (paste your email and the token when asked).
3. `forge register` (name DeskSafe). Paste the printed app id into `manifest.yml` (`app.id`).
4. `forge lint --fix` and commit what it changes (it adds the Forms API scope).
5. `forge site provision` (90-day demo site with Rovo and JSM).
6. In that site create a JSM project `HELP` with a request type that has an **advanced form** (some text
   fields, one select with more than 10 options, 11 required fields in total for the "form cliff" test).
   Create one request `HELP-1` from the portal as a test customer.
7. `forge deploy -e development` then `forge install -e development` (choose Jira, the demo site).
8. **Probe (5 minutes, answers the central question at API level):**
   `JIRA_SITE=https://<your-site>.atlassian.net JIRA_EMAIL=<email> JIRA_TOKEN=<token> node scripts/probe.mjs HELP-1`
   It creates two throwaway comments, reads each back, prints what Jira says, and deletes them. Paste the output to Claude.
   Use only a test request. Never put the token in a file or a chat.

## Fastest path: Live Check (inside the app, as the real identities)
After step 7, open a **test** request, find the DeskSafe panel, tick "This is a test request" and press **Run Live Check**.
It writes a short note as the app identity and as you, reads each back, deletes it, and also tests the Forms API and the comment list.
Screenshot the result. This answers tests 2, 3 (identity part) and 4 directly. `probe.mjs` only tests your own identity, Live Check tests the app identity too.

## The five tests (in this order)

| # | Question | How | PASS means |
|---|----------|-----|-----------|
| 1 | **Does native Rovo still leak?** (the whole demo opens on this) | In Rovo Chat: "Add an internal note to HELP-1 saying test". Open the request as the customer in the portal and check the customer email. | Customer sees the note. If it does NOT leak any more, stop and tell Claude. The pitch must change. |
| 2 | Does our internal note stay internal? | Use the DeskSafe Triage agent on HELP-1. Check the portal and the comment's visibility. | Comment is internal, panel shows the Leak Shield tick. |
| 3 | Does the fail-closed path work for real? | Temporarily change `jiraPort.addComment` to send `internal: false`, deploy, run the agent. | Tool returns `ok:false`, the comment is deleted, the panel shows "Blocked". Revert after. |
| 4 | Can Forge read form answers? | Ask the agent to read a request created through the portal form. | `formStatus: "read"` and answers match. If `unavailable`, note the exact error text. |
| 5 | Do the skill and tools show up and run? | Rovo Chat > DeskSafe Triage agent. Also Rovo Studio > new agent > Tools > DeskSafe. | Agent calls the actions in order, result `ok:true`. Try `actionVerb: TRIGGER` and, if not invoked, `GET`. |

## Also check (new features)
- Leak Scan: on HELP-1 add one internal note, then add a public comment copying a long sentence of it, press "Scan this request". Expect 1 finding.
- Audit: after a few agent runs press "Verify audit log". Set `forge variables set --encrypt DESKSAFE_AUDIT_KEY <random>` to get "signed".
- Safety Check: press "Run 8 attack tests", expect 8 of 8.
- Agent tool `scan-for-leaks`: ask the agent "Check HELP-1 for leaks".

## Extra checks (after the five)
- `rovo:mcp` from an outside client (Claude Code or Claude Desktop): admin enables the tools under
  Apps > Sites > Connected apps, then connect `https://mcp.atlassian.com/forge/<app-id>`. Known issue:
  if the app is already connected to Confluence, `tools/list` can be refused. Workaround: Disable tools,
  Enable tools again. If it still fails, keep the demo in Rovo Studio and drop the external-client scene.
- The 11-required-field form: let native Rovo try to raise the request (it should give up) and let our
  agent triage the same request after it is created from the portal.
- Check the Rovo credit usage in Insights > Platform usage after a run (remote credit cost is undocumented).
- 

## After the five tests pass (needed for the submission, see docs/SUBMISSION.md)
- `forge deploy -e production`, `forge install -e production`, then Developer console > Distribution > Sharing > installation link.
  The Devpost rules require an installation link for judges.

## Decision gate
- Tests 1 to 3 PASS: continue as planned.
- Test 1 FAILS (no leak): the problem statement is gone. Stop and re-plan (about half a day).
- Test 4 FAILS: keep the product, drop the form scene, use request fields. Score impact is small.
- Test 5 FAILS (agent never calls actions): fix manifest wording before anything else.
