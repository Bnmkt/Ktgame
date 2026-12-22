import { useEffect, useSyncExternalStore } from "react";
import { api } from "../../api.js";
import { quizFormatDefinitions } from "./format-definitions.js";

const defaults=quizFormatDefinitions(),listeners=new Set();
let current=defaults,inFlight=null,loadedAt=0,revision=0;
function emit(){for(const listener of listeners)listener();}
export function updateQuizFormats(definitions,durations) {
  revision++;current=quizFormatDefinitions(definitions,durations);loadedAt=Date.now();emit();
}
async function refresh(){
  if(inFlight || Date.now()-loadedAt<30000)return;
  const started=revision;
  inFlight=api("/api/quiz/formats",{background:true,deduplicate:false}).then(rows=>{if(started===revision){current=rows;loadedAt=Date.now();emit();}}).catch(()=>{}).finally(()=>{inFlight=null;});
  return inFlight;
}
function subscribe(listener){
  listeners.add(listener);
  if(listeners.size===1){refresh();window.addEventListener("focus",refresh);}
  return ()=>{listeners.delete(listener);if(!listeners.size)window.removeEventListener("focus",refresh);};
}
export function useQuizFormats(){
  const formats=useSyncExternalStore(subscribe,()=>current,()=>defaults);
  useEffect(()=>{refresh();},[]);
  return formats;
}
