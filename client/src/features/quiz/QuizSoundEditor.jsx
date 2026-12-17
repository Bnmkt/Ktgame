import { useEffect, useRef, useState } from "react";
import { api } from "../../api.js";
import { quizSoundCatalog, quizSoundDefaults } from "./sound-catalog.js";
import { createQuizAudio } from "./presentation/audio-engine.js";
import { quizAnnouncements } from "./presentation/audio-cues.js";
import "./quiz-sounds.css";

export default function QuizSoundEditor() {
  const [data,setData] = useState(null), [group,setGroup] = useState("music"), [key,setKey] = useState("music-waiting"), [busy,setBusy] = useState(false), [error,setError] = useState(""), [message,setMessage] = useState(""), [playing,setPlaying] = useState(false);
  const engine = useRef(null);
  function stop() { engine.current?.close(); engine.current = null; setPlaying(false); }
  const load = () => api("/api/quiz/admin/sounds", { deduplicate:false }).then(setData).catch(failure => setError(failure.message));
  useEffect(() => { load(); return () => engine.current?.close(); }, []);
  const row = quizSoundCatalog.find(item => item.key === key), config = { ...quizSoundDefaults(key), ...data?.presentation.audio?.[key] }, source = data?.presentation.assets?.[key] || "";
  function patch(values) { stop(); setData(current => ({ ...current, presentation:{ ...current.presentation, audio:{ ...current.presentation.audio,[key]:{...config,...values} } } })); }
  function selectSource(value) { stop(); setData(current => ({ ...current,presentation:{ ...current.presentation,assets:{ ...current.presentation.assets,[key]:value },audio:{...current.presentation.audio,[key]:{...config,start:0,end:null}} } })); }
  async function save() {
    setBusy(true); setError(""); setMessage(""); stop();
    try { setData(await api("/api/quiz/admin/sounds", {method:"PUT",body:JSON.stringify({revision:data.presentation.audioRevision,assets:Object.fromEntries(quizSoundCatalog.map(item => [item.key,data.presentation.assets?.[item.key] || ""])),audio:data.presentation.audio})})); setMessage("Sons enregistrés pour les prochaines parties."); } catch(failure) { setError(failure.message); } finally {setBusy(false);}
  }
  async function upload(file) {
    if(!file) return; setBusy(true); setError(""); stop();
    try {
      const result = await api("/api/quiz/admin/presentation-media",{method:"POST",headers:{"Content-Type":file.type || (file.name.toLowerCase().endsWith(".mp3") ? "audio/mpeg" : file.name.toLowerCase().endsWith(".ogg") ? "audio/ogg" : "audio/wav"),"X-File-Name":encodeURIComponent(file.name)},body:file});
      const fresh = await api("/api/quiz/admin/sounds",{deduplicate:false});
      setData(current => ({ ...current,library:fresh.library,presentation:{...current.presentation,assets:{...current.presentation.assets,[key]:result.url},audio:{...current.presentation.audio,[key]:{...config,start:0,end:null}}} }));
      setMessage("Fichier importé. Enregistrez pour l’utiliser dans les prochaines parties.");
    }catch(failure){setError(failure.message);}finally{setBusy(false);}
  }
  function preview() {
    stop(); const audio = createQuizAudio(() => ({master:.7,music:1,effects:1,audience:1,announcer:1,speech:true,muted:false}),data.presentation.assets,{...data.presentation.audio,"music-quiz-preview-silence":{enabled:false}}); engine.current=audio; audio.unlock();
    if(row.group === "music") audio.scene(row.id); else { audio.scene("quiz-preview-silence"); if(row.group === "voice") audio.announce(quizAnnouncements[row.id]?.[0] || row.name,row.id); else audio.cue(row.id); }
    setPlaying(true);
  }
  return <section className="card quiz-surface quiz-sound-editor"><h2>Studio sonore KT Quiz</h2><p>Réglages appliqués aux nouvelles parties. Le volume choisi par les joueurs reste prioritaire.</p>{error && <p className="error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}{data && <>
    <div className="quiz-sound-toolbar"><label>Famille<select value={group} onChange={event => {stop();setGroup(event.target.value);setKey(quizSoundCatalog.find(item => item.group === event.target.value).key);}}>{[["music","Musiques"],["sound","Effets sonores"],["voice","Annonceur"]].map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label><label>Événement<select value={key} onChange={event => {stop();setKey(event.target.value);}}>{quizSoundCatalog.filter(item => item.group === group).map(item => <option key={item.key} value={item.key}>{item.name}</option>)}</select></label></div>
    <fieldset disabled={busy}><legend className="sr-only">Réglages du son</legend><label><input type="checkbox" checked={config.enabled} onChange={event => patch({enabled:event.target.checked})}/>Son activé</label><label>Source audio<select value={source} onChange={event => selectSource(event.target.value)}><option value="">{group === "voice" ? "Voix du navigateur" : "Son original synthétisé"}</option>{source && !data.library.some(item => item.url === source) && <option value={source}>Fichier déjà configuré</option>}{data.library.map(item => <option key={item.id} value={item.url}>{item.name} · {Math.round(item.bytes/1024)} Ko</option>)}</select></label><label>Importer un son<input aria-label="Importer un son" type="file" accept="audio/mpeg,audio/wav,audio/ogg,.mp3,.wav,.ogg" onChange={event => {upload(event.target.files?.[0]);event.target.value="";}}/></label><small>MP3, WAV ou OGG · 20 Mio maximum.</small>
    <label>Volume du son · {Math.round(config.volume*100)} %<input type="range" min="0" max="1" step="0.01" value={config.volume} onChange={event => patch({volume:Number(event.target.value)})}/></label>
    <div className="quiz-sound-toolbar"><label>Début (secondes)<input type="number" min="0" max="3600" step="0.01" disabled={!source} value={config.start} onChange={event => patch({start:Number(event.target.value)})}/></label><label>Fin (secondes, vide = fichier entier)<input type="number" min="0" max="3600" step="0.01" disabled={!source} value={config.end ?? ""} onChange={event => patch({end:event.target.value === "" ? null : Number(event.target.value)})}/></label></div><small>Le fichier original est conservé.</small>{group === "music" && <label><input type="checkbox" checked={config.loop} onChange={event => patch({loop:event.target.checked})}/>Lecture en boucle</label>}
    <div className="actions"><button type="button" disabled={!config.enabled} onClick={preview}>Écouter l’aperçu</button><button type="button" className="secondary" disabled={!playing} onClick={stop}>Arrêter l’aperçu</button><button type="button" className="secondary" onClick={() => {selectSource("");patch(quizSoundDefaults(key));}}>Réglages d’origine</button></div></fieldset><div className="actions"><button type="button" disabled={busy} onClick={save}>Enregistrer les sons</button><button type="button" className="secondary" disabled={busy} onClick={() => {stop();load();}}>Recharger les sons</button></div>
  </>}</section>;
}
