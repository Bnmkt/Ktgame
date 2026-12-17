import { useEffect, useRef, useState } from 'react';
import { api } from '../../api.js';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { QuizHistoricalReport } from './QuizHistory.jsx';

const issueNames={'invalid-archive':'Archive illisible','incomplete-archive':'Archive incomplète','statistics-drift':'Statistiques à reconstruire','missing-history-index':'Index historique manquant','missing-member':'Participant absent de l’index','score-ledger':'Registre de score incohérent'};
export default function QuizStatisticsMaintenance(){
  const {t}=useLocale(),[data,setData]=useState(null),[job,setJob]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[report,setReport]=useState(null),[matchId,setMatchId]=useState('');
  const mounted=useRef(true),running=useRef(false),stop=useRef(false);
  async function load(cursor=''){try{const result=await api('/api/quiz/admin/statistics?'+new URLSearchParams({cursor}),{deduplicate:false});if(mounted.current){setData(result);setJob(result.job);}}catch(failure){if(mounted.current)setError(failure.message);}}
  useEffect(()=>{mounted.current=true;load();return()=>{mounted.current=false;stop.current=true;};},[]);
  async function rebuild(resume=false){
    if(running.current)return;running.current=true;stop.current=false;setBusy(true);setError('');
    try{
      let next=resume?job:await api('/api/quiz/admin/statistics/rebuild',{method:'POST',body:JSON.stringify({requestId:crypto.randomUUID()})});
      while(mounted.current&&!stop.current&&next.state!=='finished'){
        setJob(next);next=await api(`/api/quiz/admin/statistics/rebuild/${next.id}`,{method:'POST',body:JSON.stringify({version:next.version})});
        if(mounted.current)setJob(next);
        if(next.state!=='finished')await new Promise(resolve=>setTimeout(resolve,650));
      }
      if(mounted.current)await load();
    }catch(failure){if(mounted.current)setError(failure.message);}finally{running.current=false;if(mounted.current)setBusy(false);}
  }
  async function open(id){setError('');try{const value=await api(`/api/quiz/admin/statistics/matches/${encodeURIComponent(id)}`);if(mounted.current)setReport(value);}catch(failure){if(mounted.current)setError(failure.message);}}
  return <section className="card quiz-surface quiz-statistics-maintenance"><h2>{t('Diagnostic des statistiques')}</h2>{error&&<p role="alert">{error}</p>}
    <p>{t('La reconstruction utilise les archives disponibles. Elle ne modifie ni les scores, ni les récompenses, ni les distinctions attribuées.')}</p>
    <div className="actions"><button type="button" disabled={busy} onClick={()=>load()}>{t('Actualiser le diagnostic')}</button><button type="button" disabled={busy||job&&job.state!=='finished'} onClick={()=>rebuild()}>{t('Reconstruire les statistiques')}</button>{job&&job.state!=='finished'&&<button type="button" disabled={busy} onClick={()=>rebuild(true)}>{t('Reprendre la reconstruction')}</button>}{busy&&<button type="button" className="secondary" onClick={()=>{stop.current=true;}}>{t('Arrêter après ce lot')}</button>}</div>
    {job&&<p role="status">{t(job.state==='finished'?'Reconstruction terminée':'Reconstruction en cours')} · {job.processed} / {job.total} {t('parties')} · {job.daysProcessed} {t('journées recalculées')}</p>}
    {data&&<><dl className="quiz-statistics-metrics">{[['matches','Parties archivées'],['events','Événements détaillés'],['facts','Résumés statistiques'],['days','Agrégats quotidiens'],['distinctions','Distinctions obtenues'],['pendingRewards','Gains en attente'],['pendingCosmetics','Articles en attente']].map(([key,label])=><div key={key}><dt>{t(label)}</dt><dd>{data.totals[key]}</dd></div>)}</dl>
      <h3>{t('Vérification des archives')}</h3><p>{data.checked} {t('parties vérifiées dans ce lot')}</p>{!data.issues.length&&<p>{t('Aucune incohérence détectée dans ce lot.')}</p>}
      <ul>{data.issues.map((issue,i)=><li key={i}>{t(issueNames[issue.kind]??issue.kind)} · {issue.playerId} <button type="button" onClick={()=>open(issue.matchId)}>{issue.matchId}</button></li>)}</ul>{data.cursor&&<button type="button" disabled={busy} onClick={()=>load(data.cursor)}>{t('Vérifier le lot suivant')}</button>}
      <details><summary>{t('Historique des opérations')}</summary><ol>{data.operations.map((row,i)=><li key={i}>{new Date(row.at).toLocaleString()} · {row.actor} · {row.type} · {row.target}</li>)}</ol></details>
    </>}
    <form onSubmit={event=>{event.preventDefault();open(matchId);}}><label>{t('Identifiant de partie')}<input maxLength={100} value={matchId} onChange={event=>setMatchId(event.target.value)} required/></label><button type="submit">{t('Consulter le bilan')}</button></form>
    {report&&<QuizHistoricalReport initialReport={report} userId="" onClose={()=>setReport(null)}/>}
  </section>;
}
