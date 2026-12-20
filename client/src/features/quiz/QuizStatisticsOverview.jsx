import { useState } from 'react';
import { ArrowUpRight, Target, Trophy, Timer, Flame, TrendingUp, Medal, Swords, Sparkles } from 'lucide-react';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { appPath } from '../../navigation/routes.js';

const number=value=>value==null?'—':Number(value).toLocaleString(undefined,{maximumFractionDigits:1});
const rate=value=>value==null?'—':`${Math.round(value*100)} %`;
const clamp=value=>Math.max(0,Math.min(1,Number(value)||0));

function Gauge({value}) {
  return <svg className="quiz-insight-gauge" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/><circle cx="32" cy="32" r="26" pathLength="100" strokeDasharray={`${clamp(value)*100} 100`} strokeOpacity={clamp(value)>0?1:0} transform="rotate(-90 32 32)"/></svg>;
}

export function QuizStatisticsOverview({metrics:m,names,progress,onExplore}) {
  const {t}=useLocale();
  const [outcome,setOutcome]=useState('correct');
  const outcomes=[['correct','Réponses correctes'],['partial','Réponses partielles'],['incorrect','Réponses incorrectes'],['absent','Sans réponse']];
  const total=outcomes.reduce((sum,[key])=>sum+(m[key]||0),0);
  const active=outcomes.find(([key])=>key===outcome);
  const cards=[
    {label:'Taux de réussite',value:rate(m.successRate),detail:`${number(m.correct)} / ${number(m.questions)} ${t('réponses correctes')}`,Icon:Target,tab:'Catégories',gauge:m.successRate},
    {label:'Taux de victoire',value:rate(m.winRate),detail:`${number(m.wins)} / ${number(m.completed)} ${t('parties terminées')}`,Icon:Trophy,tab:'Rencontres',gauge:m.winRate},
    {label:'Temps moyen',value:m.meanMs==null?'—':`${number(m.meanMs/1000)} s`,detail:t('Le rythme de tes réponses'),Icon:Timer,tab:'Évolution'},
    {label:'Meilleure série',value:number(m.bestStreak),detail:t('Réponses correctes consécutives'),Icon:Flame,tab:'Records'},
  ];
  if(!m.games)return <section className="quiz-insight-empty"><Sparkles size={42} aria-hidden="true"/><h2>{t('Ton parcours commence ici')}</h2><p>{t('Joue une partie pour découvrir tes points forts et suivre ta progression.')}</p><a className="quiz-insight-link" href={appPath('quiz')}>{t('Choisir une émission')} <ArrowUpRight size={18} aria-hidden="true"/></a></section>;
  return <div className="quiz-insight-overview">
    <div className="quiz-insight-cards">{cards.map(({label,value,detail,Icon,tab,gauge})=><button type="button" className="quiz-insight-card" key={label} onClick={()=>onExplore(tab)} aria-label={`${t(label)} : ${value} · ${t('Explorer')} ${t(tab)}`}><span className="quiz-insight-card-label"><Icon size={20} aria-hidden="true"/>{t(label)}<ArrowUpRight size={16} aria-hidden="true"/></span><span className="quiz-insight-card-value">{value}{gauge!==undefined&&<Gauge value={gauge}/>}</span><small>{detail}</small></button>)}</div>
    <div className="quiz-insight-columns">
      <section className="quiz-insight-panel"><div className="quiz-insight-heading"><h2>{t('Tes réponses en un regard')}</h2><span>{number(total)} {t('questions')}</span></div>
        {total>0?<><div className="quiz-insight-distribution" aria-hidden="true">{outcomes.filter(([key])=>m[key]>0).map(([key])=><span key={key} data-quiz-outcome={key} style={{flex:m[key]||0}}/>)}</div><div className="quiz-insight-outcomes" role="group" aria-label={t('Répartition des réponses')}>{outcomes.map(([key,label])=><button type="button" key={key} data-quiz-outcome={key} aria-pressed={outcome===key} onClick={()=>setOutcome(key)}><i aria-hidden="true"/><span>{t(label)}</span><b>{number(m[key]||0)}</b></button>)}</div><p className="quiz-insight-selection" role="status">{t(active[1])} · <strong>{rate((m[outcome]||0)/total)}</strong> · {number(m[outcome]||0)} / {number(total)}</p></>:<p>{t('Aucune réponse enregistrée sur cette période.')}</p>}
        <div className="quiz-insight-footnotes"><span><Medal size={18} aria-hidden="true"/>{number(m.podiums)} {t('podiums')}</span><span><Sparkles size={18} aria-hidden="true"/>{number(progress?.xp??m.xp)} XP {t(progress?'au total':'sur la période')}</span></div>
      </section>
      <RecentProgress timeline={m.timeline??[]} onExplore={()=>onExplore('Évolution')}/>
    </div>
    <section className="quiz-insight-panel"><div className="quiz-insight-heading"><div><h2>{t('Tes terrains de jeu')}</h2><p>{t('Les catégories que tu as le plus explorées.')}</p></div><button type="button" className="secondary" onClick={()=>onExplore('Catégories')}>{t('Toutes les catégories')} <ArrowUpRight size={17} aria-hidden="true"/></button></div><QuizDimensionBars values={m.categories} name={id=>names.get(id)??id} limit={5}/></section>
  </div>;
}

function RecentProgress({timeline,onExplore}) {
  const {t}=useLocale(),[metric,setMetric]=useState('successRate'),[selected,setSelected]=useState(null);
  const rows=timeline.filter(row=>row[metric]!=null).slice(-14),maximum=metric==='successRate'?1:Math.max(1,...rows.map(row=>Math.abs(row[metric])));
  const active=rows.find(row=>row.day===selected)??rows.at(-1);
  const display=value=>metric==='successRate'?rate(value):`${number(value)} pts`;
  return <section className="quiz-insight-panel"><div className="quiz-insight-heading"><h2>{t('Ta progression')}</h2><TrendingUp size={22} aria-hidden="true"/></div><div className="quiz-insight-switch" role="group" aria-label={t('Mesure de progression')}>{[['successRate','Réussite'],['meanScore','Score moyen']].map(([key,label])=><button type="button" key={key} aria-pressed={metric===key} onClick={()=>{setMetric(key);setSelected(null);}}>{t(label)}</button>)}</div>
    {rows.length?<><div className="quiz-insight-scale"><span>{display(maximum)}</span><small>{t('Derniers jours joués')}</small></div><div className="quiz-insight-trend" aria-label={t('Progression par jour')}>{rows.map(row=><button type="button" key={row.day} aria-label={`${row.day} · ${display(row[metric])}`} aria-pressed={active?.day===row.day} onClick={()=>setSelected(row.day)} onFocus={()=>setSelected(row.day)} onMouseEnter={()=>setSelected(row.day)}><span className="quiz-insight-trend-track"><span style={{height:`${Math.abs(row[metric])/maximum*100}%`}} data-quiz-negative={row[metric]<0}/></span><small>{row.day.slice(8)}</small></button>)}</div><p className="quiz-insight-selection" role="status">{active?.day} · <strong>{display(active?.[metric])}</strong> · {number(active?.games)} {t('parties')}</p>{metric==='meanScore'&&rows.some(row=>row.meanScore<0)&&<small>{t('Les barres rouges indiquent un score négatif.')}</small>}</>:<p className="quiz-insight-chart-empty">{t('Les prochaines parties dessineront ta progression.')}</p>}
    <button type="button" className="quiz-insight-text-button" onClick={onExplore}>{t('Explorer l’évolution')} <ArrowUpRight size={16} aria-hidden="true"/></button>
  </section>;
}

export function QuizDimensionBars({values={},name,limit,sort='questions'}) {
  const {t}=useLocale(),[selected,setSelected]=useState(null);
  const rows=Object.entries(values).map(([id,row])=>({id,...row,rate:row.questions?row.correct/row.questions:null})).sort((a,b)=>(b[sort]??0)-(a[sort]??0)).slice(0,limit);
  const active=rows.find(row=>row.id===selected)??rows[0];
  if(!rows.length)return <p className="quiz-insight-chart-empty">{t('Aucune donnée sur cette période.')}</p>;
  return <div className="quiz-insight-dimensions"><div className="quiz-insight-bar-scale" aria-hidden="true"><span>{t('Taux de réussite')}</span><span>0 — 100 %</span></div><ul className="quiz-insight-bars">{rows.map(row=><li key={row.id}><button type="button" aria-pressed={active?.id===row.id} aria-label={`${name(row.id)} · ${rate(row.rate)} · ${row.questions} ${t('questions')}`} onClick={()=>setSelected(row.id)} onFocus={()=>setSelected(row.id)}><span className="quiz-insight-bar-label">{name(row.id)}<small>{number(row.questions)} {t('questions')}</small></span><span className="quiz-insight-bar-track" aria-hidden="true"><span style={{width:`${clamp(row.rate)*100}%`}}/></span><strong>{rate(row.rate)}</strong></button></li>)}</ul><div className="quiz-insight-selection" role="status"><strong>{name(active.id)}</strong><span>{number(active.correct)} / {number(active.questions)} {t('réponses correctes')} · {number(active.points)} {t('points obtenus')}</span></div></div>;
}

export function QuizRecordHighlights({metrics:m}) {
  const {t}=useLocale();
  const rows=[['Meilleur score',number(m.maxScore),Trophy,'points'],['Meilleure série',number(m.bestStreak),Flame,'réponses correctes'],['Réponse correcte la plus rapide',m.fastestMs==null?'—':number(m.fastestMs/1000),Timer,'secondes'],['Meilleure remontée',number(m.comeback),TrendingUp,'places gagnées'],['Plus grande série de victoires',number(m.bestWinStreak),Medal,'victoires'],['Plus grand nombre d’attaques subies',number(m.mostAttacks),Swords,'attaques']];
  return <div className="quiz-insight-records">{rows.map(([label,value,Icon,unit])=><article key={label}><Icon size={30} aria-hidden="true"/><h2>{t(label)}</h2><strong>{value}</strong><span>{t(unit)}</span></article>)}</div>;
}
