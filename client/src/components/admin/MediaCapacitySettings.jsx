import {useEffect,useState} from 'react';
import {ImagePlus} from 'lucide-react';
import {api} from '../../api.js';
import {useLocale} from '../../locales/LocaleProvider.jsx';

export function MediaCapacitySettings({draft,update,saving}) {
  const {t}=useLocale(),[usage,setUsage]=useState(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  useEffect(()=>{
    if(saving)return;
    let active=true;
    api('/api/admin/media/limits',{deduplicate:false,background:true}).then(data=>{if(active){setUsage(data.storage);setError('');}}).catch(failure=>{if(active)setError(failure.message);});
    return()=>{active=false;};
  },[saving,refresh]);
  const fields=[['mediaUploadMaxMb','Poids maximal par image (Mo)',20,3],['mediaStorageMaxMb','Plafond total de la médiathèque (Mo)',1048576,2048],['mediaMaxFiles','Nombre maximal de fichiers',1000000,10000]];
  const exceeds=usage&&(usage.usedBytes>(draft.mediaStorageMaxMb??2048)*1048576||usage.files>(draft.mediaMaxFiles??10000));
  return <section className="casino-settings-panel settings-group media-capacity-settings" aria-label={t('Capacité de la médiathèque')}>
    <div className="settings-group-heading"><ImagePlus/><div><h3>{t('Médiathèque')}</h3><p>{t('La limite s’applique aux nouveaux imports, GIF animés compris. Les images existantes sont conservées.')}</p></div></div>
    <div className="settings-field-grid">{fields.map(([key,label,max,fallback])=><label key={key}>{t(label)}<input aria-label={t(label)} type="number" min={1} max={max} step={1} required disabled={saving} value={draft[key]??fallback} onChange={event=>update(key,Number(event.target.value))}/></label>)}</div>
    <p>{t('Application immédiate après enregistrement. Les fichiers archivés restent comptabilisés.')}</p>
    {usage&&<p role="status">{t('Utilisation actuelle : {value0} Mo sur {value1} Mo · {value2} fichiers sur {value3}.',{value0:(usage.usedBytes/1048576).toFixed(2),value1:usage.maxBytes/1048576,value2:usage.files,value3:usage.maxFiles})}</p>}
    {exceeds&&<p role="status">{t('Ce plafond est inférieur à l’utilisation actuelle. Les nouveaux fichiers seront bloqués, sans suppression des fichiers existants.')}</p>}
    {error&&<p role="alert" className="error">{t(error)}</p>}
    <button type="button" className="secondary" disabled={saving} onClick={()=>setRefresh(value=>value+1)}>{t('Actualiser l’utilisation')}</button>
  </section>;
}
