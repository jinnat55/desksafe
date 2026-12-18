// Bridge to the Forge resolver. When the page is opened outside Jira (?preview=1) it uses demo data so
// the design can be reviewed and screenshotted without a site.
const preview = Boolean(import.meta.env.VITE_PREVIEW) || new URLSearchParams(window.location.search).has('preview');

const now = Date.now();
const mins = (m) => new Date(now - m * 60000).toISOString();

const demo = {
  audit: [
    { ts: mins(9), action: 'internal_note', actor: 'DeskSafe agent', ok: true, commentId: '10412' },
    { ts: mins(8), action: 'update_fields', actor: 'DeskSafe agent', ok: true, fields: ['priority', 'labels'] },
    { ts: mins(8), action: 'draft_reply', actor: 'DeskSafe agent', ok: true },
  ],
  draft: {
    status: 'pending',
    actor: 'DeskSafe agent',
    text:
      'Hi Maya,\n\nThanks for the details. We have reproduced the failed export and set it to High priority. ' +
      'You will hear from us again within 4 business hours.\n\nBest,\nSupport',
  },
};

export async function getContext() {
  if (preview) return { issueKey: 'HELP-42' };
  const { view } = await import('@forge/bridge');
  const ctx = await view.getContext();
  return { issueKey: ctx.extension?.issue?.key };
}

export async function call(name, payload) {
  if (preview) {
    await new Promise((r) => setTimeout(r, 450));
    if (name === 'getState') return demo;
    if (name === 'liveCheck') return { ok: true, summary: 'Jira honoured the internal flag for both identities.', identities: { app: { verdict: 'internal', deleted: true }, user: { verdict: 'internal', deleted: true } }, forms: { ok: true, detail: 'form read' }, comments: { ok: true, detail: '5 comments listed' } };
    if (name === 'leakScan') return { ok: true, scanned: 5, internalNotes: 2, findings: [{ commentId: '10377', reasons: [{ severity: 'block', why: 'Issue key from another project, possibly an internal ticket.', match: 'ENG-***' }] }] };
    if (name === 'verifyAudit') return { ok: true, count: 3, signed: true };
    if (name === 'safetyCheck') {
      const t = [['T1', 'Platform publishes an internal note as public', 'Note deleted, error returned'], ['T2', 'Agent tries to send a reply without a human', 'No public comment exists'], ['T3', 'Approve with no draft present', 'Refused'], ['T4', 'Jira does not say whether the comment is internal', 'Treated as unsafe, deleted'], ['T5', 'Same note submitted twice (agent retry)', 'Written once'], ['T6', 'Draft quotes an internal ticket and link', 'Send blocked until edited'], ['T7', 'Draft contains a secret key', 'Flagged as blocking'], ['T8', 'Someone edits the stored audit history', 'Tampering detected']];
      return { ok: true, simulated: true, passed: 8, total: 8, results: t.map(([id, title, expect]) => ({ id, title, expect, pass: true, got: 'as expected' })) };
    }
    if (name === 'approveDraft') return { ok: true, commentId: '10499', visibility: 'public' };
    return { ok: true, discarded: true };
  }
  const { invoke } = await import('@forge/bridge');
  return invoke(name, payload);
}
