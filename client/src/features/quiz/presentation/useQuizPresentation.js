import { audioSettings, updateAudioSettings, audioDefaults } from "../../../utils/audio-settings.js";
import { useEffect, useRef, useState } from "react";
import { quizScene } from "./scene-machine.js";
import { readQuizPreferences, saveQuizPreferences, quizPreferenceDefaults } from "./preferences.js";
import { createQuizAudio } from "./audio-engine.js";
import { preloadQuizAssets } from "./preload.js";
import { quizAnnouncements } from "./audio-cues.js";
export function useQuizPresentation(room, now) {
  const [preferences, setPreferences] = useState(() => { const p=readQuizPreferences(),mix=audioSettings();return {...p,muted:p.muted||mix.muted||mix.master===0||p.master===0}; }), ref = useRef(preferences), engine = useRef(null), previous = useRef("");
  ref.current = preferences;
  const scene = quizScene(room, now);
  const assetKey = JSON.stringify([room?.presentation?.assets ?? {}, room?.presentation?.audio ?? {}]);
  useEffect(() => {
    const audio = createQuizAudio(() => ref.current, room?.presentation?.assets, room?.presentation?.audio); engine.current = audio;
    const unlock = () => audio.unlock();
    const hover = event => { if (event.target.closest?.(".quiz-stage button")) audio.cue("hover"); };
    const click = event => { if (event.target.closest?.(".quiz-stage button")) audio.cue("click"); };
    window.addEventListener("pointerover", hover); window.addEventListener("click", click);
    window.addEventListener("pointerdown", unlock); window.addEventListener("keydown", unlock);
    const cleanup = preloadQuizAssets(room?.presentation?.assets);
    return () => { window.removeEventListener("pointerover", hover); window.removeEventListener("click", click); window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); audio.close(); cleanup(); };
  }, [room?.id, assetKey]);
  useEffect(() => { if (previous.current === scene.key + scene.step) return; previous.current = scene.key + scene.step; engine.current?.scene(scene.step === "players" ? "players" : scene.id); if (room?.presentation?.announcements !== false && (!scene.start || now - scene.start < 1000 || scene.step)) { const variants = quizAnnouncements[scene.step ?? scene.id]; engine.current?.announce(variants?.[(room?.round ?? 0) % variants.length] ?? scene.label, scene.step === "players" ? "players" : scene.id); } }, [scene.key, scene.id, scene.label, scene.step, room?.presentation?.announcements]);
  const seconds = room?.session?.phase === "answer" ? Math.ceil(((room.session.me?.deadline ?? room.session.until) - now) / 1000) : 0;
  useEffect(() => { if (seconds > 0 && seconds <= 5) engine.current?.cue("tick", `${room?.session?.id}:${seconds}`); }, [seconds, room?.session?.id]);
  const end = room?.session?.me?.deadline ?? room?.session?.until, fraction = end > room?.session?.startedAt ? (end - now) / (end - room.session.startedAt) : 1;
  useEffect(() => { engine.current?.tension(fraction <= .25 ? 2 : fraction <= .5 ? 1 : 0); }, [fraction <= .25, fraction <= .5]);
  useEffect(() => { const result = room?.session?.me?.result; if (scene.id === "correction" && result && now - scene.start < 1000) engine.current?.cue(result.accuracy > 0 ? "correct" : "incorrect", `${room.session.id}:result`); }, [scene.key]);
  const power = room?.session?.me?.play;
  useEffect(() => { if (power && now - power.confirmedAt < 1000) engine.current?.cue(power.powerId, `${room.session.id}:${power.powerId}`); }, [power?.confirmedAt, power?.powerId]);
  const leader = [...(room?.players ?? [])].sort((a,b) => b.score - a.score)[0]?.id;
  const previousLeader = useRef(null);
  useEffect(() => {
    if (previousLeader.current && previousLeader.current !== leader && scene.id === "correction") {
      engine.current?.cue("leader", `${room?.session?.id}:leader`);
      if (room?.presentation?.announcements !== false) engine.current?.announce("Nous avons un nouveau leader !", "leader");
    }
    previousLeader.current = leader;
  }, [leader, scene.id]);
  const points = room?.session?.me?.result?.delta;
  useEffect(() => { if (points > 0 && scene.id === "correction") engine.current?.cue("points", `${room?.session?.id}:points`); }, [scene.id, points]);
  useEffect(()=>{
    if(ref.current.muted && !audioSettings().muted) updateAudioSettings({muted:true});
    const sync=()=>{const p=readQuizPreferences(),mix=audioSettings();const next={...p,muted:mix.muted||mix.master===0};ref.current=next;saveQuizPreferences(next);setPreferences(next);engine.current?.sync();};
    window.addEventListener("ktga-sounds-updated",sync);window.addEventListener("storage",sync);
    return()=>{window.removeEventListener("ktga-sounds-updated",sync);window.removeEventListener("storage",sync);};
  },[]);
  function update(patch) {
    const next={...ref.current,...patch,...(patch.muted===false&&ref.current.master===0?{master:quizPreferenceDefaults.master}:{})};ref.current=next;saveQuizPreferences(next);setPreferences(next);engine.current?.sync();
    if(Object.hasOwn(patch,"muted")){const mix=audioSettings();updateAudioSettings({muted:patch.muted,...(!patch.muted&&mix.master===0?{master:audioDefaults.master}:{})});}
  }
  useEffect(() => { engine.current?.sync(); }, [preferences]);
  return { scene, preferences, update, reactionCue: (...args) => engine.current?.reaction(...args), cue: (...args) => engine.current?.cue(...args) };
}
