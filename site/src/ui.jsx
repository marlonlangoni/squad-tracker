import { useEffect, useRef, useState } from 'react';
import { animate, useInView, useReducedMotion } from 'motion/react';
import { asset, rated } from './data.js';

// Número que conta do zero até o valor quando aparece na tela.
export function CountUp({ value, decimals = 0, prefix = '', suffix = '', duration = 1.4, delay = 0 }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (!inView || value == null) return;
    if (reduce) { setShown(value); return; }
    const c = animate(0, value, { duration, delay, ease: [0.16, 1, 0.3, 1], onUpdate: setShown });
    return () => c.stop();
  }, [inView, value, reduce]);
  const txt = value == null ? '—' : prefix + Number(shown).toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
  return <span ref={ref} className="num">{txt}</span>;
}

// Emblema do elo. Sem elo (colocação), um emblema vazio no lugar da imagem que não existe.
export function RankIcon({ rank, ...rest }) {
  if (rated(rank)) return <img src={asset.rank(rank)} alt="" {...rest} />;
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="Sem elo" {...rest}>
      <path d="M32 4 56 18v28L32 60 8 46V18Z" fill="rgba(141,149,168,.12)" stroke="#8d95a8" strokeWidth="2.5" strokeDasharray="6 5" strokeLinejoin="round" />
      <path d="M32 20 43 26.5v13L32 46 21 39.5v-13Z" fill="none" stroke="#8d95a8" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

// Cantoneiras de HUD nos quatro cantos do elemento pai.
export function Corners() {
  return (
    <span className="corners" aria-hidden="true">
      <i /><i /><i /><i />
    </span>
  );
}

// Barra de percentil (0–100) que se preenche ao aparecer.
export function PctBar({ value, color }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  return (
    <span ref={ref} className="pctbar" aria-hidden="true">
      <span style={{ transform: `scaleX(${inView ? (value ?? 0) / 100 : 0})`, background: color }} />
    </span>
  );
}
