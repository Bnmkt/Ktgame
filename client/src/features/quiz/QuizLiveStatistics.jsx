import { appPath } from "../../navigation/routes.js";
import { useMemo, useState } from 'react';
import { Dialog } from '../../components/common/Dialog.jsx';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { QuizIdentityFrame } from './QuizAvatar.jsx';
import { quizPlayerStatistics, quizCorrectionStatistics, quizOutcome } from './quiz-statistics.js';
import './quiz-statistics.css';

const outcomes = { correct: 'Réponses correctes', incorrect: 'Réponses incorrectes', partial: 'Réponses partielles', absent: 'Sans réponse' };
export const quizScoreOriginLabels = { answer: 'Points de réponse', speed: 'Bonus de rapidité', difficulty: 'Difficulté et arrondi', multiplier: 'Multiplicateur', bonus: 'Bonus', penalty: 'Pénalité', floor: 'Plancher de score', adjustment: 'Ajustement' };
const origins = quizScoreOriginLabels;
const tabs = ['Vue générale', 'Performances', 'Score', 'Pouvoirs', 'Historique', 'Comparer'];
const seconds = value => value == null ? null : `${(value / 1000).toFixed(2)} s`;

export function QuizCorrectionStatistics({ session }) {
  const { t } = useLocale(), stats = quizCorrectionStatistics(session);
  if (!stats) return null;
  if (session.results.some(row => row.participated === undefined)) return <p>{t("Répartition des réponses")} : {t("Donnée indisponible")}</p>;
  return <details className="quiz-correction-statistics"><summary>{t('Répartition des réponses')} · {stats.total} {t('participants éligibles')}</summary>
    <dl>{Object.entries(stats.counts).map(([key, count]) => <div key={key}><dt>{t(outcomes[key])}</dt><dd>{count} / {stats.total} · {stats.total ? Math.round(count / stats.total * 100) : 0} %</dd></div>)}</dl>
    {stats.options.length > 0 && <ul>{stats.options.map(option => <li key={option.id}>{option.text} : {option.count} / {stats.total} · {stats.total ? Math.round(option.count / stats.total * 100) : 0} %</li>)}</ul>}
    {session.question.format === 'order' && <p>{t('Ordres entièrement corrects')} : {stats.counts.correct}</p>}
  </details>;
}

export function QuizLiveStatistics({ room, playerId, onClose }) {
  const { t } = useLocale();
  const [tab, setTab] = useState('Vue générale'), [round, setRound] = useState(''), [origin, setOrigin] = useState(''), [power, setPower] = useState(''), [sort, setSort] = useState('score');
  const all = useMemo(() => room.players.map(player => ({ ...player, stats: quizPlayerStatistics(room.history, player.id) })), [room.players, room.history]);
  const player = all.find(row => row.id === playerId);
  if (!player) return null;
  const ranked = [...all].filter(row => !row.abandoned).sort((a, b) => (room.options.victory === 'rounds' ? b.roundWins - a.roundWins : b.score - a.score) || a.elapsedMs - b.elapsedMs);
  const index = ranked.findIndex(row => row.id === playerId), stats = player.stats;
  const missing = t('Donnée indisponible');
  const ledger = [...stats.ledger, ...(room.adjustments ?? []).filter(row => row.subjectId === playerId).map(row => ({ ...row, origin: 'adjustment', amount: row.delta, responsibleId: row.actorId }))]
    .filter(row => (!round || row.round === Number(round)) && (!origin || row.origin === origin) && (!power || row.powerId === power));
  const fields = tab === 'Vue générale' ? [["Position actuelle", index < 0 ? null : index + 1], ['Score total', player.score], ['Écart avec le premier', index < 0 ? null : ranked[0].score - player.score], ['Écart avec le précédent', index > 0 ? ranked[index - 1].score - player.score : null], ['Manches remportées', player.roundWins], ['Questions rencontrées', stats.questions], ['Série actuelle', stats.currentStreak], ['Meilleure série', stats.bestStreak]]
    : tab === 'Performances' ? [...Object.entries(outcomes).map(([key, label]) => [label, stats[key]]), ['Taux de réussite', stats.successRate == null ? null : `${Math.round(stats.successRate * 100)} %`], ['Temps moyen', seconds(stats.meanMs)], ['Temps médian', seconds(stats.medianMs)], ['Réponse correcte la plus rapide', seconds(stats.fastestMs)]]
      : [['Pouvoirs utilisés', stats.powersUsed], ['Attaques reçues', stats.attacksReceived], ['Attaques bloquées', stats.blocked], ['Points obtenus grâce aux pouvoirs', stats.powerGains], ['Points perdus à cause des pouvoirs', stats.powerLosses]];
  return <Dialog title={`${t('Statistiques de la partie')} · ${player.pseudo}`} onClose={onClose} className="quiz-statistics-dialog" layerClassName="quiz-statistics-layer">
    <QuizIdentityFrame identity={player} name={player.pseudo}/><a href={appPath("quiz-stats",playerId)} target="_blank" rel="noopener noreferrer">{t("Statistiques KT Quiz")}</a>
    <div role="tablist" aria-label={t('Statistiques de la partie')} className="quiz-statistics-tabs">{tabs.map(label => <button type="button" role="tab" key={label} aria-selected={tab === label} onClick={() => setTab(label)}>{t(label)}</button>)}</div>
    {stats.incomplete && <p role="status">{t('Certaines données anciennes sont indisponibles.')}</p>}
    <div role="tabpanel" aria-label={t(tab)}>
      {['Vue générale', 'Performances', 'Pouvoirs'].includes(tab) && <dl className="quiz-statistics-metrics">{fields.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value ?? missing}</dd></div>)}</dl>}
      {tab === 'Score' && <><div className="quiz-statistics-filters">
        <label>{t('Manche')}<select value={round} onChange={event => setRound(event.target.value)}><option value="">{t('Toutes')}</option>{[...new Set(room.history.map(row => row.round))].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>{t('Origine')}<select value={origin} onChange={event => setOrigin(event.target.value)}><option value="">{t('Toutes')}</option>{Object.entries(origins).map(([key, value]) => <option key={key} value={key}>{t(value)}</option>)}</select></label>
        <label>{t('Pouvoir')}<select value={power} onChange={event => setPower(event.target.value)}><option value="">{t('Tous')}</option>{[...new Set(stats.ledger.map(row => row.powerId).filter(Boolean))].map(id => <option key={id} value={id}>{room.powers?.[id]?.name ?? id}</option>)}</select></label>
      </div><p>{t('Total des variations affichées')} : {ledger.reduce((sum, row) => sum + row.amount, 0)}</p><ol className="quiz-statistics-ledger">{ledger.map((row, i) => <li key={row.id ?? i}><strong>{t(origins[row.origin] ?? row.origin)} · {row.amount > 0 ? '+' : ''}{row.amount}</strong><span>{row.before} → {row.after}{row.round ? ` · ${t('Manche')} ${row.round}` : ''}{row.powerId ? ` · ${room.powers?.[row.powerId]?.name ?? row.powerId}` : ''}</span>{row.responsibleId && <small>{all.find(player => player.id === row.responsibleId)?.pseudo ?? t('Joueur supprimé')}</small>}{row.reason && <small>{row.reason}</small>}</li>)}</ol>{!ledger.length && <p>{t('Aucune variation disponible.')}</p>}</>}
      {tab === 'Historique' && <ol>{stats.rows.map(row => <li key={row.sessionId}><details><summary>{t('Manche')} {row.round} · {row.question.prompt}</summary><p>{t(outcomes[quizOutcome(row)])} · {row.delta} pts · {seconds(row.elapsedMs) ?? missing}</p><p>{row.question.explanation}</p><p>{row.question.source}</p></details></li>)}</ol>}
      {tab === 'Comparer' && <><label>{t('Trier par')}<select value={sort} onChange={event => setSort(event.target.value)}>{[['score', 'Score'], ['correct', 'Réponses correctes'], ['bestStreak', 'Meilleure série'], ['powersUsed', 'Pouvoirs utilisés']].map(([key, name]) => <option key={key} value={key}>{t(name)}</option>)}</select></label><div className="quiz-statistics-table"><table><thead><tr>{['Joueur', 'Score', 'Réponses correctes', 'Questions rencontrées', 'Temps moyen', 'Meilleure série'].map(label => <th key={label}>{t(label)}</th>)}</tr></thead><tbody>{[...all].sort((a, b) => (b[sort] ?? b.stats[sort]) - (a[sort] ?? a.stats[sort])).map(row => <tr key={row.id}><th>{row.pseudo}</th><td>{row.score}</td><td>{row.stats.correct}</td><td>{row.stats.questions}</td><td>{seconds(row.stats.meanMs) ?? missing}</td><td>{row.stats.bestStreak}</td></tr>)}</tbody></table></div></>}
    </div>
  </Dialog>;
}
