import { randomUUID } from 'node:crypto';
import { quizMatchMetrics } from './statistics-metrics.js';
import { quizFailure } from './ambiences.js';

export function attachQuizStatisticsMaintenance(db,transaction,audit,history){
  if(!db.prepare("SELECT 1 FROM quiz_migrations WHERE id='statistics-maintenance-v1'").get())transaction(()=>{
    db.exec(`CREATE TABLE quiz_statistics_jobs(id TEXT PRIMARY KEY,request_id TEXT NOT NULL UNIQUE,actor_id TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL);
      CREATE INDEX quiz_statistics_jobs_state ON quiz_statistics_jobs(state);
      CREATE TABLE quiz_statistics_job_days(job_id TEXT NOT NULL,user_id TEXT NOT NULL,day INTEGER NOT NULL,PRIMARY KEY(job_id,user_id,day));`);
    db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('statistics-maintenance-v1',Date.now());
  });
  const parse=row=>row?JSON.parse(row.data):null;
  const write=job=>db.prepare('UPDATE quiz_statistics_jobs SET state=?,data=? WHERE id=?').run(job.state,JSON.stringify(job),job.id);
  const latest=()=>parse(db.prepare('SELECT data FROM quiz_statistics_jobs ORDER BY rowid DESC LIMIT 1').get());
  function diagnose({cursor='',limit=25}={}){
    if(typeof cursor!=='string'||cursor.length>100||!Number.isSafeInteger(limit)||limit<1||limit>50)quizFailure('Pagination de diagnostic invalide.');
    const records=db.prepare('SELECT id,data FROM quiz_matches WHERE id>? ORDER BY id LIMIT ?').all(cursor,limit+1),issues=[];
    const add=(matchId,kind,playerId=null)=>{if(issues.length<200)issues.push({matchId,kind,playerId});};
    for(const row of records.slice(0,limit)){
      let snapshot;try{snapshot=JSON.parse(row.data);}catch{add(row.id,'invalid-archive');continue;}
      for(const player of snapshot.players??[]){
        if(player.id.startsWith('deleted-'))continue;
        const facts=parse(db.prepare('SELECT data FROM quiz_stat_matches WHERE match_id=? AND user_id=?').get(row.id,player.id));
        try{if(JSON.stringify(facts)!==JSON.stringify(quizMatchMetrics(snapshot,player)))add(row.id,'statistics-drift',player.id);}catch{add(row.id,'incomplete-archive',player.id);}
        if(!db.prepare('SELECT 1 FROM quiz_match_search WHERE match_id=? AND user_id=?').get(row.id,player.id))add(row.id,'missing-history-index',player.id);
        if(!db.prepare('SELECT 1 FROM quiz_match_members WHERE match_id=? AND user_id=?').get(row.id,player.id))add(row.id,'missing-member',player.id);
      }
      for(const record of snapshot.history??[])for(const result of record.results??[]){
        if(!Array.isArray(result.ledger)||!result.ledger.length)continue;
        if(Math.abs(result.ledger.reduce((sum,e)=>sum+e.amount,0)-result.delta)>1e-8||result.ledger.some(e=>Math.abs(e.after-e.before-e.amount)>1e-8))add(row.id,'score-ledger',result.playerId);
      }
    }
    const totals={matches:db.prepare('SELECT count(*) n FROM quiz_matches').get().n,events:db.prepare('SELECT count(*) n FROM quiz_match_events').get().n,
      facts:db.prepare('SELECT count(*) n FROM quiz_stat_matches').get().n,days:db.prepare('SELECT count(*) n FROM quiz_stat_days').get().n,
      pendingRewards:db.prepare("SELECT count(*) n FROM quiz_rewards WHERE state='pending'").get().n,pendingCosmetics:db.prepare("SELECT count(*) n FROM quiz_distinction_grants WHERE state='pending'").get().n,
      distinctions:db.prepare('SELECT count(*) n FROM quiz_distinction_earns').get().n};
    return{totals,issues,checked:Math.min(records.length,limit),cursor:records.length>limit?records[limit-1].id:null,job:latest(),
      operations:db.prepare("SELECT actor_id actor,type,target_id target,created_at at,data FROM quiz_events WHERE type LIKE 'statistics.%' OR type LIKE 'distinctions.%' ORDER BY created_at DESC LIMIT 50").all().map(row=>({...row,data:JSON.parse(row.data)}))};
  }
  function start(actor,requestId){
    if(typeof requestId!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(requestId))quizFailure('Identifiant de demande invalide.');
    return transaction(()=>{
      const previous=parse(db.prepare('SELECT data FROM quiz_statistics_jobs WHERE request_id=?').get(requestId));if(previous)return previous;
      const active=parse(db.prepare("SELECT data FROM quiz_statistics_jobs WHERE state IN ('matches','days') LIMIT 1").get());if(active)return active;
      const job={id:randomUUID(),actorId:actor,state:'matches',cursor:'',upperBound:db.prepare('SELECT max(id) id FROM quiz_matches').get().id??'',total:db.prepare('SELECT count(*) n FROM quiz_matches').get().n,processed:0,daysProcessed:0,version:0,startedAt:Date.now(),finishedAt:null};
      db.prepare('INSERT INTO quiz_statistics_jobs VALUES(?,?,?,?,?)').run(job.id,requestId,actor,job.state,JSON.stringify(job));audit(actor,'statistics.rebuild.started',job.id);return job;
    });
  }
  function step(id,version,actor){
    if(typeof id!=='string'||id.length>100||!Number.isSafeInteger(version)||version<0)quizFailure('Lot de reconstruction invalide.');
    return transaction(()=>{
      const job=parse(db.prepare('SELECT data FROM quiz_statistics_jobs WHERE id=?').get(id));if(!job)quizFailure('Reconstruction introuvable.',404);
      // Repeated or concurrent requests return the committed checkpoint.
      if(version<job.version||job.state==='finished')return job;
      if(version!==job.version)quizFailure('La reconstruction a changé. Recharge son état.',409);
      if(job.state==='matches'){
        const batch=db.prepare('SELECT id,data FROM quiz_matches WHERE id>? AND id<=? ORDER BY id LIMIT 25').all(job.cursor,job.upperBound),days=new Map();
        for(const row of batch){const snapshot=JSON.parse(row.data);history.reindex(snapshot);history.statistics.index(snapshot,days);job.cursor=row.id;job.processed++;}
        for(const [user,day]of days.values())db.prepare('INSERT OR IGNORE INTO quiz_statistics_job_days VALUES(?,?,?)').run(job.id,user,day);
        if(batch.length<25)job.state='days';
      }else if(job.state==='days'){
        const batch=db.prepare('SELECT user_id,day FROM quiz_statistics_job_days WHERE job_id=? ORDER BY user_id,day LIMIT 25').all(job.id);
        history.statistics.rebuildDays(batch.map(row=>[row.user_id,row.day]));
        for(const row of batch)db.prepare('DELETE FROM quiz_statistics_job_days WHERE job_id=? AND user_id=? AND day=?').run(job.id,row.user_id,row.day);
        job.daysProcessed+=batch.length;if(batch.length<25){job.state='finished';job.finishedAt=Date.now();audit(actor,'statistics.rebuild.finished',job.id,{processed:job.processed,days:job.daysProcessed});}
      }
      job.version++;write(job);return job;
    });
  }
  return{diagnose,start,step,latest,deleteUser(id){db.prepare("UPDATE quiz_statistics_jobs SET actor_id='deleted-user',data=json_set(data,'$.actorId','deleted-user') WHERE actor_id=?").run(id);db.prepare('DELETE FROM quiz_statistics_job_days WHERE user_id=?').run(id);}};
}
