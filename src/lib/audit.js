// Tamper-evident audit log: each entry carries the hash of the previous one.
// If DESKSAFE_AUDIT_KEY is set (forge variables set --encrypt), entries are HMAC-signed, so someone who
// edits the stored property by hand cannot recompute valid hashes without the key. Without the key it is a
// plain SHA-256 chain, which only catches careless edits. Tamper-EVIDENT, never tamper-proof.
import { createHash, createHmac } from 'node:crypto';

export const AUDIT_PROPERTY = 'desksafe.audit';
const AUDIT_MAX = 40;

function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}

function digest(prev, body, key) {
  const data = prev + '|' + canon(body);
  return key ? createHmac('sha256', key).update(data).digest('hex') : createHash('sha256').update(data).digest('hex');
}

const envKey = () => (typeof process !== 'undefined' && process.env ? process.env.DESKSAFE_AUDIT_KEY : undefined);

// Jira entity properties have no compare-and-set, so two writers can overwrite each other.
// After each write we read the property back; if our entry is missing, another writer won, so we append again on top of theirs.
export async function appendAudit(port, issueKey, entry, key = envKey()) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = (await port.getProperty(issueKey, AUDIT_PROPERTY)) || {};
    const entries = Array.isArray(existing.entries) ? [...existing.entries] : [];
    let anchor = existing.anchor || 'GENESIS';
    const prev = entries.length ? entries[entries.length - 1].hash : anchor;
    const body = { ts: new Date().toISOString(), ...entry };
    const hash = digest(prev, body, key);
    entries.push({ ...body, prev, hash });
    while (entries.length > AUDIT_MAX) {
      anchor = entries.shift().hash; // the oldest retained entry now chains to the removed one
    }
    await port.setProperty(issueKey, AUDIT_PROPERTY, { anchor, entries });
    const check = await port.getProperty(issueKey, AUDIT_PROPERTY);
    if (check && Array.isArray(check.entries) && check.entries.some((e) => e.hash === hash)) return true;
  }
  return false; // still lost after retries; the caller's write already happened, only the log line is missing
}

export function verifyChain(audit, key = envKey()) {
  const entries = audit && Array.isArray(audit.entries) ? audit.entries : [];
  let prev = (audit && audit.anchor) || 'GENESIS';
  for (let i = 0; i < entries.length; i++) {
    const { prev: p, hash, ...body } = entries[i];
    if (p !== prev || digest(prev, body, key) !== hash) return { ok: false, brokenAt: i, count: entries.length };
    prev = hash;
  }
  return { ok: true, count: entries.length };
}
