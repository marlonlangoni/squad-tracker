// Peças usadas por várias telas: cabeçalho, painel, barra de filtros, quadradinhos de resultado e medida do elemento.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { PLAYERS, asset, fmt } from './data.js';
import { DEFAULT_FILTER, IDS, TRIO, isDefault } from './matches.js';

export const EASE = [0.16, 1, 0.3, 1];
export const nickOf = id => PLAYERS.find(p => p.id === id)?.nick || id;
export const nameOf = id => PLAYERS.find(p => p.id === id)?.name || id;
export const colorOf = id => PLAYERS.find(p => p.id === id)?.color || '#8d95a8';
export const sign = (n, d = 0) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d);
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const formName = f => (f === TRIO ? 'Os três' : f.split('+').map(nickOf).join(' + '));

export function Reveal({ as = 'section', className = '', children, delay = 0, ...rest }) {
  const C = motion[as];
  return (
    <C className={'panel ' + className} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }} transition={{ duration: 0.7, delay, ease: EASE }} {...rest}>{children}</C>
  );
}
export const PanelHead = ({ title, hint, children }) => <header className="panel-h"><h2>{title}</h2>{hint && <span>{hint}</span>}{children}</header>;

export function PageHead({ eyebrow, a, b, children }) {
  return (
    <div className="rk-head">
      <p className="eyebrow"><span className="eyebrow-line" /> {eyebrow}</p>
      <h1 className="title rk-title">
        {[a, b].filter(Boolean).map((w, i) => (
          <span className="title-line" key={w}><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: i * 0.1 }}>{w}</motion.span></span>
        ))}
      </h1>
      {children}
    </div>
  );
}
export const Page = ({ className = '', children, ...rest }) => (
  <motion.main className={'page ' + className} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }} {...rest}>{children}</motion.main>
);

// Largura real do elemento: gráficos desenhados em pixels de verdade continuam legíveis no celular.
export function useWidth(initial = 0) {
  const ref = useRef(null), [w, setW] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const on = () => setW(Math.round(el.clientWidth)); on();
    const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}

// Escolha única em botões. options = [[valor, rótulo, dica?]]
// Faixas que rolam de lado no celular: deixa a opção escolhida sempre à vista.
export function useShowOn(dep) {
  const ref = useRef(null), first = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current, on = el?.querySelector('.on'); if (!on || el.scrollWidth <= el.clientWidth + 1) return;
    const a = el.getBoundingClientRect(), b = on.getBoundingClientRect();
    el.scrollTo({ left: el.scrollLeft + b.left - a.left - (a.width - b.width) / 2, behavior: first.current ? 'instant' : 'smooth' }); first.current = false;
  }, [dep]);
  return ref;
}
// Cor de uma porcentagem de vitória como ela aparece na tela: 50% redondo é neutro.
export const tone = p => (Math.round(p) === 50 ? '' : p > 50 ? 'w' : 'l');

export function Seg({ label, value, options, onChange, className = '' }) {
  const ref = useShowOn(value);
  return (
    <div className={'seg ' + className} role="group" aria-label={label} ref={ref}>
      {options.map(([v, t, tip]) => <button key={v} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} data-tip={tip} onClick={() => onChange(v)}>{t}</button>)}
    </div>
  );
}

const PERIODS = [['ato', 'Ato atual'], ['30', '30 dias'], ['7', '7 dias'], ['u20', 'Últimas 20']];
export const periodName = (p, squad) => (p === 'prev' ? 'Ato passado' : PERIODS.find(x => x[0] === p)?.[1] || p);
// Filtro de período e de formação. `id`: na tela de um jogador, as formações são "com fulano" e "sem o squad".
export function FilterBar({ squad, filter, onChange, id, forms = true, note }) {
  if (!squad.matches) return null;
  const periods = squad.prevAct ? [PERIODS[0], ['prev', 'Ato passado'], ...PERIODS.slice(1)] : PERIODS;
  const others = id ? IDS.filter(o => o !== id) : [];
  const key = o => IDS.filter(x => x === id || x === o).join('+');
  const opts = id
    ? [['all', 'Todas'], ...others.map(o => [key(o), `Com ${nickOf(o).split(' ')[0]}`, `Só as partidas em dupla com ${nameOf(o)}, sem o outro`]), [TRIO, 'Os três'], ['solo', 'Sem o squad']]
    : [['all', 'Todas'], ['l4+mt', 'L4ngoni + Mattin'], [TRIO, 'Os três'], ['l4+sd', 'L4ngoni + Snoop'], ['mt+sd', 'Mattin + Snoop']];
  return (
    <div className="fbar" aria-label="Filtros">
      <Seg label="Período" value={filter.period} options={periods} onChange={period => onChange({ ...filter, period })} />
      {forms && <Seg label="Formação" value={filter.form} options={opts} onChange={form => onChange({ ...filter, form })} />}
      <span className="fbar-n muted">{note ?? plural(squad.count, 'partida', 'partidas')}{!isDefault(filter) && <button type="button" className="fbar-x" onClick={() => onChange(DEFAULT_FILTER)}>limpar</button>}</span>
    </div>
  );
}
export const Empty = ({ children, onClear }) => <div className="empty panel"><p>{children}</p>{onClear && <button type="button" className="btn-ghost" onClick={onClear}>Limpar os filtros</button>}</div>;

const WORD = { W: 'V', L: 'D', T: 'E' };
// Resultados em sequência, da mais antiga para a mais nova. Cada um leva à página da partida.
export function Results({ list, id, size = '' }) {
  return (
    <span className={'rsq ' + size}>
      {list.map(m => {
        const s = id ? m.p[id] : Object.values(m.p)[0];
        return <a key={m.id} href={`#/partida/${m.id}`} className={'r' + s.res} data-tip={`${m.map} ${s.us}:${s.them}`} aria-label={`${m.map}, ${s.us} a ${s.them}`}>{WORD[s.res]}</a>;
      })}
    </span>
  );
}
export const Face = ({ n, className = '', title }) => <img className={'face ' + className} src={asset.portrait(n)} alt={title ?? n} title={title ?? n} loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />;
export const WinBar = ({ value, color }) => <span className="wbar" aria-hidden="true"><motion.i initial={{ scaleX: 0 }} whileInView={{ scaleX: (value || 0) / 100 }} viewport={{ once: true }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }} style={{ background: color }} /><b /></span>;

const TZ = { timeZone: 'America/Sao_Paulo' };
export const dayMonth = iso => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', ...TZ });
export const weekday = iso => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', ...TZ });
export const hour = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', ...TZ }).replace(':', 'h');
// A noite leva a data de quando começou: partida depois da meia-noite ainda é da noite anterior.
export const nightDay = iso => dayMonth(new Date(Date.parse(iso) - 6 * 36e5).toISOString());
export const hoursOf = ms => { const min = Math.round(ms / 6e4), h = Math.floor(min / 60); return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`; };

// Fecha com Esc e trava a rolagem da página enquanto algo cobre a tela. Com uma camada sobre a outra (a prévia da imagem
// por cima da promoção), o Esc fecha só a de cima, e a rolagem volta quando a última sai.
const layers = [];
export function useOverlay(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const me = {}; layers.push(me);
    const on = e => { if (e.key === 'Escape' && layers[layers.length - 1] === me) { e.stopImmediatePropagation(); close.current(); } };
    window.addEventListener('keydown', on, true);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', on, true); layers.splice(layers.indexOf(me), 1); if (!layers.length) document.body.style.overflow = ''; };
  }, [open]);
}
