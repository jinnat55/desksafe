// Seeds a JSM test project with demo data for the demo video and for Leak Scan. UNTESTED against a real site:
// run it in Codespaces after the spike and paste any error to Claude. Uses your own throwaway API token.
// Usage: JIRA_SITE=... JIRA_EMAIL=... JIRA_TOKEN=... node scripts/seed.mjs HELP
// It lists service desks and request types, creates 3 requests, adds one internal note and one deliberately
// leaky public comment (copies the internal note) to the first request so Leak Scan has something to find.
const { JIRA_SITE, JIRA_EMAIL, JIRA_TOKEN } = process.env;
const project = process.argv[2];
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_TOKEN || !project) { console.error('Set JIRA_SITE, JIRA_EMAIL, JIRA_TOKEN and pass the project key.'); process.exit(1); }
const base = JIRA_SITE.replace(/\/$/, '');
const H = { Authorization: 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`).toString('base64'), 'Content-Type': 'application/json', Accept: 'application/json', 'X-ExperimentalApi': 'opt-in' };
const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (_) {} if (!r.ok) throw new Error(`${m} ${p} -> ${r.status} ${t.slice(0, 200)}`); return j; };
const adf = (t) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });

const desks = (await call('GET', '/rest/servicedeskapi/servicedesk')).values;
const desk = desks.find((d) => d.projectKey === project);
if (!desk) throw new Error('No service desk with project key ' + project);
const types = (await call('GET', `/rest/servicedeskapi/servicedesk/${desk.id}/requesttype`)).values;
const rt = types[0];
console.log('Using request type:', rt.name);
const samples = [
  ['Export to CSV fails with error 500', 'Since this morning the CSV export on the Reports page returns error 500. About 40 users affected.'],
  ['Invoice shows the wrong tax rate', 'Our March invoice applies 20 percent tax but we are exempt. Please correct and reissue.'],
  ['Cannot reset password', 'The reset email never arrives for ana@example.com.'],
];
const keys = [];
for (const [summary, description] of samples) {
  const r = await call('POST', '/rest/servicedeskapi/request', { serviceDeskId: desk.id, requestTypeId: rt.id, requestFieldValues: { summary, description } });
  keys.push(r.issueKey); console.log('Created', r.issueKey);
}
const k = keys[0];
const secret = 'Root cause is a cache invalidation bug in the export worker introduced in release 4.2 and the workaround is to restart the worker';
await call('POST', `/rest/api/3/issue/${k}/comment`, { body: adf(secret), properties: [{ key: 'sd.public.comment', value: { internal: true } }] });
await call('POST', `/rest/api/3/issue/${k}/comment`, { body: adf('Hi, ' + secret.toLowerCase() + '. See ENG-402 for details.'), properties: [{ key: 'sd.public.comment', value: { internal: false } }] });
console.log(`Added an internal note and a deliberately leaky public comment to ${k}. Run Leak Scan on it.`);
console.log('NOTE: the public comment may email the demo customer. Use a throwaway customer address.');
