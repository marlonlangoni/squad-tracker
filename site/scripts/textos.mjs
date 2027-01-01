// Textos de análise de cada jogador (o parágrafo do perfil), escritos com os números que a API já trouxe.
// Uso, na pasta do projeto:
//   node site/scripts/textos.mjs            diz se algum texto pede atualização; se pedir, imprime a ficha de cada um
//   node site/scripts/textos.mjs --ficha    imprime a ficha mesmo sem precisar
//   node site/scripts/textos.mjs --gravar   confere raw/reads.json, grava os textos em squad-data.json e, se o elo ou o
//                                           ato de alguém mudou, refaz a imagem de prévia do link
// Quem escreve o parágrafo é a tarefa agendada do Claude; as regras estão em ATUALIZAR.md, seção "Textos de análise".
// A ficha sai dos mesmos cálculos do site (src/data.js), então o texto não discorda da tela.
//
// Cada texto guarda o ato, o elo e a última partida do jogador na hora em que foi escrito: é assim que o roteiro sabe se
// algo mudou. A coleta automática não mexe em `reads`.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = (...a) => path.resolve(here, '../..', ...a), pub = (...a) => path.resolve(here, '../public', ...a);
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const node = (script, ...args) => execFileSync(process.execPath, [path.join(here, script), ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
const FILE = root('squad-data.json'), NEW = root('raw/reads.json');
const MIN_NEW = 10; // partidas novas de alguém que já pedem um texto novo

/* ---------- os cálculos do site, lidos dos arquivos locais ---------- */
node('sync-data.mjs');
globalThis.fetch = async url => {
  const f = pub(String(url).split('?')[0].replace(/^\/+/, '')), ok = fs.existsSync(f);
  return { ok, status: ok ? 200 : 404, json: async () => readJSON(f) };
};
const { createServer } = await import('vite');
const vite = await createServer({
  configFile: false, root: path.resolve(here, '..'), base: '/', logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
const load = f => vite.ssrLoadModule('/src/' + f);
const D = await load('data.js'), M = await load('matches.js'), A = await load('agg.js'), H = await load('heat.js');
const squad = await D.loadSquad();
await vite.close();

const data = readJSON(FILE), { fmt } = D, V = x => (Array.isArray(x) ? x[0] : x);
const NAME = Object.fromEntries(D.PLAYERS.map(p => [p.id, p.name]));

/* ---------- precisa de texto novo? ---------- */
const nowOf = id => ({ act: data.players[id].act || data.act, rank: data.players[id].rank, last: squad.matches.find(m => m.p[id])?.at || '' });
const moved = id => { const was = data.reads?.[id], is = nowOf(id); return was?.act !== is.act || was?.rank !== is.rank; };

function reasons() {
  return M.IDS.flatMap(id => {
    const was = data.reads?.[id], is = nowOf(id), out = [];
    if (!was?.act) return [`${NAME[id]} ainda não tem texto feito com os dados da API`];
    if (was.act !== is.act) out.push(`${NAME[id]} passou para o ${D.actLabel(is.act)}`);
    else if (was.rank !== is.rank) out.push(`${NAME[id]} mudou de elo: ${D.rankPT(was.rank)} → ${D.rankPT(is.rank)}`);
    const n = squad.matches.filter(m => m.p[id] && m.at > was.last).length;
    if (n >= MIN_NEW) out.push(`${NAME[id]} jogou ${n} partidas desde o último texto`);
    return out;
  });
}

/* ---------- ficha de um jogador ---------- */
function sheet(id) {
  const p = squad.players.find(x => x.id === id), d = p.d, out = [];
  const wl = (w, l, t) => `${w}V ${l}D${t ? ` ${t}E` : ''}`, pc = x => (x % 1 ? fmt(x, 1) : fmt(x)) + '%';
  const mine = squad.matches.filter(m => m.p[id] && m.act === p.act), resOf = l => wl(...['W', 'L', 'T'].map(r => l.filter(m => m.p[id].res === r).length));
  const line = (t, rows) => rows.length && out.push(`${t}: ${rows.join(' | ')}`);

  out.push(`=== ${p.name} (id ${id}, ${p.nick}) ===`);
  out.push(`Elo: ${D.rankPT(p.rank)}${!D.rated(p.rank) && p.lastRank ? ` (terminou o ato passado em ${D.rankPT(p.lastRank)})` : ''}; pico: ${D.rankPT(p.peak)}. ${D.actLabel(p.act)}: ${wl(d.wins, d.losses, d.ties)} em ${d.matches} partidas.`);
  out.push(`Momento: últimas 20: ${resOf(mine.slice(0, 20))}; últimas 10: ${resOf(mine.slice(0, 10))}${p.streak?.n > 2 ? `; ${p.streak.n} ${p.streak.k === 'W' ? 'vitórias' : 'derrotas'} seguidas` : ''}. Última partida: ${D.dayPT(p.lastAt)}.`);

  out.push('Números no ato (lugar entre os três; à frente de quantos % da sala):');
  for (const [k, m] of Object.entries(D.METRICS)) {
    if (d[k] == null || Number.isNaN(d[k])) continue;
    const place = 1 + squad.players.filter(x => x.d[k] != null && (m.low ? x.d[k] < d[k] : x.d[k] > d[k])).length;
    out.push(`  ${m.l} ${fmt(d[k], m.d)}${m.u || ''} (${place}º${d[m.pk] != null ? `; ${Math.round(d[m.pk])}% da sala` : ''})`);
  }
  line('Pontos fortes que a tela mostra', p.sw.strengths.map(s => `${s.label} ${s.val}`));
  line('Onde melhorar que a tela mostra', p.sw.weaknesses.map(s => `${s.label} ${s.val}`));

  if (p.hot) out.push(`Agente em alta (o do card): ${p.hot.n}, ${wl(p.hot.w, p.hot.l)} nos últimos ${p.hot.days} dias em que jogou, K/D ${fmt(p.hot.kd, 2)}`);
  line('Agentes no ato', p.agents.map(a => `${a.n} ${a.m} partidas, ${pc(a.wr)} de vitória, K/D ${fmt(a.kd, 2)}, ACS ${fmt(a.acs)}`));
  line('Funções no ato', [...p.roles].sort((a, b) => b.m - a.m).map(r => `${D.ROLES_PT[r.n] || r.n} ${r.m} partidas, ${pc(r.wr)} de vitória, K/D ${fmt(r.kd, 2)}`));
  line('Mapas no ato', p.maps.map(m => `${m.n} ${wl(m.w, m.l)} (${pc(m.wr)})`));
  const side = k => `K/D ${fmt(V(p.s[k + 'KDRatio']), 2)}, KAST ${fmt(V(p.s[k + 'KAST']))}%, primeiro abate em ${fmt(V(p.s[k + 'FirstBloodsPerRound']) * 100)}% dos rounds, primeiro a morrer em ${fmt(V(p.s[k + 'FirstDeathsPerRound']) * 100)}%`;
  if (p.s.attackFirstDeathsPerRound != null) out.push(`Atacando: ${side('attack')}`, `Defendendo: ${side('defense')}`);

  // Formações e lugares saem das partidas guardadas. No V26 · Ato 6 elas começam depois do início do ato.
  const since = mine.length ? ` (desde ${D.dayPT(mine[mine.length - 1].at)})` : '';
  const forms = [[M.TRIO, 'os três'], ...M.DUOS.map(f => [f, f.split('+').map(x => NAME[x]).join(' e ')]), [id, 'sem o squad']].filter(([f]) => f.split('+').includes(id));
  line('Com quem joga' + since, forms.map(([f, t]) => [t, mine.filter(m => M.formOf(m) === f)]).filter(([, l]) => l.length >= 5).map(([t, l]) => {
    const { s } = A.aggregate(l, id), room = M.lobby(l, id);
    return `${t} ${l.length} partidas, ${fmt(s.matchesWinPct)}% de vitória, K/D ${fmt(s.kDRatio, 2)}${room ? `, impacto ${fmt(room.all)}%` : ''}`;
  }));
  const inAct = new Set(mine.map(m => m.id));
  line('Onde mais morre, do pior mapa para o melhor' + since, [...p.maps].sort((a, b) => a.wr - b.wr).flatMap(m => {
    const f = pub('mapas', `${D.slug(m.n)}.json`); if (!fs.existsSync(f)) return [];
    const ev = readJSON(f), n = {}; let all = 0;
    for (const [mid, x] of Object.entries(ev.m)) for (const k of (inAct.has(mid) && x[id]?.d) || []) { const c = k[2] >= 0 && H.nearest(ev.c, k[2], k[3]); if (c) { n[c[0]] = (n[c[0]] || 0) + 1; all++; } }
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    return all >= 60 ? [`${m.n}: ${top[0]}, ${top[1]} das ${all} mortes dele no mapa`] : [];
  }));
  return out.join('\n');
}

/* ---------- confere o que foi escrito ---------- */
// Todo número do texto tem que estar na ficha do próprio jogador, e porcentagem só vale contra porcentagem: assim um
// número inventado dificilmente passa. Arredondar pode: 53,7% vale como 54%, e 1,14 como 1,1.
const numbers = t => t.replace(/\b1v[1-5]\b/g, '').match(/\d+(?:[.,]\d+)*%?/g) || [];
const forms = n => { const v = parseFloat(n.replace(/\./g, '').replace(',', '.')), u = n.endsWith('%') ? '%' : ''; return [n, ...[0, 1, 2].map(k => v.toFixed(k).replace('.', ',') + u)]; };
const ELO = /\b(?:Ferro|Bronze|Prata|Ouro|Platina|Diamante|Ascendente|Imortal) [123]\b/g;
function problems(r, sheets) {
  const bad = [];
  for (const id of M.IDS) {
    const known = new Set(numbers(sheets[id]).flatMap(forms)), say = t => bad.push(`${NAME[id]}: ${t}`), role = r?.[id]?.role, text = r?.[id]?.text;
    if (typeof role !== 'string' || typeof text !== 'string') { say('falta "role" ou "text"'); continue; }
    const n = text.trim().length, odd = [...new Set(numbers(role + ' ' + text).filter(x => !known.has(x)))];
    if (role.trim().length < 4 || role.trim().length > 45 || /[.:!]$/.test(role.trim())) say('"role" deve ter de 4 a 45 letras, sem ponto no fim');
    if (n < 200 || n > 750) say(`"text" tem ${n} letras; o espaço é de 200 a 750`);
    if (/[<>{}[\]\n*_#]|\b(undefined|NaN|null)\b/.test(role + text)) say('o texto é puro, num parágrafo só: sem marcação nem quebra de linha');
    if (/tracker|\btop \d/i.test(role + text)) say('cita Tracker Score ou "top X%", que o site não mostra mais');
    if (odd.length) say(`número que não está na ficha dele: ${odd.join('; ')}`);
    for (const e of new Set(text.match(ELO))) if (!sheets[id].includes(e)) say(`${e} não é o elo nem o pico dele`);
  }
  return bad;
}

/* ---------- execução ---------- */
const why = reasons(), save = process.argv.includes('--gravar');
if (!save && !why.length && !process.argv.includes('--ficha')) {
  console.log(`NADA A FAZER: ninguém mudou de elo nem de ato, nem jogou ${MIN_NEW} partidas desde o último texto.`);
  process.exit(0);
}
const sheets = Object.fromEntries(M.IDS.map(id => [id, sheet(id)]));
if (!save) {
  const old = M.IDS.map(id => `${NAME[id]}: ${data.reads?.[id] ? `[${data.reads[id].role}] ${data.reads[id].text}` : 'nenhum'}`).join('\n');
  console.log(`ESCREVER: ${why.join('; ') || 'ficha pedida com --ficha'}.\n\n${Object.values(sheets).join('\n\n')}\n\n=== Textos no ar (de ${data.readsAt || 'sem data'}) ===\n${old}\n\nAgora escreva raw/reads.json com as regras de ATUALIZAR.md, seção "Textos de análise", e rode de novo com --gravar.`);
  process.exit(0);
}
if (!fs.existsSync(NEW)) { console.error('raw/reads.json não existe: escreva os textos antes de gravar.'); process.exit(1); }
const novo = readJSON(NEW), bad = problems(novo, sheets);
if (bad.length) { console.error('Nada foi gravado. Corrija raw/reads.json:\n - ' + bad.join('\n - ')); process.exit(1); }
const image = M.IDS.some(moved);
data.reads = Object.fromEntries(M.IDS.map(id => [id, { role: novo[id].role.trim(), text: novo[id].text.trim(), ...nowOf(id) }]));
data.readsAt = new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD, no fuso do PC
fs.writeFileSync(FILE, JSON.stringify(data, null, 1));
fs.rmSync(NEW);
console.log('Textos gravados em squad-data.json.');
if (image) {
  try { node('make-share.mjs', '--so-previa'); console.log('Imagem de prévia do link refeita (site/public/og.png).'); } catch { console.log('AVISO: a imagem de prévia do link não foi refeita. Os textos estão gravados e podem ser publicados assim mesmo.'); }
}
