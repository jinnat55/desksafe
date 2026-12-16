// Leak Scan: look at a request's EXISTING comments and flag public ones that look like they carry internal content.
// Two deterministic signals, no AI: (1) Reply Guard rules on the public text, (2) a long word-for-word overlap
// with an internal note on the same request. It finds likely leaks; "no findings" is not proof that nothing leaked.
import { adfToText } from './adf.js';
import { scanReply } from './replyGuard.js';
import { isInternal, SafeWriteError } from './safeWrite.js';

const SHINGLE = 6; // consecutive words that must match an internal note

const words = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/\s+/).filter(Boolean);

function shingles(ws) {
  const out = new Set();
  for (let i = 0; i + SHINGLE <= ws.length; i++) out.add(ws.slice(i, i + SHINGLE).join(' '));
  return out;
}

export function scanComments(comments, issueKey) {
  const rows = (comments || []).map((c) => ({
    id: String(c.id),
    internal: isInternal(c),
    text: typeof c.body === 'string' ? c.body : adfToText(c.body),
    author: c.author?.displayName || null,
    created: c.created || null,
  }));
  const internalShingles = new Set();
  for (const r of rows) if (r.internal === true) shingles(words(r.text)).forEach((s) => internalShingles.add(s));

  const findings = [];
  for (const r of rows) {
    if (r.internal === true) continue; // internal notes are meant to be internal
    const reasons = scanReply(r.text, { issueKey }).findings.filter((f) => f.severity === 'block');
    const shared = [...shingles(words(r.text))].filter((s) => internalShingles.has(s));
    if (shared.length) reasons.push({ type: 'copied_from_internal_note', severity: 'block', match: shared[0].slice(0, 24) + '...', why: `${shared.length} phrase(s) of ${SHINGLE}+ words match an internal note.` });
    if (r.internal === null) reasons.push({ type: 'visibility_unknown', severity: 'warn', match: '-', why: 'Could not tell if this comment is public or internal.' });
    if (reasons.length) findings.push({ commentId: r.id, author: r.author, created: r.created, reasons });
  }
  return { scanned: rows.length, internalNotes: rows.filter((r) => r.internal === true).length, findings };
}

export async function leakScan(port, { issueKey }) {
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(String(issueKey || ''))) throw new SafeWriteError('BAD_ISSUE_KEY', 'Give a request key such as HELP-12.');
  const comments = await port.listComments(issueKey);
  return { ok: true, issueKey, ...scanComments(comments, issueKey) };
}
