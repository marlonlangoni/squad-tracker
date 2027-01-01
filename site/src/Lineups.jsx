import { useEffect, useMemo, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { asset } from './data.js';

// Lineups da comunidade do Tracker.gg, coletados para lineups.json (só os agentes do squad).
// Os vídeos ficam no Cloudflare Stream do Tracker.gg: aqui só embutimos o player deles.
const EASE = [0.16, 1, 0.3, 1];
const BASE = import.meta.env.BASE_URL;
const PAGE = 24;
const FAV_KEY = 'lineups-favs';

const thumb = v => `https://customer-9h7e8ahl6hivmjb6.cloudflarestream.com/${v}/thumbnails/thumbnail.jpg?time=1s&height=270`;
const player = v => `https://iframe.videodelivery.net/${v}?autoplay=true&muted=true&loop=true&controls=true&preload=auto`;
const trnUrl = u => `https://tracker.gg/valorant/guides/clips/${u}`;

const cap = s => String(s || '').replace(/(^|[\s/-])\p{L}/gu, c => c.toUpperCase());
const AGENT_NAME = { kayo: 'KAY/O' };
const agentName = a => AGENT_NAME[a] || cap(a);
const mapName = m => (m === 'all' ? 'Qualquer mapa' : cap(m));
const abilityName = ab => (!ab || ab === 'all' ? 'Várias' : cap(ab));
const SIDE = { attack: 'Ataque', defense: 'Defesa', all: 'Ambos' };
const SORTS = [['ranking', 'Ranking'], ['views', 'Views'], ['score', 'Score'], ['recent', 'Recentes']];
const fmtViews = n => (n >= 1e6 ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : n >= 1e3 ? (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(n));
function when(d) {
  const days = Math.floor((Date.now() - new Date(d + 'T12:00:00Z').getTime()) / 864e5);
  const n = (x, one, many) => `há ${x} ${x === 1 ? one : many}`;
  if (days < 1) return 'hoje';
  if (days < 30) return n(days, 'dia', 'dias');
  if (days < 365) return n(Math.floor(days / 30), 'mês', 'meses');
  return n(Math.floor(days / 365), 'ano', 'anos');
}

function useFavs() {
  const [favs, setFavs] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch { return new Set(); } });
  const toggle = useCallback(id => setFavs(cur => {
    const next = new Set(cur);
    next.has(id) ? next.delete(id) : next.add(id);
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...next])); } catch {}
    return next;
  }), []);
  return [favs, toggle];
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="lu-select">
      <small>{label}</small>
      <select value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

function Card({ it, i, fav, onOpen, onFav }) {
  return (
    <motion.article className="lu-card" layout="position"
      initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE, delay: (i % PAGE) * 0.02 }}>
      <button type="button" className="lu-card-btn" onClick={() => onOpen(it)} aria-label={`Abrir lineup: ${it.t}`}>
        <span className="lu-thumb">
          <img src={thumb(it.v)} alt="" loading="lazy" decoding="async" />
          <span className="lu-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg></span>
          <span className="lu-tags">
            <span>{mapName(it.m)}</span>
            {it.s !== 'all' && <span className={'lu-side ' + it.s}>{SIDE[it.s]}</span>}
          </span>
          <span className="lu-score" title="Score no Tracker.gg">{it.sc > 0 ? '+' : ''}{it.sc}</span>
        </span>
        <span className="lu-body">
          <img className="lu-agent" src={asset.portrait(it.a)} alt={agentName(it.a)} loading="lazy" />
          <span className="lu-text">
            <b>{it.t || 'Sem título'}</b>
            <small>{abilityName(it.ab)} · {fmtViews(it.vw)} views · {when(it.dt)}</small>
          </span>
        </span>
      </button>
      <button type="button" className={'lu-fav' + (fav ? ' on' : '')} onClick={() => onFav(it.i)} aria-pressed={fav} aria-label={fav ? 'Tirar dos favoritos' : 'Favoritar'}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.2 4.4 2.5h1.6c.8-1.3 2.3-2.5 4.4-2.5 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z" /></svg>
      </button>
    </motion.article>
  );
}

function Viewer({ it, list, fav, onFav, onClose, onNav }) {
  const idx = list.findIndex(x => x.i === it.i);
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); }
      else if (e.key === 'ArrowRight' && idx < list.length - 1) { e.stopImmediatePropagation(); onNav(list[idx + 1]); }
      else if (e.key === 'ArrowLeft' && idx > 0) { e.stopImmediatePropagation(); onNav(list[idx - 1]); }
    };
    window.addEventListener('keydown', onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey, true); document.body.style.overflow = prev; };
  }, [idx, list, onClose, onNav]);

  return (
    <>
      <motion.div className="scrim lu-scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div className="lu-viewer" role="dialog" aria-modal="true" aria-label={it.t}
        initial={{ opacity: 0, y: 30, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20 }} transition={{ duration: 0.4, ease: EASE }}>
        <div className="lu-video">
          <iframe key={it.v} src={player(it.v)} title={it.t} allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
        <div className="lu-info">
          <div className="lu-info-top">
            <img src={asset.portrait(it.a)} alt="" />
            <div>
              <small>{agentName(it.a)} · {abilityName(it.ab)}</small>
              <h2>{it.t || 'Sem título'}</h2>
            </div>
            <button type="button" className="lock-close" onClick={onClose} aria-label="Fechar">✕</button>
          </div>
          {it.d && <p className="lu-desc">{it.d}</p>}
          <ul className="lu-facts">
            <li><small>Mapa</small><b>{mapName(it.m)}</b></li>
            <li><small>Lado</small><b>{SIDE[it.s] || '—'}</b></li>
            <li><small>Views</small><b>{fmtViews(it.vw)}</b></li>
            <li><small>Score</small><b>{it.sc > 0 ? '+' : ''}{it.sc}</b></li>
          </ul>
          <p className="lu-by muted">Enviado {it.by ? <>por <b>{it.by}</b> </> : 'anonimamente '}{when(it.dt)} na comunidade do Tracker.gg.</p>
          <div className="lu-actions">
            <button type="button" className={'lu-btn' + (fav ? ' on' : '')} onClick={() => onFav(it.i)} aria-pressed={fav}>{fav ? '♥ Favorito' : '♡ Favoritar'}</button>
            <a className="lu-btn ghost" href={trnUrl(it.u)} target="_blank" rel="noopener noreferrer">Ver no Tracker.gg ↗</a>
            <span className="lu-nav">
              <button type="button" className="lu-btn ghost" disabled={idx <= 0} onClick={() => onNav(list[idx - 1])} aria-label="Lineup anterior">←</button>
              <span className="muted num">{idx + 1}/{list.length}</span>
              <button type="button" className="lu-btn ghost" disabled={idx >= list.length - 1} onClick={() => onNav(list[idx + 1])} aria-label="Próximo lineup">→</button>
            </span>
          </div>
        </div>
      </motion.div>
    </>
  );
}

export default function Lineups({ squad, start }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [agent, setAgent] = useState(() => start?.get('agente')?.toLowerCase() || 'all');
  const [who, setWho] = useState('all');
  const [map, setMap] = useState(() => start?.get('mapa')?.toLowerCase() || 'all');
  const [side, setSide] = useState('all');
  const [ability, setAbility] = useState('all');
  const [sort, setSort] = useState('ranking');
  const [recent, setRecent] = useState(false);
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState(null);
  const [favs, toggleFav] = useFavs();

  useEffect(() => {
    fetch(`${BASE}lineups.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => {
        // "Ranking" do Tracker.gg vem na ordem de cada agente; vira uma posição de 0 a 1 para dar para misturar agentes.
        const per = {};
        d.items.forEach(x => { (per[x.a] ||= []).push(x); });
        Object.values(per).forEach(arr => arr.forEach((x, i) => { x.rk = i / arr.length; }));
        setData(d);
      })
      .catch(e => setError(String(e)));
  }, []);

  const items = data?.items || [];
  const agents = useMemo(() => Object.entries(data?.agents || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([a]) => a), [data]);
  const players = squad?.players || [];
  const whoAgents = useMemo(() => {
    const p = players.find(x => x.id === who);
    return p ? new Set(p.agents.map(a => a.n.toLowerCase())) : null;
  }, [players, who]);

  // Filtros em cascata: as opções de mapa e habilidade mostram só o que existe para o agente escolhido.
  const byAgent = useMemo(() => items.filter(x => (agent === 'all' || x.a === agent) && (!whoAgents || whoAgents.has(x.a))), [items, agent, whoAgents]);
  const maps = useMemo(() => [...new Set(byAgent.map(x => x.m))].filter(m => m !== 'all').sort(), [byAgent]);
  const abilities = useMemo(() => [...new Set(byAgent.map(x => x.ab))].filter(a => a && a !== 'all').sort(), [byAgent]);

  const list = useMemo(() => {
    const cutoff = Date.now() - 30 * 864e5;
    const s = q.trim().toLowerCase();
    const out = byAgent.filter(x =>
      (map === 'all' || x.m === map) &&
      (side === 'all' || x.s === side) &&
      (ability === 'all' || x.ab === ability) &&
      (!recent || new Date(x.dt).getTime() >= cutoff) &&
      (!onlyFavs || favs.has(x.i)) &&
      (!s || (x.t + ' ' + x.d + ' ' + x.ab).toLowerCase().includes(s)));
    const cmp = {
      ranking: (a, b) => a.rk - b.rk,
      views: (a, b) => b.vw - a.vw,
      score: (a, b) => b.sc - a.sc,
      recent: (a, b) => (a.dt < b.dt ? 1 : a.dt > b.dt ? -1 : 0),
    }[sort];
    return out.sort(cmp);
  }, [byAgent, map, side, ability, recent, onlyFavs, favs, q, sort]);

  useEffect(() => { setShown(PAGE); }, [agent, who, map, side, ability, sort, recent, onlyFavs, q]);
  // Veio de um link do pré-jogo: aplica os filtros do endereço, mesmo com a tela já aberta.
  useEffect(() => { const a = start?.get('agente')?.toLowerCase(), m = start?.get('mapa')?.toLowerCase(); if (a) { setAgent(a); setWho('all'); } if (m) setMap(m); }, [start]);
  useEffect(() => { if (data && map !== 'all' && !maps.includes(map)) setMap('all'); }, [data, maps, map]);
  useEffect(() => { if (ability !== 'all' && !abilities.includes(ability)) setAbility('all'); }, [abilities, ability]);

  const pickAgent = a => { setAgent(cur => (cur === a ? 'all' : a)); setWho('all'); };
  const pickWho = id => { setWho(cur => (cur === id ? 'all' : id)); setAgent('all'); };
  const reset = () => { setAgent('all'); setWho('all'); setMap('all'); setSide('all'); setAbility('all'); setSort('ranking'); setRecent(false); setOnlyFavs(false); setQ(''); };
  const dirty = agent !== 'all' || who !== 'all' || map !== 'all' || side !== 'all' || ability !== 'all' || sort !== 'ranking' || recent || onlyFavs || q;

  return (
    <motion.main className="lu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <div className="rk-head">
        <p className="eyebrow"><span className="eyebrow-line" /> Lineups · vídeos da comunidade do Tracker.gg</p>
        <h1 className="title rk-title">
          <span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: EASE }}>LINEUPS</motion.span></span>
          <span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}>DO SQUAD</motion.span></span>
        </h1>
      </div>

      {error && <p className="state-msg">Não consegui carregar os lineups ({error}).</p>}

      {data && (
        <>
          <section className="lu-filters panel" aria-label="Filtros">
            <div className="lu-row">
              <small className="lu-lab">Jogador</small>
              <div className="lu-chips">
                {players.map(p => (
                  <button key={p.id} type="button" className={'lu-chip who' + (who === p.id ? ' on' : '')} style={{ '--pc': p.color }} onClick={() => pickWho(p.id)} aria-pressed={who === p.id}>
                    {p.nick}
                  </button>
                ))}
              </div>
            </div>
            <div className="lu-row">
              <small className="lu-lab">Agente</small>
              <div className="lu-agents">
                {agents.map(a => (
                  <button key={a} type="button" className={'lu-agent-btn' + (agent === a ? ' on' : '') + (whoAgents && !whoAgents.has(a) ? ' off' : '')}
                    onClick={() => pickAgent(a)} aria-pressed={agent === a} data-tip={`${agentName(a)} · ${data.agents[a]} lineups`}>
                    <img src={asset.portrait(a)} alt={agentName(a)} />
                  </button>
                ))}
              </div>
            </div>
            <div className="lu-row lu-grid">
              <Select label="Mapa" value={map} onChange={setMap} options={[['all', 'Todos os mapas'], ...maps.map(m => [m, mapName(m)])]} />
              <Select label="Lado" value={side} onChange={setSide} options={[['all', 'Ataque e defesa'], ['attack', 'Ataque'], ['defense', 'Defesa']]} />
              <Select label="Habilidade" value={ability} onChange={setAbility} options={[['all', 'Todas'], ...abilities.map(a => [a, abilityName(a)])]} />
              <Select label="Ordenar" value={sort} onChange={setSort} options={SORTS} />
              <label className="lu-select lu-search">
                <small>Buscar</small>
                <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="ex.: B site, one-way, plant" />
              </label>
            </div>
            <div className="lu-row lu-foot">
              <button type="button" className={'lu-chip' + (recent ? ' on' : '')} onClick={() => setRecent(v => !v)} aria-pressed={recent}>Últimos 30 dias</button>
              <button type="button" className={'lu-chip' + (onlyFavs ? ' on' : '')} onClick={() => setOnlyFavs(v => !v)} aria-pressed={onlyFavs}>♥ Favoritos{favs.size ? ` (${favs.size})` : ''}</button>
              {dirty && <button type="button" className="lu-reset" onClick={reset}>Limpar filtros</button>}
              <span className="lu-count muted"><b className="num">{list.length.toLocaleString('pt-BR')}</b> lineups</span>
            </div>
          </section>

          {list.length === 0 ? (
            <p className="lu-empty muted">{onlyFavs ? 'Nenhum favorito com esses filtros. Toque no ♡ de um lineup para guardar.' : 'Nenhum lineup com esses filtros.'}</p>
          ) : (
            <div className="lu-cards">
              {list.slice(0, shown).map((it, i) => (
                <Card key={it.i} it={it} i={i} fav={favs.has(it.i)} onOpen={setOpen} onFav={toggleFav} />
              ))}
            </div>
          )}
          {shown < list.length && (
            <div className="lu-more">
              <button type="button" className="lu-btn" onClick={() => setShown(n => n + PAGE * 2)}>Mostrar mais ({(list.length - shown).toLocaleString('pt-BR')} restantes)</button>
            </div>
          )}
          <p className="lu-credit muted">
            Lineups enviados pela comunidade do <a href="https://tracker.gg/valorant/guides/clips" target="_blank" rel="noopener noreferrer">Tracker.gg</a>; os vídeos tocam direto do player deles.
            Coletados em {new Date(data.collectedAt).toLocaleDateString('pt-BR')}.
          </p>
        </>
      )}
      {!data && !error && <div className="lu-cards">{Array.from({ length: 8 }, (_, i) => <div key={i} className="lu-skel" />)}</div>}

      <AnimatePresence>
        {open && <Viewer key="viewer" it={open} list={list} fav={favs.has(open.i)} onFav={toggleFav} onClose={() => setOpen(null)} onNav={setOpen} />}
      </AnimatePresence>
    </motion.main>
  );
}
