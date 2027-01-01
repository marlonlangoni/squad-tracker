// Junta o que foi coletado em raw/ com o squad-data.json atual e grava o squad-data.json novo.
// Uso (na pasta do projeto):  node tools/build-data.mjs
// Os arquivos de raw/ vêm de tools/collect-henrik.mjs (automático) ou da coleta pelo navegador no Tracker.gg.
// Arquivos lidos (todos opcionais; o que faltar mantém o valor anterior):
//   raw/profile.json        saída de tools/collect-profile.js
//   raw/overview-<id>.json  saída de tools/parse-page.js na página /overview?...&season=<id>  (id = l4, mt, sd)
//   raw/performance-<id>.json  saída de tools/parse-page.js na página /performance
//   raw/matches-l4.json     saída de tools/parse-page.js na página /matches do L4ngoni (parceiros de time)
//   raw/reads.json          {"l4":{"role","text"},"mt":{...},"sd":{...}}  textos de leitura novos
//   raw/agents.json         função e cor dos agentes (HenrikDev)
//   match-cache.json        partidas já baixadas pela HenrikDev (RR, agente e horário de cada uma)
//
// Duas coletas gravam o mesmo arquivo, e nenhuma pode apagar o que só a outra sabe:
//   - Tracker Score e percentis ("top 20%") só existem no Tracker.gg: ficam em players[id].trn, com a data.
//   - RR, agente, horário e id de cada partida só existem na HenrikDev: as últimas partidas saem sempre do cache.
//
// Virada de ato: o ato novo só assume os números de um jogador depois de MIN_ATO partidas dele. Até lá os números
// do ato anterior continuam valendo e players[id].novo conta como anda o começo do ato. Quando vira, os números
// antigos vão para data.prev (o site mostra como "ato passado") e para atos/<ato>.json (arquivo).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => path.join(root, ...a);
const readJSON = f => { try { const t = fs.readFileSync(P(f), 'utf8'); const j = JSON.parse(t); return typeof j === 'string' ? JSON.parse(j) : j; } catch { return null; } };
const IDS = { l4: 'L4ngoni#1989', mt: 'Mattin#1993', sd: 'Snoop Dogglas#2908' };
const MIN_ATO = 5;

const data = readJSON('squad-data.json');
if (!data) { console.error('squad-data.json não encontrado ou inválido'); process.exit(1); }
delete data.goalsBase; // metas antigas: hoje o site calcula as da semana a partir das partidas (sai do arquivo na próxima gravação)
const before = JSON.stringify({ ...data, updatedAt: null });
const log = [];

const V = x => (Array.isArray(x) ? x[0] : x);
const clone = o => JSON.parse(JSON.stringify(o));
const rated = r => !!r && !/unrated|unranked/i.test(r);
const actKey = a => { const m = /^(E|V)(\d+):\s*A(\d+)/.exec(a || ''); if (!m) return 0; return m[1] === 'E' ? +m[2] * 10 + +m[3] : 100 + (+m[2] - 25) * 10 + +m[3]; };

/* ---------- o que só o Tracker.gg tem ---------- */
// No Tracker.gg o número vem como [valor, percentil]. Aqui o valor fica em `s` e o percentil vai para `trn`.
function trackerOnly(s, act, at) {
  const pct = {};
  for (const [k, v] of Object.entries(s || {})) if (Array.isArray(v) && v[1] != null) pct[k] = v[1];
  const score = V(s?.trnPerformanceScore) ?? null;
  return Object.keys(pct).length || score != null ? { act, at, score, pct } : null;
}
const plain = s => Object.fromEntries(Object.entries(s || {}).filter(([k, v]) => v != null && k !== 'timePlayed' && k !== 'trnPerformanceScore').map(([k, v]) => [k, V(v)]));

// Arquivos gravados antes desta regra: separa o que é do Tracker.gg (do próprio arquivo ou do ponto de partida do ato).
const baseline = readJSON('trn-baseline.json');
for (const id of Object.keys(IDS)) {
  const cur = data.players[id];
  cur.act ??= data.act; cur.seasonId ??= data.seasonId;
  if (!cur.trn) {
    const t = trackerOnly(cur.s, cur.act, data.updatedAt) || (baseline?.season === cur.seasonId ? trackerOnly(baseline.players?.[id]?.s, baseline.act, baseline.at) : null);
    if (t) cur.trn = t;
  }
  cur.s = plain(cur.s);
}

/* ---------- números do ato ---------- */
const profile = readJSON('raw/profile.json');
const waiting = new Set(); // jogadores que já têm partida no ato novo, mas ainda não o bastante para ele assumir
if (profile) {
  for (const [id, riot] of Object.entries(IDS)) {
    const p = profile[riot]; if (!p || !p.s) { log.push(`perfil ${id}: sem dados`); continue; }
    const cur = data.players[id];
    const act = (p.seasonName || '').replace(/\s*Competitive$/i, '') || cur.act;
    const n = V(p.s.matchesPlayed) || 0;
    const turned = p.season && p.season !== cur.seasonId;
    if (turned && actKey(act) < actKey(cur.act)) { log.push(`perfil ${id}: ignorado (números de um ato mais antigo, ${act})`); waiting.add(id); continue; }
    if (turned && n < MIN_ATO) {
      cur.novo = { act, seasonId: p.season, m: n, w: V(p.s.matchesWon) || 0, l: V(p.s.matchesLost) || 0, t: V(p.s.matchesTied) || 0, rank: rated(p.rank) ? p.rank : null, need: p.need ?? null };
      cur.level = p.level || cur.level;
      waiting.add(id);
      log.push(`perfil ${id}: ${n} partida(s) em ${act}; os números continuam no ${cur.act} até chegar a ${MIN_ATO}`);
      continue;
    }
    if (turned) {
      const snap = clone(cur); delete snap.novo;
      if (data.prev?.act !== cur.act) data.prev = { act: cur.act, seasonId: cur.seasonId, reads: data.reads, players: {} };
      data.prev.players[id] = snap;
      fs.mkdirSync(P('atos'), { recursive: true });
      const f = `atos/${cur.act.replace(/[^A-Za-z0-9]+/g, '-')}.json`, file = readJSON(f) || { act: cur.act, seasonId: cur.seasonId, reads: data.reads, players: {} };
      file.players[id] = snap;
      fs.writeFileSync(P(f), JSON.stringify(file, null, 1));
      // Antes do elo novo sair, o site usa o elo em que a pessoa terminou o ato.
      cur.lastRank = rated(cur.rank) ? cur.rank : cur.lastRank;
      cur.act = act; cur.seasonId = p.season;
      delete cur.novo; delete cur.rr; delete cur.trn;
      if (data.seasonId !== p.season) { log.push(`ATO NOVO: ${data.act} -> ${act}`); data.act = act; data.seasonId = p.season; }
      else log.push(`perfil ${id}: passou para o ${act}`);
    }
    const fromTracker = p.source !== 'henrikdev' && trackerOnly(p.s, act, new Date().toISOString());
    if (fromTracker) cur.trn = fromTracker;
    Object.assign(cur, {
      rank: p.rank || cur.rank, peak: p.peak || cur.peak, peakAct: p.peakAct || cur.peakAct, level: p.level || cur.level,
      playtime: p.s.timePlayed ? Math.round(p.s.timePlayed / 3600) : cur.playtime,
      s: plain(p.s),
      agents: p.agents?.length ? p.agents.map(a => ({ ...a, wr: +(+a.wr).toFixed(1), kd: +(+a.kd).toFixed(2), adr: +(+a.adr).toFixed(1), acs: +(+a.acs).toFixed(1) })) : cur.agents,
      agentCount: p.agentCount ?? cur.agentCount,
      roles: p.roles?.length ? p.roles.map(r => ({ ...r, wr: +(+r.wr).toFixed(1), kd: +(+r.kd).toFixed(2) })) : cur.roles,
    });
    if (rated(cur.rank)) delete cur.lastRank;
    if (p.source === 'henrikdev') { cur.need = p.need || undefined; cur.shields = p.shields ?? undefined; }
    log.push(`perfil ${id}: ${p.rank}, ${n} partidas`);
  }
  // Ato novo no ar, mas ninguém passou para ele ainda: o site avisa que ele começou.
  const next = Object.values(data.players).map(p => p.novo).find(Boolean);
  if (next && next.seasonId !== data.seasonId) data.next = { act: next.act, seasonId: next.seasonId }; else delete data.next;
}

/* ---------- últimas partidas: sempre do cache da HenrikDev, que tem RR, agente e horário ---------- */
const cache = readJSON('match-cache.json')?.matches || {};
const ord = n => (n === 1 ? 'MVP' : n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'));
const div = (a, b) => (b ? a / b : 0);
const rowOf = (m, id, mid) => { const x = m.p[id]; return [m.map, x.us, x.them, ord(x.place), x.k, x.d, x.a, Math.round(div(x.dmg - x.dmgIn, x.rounds)), Math.round(div(x.hs, x.hs + x.bs + x.ls) * 100), Math.round(div(x.score, x.rounds)), x.rr ?? null, x.agent || null, m.at, mid]; };
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[4] === b[4] && a[5] === b[5] && a[6] === b[6];
function recentOf(id, fallback) {
  const mine = Object.entries(cache).filter(([, m]) => m.p[id]).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, 30).map(([mid, m]) => rowOf(m, id, mid));
  // O Tracker.gg já viu uma partida que a HenrikDev ainda não trouxe: fica a lista dele, completada com o que o cache souber.
  if (fallback?.length && !mine.slice(0, 5).some(r => same(r, fallback[0]))) return fallback.map(r => mine.find(x => same(x, r)) || r).slice(0, 20);
  return mine.length ? mine.slice(0, 20) : fallback;
}

for (const id of Object.keys(IDS)) {
  const cur = data.players[id];
  const ov = readJSON(`raw/overview-${id}.json`);
  const fromTracker = ov?.ok && ov.source !== 'henrikdev';
  if (ov && ov.ok && !waiting.has(id)) {
    if (ov.maps?.length) cur.maps = ov.maps;
    if (ov.weapons?.length) cur.weapons = ov.weapons;
    if (ov.rr && (ov.rr.nw || ov.rr.nl || ov.rr.now != null)) cur.rr = ov.rr; // RR médio por vitória e derrota (só a HenrikDev tem)
    log.push(`overview ${id}: ${ov.maps?.length || 0} mapas, ${ov.recent?.length || 0} partidas`);
  } else if (ov && !ov.ok) log.push(`overview ${id}: ignorado (página incompleta)`);
  const recent = recentOf(id, fromTracker ? ov.recent : cur.recent);
  if (recent?.length) cur.recent = recent;
  const pf = readJSON(`raw/performance-${id}.json`);
  if (pf && pf.ok && pf.history?.length) { cur.history = pf.history; log.push(`histórico ${id}: ${pf.history.length} atos`); }
}

const mt = readJSON('raw/matches-l4.json');
if (mt && mt.ok && !waiting.has('l4')) { data.teammates = { l4: mt.teammates.filter(t => ['Mattin', 'Snoop Dogglas'].includes(t.nick)) }; log.push('parceiros: atualizado'); }

// Função e cor de cada agente: o site precisa delas para montar qualquer recorte (7 dias, só o duo…).
const agentInfo = readJSON('raw/agents.json');
if (agentInfo) data.agentInfo = { ...data.agentInfo, ...agentInfo };

const reads = readJSON('raw/reads.json');
if (reads && reads.l4 && reads.mt && reads.sd && JSON.stringify(reads) !== JSON.stringify(data.reads)) { data.reads = reads; data.readsAt = new Date().toISOString().slice(0, 10); log.push('textos de leitura: atualizados'); }

// Só grava se algum número mudou: assim o "Dados há X" do site conta desde a última novidade e a coleta não faz commit à toa.
if (JSON.stringify({ ...data, updatedAt: null }) === before) {
  console.log('squad-data.json: nada mudou');
} else {
  const tz = -new Date().getTimezoneOffset(), sg = tz >= 0 ? '+' : '-', pad = n => String(Math.abs(n)).padStart(2, '0');
  data.updatedAt = new Date(Date.now() + tz * 60000).toISOString().slice(0, 19) + `${sg}${pad(Math.trunc(tz / 60))}:${pad(tz % 60)}`;
  fs.writeFileSync(P('squad-data.json'), JSON.stringify(data, null, 1));
  console.log('squad-data.json atualizado em', data.updatedAt);
}
for (const l of log) console.log(' -', l);
