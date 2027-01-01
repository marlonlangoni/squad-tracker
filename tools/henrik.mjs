// Acesso à HenrikDev API (https://api.henrikdev.xyz), usado pela coleta e pelo preenchimento de partidas antigas.
// Chave: variável de ambiente HENRIK_API_KEY, ou uma linha HENRIK_API_KEY=... no arquivo .env da raiz.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const P = (...a) => path.join(root, ...a);
export const readJSON = f => { try { return JSON.parse(fs.readFileSync(P(f), 'utf8')); } catch { return null; } };
export const writeJSON = (f, o) => fs.writeFileSync(P(f), JSON.stringify(o));

const API = 'https://api.henrikdev.xyz';
export const PLATFORM = 'pc';
// A conta responde "na" (shard da Riot), mas as partidas de vocês ficam em "br".
export const REGION = 'br';
export const SQUAD = { l4: 'L4ngoni#1989', mt: 'Mattin#1993', sd: 'Snoop Dogglas#2908' };
export const riotPath = riot => { const [n, t] = riot.split('#'); return `${encodeURIComponent(n)}/${encodeURIComponent(t)}`; };

function apiKey() {
  if (process.env.HENRIK_API_KEY) return process.env.HENRIK_API_KEY.trim();
  try {
    const line = fs.readFileSync(P('.env'), 'utf8').split(/\r?\n/).find(l => /^\s*HENRIK_API_KEY\s*=/.test(l));
    if (line) return line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '');
  } catch {}
  return null;
}
let key = null;
export function needKey() {
  key = apiKey();
  if (!key) { console.error('Falta a chave da HenrikDev API: defina HENRIK_API_KEY ou crie um .env com HENRIK_API_KEY=...'); process.exit(1); }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
export const stats = { calls: 0 };
// `reserve`: quantas chamadas do minuto deixar livres para outra coleta que use a mesma chave.
export async function get(p, query = {}, { reserve = 0 } = {}) {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null)).toString();
  const url = `${API}${p}${qs ? '?' + qs : ''}`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    stats.calls++;
    let res;
    try { res = await fetch(url, { headers: { Authorization: key, Accept: 'application/json' } }); }
    catch (e) { if (attempt === 6) throw e; await sleep(3000 * attempt); continue; }
    if (res.status === 429 || res.status >= 500) {
      const wait = Math.max(+res.headers.get('retry-after') || 0, +res.headers.get('x-ratelimit-reset') || 0, 2 * attempt);
      if (attempt === 6) throw new Error(`${res.status} em ${p}`);
      console.log(`   … ${res.status === 429 ? 'limite da API' : 'erro ' + res.status}, esperando ${wait}s`);
      await sleep(wait * 1000 + 250);
      continue;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = body?.errors?.map(e => e.message).join('; ') || res.statusText;
      const err = new Error(`${res.status} em ${p}: ${msg}`); err.status = res.status; throw err;
    }
    // Se a cota está no fim, espera ela renovar em vez de tomar 429.
    const left = res.headers.get('x-ratelimit-remaining');
    if (left != null && +left <= reserve) await sleep((+res.headers.get('x-ratelimit-reset') || 5) * 1000 + 250);
    return body;
  }
}
