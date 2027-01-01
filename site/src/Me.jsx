// "Quem é você?": guarda no aparelho quem está usando o app e o que essa pessoa já viu, para abrir no próprio perfil
// e contar o que aconteceu desde a última visita. Nada sai do aparelho.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { PLAYERS, ago } from './data.js';
import { IDS, sessions, together } from './matches.js';
import { EASE, colorOf, nickOf, nightDay, plural, sign } from './parts.jsx';

const ME = 'squad-eu', VISIT = 'squad-visita';
export const get = (k, s = 'localStorage') => { try { return JSON.parse(window[s].getItem(k)); } catch { return null; } };
export const put = (k, v, s = 'localStorage') => { try { window[s].setItem(k, JSON.stringify(v)); } catch {} };

export function useVisit(squad) {
  const [me, setMe] = useState(() => { const v = get(ME); return IDS.includes(v) || v === 'visita' ? v : null; });
  // A visita anterior vale até fechar o app: recarregar a página não pode apagar o "desde a sua última visita".
  const [last] = useState(() => { const s = get(VISIT, 'sessionStorage'); const v = s && Date.now() - Date.parse(s.kept) < 6 * 36e5 ? s.v : get(VISIT); put(VISIT, { kept: new Date().toISOString(), v }, 'sessionStorage'); return v; });
  const choose = useCallback(id => { setMe(id); put(ME, id); }, []);
  useEffect(() => {
    if (!squad?.matches) return;
    put(VISIT, { at: new Date().toISOString(), ids: squad.matches.slice(0, 80).map(m => m.id) });
  }, [squad]);
  // Partidas que não estavam na lista da visita anterior e são mais novas que a mais antiga dela.
  const fresh = useMemo(() => {
    if (!last?.ids?.length || !squad?.matches) return [];
    const seen = new Set(last.ids), base = squad.matches.find(m => m.id === last.ids[last.ids.length - 1])?.at;
    return base ? squad.matches.filter(m => !seen.has(m.id) && m.at > base) : [];
  }, [last, squad]);
  return { me: IDS.includes(me) ? me : null, asked: me != null, choose, last, fresh };
}

const tally = l => { const r = l.map(m => m.p[together(m)[0]].res); return [r.filter(x => x === 'W').length, r.filter(x => x === 'L').length]; };

export function Who({ onPick, title = 'Quem é você?' }) {
  return (
    <div className="who-ask" role="group" aria-label={title}>
      <p><b>{title}</b><span>O app passa a abrir em você e conta o que mudou desde a sua última visita.</span></p>
      <div>
        {PLAYERS.map(p => <button key={p.id} type="button" style={{ '--pc': p.color }} onClick={() => onPick(p.id)}>{p.nick}</button>)}
        <button type="button" className="quiet" onClick={() => onPick('visita')}>Só olhando</button>
      </div>
    </div>
  );
}

// Faixa do topo da tela inicial: a pergunta na primeira vez; depois, as partidas novas ou a última noite.
export function Hello({ squad, visit }) {
  const { me, asked, choose, fresh, last } = visit;
  const night = useMemo(() => sessions(squad.matches)[0], [squad]);
  if (!asked) return <motion.div className="hello" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.7, ease: EASE }}><Who onPick={choose} /></motion.div>;
  const list = fresh.length ? fresh : night?.ms || [];
  if (!list.length) return null;
  const [w, l] = tally(list), ids = IDS.filter(id => list.some(m => m.p[id])).sort((a, b) => (b === me) - (a === me));
  const rr = id => { const q = list.map(m => m.p[id]?.de).filter(x => x != null); return q.length ? q.reduce((a, b) => a + b, 0) : null; };
  const newest = [...list].sort((a, b) => b.at.localeCompare(a.at))[0], to = sessions(squad.matches).find(n => n.ms.some(m => m.id === newest.id)) || night;
  return (
    <motion.a className="hello hello-news" href={`#/noites/${to.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.7, ease: EASE }}>
      <span className="hello-t"><small>{fresh.length ? `Desde a sua última visita, ${ago(last.at)}` : `Última noite, ${nightDay(night.at)}`}</small><b>{plural(list.length, 'partida', 'partidas')} <span className="w">{w}V</span> <span className="l">{l}D</span></b></span>
      <span className="hello-rr">{ids.map(id => { const v = rr(id); return <span key={id} style={{ '--pc': colorOf(id) }}><i />{id === me ? 'Você' : nickOf(id).split(' ')[0]} <b className={v == null ? 'muted' : v >= 0 ? 'w' : 'l'}>{v == null ? '—' : sign(v)}</b></span>; })}<small>RR</small></span>
      <span className="hello-go" aria-hidden="true">→</span>
    </motion.a>
  );
}

