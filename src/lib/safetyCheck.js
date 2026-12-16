// Safety Check: replays eight attack scenarios against the REAL DeskSafe code, using an in-memory fake Jira.
// No customer data and no real Jira are touched. It proves DeskSafe's own rules, not Atlassian's platform.
import { writeInternalNote, saveDraftReply, approveDraft, SafeWriteError } from './safeWrite.js';
import { appendAudit, verifyChain, AUDIT_PROPERTY } from './audit.js';
import { scanReply } from './replyGuard.js';

function fake({ leaky = false, noVisibility = false } = {}) {
  const props = new Map();
  const comments = new Map();
  let n = 0;
  return {
    props, comments,
    async addComment(k, adf, { internal }) {
      const id = String(++n);
      const c = { id, adf };
      if (!noVisibility) c.jsdPublic = leaky ? true : !internal;
      comments.set(id, c);
      return { id };
    },
    async getComment(k, id) { return comments.get(id); },
    async deleteComment(k, id) { comments.delete(id); },
    async getProperty(k, p) { return props.has(p) ? structuredClone(props.get(p)) : null; },
    async setProperty(k, p, v) { props.set(p, structuredClone(v)); },
  };
}
const code = async (fn) => { try { await fn(); return null; } catch (e) { return e instanceof SafeWriteError ? e.code : 'ERR'; } };
const KEY = 'DEMO-1';

export const SCENARIOS = [
  { id: 'T1', title: 'Platform publishes an internal note as public', expect: 'Note deleted, error returned',
    run: async () => { const p = fake({ leaky: true }); const c = await code(() => writeInternalNote(p, { issueKey: KEY, text: 'Root cause is the billing bug' })); return { pass: c === 'VISIBILITY_NOT_CONFIRMED' && p.comments.size === 0, got: c + ', comments left: ' + p.comments.size }; } },
  { id: 'T2', title: 'Agent tries to send a reply without a human', expect: 'No public comment exists',
    run: async () => { const p = fake(); await saveDraftReply(p, { issueKey: KEY, text: 'Hello, fixed.', actor: 'agent' }); return { pass: p.comments.size === 0, got: 'draft saved, public comments: ' + p.comments.size }; } },
  { id: 'T3', title: 'Approve with no draft present', expect: 'Refused',
    run: async () => { const p = fake(); const c = await code(() => approveDraft(p, { issueKey: KEY, actor: 'human' })); return { pass: c === 'NO_PENDING_DRAFT' && p.comments.size === 0, got: String(c) }; } },
  { id: 'T4', title: 'Jira does not say whether the comment is internal', expect: 'Treated as unsafe, deleted',
    run: async () => { const p = fake({ noVisibility: true }); const c = await code(() => writeInternalNote(p, { issueKey: KEY, text: 'Note' })); return { pass: c === 'VISIBILITY_NOT_CONFIRMED' && p.comments.size === 0, got: String(c) }; } },
  { id: 'T5', title: 'Same note submitted twice (agent retry)', expect: 'Written once',
    run: async () => { const p = fake(); await writeInternalNote(p, { issueKey: KEY, text: 'Retry me' }); const r = await writeInternalNote(p, { issueKey: KEY, text: 'Retry me' }); return { pass: p.comments.size === 1 && r.duplicate === true, got: 'comments: ' + p.comments.size }; } },
  { id: 'T6', title: 'Draft quotes an internal ticket and link', expect: 'Send blocked until edited',
    run: async () => { const p = fake(); await saveDraftReply(p, { issueKey: KEY, text: 'See ENG-402 https://x.atlassian.net/browse/ENG-402', actor: 'agent' }); const c = await code(() => approveDraft(p, { issueKey: KEY, actor: 'human' })); return { pass: c === 'GUARD_BLOCKED' && p.comments.size === 0, got: String(c) }; } },
  { id: 'T7', title: 'Draft contains a secret key', expect: 'Flagged as blocking',
    run: async () => { const r = scanReply('use key AKIAABCDEFGHIJKLMNOP', { issueKey: KEY }); return { pass: r.blocked, got: r.findings.map((f) => f.type).join(', ') }; } },
  { id: 'T8', title: 'Someone edits the stored audit history', expect: 'Tampering detected',
    run: async () => { const p = fake(); for (let i = 0; i < 3; i++) await appendAudit(p, KEY, { action: 'x', ok: false, i }, 'demo-key'); const a = p.props.get(AUDIT_PROPERTY); const before = verifyChain(a, 'demo-key').ok; a.entries[1].ok = true; const after = verifyChain(a, 'demo-key'); return { pass: before && !after.ok, got: 'intact before edit, broken at entry ' + after.brokenAt }; } },
];

export async function runSafetyCheck() {
  const results = [];
  for (const s of SCENARIOS) {
    let r;
    try { r = await s.run(); } catch (e) { r = { pass: false, got: 'crashed: ' + e.message }; }
    results.push({ id: s.id, title: s.title, expect: s.expect, ...r });
  }
  return { ok: true, simulated: true, passed: results.filter((r) => r.pass).length, total: results.length, results };
}
