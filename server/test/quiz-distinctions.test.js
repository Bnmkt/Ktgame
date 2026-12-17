import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createQuizStore } from '../src/quiz/store.js';
import { quizDistinctionSeeds } from '../src/quiz/distinction-catalogue.js';
import { quizDistinctionFacts,evaluateQuizDistinctions,displayedQuizDistinctions,normalizeQuizDistinction } from '../src/quiz/distinctions.js';
import { grantQuizCosmetic } from '../src/quiz/shop.js';
import { quizRoomView } from '../src/quiz/match.js';

function fixture(id='game',size=2){
  const players=Array.from({length:size},(_,i)=>({id:`p${i}`,pseudo:`Player ${i}`,score:i?0:100,inventory:['sabotage','shield'],roundWins:0,connected:true}));
  const ranking=players.map((p,i)=>({...p,rank:i+1,winner:i===0}));
  return {id:'room',code:'ABCDEF123456',revision:0,createdAt:0,startedAt:1000,finishedAt:200000,status:'finished',matchId:id,ownerId:'p0',rules:{powersEnabled:true},options:{visibility:'public'},summaries:[],receipts:{},reserve:[],players,ranking,
    history:Array.from({length:5},(_,i)=>({sessionId:`${id}-${i}`,round:1,dataVersion:1,correctedAt:10000+i*20000,
      question:{id:`q${i}`,revision:1,categoryId:'general',format:'boolean',difficulty:'easy',solution:{value:true}},rankingBefore:ranking,rankingAfter:ranking,powers:[],effects:Object.fromEntries(players.map(p=>[p.id,{attacks:[],blocked:[]}])),
      results:players.map((p,j)=>({playerId:p.id,participated:true,answer:{value:j===0},accuracy:j?0:1,elapsedMs:j?9000:1000,availableMs:10000,delta:j?0:20,total:j?0:20*(i+1),ledger:[],availablePowers:['sabotage','shield'],connectionInterrupted:false,
        telemetry:{version:1,changes:0,initial:{value:j===0},firstAt:2000,finalAt:2000}}))}))};
}
test('49 deterministic definitions validate without executable expressions and display at most three nonredundant awards',()=>{
  assert.equal(quizDistinctionSeeds.length,49);assert.equal(new Set(quizDistinctionSeeds.map(d=>d.id)).size,49);
  for(const definition of quizDistinctionSeeds)assert.equal(normalizeQuizDistinction(definition).id,definition.id);
  const room=fixture(),before=structuredClone(room),awards=evaluateQuizDistinctions(room);
  assert(awards.p0.some(row=>row.id==='walking-wiki'));assert(awards.p0.some(row=>row.id==='peace'));assert(awards.p0.some(row=>row.id==='no-net'));
  assert(awards.p1.some(row=>row.id==='reverse-champion'));assert(!awards.p0.some(row=>row.id==='legend'));
  const visible=displayedQuizDistinctions(awards.p0);assert(visible.length<=3);assert.equal(new Set(visible.map(d=>d.group)).size,visible.length);
  assert.deepEqual(room,before);assert.deepEqual(evaluateQuizDistinctions(room),awards);
  for(const bad of [{metric:'constructor',op:'eq',value:1},{metric:'score',op:'eval',value:1},{metric:'score',op:'eq',value:Infinity}])assert.throws(()=>normalizeQuizDistinction({...quizDistinctionSeeds[0],conditions:[bad]}));
});
test('ties, disabled powers, incomplete historical facts, disconnected players and opt-outs are handled explicitly',()=>{
  const room=fixture('large',16),one=structuredClone(quizDistinctionSeeds.find(d=>d.id==='machine'));
  for(const record of room.history)record.results[1].accuracy=1;
  one.ties='none';assert.equal(Object.values(evaluateQuizDistinctions(room,[one])).flat().length,0);
  one.ties='shared';assert.equal(Object.values(evaluateQuizDistinctions(room,[one])).flat().length,2);
  room.rules.powersEnabled=false;assert(!Object.values(evaluateQuizDistinctions(room)).flat().some(d=>d.requiresPowers));
  room.history[0].results[2].connectionInterrupted=true;assert(!evaluateQuizDistinctions(room).p2.some(d=>d.tone==='teasing'));
  assert(!evaluateQuizDistinctions(room,undefined,{p3:{teasing:false}}).p3.some(d=>d.tone==='teasing'));
  room.players[4].abandoned=true;room.players[5].guest=true;assert.equal(evaluateQuizDistinctions(room).p4,undefined);assert.equal(evaluateQuizDistinctions(room).p5,undefined);
  for(const record of room.history){delete record.results[6].participated;delete record.results[7].telemetry;delete record.results[7].availablePowers;delete record.results[7].connectionInterrupted;}
  const awards=evaluateQuizDistinctions(room);assert.equal(awards.p6,undefined);assert(!awards.p7.some(d=>d.tone==='teasing'||d.requiresPowers));
  const facts=quizDistinctionFacts(room);assert.equal(facts.p7.changes,null);assert.equal(facts.p7.spoiled,null);assert.equal(facts.p7.attackAvailable,null);
});
test('timings, changes, initial accuracy and actual power losses supply truthful distinction metrics',()=>{
  const room=fixture(),record=room.history[0],row=record.results[1];row.answer={value:false};row.telemetry.initial={value:true};row.telemetry.changes=2;
  record.powers=[{playerId:'p0',powerId:'curse',targetId:'p1'}];record.effects.p1.attacks=[{playerId:'p0',powerId:'curse',blocked:false}];
  row.ledger=[{origin:'penalty',amount:-20,powerId:'curse',responsibleIds:['p0']},{origin:'floor',amount:20}];
  let facts=quizDistinctionFacts(room);assert.equal(facts.p1.spoiled,1);assert.equal(facts.p1.changes,2);assert.equal(facts.p0.removed,0);assert.equal(facts.p1.lastSecondWrong,5);
  row.ledger[1].amount=5;facts=quizDistinctionFacts(room);assert.equal(facts.p0.removed,15);
  row.question=undefined;record.question={...record.question,format:'free',solution:{reference:'Mars',variants:[]}};row.telemetry.initial={text:'Other'};assert.equal(quizDistinctionFacts(room).p1.spoiled,null);
});
test('settlement, rematches, collection privacy, durable cosmetic grants and account deletion',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'quiz-distinctions-'));let store=createQuizStore(path.join(dir,'quiz.sqlite'));
  try{
    store.saveShopCatalogue({revision:0,items:[{id:'earned-title',type:'title',enabled:false,price:0,name:'Titre',title:'Expert',conditions:{}}]},'admin',()=>true);
    const catalogue=store.distinctions.catalogue();catalogue.items.find(d=>d.id==='walking-wiki').reward={itemId:'earned-title',threshold:2};
    store.distinctions.saveCatalogue(catalogue,'admin',()=>true);
    let room=store.saveRoom(fixture('first'));const score=room.players[0].score;room=store.saveRoom(room);assert.equal(room.players[0].score,score);
    assert.equal(store.distinctions.collection('p0','p0').items.find(d=>d.id==='walking-wiki').count,1);assert.equal(store.distinctions.pendingGrants().length,0);
    const second=fixture('second');second.revision=room.revision;second.options.visibility='private';store.saveRoom(second);
    assert.equal(store.distinctions.collection('p0','p0').items.find(d=>d.id==='walking-wiki').count,2);
    assert.equal(store.distinctions.collection('p0','stranger').items.find(d=>d.id==='walking-wiki').count,1);
    assert.equal(store.distinctions.collection('p0','stranger').items.find(d=>d.id==='walking-wiki').matchId,null);
    const grant=store.distinctions.pendingGrants()[0],user={id:'p0'};grantQuizCosmetic(user,grant);grantQuizCosmetic(user,grant);assert.equal(user.quizCosmetics.owned.length,1);
    store.close();store=createQuizStore(path.join(dir,'quiz.sqlite'));assert.equal(store.distinctions.pendingGrants()[0].id,grant.id);store.distinctions.delivered(grant.id);assert.equal(store.distinctions.pendingGrants().length,0);
    assert.throws(()=>store.distinctions.savePreferences(user,{featured:['missing']}));store.distinctions.savePreferences(user,{featured:['walking-wiki'],teasing:false});assert.equal(store.distinctions.collection('p0','p0').items.find(d=>d.id==='walking-wiki').featured,true);
    assert(store.historyStore.match('second').distinctions.p0.length>0);
    store.deleteForUser('p0');assert.equal(store.distinctions.collection('p0','p0').items.filter(d=>d.count).length,0);
  }finally{store.close();fs.rmSync(dir,{recursive:true,force:true});}
});
test('secret conditions stay hidden and diagnostic evaluation never writes rewards',()=>{
  const store=createQuizStore(':memory:');try{
    const catalogue=store.distinctions.catalogue();const secret=catalogue.items.find(d=>d.id==='legend');secret.secret=true;store.distinctions.saveCatalogue(catalogue,'admin',()=>true);
    const view=store.distinctions.collection('p0','p0').items.find(d=>d.id==='legend');assert.equal(view.condition,null);assert.equal(view.minQuestions,undefined);assert.equal(view.reward,null);assert.equal(view.description,'Distinction secrète');
    evaluateQuizDistinctions(fixture(),catalogue.items);assert.equal(store.distinctions.pendingGrants().length,0);assert(store.distinctions.collection('p0','p0').items.every(d=>d.count===0));
  }finally{store.close();}
});
test('private power availability never appears in the live room projection',()=>{
  const room=fixture();room.status='playing';room.phase='summary';room.options.rounds=1;
  const view=quizRoomView(room,'p0',30000);assert.equal(view.history[0].results[0].availablePowers,undefined);assert.deepEqual(view.distinctions,{});
});
