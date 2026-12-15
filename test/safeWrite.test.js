import test from 'node:test';
import assert from 'node:assert/strict';
import {
  writeInternalNote,
  updateFields,
  saveDraftReply,
  approveDraft,
  isInternal,
  sameValue,
  SafeWriteError,
  DRAFT_PROPERTY,
  AUDIT_PROPERTY,
} from '../src/lib/safeWrite.js';

// In-memory fake Jira. `leakMode` makes the platform ignore the internal flag (the real-world bug).
function fakePort({ leakMode = false, readBackFails = false, deleteFails = false, editable = ['priority', 'summary'] } = {}) {
  const comments = new Map();
  const props = new Map();
  const fields = { priority: { name: 'Medium' }, summary: 'Old' };
  let n = 0;
  return {
    comments,
    props,
    fields,
    async addComment(key, adf, { internal }) {
      const id = String(++n);
      comments.set(id, { id, jsdPublic: leakMode ? true : !internal, adf });
      return { id };
    },
    async getComment(key, id) {
      if (readBackFails) throw new Error('boom');
      return comments.get(id);
    },
    async deleteComment(key, id) {
      if (deleteFails) throw new Error('cannot delete');
      comments.delete(id);
    },
    async getEditMeta() {
      return Object.fromEntries(editable.map((f) => [f, { name: f, operations: ['set'] }]));
    },
    async getFields(key, names) {
      return Object.fromEntries(names.map((f) => [f, fields[f]]));
    },
    async putFields(key, f) {
      Object.assign(fields, f);
    },
    async getProperty(key, p) {
      return props.get(p) ?? null;
    },
    async setProperty(key, p, v) {
      props.set(p, v);
    },
  };
}

test('internal note stays internal and is verified by read-back', async () => {
  const port = fakePort();
  const r = await writeInternalNote(port, { issueKey: 'HELP-1', text: 'Customer is on the Pro plan.' });
  assert.equal(r.ok, true);
  assert.equal(r.visibility, 'internal');
  assert.equal(port.comments.get(r.commentId).jsdPublic, false);
  assert.equal(port.props.get(AUDIT_PROPERTY).entries.at(-1).ok, true);
});

test('LEAK: when the platform makes the note public, it is deleted and the call fails', async () => {
  const port = fakePort({ leakMode: true });
  await assert.rejects(
    () => writeInternalNote(port, { issueKey: 'HELP-1', text: 'secret' }),
    (e) => e instanceof SafeWriteError && e.code === 'VISIBILITY_NOT_CONFIRMED' && e.detail.removed === true,
  );
  assert.equal(port.comments.size, 0, 'no public comment may remain');
  assert.equal(port.props.get(AUDIT_PROPERTY).entries.at(-1).reason, 'comment_was_public');
});

test('read-back failure is treated as unconfirmed (fail-closed)', async () => {
  const port = fakePort({ readBackFails: true });
  await assert.rejects(() => writeInternalNote(port, { issueKey: 'HELP-1', text: 'x' }), /removed/);
  assert.equal(port.comments.size, 0);
});

test('if the leaked comment cannot be deleted, the error tells the human to delete it', async () => {
  const port = fakePort({ leakMode: true, deleteFails: true });
  await assert.rejects(
    () => writeInternalNote(port, { issueKey: 'HELP-1', text: 'x' }),
    (e) => e.detail.removed === false && /delete comment/.test(e.message),
  );
});

test('bad input is rejected before any write', async () => {
  const port = fakePort();
  await assert.rejects(() => writeInternalNote(port, { issueKey: 'nope', text: 'x' }), /valid issue key/);
  await assert.rejects(() => writeInternalNote(port, { issueKey: 'HELP-1', text: '   ' }), /empty/);
  assert.equal(port.comments.size, 0);
});

test('isInternal handles jsdPublic, property fallback and unknown', () => {
  assert.equal(isInternal({ jsdPublic: false }), true);
  assert.equal(isInternal({ jsdPublic: true }), false);
  assert.equal(isInternal({ properties: [{ key: 'sd.public.comment', value: { internal: true } }] }), true);
  assert.equal(isInternal({}), null);
  assert.equal(isInternal(null), null);
});

test('field update returns a verified diff', async () => {
  const port = fakePort();
  const r = await updateFields(port, { issueKey: 'HELP-2', fields: { priority: { name: 'High' } } });
  assert.equal(r.diff[0].applied, true);
  assert.deepEqual(r.diff[0].before, { name: 'Medium' });
});

test('non-editable field aborts the whole update', async () => {
  const port = fakePort();
  await assert.rejects(
    () => updateFields(port, { issueKey: 'HELP-2', fields: { priority: { name: 'High' }, customfield_999: 'x' } }),
    (e) => e.code === 'FIELD_NOT_EDITABLE',
  );
  assert.deepEqual(port.fields.priority, { name: 'Medium' }, 'nothing was changed');
});

test('silent no-op from Jira is caught as a read-back mismatch', async () => {
  const port = fakePort();
  port.putFields = async () => {}; // Jira says OK but changes nothing
  await assert.rejects(
    () => updateFields(port, { issueKey: 'HELP-2', fields: { priority: { name: 'High' } } }),
    (e) => e.code === 'READBACK_MISMATCH',
  );
});

test('agents can only draft; a human approval sends the public reply', async () => {
  const port = fakePort();
  const d = await saveDraftReply(port, { issueKey: 'HELP-3', text: 'Hi, we are on it.' });
  assert.equal(d.status, 'pending_human_approval');
  assert.equal(port.comments.size, 0, 'draft sends nothing');

  const sent = await approveDraft(port, { issueKey: 'HELP-3', actor: 'acct-1' });
  assert.equal(sent.visibility, 'public');
  assert.equal(port.comments.get(sent.commentId).jsdPublic, true);
  assert.equal(port.props.get(DRAFT_PROPERTY).status, 'sent');

  await assert.rejects(() => approveDraft(port, { issueKey: 'HELP-3', actor: 'acct-1' }), /no pending draft/i);
});

test('sameValue normalises Jira shapes', () => {
  assert.equal(sameValue({ name: 'High' }, { name: 'High', id: '2' }), true);
  assert.equal(sameValue('a', 'b'), false);
  assert.equal(sameValue(['x', 'y'], [{ value: 'y' }, { value: 'x' }]), true);
});
