import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { migrateQuizHistory } from '../src/quiz/migrations.js';
import { createQuizStatisticsStore } from '../src/quiz/statistics-store.js';
import { emptyQuizStatistics,mergeQuizMetrics,publicQuizMetrics,quizMatchMetrics } from '../src/quiz/statistics-metrics.js';

const day=86400000;
function snapshot(id,visibility='public',players=['one','two'],at=day+1000){
  return {id,status:'finished',finishedAt:at,visibility,dataVersion:1,activeDurationMs:5000,
    players:players.map((id,i)=>({id,score:100-i*10,abandoned:false})),ranking:players.map((id,i)=>({id,rank:i+1,winner:i===0})),awards:{one:{xp:20}},
    history:[{sessionId:id+'-q',round:1,question:{id:'q',categoryId:'main',subcategoryIds:['child'],format:'boolean',difficulty:'easy'},rankingBefore:players.map((id,i)=>({id,rank:players.length-i})),rankingAfter:players.map((id,i)=>({id,rank:i+1})),powers:[],effects:{},
      results:players.map((playerId,i)=>({playerId,participated:true,answer:{value:true},accuracy:i?0.5:1,elapsedMs:1000+i*1000,delta:100-i*10,ledger:[]}))}]};
}
function fixture(){const db=new DatabaseSync(':memory:');migrateQuizHistory(db);const statistics=createQuizStatisticsStore(db);
 const save=report=>{db.prepare('INSERT INTO quiz_matches VALUES(?,?,?,?,?,?,?,?,?)').run(report.id,'room','CODE',0,report.finishedAt,report.status,report.visibility,1,JSON.stringify(report));for(const player of report.players)db.prepare('INSERT INTO quiz_match_members VALUES(?,?,?,?)').run(report.id,player.id,report.finishedAt,JSON.stringify(player));statistics.index(report);};
 return {db,statistics,save};}
test('global aggregates preserve exact weighted averages, median, categories, partial results and streak records',()=>{
 const a=quizMatchMetrics(snapshot('a'),{id:'one',score:100}),b=quizMatchMetrics(snapshot('b'),{id:'two',score:90});
 const combined=publicQuizMetrics(mergeQuizMetrics(mergeQuizMetrics(emptyQuizStatistics(),a),b));
 assert.equal(combined.questions,2);assert.equal(combined.correct,1);assert.equal(combined.partial,1);assert.equal(combined.medianMs,1500);assert.equal(combined.meanMs,1500);assert.equal(combined.successRate,.5);
 assert.equal(combined.categories.child.questions,2);assert.equal(combined.categories.main.correct,1);assert.equal(combined.comeback,1);
 assert.equal(combined.times,undefined);assert.equal(combined.categoryRecords.child.rate,1);assert.equal(combined.formatRecords.boolean.questions,1);
});
test('daily aggregates exclude private encounters except shared matches and remain idempotent on reindex',()=>{
 const f=fixture();try{
  f.save(snapshot('public'));f.save(snapshot('private','private',['one','three'],day+2000));f.save(snapshot('shared','friends',['one','two'],2*day+1000));
  assert.equal(f.statistics.get('one','one').games,3);
  assert.equal(f.statistics.get('one','stranger').games,1);
  assert.equal(f.statistics.get('one','two').games,2);assert.equal(f.statistics.get('one','two').opponents.two.bestWinStreak,2);
  assert.equal(f.statistics.get('one','three').games,2);
  assert.equal(f.statistics.get('one','two',{from:2*day,to:3*day-1}).games,1);
  f.statistics.index(snapshot('public'));assert.equal(f.statistics.get('one','one').games,3);
  assert.equal(f.statistics.compare('one','two','stranger').games,1);
  const duel=f.statistics.compare('one','two','two');assert.equal(duel.games,2);assert.equal(duel.firstWins,2);assert.equal(duel.bestWinStreak,2);assert.equal(duel.firstNormalizedPosition,2);assert.equal(duel.secondNormalizedPosition,0);
  assert.equal(f.statistics.get('one','stranger').opponents.three,undefined);
 }finally{f.db.close();}
});
test('statistics migration rebuilds existing archives without rewards and removes personal aggregates',()=>{
 const f=fixture();try{
  f.save(snapshot('old'));f.db.exec("DELETE FROM quiz_migrations WHERE id IN ('statistics-v1','statistics-metrics-v2'); DROP TABLE quiz_stat_matches; DROP TABLE quiz_stat_days;");
  const rebuilt=createQuizStatisticsStore(f.db);assert.equal(rebuilt.get('one','one').games,1);
  rebuilt.deleteUser('one');assert.equal(rebuilt.get('one','one').games,0);assert.equal(rebuilt.get('two','two').games,1);
  assert.equal(f.db.prepare("SELECT count(*) n FROM sqlite_master WHERE name='quiz_rewards'").get().n,0);
 }finally{f.db.close();}
});
