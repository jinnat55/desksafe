// DeskSafe core: fail-closed writes to Jira Service Management requests.
// Pure logic. All Jira access goes through an injected `port` so it can be unit-tested.
//
// Guarantees:
//  1. An "internal note" is never left public: after posting we read the comment back and
//     confirm it is internal. If that cannot be confirmed, the comment is deleted and the
//     call fails (fail-closed).
//  2. Field updates are validated against editmeta and verified by read-back with a diff.
//  3. Public replies are never sent by an agent. Agents only save drafts; a human sends
//     from the issue panel.
//  4. Every write is appended to an audit log stored on the issue.

import { createHash } from 'node:crypto';
import { textToAdf } from './adf.js';
import { AUDIT_PROPERTY, appendAudit } from './audit.js';
import { scanReply } from './replyGuard.js';

export { AUDIT_PROPERTY };

export const IDEM_PROPERTY = 'desksafe.idem';
const IDEM_WINDOW_MS = 10 * 60 * 1000;
export const DRAFT_PROPERTY = 'desksafe.draft';
const NOTE_MAX_CHARS = 20000;

export class SafeWriteError extends Error {
  constructor(code, message, detail) {
    super(message);
    this.code = code;
    this.detail = detail;
  }
}

function assertIssueKey(issueKey) {
  if (typeof issueKey !== 'string' || !/^[A-Z][A-Z0-9_]+-\d+$/.test(issueKey.trim())) {
    throw new SafeWriteError('BAD_ISSUE_KEY', `"${issueKey}" is not a valid issue key (example: HELP-12).`);
  }
  return issueKey.trim();
}

function assertText(text, label) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new SafeWriteError('EMPTY_TEXT', `${label} is empty.`);
  }
  if (text.length > NOTE_MAX_CHARS) {
    throw new SafeWriteError('TOO_LONG', `${label} is longer than ${NOTE_MAX_CHARS} characters.`);
  }
  return text;
}

// Decide from a read-back comment whether it is internal.
// Returns true | false | null (null = cannot tell).
export function isInternal(comment) {
  if (!comment || typeof comment !== 'object') return null;
  if (typeof comment.jsdPublic === 'boolean') return comment.jsdPublic === false;
  const props = comment.properties;
  if (Array.isArray(props)) {
    const p = props.find((x) => x.key === 'sd.public.comment');
    if (p && p.value && typeof p.value.internal === 'boolean') return p.value.internal === true;
  }
  return null;
}

async function safeAudit(port, issueKey, entry) {
  try {
    await appendAudit(port, issueKey, entry);
  } catch (e) {
    // Auditing must never turn a verified write into a failure, but we surface it.
    return { auditWarning: `Audit log not saved: ${e.message}` };
  }
  return {};
}

// --- 1. Internal note (fail-closed, idempotent) ---------------------------------------------
// Honest limit: the note is created first and verified second. If the platform wrongly publishes it,
// DeskSafe removes it within seconds, but it cannot recall a notification that already went out.
// docs/SPIKE.md test 2 measures which API path honours "internal" at creation time.
function idemKey(issueKey, text) {
  return createHash('sha256').update(issueKey + '\n' + text.trim()).digest('hex').slice(0, 24);
}

async function loadIdem(port, key) {
  const now = Date.now();
  const raw = (await port.getProperty(key, IDEM_PROPERTY)) || {};
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => v && now - v.t < IDEM_WINDOW_MS));
}

async function saveIdem(port, key, map) {
  const newest = Object.entries(map).sort((a, b) => b[1].t - a[1].t).slice(0, 20);
  try {
    await port.setProperty(key, IDEM_PROPERTY, Object.fromEntries(newest));
  } catch (_) {
    /* best effort */
  }
}

export async function writeInternalNote(port, { issueKey, text, actor = 'agent' }) {
  const key = assertIssueKey(issueKey);
  assertText(text, 'Note');

  const ik = idemKey(key, text);
  const idem = await loadIdem(port, key);
  if (idem[ik]) {
    if (idem[ik].status === 'done') {
      return { ok: true, issueKey: key, commentId: idem[ik].commentId, visibility: 'internal', verified: true, duplicate: true };
    }
    throw new SafeWriteError(
      'DUPLICATE_IN_FLIGHT',
      'The same note was started a moment ago and its result is unknown. Open the request and check before retrying; DeskSafe does not retry blindly.',
    );
  }
  idem[ik] = { status: 'inflight', t: Date.now() };
  await saveIdem(port, key, idem);

  const created = await port.addComment(key, textToAdf(text), { internal: true });
  const commentId = created && created.id;
  if (!commentId) {
    delete idem[ik];
    await saveIdem(port, key, idem);
    throw new SafeWriteError('NO_COMMENT_ID', 'Jira did not return a comment id; nothing was confirmed.');
  }

  let verdict = null;
  let readBackError = null;
  try {
    const back = await port.getComment(key, commentId);
    verdict = isInternal(back);
  } catch (e) {
    readBackError = e.message;
  }

  if (verdict !== true) {
    // Fail closed: remove the comment so nothing stays visible to the customer.
    let removed = false;
    try {
      await port.deleteComment(key, commentId);
      removed = true;
    } catch (_) {
      removed = false;
    }
    delete idem[ik];
    await saveIdem(port, key, idem);
    await safeAudit(port, key, {
      action: 'internal_note',
      actor,
      ok: false,
      commentId,
      reason: verdict === false ? 'comment_was_public' : 'visibility_unconfirmed',
      removed,
    });
    throw new SafeWriteError(
      'VISIBILITY_NOT_CONFIRMED',
      removed
        ? 'Could not confirm the note is internal, so it was removed. If Jira already sent a notification, that email cannot be recalled.'
        : 'Could not confirm the note is internal and it could NOT be removed. Open the request now and delete comment ' + commentId + '.',
      { commentId, verdict, readBackError, removed },
    );
  }

  idem[ik] = { status: 'done', commentId, t: Date.now() };
  await saveIdem(port, key, idem);
  const audit = await safeAudit(port, key, { action: 'internal_note', actor, ok: true, commentId });
  return { ok: true, issueKey: key, commentId, visibility: 'internal', verified: true, ...audit };
}

// --- 2. Field updates with validation + diff -----------------------------------------------
export async function updateFields(port, { issueKey, fields, actor = 'agent' }) {
  const key = assertIssueKey(issueKey);
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || !Object.keys(fields).length) {
    throw new SafeWriteError('NO_FIELDS', 'No fields were provided.');
  }
  const names = Object.keys(fields);

  const meta = await port.getEditMeta(key); // { fieldId: { name, operations } }
  const rejected = names.filter((f) => !meta[f] || !(meta[f].operations || []).includes('set'));
  if (rejected.length) {
    throw new SafeWriteError(
      'FIELD_NOT_EDITABLE',
      `These fields are not editable on this request, nothing was changed: ${rejected.join(', ')}.`,
      { rejected },
    );
  }

  const before = await port.getFields(key, names);
  await port.putFields(key, fields);
  const after = await port.getFields(key, names);

  const diff = names.map((f) => {
    const wanted = fields[f];
    const got = after[f];
    return {
      field: f,
      label: meta[f].name,
      before: before[f] ?? null,
      after: got ?? null,
      applied: sameValue(wanted, got),
    };
  });
  const allApplied = diff.every((d) => d.applied);
  const audit = await safeAudit(port, key, {
    action: 'update_fields',
    actor,
    ok: allApplied,
    fields: names,
  });
  if (!allApplied) {
    throw new SafeWriteError(
      'READBACK_MISMATCH',
      'Jira accepted the update but the value read back differs for: ' + diff.filter((d) => !d.applied).map((d) => d.field).join(', ') + '.',
      { diff },
    );
  }
  return { ok: true, issueKey: key, diff, ...audit };
}

// Compare a requested value with what Jira returned (handles {value}/{id}/{name}/arrays).
export function sameValue(wanted, got) {
  const norm = (v) => {
    if (v == null) return null;
    if (Array.isArray(v)) return v.map(norm).sort();
    if (typeof v === 'object') {
      if ('value' in v) return String(v.value);
      if ('name' in v) return String(v.name);
      if ('id' in v) return String(v.id);
      if ('accountId' in v) return String(v.accountId);
      return JSON.stringify(v);
    }
    return String(v);
  };
  return JSON.stringify(norm(wanted)) === JSON.stringify(norm(got));
}

// --- 3. Draft customer reply (agents can only draft) --------------------------------------
export async function saveDraftReply(port, { issueKey, text, actor = 'agent' }) {
  const key = assertIssueKey(issueKey);
  assertText(text, 'Draft');
  const scan = scanReply(text, { issueKey: key });
  const draft = { text, actor, createdAt: new Date().toISOString(), status: 'pending', findings: scan.findings };
  await port.setProperty(key, DRAFT_PROPERTY, draft);
  const audit = await safeAudit(port, key, { action: 'draft_reply', actor, ok: true });
  return {
    ok: true,
    issueKey: key,
    status: 'pending_human_approval',
    note: 'Saved as a draft. It has NOT been sent. A support agent must approve it in the DeskSafe panel.',
    guard: scan.blocked ? 'blocked_until_edited' : scan.needsConfirm ? 'needs_confirmation' : 'clean',
    findings: scan.findings,
    ...audit,
  };
}

// --- 4. Human approval -> public reply (called from the UI, as the signed-in user) ----------
export async function approveDraft(port, { issueKey, editedText, actor, acknowledge = false }) {
  const key = assertIssueKey(issueKey);
  const draft = await port.getProperty(key, DRAFT_PROPERTY);
  if (!draft || draft.status !== 'pending') {
    throw new SafeWriteError('NO_PENDING_DRAFT', 'There is no pending draft to send.');
  }
  const text = assertText(editedText ?? draft.text, 'Reply');
  const scan = scanReply(text, { issueKey: key });
  if (scan.blocked) {
    throw new SafeWriteError('GUARD_BLOCKED', 'The reply contains content that must not reach a customer. Edit it and try again.', { findings: scan.findings });
  }
  if (scan.needsConfirm && !acknowledge) {
    throw new SafeWriteError('GUARD_WARN', 'Please confirm the highlighted items are meant for the customer.', { findings: scan.findings });
  }
  // Mark the draft as sending first, so a double click cannot send twice. Not a true lock (Jira properties
  // have no compare-and-set), but it closes the common case. On failure the draft goes back to pending.
  await port.setProperty(key, DRAFT_PROPERTY, { ...draft, status: 'sending' });
  let created;
  try {
    created = await port.addComment(key, textToAdf(text), { internal: false });
  } catch (e) {
    await port.setProperty(key, DRAFT_PROPERTY, { ...draft, status: 'pending' });
    throw e;
  }
  if (!created || !created.id) {
    await port.setProperty(key, DRAFT_PROPERTY, { ...draft, status: 'pending' });
    throw new SafeWriteError('NO_COMMENT_ID', 'Jira did not confirm the reply.');
  }
  await port.setProperty(key, DRAFT_PROPERTY, { ...draft, status: 'sent', sentBy: actor, sentAt: new Date().toISOString() });
  await safeAudit(port, key, { action: 'public_reply_sent', actor, ok: true, commentId: created.id, approvedBy: actor });
  return { ok: true, commentId: created.id, visibility: 'public' };
}

export async function discardDraft(port, { issueKey, actor }) {
  const key = assertIssueKey(issueKey);
  const draft = await port.getProperty(key, DRAFT_PROPERTY);
  if (!draft || draft.status !== 'pending') return { ok: true, discarded: false };
  await port.setProperty(key, DRAFT_PROPERTY, { ...draft, status: 'discarded', by: actor });
  await safeAudit(port, key, { action: 'draft_discarded', actor, ok: true });
  return { ok: true, discarded: true };
}

// --- 5. Read the request (form answers, fall back to fields) ----------------------------
export async function readRequestForm(port, { issueKey }) {
  const key = assertIssueKey(issueKey);
  const issue = await port.getIssueSummary(key);
  let form = null;
  let formError = null;
  try {
    form = await port.getFormAnswers(key); // null when the request has no form
  } catch (e) {
    formError = e.message;
  }
  return {
    ok: true,
    issueKey: key,
    summary: issue.summary,
    requestType: issue.requestType,
    description: issue.description,
    formAnswers: form,
    formStatus: form ? 'read' : formError ? 'unavailable' : 'none',
    ...(formError ? { formNote: `Form could not be read (${formError}). Use the request fields instead.` } : {}),
  };
}
