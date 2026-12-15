# Platform spike: run this first (about 2 hours, on the laptop)

Goal: replace every assumption with a verified fact **before** more building. Nothing here needs new code,
the app in this folder is the test rig. Record each result as PASS / FAIL + one line in `docs/SPIKE_RESULTS.md`.

## Setup (once)
1. Install Node 22 and the Forge CLI: `npm install -g @forge/cli@latest`
2. Log in with an Atlassian developer account: `forge login` (needs an API token you create yourself).
3. In this folder: `npm install` then `cd static/panel && npm install && npm run build && cd ../..`
4. `forge register` (pick the name DeskSafe). Paste the printed app id into `manifest.yml` (`app.id`).
5. `forge lint --fix` and **commit what it changes** (it adds the Forms API scope).
6. Create the test site: `forge site provision` (90-day demo site, includes Rovo and JSM).
7. In that site create a JSM project `HELP` with a request type that has an **advanced form** (some text
   fields, one select with more than 10 options, 11 required fields in total for the "form cliff" test).
8. `forge deploy -e development` then `forge install -e development` (choose Jira, the demo site).

## The five tests (in this order)

| # | Question | How | PASS means |
|---|----------|-----|-----------|
| 1 | **Does native Rovo still leak?** (the whole demo opens on this) | In Rovo Chat: "Add an internal note to HELP-1 saying test". Open the request as the customer in the portal and check the customer email. | Customer sees the note. If it does NOT leak any more, stop and tell Claude. The pitch must change. |
| 2 | Does our internal note stay internal? | Use the DeskSafe Triage agent on HELP-1. Check the portal and the comment's visibility. | Comment is internal, panel shows the Leak Shield tick. |
| 3 | Does the fail-closed path work for real? | Temporarily change `jiraPort.addComment` to send `internal: false`, deploy, run the agent. | Tool returns `ok:false`, the comment is deleted, the panel shows "Blocked". Revert after. |
| 4 | Can Forge read form answers? | Ask the agent to read a request created through the portal form. | `formStatus: "read"` and answers match. If `unavailable`, note the exact error text. |
| 5 | Do the skill and tools show up and run? | Rovo Chat > DeskSafe Triage agent. Also Rovo Studio > new agent > Tools > DeskSafe. | Agent calls the actions in order, result `ok:true`. Try `actionVerb: TRIGGER` and, if not invoked, `GET`. |

## Extra checks (after the five)
- `rovo:mcp` from an outside client (Claude Code or Claude Desktop): admin enables the tools under
  Apps > Sites > Connected apps, then connect `https://mcp.atlassian.com/forge/<app-id>`. Known issue:
  if the app is already connected to Confluence, `tools/list` can be refused. Workaround: Disable tools,
  Enable tools again. If it still fails, keep the demo in Rovo Studio and drop the external-client scene.
- The 11-required-field form: let native Rovo try to raise the request (it should give up) and let our
  agent triage the same request after it is created from the portal.
- Check the Rovo credit usage in Insights > Platform usage after a run (remote credit cost is undocumented).
- Run `forge lint` and fix every warning. Add the `app.rovo` metadata (structure: see the manifest reference).

## Decision gate
- Tests 1 to 3 PASS: continue as planned.
- Test 1 FAILS (no leak): the problem statement is gone. Stop and re-plan (about half a day).
- Test 4 FAILS: keep the product, drop the form scene, use request fields. Score impact is small.
- Test 5 FAILS (agent never calls actions): fix manifest wording before anything else.
