import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Dialog } from '../../components/common/Dialog.jsx';
import { Mascot } from '../../components/mascots/Mascot.jsx';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { api, API_URL } from '../../api.js';
import { quizReactionsAllowed } from './quiz-reactions.js';
import './quiz-reactions.css';

const ReactionsContext = createContext(null);
export function QuizReactionsProvider({ reactions, preferences, now, room, reactionCue, children }) {
  const heard = useRef(new Set());
  const visible = preferences.reactions && quizReactionsAllowed(room) ? reactions.filter(row => row.until > now && !preferences.hiddenReactions.includes(row.playerId)) : [];
  useEffect(() => {
    for (const row of visible) if (!heard.current.has(row.id)) { heard.current.add(row.id); if (preferences.reactionSounds) reactionCue(row.reaction.soundId, row.id); }
    if (heard.current.size > 200) heard.current = new Set(visible.map(row => row.id));
  }, [reactions, preferences.reactions, preferences.reactionSounds, room?.session?.phase]);
  return <ReactionsContext.Provider value={visible}>{children}</ReactionsContext.Provider>;
}
function ReactionArt({ reaction }) {
  return reaction.mediaId ? <img src={`${API_URL}/api/media/${reaction.mediaId}`} alt=""/> : <span className="quiz-reaction-art"><Mascot character={reaction.character} pose="welcome" size="small"/><span aria-hidden="true">{reaction.symbol}</span></span>;
}
export function QuizReactionBubble({ playerId }) {
  const rows = useContext(ReactionsContext), { locale } = useLocale();
  const row = rows?.findLast(item => item.playerId === playerId);
  if (!row) return null;
  return <span className="quiz-reaction-bubble" key={row.id} role="status"><ReactionArt reaction={row.reaction}/><span>{row.reaction.translations?.[locale] || row.reaction.name}</span></span>;
}
export function QuizReactionMenu({ room, userId, spectator, now, preferences, update, action }) {
  const { t, locale } = useLocale(), [opened, setOpened] = useState(false), [items, setItems] = useState([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), [availableAt, setAvailableAt] = useState(0);
  useEffect(() => { if (!opened) return; let active = true; api(`/api/quiz/rooms/${room.code}/reactions`).then(value => { if (active) setItems(value.items); }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [opened, room.code]);
  const allowed = !spectator && preferences.reactions && quizReactionsAllowed(room) && !room.players.find(row => row.id === userId)?.abandoned;
  async function send(item) {
    setBusy(true); setError('');
    try { const result = await api(`/api/quiz/rooms/${room.code}/reactions`, { method: 'POST', body: JSON.stringify({ reactionId: item.id, requestId: crypto.randomUUID() }), deduplicate: false }); setAvailableAt(result.availableAt ?? now + item.cooldownMs); setOpened(false); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const toggle = (key, id) => update({ [key]: preferences[key].includes(id) ? preferences[key].filter(value => value !== id) : [...preferences[key], id] });
  return <><button type="button" className="secondary quiz-reaction-toggle" onClick={() => setOpened(true)}>{t('Réactions rapides')}</button>{opened && <Dialog title={t('Réactions rapides')} onClose={() => setOpened(false)} className="quiz-reaction-dialog" layerClassName="quiz-statistics-layer">
    <label><input type="checkbox" checked={preferences.reactions} onChange={event => update({ reactions: event.target.checked })}/>{t('Afficher les réactions')}</label><label><input type="checkbox" checked={preferences.reactionSounds} onChange={event => update({ reactionSounds: event.target.checked })}/>{t('Sons des réactions')}</label>
    {room.ownerId === userId && !spectator && <label><input type="checkbox" checked={room.reactionsEnabled} onChange={event => action('reactions-toggle', { enabled: event.target.checked }).catch(failure => setError(failure.message))}/>{t('Autoriser les réactions dans ce salon')}</label>}
    {!quizReactionsAllowed(room) && <p>{t('Réactions indisponibles pendant cette phase ou désactivées par l’hôte.')}</p>}
    {availableAt > now && <p role="timer">{t('Prochaine réaction dans')} {Math.ceil((availableAt - now) / 1000)} s</p>}{error && <p role="alert">{error}</p>}
    <div className="quiz-reaction-choices">{[...items].sort((a, b) => Number(preferences.favoriteReactions.includes(b.id)) - Number(preferences.favoriteReactions.includes(a.id))).map(item => <article key={item.id}><button type="button" disabled={!allowed || !item.unlocked || busy || availableAt > now} onClick={() => send(item)}><ReactionArt reaction={item}/><span>{item.translations?.[locale] || item.name}</span>{!item.unlocked && <small>{t('Verrouillé')}</small>}</button><button type="button" className="secondary" aria-label={`${t('Favori')} : ${item.name}`} aria-pressed={preferences.favoriteReactions.includes(item.id)} onClick={() => toggle('favoriteReactions', item.id)}>☆</button></article>)}</div>
    <details><summary>{t('Masquer les réactions de certains joueurs')}</summary>{room.players.filter(row => row.id !== userId).map(row => <label key={row.id}><input type="checkbox" checked={preferences.hiddenReactions.includes(row.id)} onChange={() => toggle('hiddenReactions', row.id)}/>{row.pseudo}</label>)}</details>
  </Dialog>}</>;
}
