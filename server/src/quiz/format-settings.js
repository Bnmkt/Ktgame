import { defaultQuizFormatDefinitions } from "../../../client/src/features/quiz/format-definitions.js";

export function normalizeQuizFormatDefinitions(input={},previous=defaultQuizFormatDefinitions) {
  const fail=()=>{throw Object.assign(new Error("Réglages de format invalides."),{status:400});};
  if(!input || typeof input!=="object" || Array.isArray(input))fail();
  const next=structuredClone(defaultQuizFormatDefinitions);
  for(const id of Object.keys(next))Object.assign(next[id],previous[id]);
  for(const [id,patch] of Object.entries(input)) {
    if(!Object.hasOwn(next,id) || !patch || typeof patch!=="object" || Array.isArray(patch))fail();
    for(const [key,value] of Object.entries(patch)) {
      const limits={name:80,description:400,prompt:2000};
      if(!Object.hasOwn(limits,key))fail();
      const max=limits[key];
      if(!max || typeof value!=="string" || value.length>max || (key==="name"&&!value.trim()))fail();
      next[id][key]=value.trim();
    }
  }
  return next;
}
