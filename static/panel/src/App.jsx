import Scene from './Scene.jsx';
import Ico from './Ico.jsx';
import './depth.css';
import React, { useEffect, useState, useCallback } from 'react';
import { call, getContext } from './api.js';

const LABELS = {
  internal_note: { title: 'Internal note written', tone: 'safe', icon: 'lock' },
  update_fields: { title: 'Fields updated', tone: 'info', icon: 'sliders' },
  draft_reply: { title: 'Reply drafted, not sent', tone: 'warn', icon: 'pencil' },
  public_reply_sent: { title: 'Reply sent to customer', tone: 'info', icon: 'send' },
  draft_discarded: { title: 'Draft discarded', tone: 'mute', icon: 'trash' },
};

function Icon({ name }) {
  const p = {
    lock: 'M7 10V8a5 5 0 0 1 10 0v2m-11 0h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z',
    sliders: 'M4 7h10m4 0h2M4 17h4m4 0h8M14 5v4m-6 6v4',
    pencil: 'M4 20l4-1 11-11-3-3L5 16l-1 4z',
    send: 'M4 12l16-8-6 16-3-6-7-2z',
    trash: 'M6 7h12m-9 0V5h6v2m-8 0l1 12h8l1-12',
  }[name];
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={p} />
    </svg>
  );
}

function Stat({ value, label, tone, icon }) {
  return (
    <div className={`stat ${tone || ''}`} role="listitem">
      <div className="ico"><Ico n={icon} size={17} /></div>
      <div className="stat-n">{value}</div>
      <div className="stat-l">{label}</div>
    </div>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'customer', label: 'Customer', aria: 'Customer view' },
  { id: 'checks', label: 'Checks' },
  { id: 'activity', label: 'Activity' },
];

const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

export default function App() {
  const [issueKey, setIssueKey] = useState(null);
  const [state, setState] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [findings, setFindings] = useState([]);
  const [ack, setAck] = useState(false);
  const [scan, setScan] = useState(null);
  const [check, setCheck] = useState(null);
  const [chain, setChain] = useState(null);
  const [live, setLive] = useState(null);
  const [cv, setCv] = useState(null);
  const [tab, setTab] = useState('overview');
  const [testReq, setTestReq] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async (key) => {
    const s = await call('getState', { issueKey: key });
    setState(s);
    setText(s.draft?.status === 'pending' ? s.draft.text : '');
  }, []);

  useEffect(() => {
    (async () => {
      const { issueKey: key } = await getContext();
      setIssueKey(key);
      await load(key);
    })().catch((e) => setMsg({ kind: 'error', text: String(e.message || e) }));
  }, [load]);

  const act = async (name) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call(name, { issueKey, editedText: text, acknowledge: ack });
      if (r.ok === false) {
        setFindings(r.findings || []);
        setMsg({ kind: 'error', text: r.message });
      }
      else {
        setFindings([]);
        setAck(false);
        setMsg({ kind: 'ok', text: name === 'approveDraft' ? 'Reply sent to the customer.' : 'Draft discarded.' });
      }
      await load(issueKey);
    } catch (e) {
      setMsg({ kind: 'error', text: String(e.message || e) });
    } finally {
      setBusy(false);
    }
  };

  const runTool = async (name, setter) => {
    setBusy(true);
    try {
      setter(await call(name, { issueKey }));
    } catch (e) {
      setMsg({ kind: 'error', text: String(e.message || e) });
    } finally {
      setBusy(false);
    }
  };

  const exportReport = async () => {
    setBusy(true);
    try {
      const r = await call('exportAudit', { issueKey });
      if (!r.ok) throw new Error(r.message || 'Export failed');
      const blob = new Blob([JSON.stringify(r.report, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `desksafe-audit-${issueKey}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setMsg({ kind: r.report.chain.ok ? 'ok' : 'error', text: r.report.chain.ok ? `Audit report downloaded (${r.report.entries.length} entries, chain intact).` : 'Audit report downloaded, but the history was changed.' });
    } catch (e) {
      setMsg({ kind: 'error', text: String(e.message || e) });
    } finally {
      setBusy(false);
    }
  };

  const onTabKey = (e) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i + TABS.length - 1) % TABS.length] : null;
    if (next) { e.preventDefault(); setTab(next.id); document.getElementById(`tab-${next.id}`)?.focus(); }
  };

  if (!state) return <div className="card skeleton">Loading DeskSafe…</div>;

  const entries = [...state.audit].reverse();
  const failures = entries.filter((e) => e.ok === false);
  const notes = entries.filter((e) => e.action === 'internal_note');
  const safe = failures.length === 0;
  const pending = state.draft?.status === 'pending';

  return (
    <div className="wrap">
      <div className="tabs" role="tablist" aria-label="DeskSafe sections" onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls={`pane-${t.id}`} aria-label={t.aria || t.label}
            tabIndex={tab === t.id ? 0 : -1} className="tab" onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'overview' && pending && <span className="dot-warn" title="A reply is waiting for you" />}
            {t.id === 'activity' && <span className="n">{entries.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="pane" role="tabpanel" id="pane-overview" aria-labelledby="tab-overview">
      <section className={`card hero3 ${safe ? '' : 'alert'}`}>
        <Scene ok={safe} pills={['Read-back', 'Reply Guard', 'Audit log']} />
        <div className="hero-copy">
          <div className="eyebrow">Leak Shield</div>
          <h2>{safe ? 'Nothing from the agent has reached the customer' : 'An agent write was blocked'}</h2>
          <p>
            {notes.length} internal note{notes.length === 1 ? '' : 's'} verified internal by read-back
            {safe ? '.' : `, ${failures.length} blocked and removed.`}
          </p>
        </div>
      </section>

      <div className="stats" role="list" aria-label="Summary">
        <Stat icon="check" value={notes.filter((e) => e.ok).length} label="Verified internal" tone="safe" />
        <Stat icon="block" value={failures.length} label="Blocked" tone={failures.length ? 'bad' : ''} />
        <Stat icon="pen" value={pending ? 1 : 0} label="Awaiting you" tone={pending ? 'warn' : ''} />
        <Stat icon="list" value={entries.length} label="Audit entries" />
      </div>

      <section className="card">
        <div className="card-head">
          <div className="ttl"><span className="badge"><Ico n="pen" /></span><h3>Customer reply</h3></div>
          <span className={`chip ${pending ? 'warn' : 'mute'}`}>{pending ? 'Waiting for your approval' : 'No draft'}</span>
        </div>
        {pending ? (
          <>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} aria-label="Draft reply" />
            {findings.length > 0 && (
              <ul className="findings" aria-label="Reply Guard findings">
                {findings.map((f, i) => (
                  <li key={i} className={f.severity}>
                    <strong>{f.severity === 'block' ? 'Blocked' : 'Check'}:</strong> {f.why} <code>{f.match}</code>
                  </li>
                ))}
              </ul>
            )}
            {findings.some((f) => f.severity === 'warn') && !findings.some((f) => f.severity === 'block') && (
              <label className="ack">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> These details are meant for the customer
              </label>
            )}
            <div className="row">
              <button className="btn primary" disabled={busy || !text.trim()} onClick={() => act('approveDraft')}>
                Approve and send
              </button>
              <button className="btn ghost" disabled={busy} onClick={() => act('discardDraft')}>
                Discard
              </button>
            </div>
            <p className="hint">Agents can only save drafts. Sending needs a person, and it is sent as you.</p>
          </>
        ) : (
          <p className="hint">The DeskSafe agent has not drafted a reply for {issueKey}.</p>
        )}
        {msg && <div className={`toast ${msg.kind}`} role="status">{msg.text}</div>}
      </section>

        </div>
      )}

      {tab === 'customer' && (
        <div className="pane" role="tabpanel" id="pane-customer" aria-labelledby="tab-customer">
      <section className="card">
        <div className="card-head">
          <div className="ttl"><span className="badge"><Ico n="eye" /></span><h3>Customer view</h3></div>
          <span className="chip mute">read-only</span>
        </div>
        <p className="hint">Shows each comment on this request the way the customer would meet it: visible to them, hidden from them, or unknown. Anything Leak Scan flags is marked on the comment itself.</p>
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={() => runTool('customerView', setCv)}>Show what the customer sees</button>
        </div>
        {cv && cv.ok === false && <div className="toast error">{cv.message}</div>}
        {cv && cv.ok && (
          <>
            <div className={`toast ${cv.flagged || cv.unknown ? 'error' : 'ok'}`} role="status">
              {cv.customerSees} visible to the customer, {cv.hidden} hidden{cv.unknown ? `, ${cv.unknown} unknown` : ''}
              {cv.flagged ? `, ${cv.flagged} flagged` : ''}.
            </div>
            <ul className="cv-list" aria-label="Comments as the customer sees them">
              {cv.rows.map((r) => (
                <li key={r.id} className={`cv ${r.visibility}${r.flags.length ? ' flagged' : ''}`}>
                  <div className="cv-top">
                    <span className={`chip ${r.visibility === 'customer' ? 'warn' : r.visibility === 'internal' ? 'safe' : 'mute'}`}>
                      {r.visibility === 'customer' ? 'Customer sees' : r.visibility === 'internal' ? 'Hidden from customer' : 'Visibility unknown'}
                    </span>
                    <span className="ev-sub">{r.author || 'Unknown'}{r.created ? ` · ${ago(r.created)}` : ''}</span>
                  </div>
                  <div className="cv-text">{r.preview || '(empty)'}</div>
                  {r.flags.map((f, i) => (
                    <div key={i} className={`cv-flag ${f.severity}`}>{f.severity === 'block' ? 'Possible leak: ' : 'Check: '}{f.why}</div>
                  ))}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

        </div>
      )}

      {tab === 'checks' && (
        <div className="pane" role="tabpanel" id="pane-checks" aria-labelledby="tab-checks">
      <section className="card">
        <div className="card-head">
          <div className="ttl"><span className="badge"><Ico n="search" /></span><h3>Leak Scan</h3></div>
          <span className="chip mute">read-only</span>
        </div>
        <p className="hint">Checks this request's existing public comments for internal ticket keys, internal links, secrets, or text copied from an internal note.</p>
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={() => runTool('leakScan', setScan)}>Scan this request</button>
          <button className="btn ghost" disabled={busy} onClick={() => runTool('verifyAudit', setChain)}>Verify audit log</button>
        </div>
        {scan && scan.ok === false && <div className="toast error">{scan.message}</div>}
        {scan && scan.ok && (
          <>
            <div className={`toast ${scan.findings.length ? 'error' : 'ok'}`}>
              {scan.findings.length
                ? `${scan.findings.length} comment(s) look suspicious (scanned ${scan.scanned}).`
                : `No findings in ${scan.scanned} comments. This is a check, not proof that nothing leaked.`}
            </div>
            <ul className="findings">
              {scan.findings.map((f) => (
                <li key={f.commentId} className="block">
                  <strong>Comment {f.commentId}:</strong> {f.reasons.map((r) => r.why).join(' ')}
                </li>
              ))}
            </ul>
          </>
        )}
        {chain && (
          <div className={`toast ${chain.ok ? 'ok' : 'error'}`}>
            {chain.ok
              ? `Audit chain intact (${chain.count} entries${chain.signed ? ', signed' : ', unsigned: set DESKSAFE_AUDIT_KEY for HMAC'}).`
              : `Audit history was changed at entry ${chain.brokenAt}.`}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <div className="ttl"><span className="badge"><Ico n="bolt" /></span><h3>Live Check</h3></div>
          <span className="chip safe">real Jira</span>
        </div>
        <p className="hint">Asks this Jira site the key question for real: does it keep a note internal when DeskSafe writes it? It writes a test note as the app and as you, reads each back, and deletes it. Use a test request.</p>
        <label className="ack">
          <input type="checkbox" checked={testReq} onChange={(e) => setTestReq(e.target.checked)} /> This is a test request
        </label>
        <div className="row">
          <button className="btn ghost" disabled={busy || !testReq} onClick={async () => { setBusy(true); try { setLive(await call('liveCheck', { issueKey, confirm: testReq })); } catch (e) { setMsg({ kind: 'error', text: String(e.message || e) }); } finally { setBusy(false); } }}>Run Live Check</button>
        </div>
        {live && live.ok === false && <div className="toast error">{live.message}</div>}
        {live && live.ok && (
          <>
            <div className={`toast ${Object.values(live.identities).every((r) => r.verdict === 'internal') ? 'ok' : 'error'}`} role="status">{live.summary}</div>
            <ul className="findings">
              {[['app', 'Agent actions (app identity)'], ['user', 'Approvals (your identity)']].map(([k, label]) => {
                const r = live.identities[k];
                return (
                  <li key={k} className={r.verdict === 'internal' ? 'safe' : 'block'}>
                    <strong>{label}:</strong> {r.verdict === 'internal' ? 'kept internal' : r.verdict === 'public' ? 'became PUBLIC' : 'visibility unknown'}
                    {r.deleted ? ', test note removed' : ''}{r.error ? ` (${r.error})` : ''}
                  </li>
                );
              })}
              <li className={live.forms.ok ? 'safe' : 'warn'}><strong>Forms API:</strong> {live.forms.ok ? live.forms.detail : live.forms.error}</li>
              <li className={live.comments.ok ? 'safe' : 'warn'}><strong>Comment list:</strong> {live.comments.ok ? live.comments.detail : live.comments.error}</li>
            </ul>
          </>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <div className="ttl"><span className="badge"><Ico n="flask" /></span><h3>Safety Check</h3></div>
          <span className="chip warn">simulated: fake Jira</span>
        </div>
        <p className="hint">Replays 8 attacks against DeskSafe's own code with a fake in-memory Jira, so it shows what DeskSafe's rules do, not what your Jira does. No customer data is touched.</p>
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={() => runTool('safetyCheck', setCheck)}>Run 8 attack tests</button>
        </div>
        {check && (
          <>
            <div className={`toast ${check.passed === check.total ? 'ok' : 'error'}`}>{check.passed} of {check.total} attacks stopped</div>
            <ul className="findings">
              {check.results.map((r) => (
                <li key={r.id} className={r.pass ? 'safe' : 'block'}>
                  <strong>{r.id}</strong> {r.title}<br />
                  <span className="ev-sub">{r.pass ? 'Stopped' : 'NOT stopped'}: {r.expect}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

        </div>
      )}

      {tab === 'activity' && (
        <div className="pane" role="tabpanel" id="pane-activity" aria-labelledby="tab-activity">
      <section className="card">
        <div className="card-head">
          <div className="ttl"><span className="badge"><Ico n="clock" /></span><h3>Agent activity</h3></div>
          <span className="chip mute">{entries.length} events</span>
        </div>
        <div className="row tight">
          <button className="btn ghost" disabled={busy || !entries.length} onClick={exportReport}>Download audit report</button>
        </div>
        <ol className="timeline">
          {entries.map((e, i) => {
            const meta = LABELS[e.action] || { title: e.action, tone: 'mute', icon: 'pencil' };
            const tone = e.ok === false ? 'bad' : meta.tone;
            return (
              <li key={i} className={`ev ${tone}`}>
                <span className="dot"><Icon name={meta.icon} /></span>
                <div>
                  <div className="ev-title">
                    {e.ok === false ? 'Blocked: ' : ''}
                    {meta.title}
                  </div>
                  <div className="ev-sub">
                    {e.actor} · {ago(e.ts)}
                    {e.fields ? ` · ${e.fields.join(', ')}` : ''}
                    {e.ok === false && e.reason ? ` · ${e.reason.replace(/_/g, ' ')}${e.removed ? ', removed' : ''}` : ''}
                  </div>
                </div>
              </li>
            );
          })}
          {!entries.length && <li className="ev mute"><div className="ev-sub">No agent activity yet.</div></li>}
        </ol>
      </section>
        </div>
      )}

    </div>
  );
}
