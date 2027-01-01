// Momentos que valem registro: viradas, aces, clutches… Usado nas noites, na página da partida, nas conquistas e na retrospectiva.
import { aceOf, div } from './agg.js';
import { IDS } from './matches.js';

// Rounds da partida do ponto de vista de um time (6 letras por round; ver tools/detail.mjs).
export function roundsOf(m, id) {
  if (!m.r) return [];
  const me = /^r/i.test(m.p[id].team) ? 'R' : 'B', eco = i => parseInt(m.r[i], 36) * 200, out = [];
  for (let i = 0; i < m.r.length; i += 6) out.push({ i: i / 6, won: m.r[i] === me, how: m.r[i + 1], atk: m.r[i + 2] === me, c: m.r[i + 3], us: eco(i + (me === 'R' ? 4 : 5)), them: eco(i + (me === 'R' ? 5 : 4)) });
  return out;
}
// Maior desvantagem de uma partida vencida: {from: [3, 9], gap: 6}.
export function comeback(m, id) {
  if (m.p[id].res !== 'W') return null;
  let us = 0, them = 0, best = { gap: 0 };
  for (const r of roundsOf(m, id)) { r.won ? us++ : them++; if (them - us > best.gap) best = { gap: them - us, from: [us, them] }; }
  return best.gap >= 4 ? best : null;
}
export const acsOf = s => div(s.score, s.rounds);
export const impactOf = s => (s.lp ? s.lp.reduce((a, b) => a + b, 0) / s.lp.length : null);

// Lista de momentos de uma partida, do mais raro para o mais comum. w = peso, para escolher os melhores de uma noite.
export function momentsOf(m) {
  const out = [], ids = IDS.filter(id => m.p[id]), push = (id, w, t) => out.push({ id, w, t, m });
  for (const id of ids) {
    const s = m.p[id];
    if (s.cw[4]) push(id, 100, 'venceu um clutch 1v5');
    if (s.cw[3]) push(id, 82, 'venceu um clutch 1v4');
    const ace = aceOf(s); if (ace) push(id, 78, ace > 1 ? `fez ${ace} aces na mesma partida` : 'fez um ace');
    if (s.k >= 30) push(id, 70 + s.k - 30, `fez ${s.k} abates`);
    if (s.cw[2]) push(id, 52, s.cw[2] > 1 ? `venceu ${s.cw[2]} clutches 1v3` : 'venceu um clutch 1v3');
    if (s.place === 1) push(id, 46, 'foi o melhor dos 10 jogadores');
    if (s.k4 >= 2) push(id, 44, `teve ${s.k4} rounds de 4 abates`);
    else if (s.k4) push(id, 30, 'teve um round de 4 abates');
  }
  const c = ids.length && comeback(m, ids[0]);
  if (c) push(null, 50 + c.gap * 5, `viraram de ${c.from[0]}:${c.from[1]} para ${m.p[ids[0]].us}:${m.p[ids[0]].them}`);
  const s = m.p[ids[0]];
  if (s && s.res === 'W' && s.them <= 3) push(null, 48 + (3 - s.them) * 8, `atropelaram por ${s.us}:${s.them}`);
  return out.sort((a, b) => b.w - a.w);
}
