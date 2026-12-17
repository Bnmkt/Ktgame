import { lazy, Suspense, useEffect, useState } from 'react';
import { api, API_URL } from '../../api.js';
import { appPath } from '../../navigation/routes.js';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import './quiz-distinctions.css';

const HistoricalReport=lazy(()=>import('./QuizHistory.jsx').then(module=>({default:module.QuizHistoricalReport})));
const rarityNames={common:'Commune',rare:'Rare',epic:'Épique',legendary:'Légendaire'};
const categoryNames={performance:'Performances',questionable:'Performances discutables',powers:'Pouvoirs et interactions',rare:'Distinctions rares'};
export function QuizDistinctionMark({item,compact=false}){
  const {t,locale}=useLocale(),name=item.translations?.[locale]?.name||item.name;
  return <span className={`quiz-distinction-mark quiz-distinction-${item.rarity}`}>
    {item.mediaId?<img src={`${API_URL}/api/media/${item.mediaId}`} alt="" loading="lazy"/>:<span className="quiz-distinction-emblem" aria-hidden="true">✦</span>}
    <span><strong>{name}</strong>{!compact&&<small>{t(rarityNames[item.rarity])}</small>}</span>
  </span>;
}
export function QuizMatchDistinctions({room}){
  const {t}=useLocale(),rows=Object.entries(room.distinctions??{}).filter(([,items])=>items.length);
  if(!rows.length)return null;
  return <section className="quiz-match-distinctions" aria-label={t('Distinctions')}><h2>{t('Distinctions')}</h2>{rows.map(([id,items])=><article key={id}><h3>{room.players.find(player=>player.id===id)?.pseudo??t('Joueur supprimé')}</h3><ul>{items.map(item=><li key={item.id}><QuizDistinctionMark item={item}/></li>)}</ul></article>)}</section>;
}
export function QuizDistinctionCollection({playerId,userId,featuredOnly=false}){
  const {t,locale}=useLocale(),[data,setData]=useState(null),[error,setError]=useState(''),[revision,setRevision]=useState(0),[saving,setSaving]=useState(false),[selected,setSelected]=useState(null);
  const [filter,setFilter]=useState('all'),[rarity,setRarity]=useState(''),[category,setCategory]=useState(''),[sort,setSort]=useState('order');
  useEffect(()=>{let active=true;setData(null);setError('');api(`/api/quiz/statistics/${encodeURIComponent(playerId)}/distinctions`).then(result=>{if(active)setData(result);}).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[playerId,revision]);
  async function save(change){
    if(saving)return;
    const previous=data;setSaving(true);setError('');
    setData(current=>({...current,preferences:{...current.preferences,...change}}));
    try{const preferences=await api('/api/quiz/distinctions/preferences',{method:'PATCH',body:JSON.stringify(change)});setData(current=>({...current,preferences,items:current.items.map(item=>({...item,featured:preferences.featured.includes(item.id)}))}));if(Object.hasOwn(change,'neutralText'))setRevision(value=>value+1);}
    catch(failure){setData(previous);setError(failure.message);}finally{setSaving(false);}
  }
  const rows=(data?.items??[]).filter(item=>(!featuredOnly||item.featured&&item.count>0)&&(filter==='all'||filter==='earned'&&item.count>0||filter==='missing'&&item.count===0)&&(!rarity||item.rarity===rarity)&&(!category||item.category===category))
    .sort((a,b)=>sort==='count'?b.count-a.count:sort==='recent'?(b.lastAt??0)-(a.lastAt??0):a.order-b.order);
  if(featuredOnly&&data&&!rows.length)return null;
  return <section className="quiz-distinction-collection" aria-label={t(featuredOnly?'Distinctions mises en avant':'Collection des distinctions')}>
    <h2>{t(featuredOnly?'Distinctions mises en avant':'Collection des distinctions')}</h2>
    {error&&<p role="alert">{error}<button type="button" onClick={()=>setRevision(n=>n+1)}>{t('Réessayer')}</button></p>}{!data&&!error&&<p role="status">{t('Chargement…')}</p>}
    {data&&!featuredOnly&&<>
      {data.preferences&&<details><summary>{t('Préférences des distinctions')}</summary><label><input type="checkbox" checked={data.preferences.teasing} disabled={saving} onChange={event=>save({teasing:event.target.checked})}/>{t('Autoriser les distinctions moqueuses')}</label><label><input type="checkbox" checked={data.preferences.neutralText} disabled={saving} onChange={event=>save({neutralText:event.target.checked})}/>{t('Utiliser les noms neutres')}</label><p>{t('Le choix des distinctions moqueuses s’applique aux prochaines attributions.')}</p></details>}
      <div className="quiz-statistics-filters">{[
        ['Afficher',filter,setFilter,[['all','Toutes'],['earned','Obtenues'],['missing','Non obtenues']]],
        ['Rareté',rarity,setRarity,[['','Toutes'],...Object.entries(rarityNames)]],
        ['Catégorie',category,setCategory,[['','Toutes'],...Object.entries(categoryNames)]],
        ['Trier par',sort,setSort,[['order','Ordre du catalogue'],['count','Plus fréquentes'],['recent','Plus récentes']]]
      ].map(([label,value,set,options])=><label key={label}>{t(label)}<select aria-label={t(label)} value={value} onChange={event=>set(event.target.value)}>{options.map(([id,name])=><option key={id} value={id}>{t(name)}</option>)}</select></label>)}</div>
      {data.scope!=='own'&&<p>{t('Seules les parties publiques et celles auxquelles vous avez participé sont incluses.')}</p>}
      <p>{data.items.filter(item=>item.count>0).length} / {data.items.length} {t('distinctions obtenues')}</p>
    </>}
    {data&&<ul className="quiz-distinction-grid">{rows.map(item=><li key={item.id} className={item.count?'quiz-distinction-obtained':'quiz-distinction-unobtained'}>
      <QuizDistinctionMark item={item}/>{!featuredOnly&&<>
        <p>{item.translations?.[locale]?.description||t(item.description)}</p><p>{item.count} {t('obtentions')}</p>
        {item.count>0&&<small>{t('Première obtention')} : {new Date(item.firstAt).toLocaleDateString(locale)} · {t('Dernière obtention')} : {new Date(item.lastAt).toLocaleDateString(locale)}</small>}
        {item.condition&&<details><summary>{t('Conditions d’obtention')}</summary><p>{t('Questions minimales')} : {item.condition.minQuestions} · {t('Participants minimum')} : {item.condition.minPlayers}</p><ul>{item.condition.conditions.map((condition,index)=><li key={index}>{t(data.metrics?.[condition.metric]??condition.metric)} {{eq:'=',gte:'≥',lte:'≤',gt:'>',lt:'<'}[condition.op]} {condition.value}</li>)}</ul>{item.condition.ranking&&<p>{t(item.condition.ranking.mode==='max'?'Valeur maximale':'Valeur minimale')} : {t(data.metrics?.[item.condition.ranking.metric]??item.condition.ranking.metric)}</p>}<p>{t(item.condition.ties==='shared'?'Égalités : attribution partagée':'Égalités : aucune attribution')}</p></details>}
        {item.progress&&<p>{t('Progression vers la récompense')} : {Math.min(item.progress.value,item.progress.target)} / {item.progress.target}</p>}
        {item.matchId&&<button type="button" className="secondary" onClick={()=>setSelected(item.matchId)}>{t('Voir la partie')}</button>}
        {data.preferences&&item.count>0&&<button type="button" aria-pressed={item.featured} disabled={saving||!item.featured&&data.preferences.featured.length>=3} onClick={()=>save({featured:item.featured?data.preferences.featured.filter(id=>id!==item.id):[...data.preferences.featured,item.id]})}>{t(item.featured?'Retirer de la sélection':'Mettre en avant')}</button>}
      </>}</li>)}</ul>}
    {data&&!rows.length&&!featuredOnly&&<p>{t('Aucune distinction pour ces filtres.')}</p>}
    {featuredOnly&&<a href={appPath('quiz-stats',playerId)}>{t('Voir la collection')}</a>}
    {selected&&<Suspense fallback={<p role="status">{t('Chargement…')}</p>}><HistoricalReport matchId={selected} userId={userId} onClose={()=>setSelected(null)}/></Suspense>}
  </section>;
}
