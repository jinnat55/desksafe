import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCustomerView, customerView, buildAuditReport } from '../src/lib/customerView.js';
import { appendAudit } from '../src/lib/audit.js';

const c = (id, text, jsdPublic) => ({ id, body: text, jsdPublic, author: { displayName: 'Agent' } });

test('customer view marks what the customer sees, what is hidden and what is unknown', () => {
  const v = buildCustomerView([
    c('1', 'Internal: root cause is the ENG-402 billing job', false),
    c('2', 'Hi Sam, we are on it.', true),
    { id: '3', body: 'visibility not reported' },
  ], 'HELP-1');
  assert.deepEqual([v.total, v.customerSees, v.hidden, v.unknown], [3, 1, 1, 1]);
  assert.equal(v.rows[0].visibility, 'internal');
  assert.equal(v.rows[1].visibility, 'customer');
  assert.equal(v.rows[2].visibility, 'unknown');
});

test('customer view attaches leak flags to the customer-visible comment that carries them', () => {
  const v = buildCustomerView([
    c('1', 'Root cause is a billing proration bug introduced in release 4.2, reissue the invoice manually', false),
    c('2', 'Hi Sam, root cause is a billing proration bug introduced in release 4.2, we will fix it', true),
  ], 'HELP-1');
  assert.equal(v.flagged, 1);
  assert.equal(v.rows[1].flags.length > 0, true);
  assert.equal(v.rows[0].flags.length, 0);
});

test('customer view truncates long text, reads ADF, validates the key', async () => {
  const long = 'word '.repeat(80);
  const v = buildCustomerView([{ id: '1', jsdPublic: true, body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: long }] }] } }], 'HELP-1');
  assert.ok(v.rows[0].preview.endsWith('...'));
  assert.ok(v.rows[0].preview.length <= 143);
  await assert.rejects(customerView({}, { issueKey: 'nope' }), (e) => e.code === 'BAD_ISSUE_KEY');
  const out = await customerView({ listComments: async () => [c('1', 'fine', true)] }, { issueKey: 'HELP-1' });
  assert.equal(out.ok, true);
  assert.equal(out.customerSees, 1);
});

test('audit report carries entries and says whether the chain is intact', async () => {
  const store = {};
  const port = {
    getProperty: async (k, p) => store[`${k}:${p}`] ?? null,
    setProperty: async (k, p, v) => { store[`${k}:${p}`] = v; },
  };
  await appendAudit(port, 'HELP-1', { action: 'internal_note', ok: true });
  const a = store['HELP-1:desksafe.audit'];
  const r = buildAuditReport(a, 'HELP-1', { now: new Date('2026-12-19T00:00:00Z') });
  assert.equal(r.chain.ok, true);
  assert.equal(r.entries.length, 1);
  assert.equal(r.generatedAt, '2026-12-19T00:00:00.000Z');
  a.entries[0].ok = false; // tamper
  assert.equal(buildAuditReport(a, 'HELP-1').chain.ok, false);
});
