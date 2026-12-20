import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
// Supply only the browser asset URL boundary; exercise the real audio engine.
const sourceUrl=new URL('../src/features/quiz/presentation/audio-engine.js',import.meta.url);
let source=await fs.readFile(sourceUrl,'utf8');
source=source.replace('import { quizAssetUrl } from "./preload.js";', 'const quizAssetUrl = path => path;');
source=source.replace(/from "(\.[^"]+)"/g,(_,relative)=>`from "${new URL(relative,sourceUrl).href}"`);
const {createQuizAudio}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('mute silences HTML announcements before AudioContext unlock and cancels speech',()=>{
 const media=[];let cancelled=0,spoken=0;
 globalThis.document={hidden:false};globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 globalThis.window={speechSynthesis:{cancel(){cancelled++;},speak(){spoken++;}},Audio:class{constructor(){media.push(this);}play(){return Promise.resolve();}pause(){}removeAttribute(){}load(){}}};
 let prefs={muted:false,master:.7,announcer:.6,speech:true};
 const audio=createQuizAudio(()=>prefs,{'voice-intro':'/api/media/local.ogg'});
 try{
  audio.announce('Start','intro');assert.equal(media.length,1);assert(media[0].volume>0);
  prefs={...prefs,muted:true};audio.sync();assert.equal(media[0].volume,0);assert(cancelled>0);
  audio.announce('Muted','intro');assert.equal(media.length,1);
  prefs={...prefs,muted:false};audio.announce('Speech','answer');assert.equal(spoken,1);
  const before=cancelled;prefs={...prefs,master:0};audio.sync();assert(cancelled>before);assert.equal(media[0].volume,0);
  prefs={...prefs,master:.7,speech:false};audio.sync();assert.equal(media[0].volume,0);
 }finally{audio.close();delete globalThis.window;delete globalThis.document;delete globalThis.SpeechSynthesisUtterance;}
});
