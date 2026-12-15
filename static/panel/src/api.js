// Bridge to the Forge resolver. When the page is opened outside Jira (?preview=1) it uses demo data so
// the design can be reviewed and screenshotted without a site.
const preview = new URLSearchParams(window.location.search).has('preview');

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
    if (name === 'approveDraft') return { ok: true, commentId: '10499', visibility: 'public' };
    return { ok: true, discarded: true };
  }
  const { invoke } = await import('@forge/bridge');
  return invoke(name, payload);
}
