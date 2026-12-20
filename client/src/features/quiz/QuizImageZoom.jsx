import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Dialog } from '../../components/common/Dialog.jsx';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { API_URL } from '../../api.js';
import './quiz-image-zoom.css';

const ZoomContext = createContext(null);
const ImageClockContext = createContext(null);
export const useQuizImageClock = () => useContext(ImageClockContext);
export function QuizImageZoomProvider({ room, now, children }) {
  const [media, setMedia] = useState(null);
  const questionId = room?.session?.id;
  useEffect(() => { setMedia(null); }, [questionId, room?.matchId]);
  const deadline = room?.session?.phase === 'answer' ? room.session.me?.deadline ?? room.session.until : null;
  return <ImageClockContext.Provider value={{questionId,deadline,now}}><ZoomContext.Provider value={setMedia}>{children}{media && <QuizImageZoom key={media} mediaId={media} deadline={deadline} now={now} onClose={() => setMedia(null)}/>}</ZoomContext.Provider></ImageClockContext.Provider>;
}
export function QuizZoomButton({ mediaId, children, className = '' }) {
  const open = useContext(ZoomContext), { t } = useLocale();
  if (!open) return children ?? null;
  return <button type="button" className={`quiz-image-open ${className}`} onContextMenuCapture={event=>{event.preventDefault();event.stopPropagation();}} aria-label={t('Agrandir l’image')} onClick={() => open(mediaId)}>{children ?? t('Agrandir l’image')}</button>;
}
function QuizImageZoom({ mediaId, deadline, now, onClose }) {
  const { t } = useLocale(), viewport = useRef(null), pointers = useRef(new Map()), transform = useRef({ scale: 1, x: 0, y: 0 });
  const [view, setView] = useState(transform.current);
  function apply(next) {
    const box = viewport.current?.getBoundingClientRect();
    const scale = Math.max(1, Math.min(8, next.scale));
    const maxX = (box?.width ?? 0) * (scale - 1) / 2, maxY = (box?.height ?? 0) * (scale - 1) / 2;
    const bounded = { scale, x: Math.max(-maxX, Math.min(maxX, next.x)), y: Math.max(-maxY, Math.min(maxY, next.y)) };
    transform.current = bounded; setView(bounded);
  }
  function zoom(scale, anchor = { x: 0, y: 0 }) {
    const old = transform.current, next = Math.max(1, Math.min(8, scale)), ratio = next / old.scale;
    apply({ scale: next, x: anchor.x - (anchor.x - old.x) * ratio, y: anchor.y - (anchor.y - old.y) * ratio });
  }
  const wheel = useRef(null);
  wheel.current = event => {
    event.preventDefault(); const box = viewport.current.getBoundingClientRect();
    zoom(transform.current.scale * Math.exp(-event.deltaY * .002), { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 });
  };
  useEffect(() => { const element = viewport.current, listener = event => wheel.current(event); element.addEventListener('wheel', listener, { passive: false }); return () => element.removeEventListener('wheel', listener); }, []);
  function move(event) {
    if (!pointers.current.has(event.pointerId)) return;
    const before = [...pointers.current.values()];
    const old = pointers.current.get(event.pointerId), next = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, next);
    if (pointers.current.size === 1) apply({ ...transform.current, x: transform.current.x + next.x - old.x, y: transform.current.y + next.y - old.y });
    else {
      const after = [...pointers.current.values()], distance = rows => Math.hypot(rows[1].x - rows[0].x, rows[1].y - rows[0].y);
      const box = viewport.current.getBoundingClientRect(), ratio = distance(after) / Math.max(1, distance(before));
      zoom(transform.current.scale * ratio, { x: (after[0].x + after[1].x) / 2 - box.left - box.width / 2, y: (after[0].y + after[1].y) / 2 - box.top - box.height / 2 });
    }
  }
  return <Dialog title={t('Image agrandie')} onClose={onClose} className="quiz-image-dialog" layerClassName="quiz-image-layer">
    <div className="quiz-image-tools">{deadline != null && <span role="timer">{t('Temps restant')} : {Math.max(0, Math.ceil((deadline - now) / 1000))} s</span>}<button type="button" onClick={() => zoom(view.scale / 1.4)} aria-label={t('Réduire le zoom')}>−</button><output aria-label={t('Niveau de zoom')}>{Math.round(view.scale * 100)} %</output><button type="button" onClick={() => zoom(view.scale * 1.4)} aria-label={t('Augmenter le zoom')}>+</button><button type="button" onClick={() => apply({ scale: 1, x: 0, y: 0 })}>{t('Réinitialiser')}</button></div>
    <div className="quiz-image-viewport" onContextMenuCapture={event=>{event.preventDefault();event.stopPropagation();}} ref={viewport} tabIndex={0} role="group" aria-label={t('Image : zoom et déplacement')} onDoubleClick={() => apply({ scale: 1, x: 0, y: 0 })}
      onPointerDown={event => { if (event.button !== 0) return; pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={move} onPointerUp={event => pointers.current.delete(event.pointerId)} onPointerCancel={event => pointers.current.delete(event.pointerId)} onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
      onKeyDown={event => { if (['+', '=', '-'].includes(event.key)) { event.preventDefault(); zoom(view.scale * (event.key === '-' ? 1 / 1.4 : 1.4)); } else if (event.key.startsWith('Arrow')) { event.preventDefault(); apply({ ...view, x: view.x + (event.key === 'ArrowLeft' ? 30 : event.key === 'ArrowRight' ? -30 : 0), y: view.y + (event.key === 'ArrowUp' ? 30 : event.key === 'ArrowDown' ? -30 : 0) }); } }}>
      <img src={`${API_URL}/api/media/${encodeURIComponent(mediaId)}`} alt={t('Image de la question')} draggable={false} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}/>
    </div>
  </Dialog>;
}
