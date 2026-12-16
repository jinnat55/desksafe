// Live probe (run in Codespaces). Answers, on YOUR test site and with YOUR own API token:
//   A) does the Jira platform comment API honour the internal flag (property sd.public.comment)?
//   B) does the servicedeskapi comment API honour public:false?
// For each, it creates a comment, reads it back, prints what Jira says, then deletes it.
// It never prints the token. Use a throwaway test request, and revoke the token afterwards.
// Usage: JIRA_SITE=... JIRA_EMAIL=... JIRA_TOKEN=... node scripts/probe.mjs HELP-1
const { JIRA_SITE, JIRA_EMAIL, JIRA_TOKEN } = process.env;
const key = process.argv[2];
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_TOKEN || !/^[A-Z][A-Z0-9_]+-\d+$/.test(key || '')) {
  console.error('Set JIRA_SITE, JIRA_EMAIL, JIRA_TOKEN and pass an issue key, e.g. node scripts/probe.mjs HELP-1');
  process.exit(1);
}
const base = JIRA_SITE.replace(/\/$/, '');
const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`).toString('base64');
const H = { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' };
const adf = (t) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });

async function req(method, path, body) {
  const res = await fetch(base + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (_) {}
  return { status: res.status, json, text: text.slice(0, 200) };
}

const out = [];
async function trial(name, createFn) {
  const created = await createFn();
  const id = created.json && created.json.id;
  if (!id) return out.push({ trial: name, result: 'CREATE FAILED', status: created.status, detail: created.text });
  const back = await req('GET', `/rest/api/3/issue/${key}/comment/${id}?expand=properties`);
  const c = back.json || {};
  const prop = (c.properties || []).find((p) => p.key === 'sd.public.comment');
  out.push({ trial: name, commentId: id, jsdPublic: c.jsdPublic, property: prop ? prop.value : null, verdict: c.jsdPublic === false ? 'INTERNAL' : c.jsdPublic === true ? 'PUBLIC (would leak)' : 'UNKNOWN' });
  const del = await req('DELETE', `/rest/api/3/issue/${key}/comment/${id}`);
  out[out.length - 1].deleted = del.status === 204;
}

await trial('A platform API + sd.public.comment internal:true', () =>
  req('POST', `/rest/api/3/issue/${key}/comment`, { body: adf('DeskSafe probe A (safe to delete)'), properties: [{ key: 'sd.public.comment', value: { internal: true } }] }));

await trial('B servicedeskapi public:false', async () => {
  const r = await req('POST', `/rest/servicedeskapi/request/${key}/comment`, { body: 'DeskSafe probe B (safe to delete)', public: false });
  return { status: r.status, text: r.text, json: r.json && { id: r.json.id } };
});

console.log(JSON.stringify(out, null, 2));
console.log('\nPaste this whole output back to Claude. Then revoke the API token.');
