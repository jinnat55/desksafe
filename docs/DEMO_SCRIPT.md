# DeskSafe demo video: 3:20 target (hard limit under 5:00), voiceover on every scene

Voice: calm, natural AI voice, English, around 150 words per minute. About 430 words in total.
Screen: only Atlassian product UI plus DeskSafe (no third-party logos). Captions on.

**[0:00 to 0:20] The problem**  (screen: customer inbox + Jira request)
"Support teams are letting AI agents write into their service desks. There is one mistake that is easy
to make and very hard to take back: an internal note that goes out to the customer. Here is Rovo, asked
to add an internal note. And here is the customer's email, with the note in it."

**[0:20 to 0:50] The same job with DeskSafe**  (screen: Rovo Chat, DeskSafe Triage agent, request HELP-1)
"This is DeskSafe, a Forge app. I ask the DeskSafe Triage agent to triage request HELP-1. It reads what
the customer typed in the portal form, then writes an internal analysis."
(screen: panel) "DeskSafe does not trust the write. It reads the comment back, and only when Jira
confirms it is internal does the Leak Shield turn green."

**[0:50 to 1:25] When something goes wrong**  (screen: test mode toggle, panel shows Blocked)
"Now I force the failure. Jira publishes the note as public. DeskSafe sees it in the read-back, deletes
the comment within seconds, and tells the agent. The customer saw nothing, and the audit log says why."

**[1:25 to 2:00] Fields and the reply**  (screen: field diff, draft in panel)
"The agent sets the priority and labels. Every field is checked as editable first, written, and read
back, so you get a before and after diff instead of a hopeful message. Then it drafts the customer
reply. A draft is all an agent can do. A person reads it, edits it if needed, and approves it, and it is
sent as that person."

**[2:00 to 2:20] The reply is checked too**  (screen: draft quoting ENG-402 and an internal link, Approve refused with the finding)
"Before a person can send a draft, Reply Guard reads it. Here it quotes an internal ticket and links to a page the customer cannot open. The send is blocked until it is edited."

**[2:20 to 2:40] Leak Scan and Safety Check**  (screen: Scan this request, Run 8 attack tests)
"Leak Scan checks comments that already exist. Safety Check replays eight attacks against the real code: eight of eight stopped. It runs on a fake Jira, so no customer data is involved."

**[2:40 to 2:55] Complex forms**  (screen: request with an 11-required-field form)
"Native Rovo gives up on forms with more than ten required fields. DeskSafe works from the request that
already exists, so a long form is not a problem."

**[2:55 to 3:10] Reusable everywhere**  (screen: Rovo Studio agent using the DeskSafe tools; if verified, an MCP client)
"The same four tools are a Rovo skill, so any Rovo agent can use them, and they are exposed over MCP."

**[3:10 to 3:20] Close**  (screen: Leak Shield tick, Runs on Atlassian)
"DeskSafe. Let agents work in your service desk, without worrying about who reads what they write."

## Production checklist (Claude does this after the spike passes)
- Seed the demo site: 4 requests (one with the long form), a customer account with a real inbox.
- Record screen in 1080p, scene by scene, so one retake never redoes everything.
- Voiceover text above is final; generate it with a natural voice, then cut to the voice timing.
- Upload to YouTube as Public, title "DeskSafe: Safe AI agents for Jira Service Management", check it
  plays while signed out. The Devpost form needs this link.
- Check against the video skill rules: first 15 seconds show the problem, no silent parts.

## Fallback opening (use if spike test 1 shows native Rovo no longer leaks)
Replace the 0:00 scene: "Ask Rovo to summarise internal ticket ENG-402 for the customer. It writes a friendly reply that
names the internal ticket and links to it. Nothing checks it before it goes out." Then show DeskSafe: the agent can only
draft, and Reply Guard blocks the same text. Do not claim Rovo leaks internal notes unless test 1 proved it on video.

## Council changes (16 Dec): use these when the spike has run
- Open on the attack, not on a clean UI: first frame is the red Reply Guard block on a draft that quotes ENG-402 and an internal link. Then explain.
- Show the contrast: the same prompt twice, once through Rovo's built-in comment tool, once through DeskSafe, with Leak Scan flagging the built-in result. Only claim what the recording shows.
- Prove it live: press Live Check on the test request and show Jira's real read-back for the app identity and for the user.
- Poster frame and closing shot: Safety Check "8 of 8 stopped" (say once that it is simulated), then Verify audit log, then edit one audit entry and show the chain turn red.
- Never say "Rovo leaks internal notes" unless the spike recording shows it.
