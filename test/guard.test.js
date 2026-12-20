import test from 'node:test';
import assert from 'node:assert/strict';
import { scanReply } from '../src/lib/replyGuard.js';
import { appendAudit, verifyChain, AUDIT_PROPERTY } from '../src/lib/audit.js';
import { writeInternalNote, saveDraftReply, approveDraft, SafeWriteError } from '../src/lib/safeWrite.js';

function port() {
  const props = new Map();
  const comments = new Map();
  let n = 0;
  return {
    props, comments,
    async addComment(k, adf, { internal }) { const id = String(++n); comments.set(id, { id, jsdPublic: !internal, adf }); return { id }; },
    async getComment(k, id) { return comments.get(id); },
    async deleteComment(k, id) { comments.delete(id); },
    async getProperty(k, p) { return props.has(p) ? structuredClone(props.get(p)) : null; },
    async setProperty(k, p, v) { props.set(p, structuredClone(v)); },
  };
}

test('guard blocks internal links, foreign issue keys, secrets and internal markers', () => {
  const r = scanReply('See https://acme.atlassian.net/browse/ENG-402 and ENG-402. key AKIAABCDEFGHIJKLMNOP. [internal] password: hunter22x', { issueKey: 'HELP-7' });
  const types = r.findings.map((f) => f.type);
  assert.equal(r.blocked, true);
  for (const t of ['internal_link', 'other_project_issue_key', 'secret', 'internal_marker']) assert.ok(types.includes(t), t);
  assert.ok(r.findings.every((f) => !f.match.includes('hunter22x')), 'matches are masked');
});

test('guard allows a clean reply, own-project keys and portal links; warns on email', () => {
  const clean = scanReply('Hi Sam, your request HELP-7 is fixed. Details: https://acme.atlassian.net/servicedesk/customer/portal/1/HELP-7', { issueKey: 'HELP-7' });
  assert.equal(clean.blocked, false);
  assert.equal(clean.needsConfirm, false);
  const mail = scanReply('Contact sam@example.com', { issueKey: 'HELP-7' });
  assert.equal(mail.blocked, false);
  assert.equal(mail.needsConfirm, true);
});

test('approve is refused while a blocking finding remains, and nothing is posted', async () => {
  const p = port();
  await saveDraftReply(p, { issueKey: 'HELP-7', text: 'Root cause in ENG-402, see https://acme.atlassian.net/browse/ENG-402', actor: 'agent' });
  await assert.rejects(approveDraft(p, { issueKey: 'HELP-7', actor: 'human' }), (e) => e instanceof SafeWriteError && e.code === 'GUARD_BLOCKED');
  assert.equal(p.comments.size, 0);
  const ok = await approveDraft(p, { issueKey: 'HELP-7', editedText: 'We found the cause and fixed it.', actor: 'human' });
  assert.equal(ok.ok, true);
  assert.equal(p.comments.size, 1);
});

test('warn-level findings need explicit acknowledgement', async () => {
  const p = port();
  await saveDraftReply(p, { issueKey: 'HELP-7', text: 'Write to sam@example.com', actor: 'agent' });
  await assert.rejects(approveDraft(p, { issueKey: 'HELP-7', actor: 'human' }), (e) => e.code === 'GUARD_WARN');
  const ok = await approveDraft(p, { issueKey: 'HELP-7', actor: 'human', acknowledge: true });
  assert.equal(ok.ok, true);
});

test('audit chain verifies, and editing or deleting an entry is detected', async () => {
  const p = port();
  for (let i = 0; i < 4; i++) await appendAudit(p, 'HELP-1', { action: 'x', i }, 'k1');
  assert.equal(verifyChain(p.props.get(AUDIT_PROPERTY), 'k1').ok, true);

  const edited = structuredClone(p.props.get(AUDIT_PROPERTY));
  edited.entries[1].ok = true;
  assert.equal(verifyChain(edited, 'k1').ok, false);

  const dropped = structuredClone(p.props.get(AUDIT_PROPERTY));
  dropped.entries.splice(1, 1);
  assert.equal(verifyChain(dropped, 'k1').ok, false);

  assert.equal(verifyChain(p.props.get(AUDIT_PROPERTY), 'wrong-key').ok, false, 'HMAC key matters');
});

test('audit chain stays valid after the 40-entry cap trims old entries', async () => {
  const p = port();
  for (let i = 0; i < 45; i++) await appendAudit(p, 'HELP-1', { action: 'x', i }, 'k1');
  const a = p.props.get(AUDIT_PROPERTY);
  assert.equal(a.entries.length, 40);
  assert.equal(verifyChain(a, 'k1').ok, true);
});

test('duplicate internal note within the window is not written twice', async () => {
  const p = port();
  const a = await writeInternalNote(p, { issueKey: 'HELP-1', text: 'Same note' });
  const b = await writeInternalNote(p, { issueKey: 'HELP-1', text: 'Same note' });
  assert.equal(b.duplicate, true);
  assert.equal(b.commentId, a.commentId);
  assert.equal(p.comments.size, 1);
});

test('a note that is in flight (unknown result) is not retried blindly', async () => {
  const p = port();
  const text = 'Stuck note';
  const { createHash } = await import('node:crypto');
  const ik = createHash('sha256').update('HELP-1\n' + text).digest('hex').slice(0, 24);
  p.props.set('desksafe.idem', { [ik]: { status: 'inflight', t: Date.now() } });
  await assert.rejects(writeInternalNote(p, { issueKey: 'HELP-1', text }), (e) => e.code === 'DUPLICATE_IN_FLIGHT');
  assert.equal(p.comments.size, 0);
});

test('a leaked note is removed and its idempotency slot is released for a retry', async () => {
  const p = port();
  const orig = p.addComment;
  p.addComment = async (k, adf) => orig(k, adf, { internal: false }); // platform ignores the flag
  await assert.rejects(writeInternalNote(p, { issueKey: 'HELP-1', text: 'Secret' }), (e) => e.code === 'VISIBILITY_NOT_CONFIRMED' && e.detail.removed === true);
  assert.equal(p.comments.size, 0);
  p.addComment = orig;
  const ok = await writeInternalNote(p, { issueKey: 'HELP-1', text: 'Secret' });
  assert.equal(ok.ok, true);
});

test('guard normalises zero-width characters and warns on spaced issue keys', () => {
  const hidden = scanReply('See ENG-4​02 for details', { issueKey: 'HELP-7' });
  assert.ok(hidden.findings.some((f) => f.type === 'other_project_issue_key'));
  const spaced = scanReply('Tracked in ENG 402', { issueKey: 'HELP-7' });
  assert.ok(spaced.findings.some((f) => f.type === 'possible_issue_key' && f.severity === 'warn'));
  assert.equal(scanReply('You got HTTP 500 earlier', { issueKey: 'HELP-7' }).findings.length, 0);
});

test('approve marks the draft sending, and restores pending if Jira fails', async () => {
  const p = port();
  await saveDraftReply(p, { issueKey: 'HELP-7', text: 'All fixed.', actor: 'agent' });
  const orig = p.addComment;
  p.addComment = async () => { throw new Error('jira down'); };
  await assert.rejects(approveDraft(p, { issueKey: 'HELP-7', actor: 'human' }), /jira down/);
  assert.equal(p.props.get('desksafe.draft').status, 'pending');
  p.addComment = orig;
  await approveDraft(p, { issueKey: 'HELP-7', actor: 'human' });
  await assert.rejects(approveDraft(p, { issueKey: 'HELP-7', actor: 'human' }), (e) => e.code === 'NO_PENDING_DRAFT');
  assert.equal(p.comments.size, 1);
});

test('audit append survives another writer overwriting the property', async () => {
  const { appendAudit, verifyChain } = await import('../src/lib/audit.js');
  const store = {};
  let n = 0;
  const port = {
    getProperty: async () => store.v ?? null,
    setProperty: async (_k, _p, v) => {
      n++;
      if (n === 1) {
        // a rival writer lands first and our value is lost
        const rs = {};
        await appendAudit({ getProperty: async () => null, setProperty: async (_a, _b, x) => { rs.v = x; } }, 'HELP-1', { action: 'rival' });
        store.v = rs.v;
      } else store.v = v;
    },
  };
  assert.equal(await appendAudit(port, 'HELP-1', { action: 'mine' }), true);
  assert.deepEqual(store.v.entries.map((e) => e.action), ['rival', 'mine']);
  assert.equal(verifyChain(store.v).ok, true);
});
