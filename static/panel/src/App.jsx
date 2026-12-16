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

function Shield({ ok }) {
  return (
    <div className={`shield ${ok ? 'ok' : 'bad'}`} aria-hidden="true">
      <div className="shield-glow" />
      <svg viewBox="0 0 64 72" width="52" height="58">
        <defs>
          <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={ok ? '#7CF5C8' : '#FF9D9D'} />
            <stop offset="1" stopColor={ok ? '#12A371' : '#D93B3B'} />
          </linearGradient>
        </defs>
        <path d="M32 3 6 13v22c0 17 11 29 26 34 15-5 26-17 26-34V13L32 3z" fill="url(#sg)" />
        <path d="M32 3 6 13v22c0 17 11 29 26 34V3z" fill="rgba(255,255,255,.18)" />
        <path d={ok ? 'M20 36l8 8 17-18' : 'M24 24l16 16M40 24 24 40'} fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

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

  if (!state) return <div className="card skeleton">Loading DeskSafe…</div>;

  const entries = [...state.audit].reverse();
  const failures = entries.filter((e) => e.ok === false);
  const notes = entries.filter((e) => e.action === 'internal_note');
  const safe = failures.length === 0;
  const pending = state.draft?.status === 'pending';

  return (
    <div className="wrap">
      <section className={`card hero ${safe ? '' : 'alert'}`}>
        <Shield ok={safe} />
        <div className="hero-text">
          <div className="eyebrow">Leak Shield</div>
          <h2>{safe ? 'Nothing from the agent has reached the customer' : 'An agent write was blocked'}</h2>
          <p>
            {notes.length} internal note{notes.length === 1 ? '' : 's'} verified internal by read-back
            {safe ? '.' : `, ${failures.length} blocked and removed.`}
          </p>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h3>Customer reply</h3>
          <span className={`chip ${pending ? 'warn' : 'mute'}`}>{pending ? 'Waiting for your approval' : 'No draft'}</span>
        </div>
        {pending ? (
          <>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} aria-label="Draft reply" />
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

      <section className="card">
        <div className="card-head">
          <h3>Leak Scan</h3>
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
          <h3>Safety Check</h3>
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

      <section className="card">
        <div className="card-head">
          <h3>Agent activity</h3>
          <span className="chip mute">{entries.length} events</span>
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
  );
}
