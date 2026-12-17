import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createQuizStore } from '../src/quiz/store.js';
import { quizCan } from '../src/quiz/permissions.js';

function room(i,revision=0){return{id:'room',code:'FIXTURECODE',revision,ownerId:'one',matchId:`match-${String(i).padStart(3,'0')}`,status:'cancelled',createdAt:0,startedAt:1000,finishedAt:10000+i,options:{visibility:i%2?'private':'public'},receipts:{},summaries:[],ranking:[],players:[{id:'one',pseudo:'One',score:10},{id:'two',pseudo:'Two',score:0}],history:[{sessionId:`question-${i}`,round:1,dataVersion:1,correctedAt:10000+i,question:{id:'question',revision:1,format:'boolean',categoryId:'general',solution:{value:true}},effects:{},powers:[],results:[{playerId:'one',participated:true,accuracy:1,answer:{value:true},elapsedMs:1000,delta:10,ledger:[{amount:10,before:0,after:10}]},{playerId:'two',participated:true,accuracy:0,answer:null,delta:0,ledger:[]}]}]};}
test('maintenance repairs available aggregates in bounded resumable batches without distributing rewards',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-maintenance-')),file=path.join(dir,'quiz.sqlite');let store=createQuizStore(file);
  try{
    let revision=0;for(let i=0;i<60;i++)revision=store.saveRoom(room(i,revision)).revision;
    const rewards=store.pendingRewards(),grants=store.distinctions.pendingGrants(),original=store.historyStore.match('match-000');store.close();
    const db=new DatabaseSync(file);db.exec("DELETE FROM quiz_match_search WHERE match_id='match-000'; UPDATE quiz_stat_matches SET data=json_set(data,'$.games',999) WHERE match_id='match-000';");db.close();
    store=createQuizStore(file);let report=store.statisticsMaintenance.diagnose();assert.equal(report.checked,25);assert.equal(report.totals.matches,60);assert(report.cursor);assert(report.issues.some(r=>r.kind==='statistics-drift'));assert(report.issues.some(r=>r.kind==='missing-history-index'));
    let job=store.statisticsMaintenance.start('admin','request-maintenance');assert.equal(store.statisticsMaintenance.start('admin','request-maintenance').id,job.id);
    const first=store.statisticsMaintenance.step(job.id,job.version,'admin');assert.equal(first.processed,25);assert.deepEqual(store.statisticsMaintenance.step(job.id,0,'admin'),first);
    store.close();store=createQuizStore(file);job=store.statisticsMaintenance.latest();assert.equal(job.processed,25);
    for(let i=0;i<10&&job.state!=='finished';i++)job=store.statisticsMaintenance.step(job.id,job.version,'admin');
    assert.equal(job.state,'finished');assert.equal(job.processed,60);assert.equal(job.daysProcessed,2);
    assert.deepEqual(store.statisticsMaintenance.diagnose().issues,[]);assert.equal(store.historyStore.statistics.get('one','one').games,60);assert.equal(store.historyStore.statistics.get('one','stranger').games,30);
    assert.deepEqual(store.pendingRewards(),rewards);assert.deepEqual(store.distinctions.pendingGrants(),grants);assert.deepEqual(store.historyStore.match('match-000'),original);
    assert(store.statisticsMaintenance.diagnose().operations.some(row=>row.type==='statistics.rebuild.finished'));
    assert.throws(()=>store.statisticsMaintenance.step(job.id,NaN,'admin'));assert.throws(()=>store.statisticsMaintenance.diagnose({limit:5000}));assert.throws(()=>store.statisticsMaintenance.start('admin',''));
  }finally{store.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('new permissions can be delegated separately and rebuilding preserves deletion',()=>{
  const user={id:'staff',active:true};assert(quizCan(user,['analyst'],'statistics:manage'));assert(!quizCan(user,['analyst'],'distinctions:manage'));assert(quizCan(user,['distinctions'],'distinctions:manage'));assert(!quizCan(user,['distinctions'],'statistics:manage'));assert(!quizCan(user,['moderator'],'statistics:manage'));
  const store=createQuizStore(':memory:');try{
    store.saveRoom(room(0));store.deleteForUser('one');let job=store.statisticsMaintenance.start('admin','delete-check');while(job.state!=='finished')job=store.statisticsMaintenance.step(job.id,job.version,'admin');
    assert.equal(store.historyStore.statistics.get('one','one').games,0);assert.equal(store.historyStore.list('one',{page:1,limit:10}).total,0);
  }finally{store.close();}
});
