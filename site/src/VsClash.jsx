import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

// Raios do Versus: na entrada, um raio de cada cor corre pela diagonal e os dois se chocam atrás do "VS"
// (onda de choque + tremor); depois, faíscas curtas estalam em volta do VS de tempos em tempos.
// O componente é remontado (key) quando os jogadores mudam, e aí o choque se repete.

const TILT = (12 * Math.PI) / 180; // mesma inclinação da linha que divide o palco (versus.css)

// Raio por deslocamento do ponto médio: cada trecho é quebrado ao meio e o meio vai para o lado, várias vezes.
function boltPoints(x0, y0, x1, y1, rough = 0.2, depth = 6) {
  let pts = [[x0, y0], [x1, y1]];
  let amp = Math.hypot(x1 - x0, y1 - y0) * rough;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const len = Math.hypot(bx - ax, by - ay) || 1, o = (Math.random() * 2 - 1) * amp;
      next.push([(ax + bx) / 2 - ((by - ay) / len) * o, (ay + by) / 2 + ((bx - ax) / len) * o], [bx, by]);
    }
    pts = next;
    amp *= 0.55;
  }
  return pts;
}
const toPath = pts => 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');

// Raio principal com 1 ou 2 galhos saindo do meio dele.
function bolt(x0, y0, x1, y1, rough) {
  const pts = boltPoints(x0, y0, x1, y1, rough);
  const d = [toPath(pts)];
  const len = Math.hypot(x1 - x0, y1 - y0);
  for (let k = 0; k < 1 + (Math.random() < 0.5); k++) {
    const [bx, by] = pts[Math.floor(pts.length * (0.25 + Math.random() * 0.5))];
    const ang = Math.atan2(y1 - y0, x1 - x0) + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6);
    const l = len * (0.15 + Math.random() * 0.2);
    d.push(toPath(boltPoints(bx, by, bx + Math.cos(ang) * l, by + Math.sin(ang) * l, 0.25, 4)));
  }
  return d;
}

function Bolt({ d, color, width = 1.6 }) {
  return (
    <g style={{ filter: `drop-shadow(0 0 4px ${color}) drop-shadow(0 0 12px ${color})` }}>
      <path d={d[0]} fill="none" stroke={color} strokeWidth={width * 3.2} strokeLinejoin="round" strokeLinecap="round" opacity="0.6" />
      {d.map((p, i) => (
        <path key={i} d={p} fill="none" stroke={i ? color : '#fff'} strokeWidth={i ? width * 0.7 : width} strokeLinejoin="round" strokeLinecap="round" opacity={i ? 0.8 : 1} />
      ))}
    </g>
  );
}

export default function VsClash({ ca, cb, centerRef, onHit }) {
  const box = useRef(null);
  const [geo, setGeo] = useState(null);       // tamanho do palco e centro do "VS"
  const [strike, setStrike] = useState(null); // raios da entrada
  const [phase, setPhase] = useState('off');  // off → strike → hit → idle
  const [sparks, setSparks] = useState([]);   // faíscas do estado parado

  const geoRef = useRef(null);
  // Mede o palco e onde está o centro do "VS". Mede de novo antes de cada raio: o VS só existe depois que
  // a tela monta, e no celular ele fica no topo, não no meio do palco.
  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return null;
    const r = el.getBoundingClientRect(), c = centerRef.current?.getBoundingClientRect();
    if (!r.width) return geoRef.current;
    const g = { w: r.width, h: r.height, cx: c ? c.left + c.width / 2 - r.left : r.width / 2, cy: c ? c.top + c.height / 2 - r.top : r.height / 2 };
    geoRef.current = g;
    setGeo(g);
    return g;
  }, [centerRef]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [measure]);

  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ready = !!geo;

  // Pontas dos dois raios: pela diagonal no desktop; no celular a diagonal some, então vêm dos lados.
  const ends = g => {
    if (g.w < 760) return { a: [-20, g.cy], b: [g.w + 20, g.cy] };
    const up = (g.cy + 30) / Math.cos(TILT), down = (g.h - g.cy + 30) / Math.cos(TILT);
    return { b: [g.cx + Math.sin(TILT) * up, g.cy - Math.cos(TILT) * up], a: [g.cx - Math.sin(TILT) * down, g.cy + Math.cos(TILT) * down] };
  };

  useEffect(() => {
    if (!ready || reduce) return;
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const make = () => {
      const g = measure() || geoRef.current, e = ends(g);
      return { a: bolt(...e.a, g.cx, g.cy, 0.12), b: bolt(...e.b, g.cx, g.cy, 0.12) };
    };

    // entrada (depois da transição de tela): desenha, bate no meio junto com o VS, fica tremendo um pouco e some
    at(420, () => { setStrike(make()); setPhase('strike'); });
    for (let t = 480; t < 1200; t += 60) at(t, () => setStrike(make()));
    at(700, () => { setPhase('hit'); onHit?.(); });
    at(1400, () => { setStrike(null); setPhase('idle'); });

    // depois: faíscas curtas em volta do VS
    let alive = true;
    const spark = () => {
      if (!alive) return;
      const g = measure() || geoRef.current, e = ends(g);
      const r0 = g.w < 760 ? 26 : 54, n = 2 + Math.floor(Math.random() * 2), list = [];
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2, l = (g.w < 760 ? 24 : 40) + Math.random() * (g.w < 760 ? 40 : 80);
        const x0 = g.cx + Math.cos(ang) * r0, y0 = g.cy + Math.sin(ang) * r0 * 0.7;
        list.push({ id: Math.random(), color: i % 2 ? cb : ca, d: [toPath(boltPoints(x0, y0, x0 + Math.cos(ang) * l, y0 + Math.sin(ang) * l, 0.28, 4))] });
      }
      if (g.w >= 760 && Math.random() < 0.35) {
        const side = Math.random() < 0.5 ? 'a' : 'b';
        list.push({ id: Math.random(), color: side === 'a' ? ca : cb, faint: true, d: [toPath(boltPoints(...e[side], g.cx, g.cy, 0.1, 6))] });
      }
      setSparks(list);
      at(90, () => alive && setSparks(s => s.map(x => ({ ...x, d: [toPath(boltPoints(...pathEnds(x.d[0]), 0.28, 4))] }))));
      at(190, () => alive && setSparks([]));
      at(1800 + Math.random() * 2400, spark);
    };
    at(2200, spark);
    return () => { alive = false; timers.forEach(clearTimeout); };
    // geo muda no redimensionamento; o choque só roda uma vez por montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <div className="vs-clash" ref={box} aria-hidden="true">
      {geo && !reduce && (
        <svg width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`}>
          {strike && (
            <motion.g initial={{ opacity: 1 }} animate={{ opacity: phase === 'hit' || phase === 'strike' ? 1 : 0 }} transition={{ duration: 0.25 }}>
              <Bolt d={strike.a} color={ca} width={2.2} />
              <Bolt d={strike.b} color={cb} width={2.2} />
            </motion.g>
          )}
          {phase === 'hit' && (
            <g>
              <motion.circle cx={geo.cx} cy={geo.cy} fill="#fff" initial={{ r: 10, opacity: 0.85 }} animate={{ r: 90, opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} style={{ filter: 'blur(14px)' }} />
              <motion.circle cx={geo.cx} cy={geo.cy} fill="none" stroke={ca} strokeWidth="3" initial={{ r: 12, opacity: 1 }} animate={{ r: Math.max(geo.w, geo.h) * 0.45, opacity: 0, strokeWidth: 0.5 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
              <motion.circle cx={geo.cx} cy={geo.cy} fill="none" stroke={cb} strokeWidth="3" initial={{ r: 12, opacity: 1 }} animate={{ r: Math.max(geo.w, geo.h) * 0.32, opacity: 0, strokeWidth: 0.5 }} transition={{ duration: 0.8, delay: 0.08, ease: [0.16, 1, 0.3, 1] }} />
            </g>
          )}
          {sparks.map(s => (
            <g key={s.id} opacity={s.faint ? 0.45 : 1}><Bolt d={s.d} color={s.color} width={s.faint ? 1.2 : 1.4} /></g>
          ))}
        </svg>
      )}
    </div>
  );
}

// Primeiro e último ponto de um caminho "M x y L ... L x y" (para refazer a faísca com o mesmo começo e fim).
function pathEnds(d) {
  const n = d.slice(1).split(' L').map(s => s.split(' ').map(Number));
  return [...n[0], ...n[n.length - 1]];
}
