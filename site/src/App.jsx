import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { loadSquad, makeSquad, ago, actLabel, go } from './data.js';
import { DEFAULT_FILTER, isDefault } from './matches.js';
import { LOGO_PATH } from './logo.js';
import Background from './Background.jsx';
import PlayerCard from './PlayerCard.jsx';
import LockPanel from './LockPanel.jsx';
import SquadBar from './SquadBar.jsx';
import Profile from './Profile.jsx';
import Versus from './Versus.jsx';
import Ranking from './Ranking.jsx';
import Evolucao from './Evolucao.jsx';
import Lineups from './Lineups.jsx';
import Together from './Together.jsx';
import Maps from './Maps.jsx';
import Nights from './Nights.jsx';
import Match from './Match.jsx';
import Retro from './Retro.jsx';
import Promo from './Promo.jsx';
import TabBar from './TabBar.jsx';
import Guard from './Guard.jsx';
import { useVisit, Hello } from './Me.jsx';
import { FilterBar } from './parts.jsx';
import { NAV } from './nav.js';
import { TipLayer, GlossaryDrawer } from './Glossary.jsx';
import { useInstall, InstallButton, InstallDrawer } from './Install.jsx';

const EASE = [0.16, 1, 0.3, 1];

// Compara o script principal que está rodando com o da página publicada agora. Se mudou, recarrega.
// O nome do script muda a cada publicação (index-<hash>.js). Recarrega uma vez só por versão, para nunca entrar em laço.
async function reloadIfNewVersion() {
  if (import.meta.env.DEV) return false;
  try {
    const cur = document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src');
    if (!cur) return false;
    const r = await fetch(`${import.meta.env.BASE_URL}?v=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const live = /src="([^"]*\/assets\/index-[^"]+\.js)"/.exec(await r.text())?.[1];
    if (!live || live === cur) return false;
    try { if (sessionStorage.getItem('reloadedFor') === live) return false; sessionStorage.setItem('reloadedFor', live); } catch {}
    setTimeout(() => location.reload(), 500);
    return true;
  } catch { return false; }
}

// Rotas por hash (funciona no GitHub Pages sem configuração):
// #/  ·  #/perfil/<id>  ·  #/juntos/<formação>  ·  #/mapas/<mapa>  ·  #/noites/<id>  ·  #/partida/<id>
// #/versus/<a>/<b>  ·  #/ranking  ·  #/evolucao  ·  #/lineups?agente=&mapa=  ·  #/retrospectiva
function parseHash() {
  const h = location.hash;
  let m = /^#\/perfil\/(\w+)/.exec(h);
  if (m) return { page: 'perfil', id: m[1] };
  m = /^#\/versus(?:\/(\w+)\/(\w+))?/.exec(h);
  if (m) return { page: 'versus', a: m[1] || 'l4', b: m[2] || 'mt' };
  if (/^#\/ranking/.test(h)) return { page: 'ranking' };
  if (/^#\/evolucao/.test(h)) return { page: 'evolucao' };
  if (/^#\/lineups/.test(h)) return { page: 'lineups', q: new URLSearchParams(h.split('?')[1] || '') };
  m = /^#\/juntos(?:\/([a-z0-9+]+))?/.exec(h); if (m) return { page: 'juntos', form: m[1] };
  m = /^#\/mapas(?:\/([a-z0-9-]+))?/.exec(h); if (m) return { page: 'mapas', map: m[1] };
  m = /^#\/noites(?:\/([\w-]+))?/.exec(h); if (m) return { page: 'noites', id: m[1] };
  m = /^#\/partida\/([\w-]+)/.exec(h); if (m) return { page: 'partida', id: m[1] };
  if (/^#\/retrospectiva/.test(h)) return { page: 'retro' };
  return { page: 'select' };
}


export default function App() {
  const [squad, setSquad] = useState(null);
  const [error, setError] = useState(null);
  const [route, setRoute] = useState(parseHash);
  const [hover, setHover] = useState(null);
  const [locked, setLocked] = useState(null);
  const [gloss, setGloss] = useState(false);
  const [filter, setFilter] = useState(DEFAULT_FILTER);
  const inst = useInstall();
  // Link de convite: ...?instalar abre a gaveta de instalação (menos quando já está aberto como app).
  const [instOpen, setInstOpen] = useState(() => new URLSearchParams(location.search).has('instalar') && !inst.installed);
  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.has('instalar')) { url.searchParams.delete('instalar'); history.replaceState(null, '', url.pathname + url.search + url.hash); }
  }, []);

  useEffect(() => {
    loadSquad().then(setSquad).catch(e => setError(String(e)));
    // O app pode abrir com a página guardada no cache (o GitHub Pages manda guardar por 10 min): confere se já tem versão nova.
    reloadIfNewVersion();
  }, []);

  // Atualizar sem fechar o app: pelo botão do topo, ou sozinho quando a janela volta a ficar visível
  // depois de 5 minutos fora. Só troca os dados se a coleta publicou números novos (updatedAt mudou).
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState(null);
  const squadRef = useRef(null);
  const busy = useRef(false);
  const loadedAt = useRef(Date.now());
  useEffect(() => { squadRef.current = squad; }, [squad]);
  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (busy.current) return;
    busy.current = true; setRefreshing(true);
    try {
      // Versão nova do site (telas novas, correções): recarrega a página inteira em vez de só trocar os dados.
      if (await reloadIfNewVersion()) { setToast('Versão nova do app: recarregando…'); return; }
      const s = await loadSquad();
      const changed = squadRef.current?.updatedAt !== s.updatedAt;
      if (changed) setSquad(s);
      loadedAt.current = Date.now();
      if (!silent || changed) setToast(changed ? 'Dados atualizados' : 'Nenhuma partida nova');
    } catch {
      if (!silent) setToast('Não consegui atualizar. Confira a internet.');
    } finally { busy.current = false; setRefreshing(false); }
  }, []);
  useEffect(() => {
    const onBack = () => { if (document.visibilityState === 'visible' && Date.now() - loadedAt.current > 5 * 60 * 1000) refresh({ silent: true }); };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    return () => { document.removeEventListener('visibilitychange', onBack); window.removeEventListener('focus', onBack); };
  }, [refresh]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const on = () => { setRoute(parseHash()); setLocked(null); setHover(null); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const visit = useVisit(squad);
  // Quem está usando o app aparece primeiro na tela inicial.
  const players = useMemo(() => [...(squad?.players || [])].sort((a, b) => (b.id === visit.me) - (a.id === visit.me)), [squad, visit.me]);
  // Filtro de período e formação: vale para Perfil, Duo e trio, Mapas, Versus e Ranking. No perfil de quem não está
  // na formação escolhida, a formação volta para "todas" em vez de mostrar uma tela vazia.
  const eff = useMemo(() => (route.page === 'perfil' && !['all', 'solo'].includes(filter.form) && !filter.form.split('+').includes(route.id)) || (route.page !== 'perfil' && filter.form === 'solo') ? { ...filter, form: 'all' } : filter, [filter, route.page, route.id]);
  const view = useMemo(() => (squad && !isDefault(eff) ? makeSquad(squad.raw, eff) : squad), [squad, eff]);
  // A página de uma partida não está no menu: acende "Noites", que é de onde se chega nela.
  const tab = route.page === 'partida' ? 'noites' : route.page;
  const profilePlayer = route.page === 'perfil' ? players.find(p => p.id === route.id) : null;
  const shownPlayer = route.page === 'perfil' ? view?.players.find(p => p.id === route.id) : null;
  const focus = profilePlayer || players.find(p => p.id === (locked || hover));
  const matchOpen = route.page === 'partida' ? squad?.matches?.find(m => m.id === route.id) : null;
  const bgMap = matchOpen ? matchOpen.map : focus ? focus.bestMap.n : squad?.squadMap?.n;

  const lock = useCallback(id => setLocked(cur => (cur === id ? null : id)), []);

  // Ao sair de um cartão, espera um instante antes de limpar o foco: passando direto para o cartão
  // vizinho, a cor vai de um jogador para o outro sem voltar ao vermelho no meio.
  const leaveTimer = useRef(null);
  const onCardHover = useCallback(id => {
    clearTimeout(leaveTimer.current);
    if (id) setHover(id);
    else leaveTimer.current = setTimeout(() => setHover(null), 220);
  }, []);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { if (instOpen) setInstOpen(false); else if (gloss) setGloss(false); else if (locked) setLocked(null); else if (route.page !== 'select') go('#/'); }
      if (!players.length || !locked) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const i = players.findIndex(p => p.id === locked);
        setLocked(players[(i + (e.key === 'ArrowRight' ? 1 : -1) + players.length) % players.length].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [players, locked, route.page, gloss, instOpen]);

  if (error) return <div className="state-msg">Não consegui carregar os dados ({error}).</div>;

  const lockedPlayer = players.find(p => p.id === locked);
  const routeKey = route.page;

  return (
    <div className="app" style={{ '--focus': focus?.color || 'var(--red)' }}>
      <Background map={bgMap} dim={route.page !== 'select'} />

      <header className="topbar">
        <motion.a href="#/" className="brand" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: EASE }}>
          <svg className="brand-mark" viewBox="0 0 100 100" aria-hidden="true"><path d={LOGO_PATH} /></svg>
          <span className="brand-name">SQUAD<span>//</span>TRACKER</span>
        </motion.a>
        <nav className="topnav" aria-label="Telas">
          {NAV.map(([page, href, label]) => (
            <a key={page} href={page === 'perfil' ? (route.page === 'perfil' ? location.hash : `#/perfil/${visit.me || 'l4'}`) : href} className={tab === page ? 'on' : ''} aria-current={route.page === page ? 'page' : undefined}>
              {label}
              {tab === page && <motion.span layoutId="nav-ink" className="topnav-ink" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
            </a>
          ))}
        </nav>
        {squad && (
          <motion.div className="topbar-meta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4, duration: 0.8 }}>
            <span className="chip" data-tip={squad.next ? `O ${actLabel(squad.next.act)} já começou. Os números de cada um viram quando ele fizer 5 partidas no ato novo.` : undefined}><span className="dot" />{actLabel(squad.act)}</span>
            <span className="muted topbar-ago">Dados {ago(squad.updatedAt)}</span>
            <button type="button" className={'gloss-btn refresh-btn' + (refreshing ? ' is-busy' : '')} onClick={() => refresh()} disabled={refreshing} aria-label="Atualizar os dados" data-tip="Buscar partidas novas">
              <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>
            </button>
            <InstallButton inst={inst} onOpen={() => setInstOpen(true)} />
            <button type="button" className="gloss-btn" onClick={() => setGloss(true)} aria-label="Abrir glossário" data-tip="Glossário: o que significa cada sigla">?</button>
          </motion.div>
        )}
      </header>

      <Guard resetOn={[route, squad, eff]}>
      <AnimatePresence mode="wait">
        {routeKey === 'select' ? (
          <motion.main key="select" className="select" exit={{ opacity: 0, y: -24, transition: { duration: 0.35, ease: [0.7, 0, 0.84, 0] } }}>
            <div className="select-head">
              <div>
              <motion.p className="eyebrow" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.7, ease: EASE }}>
                <span className="eyebrow-line" /> Squad de 3 · temporada atual
              </motion.p>
              <h1 className="title" aria-label="Selecione o jogador">
                {['SELECIONE', 'O JOGADOR'].map((w, i) => (
                  <span className="title-line" key={w}>
                    <motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ delay: 0.2 + i * 0.12, duration: 0.9, ease: EASE }}>{w}</motion.span>
                  </span>
                ))}
              </h1>
              </div>
              {squad?.matches && <Hello squad={squad} visit={visit} />}
            </div>

            <div className={'cards' + (locked ? ' has-lock' : '')} role="list">
              {!squad && [0, 1, 2].map(i => <div key={i} className="card-skel" />)}
              {players.map((p, i) => (
                <PlayerCard key={p.id} p={p} index={i}
                  dim={(hover && hover !== p.id && !locked) || (locked && locked !== p.id)}
                  locked={locked === p.id} onHover={onCardHover} onLock={lock} />
              ))}
            </div>

            {squad && <SquadBar squad={squad} />}
          </motion.main>
        ) : squad && routeKey === 'perfil' && profilePlayer ? (
          <Profile key="perfil" squad={view} all={squad} p={shownPlayer} id={route.id} filter={eff} onFilter={setFilter} />
        ) : squad && routeKey === 'versus' ? (
          <Versus key="versus" squad={view} all={squad} aId={route.a} bId={route.b} bar={<FilterBar squad={view} filter={eff} onChange={setFilter} />} onClear={() => setFilter(DEFAULT_FILTER)} />
        ) : squad && routeKey === 'ranking' ? (
          <Ranking key="ranking" squad={view} bar={<FilterBar squad={view} filter={eff} onChange={setFilter} />} onClear={() => setFilter(DEFAULT_FILTER)} />
        ) : squad?.matches && routeKey === 'juntos' ? (
          <Together key="juntos" squad={squad} form={route.form} filter={eff} onFilter={setFilter} />
        ) : squad?.matches && routeKey === 'mapas' ? (
          <Maps key="mapas" squad={squad} slug={route.map} filter={eff} onFilter={setFilter} />
        ) : squad?.matches && routeKey === 'noites' ? (
          <Nights key="noites" squad={squad} id={route.id} />
        ) : squad?.matches && routeKey === 'partida' ? (
          <Match key={'partida-' + route.id} squad={squad} m={matchOpen} />
        ) : squad?.matches && routeKey === 'retro' ? (
          <Retro key="retro" squad={squad} />
        ) : squad && ['juntos', 'mapas', 'noites', 'partida', 'retro'].includes(routeKey) ? (
          <motion.main key="sem-partidas" className="state-msg">Não consegui carregar as partidas. Toque em ↻ para tentar de novo.</motion.main>
        ) : squad && routeKey === 'evolucao' ? (
          <Evolucao key="evolucao" squad={squad} visit={visit} />
        ) : squad && routeKey === 'lineups' ? (
          <Lineups key="lineups" squad={squad} start={route.q} />
        ) : squad ? (
          <motion.main key="404" className="state-msg">Jogador não encontrado. <a href="#/">Voltar</a></motion.main>
        ) : null}
      </AnimatePresence>
      </Guard>

      {/* varredura diagonal a cada troca de tela */}
      <AnimatePresence initial={false}>
        <motion.div key={location.hash || '#/'} className="wipe" aria-hidden="true"
          style={{ background: focus?.color || 'var(--red)' }}
          initial={{ x: '-110%' }} animate={{ x: '110%' }} transition={{ duration: 0.85, ease: [0.65, 0, 0.35, 1] }} />
      </AnimatePresence>

      <AnimatePresence>
        {lockedPlayer && routeKey === 'select' && <LockPanel key="panel" p={lockedPlayer} squad={squad} onClose={() => setLocked(null)} onOpen={() => go(`#/perfil/${lockedPlayer.id}`)} />}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div key={toast} className="toast" role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.35, ease: EASE }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {squad && <Guard quiet resetOn={[squad]}><Promo squad={squad} /></Guard>}
      {squad && <TabBar page={tab} me={visit.me} onGloss={() => setGloss(true)} inst={inst} onInstall={() => setInstOpen(true)} visit={visit} />}
      <GlossaryDrawer open={gloss} onClose={() => setGloss(false)} />
      <InstallDrawer open={instOpen} onClose={() => setInstOpen(false)} inst={inst} />
      <TipLayer />

      <footer className="legal">
        Squad Tracker é um projeto de fãs, sem fins lucrativos, e não é endossado pela Riot Games. Valorant e todas as artes relacionadas são marcas e propriedade da Riot Games, Inc. Dados: HenrikDev API e Tracker.gg.
      </footer>
    </div>
  );
}
