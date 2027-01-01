// Reação do card à sequência atual: brasas subindo (3 ou mais vitórias) ou gelo caindo (3 ou mais derrotas).
import { useMemo } from 'react';

export default function Mood({ kind, n }) {
  const bits = useMemo(() => Array.from({ length: Math.min(26, 10 + n * 2) }, (_, i) => {
    const r = k => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    return { left: `${4 + r(1) * 92}%`, '--s': `${kind === 'hot' ? 2 + r(2) * 3.2 : 2.5 + r(2) * 4}px`, '--d': `${(kind === 'hot' ? 2.6 : 6) + r(3) * (kind === 'hot' ? 2.6 : 6)}s`, '--l': `${-r(4) * 9}s`, '--w': `${(r(5) - 0.5) * 70}px`, '--h': `${52 + r(6) * 40}%` };
  }), [kind, n]);
  return <span className={'mood ' + kind} aria-hidden="true">{bits.map((s, i) => <i key={i} style={s} />)}</span>;
}
