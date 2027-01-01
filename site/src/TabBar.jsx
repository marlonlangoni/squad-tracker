// Barra de baixo no celular: as quatro telas mais usadas ao alcance do polegar e o resto em "Mais".
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PLAYERS } from './data.js';
import { NAV } from './nav.js';
import { EASE, useOverlay } from './parts.jsx';

const ICON = {
  select: 'M12 4 3.5 19h17L12 4Zm0 6.5 3.7 6.5H8.3L12 10.5Z',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.5 8c.6-4 3.700-6 7.500-6s6.900 2 7.500 6',
  mapas: 'M9 4 3.500 6.200v13.600L9 17.600l6 2.400 5.500-2.200V4.200L15 6.400 9 4Zm0 0v13.600M15 6.400V20',
  noites: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z',
  mais: 'M5 7h14M5 12h14M5 17h14',
};
const Ico = ({ k }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[k]} /></svg>;

export default function TabBar({ page, me, visit, onGloss, inst, onInstall }) {
  const [open, setOpen] = useState(false), close = () => setOpen(false);
  useOverlay(open, close);
  useEffect(() => { window.addEventListener('hashchange', close); return () => window.removeEventListener('hashchange', close); }, []);
  const tabs = NAV.filter(n => n[3]), rest = NAV.filter(n => !n[3]), href = (p, h) => (p === 'perfil' ? `#/perfil/${me || 'l4'}` : h);
  const inRest = !tabs.some(t => t[0] === page);
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div className="more-ov" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <motion.div className="more" role="dialog" aria-modal="true" aria-label="Mais telas" onClick={e => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ duration: 0.4, ease: EASE }}>
              <div className="more-grid">
                {rest.map(([p, h, t]) => <a key={p} href={h} className={page === p ? 'on' : ''}>{t}</a>)}
                <a href="#/retrospectiva" className={page === 'retro' ? 'on' : ''}>Retrospectiva do ato</a>
                <button type="button" onClick={() => { close(); onGloss(); }}>Glossário</button>
                {!inst.installed && <button type="button" onClick={() => { close(); onInstall(); }}>Instalar o app</button>}
              </div>
              <div className="more-me"><small>Quem está usando</small><div>{PLAYERS.map(p => <button key={p.id} type="button" className={me === p.id ? 'on' : ''} aria-pressed={me === p.id} style={{ '--pc': p.color }} onClick={() => visit.choose(p.id)}>{p.nick}</button>)}</div></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <nav className="tabbar" aria-label="Telas">
        {tabs.map(([p, h, t]) => <a key={p} href={href(p, h)} className={page === p && !open ? 'on' : ''} aria-current={page === p ? 'page' : undefined}><Ico k={p} />{t}</a>)}
        <button type="button" className={open || inRest ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(v => !v)}><Ico k="mais" />Mais</button>
      </nav>
    </>
  );
}
