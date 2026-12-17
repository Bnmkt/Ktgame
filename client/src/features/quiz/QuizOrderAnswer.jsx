import { useCallback, useEffect, useRef, useState } from "react";

export function QuizOrderAnswer({ ids, options, disabled, onChange }) {
  const root = useRef(null), gesture = useRef(null);
  const [drag, setDrag] = useState(null), [announcement, setAnnouncement] = useState("");
  const cancel = useCallback(() => {
    const active = gesture.current;
    gesture.current = null;
    if (active?.handle.hasPointerCapture(active.pointerId)) active.handle.releasePointerCapture(active.pointerId);
    setDrag(null);
  }, []);
  useEffect(() => {
    const key = event => { if (event.key === "Escape" && gesture.current) { event.preventDefault(); cancel(); } };
    window.addEventListener("keydown", key); window.addEventListener("blur", cancel);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("blur", cancel); };
  }, [cancel]);
  useEffect(() => { if (disabled) cancel(); }, [disabled, cancel]);
  function move(id, target) {
    const from = ids.indexOf(id);
    if (disabled || from < 0 || target < 0 || target >= ids.length || from === target) return;
    const next = [...ids]; next.splice(from, 1); next.splice(target, 0, id);
    onChange({ optionIds: next });
    setAnnouncement(`${options.find(option => option.id === id)?.text} : position ${target + 1} sur ${ids.length}.`);
  }
  function start(event, id) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    gesture.current = { id, pointerId: event.pointerId, handle: event.currentTarget, x: event.clientX, y: event.clientY, target: -1, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function update(event) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId || disabled) return;
    active.moved ||= Math.hypot(event.clientX - active.x, event.clientY - active.y) > 5;
    if (!active.moved) return;
    const rows = [...root.current.querySelectorAll("[data-quiz-order-item]")];
    active.target = rows.findIndex(row => { const rect = row.getBoundingClientRect(); return event.clientY >= rect.top && event.clientY <= rect.bottom && event.clientX >= rect.left && event.clientX <= rect.right; });
    setDrag({ id: active.id, target: active.target });
  }
  function finish(event) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    update(event);
    if (active.moved) move(active.id, active.target);
    cancel();
  }
  return <div className="quiz-order-answer" ref={root}>
    <p>Glisse la poignée ⋮⋮ pour remettre les choix dans l’ordre, ou utilise les flèches.</p>
    {ids.map((id, index) => <div key={id} data-quiz-order-item={id} className={`${drag?.id === id ? "quiz-order-moving" : ""} ${drag?.target === index && drag.id !== id ? "quiz-order-destination" : ""}`}>
      <button type="button" className="secondary quiz-order-handle" aria-label={`Déplacer l’élément ${index + 1}`} disabled={disabled}
        onPointerDown={event => start(event, id)} onPointerMove={update} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
        onKeyDown={event => { if (["ArrowUp", "ArrowDown"].includes(event.key)) { event.preventDefault(); move(id, index + (event.key === "ArrowUp" ? -1 : 1)); } }}>⋮⋮</button>
      <b>{index + 1}</b><span>{options.find(option => option.id === id)?.text}</span>
      <button type="button" className="secondary" aria-label={`Monter l’élément ${index + 1}`} disabled={disabled || index === 0} onClick={() => move(id, index - 1)}>↑</button>
      <button type="button" className="secondary" aria-label={`Descendre l’élément ${index + 1}`} disabled={disabled || index === ids.length - 1} onClick={() => move(id, index + 1)}>↓</button>
    </div>)}
    <span className="sr-only" role="status">{announcement}</span>
    <button type="button" disabled={disabled} onClick={() => onChange({ optionIds: ids })}>Confirmer cet ordre</button>
  </div>;
}
