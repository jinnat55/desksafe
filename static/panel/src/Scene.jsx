import { useRef } from 'react';
import Ico from './Ico.jsx';

const PATH = 'M48 6 12 19v34c0 26 16 44 36 52 20-8 36-26 36-52V19L48 6z';
const LAYERS = 10;

// A real 3D scene made with CSS transforms only (no WebGL, no libraries): a stack of shield layers gives the thickness,
// the pointer tilts it, and it sways slowly on its own. Everything is aria-hidden; the text below carries the meaning.
export default function Scene({ ok, pills }) {
  const box = useRef(null);
  const raf = useRef(0);

  const move = (e) => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty('--px', (x * 40).toFixed(1));
      el.style.setProperty('--py', (-y * 22).toFixed(1));
    });
  };
  const leave = () => {
    const el = box.current;
    if (!el) return;
    cancelAnimationFrame(raf.current);
    el.style.setProperty('--px', '0');
    el.style.setProperty('--py', '0');
  };

  return (
    <div ref={box} className={`scene ${ok ? 'ok' : 'bad'}`} onPointerMove={move} onPointerLeave={leave} aria-hidden="true">
      <div className="floor" />
      <div className="ring r1" />
      <div className="ring r2" />
      <div className="pointer">
        <div className="sway">
          {Array.from({ length: LAYERS }, (_, i) => (
            <svg key={i} className="layer" viewBox="0 0 96 112" style={{ transform: `translateZ(${-(i + 1) * 2.4}px)` }}>
              <path d={PATH} className={i < 2 ? 'edge' : 'deep'} />
            </svg>
          ))}
          <svg className="layer face" viewBox="0 0 96 112" style={{ transform: 'translateZ(4px)' }}>
            <defs>
              <linearGradient id="sc-face" x1="0.1" y1="0" x2="0.9" y2="1">
                <stop offset="0" style={{ stopColor: 'var(--c1)' }} />
                <stop offset="0.5" style={{ stopColor: 'var(--c2)' }} />
                <stop offset="1" style={{ stopColor: 'var(--c3)' }} />
              </linearGradient>
              <linearGradient id="sc-rim" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
              </linearGradient>
              <radialGradient id="sc-spec" cx="0.28" cy="0.18" r="0.65">
                <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path d={PATH} fill="url(#sc-face)" />
            <path d="M48 6 12 19v34c0 26 16 44 36 52V6z" fill="rgba(255,255,255,.14)" />
            <path d={PATH} fill="url(#sc-spec)" />
            <path d={PATH} fill="none" stroke="url(#sc-rim)" strokeWidth="2.2" />
            <path d="M48 16 22 25.5v27.5c0 19 11.5 33 26 40" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1.2" />
          </svg>
          <svg className="layer glyph" viewBox="0 0 96 112" style={{ transform: 'translateZ(16px)' }}>
            <path d={ok ? 'M32 56l11 11 22-26' : 'M35 40l26 26M61 40 35 66'} fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      {pills.map((p, i) => (
        <span key={p} className={`pill3d p${i + 1}`}>
          <i><Ico n="check" size={11} /></i>
          {p}
        </span>
      ))}
    </div>
  );
}
