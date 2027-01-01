// Conquistas: contadas nas partidas guardadas, com quatro níveis cada uma e a data em que cada nível saiu.
import { aceOf, div } from './agg.js';
import { IDS, TRIO, formOf, sessions, together } from './matches.js';
import { comeback, roundsOf } from './moments.js';

const hits = s => s.hs + s.bs + s.ls;
// Maior sequência de rounds vivo numa partida (o sinal 1 de `ro` marca que morreu no round).
const alive = s => { let n = 0, b = 0; for (const c of s.ro || '') { if (parseInt(c, 16) & 1) n = 0; else if (++n > b) b = n; } return b; };
const FEW = [1, 3, 8, 15], SOME = [1, 5, 15, 30], MANY = [1, 10, 25, 50];

// [chave, nome, o que conta, desenho, níveis, quanto cada partida soma]
const EACH = [
  ['ace', 'Ace', 'Matar os 5 no mesmo round e vencer', 'A', SOME, aceOf],
  ['two', 'Multikill', 'Rounds de 4 abates', '4K', MANY, s => s.k4],
  ['k30', 'Trinta', 'Partidas com 30 abates ou mais', '30', SOME, s => s.k >= 30],
  ['mvp', 'Dono da sala', 'Partidas em que foi o melhor dos 10', 'MVP', [1, 10, 30, 60], s => s.place === 1],
  ['hs40', 'Cirurgia', 'Partidas com 40% ou mais de HS (30 acertos no mínimo)', 'HS', MANY, s => hits(s) >= 30 && s.hs / hits(s) >= 0.4],
  ['clutch', 'Sangue frio', 'Clutches vencidos', 'C', [5, 25, 50, 100], s => s.cw.reduce((a, b) => a + b, 0)],
  ['c3', 'Um contra três', 'Clutches 1v3 vencidos', '1v3', MANY, s => s.cw[2]],
  ['c4', 'Um contra quatro', 'Clutches 1v4 vencidos', '1v4', FEW, s => s.cw[3]],
  ['c5', 'Um contra todos', 'Clutches 1v5 vencidos', '1v5', [1, 2, 3, 5], s => s.cw[4]],
  ['fb7', 'Abre-alas', 'Partidas com 7 primeiros abates ou mais', 'FB', SOME, s => s.fb >= 7],
  ['alive', 'Fantasma', 'Partidas com 8 rounds seguidos sem morrer', '8', SOME, s => alive(s) >= 8],
  ['riot', 'Distinção', 'Nota máxima de desempenho da Riot', '★', SOME, s => s.pg === 'distinction'],
  ['up', 'Subida', 'Vezes que subiu de divisão', '▲', SOME, s => s.de != null && Math.floor(s.elo / 100) > Math.floor(s.eb / 100)],
  ['wins', 'Vitórias', 'Partidas vencidas', 'V', [10, 50, 100, 250], s => s.res === 'W'],
  ['kills', 'Abates', 'Abates somados', 'K', [500, 2500, 5000, 10000], s => s.k],
];

// Soma partida a partida e anota quando cada nível saiu. step(m) devolve quanto soma; com max, vale o maior valor e não a soma.
function climb(list, lv, step, max = false) {
  let n = 0; const on = [];
  for (const m of list) { const v = +step(m) || 0; n = max ? Math.max(n, v) : n + v; while (on.length < lv.length && n >= lv[on.length]) on.push({ at: m.at, id: m.id || m.ms?.[0].id, night: !!m.ms }); }
  return { n, on };
}
const make = (k, t, d, ico, lv, r) => ({ k, t, d, ico, lv, n: r.n, on: r.on, level: r.on.length, next: lv[r.on.length] ?? null, p: r.on.length >= lv.length ? 1 : div(r.n, lv[r.on.length]) });

export function feats(matches) {
  const ms = [...matches].reverse(), out = {}; // da mais antiga para a mais nova
  for (const id of IDS) {
    const mine = ms.filter(m => m.p[id]), list = EACH.map(([k, t, d, ico, lv, f]) => make(k, t, d, ico, lv, climb(mine, lv, m => f(m.p[id]))));
    let run = 0; list.push(make('streak', 'Embalado', 'Maior sequência de vitórias', '≫', [3, 5, 8, 12], climb(mine, [3, 5, 8, 12], m => (run = m.p[id].res === 'W' ? run + 1 : 0), true)));
    const seen = new Set(); list.push(make('poly', 'Poliglota', 'Agentes diferentes jogados', '◐', [5, 10, 15, 20], climb(mine, [5, 10, 15, 20], m => seen.add(m.p[id].agent).size, true)));
    const g = {}; list.push(make('spec', 'Especialista', 'Partidas com o mesmo agente, vencendo ao menos metade', '◎', [20, 40, 80, 150], climb(mine, [20, 40, 80, 150], m => { const a = (g[m.p[id].agent] ||= [0, 0]); a[0]++; a[1] += m.p[id].res === 'W'; return a[1] / a[0] >= 0.5 ? a[0] : 0; }, true)));
    const code = IDS.indexOf(id) + 1; list.push(make('avenge', 'Ninguém fica pra trás', 'Mortes dos amigos vingadas', '⇄', [10, 50, 100, 250], climb(mine, [10, 50, 100, 250], m => IDS.reduce((t, o) => t + (o !== id ? m.p[o]?.tb?.[code] || 0 : 0), 0))));
    out[id] = list;
  }
  const duo = ms.filter(m => together(m).length >= 2), of = m => m.p[together(m)[0]], won = m => of(m).res === 'W', nights = sessions(matches).reverse();
  const maps = new Set(ms.map(m => m.map)), seen = new Set();
  const sq = (k, t, d, ico, lv, list, f, max) => make(k, t, d, ico, lv, climb(list, lv, f, max));
  out.squad = [
    sq('duo', 'Dupla dinâmica', 'Vitórias de L4ngoni e Mattin em duo', 'II', [10, 50, 100, 250], ms.filter(m => formOf(m) === 'l4+mt'), won),
    sq('trio', 'Trio de ferro', 'Vitórias com os três juntos', 'III', [10, 50, 100, 250], ms.filter(m => formOf(m) === TRIO), won),
    sq('perfect', 'Noite perfeita', 'Noites com 4 ou mais partidas, todas vencidas', '100', FEW, nights, n => n.ms.length >= 4 && n.ms.every(won)),
    sq('marathon', 'Maratona', 'Noites com 10 partidas ou mais', '10', FEW, nights, n => n.ms.length >= 10),
    sq('back', 'Virada histórica', 'Vitórias depois de estar 6 rounds atrás', '↻', FEW, duo, m => (comeback(m, together(m)[0])?.gap || 0) >= 6),
    sq('crush', 'Atropelo', 'Vitórias por 13 a 2 ou melhor', '13', SOME, duo, m => of(m).us === 13 && of(m).them <= 2),
    sq('ot', 'Nervos de aço', 'Vitórias na prorrogação', 'OT', MANY, duo, m => won(m) && of(m).us + of(m).them > 24),
    sq('pistols', 'Dois de dois', 'Vitórias com os dois pistols ganhos', 'P', [1, 10, 50, 100], duo, m => { const r = roundsOf(m, together(m)[0]); return won(m) && r[0]?.won && r[12]?.won; }),
    sq('maps', 'Donos do mapa', `Mapas diferentes vencidos, de ${maps.size} no rodízio`, '◈', [...new Set([2, 4, maps.size - 1, maps.size])], duo, m => (won(m) ? seen.add(m.map).size : 0), true),
  ];
  return out;
}
// Níveis em ordem de data, do mais novo para o mais antigo: [{who, f, level, at, id, night}].
export const feed = F => Object.entries(F).flatMap(([who, l]) => l.flatMap(f => f.on.map((o, i) => ({ who, f, level: i + 1, ...o })))).sort((a, b) => b.at.localeCompare(a.at));
export const ROMAN = ['', 'I', 'II', 'III', 'IV'];
