// Forge entry points: Rovo actions (also exposed through rovo:mcp) and the panel resolver.
import * as resolverModule from '@forge/resolver';
import { makePort } from './lib/jiraPort.js';
import {
  SafeWriteError,
  writeInternalNote,
  updateFields,
  saveDraftReply,
  readRequestForm,
  approveDraft,
  discardDraft,
  AUDIT_PROPERTY,
  DRAFT_PROPERTY,
} from './lib/safeWrite.js';
import { customerView, buildAuditReport } from './lib/customerView.js';
import { leakScan } from './lib/leakScan.js';
import { runSafetyCheck } from './lib/safetyCheck.js';
import { liveCheck } from './lib/liveCheck.js';
import { verifyChain } from './lib/audit.js';

const cloudIdOf = (context) => context?.cloudId || context?.installContext?.split('/')?.pop();

// Turn a thrown SafeWriteError into a plain result the agent can read and relay.
function wrap(fn) {
  return async (payload, context) => {
    try {
      return await fn(payload || {}, context);
    } catch (e) {
      if (e instanceof SafeWriteError) {
        return { ok: false, code: e.code, message: e.message, ...(e.detail ? { detail: e.detail } : {}) };
      }
      return { ok: false, code: 'UNEXPECTED', message: String(e.message || e) };
    }
  };
}

export const readRequestFormAction = wrap((p, ctx) => readRequestForm(makePort('app', cloudIdOf(ctx)), p));

export const writeInternalNoteAction = wrap((p, ctx) =>
  writeInternalNote(makePort('app', cloudIdOf(ctx)), { ...p, actor: 'DeskSafe agent' }),
);

export const updateRequestFieldsAction = wrap((p, ctx) => {
  let fields = p.fields;
  if (typeof fields === 'string') {
    try {
      fields = JSON.parse(fields);
    } catch (_) {
      throw new SafeWriteError('BAD_FIELDS_JSON', 'fields must be a JSON object such as {"priority":{"name":"High"}}.');
    }
  }
  return updateFields(makePort('app', cloudIdOf(ctx)), { issueKey: p.issueKey, fields, actor: 'DeskSafe agent' });
});

export const draftCustomerReplyAction = wrap((p, ctx) =>
  saveDraftReply(makePort('app', cloudIdOf(ctx)), { ...p, actor: 'DeskSafe agent' }),
);

export const scanForLeaksAction = wrap((p, ctx) => leakScan(makePort('app', cloudIdOf(ctx)), p));

// ---- Panel resolver (runs as the signed-in agent for approvals) ----
const Resolver = [resolverModule.default, resolverModule.default?.default].find((x) => typeof x === 'function');
const resolver = new Resolver();

resolver.define('getState', async ({ payload, context }) => {
  const key = payload.issueKey;
  const port = makePort('user', cloudIdOf(context));
  const [audit, draft] = await Promise.all([
    port.getProperty(key, AUDIT_PROPERTY).catch(() => null),
    port.getProperty(key, DRAFT_PROPERTY).catch(() => null),
  ]);
  return { audit: audit?.entries ?? [], draft };
});

resolver.define('leakScan', async ({ payload, context }) => {
  try {
    return await leakScan(makePort('user', cloudIdOf(context)), { issueKey: payload.issueKey });
  } catch (e) {
    return { ok: false, message: e.message };
  }
});

resolver.define('liveCheck', async ({ payload, context }) => {
  try {
    const cloudId = cloudIdOf(context);
    return await liveCheck({ app: makePort('app', cloudId), user: makePort('user', cloudId) }, { issueKey: payload.issueKey, confirm: payload.confirm === true });
  } catch (e) {
    return { ok: false, message: e.message };
  }
});

resolver.define('customerView', async ({ payload, context }) => {
  try {
    return await customerView(makePort('user', cloudIdOf(context)), { issueKey: payload.issueKey });
  } catch (e) {
    return { ok: false, message: e.message };
  }
});

resolver.define('exportAudit', async ({ payload, context }) => {
  try {
    const a = await makePort('user', cloudIdOf(context)).getProperty(payload.issueKey, AUDIT_PROPERTY);
    return { ok: true, report: buildAuditReport(a, payload.issueKey, { signed: Boolean(process.env.DESKSAFE_AUDIT_KEY) }) };
  } catch (e) {
    return { ok: false, message: e.message };
  }
});

resolver.define('safetyCheck', async () => runSafetyCheck());

resolver.define('verifyAudit', async ({ payload, context }) => {
  const a = await makePort('user', cloudIdOf(context)).getProperty(payload.issueKey, AUDIT_PROPERTY);
  const hasKey = Boolean(process.env.DESKSAFE_AUDIT_KEY);
  return { ...verifyChain(a), signed: hasKey };
});

resolver.define('approveDraft', async ({ payload, context }) => {
  const actor = context?.accountId || 'unknown';
  try {
    return await approveDraft(makePort('user', cloudIdOf(context)), {
      issueKey: payload.issueKey,
      editedText: payload.editedText,
      actor,
      acknowledge: payload.acknowledge === true,
    });
  } catch (e) {
    return { ok: false, message: e.message, code: e.code, findings: e.detail?.findings };
  }
});

resolver.define('discardDraft', async ({ payload, context }) => {
  try {
    return await discardDraft(makePort('user', cloudIdOf(context)), {
      issueKey: payload.issueKey,
      actor: context?.accountId || 'unknown',
    });
  } catch (e) {
    return { ok: false, message: e.message };
  }
});

export const panelHandler = resolver.getDefinitions();
