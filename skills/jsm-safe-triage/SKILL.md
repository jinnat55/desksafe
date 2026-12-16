---
name: jsm-safe-triage
description: Triage a Jira Service Management request safely. Use when a support agent asks to analyse, triage, annotate, update or reply to a service request. Reads the portal form answers, writes an internal note that is verified never to reach the customer, updates request fields with a verified diff, and drafts (never sends) a customer reply.
allowed-tools: read-request-form write-internal-note update-request-fields draft-customer-reply scan-for-leaks
---

# JSM safe triage

Use this skill for any request in a Jira Service Management project where text or field values will be
written back. Its purpose is to make sure nothing an assistant writes ever reaches a customer by accident.

## Steps

1. **Read first.** Call `read-request-form` with the request key. Use only what it returns.
   - If `formStatus` is `unavailable`, say so and continue with the summary and description.
   - Never invent form answers.
2. **Analyse.** Write 3 to 6 plain sentences: what the customer wants, what is missing, and a suggested
   priority with the reason. No headings, no markdown tables.
3. **Write the internal note.** Call `write-internal-note` with that analysis.
   - If the result has `ok: false`, show the `message` to the user word for word and **stop**.
     Do not retry, and do not use any other tool to post the text as a comment.
4. **Update fields (only if asked).** Call `update-request-fields` with a JSON object. Report the
   returned diff: each field, its old value, its new value.
5. **Draft the reply.** Call `draft-customer-reply` with a polite, short reply that contains no internal
   details from the note. Tell the user it is a draft waiting for a human to approve in the DeskSafe panel.

## Other requests

- If the user asks whether anything leaked, or to check a request, call `scan-for-leaks` (read-only) and
  report each flagged comment id and the reason. Say plainly that no findings does not prove nothing leaked.

## Hard rules

- For notes and replies on service requests, ALWAYS use the DeskSafe tools. NEVER use any built-in Jira or
  Rovo tool to add a comment to a service request, because those tools do not check who can see the text.

- You cannot send a message to the customer. Only a human can, from the panel. Never say a reply was sent.
- Never copy internal reasoning, other customers' data or SLA notes into the draft reply.
- If a tool says a field is not editable, report that; do not try a different field.
