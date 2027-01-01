// Imagem para mandar no grupo: desenha um cartão em canvas e oferece compartilhar, copiar ou baixar.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { LOGO_PATH } from './logo.js';
import { EASE, useOverlay } from './parts.jsx';

export const W = 1080, H = 1350;
export const img = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
const FONTS = ['italic 800 90px "Barlow Condensed"', '700 60px "Barlow Condensed"', '600 30px "Chakra Petch"', '500 30px Inter'];

// Ferramentas de desenho no estilo do app.
export function painter(ctx) {
  const t = (s, x, y, { font = '500 30px Inter', fill = '#ece8e1', align = 'left', spacing = 0, max, stroke } = {}) => {
    ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = spacing + 'px';
    let f = font; if (max) { let size = +/(\d+)px/.exec(font)[1]; while (ctx.measureText(s).width > max && size > 14) { size -= 2; f = font.replace(/\d+px/, size + 'px'); ctx.font = f; } }
    if (stroke) { ctx.lineWidth = 3; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); } else { ctx.fillStyle = fill; ctx.fillText(s, x, y); }
    const w = ctx.measureText(s).width; ctx.letterSpacing = '0px'; return w;
  };
  const rect = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
  const cut = (x, y, w, h, c, fill, stroke) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c); ctx.lineTo(x + w, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); } };
  const cover = (i, x, y, w, h, alpha = 1, ay = 0.5) => { if (!i) return; const k = Math.max(w / i.width, h / i.height), iw = i.width * k, ih = i.height * k; ctx.save(); ctx.globalAlpha = alpha; ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.drawImage(i, x + (w - iw) / 2, y + (h - ih) * ay, iw, ih); ctx.restore(); };
  const fit = (i, x, y, w, h) => { if (!i) return; const k = Math.min(w / i.width, h / i.height); ctx.drawImage(i, x + (w - i.width * k) / 2, y + (h - i.height * k) / 2, i.width * k, i.height * k); };
  return { t, rect, cut, cover, fit };
}
// Fundo e marca iguais em todos os cartões (o rodapé entra no fim, em render).
export async function frame(ctx, { bg, color = '#ff4655' }) {
  const p = painter(ctx);
  p.rect(0, 0, W, H, '#0b0f1a');
  p.cover(await img(bg), 0, 0, W, H, 0.42);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(11,15,26,.62)'); g.addColorStop(0.45, 'rgba(11,15,26,.84)'); g.addColorStop(1, 'rgba(11,15,26,.98)'); p.rect(0, 0, W, H, g);
  const r = ctx.createRadialGradient(W / 2, H * 1.05, 0, W / 2, H * 1.05, W); r.addColorStop(0, color + '55'); r.addColorStop(1, color + '00'); p.rect(0, 0, W, H, r);
  ctx.globalAlpha = 0.05; for (let y = 0; y < H; y += 5) p.rect(0, y, W, 1, '#fff'); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(64, 58); ctx.scale(0.5, 0.5); ctx.fillStyle = '#ff4655'; ctx.fill(new Path2D(LOGO_PATH)); ctx.restore();
  const w = p.t('SQUAD', 132, 96, { font: '700 30px "Chakra Petch"', spacing: 7 }), q = p.t('//', 132 + w + 4, 96, { font: '700 30px "Chakra Petch"', fill: '#ff4655', spacing: 2 });
  p.t('TRACKER', 132 + w + q + 10, 96, { font: '700 30px "Chakra Petch"', spacing: 7 });
  return p;
}
export async function render(draw) {
  await Promise.all(FONTS.map(f => document.fonts.load(f).catch(() => {})));
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = c.getContext('2d');
  await draw(ctx);
  painter(ctx).t('marlonlangoni.github.io/squad-tracker', W / 2, H - 46, { font: '600 24px "Chakra Petch"', fill: '#8d95a8', align: 'center', spacing: 1 });
  return new Promise(r => c.toBlob(r, 'image/png'));
}

export function ShareButton({ draw, name, title, label = 'Mandar no grupo', className = 'btn-primary' }) {
  const [st, setSt] = useState(null), [msg, setMsg] = useState('');
  const close = () => { if (st?.url) URL.revokeObjectURL(st.url); setSt(null); setMsg(''); };
  useOverlay(!!st?.url, close);
  const open = async e => {
    e.stopPropagation(); setSt({ busy: true });
    try { const blob = await render(draw); setSt({ blob, url: URL.createObjectURL(blob) }); }
    catch { setSt(null); setMsg('Não consegui montar a imagem.'); }
  };
  const file = st?.blob && new File([st.blob], name + '.png', { type: 'image/png' });
  const canShare = file && navigator.canShare?.({ files: [file] });
  const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': st.blob })]); setMsg('Copiada. É só colar na conversa.'); } catch { setMsg('Este navegador não deixa copiar imagem. Use Baixar.'); } };
  return (
    <>
      <button type="button" className={className} onClick={open} disabled={st?.busy}>{st?.busy ? 'Montando a imagem…' : label} <i aria-hidden="true">↗</i></button>
      {!st && msg && <small className="muted">{msg}</small>}
      {/* Fora do quadro em que o botão está: o desfoque do fundo prenderia a prévia dentro dele. */}
      {createPortal(<AnimatePresence>
        {st?.url && (
          <motion.div className="share-ov" role="dialog" aria-modal="true" aria-label="Imagem para compartilhar" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
            <motion.div className="share-box" initial={{ y: 24, scale: 0.97 }} animate={{ y: 0, scale: 1 }} transition={{ duration: 0.4, ease: EASE }} onClick={e => e.stopPropagation()}>
              <img src={st.url} alt={title} />
              <div className="share-act">
                {canShare && <button type="button" className="btn-primary" onClick={() => navigator.share({ files: [file], title }).catch(() => {})}>Compartilhar <i aria-hidden="true">↗</i></button>}
                <button type="button" className={canShare ? 'btn-ghost' : 'btn-primary'} onClick={copy}>Copiar imagem</button>
                <a className="btn-ghost" href={st.url} download={name + '.png'}>Baixar</a>
                <button type="button" className="btn-ghost" onClick={close}>Fechar</button>
              </div>
              <p className="share-msg" aria-live="polite">{msg}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </>
  );
}
