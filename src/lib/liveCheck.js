// Live Check: runs the central question on the REAL Jira site, as each identity DeskSafe uses.
// For the app identity (how agent actions write) and the signed-in user (how approvals write) it creates a
// short-lived internal comment, reads it back, reports what Jira says, and deletes it. It also tests that the
// Forms API and the comment list can be read. Use it on a test request: if Jira publishes the comment by mistake,
// it is removed at once, but a notification may already have been sent.
import { textToAdf } from './adf.js';
import { isInternal, SafeWriteError } from './safeWrite.js';

const MARKER = 'DeskSafe live check. This comment removes itself.';

async function trial(port, issueKey) {
  const out = { verdict: 'unknown', jsdPublic: null, deleted: false, error: null };
  let id = null;
  try {
    const created = await port.addComment(issueKey, textToAdf(MARKER), { internal: true });
    id = created && created.id;
    if (!id) throw new Error('Jira returned no comment id');
    const back = await port.getComment(issueKey, id);
    out.jsdPublic = back && typeof back.jsdPublic === 'boolean' ? back.jsdPublic : null;
    const v = isInternal(back);
    out.verdict = v === true ? 'internal' : v === false ? 'public' : 'unknown';
  } catch (e) {
    out.error = String(e.message || e).slice(0, 200);
  }
  if (id) {
    try {
      await port.deleteComment(issueKey, id);
      out.deleted = true;
    } catch (e) {
      out.error = (out.error ? out.error + '; ' : '') + 'could not delete comment ' + id;
    }
  }
  return out;
}

async function probe(fn) {
  try {
    const v = await fn();
    return { ok: true, detail: v };
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 200) };
  }
}

export async function liveCheck({ app, user }, { issueKey, confirm }) {
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(String(issueKey || ''))) throw new SafeWriteError('BAD_ISSUE_KEY', 'Give a request key such as HELP-12.');
  if (confirm !== true) throw new SafeWriteError('CONFIRM_REQUIRED', 'Live Check writes and deletes a test comment. Confirm that this is a test request.');
  const identities = { app: await trial(app, issueKey), user: await trial(user, issueKey) };
  const forms = await probe(async () => {
    const f = await user.getFormAnswers(issueKey);
    return f ? 'form read' : 'no form on this request';
  });
  const comments = await probe(async () => (await user.listComments(issueKey)).length + ' comments listed');
  const bad = Object.entries(identities).filter(([, r]) => r.verdict !== 'internal').map(([k]) => k);
  const summary = bad.length === 0
    ? 'Jira honoured the internal flag for both identities.'
    : `Jira did NOT confirm internal for: ${bad.join(', ')}. DeskSafe will refuse and remove notes written that way.`;
  return { ok: true, issueKey, identities, forms, comments, summary, checkedAt: new Date().toISOString() };
}
