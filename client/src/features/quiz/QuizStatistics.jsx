import { useQuizFormats } from "./useQuizFormats.js";
import { QuizStatisticsOverview, QuizDimensionBars, QuizRecordHighlights } from './QuizStatisticsOverview.jsx';
import { LayoutDashboard, Layers, Shapes, Gauge, Zap, Users, TrendingUp, Trophy, Award } from 'lucide-react';
import { QuizDistinctionCollection } from "./QuizDistinctions.jsx";
import { useEffect, useState, useId } from 'react';
import { api } from '../../api.js';
import { appPath } from '../../navigation/routes.js';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { Dialog } from '../../components/common/Dialog.jsx';
import { QuizIdentityFrame } from './QuizAvatar.jsx';
import { quizPowers } from './catalog.js';
import './quiz-statistics.css';

const tabs=['Vue générale','Catégories','Formats','Difficultés','Pouvoirs','Rencontres','Évolution','Records','Distinctions'];
const tabIcons=[LayoutDashboard,Layers,Shapes,Gauge,Zap,Users,TrendingUp,Trophy,Award];
const percent=value=>value==null?null:`${(value*100).toFixed(1)} %`;
const seconds=value=>value==null?null:`${(value/1000).toFixed(2)} s`;
const average=(sum,count)=>count?sum/count:null;
const metricFields=m=>[['Parties jouées',m.games],['Parties terminées',m.completed],['Victoires',m.wins],['Défaites',m.losses],['Podiums',m.podiums],['Abandons',m.abandons],['Taux de victoire',percent(m.winRate)],['Position moyenne',m.meanPosition?.toFixed(2)],['Score moyen',m.meanScore?.toFixed(1)],['Score maximal',m.maxScore],['Temps de jeu',m.activeSamples?`${(m.activeMs/60000).toFixed(1)} min`:null],['Questions rencontrées',m.questions],['Réponses correctes',m.correct],['Réponses incorrectes',m.incorrect],['Réponses partielles',m.partial],['Sans réponse',m.absent],['Taux de réussite',percent(m.successRate)],['Temps moyen',seconds(m.meanMs)],['Temps médian',seconds(m.medianMs)],['Meilleure série',m.bestStreak],['Victoires consécutives',m.winStreak]];
function Metrics({fields}){const {t}=useLocale();return <dl className="quiz-statistics-metrics">{fields.map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value??t('Donnée indisponible')}</dd></div>)}</dl>;}

export default function QuizStatistics({user,playerId,embedded=false}) {
  const quizFormats = useQuizFormats();
  const {t}=useLocale(),id=playerId||user.id;
  const [data,setData]=useState(null),[error,setError]=useState(''),[tab,setTab]=useState(tabs[0]),[period,setPeriod]=useState('all'),[from,setFrom]=useState(''),[to,setTo]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[privacyBusy,setPrivacyBusy]=useState(false),[comparison,setComparison]=useState(null);
  const params=new URLSearchParams({period,...(period==='custom'?{from,to}:{})}).toString();
  useEffect(()=>{let active=true;setBusy(true);setError('');setData(null);api(`/api/quiz/statistics/${encodeURIComponent(id)}?${params}`).then(value=>{if(active)setData(value);}).catch(failure=>{if(active)setError(failure.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[id,params,revision]);
  async function privacy(visibility){setPrivacyBusy(true);setError('');try{await api('/api/quiz/statistics/privacy',{method:'PATCH',body:JSON.stringify({visibility})});setData(current=>({...current,visibility}));}catch(failure){setError(failure.message);}finally{setPrivacyBusy(false);}}
  const names=new Map(data?.categories.map(row=>[row.id,row.name])??[]),m=data?.metrics;
  const panelId=useId();
  const Container=embedded?"div":"main";
  return <Container className={`${embedded?"":"app-shell "}quiz-global-statistics`}>{!embedded&&<h1>{t("Statistiques")}</h1>}
    <div className="quiz-statistics-filters"><label>{t('Période')}<select aria-label={t('Période')} value={period} onChange={event=>setPeriod(event.target.value)}>{[['7','7 jours'],['30','30 jours'],['90','90 jours'],['365','1 an'],['all','Depuis toujours'],['custom','Période personnalisée']].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>{period==='custom'&&<><label>{t('Du')}<input type="date" aria-label={t('Du')} value={from} onChange={event=>setFrom(event.target.value)}/></label><label>{t('Au')}<input type="date" aria-label={t('Au')} value={to} onChange={event=>setTo(event.target.value)}/></label></>}</div>
    {error&&<p role="alert">{error}<button type="button" onClick={()=>setRevision(value=>value+1)}>{t('Réessayer')}</button></p>}{busy&&<p role="status">{t('Chargement…')}</p>}
    {data&&<><header className="quiz-insight-profile"><QuizIdentityFrame identity={data.identity} name={data.identity.displayName}/><div><h2>{t("Ton jeu, en perspective")}</h2><p>{t("Explore tes points forts, tes rencontres et ta progression.")}</p></div></header>
      {id===user.id?<label>{t('Visibilité de mes statistiques')}<select aria-label={t('Visibilité de mes statistiques')} value={data.visibility} disabled={privacyBusy||user.guest} onChange={event=>privacy(event.target.value)}>{[['public','Publique'],['friends','Amis uniquement'],['private','Privée']].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label>:<button type="button" onClick={()=>setComparison(user.id)}>{t('Comparer nos statistiques')}</button>}
      <p>{m.games} {t('parties enregistrées')} · {m.questions} {t('réponses éligibles')} · {m.timeSamples} {t('temps mesurés')}</p>
      {(m.games<5||m.questions<20)&&<p>{t('Échantillon limité : ces résultats peuvent varier fortement.')}</p>}
      {m.incompleteMatches>0&&<p>{t('Certaines données anciennes sont indisponibles.')} {m.incompleteMatches} {t('parties concernées')}</p>}
      {data.scope!=='own'&&<p>{t('Seules les parties publiques et celles auxquelles vous avez participé sont incluses.')}</p>}
      <div role="tablist" aria-label={t('Statistiques')} className="quiz-statistics-tabs">{tabs.map((name,index)=>{const Icon=tabIcons[index];return <button type="button" role="tab" key={name} id={`${panelId}-tab-${index}`} aria-controls={panelId} aria-selected={tab===name} tabIndex={tab===name?0:-1} onClick={()=>setTab(name)} onKeyDown={event=>{const direction={ArrowRight:1,ArrowLeft:-1}[event.key];if(direction||['Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+direction+tabs.length)%tabs.length;setTab(tabs[next]);document.getElementById(`${panelId}-tab-${next}`)?.focus();}}}><Icon size={18} aria-hidden="true"/>{t(name)}</button>;})}</div>
      <section role="tabpanel" id={panelId} aria-labelledby={`${panelId}-tab-${tabs.indexOf(tab)}`} aria-label={t(tab)} tabIndex={0}>
        {tab==='Distinctions'&&<QuizDistinctionCollection playerId={id} userId={user.id}/>}
        {tab==='Vue générale'&&<><QuizStatisticsOverview metrics={m} names={names} progress={data.progress} onExplore={setTab}/><details className="quiz-insight-details"><summary>{t('Tous les chiffres')}</summary><Metrics fields={metricFields(m)}/>{data.progress&&<Metrics fields={[["XP",data.progress.xp],["Maîtrises",Object.keys(data.progress.themes).length]]}/>}</details></>}
        {['Catégories','Formats','Difficultés'].includes(tab)&&<DimensionTable values={m[{Catégories:'categories',Formats:'formats',Difficultés:'difficulties'}[tab]]} name={key=>tab==='Catégories'?names.get(key)??key:tab==='Formats'?quizFormats.find(row=>row.id===key)?.name??key:t({easy:'Facile',medium:'Moyen',hard:'Difficile'}[key]??key)} mastery={tab==='Catégories'?data.progress?.themes:null} radar={tab==='Catégories'}/>}
        {tab==='Pouvoirs'&&<PowerStatistics metrics={m}/>}
        {tab==='Rencontres'&&<><EncounterLeaders rows={data.opponents}/><p>{t('Rencontres calculées uniquement sur les parties accessibles.')}</p><div className="quiz-statistics-table"><table><thead><tr>{['Joueur','Parties communes','Victoires','Défaites','Attaques effectuées','Attaques reçues','Meilleure série de victoires','Comparer'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead><tbody>{[...data.opponents].sort((a,b)=>b.games-a.games).map(row=><tr key={row.id}><th><a href={appPath('quiz-stats',row.id)}>{row.displayName}</a></th><td>{row.games}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.attacks}</td><td>{row.received}</td><td>{row.bestWinStreak??t("Donnée indisponible")}</td><td><button type="button" onClick={()=>setComparison(row.id)}>{t('Comparer')}</button></td></tr>)}</tbody></table></div></>}
        {tab==='Évolution'&&<Evolution metrics={m} names={names}/>}
        {tab==='Records'&&<><QuizRecordHighlights metrics={m}/><RecordTable values={m.categoryRecords} name={id=>names.get(id)??id} title="Records par catégorie"/><RecordTable values={m.formatRecords} name={id=>quizFormats.find(row=>row.id===id)?.name??id} title="Records par format"/></>}
      </section>
    </>}
    {comparison&&<QuizStatisticsComparison first={id} second={comparison} params={params} onClose={()=>setComparison(null)}/>}
  </Container>;
}

function EncounterLeaders({rows}){
  const {t}=useLocale();
  const leaders=key=>{const maximum=Math.max(0,...rows.map(row=>row[key]??0));return maximum?rows.filter(row=>row[key]===maximum).map(row=>`${row.displayName} (${maximum})`).join(', '):null;};
  const rival=[...rows].filter(row=>row.games>=3).sort((a,b)=>b.games-a.games||Math.abs(a.wins-a.losses)-Math.abs(b.wins-b.losses))[0];
  return <><Metrics fields={[["Joueur rencontré le plus souvent",leaders('games')],["Rival principal",rival?.displayName],["Joueur battu le plus souvent",leaders('wins')],["Adversaire le plus victorieux",leaders('losses')],["Adversaire le plus ciblé",leaders('attacks')],["Agresseur le plus fréquent",leaders('received')]]}/><small>{t('Rival : au moins trois confrontations, priorité à la fréquence puis aux résultats les plus équilibrés.')}</small></>;
}
function RecordTable({values={},name,title}){
  const {t}=useLocale();return <details><summary>{t(title)}</summary><div className="quiz-statistics-table"><table><thead><tr>{['Groupe','Taux de réussite','Questions rencontrées','Points obtenus','Date'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead><tbody>{Object.entries(values).map(([id,row])=><tr key={id}><th>{name(id)}</th><td>{percent(row.rate)}</td><td>{row.questions}</td><td>{row.points}</td><td>{new Date(row.at).toLocaleDateString()}</td></tr>)}</tbody></table></div><small>{t('Meilleure réussite dans une partie ; à égalité, le plus grand échantillon.')}</small></details>;
}
function DimensionTable({values,name,mastery,radar=false}){
  const {t}=useLocale(),[sort,setSort]=useState('questions');
  const rows=Object.entries(values).map(([id,row])=>({id,...row,rate:average(row.correct,row.questions)})).sort((a,b)=>(b[sort]??0)-(a[sort]??0));
  return <><label>{t('Trier par')}<select aria-label={t('Trier par')} value={sort} onChange={event=>setSort(event.target.value)}>{[['questions','Questions rencontrées'],['rate','Taux de réussite'],['points','Points obtenus']].map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}</select></label>
    <QuizDimensionBars values={values} name={name} sort={sort}/>
    {radar&&rows.length>=3&&<Radar rows={rows.slice(0,8)} name={name}/>}
    <details className="quiz-insight-details"><summary>{t("Voir le détail des données")}</summary><div className="quiz-statistics-table"><table><thead><tr>{['Groupe','Questions rencontrées','Taux de réussite','Temps moyen','Points obtenus','Difficulté moyenne','Maîtrise XP'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><th>{name(row.id)}</th><td>{row.questions}</td><td>{percent(row.rate)}</td><td>{seconds(average(row.timeSum,row.timeSamples))??t('Donnée indisponible')}</td><td>{row.points}</td><td>{average(row.difficultySum,row.difficultySamples)?.toFixed(2)??t('Donnée indisponible')}</td><td>{mastery?.[row.id]??row.masteryXp??t('Donnée indisponible')}</td></tr>)}</tbody></table></div><small>{t('Difficulté moyenne : facile = 1, moyen = 2, difficile = 3.')}</small></details></>;
}
function Radar({rows,name}){
  const {t}=useLocale(),[selected,setSelected]=useState(0);
  const point=(i,r)=>[150+Math.cos(i/rows.length*Math.PI*2-Math.PI/2)*r,150+Math.sin(i/rows.length*Math.PI*2-Math.PI/2)*r];
  return <figure className="quiz-statistics-chart"><svg viewBox="0 0 300 300" role="img" aria-label={t('Taux de réussite par catégorie')}>
    {[.25,.5,.75,1].map(r=><polygon key={r} className="quiz-chart-grid" points={rows.map((_,i)=>point(i,r*100).join(',')).join(' ')}/>)}
    <polygon className="quiz-chart-area" points={rows.map((row,i)=>point(i,(row.rate??0)*100).join(',')).join(' ')}/>
    {rows.map((row,i)=>{const [x,y]=point(i,120);return <g key={row.id}><circle cx={x} cy={y} r="8" tabIndex="0" role="button" aria-label={`${name(row.id)} · ${percent(row.rate)}`} onFocus={()=>setSelected(i)} onMouseEnter={()=>setSelected(i)} onClick={()=>setSelected(i)} onKeyDown={event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();setSelected(i);}}}/><text x={x} y={y-12} textAnchor="middle">{i+1}</text></g>;})}
  </svg><figcaption>{selected+1}. {name(rows[selected]?.id)} · {percent(rows[selected]?.rate)} · {rows[selected]?.questions} {t('questions')}</figcaption></figure>;
}
function PowerStatistics({metrics:m}){
  const {t}=useLocale(),rows=Object.entries(m.powers).sort((a,b)=>b[1].uses-a[1].uses);
  const leaders=(metric,descending=true)=>{if(!rows.length)return null;const ranked=[...rows].sort((a,b)=>(descending?-1:1)*(metric(a[1])-metric(b[1])));return quizPowers.find(power=>power.id===ranked[0][0])?.name??ranked[0][0];};
  return <><Metrics fields={[["Pouvoir le plus utilisé",leaders(row=>row.uses)],["Pouvoir le plus rentable",leaders(row=>(row.gains-row.losses)/row.uses)],["Pouvoir le moins rentable",leaders(row=>(row.gains-row.losses)/row.uses,false)]]}/><Metrics fields={[["Pouvoirs utilisés",m.powerSamples?m.powersUsed:null],["Attaques reçues",m.powerSamples?m.attacksReceived:null],["Attaques bloquées",m.powerSamples?m.blocked:null],["Points obtenus grâce aux pouvoirs",m.powerSamples?m.powerGains:null],["Points perdus à cause des pouvoirs",m.powerSamples?m.powerLosses:null]]}/>
    <div className="quiz-statistics-table"><table><thead><tr>{['Pouvoir','Utilisations','Effets constatés','Attaques effectuées','Attaques bloquées','Contre-attaques','Points gagnés','Points perdus','Rentabilité moyenne'].map(label=><th key={label}>{t(label)}</th>)}</tr></thead><tbody>{rows.map(([id,row])=><tr key={id}><th>{quizPowers.find(power=>power.id===id)?.name??id}</th><td>{row.uses}</td><td>{percent(average(row.effective,row.uses))}</td><td>{row.attacks}</td><td>{row.blocked}</td><td>{row.counters}</td><td>{row.gains}</td><td>{row.losses}</td><td>{average(row.gains-row.losses,row.uses)?.toFixed(1)}</td></tr>)}</tbody></table></div><p>{t('Effet constaté : gain mesuré, attaque non bloquée, protection ou contre-attaque déclenchée. Les points évités ne sont pas ajoutés au score.')}</p></>;
}
function Evolution({metrics,names}){
  const {t}=useLocale(),[metric,setMetric]=useState('successRate'),[selected,setSelected]=useState(null),[category,setCategory]=useState('');
  const labels={successRate:'Taux de réussite',winRate:'Taux de victoire',meanMs:'Temps moyen',meanPosition:'Position moyenne',meanScore:'Score moyen',games:'Parties jouées',powersUsed:'Pouvoirs utilisés',category:'Progression des catégories'};
  const rows=metrics.timeline.map(row=>({...row,value:metric==='category'?average(row.categories[category]?.correct??0,row.categories[category]?.questions??0):row[metric]})).filter(row=>row.value!=null);
  const minimum=Math.min(0,...rows.map(row=>row.value)),maximum=Math.max(1,...rows.map(row=>row.value)),position=(row,i)=>[20+(rows.length<=1?0:i/(rows.length-1)*560),170-(row.value-minimum)/(maximum-minimum)*140];
  const display=value=>['successRate','winRate','category'].includes(metric)?percent(value):metric==='meanMs'?seconds(value):value?.toFixed(2);
  return <><div className="quiz-statistics-filters"><label>{t('Mesure')}<select aria-label={t('Mesure')} value={metric} onChange={event=>{setMetric(event.target.value);setSelected(null);}}>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}</select></label>{metric==='category'&&<label>{t('Catégorie')}<select aria-label={t('Catégorie')} value={category} onChange={event=>{setCategory(event.target.value);setSelected(null);}}><option value="">{t('Choisir une catégorie')}</option>{Object.keys(metrics.categories).map(id=><option key={id} value={id}>{names.get(id)??id}</option>)}</select></label>}</div>
    {!rows.length&&<p className="quiz-insight-chart-empty">{t("Aucune donnée sur cette période.")}</p>}<figure className="quiz-statistics-chart quiz-statistics-evolution"><svg viewBox="0 0 600 200" role="img" aria-label={t(labels[metric])}>{[0,.5,1].map(value=><g key={value} aria-hidden="true"><line className="quiz-chart-grid" x1="20" x2="580" y1={170-value*140} y2={170-value*140}/><text x="22" y={164-value*140}>{display(minimum+(maximum-minimum)*value)}</text></g>)}<polyline className="quiz-chart-line" points={rows.map((row,i)=>position(row,i).join(',')).join(' ')}/>{rows.map((row,i)=>{const [x,y]=position(row,i);return <circle key={row.day} cx={x} cy={y} r="5" tabIndex="0" aria-label={`${row.day} · ${display(row.value)}`} onFocus={()=>setSelected(row)} onMouseEnter={()=>setSelected(row)} onClick={()=>setSelected(row)} onKeyDown={event=>{if(["Enter"," "].includes(event.key)){event.preventDefault();setSelected(row);}}}/>;})}</svg><figcaption>{selected?`${selected.day} · ${display(selected.value)}`:t('Survolez ou sélectionnez un point au clavier.')}</figcaption></figure>
    <details><summary>{t('Données du graphique')}</summary><div className="quiz-statistics-table"><table><thead><tr><th>{t('Date')}</th><th>{t(labels[metric])}</th><th>{t('Questions rencontrées')}</th></tr></thead><tbody>{rows.map(row=><tr key={row.day}><th>{row.day}</th><td>{display(row.value)}</td><td>{row.questions}</td></tr>)}</tbody></table></div></details></>;
}
function QuizStatisticsComparison({first,second,params,onClose}){
  const {t}=useLocale(),[data,setData]=useState(null),[error,setError]=useState('');
  useEffect(()=>{let active=true;api(`/api/quiz/statistics/${encodeURIComponent(first)}/compare/${encodeURIComponent(second)}?${params}`).then(value=>{if(active)setData(value);}).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[first,second,params]);
  return <Dialog title={t('Comparer nos statistiques')} onClose={onClose} className="quiz-statistics-dialog" layerClassName="quiz-statistics-layer">{error&&<p role="alert">{error}</p>}{!data&&!error&&<p>{t('Chargement…')}</p>}{data&&<>
    <div className="quiz-statistics-duel">{[data.first,data.second].map(player=><section key={player.id}><QuizIdentityFrame identity={player} name={player.displayName}/><Metrics fields={metricFields(player.metrics).filter(([label])=>['Parties jouées','Victoires','Taux de réussite','Temps moyen','Position moyenne','Meilleure série','Score maximal','Victoires consécutives'].includes(label))}/></section>)}</div>
    <details><summary>{t('Catégories et maîtrises')}</summary><div className="quiz-statistics-table"><table><thead><tr><th>{t('Catégorie')}</th><th>{data.first.displayName}</th><th>{data.second.displayName}</th></tr></thead><tbody>{[...new Set([...Object.keys(data.first.metrics.categories),...Object.keys(data.second.metrics.categories)])].map(id=><tr key={id}><th>{data.categories.find(row=>row.id===id)?.name??id}</th>{[data.first,data.second].map(player=>{const row=player.metrics.categories[id];return <td key={player.id}>{row?`${percent(average(row.correct,row.questions))} · ${row.questions} · ${row.masteryXp??t('Donnée indisponible')} XP`:t('Donnée indisponible')}</td>;})}</tr>)}</tbody></table></div></details>
    <details><summary>{t('Pouvoirs')}</summary><div className="quiz-statistics-duel">{[data.first,data.second].map(player=><section key={player.id}><h4>{player.displayName}</h4><PowerStatistics metrics={player.metrics}/></section>)}</div></details>
    <h3>{t('Face à face')}</h3><Metrics fields={[["Parties communes",data.headToHead.games],[data.first.displayName,data.headToHead.firstWins],[data.second.displayName,data.headToHead.secondWins],["Égalités",data.headToHead.ties],["Attaques échangées",data.headToHead.attacks+data.headToHead.received],["Position normalisée — premier profil",percent(average(data.headToHead.firstNormalizedPosition,data.headToHead.rankSamples))],["Position normalisée — second profil",percent(average(data.headToHead.secondNormalizedPosition,data.headToHead.rankSamples))]]}/>
    <p>{t('Position normalisée : 100 % pour le premier, 0 % pour le dernier. Les scores bruts de parties aux règles différentes ne sont pas directement comparables.')}</p>
    <details><summary>{t('Dernières confrontations')}</summary><ol>{data.headToHead.recent.map(row=><li key={row.id}>{new Date(row.at).toLocaleString()} · {row.firstScore} / {row.secondScore} pts</li>)}</ol></details>
    <details><summary>{t('Avantage par catégorie')}</summary><ul>{Object.entries(data.headToHead.categories).map(([id,row])=><li key={id}>{data.categories.find(row=>row.id===id)?.name??id} · {percent(average(row.firstCorrect,row.firstQuestions))??t('Donnée indisponible')} ({row.firstQuestions}) / {percent(average(row.secondCorrect,row.secondQuestions))??t('Donnée indisponible')} ({row.secondQuestions})</li>)}</ul></details>
  </>}</Dialog>;
}
