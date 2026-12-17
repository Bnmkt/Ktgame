import { QuizHistoricalReport } from "./QuizHistory.jsx";
import { useEffect, useState } from 'react';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { Dialog } from '../../components/common/Dialog.jsx';
import { api } from '../../api.js';
import { quizDurationLabel } from './quiz-room-timing.js';
import { QuizLiveStatistics } from './QuizLiveStatistics.jsx';
import './quiz-comfort.css';

export function QuizStartCountdown({ room, now, host, action, cue }) {
  const { t } = useLocale();
  const seconds = room.autoStartAt == null ? null : Math.max(0, Math.ceil((room.autoStartAt - now) / 1000));
  useEffect(() => { if (seconds !== null && seconds > 0) cue('tick', `${room.autoStartId}:${seconds}`); }, [seconds, room.autoStartId]);
  if (room.status !== 'waiting') return null;
  if (room.startIssue) return <p role="alert">{room.startIssue}</p>;
  if (seconds == null) return null;
  return <section className="quiz-start-countdown" aria-label={t('Démarrage automatique')}><strong role="timer">{seconds}</strong><span>{t('Tous prêts, la partie va commencer.')}</span>{host && <button type="button" className="secondary" onClick={() => action('cancel-start').catch(() => {})}>{t('Annuler le lancement')}</button>}</section>;
}

export function QuizProgress({ room }) {
  const { t } = useLocale();
  if (!room || room.status !== 'playing') return null;
  const total = room.options.totalQuestions, completed = room.completedQuestions;
  const started = Math.min(total, completed + (room.session && !['correction', 'complete'].includes(room.session.phase) ? 1 : 0));
  const roundCompleted = room.history.filter(row => row.round === room.round).length;
  return <details className="quiz-match-progress"><summary><progress max={total} value={completed} aria-label={t('Progression globale')}/><span>{completed}/{total} · {Math.round(completed / total * 100)} % · ≈ {quizDurationLabel(room.estimate)}</span></summary>
    <p>{t('Questions commencées')} : {started} · {t('Questions terminées')} : {completed}</p>
    <label>{t('Progression de la manche')} : {roundCompleted}/{room.questionsInRound ?? 0}<progress max={room.questionsInRound || 1} value={roundCompleted}/></label>
    {room.estimate?.hostValidation && <small>{t('Estimation variable selon la validation de l’hôte.')}</small>}
  </details>;
}

export function QuizPreviousResult({ code, userId, onClose }) {
  const { t } = useLocale(), [report, setReport] = useState(null), [error, setError] = useState(''), [playerId, setPlayerId] = useState(null);
  useEffect(() => { let active = true; api(`/api/quiz/rooms/${code}/previous`).then(value => { if (active) setReport(value); }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [code]);
  if(report)return <QuizHistoricalReport initialReport={report} userId={userId} title="Bilan précédent" onClose={onClose}/>;
  return <Dialog title={t('Bilan précédent')} onClose={onClose} className="quiz-statistics-dialog" layerClassName="quiz-statistics-layer">{error ? <p role="alert">{error}</p> : <p role="status">{t('Chargement…')}</p>}</Dialog>;
}
