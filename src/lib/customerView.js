// Customer View: shows each comment on a request the way the CUSTOMER would meet it (visible or hidden),
// next to any Leak Scan flags. Read-only and deterministic. "Unknown" means Jira did not say, so it is treated as risky.
import { adfToText } from './adf.js';
import { scanComments } from './leakScan.js';
import { isInternal, SafeWriteError } from './safeWrite.js';
import { verifyChain } from './audit.js';

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const PREVIEW = 140;

export function buildCustomerView(comments, issueKey) {
  const list = comments || [];
  const flagged = new Map(scanComments(list, issueKey).findings.map((f) => [f.commentId, f.reasons]));
  const rows = list.map((c) => {
    const internal = isInternal(c);
    const text = (typeof c.body === 'string' ? c.body : adfToText(c.body)).replace(/\s+/g, ' ').trim();
    return {
      id: String(c.id),
      author: c.author?.displayName || null,
      created: c.created || null,
      visibility: internal === true ? 'internal' : internal === false ? 'customer' : 'unknown',
      preview: text.length > PREVIEW ? `${text.slice(0, PREVIEW)}...` : text,
      flags: (flagged.get(String(c.id)) || []).map((r) => ({ severity: r.severity, why: r.why })),
    };
  });
  return {
    total: rows.length,
    customerSees: rows.filter((r) => r.visibility === 'customer').length,
    hidden: rows.filter((r) => r.visibility === 'internal').length,
    unknown: rows.filter((r) => r.visibility === 'unknown').length,
    flagged: rows.filter((r) => r.flags.length > 0).length,
    rows,
  };
}

export async function customerView(port, { issueKey }) {
  if (!KEY.test(String(issueKey || ''))) throw new SafeWriteError('BAD_ISSUE_KEY', 'Give a request key such as HELP-12.');
  return { ok: true, issueKey, ...buildCustomerView(await port.listComments(issueKey), issueKey) };
}

// A portable record of what DeskSafe did on one request. The chain result says whether the history was edited.
export function buildAuditReport(audit, issueKey, { signed = false, now = new Date() } = {}) {
  const entries = audit && Array.isArray(audit.entries) ? audit.entries : [];
  return {
    report: 'DeskSafe audit report',
    issueKey,
    generatedAt: now.toISOString(),
    chain: verifyChain(audit),
    signed,
    note: 'The chain detects edits to stored history. It cannot show actions that never went through DeskSafe.',
    entries,
  };
}
