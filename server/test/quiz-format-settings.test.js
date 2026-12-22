import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createQuizStore } from '../src/quiz/store.js';
import { normalizeQuizFormatDefinitions } from '../src/quiz/format-settings.js';
import { quizFormatDefinitions } from '../../client/src/features/quiz/format-definitions.js';

test('format labels validate fixed IDs and partial edits without changing other formats',()=>{
 const initial=normalizeQuizFormatDefinitions();assert.equal(Object.keys(initial).length,8);
 const next=normalizeQuizFormatDefinitions({locate:{name:' Exploration ',description:'Trouve le lieu',prompt:'Où sommes-nous ?'}},initial);
 assert.equal(next.locate.name,'Exploration');assert.deepEqual(next.qcm,initial.qcm);assert.notEqual(initial.locate.name,next.locate.name);
 for(const input of [null,[],{unknown:{name:'X'}},{qcm:null},{qcm:{name:''}},{qcm:{name:'x'.repeat(81)}},{qcm:{description:1}},{qcm:{prompt:'x'.repeat(2001)}},{qcm:{id:'other'}},{qcm:{constructor:'x'}}])assert.throws(()=>normalizeQuizFormatDefinitions(input),{status:400});
 const publicFormats=quizFormatDefinitions(next,{locate:60000});assert.equal(publicFormats.find(row=>row.id==='locate').durationMs,60000);
});
test('format settings persist after reopening and invalid duration changes are atomic',()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'ktga-format-settings-')),filename=path.join(folder,'quiz.sqlite');let store=createQuizStore(filename);
 try{
  const old=store.settings();store.updateSettings({formatDefinitions:{qcm:{name:'Choisis bien',prompt:'Trouve la réponse'}},rules:{durations:{qcm:55000}}},'admin');
  assert.equal(store.settings().rules.durations.locate,old.rules.durations.locate);
  assert.throws(()=>store.updateSettings({formatDefinitions:{qcm:{name:'Should not persist'}},rules:{durations:{qcm:0}}},'admin'),{status:400});
  assert.equal(store.settings().formatDefinitions.qcm.name,'Choisis bien');store.close();store=createQuizStore(filename);
  assert.equal(store.settings().formatDefinitions.qcm.prompt,'Trouve la réponse');assert.equal(store.settings().rules.durations.qcm,55000);
 }finally{store.close();fs.rmSync(folder,{recursive:true,force:true});}
});
