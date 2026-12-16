// Forge-backed implementation of the Jira "port" used by safeWrite.js.
// NOT unit-tested offline: this is what the platform spike (docs/SPIKE.md) verifies on a real site.
import api, { route } from '@forge/api';
import { adfToText } from './adf.js';

async function ok(res, what) {
  if (res.ok) return res;
  let body = '';
  try {
    body = (await res.text()).slice(0, 300);
  } catch (_) {}
  const err = new Error(`${what} failed (${res.status}) ${body}`);
  err.status = res.status;
  throw err;
}

// mode: 'app' (agent actions) or 'user' (human approval from the panel).
export function makePort(mode, cloudId) {
  const call = () => (mode === 'user' ? api.asUser() : api.asApp());
  const json = { 'Content-Type': 'application/json', Accept: 'application/json' };

  return {
    async addComment(key, adf, { internal }) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}/comment`, {
        method: 'POST',
        headers: json,
        body: JSON.stringify({
          body: adf,
          properties: [{ key: 'sd.public.comment', value: { internal } }],
        }),
      });
      await ok(res, 'Add comment');
      return res.json();
    },

    async getComment(key, id) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}/comment/${id}?expand=properties`, {
        headers: json,
      });
      await ok(res, 'Read comment back');
      return res.json();
    },

    async listComments(key) {
      const out = [];
      for (let startAt = 0; startAt < 500; startAt += 100) {
        const res = await call().requestJira(route`/rest/api/3/issue/${key}/comment?expand=properties&maxResults=100&startAt=${startAt}`, { headers: json });
        await ok(res, 'List comments');
        const page = await res.json();
        out.push(...(page.comments || []));
        if (out.length >= (page.total ?? 0)) break;
      }
      return out;
    },

    async deleteComment(key, id) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}/comment/${id}`, { method: 'DELETE' });
      await ok(res, 'Delete comment');
    },

    async getEditMeta(key) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}/editmeta`, { headers: json });
      await ok(res, 'Read editmeta');
      const data = await res.json();
      return data.fields || {};
    },

    async getFields(key, names) {
      const q = names.join(',');
      const res = await call().requestJira(route`/rest/api/3/issue/${key}?fields=${q}`, { headers: json });
      await ok(res, 'Read fields');
      const data = await res.json();
      return data.fields || {};
    },

    async putFields(key, fields) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}`, {
        method: 'PUT',
        headers: json,
        body: JSON.stringify({ fields }),
      });
      await ok(res, 'Update fields');
    },

    async getProperty(key, prop) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}/properties/${prop}`, { headers: json });
      if (res.status === 404) return null;
      await ok(res, 'Read issue property');
      const data = await res.json();
      return data.value ?? null;
    },

    async setProperty(key, prop, value) {
      const res = await call().requestJira(route`/rest/api/3/issue/${key}/properties/${prop}`, {
        method: 'PUT',
        headers: json,
        body: JSON.stringify(value),
      });
      await ok(res, 'Write issue property');
    },

    async getIssueSummary(key) {
      const res = await call().requestJira(
        route`/rest/api/3/issue/${key}?fields=summary,description,issuetype,customfield_10010`,
        { headers: json },
      );
      await ok(res, 'Read request');
      const d = await res.json();
      return {
        summary: d.fields?.summary ?? '',
        description: adfToText(d.fields?.description).trim(),
        requestType: d.fields?.customfield_10010?.requestType?.name ?? d.fields?.issuetype?.name ?? null,
      };
    },

    // Forms REST API. Path/scopes are verified in the spike; returns null when there is no form.
    async getFormAnswers(key) {
      if (!cloudId) throw new Error('cloudId unavailable');
      const list = await call().requestJira(route`/jira/forms/cloud/${cloudId}/issue/${key}/form`, { headers: json });
      if (list.status === 404) return null;
      await ok(list, 'List forms');
      const forms = await list.json();
      if (!Array.isArray(forms) || !forms.length) return null;
      const out = [];
      for (const f of forms.slice(0, 3)) {
        const res = await call().requestJira(
          route`/jira/forms/cloud/${cloudId}/issue/${key}/form/${f.id}/format/answers`,
          { headers: json },
        );
        await ok(res, 'Read form answers');
        out.push({ formId: f.id, name: f.name, answers: await res.json() });
      }
      return out;
    },
  };
}
