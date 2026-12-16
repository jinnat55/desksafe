import test from 'node:test';
import assert from 'node:assert/strict';
import { scanComments, leakScan } from '../src/lib/leakScan.js';
import { runSafetyCheck } from '../src/lib/safetyCheck.js';

const c = (id, text, jsdPublic) => ({ id, body: text, jsdPublic });

test('leak scan flags a public comment copied from an internal note', () => {
  const r = scanComments([
    c('1', 'Root cause is a billing proration bug introduced in release 4.2, workaround is to reissue the invoice manually', false),
    c('2', 'Hi Sam, root cause is a billing proration bug introduced in release 4.2, we will fix it', true),
    c('3', 'Thanks for waiting, all fixed.', true),
  ], 'HELP-1');
  assert.equal(r.internalNotes, 1);
  assert.deepEqual(r.findings.map((f) => f.commentId), ['2']);
  assert.equal(r.findings[0].reasons[0].type, 'copied_from_internal_note');
});

test('leak scan flags rule hits and unknown visibility, ignores internal notes', () => {
  const r = scanComments([
    c('1', 'See ENG-402 and https://a.atlassian.net/browse/ENG-402', false),
    c('2', 'Customer visible: ticket ENG-9 is the cause', true),
    { id: '3', body: 'no visibility field here' },
  ], 'HELP-1');
  assert.deepEqual(r.findings.map((f) => f.commentId).sort(), ['2', '3']);
});

test('leakScan validates the key and reads through the port', async () => {
  await assert.rejects(leakScan({}, { issueKey: 'x' }), (e) => e.code === 'BAD_ISSUE_KEY');
  const out = await leakScan({ listComments: async () => [c('1', 'fine', true)] }, { issueKey: 'HELP-1' });
  assert.equal(out.ok, true);
  assert.equal(out.findings.length, 0);
});

test('safety check: all eight scenarios pass against the real code', async () => {
  const r = await runSafetyCheck();
  assert.equal(r.total, 8);
  assert.deepEqual(r.results.filter((x) => !x.pass).map((x) => x.id), []);
});
