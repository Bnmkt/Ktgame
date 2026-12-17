import { emptyQuizStatistics, mergeQuizMetrics, publicQuizMetrics, quizMatchMetrics } from './statistics-metrics.js';

const dayMs=86400000;
export function createQuizStatisticsStore(db) {
  let generation=0;const cache=new Map();
  function rebuildDay(userId,day) {
    db.prepare('DELETE FROM quiz_stat_days WHERE user_id=? AND day=?').run(userId,day);
    const rows=db.prepare('SELECT visibility,data FROM quiz_stat_matches WHERE user_id=? AND finished_at>=? AND finished_at<? ORDER BY finished_at,match_id').all(userId,day*dayMs,(day+1)*dayMs);
    if(!rows.length)return;
    const all=emptyQuizStatistics(),shared=emptyQuizStatistics();
    for(const row of rows){const data=JSON.parse(row.data);mergeQuizMetrics(all,data);if(row.visibility==='public')mergeQuizMetrics(shared,data);}
    for(const [scope,value]of [['all',all],['public',shared]])if(value.games)db.prepare('INSERT INTO quiz_stat_days VALUES(?,?,?,?)').run(userId,day,scope,JSON.stringify(value));
  }
  function index(snapshot, pendingDays = null) {
    const affected=db.prepare('SELECT user_id,finished_at FROM quiz_stat_matches WHERE match_id=?').all(snapshot.id);
    db.prepare('DELETE FROM quiz_stat_matches WHERE match_id=?').run(snapshot.id);
    for(const player of snapshot.players.filter(row=>!row.id.startsWith('deleted-'))){
      const metrics=quizMatchMetrics(snapshot,player);
      db.prepare('INSERT INTO quiz_stat_matches VALUES(?,?,?,?,?)').run(snapshot.id,player.id,snapshot.finishedAt,snapshot.visibility,JSON.stringify(metrics));
      affected.push({user_id:player.id,finished_at:snapshot.finishedAt});
    }
    const days=new Map(affected.map(row=>[`${row.user_id}:${Math.floor(row.finished_at/dayMs)}`,[row.user_id,Math.floor(row.finished_at/dayMs)]]));
    for(const [key,pair]of days)if(pendingDays)pendingDays.set(key,pair);else rebuildDay(...pair);
    generation++;cache.clear();
  }
  if(!db.prepare("SELECT 1 FROM quiz_migrations WHERE id='statistics-v1'").get()){
    db.exec('BEGIN IMMEDIATE');
    try{
      db.exec(`CREATE TABLE quiz_stat_matches(match_id TEXT NOT NULL REFERENCES quiz_matches(id) ON DELETE CASCADE,user_id TEXT NOT NULL,finished_at INTEGER NOT NULL,visibility TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(match_id,user_id));
        CREATE INDEX quiz_stat_matches_user ON quiz_stat_matches(user_id,finished_at,match_id);
        CREATE TABLE quiz_stat_days(user_id TEXT NOT NULL,day INTEGER NOT NULL,scope TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(user_id,scope,day));`);
      const pendingDays=new Map();let cursor='';
      while(true){
        const batch=db.prepare('SELECT id,data FROM quiz_matches WHERE id>? ORDER BY id LIMIT 100').all(cursor);
        if(!batch.length)break;
        for(const row of batch)index(JSON.parse(row.data),pendingDays);
        cursor=batch.at(-1).id;
      }
      for(const pair of pendingDays.values())rebuildDay(...pair);
      db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('statistics-metrics-v2',Date.now());
      db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('statistics-v1',Date.now());db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  if(!db.prepare("SELECT 1 FROM quiz_migrations WHERE id='statistics-metrics-v2'").get()){
    db.exec('BEGIN IMMEDIATE');
    try{
      const pendingDays=new Map();let cursor='';
      while(true){const batch=db.prepare('SELECT id,data FROM quiz_matches WHERE id>? ORDER BY id LIMIT 100').all(cursor);if(!batch.length)break;for(const row of batch)index(JSON.parse(row.data),pendingDays);cursor=batch.at(-1).id;}
      for(const pair of pendingDays.values())rebuildDay(...pair);
      db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('statistics-metrics-v2',Date.now());db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  function visible(userId,viewerId,from,to) {
    return {where:`s.user_id=? AND s.finished_at>=? AND s.finished_at<=? AND (?=s.user_id OR s.visibility='public' OR EXISTS(SELECT 1 FROM quiz_match_members m WHERE m.match_id=s.match_id AND m.user_id=?))`,args:[userId,from,to,viewerId,viewerId]};
  }
  function get(userId,viewerId,{from=0,to=8640000000000000}={}) {
    const key=JSON.stringify([userId,viewerId,from,to,generation]),saved=cache.get(key);
    if(saved&&saved.until>Date.now())return structuredClone(saved.value);
    const scope=userId===viewerId?'all':'public',timeline=new Map();
    for(const row of db.prepare('SELECT day,data FROM quiz_stat_days WHERE user_id=? AND scope=? AND day>=? AND day<=? ORDER BY day').all(userId,scope,Math.floor(from/dayMs),Math.floor(to/dayMs)))timeline.set(row.day,JSON.parse(row.data));
    if(userId!==viewerId){
      const access=visible(userId,viewerId,from,to);
      for(const row of db.prepare(`SELECT s.finished_at,s.data FROM quiz_stat_matches s WHERE ${access.where} AND s.visibility<>'public' ORDER BY s.finished_at,s.match_id`).all(...access.args)){
        const day=Math.floor(row.finished_at/dayMs),value=timeline.get(day)??emptyQuizStatistics();mergeQuizMetrics(value,JSON.parse(row.data));timeline.set(day,value);
      }
    }
    const combined=emptyQuizStatistics();for(const metrics of timeline.values())mergeQuizMetrics(combined,metrics);
    const access=visible(userId,viewerId,from,to);
    let current=0,best=0;
    const streakRows=db.prepare(`SELECT json_extract(s.data,'$.wins') win,json_extract(s.data,'$.opponents') opponents FROM quiz_stat_matches s WHERE ${access.where} ORDER BY s.finished_at,s.match_id`).all(...access.args);
    const opponentRuns={};
    for(const row of streakRows){
      current=row.win?current+1:0;best=Math.max(best,current);
      for(const [id,pair]of Object.entries(JSON.parse(row.opponents??'{}'))){const run=opponentRuns[id]??={current:0,best:0};run.current=pair.wins?run.current+1:0;run.best=Math.max(run.best,run.current);}
    }
    for(const [id,run]of Object.entries(opponentRuns))if(combined.opponents[id])combined.opponents[id].bestWinStreak=run.best;
    const value={...publicQuizMetrics(combined),winStreak:current,bestWinStreak:best,timeline:[...timeline].sort((a,b)=>a[0]-b[0]).map(([day,metrics])=>({day:new Date(day*dayMs).toISOString().slice(0,10),...publicQuizMetrics(metrics)}))};
    // Only the daily chart fields are needed by clients; do not repeat all dimensions.
    value.timeline=value.timeline.map(({day,games,wins,completed,successRate,winRate,meanMs,meanPosition,meanScore,questions,powersUsed,categories})=>({day,games,wins,completed,successRate,winRate,meanMs,meanPosition,meanScore,questions,powersUsed,categories}));
    if(cache.size>=128)cache.delete(cache.keys().next().value);cache.set(key,{value:structuredClone(value),until:Date.now()+30000});return value;
  }
  function compare(first,second,viewer,filters={}){
    const access=visible(first,viewer,filters.from??0,filters.to??8640000000000000),rows=db.prepare(`SELECT s.match_id,s.finished_at,s.data,a.data opponent FROM quiz_stat_matches s JOIN quiz_stat_matches a ON a.match_id=s.match_id AND a.user_id=? WHERE ${access.where} ORDER BY s.finished_at,s.match_id`).all(second,...access.args);
    const totals={games:rows.length,firstWins:0,secondWins:0,ties:0,firstScore:0,secondScore:0,firstNormalizedPosition:0,secondNormalizedPosition:0,rankSamples:0,attacks:0,received:0,bestWinStreak:0,categories:{},recent:[]};let streak=0;
    for(const row of rows){const a=JSON.parse(row.data),b=JSON.parse(row.opponent),pair=a.opponents[second];if(!pair)continue;
      totals.firstWins+=pair.wins;totals.secondWins+=pair.losses;totals.ties+=pair.ties;totals.firstScore+=a.scoreSum;totals.secondScore+=b.scoreSum;
      if(a.positionSamples&&b.positionSamples){const count=Object.keys(a.opponents).length+1;totals.firstNormalizedPosition+=(count-a.positionSum)/Math.max(1,count-1);totals.secondNormalizedPosition+=(count-b.positionSum)/Math.max(1,count-1);totals.rankSamples++;}
      totals.attacks+=pair.attacks;totals.received+=pair.received;streak=pair.wins?streak+1:0;totals.bestWinStreak=Math.max(totals.bestWinStreak,streak);
      for(const id of new Set([...Object.keys(a.categories),...Object.keys(b.categories)])){const target=totals.categories[id]??={firstCorrect:0,firstQuestions:0,secondCorrect:0,secondQuestions:0};target.firstCorrect+=a.categories[id]?.correct??0;target.firstQuestions+=a.categories[id]?.questions??0;target.secondCorrect+=b.categories[id]?.correct??0;target.secondQuestions+=b.categories[id]?.questions??0;}
      totals.recent.push({id:row.match_id,at:row.finished_at,firstScore:a.scoreSum,secondScore:b.scoreSum,winner:pair.wins?first:pair.losses?second:null});if(totals.recent.length>10)totals.recent.shift();
    }
    totals.recent.reverse();return totals;
  }
  function deleteUser(id){const days=db.prepare('SELECT DISTINCT CAST(finished_at/86400000 AS INTEGER) day FROM quiz_stat_matches WHERE user_id=?').all(id);db.prepare('DELETE FROM quiz_stat_matches WHERE user_id=?').run(id);for(const row of days)rebuildDay(id,row.day);generation++;cache.clear();}
  return {index,get,compare,deleteUser,rebuildDays(pairs){for(const [id,day] of pairs)rebuildDay(id,day);generation++;cache.clear();}};
}
