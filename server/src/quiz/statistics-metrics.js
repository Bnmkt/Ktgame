import { quizPlayerStatistics, quizOutcome, quizEffectiveLedger } from '../../../client/src/features/quiz/quiz-statistics.js';

export const sumFields = ['games','completed','wins','losses','podiums','abandons','positionSum','positionSamples','scoreSum','scoreSamples','activeMs','activeSamples','questions','correct','incorrect','partial','absent','timeSum','timeSamples','powersUsed','attacksReceived','blocked','powerGains','powerLosses','xp','incompleteMatches','powerSamples'];
const maxFields = ['maxScore','bestStreak','comeback','mostAttacks'];
export function emptyQuizStatistics() {
  return {...Object.fromEntries(sumFields.map(key=>[key,0])),...Object.fromEntries(maxFields.map(key=>[key,null])),fastestMs:null,times:{},categories:{},formats:{},difficulties:{},powers:{},opponents:{},categoryRecords:{},formatRecords:{}};
}
function addDimension(target,key,row) {
  const item=target[key]??={questions:0,correct:0,incorrect:0,partial:0,absent:0,timeSum:0,timeSamples:0,points:0,difficultySum:0,difficultySamples:0};
  item.questions++;item[quizOutcome(row)]++;item.points+=row.delta??0;
  if(row.answer!=null&&Number.isFinite(row.elapsedMs)){item.timeSamples++;item.timeSum+=row.elapsedMs;}
  const difficulty={easy:1,medium:2,hard:3}[row.question.difficulty];if(difficulty){item.difficultySum+=difficulty;item.difficultySamples++;}
}
export function quizMatchMetrics(snapshot,player) {
  const stats=quizPlayerStatistics(snapshot.history??[],player.id),rank=snapshot.ranking.find(row=>row.id===player.id),value=emptyQuizStatistics();
  Object.assign(value,{games:1,completed:Number(snapshot.status==='finished'&&!player.abandoned),wins:Number(Boolean(rank?.winner)&&!player.abandoned),
    losses:Number(snapshot.status==='finished'&&!player.abandoned&&rank!=null&&!rank.winner),podiums:Number(rank?.rank<=3&&!player.abandoned),abandons:Number(Boolean(player.abandoned)),
    positionSum:rank?.rank??0,positionSamples:Number(rank?.rank!=null),scoreSum:player.score??0,scoreSamples:Number(Number.isFinite(player.score)),maxScore:player.score??null,
    activeMs:snapshot.activeDurationMs??0,activeSamples:Number(snapshot.activeDurationMs!=null),incompleteMatches:Number(stats.incomplete||snapshot.dataVersion===0),
    questions:stats.questions,correct:stats.correct,incorrect:stats.incorrect,partial:stats.partial,absent:stats.absent,bestStreak:stats.questions?stats.bestStreak:null,
    powerSamples:stats.rows.filter(row=>row.effects!=null).length,powersUsed:stats.powersUsed,attacksReceived:stats.attacksReceived,blocked:stats.blocked,powerGains:stats.powerGains,powerLosses:stats.powerLosses,mostAttacks:stats.rows.some(row=>row.effects!=null)?stats.attacksReceived:null,
    fastestMs:stats.fastestMs,xp:snapshot.awards?.[player.id]?.xp??0});
  const positions=(snapshot.history??[]).flatMap(record=>[record.rankingBefore?.find(row=>row.id===player.id)?.rank,record.rankingAfter?.find(row=>row.id===player.id)?.rank]).filter(Number.isFinite);
  value.comeback=rank&&positions.length?Math.max(0,Math.max(...positions)-rank.rank):null;
  for(const row of stats.rows){
    if(row.answer!=null&&Number.isFinite(row.elapsedMs)){value.timeSum+=row.elapsedMs;value.timeSamples++;value.times[row.elapsedMs]=(value.times[row.elapsedMs]??0)+1;}
    for(const category of new Set([row.question.categoryId,...(row.question.subcategoryIds??[])].filter(Boolean)))addDimension(value.categories,category,row);
    addDimension(value.formats,row.question.format,row);if(row.question.difficulty)addDimension(value.difficulties,row.question.difficulty,row);
    for(const play of row.powers.filter(play=>play.playerId===player.id)){
      const item=value.powers[play.powerId]??={uses:0,attacks:0,blocked:0,counters:0,gains:0,losses:0,effective:0};item.uses++;
      const ownLedger=quizEffectiveLedger(row.ledger).filter(entry=>entry.powerId===play.powerId&&entry.responsibleId===player.id),gains=ownLedger.reduce((sum,entry)=>sum+Math.max(0,entry.realizedAmount),0),losses=ownLedger.reduce((sum,entry)=>sum+Math.max(0,-entry.realizedAmount),0);
      item.gains+=gains;item.losses+=losses;
      const record=snapshot.history.find(record=>record.sessionId===row.sessionId);
      const attacks=Object.values(record?.effects??{}).flatMap(effect=>effect.attacks??[]).filter(attack=>attack.playerId===player.id&&attack.powerId===play.powerId);
      item.attacks+=attacks.length;item.blocked+=attacks.filter(attack=>attack.blocked).length;
      const counters=play.powerId==='counter'?new Set(row.effects?.attacks?.map(attack=>attack.playerId)??[]).size:0;item.counters+=counters;
      item.effective+=Number(gains>0||attacks.some(attack=>!attack.blocked)||counters>0||['shield','purification'].includes(play.powerId)&&(row.effects?.blocked?.length??0)>0);
    }
  }
  for(const [group,records]of [['categories','categoryRecords'],['formats','formatRecords']])for(const [id,row]of Object.entries(value[group]))value[records][id]={matchId:snapshot.id,at:snapshot.finishedAt,questions:row.questions,correct:row.correct,points:row.points,rate:row.correct/row.questions};
  for(const [category,xp]of Object.entries(snapshot.awards?.[player.id]?.themes??{}))if(value.categories[category])value.categories[category].masteryXp=xp;
  for(const opponent of snapshot.players.filter(row=>row.id!==player.id&&!row.id.startsWith('deleted-'))){
    const other=snapshot.ranking.find(row=>row.id===opponent.id),incoming=(snapshot.history??[]).flatMap(record=>record.effects?.[player.id]?.attacks??[]).filter(attack=>attack.playerId===opponent.id).length;
    const outgoing=(snapshot.history??[]).flatMap(record=>record.effects?.[opponent.id]?.attacks??[]).filter(attack=>attack.playerId===player.id).length;
    value.opponents[opponent.id]={games:1,wins:Number(rank!=null&&other!=null&&rank.rank<other.rank),losses:Number(rank!=null&&other!=null&&rank.rank>other.rank),ties:Number(rank!=null&&other!=null&&rank.rank===other.rank),attacks:outgoing,received:incoming};
  }
  return value;
}
export function mergeQuizMetrics(target,source) {
  for(const key of sumFields)target[key]+=(source[key]??0);
  for(const key of maxFields)if(source[key]!=null)target[key]=target[key]==null?source[key]:Math.max(target[key],source[key]);
  if(source.fastestMs!=null)target.fastestMs=target.fastestMs==null?source.fastestMs:Math.min(target.fastestMs,source.fastestMs);
  for(const [key,count] of Object.entries(source.times??{}))target.times[key]=(target.times[key]??0)+count;
  for(const group of ['categories','formats','difficulties','powers','opponents'])for(const [id,item]of Object.entries(source[group]??{})){
    const result=target[group][id]??={};for(const [key,number]of Object.entries(item))result[key]=(result[key]??0)+number;
  }
  for(const group of ['categoryRecords','formatRecords'])for(const [id,row]of Object.entries(source[group]??{})){
    const previous=target[group][id];if(!previous||row.rate>previous.rate||row.rate===previous.rate&&row.questions>previous.questions)target[group][id]={...row};
  }
  return target;
}
export function publicQuizMetrics(value) {
  const average=(total,count)=>count?total/count:null;
  const entries=Object.entries(value.times).map(([time,count])=>[Number(time),count]).sort((a,b)=>a[0]-b[0]);
  let seen=0,left=null,right=null;
  for(const [time,count]of entries){const next=seen+count;if(left==null&&next>Math.floor((value.timeSamples-1)/2))left=time;if(right==null&&next>Math.floor(value.timeSamples/2))right=time;seen=next;}
  const {times,...result}=value;
  return {...result,winRate:average(value.wins,value.completed),successRate:average(value.correct,value.questions),meanMs:average(value.timeSum,value.timeSamples),medianMs:left==null?null:(left+right)/2,
    meanPosition:average(value.positionSum,value.positionSamples),meanScore:average(value.scoreSum,value.scoreSamples),sampleSize:value.questions};
}
