import { useEffect, useRef, useState } from 'react';
import { Plus, Save, RotateCcw, Search, CheckCircle2, CircleDashed, Archive, ChevronRight } from 'lucide-react';
import { Dialog } from '../../components/common/Dialog.jsx';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import './quiz-catalogue-workspace.css';

export function QuizCatalogueWorkspace({title,intro,className='',catalogue,selected,onSelect,art,summary,createLabel,onCreate,saveLabel,onSave,onReload,busy,dirty,error,notice,limit,settings,children,footer}) {
  const {t}=useLocale(),[search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[discard,setDiscard]=useState(false),editor=useRef(null);
  const items=catalogue?.items??[],active=items.filter(item=>item.enabled&&!item.archived).length;
  const rows=items.filter(item=>`${item.name} ${item.description??''} ${item.id}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())&&(filter==='all'||filter==='active'&&item.enabled&&!item.archived||filter==='inactive'&&!item.enabled&&!item.archived||filter==='archived'&&item.archived));
  useEffect(()=>{if(!dirty)return;const warn=event=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
  function choose(id){onSelect(id);if(window.matchMedia('(max-width:850px)').matches)requestAnimationFrame(()=>editor.current?.scrollIntoView({block:'start',behavior:'instant'}));}
  return <section className={`card quiz-surface quiz-catalogue-workspace ${className}`}>
    <header className="quiz-catalogue-heading"><div><h2>{t(title)}</h2><p>{t(intro)}</p></div><div className="quiz-catalogue-counts"><span><CheckCircle2 size={17}/>{active} {t('actives')}</span><span><CircleDashed size={17}/>{items.length-active} {t('hors diffusion')}</span></div></header>
    {error&&<p role="alert" className="quiz-catalogue-message">{t(error)}</p>}{notice&&<p role="status" className="quiz-catalogue-message">{t(notice)}</p>}
    {!catalogue&&!error&&<p role="status">{t('Chargement…')}</p>}
    {catalogue?<><div className="quiz-catalogue-toolbar"><button type="button" disabled={busy||items.length>=limit} onClick={()=>{setSearch('');setFilter('all');onCreate();if(window.matchMedia('(max-width:850px)').matches)requestAnimationFrame(()=>editor.current?.scrollIntoView({block:'start'}));}}><Plus size={18}/>{t(createLabel)}</button><button type="button" disabled={busy||!dirty} onClick={onSave}><Save size={18}/>{t(busy?'Enregistrement…':saveLabel)}</button><button type="button" className="secondary" disabled={busy} onClick={()=>dirty?setDiscard(true):onReload()}><RotateCcw size={17}/>{t('Recharger')}</button><span role="status">{t(dirty?'Modifications non enregistrées':'Catalogue à jour')}</span></div>
      <p className="quiz-catalogue-help">{t('Les modifications restent en brouillon jusqu’à l’enregistrement du catalogue.')}</p>
      {settings}
      <div className="quiz-catalogue-layout"><aside className="quiz-catalogue-browser"><label className="quiz-catalogue-search"><Search size={18} aria-hidden="true"/><span>{t('Rechercher dans le catalogue')}</span><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder={t('Nom ou description')}/></label><label>{t('État du catalogue')}<select aria-label={t("État du catalogue")} value={filter} onChange={event=>setFilter(event.target.value)}>{[['all','Tout'],['active','Actives'],['inactive','Désactivées'],...(items.some(item=>item.archived)?[['archived','Archivées']]:[])].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}</select></label><small>{rows.length} / {items.length} {t('éléments affichés')}</small>
        <nav aria-label={t(title==='Distinctions'?'Catalogue des distinctions':'Catalogue des réactions')}>{rows.map(item=><button type="button" className="quiz-catalogue-item" key={item.id} aria-label={item.name} aria-current={selected===item.id?'true':undefined} disabled={busy} onClick={()=>choose(item.id)}>{art(item)}<span className="quiz-catalogue-item-copy"><strong>{item.name}</strong><small>{summary(item)}</small><span className="quiz-catalogue-state" data-quiz-state={item.archived?'archived':item.enabled?'active':'inactive'}>{item.archived?<Archive size={12}/>:item.enabled?<CheckCircle2 size={12}/>:<CircleDashed size={12}/>} {t(item.archived?'Archivée':item.enabled?'Active':'Désactivée')}</span></span><ChevronRight size={16} aria-hidden="true"/></button>)}</nav>
        {!rows.length&&<p>{t('Aucun résultat. Modifie la recherche ou crée un élément.')}</p>}
      </aside><div className="quiz-catalogue-detail" ref={editor}>{!selected&&<p>{t('Choisis un élément dans le catalogue ou crée le premier.')}</p>}{children}{selected&&<div className="quiz-catalogue-toolbar"><button type="button" disabled={busy||!dirty} onClick={onSave}><Save size={18}/>{t('Enregistrer les modifications')}</button><span>{t(dirty?'Modifications non enregistrées':'Catalogue à jour')}</span></div>}</div></div>{footer}
    </>:error&&<button type="button" onClick={onReload}>{t('Réessayer')}</button>}
    {discard&&<Dialog title={t('Abandonner les modifications ?')} onClose={()=>setDiscard(false)}><p>{t('Le rechargement remplacera les modifications non enregistrées de ce catalogue.')}</p><div className="actions"><button type="button" className="secondary" onClick={()=>setDiscard(false)}>{t('Continuer à modifier')}</button><button type="button" onClick={()=>{setDiscard(false);onReload();}}>{t('Abandonner et recharger')}</button></div></Dialog>}
  </section>;
}

export function QuizCataloguePreview({children,description}) {
  const {t}=useLocale();
  return <section className="quiz-catalogue-preview" aria-label={t('Aperçu en direct')}><span className="quiz-catalogue-kicker">{t('Aperçu en direct')}</span>{children}{description&&<p>{description}</p>}</section>;
}
