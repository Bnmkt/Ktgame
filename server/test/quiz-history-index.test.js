import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { performance } from 'node:perf_hooks';
import { migrateQuizHistory } from '../src/quiz/migrations.js';
import { createQuizHistoryIndex, quizHistoryFilters } from '../src/quiz/history-index.js';

function fixture() {
  const db=new DatabaseSync(':memory:');migrateQuizHistory(db);const index=createQuizHistoryIndex(db);
  const save=snapshot=>{
    db.prepare('INSERT INTO quiz_matches VALUES(?,?,?,?,?,?,?,?,?)').run(snapshot.id,'room','CODE',0,snapshot.finishedAt,snapshot.status,snapshot.visibility,snapshot.dataVersion,JSON.stringify(snapshot));
    for(const player of snapshot.players)db.prepare('INSERT INTO quiz_match_members VALUES(?,?,?,?)').run(snapshot.id,player.id,snapshot.finishedAt,JSON.stringify(player));
    index.index(snapshot);
  };
  return {db,index,save};
}
function report(id,time) {
  return {id,startedAt:time-10000,finishedAt:time,status:'finished',visibility:'private',dataVersion:1,activeDurationMs:10000,options:{rounds:1},ambience:{id:'quiet',name:'Quiet'},
    players:[{id:'one',pseudo:'One',score:10},{id:'two',pseudo:'Two',score:0}],ranking:[{id:'one',rank:1,winner:true},{id:'two',rank:2,winner:false}],
    history:[{round:1,question:{id:'q',categoryId:'main',subcategoryIds:['child'],difficulty:'easy',format:'free'},results:[{playerId:'one',participated:true,answer:{text:'Answer'},accuracy:1,delta:10},{playerId:'two',participated:true,answer:null,accuracy:0,delta:0}]}],awards:{one:{xp:20,tokens:5}},summaries:[]};
}
test('history pagination is stable, filtered server-side and never returns answer snapshots in list rows',()=>{
  const f=fixture();try {
    for(let i=0;i<45;i++)f.save(report(`m${String(i).padStart(3,'0')}`,Date.UTC(2026,11,17)+i));
    const first=f.index.list('one',quizHistoryFilters()),second=f.index.list('one',quizHistoryFilters({page:'2'}));
    assert.equal(first.total,45);assert.equal(first.items.length,20);assert.equal(first.items[0].id,'m044');
    assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,40);
    assert.equal(first.items[0].history,undefined);assert.equal(first.items[0].successRate,1);
    for(const filter of [{outcome:'win'},{category:'child'},{format:'free',difficulty:'easy',category:'main'},{participant:'two'},{ambience:'quiet'},{from:'2026-12-17',to:'2026-12-17'},{visibility:'private'}])assert.equal(f.index.list('one',quizHistoryFilters(filter)).total,45);
    for(const filter of [{outcome:'loss'},{category:'missing'},{difficulty:'hard'},{participant:'outsider'},{from:'2026-12-18'}])assert.equal(f.index.list('one',quizHistoryFilters(filter)).total,0);
    assert.equal(f.index.list('outsider',quizHistoryFilters()).total,0);
    assert.equal(f.index.choices('one').participants.length,1);
  }finally{f.db.close();}
});
test('incomplete historical results remain unknown and migration does not create rewards',()=>{
  const f=fixture();try{
    const old=report('old',1000);old.dataVersion=0;old.activeDurationMs=null;delete old.history[0].results[0].participated;old.awards={};f.save(old);
    const row=f.index.list('one',quizHistoryFilters()).items[0];
    for(const key of ['correct','questions','successRate','bestStreak','xp','tokens','activeDurationMs'])assert.equal(row[key],null,key);
    assert(row.incomplete);assert.equal(row.score,10);
    createQuizHistoryIndex(f.db);assert.equal(f.index.list('one',quizHistoryFilters()).total,1);
  }finally{f.db.close();}
});
test('history filters reject invalid dates, arrays, bounds and injection stays a literal',()=>{
  for(const input of [{from:'2026-02-31'},{from:'2026-12-20',to:'2026-12-01'},{page:'0'},{page:'1.5'},{limit:'51'},{outcome:'other'},{participant:['one']}])assert.throws(()=>quizHistoryFilters(input),error=>error.status===400);
  const f=fixture();try{f.save(report('one',1000));assert.equal(f.index.list('one',quizHistoryFilters({category:"' OR 1=1 --"})).total,0);}finally{f.db.close();}
});
test('history indexes paginate a substantial archive without loading all question snapshots',()=>{
  const f=fixture();try{
    f.db.exec('BEGIN');for(let i=0;i<3000;i++)f.save(report(`m${i}`,i));f.db.exec('COMMIT');
    const start=performance.now();
    const result=f.index.list('one',quizHistoryFilters({page:'100',category:'child',limit:'20'}));
    assert.equal(result.total,3000);assert.equal(result.items.length,20);assert(performance.now()-start<2000);
    const plan=f.db.prepare('EXPLAIN QUERY PLAN SELECT data FROM quiz_match_search WHERE user_id=? ORDER BY finished_at DESC,match_id DESC LIMIT 20').all('one');
    assert(plan.some(row=>row.detail.includes('quiz_match_search_user')));
  }finally{f.db.close();}
});
