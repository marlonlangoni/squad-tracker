// Carrega squad-data.json e partidas.json e calcula tudo que as telas precisam.
import { DEFAULT_FILTER, hotAgent, isDefault, loadMatches, lobby, playerFrom, select, streak, together } from './matches.js';
import { recentRow } from './agg.js';
const BASE = import.meta.env.BASE_URL;

export const PLAYERS = [
  // O agente do card e do perfil é o que está em alta nos últimos dias de cada um (ver hotAgent em matches.js).
  { id: 'l4', name: 'Marlon', nick: 'L4ngoni', tag: '1989', color: '#ff8a3d' },
  { id: 'mt', name: 'Henrique', nick: 'Mattin', tag: '1993', color: '#4fb3ff' },
  { id: 'sd', name: 'Douglas', nick: 'Snoop Dogglas', tag: '2908', color: '#c084fc' },
];
// Cor de destaque de agentes em que a cor oficial fica escura demais no fundo do app.
const AGENT_COLOR = { Astra: '#9a6bff', Omen: '#8980eb', Vyse: '#8b6cff', Deadlock: '#7fa6ff', Iso: '#7a63ff', Fade: '#7f8cff', Hush: '#ff7ac7', Neon: '#6f8dff', Cypher: '#8ab4ff', Yoru: '#5f7bff', Viper: '#3fd08a', Veto: '#35c9d6', Chamber: '#e2b36a', Clove: '#e07be0', Reyna: '#d85bd0', Killjoy: '#ffd24a', Miks: '#f2a93b', Brimstone: '#e08a4a', 'KAY/O': '#7c93ff', Gekko: '#b8f04a', Breach: '#ff8a4a', Tejo: '#f0b04a', Waylay: '#c77bff', Harbor: '#3fc9a8', Skye: '#7fd07a', Sage: '#52ffd0', Jett: '#8fd8ff', Raze: '#ff7a45', Phoenix: '#ff6c40', Sova: '#3f8fff' };

// Função dos agentes que têm arte no app. Agente que acabou de sair no jogo e ainda não tem arte nunca vai para o card.
const ROLE_OF = Object.fromEntries(Object.entries({
  Duelist: 'Hush Iso Jett Neon Phoenix Raze Reyna Waylay Yoru', Initiator: 'Breach Fade Gekko KAY/O Skye Sova Tejo',
  Controller: 'Astra Brimstone Clove Harbor Miks Omen Viper', Sentinel: 'Chamber Cypher Deadlock Killjoy Sage Veto Vyse',
}).flatMap(([r, l]) => l.split(' ').map(n => [n, r])));
export const hasArt = n => !!ROLE_OF[n];
export const AGENTS = Object.keys(ROLE_OF);

// Agentes com vídeo "idle" para o card, gerados por tools/key-idle.py. Os outros se mexem por código (Idle.jsx).
const IDLE = ['sova', 'astra', 'raze'];

export const slug = n => {
  const s = String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { sky: 'skye', 'kay-o': 'kayo' }[s] || s;
};
export const asset = {
  pose: a => `${BASE}assets/agents/pose/${slug(a)}.webp`,
  poseTrim: a => `${BASE}assets/agents/pose-trim/${slug(a)}.webp`,
  player: id => `${BASE}assets/players/${id}.webp`,
  portrait: a => `${BASE}assets/agents/portrait/${slug(a)}.webp`,
  role: r => `${BASE}assets/roles/${slug(r)}.webp`,
  rank: r => `${BASE}assets/ranks/${slug(r)}.webp`,
  map: m => `${BASE}assets/maps/${slug(m)}.webp`,
  idle: a => (IDLE.includes(slug(a)) ? `${BASE}assets/agents/idle/${slug(a)}.webm` : null),
  idlePoster: a => `${BASE}assets/agents/idle/${slug(a)}.webp`,
  mini: m => `${BASE}assets/maps/mini/${slug(m)}.webp`,
  mapThumb: m => `${BASE}assets/maps/thumb/${slug(m)}.webp`,
  weapon: w => `${BASE}assets/weapons/${slug(w)}.webp`,
};

const V = x => (Array.isArray(x) ? x[0] : x);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const TIERS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant', 'Immortal', 'Radiant'];
const TIERS_PT = { Iron: 'Ferro', Bronze: 'Bronze', Silver: 'Prata', Gold: 'Ouro', Platinum: 'Platina', Diamond: 'Diamante', Ascendant: 'Ascendente', Immortal: 'Imortal', Radiant: 'Radiante' };
export const ROLES_PT = { Duelist: 'Duelista', Initiator: 'Iniciador', Controller: 'Controlador', Sentinel: 'Sentinela' };

// Sem elo: durante as partidas de colocação do ato a Riot devolve "Unrated".
export const rated = r => !!r && !/unrated|unranked/i.test(r);
export const rankPT = r => { if (!rated(r)) return 'Sem elo'; const [t, d] = String(r).split(' '); return (TIERS_PT[t] || t) + (d ? ' ' + d : ''); };
const rIdx = r => { const [t, d] = String(r || '').split(' '); const ti = TIERS.indexOf(t); if (ti < 0) return null; if (t === 'Radiant') return 24; return ti * 3 + (+d || 1) - 1; };
const rName = i => { i = Math.floor(i); if (i >= 24) return 'Radiant'; i = Math.max(0, i); return TIERS[Math.floor(i / 3)] + ' ' + ((i % 3) + 1); };
const actKey = a => { const m = /^(E|V)(\d+):\s*A(\d+)/.exec(a || ''); if (!m) return 0; return m[1] === 'E' ? +m[2] * 10 + +m[3] : 100 + (+m[2] - 25) * 10 + +m[3]; };

const posIn = est => { const f = est - Math.floor(est); return f < 0.34 ? 'começo' : f < 0.67 ? 'meio' : 'final'; };

function estimateMMR(p, act, d) {
  // Com o RR por partida (HenrikDev): parte do RR de agora e anda pela diferença entre o que ganha e o que perde.
  // Com MMR igual ao elo, vitória e derrota valem parecido; cada 10 RR de diferença vale mais ou menos uma divisão.
  const rr = p.rr;
  // Em colocação ainda não há elo: a conta parte do elo em que a pessoa terminou o ato anterior.
  const rank = rated(p.rank) ? p.rank : p.lastRank;
  if (!rated(rank)) return null;
  if (rated(p.rank) && rr && rr.nw >= 5 && rr.nl >= 5 && rr.w && rr.l) {
    const now = rIdx(rank) + clamp((rr.now ?? 50) / 100, 0, 0.99);
    const gap = clamp((rr.w - rr.l) / 10, -1.5, 1.5);
    const est = clamp(now + gap, 0, 24.99);
    return {
      est, diff: gap, rank: rName(est), rankPT: rankPT(rName(est)), pos: posIn(est),
      verdict: gap >= 0.3 ? 'acima' : gap <= -0.3 ? 'abaixo' : 'perto',
      src: 'rr', rrW: rr.w, rrL: rr.l, n: rr.nw + rr.nl, keep: rr.l / (rr.w + rr.l) * 100,
    };
  }
  const base = rIdx(rank) + 0.5;
  const form = clamp((d.win - 50) * 0.15, -1, 1);
  const perf = clamp((((d.ddP ?? 50) + (d.kdP ?? 50)) / 2 - 50) / 50 * 0.6, -0.6, 0.6);
  const prev = (p.history || []).filter(h => h[0] !== act).sort((a, b) => actKey(a[0]) - actKey(b[0])).slice(-6)
    .map(h => rIdx(h[1])).filter(x => x != null).sort((a, b) => a - b);
  const med = prev.length ? (prev.length % 2 ? prev[(prev.length - 1) / 2] : (prev[prev.length / 2 - 1] + prev[prev.length / 2]) / 2) + 0.5 : base;
  const hist = clamp((med - base) * 0.25, -1, 1);
  const est = base + form + perf + hist;
  const diff = est - base;
  return {
    est, diff, rank: rName(est), rankPT: rankPT(rName(est)),
    verdict: diff >= 0.6 ? 'acima' : diff <= -0.6 ? 'abaixo' : 'perto',
    pos: posIn(est),
  };
}

function derive(p, act, lp) {
  const s = p.s, v = k => V(s[k]);
  // O Tracker Score só existe no Tracker.gg: vem em p.trn, com a data, e vale para o ato em que foi lido.
  const trn = p.trn && p.trn.act === act ? p.trn : null;
  // kdP, acsP…: de quantos % dos outros 9 jogadores da partida ele fica na frente, em média.
  const P = k => lp?.[k] ?? null;
  const d = {
    matches: v('matchesPlayed'), wins: v('matchesWon'), losses: v('matchesLost'), ties: v('matchesTied'),
    win: v('matchesWinPct'),
    kd: v('kDRatio'), kdP: P('kd'),
    adr: v('damagePerRound'), adrP: P('adr'),
    dd: v('damageDeltaPerRound'), ddP: P('dd'),
    hs: v('headshotsPercentage'), hsP: P('hs'),
    kast: v('kAST'), kastP: P('kast'),
    acs: v('scorePerRound'), acsP: P('acs'),
    imp: P('all'),
    trn: v('trnPerformanceScore') ?? trn?.score ?? null, trnAt: trn?.at || null,
    mvps: v('mVPs'), aces: v('aces'),
    kills: v('kills'), deaths: v('deaths'), assists: v('assists'),
    rounds: v('roundsPlayed'), rwin: v('roundsWinPct'),
    kpr: v('killsPerRound'), fbpr: v('firstBloodsPerRound'), fdpr: v('firstDeathsPerRound'),
    fb: v('firstBloods'), fd: v('firstDeaths'),
    mostKills: v('mostKillsInMatch'), flawless: v('flawless'),
    k3: v('kills3K'), k4: v('kills4K'), k5: v('kills5K'),
    atkKD: v('attackKDRatio'), defKD: v('defenseKDRatio'),
    atkADR: v('attackDamagePerRound'), defADR: v('defenseDamagePerRound'),
    atkWin: v('attackRoundsWinPct'), defWin: v('defenseRoundsWinPct'),
    atkKAST: v('attackKAST'), defKAST: v('defenseKAST'),
  };
  const c = v('clutches') || 0, cl = v('clutchesLost') || 0;
  const tot = v('dealtHeadshots') + v('dealtBodyshots') + v('dealtLegshots');
  Object.assign(d, {
    esr: d.fb / (d.fb + d.fd) * 100,
    clutchesWon: c, clutchesLost: cl, clutch: c + cl ? c / (c + cl) * 100 : null,
    clutchBy: [1, 2, 3, 4, 5].map(n => ({ n, w: v('clutches1v' + n) || 0, l: v('clutchesLost1v' + n) || 0 })),
    multi: (d.k3 + d.k4 + d.k5) / d.matches,
    surv: v('survived') / d.rounds * 100,
    traded: v('traded') / d.deaths * 100,
    mvp: d.mvps / d.matches * 100,
    head: v('dealtHeadshots') / tot * 100, body: v('dealtBodyshots') / tot * 100, leg: v('dealtLegshots') / tot * 100,
  });
  d.rated = rated(p.rank);
  d.mmr = estimateMMR(p, act, d);
  if (d.mmr) { d.mmr.base = rIdx(d.rated ? p.rank : p.lastRank); d.mmr.peak = rIdx(p.peak); }
  // Caminho até o próximo elo: cada divisão vai de 0 a 100 RR (de Imortal para cima a conta é outra).
  const rrNow = p.rr?.now, cur = d.rated ? rIdx(p.rank) : null;
  if (typeof rrNow === 'number' && cur != null && cur < 21) {
    const left = Math.max(0, 100 - rrNow), win = p.rr.w || 20;
    d.prog = { rr: rrNow, left, next: rName(cur + 1), nextPT: rankPT(rName(cur + 1)), wins: Math.max(1, Math.ceil(left / win)) };
  }
  return d;
}

// Métricas usadas no perfil, nas comparações e no glossário.
// low: menor é melhor. pk: chave do percentil no Tracker (quando existe).
export const METRICS = {
  imp: { l: 'Impacto', d: 0, u: '%', g: 'Em média, de quantos % dos outros 9 jogadores da partida ele fica na frente, juntando ACS, K/D, dano, saldo de dano, HS% e KAST. 50% é o meio da sala.' },
  win: { l: 'Vitórias', d: 1, u: '%', g: 'Porcentagem de partidas vencidas no ato.' },
  rwin: { l: 'Rounds vencidos', d: 1, u: '%', g: 'Porcentagem de rounds vencidos.' },
  kd: { l: 'K/D', d: 2, pk: 'kdP', g: 'Abates divididos por mortes.' },
  adr: { l: 'ADR', d: 1, pk: 'adrP', g: 'Dano médio causado por round.' },
  dd: { l: 'DDΔ', d: 1, pk: 'ddP', g: 'Dano causado menos dano recebido, por round. Positivo = ganha as trocas de dano.' },
  hs: { l: 'HS%', d: 1, u: '%', pk: 'hsP', g: 'Porcentagem dos acertos que pegam na cabeça.' },
  kast: { l: 'KAST', d: 1, u: '%', pk: 'kastP', g: 'Rounds em que teve abate, assistência, sobreviveu ou foi trocado.' },
  acs: { l: 'ACS', d: 0, pk: 'acsP', g: 'Pontuação média de combate por round.' },
  fbpr: { l: 'First Bloods/round', d: 3, g: 'Quantas vezes por round abre o confronto matando primeiro.' },
  fdpr: { l: 'First Deaths/round', d: 3, low: true, g: 'Quantas vezes por round é o primeiro a morrer.' },
  esr: { l: 'Sucesso na entrada', d: 1, u: '%', g: 'Dos duelos de abertura que participou, quantos venceu (FB ÷ (FB + FD)).' },
  clutch: { l: 'Clutches vencidos', d: 1, u: '%', g: 'Rounds vencidos quando era o último vivo do time.' },
  multi: { l: 'Multi-kills/partida', d: 2, g: 'Rounds com 3 ou mais abates, por partida.' },
  surv: { l: 'Sobrevivência', d: 1, u: '%', g: 'Rounds em que terminou vivo.' },
  mvp: { l: 'MVPs', d: 1, u: '%', g: 'Porcentagem das partidas em que foi o melhor do jogo.' },
  atkKD: { l: 'K/D no ataque', d: 2, g: 'K/D só nos rounds de ataque.' },
  defKD: { l: 'K/D na defesa', d: 2, g: 'K/D só nos rounds de defesa.' },
};

const pctText = p => `fica na frente de ${Math.round(p)}% da sala`;
export const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));

const SW_KEYS = ['imp', 'win', 'kd', 'adr', 'dd', 'hs', 'kast', 'acs', 'fbpr', 'fdpr', 'esr', 'clutch', 'multi', 'surv', 'mvp'];

// Pontos fortes e onde melhorar: posição na sala (contra os outros 9 de cada partida) + comparação com o squad.
// A média da sala é 50% por definição, e numa amostra grande quase todo mundo fica entre 35% e 65%.
const ROOM_HI = 55, ROOM_LO = 45;
function analyze(players, me) {
  const strengths = [], weaknesses = [], many = players.length > 1, who = players.length > 2 ? 'do trio' : 'dos dois';
  for (const k of SW_KEYS) {
    const m = METRICS[k], v = me.d[k];
    if (v == null || Number.isNaN(v)) continue;
    const vals = players.map(p => p.d[k]).filter(x => x != null && !Number.isNaN(x));
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const better = many && (m.low ? v <= Math.min(...vals) : v >= Math.max(...vals));
    const worse = many && (m.low ? v >= Math.max(...vals) : v <= Math.min(...vals));
    const rel = mean ? ((v - mean) / Math.abs(mean)) * (m.low ? -1 : 1) : 0;
    const pc = k === 'imp' ? v : m.pk ? me.d[m.pk] : null;
    const item = { k, label: m.l, val: fmt(v, m.d) + (m.u || ''), pc };
    if (pc != null) {
      if (pc >= ROOM_HI) strengths.push({ ...item, score: 50 + (pc - 50) * 3 + (better ? 6 : 0), why: `Em média ${pctText(pc)}${better ? ` e é o melhor ${who}` : ''}.` });
      else if (pc <= ROOM_LO) weaknesses.push({ ...item, score: 50 + (50 - pc) * 3 + (worse ? 6 : 0), why: `Em média ${pctText(pc)}${worse ? ` e é o mais baixo ${who}` : ''}.` });
      else if (better && rel > 0.08) strengths.push({ ...item, score: 52 + rel * 60, why: `Melhor ${who} (${pctText(pc)}).` });
      else if (worse && rel < -0.08) weaknesses.push({ ...item, score: 52 - rel * 60, why: `O mais baixo ${who} (${pctText(pc)}).` });
    } else if (better && rel > 0.07) strengths.push({ ...item, score: 58 + Math.min(rel, 0.6) * 50, why: `Melhor ${who}, ${Math.round(rel * 100)}% acima da média de vocês.` });
    else if (worse && rel < -0.07) weaknesses.push({ ...item, score: 58 + Math.min(-rel, 0.6) * 50, why: `O mais baixo ${who}, ${Math.round(-rel * 100)}% abaixo da média de vocês.` });
  }
  const roles = (me.roles || []).filter(r => r.m >= 8).sort((a, b) => b.wr - a.wr);
  if (roles.length > 1) {
    const best = roles[0], worst = roles[roles.length - 1];
    if (best.wr >= 55) strengths.push({ k: 'role', label: `Função: ${ROLES_PT[best.n] || best.n}`, val: fmt(best.wr, 1) + '%', score: 58, why: `Melhor função em ${best.m} partidas (K/D ${fmt(best.kd, 2)}).` });
    if (worst.wr < 45) weaknesses.push({ k: 'role', label: `Função: ${ROLES_PT[worst.n] || worst.n}`, val: fmt(worst.wr, 1) + '%', score: 58, why: `Vitórias baixas em ${worst.m} partidas com essa função.` });
  }
  if (weaknesses.length < 2 && me.d.atkKD < me.d.defKD * 0.93) weaknesses.push({ k: 'atkKD', label: 'K/D no ataque', val: fmt(me.d.atkKD, 2), score: 38, why: `Rende menos atacando do que defendendo (K/D ${fmt(me.d.defKD, 2)} na defesa).` });
  if (weaknesses.length < 2) {
    const low = SW_KEYS.filter(k => METRICS[k].pk && me.d[METRICS[k].pk] != null && !weaknesses.some(w => w.k === k) && !strengths.some(s => s.k === k))
      .sort((a, b) => me.d[METRICS[a].pk] - me.d[METRICS[b].pk]).slice(0, 2 - weaknesses.length);
    for (const k of low) weaknesses.push({ k, label: METRICS[k].l, val: fmt(me.d[k], METRICS[k].d) + (METRICS[k].u || ''), pc: me.d[METRICS[k].pk], score: 36, why: `O próximo degrau dele: ${pctText(me.d[METRICS[k].pk])}.` });
  }
  strengths.sort((a, b) => b.score - a.score); weaknesses.sort((a, b) => b.score - a.score);
  return { strengths: strengths.slice(0, 4), weaknesses: weaknesses.slice(0, 4) };
}

// Grupos de métricas do Versus 1×1 (na ordem em que aparecem).
export const VS_GROUPS = [
  { t: 'Resultado', keys: ['win', 'rwin', 'imp'] },
  { t: 'Combate', keys: ['kd', 'adr', 'dd', 'acs', 'hs', 'kast'] },
  { t: 'Duelos', keys: ['fbpr', 'fdpr', 'esr', 'clutch', 'atkKD', 'defKD'] },
  { t: 'Impacto', keys: ['multi', 'mvp', 'surv'] },
];

// Quem vence uma métrica: 1 = a, -1 = b, 0 = empate (diferença menor que 0,5%).
export function cmp(k, a, b) {
  const m = METRICS[k], va = a.d[k], vb = b.d[k];
  if (va == null || vb == null || Number.isNaN(va) || Number.isNaN(vb)) return 0;
  // empate também quando os dois aparecem iguais na tela
  if (Math.abs(va - vb) <= Math.max(Math.abs(va), Math.abs(vb)) * 0.005 || fmt(va, m.d) === fmt(vb, m.d)) return 0;
  return (va > vb) !== !!m.low ? 1 : -1;
}

// Títulos do squad: cada um vai para quem lidera a métrica.
export const TITLES = [
  { k: 'imp', t: 'Motor do time', ico: '◆', why: 'Maior impacto na sala' },
  { k: 'kd', t: 'Exterminador', ico: '✕', why: 'Melhor K/D' },
  { k: 'hs', t: 'Rei do HS%', ico: '◎', why: 'Mais tiros na cabeça' },
  { k: 'adr', t: 'Canhão de dano', ico: '✹', why: 'Mais dano por round' },
  { k: 'dd', t: 'Dono das trocas', ico: '⇄', why: 'Melhor saldo de dano (DDΔ)' },
  { k: 'fbpr', t: 'Abre-alas', ico: '➤', why: 'Mais First Bloods por round' },
  { k: 'clutch', t: 'Sangue frio', ico: '❄', why: 'Mais clutches vencidos' },
  { k: 'kast', t: 'Presença constante', ico: '●', why: 'Maior KAST' },
  { k: 'win', t: 'Pé quente', ico: '▲', why: 'Maior taxa de vitórias' },
  { k: 'mvp', t: 'MVP de carteirinha', ico: '★', why: 'Mais partidas como MVP' },
  { k: 'multi', t: 'Multi-kill', ico: '≡', why: 'Mais rounds com 3+ abates' },
  { k: 'surv', t: 'Sobrevivente', ico: '♥', why: 'Termina mais rounds vivo' },
  { k: 'defKD', t: 'Muralha da defesa', ico: '▣', why: 'Melhor K/D defendendo' },
  { k: 'atkKD', t: 'Rolo compressor', ico: '▶', why: 'Melhor K/D atacando' },
];

const RANK_KEYS = [...new Set(VS_GROUPS.flatMap(g => g.keys))];

// Classificação geral: 3 pontos para o 1º de cada métrica, 2 para o 2º, 1 para o 3º.
export function standings(players) {
  const pts = Object.fromEntries(players.map(p => [p.id, { p, pts: 0, firsts: 0 }]));
  const byKey = {};
  for (const k of RANK_KEYS) {
    const m = METRICS[k];
    const order = players.filter(p => p.d[k] != null && !Number.isNaN(p.d[k]))
      .sort((a, b) => (m.low ? a.d[k] - b.d[k] : b.d[k] - a.d[k]));
    byKey[k] = order;
    order.forEach((p, i) => { pts[p.id].pts += 3 - i; if (i === 0) pts[p.id].firsts++; });
  }
  const table = Object.values(pts).sort((a, b) => b.pts - a.pts || b.firsts - a.firsts);
  return { table, byKey, keys: RANK_KEYS };
}

export const TIER_LIST = TIERS;
export { rIdx, rName, actKey };

const agentColor = (n, c) => AGENT_COLOR[n] || c || '#8d95a8';
export async function loadSquad() {
  // ?t= fura também o cache da CDN do GitHub Pages (até 10 min), não só o do navegador.
  const r = await fetch(`${BASE}squad-data.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  // fotos de perfil dos jogadores (opcional; ver scripts/optimize-assets.mjs)
  const photos = await fetch(`${BASE}assets/players/manifest.json`).then(x => (x.ok ? x.json() : [])).catch(() => []);
  // Sem as partidas o app ainda abre com os números do ato; só os filtros e as telas novas ficam de fora.
  const ms = await loadMatches(j.updatedAt).catch(() => null);
  const info = Object.fromEntries(Object.entries({ ...Object.fromEntries(Object.entries(ROLE_OF).map(([n, role]) => [n, { r: role }])), ...j.agentInfo }).map(([n, x]) => [n, { r: x.r || ROLE_OF[n], c: agentColor(n, x.c) }]));
  return makeSquad({ j, photos, ms, info });
}

// Monta o squad no recorte pedido. Sem filtro valem os números oficiais do ato (squad-data.json); com filtro, tudo é
// recalculado das partidas guardadas, no mesmo formato, e as telas não precisam saber a diferença.
export function makeSquad(raw, filter = DEFAULT_FILTER) {
  const { j, photos, ms, info } = raw, def = isDefault(filter) || !ms;
  const past = ms ? [...new Set(ms.map(m => m.act))].filter(a => actKey(a) < actKey(j.act)).sort((a, b) => actKey(b) - actKey(a))[0] : null;
  const ctx = { act: j.act, prev: j.prev?.act || past || null };
  const players = PLAYERS.map(meta => {
    const live = { ...j.players[meta.id] };
    live.act ||= j.act;
    const list = ms ? select(ms, def ? DEFAULT_FILTER : filter, def ? { ...ctx, act: live.act } : ctx, meta.id) : [];
    // A lista de partidas vem sempre das partidas guardadas: só elas têm o agente, o RR e o link de cada uma.
    if (def && list.length) live.recent = list.slice(0, 20).map(m => recentRow(m, meta.id));
    const snap = !def && filter.period === 'prev' && filter.form === 'all' ? j.prev?.players?.[meta.id] : null;
    const p = def ? live : snap ? { ...live, ...snap } : playerFrom(meta.id, list, live, info);
    if (!p?.agents?.length) return null;
    p.agents = p.agents.map(a => ({ ...a, r: info[a.n]?.r || a.r, c: agentColor(a.n, a.c) }));
    const d = derive(p, p.act, lobby(list, meta.id)), main = p.agents[0];
    const hot = ms ? hotAgent(ms, meta.id) : null, pick = hot?.list.find(a => a.m >= 3 && hasArt(a.n)) || hot?.list.find(a => hasArt(a.n)) || main;
    const card = { ...main, ...p.agents.find(a => a.n === pick.n), n: pick.n, r: info[pick.n]?.r || ROLE_OF[pick.n] || main.r, c: agentColor(pick.n, info[pick.n]?.c) };
    return { ...meta, ...p, d, main, card, hot: hot && { ...hot, ...pick }, streak: ms ? streak(ms, meta.id) : null, lastAt: ms?.find(m => m.p[meta.id])?.at || null, photo: photos.includes(meta.id), read: j.reads?.[meta.id], bestMap: [...p.maps].sort((a, b) => b.wr - a.wr)[0] };
  }).filter(Boolean);

  // mapa do squad: melhor win rate somando as partidas de quem já está no ato; no começo do ato vale o que acabou
  const best = rows => {
    const g = {}; for (const m of rows) { const a = (g[m.n] ||= { n: m.n, w: 0, l: 0 }); a.w += m.w; a.l += m.l; }
    return Object.values(g).filter(m => m.w + m.l >= 8).sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l))[0];
  };
  const before = () => { const m = ms && ctx.prev && best(select(ms, { period: 'prev', form: 'all' }, ctx).map(x => { const r = x.p[together(x)[0]].res; return { n: x.map, w: +(r === 'W'), l: +(r === 'L') }; })); return m && { ...m, prev: true }; };
  const squadMap = best(players.filter(p => p.act === j.act).flatMap(p => p.maps)) || before() || best(players.flatMap(p => p.maps)) || players[0]?.maps[0];

  for (const pl of players) pl.sw = analyze(players, pl);
  for (const pl of players) pl.form = recentForm(pl);

  const ids = new Set(ms ? select(ms, filter, ctx).map(m => m.id) : []);
  return { act: j.act, next: j.next || null, prevAct: ctx.prev, updatedAt: j.updatedAt, players, squadMap, filter, count: ids.size, matches: ms, ctx, raw };
}

/* ---------- forma recente ---------- */
function recentForm(p) {
  const rows = (p.recent || []).map(r => ({ map: r[0], us: r[1], them: r[2], place: r[3], k: r[4], dth: r[5], a: r[6], dd: r[7], hs: r[8], acs: r[9], agent: r[11] || null, id: r[13] || null }))
    .map(r => ({ ...r, res: r.us > r.them ? 'w' : r.us < r.them ? 'l' : 't' }));
  if (!rows.length) return null;
  const sum = f => rows.reduce((a, r) => a + f(r), 0);
  let streak = 0; const first = rows[0].res;
  for (const r of rows) { if (r.res === first && first !== 't') streak++; else break; }
  return {
    rows, n: rows.length,
    wins: rows.filter(r => r.res === 'w').length,
    kd: sum(r => r.k) / Math.max(1, sum(r => r.dth)),
    hs: sum(r => r.hs) / rows.length,
    dd: sum(r => r.dd) / rows.length,
    acs: sum(r => r.acs) / rows.length,
    streak: first === 't' ? 0 : streak, streakRes: first,
    best5: bestAgent(rows.slice(0, 5), p.agents),
  };
}

// Agente com o maior ACS médio nas últimas 5 partidas (empate: K/D). Precisa saber o agente de cada uma.
function bestAgent(rows, known = []) {
  if (rows.length < 5 || rows.some(r => !r.agent)) return null;
  const g = {};
  for (const r of rows) {
    const o = (g[r.agent] ||= { n: r.agent, m: 0, w: 0, l: 0, k: 0, d: 0, acs: 0 });
    o.m++; o.w += r.res === 'w'; o.l += r.res === 'l'; o.k += r.k; o.d += r.dth; o.acs += r.acs;
  }
  const list = Object.values(g).map(o => ({ ...o, acs: o.acs / o.m, kd: o.k / Math.max(1, o.d), r: known.find(a => a.n === o.n)?.r || null }));
  return list.sort((a, b) => b.acs - a.acs || b.kd - a.kd)[0];
}

/* ---------- glossário ---------- */
export const GLOSSARY = [
  ['Elo', 'O rank que aparece no jogo (Ferro, Bronze, Prata, Ouro, Platina, Diamante, Ascendente, Imortal, Radiante), cada um com divisões 1, 2 e 3.'],
  ['RR', 'Rank Rating: os pontos de 0 a 100 dentro da divisão. Ganha ao vencer, perde ao perder.'],
  ['MMR', 'Nota escondida de habilidade que o jogo usa para montar as partidas. Se está acima do elo, você ganha mais RR por vitória e sobe mais rápido.'],
  ['Ato / Episódio', 'As temporadas do competitivo. O elo é recalibrado a cada ato.'],
  ['Impacto', METRICS.imp.g],
  ['Sala', 'Os 10 jogadores de uma partida. "À frente de 60% da sala" quer dizer que, em média, ele supera 60% dos outros 9 naquela métrica.'],
  ['Tracker Score (TRN)', 'Nota geral de desempenho do Tracker.gg (0 a 1000). Aparece no perfil quando a coleta do Tracker.gg rodou no ato.'],
  ['K/D', METRICS.kd.g],
  ['KAD', 'Abates mais assistências, divididos por mortes.'],
  ['ADR', METRICS.adr.g],
  ['DDΔ', METRICS.dd.g],
  ['ACS', METRICS.acs.g],
  ['HS%', METRICS.hs.g],
  ['KAST', METRICS.kast.g],
  ['First Blood (FB)', 'O primeiro abate do round.'],
  ['First Death (FD)', 'Ser o primeiro a morrer no round.'],
  ['Sucesso na entrada (ESR)', METRICS.esr.g],
  ['Clutch', 'Vencer o round sendo o último vivo do time (1v1, 1v2…).'],
  ['Trade (troca)', 'Quando um aliado mata quem acabou de te matar, logo em seguida.'],
  ['Multi-kill', 'Round com 3 ou mais abates (3K, 4K, Ace).'],
  ['Ace', 'Matar os 5 adversários no mesmo round.'],
  ['MVP', 'Melhor jogador da partida (maior ACS). "Team MVP" é o melhor do time que perdeu.'],
  ['Win %', METRICS.win.g],
  ['Rounds vencidos', METRICS.rwin.g],
  ['Sobrevivência', METRICS.surv.g],
];

export function ago(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const h = Math.round(ms / 36e5);
  if (h < 1) return 'agora há pouco';
  if (h < 24) return `há ${h} h`;
  const dd = Math.round(h / 24);
  return dd === 1 ? 'ontem' : `há ${dd} dias`;
}

export function go(hash) { if (location.hash !== hash) location.hash = hash; }

// Aviso para quando os números de alguém não são do ato que está no topo do app (ainda não jogou o bastante no ato novo).
export function actNote(p, squad) {
  const n = p.novo;
  if (n) return `${actLabel(n.act)}: ${n.w}V ${n.l}D${n.need ? `, ${n.need === 1 ? 'falta 1 partida' : `faltam ${n.need} partidas`} para sair o elo` : ''}`;
  if (!rated(p.rank)) return p.need ? `Em colocação: ${p.need === 1 ? 'falta 1 partida' : `faltam ${p.need} partidas`} para sair o elo` : 'Em colocação no ato';
  if (squad && p.act !== squad.act) return `Ainda não jogou o ${actLabel(squad.act)}: números do ${actLabel(p.act)}`;
  return null;
}
export const dayPT = iso => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

// "V26: A6" e o formato do Tracker, "V26: ACT VI", viram "V26 · Ato 6".
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
export const actLabel = a => { const m = /^([EV]\d+):\s*A(?:CT\s+)?(\d+|[IVX]+)$/i.exec(a || ''); return m ? `${m[1]} · Ato ${ROMAN[m[2].toUpperCase()] || m[2]}` : a; };
