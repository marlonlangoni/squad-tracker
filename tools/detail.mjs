// Detalhe de uma partida: posições no mapa, rounds, placar da sala e comparação com os outros 9 jogadores.
// Vai para match-details.json (uma linha por partida). O resumo de sempre continua em match-cache.json.
//
// Formato de details.matches[id]:
//   r    rounds, 6 letras cada: vencedor (R/B), como (e abate, f defuse, d explosão, t tempo), atacante (R/B),
//        cerimônia (C clutch, A ace, T thrifty, F flawless, X closer, M ace do time, - nada),
//        economia média dos dois times (R, B) em base 36, de 200 em 200 créditos
//   lob  os 10 jogadores, sem nome: [time, agente, k, d, a, ACS, elo (0 a 24, -1 sem elo), HS%, ADR, KAST%, FB, FD, id do squad ou 0]
//   p    por jogador do squad:
//     lp  quantos % dos outros 9 ele superou: [acs, kd, adr, dd, hs, kast]
//     rk  abates por round (um dígito por round)
//     ro  o que houve com ele no round, em hexadecimal: 1 morreu, 2 foi trocado, 4 primeiro a morrer, 8 primeiro abate
//     wh  acertos por arma do round: {arma: [cabeça, corpo, pernas]}
//     pf, pg  nota de desempenho da Riot e o conceito (pass, merit, distinction)
//     ca  habilidades usadas: [granada, 1, 2, ultimate]
//     d   mortes: [round, segundo, x, y, x de quem matou, y de quem matou, sinais, trocado por, metros até o aliado mais perto, metros até cada colega do squad...]
//     k   abates: [round, segundo, x, y, x da vítima, y da vítima, sinais, quem foi vingado]
//         sinais: 1 primeiro do round, 2 atacando, 4 troca (morte trocada / abate que vingou), 8 depois do plant
//         trocado por / quem foi vingado: 0 ninguém, 1 l4, 2 mt, 3 sd, 4 outro aliado
//   x, y vão de 0 a 1000 no minimapa (-1 quando a API não manda).
// v é a versão do formato. Vale 0 quando o mapa ainda não era conhecido (estreia de ato): sem a escala dele as posições
// saem vazias, e a coleta refaz o detalhe quando a escala chegar.
export const DETAIL_V = 1;
export const TRADE_MS = 3000;
const IDS = ['l4', 'mt', 'sd'];

export const same = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
const div = (a, b) => (b ? a / b : 0);
const letter = t => (/^r/i.test(t || '') ? 'R' : /^b/i.test(t || '') ? 'B' : '-');

// Quem atacou em cada round. Rounds sem informação saem pela regra de lados: troca no round 13 e a cada round da prorrogação.
export function attackers(m) {
  const teamIds = (m.teams || []).map(t => t.team_id), other = t => teamIds.find(x => !same(x, t));
  const atk = (m.rounds || []).map(r => {
    if (r.plant?.player?.team) return r.plant.player.team;
    if (r.winning_team && r.winning_team_role) return /^att/i.test(r.winning_team_role) ? r.winning_team : other(r.winning_team);
    return null;
  });
  const ref = atk.findIndex(a => a);
  if (ref >= 0) {
    const half = i => (i < 12 ? 0 : i < 24 ? 1 : (i - 24) % 2);
    const first = half(ref) === 0 ? atk[ref] : other(atk[ref]);
    for (let i = 0; i < atk.length; i++) if (!atk[i]) atk[i] = half(i) === 0 ? first : other(first);
  }
  return atk;
}

export function killsByRound(m) {
  const rounds = m.rounds || [], at = new Map(rounds.map((r, i) => [r.id ?? i, i])), out = rounds.map(() => []);
  for (const k of m.kills || []) { const i = at.get(k.round) ?? k.round; if (out[i]) out[i].push(k); }
  for (const ks of out) ks.sort((a, b) => a.time_in_round_in_ms - b.time_in_round_in_ms);
  return out;
}

const HOW = { elimination: 'e', defuse: 'f', detonate: 'd' };
const CEREMONY = { clutch: 'C', ace: 'A', thrifty: 'T', flawless: 'F', closer: 'X', teamace: 'M' };
const pct = (v, all) => Math.round(div(all.reduce((t, x) => t + (x < v ? 1 : x === v ? 0.5 : 0), 0) - 0.5, all.length - 1) * 100);

// Posição do jogo para o minimapa: a Riot troca x e y e cada mapa tem a sua escala.
export const toMini = ([xm, ym, xs, ys], loc) => {
  if (!loc) return [-1, -1];
  const u = Math.round((loc.y * xm + xs) * 1000), v = Math.round((loc.x * ym + ys) * 1000);
  return u < 0 || v < 0 || u > 1000 || v > 1000 ? [-1, -1] : [u, v];
};

export function detail(m, puuidToId, map) {
  const players = m.players || [], rounds = m.rounds || [], n = rounds.length || 1;
  const atk = attackers(m), kills = killsByRound(m);
  const team = Object.fromEntries(players.map(p => [p.puuid, p.team_id])), squad = puuidToId;
  const code = puuid => (squad[puuid] ? IDS.indexOf(squad[puuid]) + 1 : 4);
  const at = loc => (map ? toMini(map.t, loc) : [-1, -1]);
  const meters = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 100);

  const st = Object.fromEntries(players.map(p => [p.puuid, { kast: 0, fb: 0, fd: 0 }]));
  const mine = Object.fromEntries(players.filter(p => squad[p.puuid]).map(p => [p.puuid, { rk: '', ro: '', wh: {}, d: [], k: [] }]));
  let rs = '';
  rounds.forEach((r, i) => {
    const ks = kills[i], plant = r.plant?.round_time_in_ms ?? Infinity;
    const econ = t => { const l = (r.stats || []).filter(s => letter(s.player?.team) === t).map(s => s.economy?.loadout_value || 0); return Math.min(35, Math.round(div(l.reduce((a, b) => a + b, 0), l.length) / 200)).toString(36); };
    rs += letter(r.winning_team) + (HOW[String(r.result || '').toLowerCase()] || 't') + letter(atk[i]) + (CEREMONY[String(r.ceremony || '').replace(/^Ceremony/i, '').toLowerCase()] || '-') + econ('R') + econ('B');
    const death = {}; ks.forEach((k, j) => { death[k.victim?.puuid] ??= j; });
    const avengedBy = j => { const k = ks[j]; return ks.slice(j + 1).find(q => q.victim?.puuid === k.killer?.puuid && same(q.killer?.team, k.victim?.team) && q.time_in_round_in_ms - k.time_in_round_in_ms <= TRADE_MS); };
    for (const p of players) {
      const me = p.puuid, s = st[me], j = death[me], died = j != null;
      const own = ks.filter(k => k.killer?.puuid === me && !same(k.victim?.team, team[me]));
      const assist = ks.some(k => (k.assistants || []).some(a => (a.puuid ?? a.assistant_puuid) === me));
      const trade = died ? avengedBy(j) : null, fb = own.length && ks[0] === own[0], fd = died && j === 0;
      if (own.length || assist || !died || trade) s.kast++;
      if (fb) s.fb++; if (fd) s.fd++;
      const o = mine[me]; if (!o) continue;
      o.rk += Math.min(9, own.length); o.ro += ((died ? 1 : 0) | (trade ? 2 : 0) | (fd ? 4 : 0) | (fb ? 8 : 0)).toString(16);
      const sAtk = atk[i] && same(atk[i], team[me]) ? 2 : 0;
      const rst = (r.stats || []).find(x => x.player?.puuid === me), gun = rst?.economy?.weapon?.name;
      if (gun) { const w = (o.wh[gun] ||= [0, 0, 0]); for (const e of rst.damage_events || []) { w[0] += e.headshots || 0; w[1] += e.bodyshots || 0; w[2] += e.legshots || 0; } }
      if (died) {
        const k = ks[j], sec = Math.round(k.time_in_round_in_ms / 1000), pos = Object.fromEntries((k.player_locations || []).map(x => [x.player?.puuid, x.location]));
        const allies = Object.entries(pos).filter(([id, loc]) => loc && id !== me && same(team[id], team[me]));
        const near = k.location && allies.length ? Math.min(...allies.map(([, loc]) => meters(loc, k.location))) : -1;
        const mates = IDS.filter(x => x !== squad[me]).map(x => { const id = players.find(q => squad[q.puuid] === x)?.puuid; return id && pos[id] && k.location && same(team[id], team[me]) ? meters(pos[id], k.location) : -1; });
        o.d.push([i, sec, ...at(k.location), ...at(pos[k.killer?.puuid]), (j === 0 ? 1 : 0) | sAtk | (trade ? 4 : 0) | (k.time_in_round_in_ms > plant ? 8 : 0), trade ? code(trade.killer.puuid) : 0, near, ...mates]);
      }
      for (const k of own) {
        const pos = (k.player_locations || []).find(x => x.player?.puuid === me)?.location;
        const av = ks.find(q => q.killer?.puuid === k.victim?.puuid && same(q.victim?.team, team[me]) && q.victim?.puuid !== me && q.time_in_round_in_ms <= k.time_in_round_in_ms && k.time_in_round_in_ms - q.time_in_round_in_ms <= TRADE_MS);
        o.k.push([i, Math.round(k.time_in_round_in_ms / 1000), ...at(pos), ...at(k.location), (k === ks[0] ? 1 : 0) | sAtk | (av ? 4 : 0) | (k.time_in_round_in_ms > plant ? 8 : 0), av ? code(av.victim.puuid) : 0]);
      }
    }
  });

  const line = p => { const s = p.stats || {}, hits = (s.headshots || 0) + (s.bodyshots || 0) + (s.legshots || 0); return { puuid: p.puuid, p, k: s.kills || 0, d: s.deaths || 0, a: s.assists || 0, acs: div(s.score || 0, n), kd: div(s.kills || 0, s.deaths || 1), adr: div(s.damage?.dealt || 0, n), dd: div((s.damage?.dealt || 0) - (s.damage?.received || 0), n), hs: div(s.headshots || 0, hits) * 100, kast: div(st[p.puuid].kast, n) * 100 }; };
  const L = players.map(line).sort((a, b) => b.acs - a.acs);
  const lob = L.map(x => [letter(x.p.team_id), x.p.agent?.name || '?', x.k, x.d, x.a, Math.round(x.acs), (x.p.tier?.id ?? 0) >= 3 ? x.p.tier.id - 3 : -1, Math.round(x.hs), Math.round(x.adr), Math.round(x.kast), st[x.puuid].fb, st[x.puuid].fd, squad[x.puuid] || 0]);
  const p = {};
  for (const x of L) {
    const id = squad[x.puuid]; if (!id) continue;
    const ac = x.p.ability_casts || {}, perf = x.p.performance;
    p[id] = { lp: ['acs', 'kd', 'adr', 'dd', 'hs', 'kast'].map(k => pct(x[k], L.map(y => y[k]))), ...mine[x.puuid], ca: [ac.grenade || 0, ac.ability1 ?? ac.ability_1 ?? 0, ac.ability2 ?? ac.ability_2 ?? 0, ac.ultimate || 0] };
    if (perf?.score != null) { p[id].pf = Math.round(perf.score); p[id].pg = perf.ratings?.grade || null; }
  }
  return { v: map?.t ? DETAIL_V : 0, r: rs, lob, p };
}

/* ---------- mapas: escala do minimapa, nomes das regiões e área jogável ---------- */
// A área jogável é desenhada com as posições das próprias partidas: uma grade de 160x160 marcando onde alguém já esteve.
export const GRID = 160;
const GRID_MATCHES = 60; // com isso o desenho já estabiliza; depois para de mudar
const regionName = c => { const s = c.superRegionName || '', r = c.regionName || ''; if (/surgimento|spawn/i.test(r)) return /atacante|attack/i.test(s) ? 'Base do ataque' : 'Base da defesa'; return `${s} ${r}`.trim(); };
export async function loadMaps(info) {
  const j = await (await fetch('https://valorant-api.com/v1/maps?language=pt-BR')).json();
  for (const m of j.data || []) {
    if (!m.xMultiplier) continue;
    const t = [m.xMultiplier, m.yMultiplier, m.xScalarToAdd, m.yScalarToAdd];
    const o = (info[m.displayName] ||= { n: 0, g: Buffer.alloc(GRID * GRID / 8).toString('base64') });
    o.t = t; o.c = (m.callouts || []).map(c => [regionName(c), ...toMini(t, c.location)]).filter(c => c[1] >= 0);
  }
}
export function addToGrid(map, m) {
  if (!map?.t || map.n >= GRID_MATCHES) return;
  const g = Buffer.from(map.g, 'base64');
  const put = loc => { const [u, v] = toMini(map.t, loc); if (u < 0) return; const i = Math.min(GRID - 1, Math.floor(v / 1000 * GRID)) * GRID + Math.min(GRID - 1, Math.floor(u / 1000 * GRID)); g[i >> 3] |= 1 << (i & 7); };
  for (const k of m.kills || []) { put(k.location); for (const x of k.player_locations || []) put(x.location); }
  map.g = g.toString('base64'); map.n++;
}

export const saveLines = (fs, file, key, obj) => fs.writeFileSync(file, `{"${key}":{\n` + Object.keys(obj).map(k => JSON.stringify(k) + ':' + JSON.stringify(obj[k])).join(',\n') + '\n}}\n');
