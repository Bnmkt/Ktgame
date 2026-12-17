import { useEffect, useState } from 'react';
import { Dialog } from '../../components/common/Dialog.jsx';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { api } from '../../api.js';
import './quiz-comfort.css';

export function QuizPauseControls({ room, now, host, action, cue }) {
  const { t } = useLocale(), [opened, setOpened] = useState(false), [reason, setReason] = useState(''), [error, setError] = useState('');
  const pause = room.pause, seconds = pause?.resumeAt ? Math.max(0, Math.ceil((pause.resumeAt - now) / 1000)) : null;
  useEffect(() => { if (seconds !== null && seconds > 0) cue('tick', `${pause.id}:resume:${seconds}`); }, [seconds, pause?.id]);
  if (room.status !== 'playing') return null;
  const allowed = room.pausePolicy?.pausesEnabled && room.pausePolicy.pauseRoomTypes.includes(room.options.visibility) && room.pauseCount < room.pausePolicy.pauseLimit;
  async function send(type, payload) { setError(''); try { await action(type, payload); setOpened(false); } catch (failure) { setError(failure.message); } }
  return <section className="quiz-pause-controls" aria-label={t('Pause de partie')}>
    {host && !pause && allowed && <button type="button" className="secondary" onClick={() => setOpened(true)}>{t('Demander une pause')}</button>}
    {pause && <div className="quiz-pause-state" role="status"><strong>{t(pause.startedAt == null ? 'Pause demandée' : 'Partie en pause')}</strong><span>{room.players.find(row => row.id === pause.actorId)?.pseudo}</span>{pause.reason && <span>{pause.reason}</span>}
      {pause.startedAt == null ? <small>{t('La pause commencera après la question en cours.')}</small> : <><span>{Math.floor(Math.max(0, now - pause.startedAt) / 1000)} s</span><small>{t('Reprise automatique au plus tard dans')} {Math.max(0, Math.ceil(((pause.resumeAt ?? pause.automaticResumeAt + 3000) - now) / 1000))} s</small></>}
      {seconds != null && <strong role="timer">{t('Reprise dans')} {seconds} s</strong>}
      {host && !pause.resumeAt && <button type="button" onClick={() => send('resume')}>{t(pause.startedAt == null ? 'Annuler la pause' : 'Reprendre la partie')}</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
    {opened && <Dialog title={t('Demander une pause')} onClose={() => setOpened(false)} layerClassName="quiz-statistics-layer"><form onSubmit={event => { event.preventDefault(); send('pause', { reason }); }}><p>{t('La pause commencera après la question en cours.')}</p><label>{t('Motif facultatif')}<input maxLength={200} value={reason} onChange={event => setReason(event.target.value)}/></label>{error && <p role="alert">{error}</p>}<button type="submit">{t('Confirmer la demande')}</button></form></Dialog>}
  </section>;
}

export function QuizLeaveConfirmation({ code, guest, adjustment, onClose, onLeave }) {
  const { t } = useLocale(), [busy, setBusy] = useState(false), [error, setError] = useState(''), [canObserve, setCanObserve] = useState(false);
  useEffect(() => { let active = true; api(`/api/quiz/rooms/${code}/participation`).then(value => { if (active) setCanObserve(value.canSpectate); }).catch(() => {}); return () => { active = false; }; }, [code]);
  async function leave(observe) { setBusy(true); setError(''); try { await onLeave(observe); } catch (failure) { setError(failure.message); setBusy(false); } }
  return <Dialog title={t('Quitter la partie ?')} onClose={onClose} className="quiz-leave-dialog" layerClassName="quiz-statistics-layer">
    <p>{t(adjustment ? 'Les réponses sont clôturées. Quitter cet écran ne retire pas vos résultats ni votre éligibilité aux récompenses.' : guest ? 'Votre participation à cette partie sera interrompue.' : 'Votre participation sera interrompue. Vous ne recevrez pas les récompenses de fin de partie.')}</p>
    <p>{t('Une déconnexion réseau permet de revenir ; elle ne constitue pas un abandon.')}</p>
    {error && <p role="alert">{error}</p>}<div className="actions"><button type="button" onClick={onClose} disabled={busy}>{t('Continuer à jouer')}</button><button type="button" className="secondary" disabled={busy} onClick={() => leave(false)}>{t(adjustment ? 'Quitter la partie' : 'Abandonner la partie')}</button>{canObserve && <button type="button" className="secondary" disabled={busy} onClick={() => leave(true)}>{t('Passer spectateur')}</button>}</div>
  </Dialog>;
}
