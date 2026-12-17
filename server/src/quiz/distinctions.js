import { quizPlayerStatistics, quizEffectiveLedger, quizOutcome } from '../../../client/src/features/quiz/quiz-statistics.js';
import { quizPowers } from '../../../client/src/features/quiz/catalog.js';
import { quizAnswerAccuracy } from './formats.js';
import { quizDistinctionMetrics, quizDistinctionOperators, quizDistinctionSeeds } from './distinction-catalogue.js';

const finite=Number.isFinite;
const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
const sum=values=>values.reduce((a,b)=>a+b,0);
const maximum=values=>values.length?Math.max(...values):null;
const minimum=values=>values.length?Math.min(...values):null;
const attackIds=new Set(quizPowers.filter(p=>p.family==='attack').map(p=>p.id));
const fail=message=>{throw Object.assign(new Error(message),{status:400});};

export function quizDistinctionFacts(room) {
  const history=room.history??[], players=(room.players??[]).filter(p=>!p.abandoned&&!p.guest&&!p.id.startsWith('deleted-'));
  const facts={};
  for(const player of players){
    const stats=quizPlayerStatistics(history,player.id),rows=stats.rows;
    if(!rows.length||stats.incomplete)continue;
    const records=rows.map(row=>history.find(record=>record.sessionId===row.sessionId));
    const rank=room.ranking?.find(p=>p.id===player.id),positions=records.map(record=>record.rankingAfter?.find(p=>p.id===player.id)?.rank);
    const lastPosition=maximum((room.ranking??[]).map(p=>p.rank)),knownPositions=positions.every(finite)&&finite(rank?.rank);
    const outcomes=rows.map(quizOutcome),correctTimes=rows.filter(r=>r.accuracy===1&&finite(r.elapsedMs)).map(r=>r.elapsedMs);
    const categories={};for(const row of rows)for(const id of new Set([row.question.categoryId,...(row.question.subcategoryIds??[])].filter(Boolean))){const value=categories[id]??={questions:0,correct:0};value.questions++;value.correct+=Number(row.accuracy===1);}
    let wrong=0,wrongStreak=0;for(const outcome of outcomes){wrong=outcome==='incorrect'?wrong+1:0;wrongStreak=Math.max(wrong,wrongStreak);}
    const powersKnown=records.every(record=>record.effects&&Array.isArray(record.powers));
    const availableKnown=rows.every(row=>Array.isArray(row.availablePowers)),telemetryKnown=rows.every(row=>row.answer===null||row.telemetry?.version===1);
    const interruptionsKnown=rows.every(row=>typeof row.connectionInterrupted==='boolean');
    const available=availableKnown?rows.flatMap(row=>row.availablePowers):null;
    const effects=rows.map(row=>row.effects),received=effects.flatMap(e=>e?.attacks??[]),attackerIds=new Set(received.map(a=>a.playerId));
    const outgoing=records.flatMap(record=>Object.entries(record.effects??{}).flatMap(([target,effect])=>(effect.attacks??[]).filter(a=>a.playerId===player.id).map(a=>({...a,target}))));
    const targets={};for(const a of outgoing)targets[a.target]=(targets[a.target]??0)+1;
    const plays=records.flatMap(record=>(record.powers??[]).filter(p=>p.playerId===player.id));
    let retaliation=0;const earlierAttackers=new Set();
    for(const record of records){for(const [target,effect] of Object.entries(record.effects??{}))if(earlierAttackers.has(target))retaliation+=(effect.attacks??[]).filter(a=>a.playerId===player.id).length;for(const a of record.effects?.[player.id]?.attacks??[])earlierAttackers.add(a.playerId);}
    let removed=0,counters=0,useless=0;
    for(const record of records){
      const ledgers=(record.results??[]).flatMap(result=>quizEffectiveLedger(result.ledger).map(entry=>({...entry,subject:result.playerId})));
      for(const entry of ledgers)if(entry.subject!==player.id&&entry.realizedAmount<0){const responsible=entry.responsibleIds??(entry.responsibleId?[entry.responsibleId]:[]);if(responsible.includes(player.id)){removed+=-entry.realizedAmount/responsible.length;if(entry.powerId==='counter')counters++;}}
      for(const play of (record.powers??[]).filter(p=>p.playerId===player.id)){
        // Utility includes tactical effects; it is not restricted to immediate score gains.
        const effect=record.effects?.[player.id],actual=ledgers.some(e=>e.powerId===play.powerId&&e.realizedAmount!==0&&(e.responsibleId===player.id||e.responsibleIds?.includes(player.id)));
        const attack=Object.values(record.effects??{}).some(e=>e.attacks?.some(a=>a.playerId===player.id&&!a.blocked));
        const tactical=(effect?.blocked?.length??0)>0||['extra-time','fifty-fifty','hint','streak'].includes(play.powerId);
        if(!actual&&!attack&&!tactical)useless++;
      }
    }
    let spoiled=0;
    if(telemetryKnown)for(const row of rows){if(row.accuracy===1||row.answer===null)continue;const initial=quizAnswerAccuracy(row.question,row.telemetry.initial);if(initial===null){spoiled=null;break;}if(initial===1)spoiled++;}
    else spoiled=null;
    const endTimesKnown=rows.every(row=>finite(row.availableMs)&&finite(row.elapsedMs));
    const lastSecond=row=>row.answer!==null&&row.elapsedMs>=row.availableMs-1000&&row.elapsedMs<=row.availableMs;
    const booleans=rows.filter(row=>row.question.format==='boolean');
    const ownLoss=sum(stats.ledger.filter(e=>e.responsibleId===player.id&&e.powerId&&e.realizedAmount<0).map(e=>-e.realizedAmount));
    const prior=positions.at(-2),half=positions[Math.ceil(positions.length/2)-1];
    facts[player.id]={questions:rows.length,players:players.length,correct:stats.correct,incorrect:stats.incorrect,absent:stats.absent,successRate:stats.successRate,
      meanCorrectMs:average(correctTimes),meanMs:stats.meanMs,bestStreak:stats.bestStreak,alwaysFirst:knownPositions?Number(positions.every(r=>r===1)):null,
      comeback:knownPositions?Math.max(0,maximum(positions)-rank.rank):null,sniper:correctTimes.filter(ms=>ms<2000).length,
      complete:Number(rows.length===history.length&&stats.absent===0),diverse:Object.values(categories).filter(c=>c.questions>=3&&c.correct/c.questions>=.8).length,
      fastestWrong:minimum(rows.filter(r=>quizOutcome(r)==='incorrect'&&finite(r.elapsedMs)).map(r=>r.elapsedMs)),wrongStreak,
      lastSecondCorrect:endTimesKnown?rows.filter(r=>r.accuracy===1&&lastSecond(r)).length:null,fall:knownPositions?Math.max(0,rank.rank-minimum(positions)):null,spoiled,
      last:finite(rank?.rank)?Number(rank.rank===lastPosition&&lastPosition>1):null,emptyCategories:Object.values(categories).filter(c=>c.questions>=3&&c.correct===0).length,
      halfFirst:knownPositions?Number(half===1):null,score:player.score??null,lastSecondWrong:endTimesKnown?rows.filter(r=>quizOutcome(r)==='incorrect'&&lastSecond(r)).length:null,
      changes:telemetryKnown?sum(rows.map(r=>r.telemetry?.changes??0)):null,
      attacks:powersKnown?outgoing.length:null,received:powersKnown?received.length:null,blocked:powersKnown?received.filter(a=>a.blocked).length:null,
      attackAvailable:available?Number(available.some(id=>attackIds.has(id))):null,repeatedTarget:powersKnown?maximum([0,...Object.values(targets)]):null,
      risks:powersKnown?plays.filter(p=>quizPowers.some(definition=>definition.id===p.powerId&&definition.family==='risk')).length:null,ownLoss:powersKnown?ownLoss:null,counters:powersKnown?counters:null,
      attackers:powersKnown?attackerIds.size:null,useless:powersKnown?useless:null,removed:powersKnown?removed:null,
      allAttacked:powersKnown?Number(players.length>=3&&players.filter(p=>p.id!==player.id).every(p=>attackerIds.has(p.id))):null,
      unused:Array.isArray(player.inventory)?player.inventory.length:player.unusedPowers??null,retaliation:powersKnown?retaliation:null,
      winner:rank?Number(Boolean(rank.winner)):null,effectiveReceived:powersKnown?received.filter(a=>!a.blocked).length:null,
      finalWin:knownPositions&&positions.length>1?Number(Boolean(rank.winner)&&prior>1&&positions.at(-1)===1):null,identical:0,
      majorityLast:knownPositions?Number(positions.filter((p,i)=>p===maximum((records[i].rankingAfter??[]).map(r=>r.rank))&&p>1).length>positions.length/2):null,
      booleanPerfect:Number(booleans.length>=5&&booleans.every(r=>r.accuracy===1)),lateLast:knownPositions?Number(positions.slice(Math.floor(positions.length/2)).some((p,i)=>p===maximum((records[i+Math.floor(positions.length/2)].rankingAfter??[]).map(r=>r.rank))&&p>1)):null,
      powersUsed:powersKnown?plays.length:null,
      powersAvailable:available?Number(available.length>0&&room.rules?.powersEnabled!==false):null,
      uninterrupted:interruptionsKnown?Number(rows.every(r=>!r.connectionInterrupted)):null
    };
  }
  for(const [id,value]of Object.entries(facts))value.identical=Number(Object.entries(facts).some(([other,row])=>other!==id&&finite(value.score)&&finite(row.score)&&row.score===value.score&&row.correct===value.correct));
  return facts;
}

const compare=(value,op,limit)=>finite(value)&&({eq:()=>value===limit,gte:()=>value>=limit,lte:()=>value<=limit,gt:()=>value>limit,lt:()=>value<limit}[op]?.()??false);
export function evaluateQuizDistinctions(room,catalogue=quizDistinctionSeeds,preferences={}){
  if(room.status!=='finished')return {};
  const facts=quizDistinctionFacts(room),result=Object.fromEntries(Object.keys(facts).map(id=>[id,[]]));
  for(const definition of catalogue){
    if(!definition.enabled||definition.archived)continue;
    const {ranking}=definition;
    const rankValues=ranking?Object.values(facts).map(f=>f[ranking.metric]):[];
    // Missing facts never establish a winner. Empty/undefined metrics are not zero.
    if(ranking&&Object.values(facts).some(f=>!finite(f[ranking.metric])&&!(ranking.metric==='fastestWrong'&&f.incorrect===0||ranking.metric==='meanCorrectMs'&&f.correct===0||ranking.metric==='meanMs'&&f.absent===f.questions)))continue;
    const best=ranking?(ranking.mode==='max'?maximum(rankValues.filter(finite)):minimum(rankValues.filter(finite))):null;
    const tied=ranking?Object.values(facts).filter(f=>f[ranking.metric]===best).length:0;
    if(ranking&&definition.ties==='none'&&tied!==1)continue;
    for(const [id,fact]of Object.entries(facts)){
      if(fact.questions<definition.minQuestions||fact.players<definition.minPlayers||definition.requiresPowers&&fact.powersAvailable!==1)continue;
      if(definition.tone==='teasing'&&(fact.uninterrupted!==1||preferences[id]?.teasing===false))continue;
      if(!definition.conditions.every(c=>compare(fact[c.metric],c.op,c.value))||ranking&&fact[ranking.metric]!==best)continue;
      result[id].push({...structuredClone(definition),value:ranking?fact[ranking.metric]:null});
    }
  }
  for(const items of Object.values(result))items.sort((a,b)=>b.priority-a.priority||a.order-b.order||a.id.localeCompare(b.id));
  return result;
}
export function displayedQuizDistinctions(items,limit=3){
  const groups=new Set();return items.filter(item=>{if(groups.has(item.group))return false;groups.add(item.group);return true;}).slice(0,limit);
}

export function normalizeQuizDistinction(input,{mediaExists=()=>false,itemExists=()=>false}={}){
  const text=(value,max)=>{if(typeof value!=='string'||value.length>max||/[\u0000-\u001f]/.test(value))fail('Texte de distinction invalide.');return value.trim();};
  if(!input||typeof input!=='object'||Array.isArray(input)||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(input.id))fail('Identifiant de distinction invalide.');
  const item={id:input.id};
  for(const [key,max]of Object.entries({name:100,neutralName:100,description:600,humor:250,group:80,mediaId:120}))item[key]=text(input[key]??'',max);
  if(!item.name||!item.neutralName||!item.group)fail('Nom et groupe requis.');
  if(item.mediaId&&(!/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(item.mediaId)||!mediaExists(item.mediaId)))fail('Illustration indisponible.');
  for(const [key,allowed]of Object.entries({category:['performance','questionable','powers','rare'],rarity:['common','rare','epic','legendary'],tone:['positive','neutral','teasing'],ties:['shared','none']})){if(!allowed.includes(input[key]))fail('Type de distinction invalide.');item[key]=input[key];}
  for(const key of ['enabled','archived','secret','requiresPowers']){if(typeof input[key]!=='boolean')fail('État de distinction invalide.');item[key]=input[key];}
  for(const [key,min,max]of [['minQuestions',1,1000],['minPlayers',2,16],['priority',0,1000],['order',0,1000]]){if(!Number.isSafeInteger(input[key])||input[key]<min||input[key]>max)fail('Seuil de distinction invalide.');item[key]=input[key];}
  if(!Array.isArray(input.conditions)||!input.conditions.length||input.conditions.length>16)fail('Entre 1 et 16 conditions sont requises.');
  item.conditions=input.conditions.map(c=>{if(!c||!Object.hasOwn(quizDistinctionMetrics,c.metric)||!quizDistinctionOperators.includes(c.op)||!finite(c.value)||Math.abs(c.value)>1e12)fail('Condition non autorisée.');return{metric:c.metric,op:c.op,value:c.value};});
  item.ranking=null;if(input.ranking!=null){if(!Object.hasOwn(quizDistinctionMetrics,input.ranking.metric)||!['max','min'].includes(input.ranking.mode))fail('Classement de distinction invalide.');item.ranking={metric:input.ranking.metric,mode:input.ranking.mode};}
  item.translations={en:{}};for(const key of ['name','neutralName','description','humor'])item.translations.en[key]=text(input.translations?.en?.[key]??'',key==='description'?600:250);
  item.reward=null;if(input.reward!=null){if(typeof input.reward.itemId!=='string'||!itemExists(input.reward.itemId)||!Number.isSafeInteger(input.reward.threshold)||input.reward.threshold<1||input.reward.threshold>100000)fail('Récompense indisponible ou seuil invalide.');item.reward={itemId:input.reward.itemId,threshold:input.reward.threshold};}
  return item;
}
