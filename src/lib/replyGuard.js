// Reply Guard: deterministic scan of a customer-facing draft for things that should never leave the company.
// Rules only (regex + lists), no AI. It reduces mistakes; it does not prove a text is safe.

const SAFE_KEY_LIKE = new Set(['UTF', 'SHA', 'ISO', 'COVID', 'AES', 'RSA', 'HTTP', 'TLS', 'SSL', 'IPV', 'WPA', 'MD', 'USB', 'RFC', 'PCI', 'CVE']);
const INTERNAL_PATHS = /\/(browse|wiki|jira|projects|issues|secure|plugins|servicedesk\/projects)\b/i;

function mask(s) {
  const t = String(s);
  return t.length <= 8 ? t.slice(0, 2) + '***' : t.slice(0, 4) + '***' + t.slice(-2);
}

// severity "block": cannot be sent until the text is edited. "warn": a person must confirm.
export function scanReply(text, { issueKey } = {}) {
  const projectKey = String(issueKey || '').split('-')[0];
  const findings = [];
  const add = (type, severity, match, why) => findings.push({ type, severity, match: mask(match), why });
  // Normalise first: remove zero-width characters so "EN\u200bG-402" cannot hide from the rules.
  const t = String(text ?? '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');

  for (const m of t.matchAll(/https?:\/\/[^\s)<>"']*\.atlassian\.net[^\s)<>"']*/gi)) {
    if (/\/servicedesk\/customer\//i.test(m[0])) continue; // customer portal links are fine
    if (INTERNAL_PATHS.test(m[0])) add('internal_link', 'block', m[0], 'Link to an internal Jira or Confluence page the customer cannot open.');
  }
  for (const m of t.matchAll(/\b([A-Z][A-Z0-9_]{1,9})-(\d{1,7})\b/g)) {
    if (m[1] === projectKey || SAFE_KEY_LIKE.has(m[1])) continue;
    add('other_project_issue_key', 'block', m[0], 'Issue key from another project, possibly an internal ticket.');
  }
  for (const m of t.matchAll(/\b([A-Z][A-Z0-9]{1,9})[ _](\d{2,7})\b/g)) {
    if (m[1] === projectKey || SAFE_KEY_LIKE.has(m[1]) || /^(HTTP|ERROR|CODE|PORT|STEP|PAGE|COVID|TLS|SSL|VERSION|RELEASE|BUILD)$/.test(m[1])) continue;
    add('possible_issue_key', 'warn', m[0], 'Looks like an issue key written with a space; check it is not an internal ticket.');
  }
  const secrets = [
    [/AKIA[0-9A-Z]{16}/g, 'AWS access key'],
    [/\bghp_[A-Za-z0-9]{36}\b/g, 'GitHub token'],
    [/\bxox[abprs]-[A-Za-z0-9-]{10,}/g, 'Slack token'],
    [/\bsk-[A-Za-z0-9_-]{20,}/g, 'API secret key'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, 'Private key'],
    [/\b(?:password|passwd|secret|token|api[_-]?key)\s*[:=]\s*\S{6,}/gi, 'Credential assignment'],
  ];
  for (const [re, label] of secrets) for (const m of t.matchAll(re)) add('secret', 'block', m[0], `${label} found.`);
  for (const m of t.matchAll(/\b(internal only|do not share|not for customers|confidential)\b|\[internal\]/gi)) {
    add('internal_marker', 'block', m[0], 'Text that marks content as internal.');
  }
  for (const m of t.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) add('email', 'warn', m[0], 'Email address in a customer reply.');
  for (const m of t.matchAll(/\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/g)) {
    add('private_ip', 'warn', m[0], 'Private network address.');
  }

  return {
    findings,
    blocked: findings.some((f) => f.severity === 'block'),
    needsConfirm: findings.some((f) => f.severity === 'warn'),
  };
}
