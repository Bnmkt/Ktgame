import assert from 'node:assert/strict';
import test from 'node:test';
import { performance } from 'node:perf_hooks';
import { quizRepetitionPlan, compareQuizRepetition, requireQuizRepetition } from '../src/quiz/repetition.js';
import { quizQuestionReserve } from '../src/quiz/ambiences.js';
import { createQuizStore } from '../src/quiz/store.js';
import { quizQuestionCount } from '../../client/src/features/quiz/room-setup.js';

const day = 86400000, at = 200 * day;
const reserve = ['new','old90','old30','minority','recent','evening'].map(id => ({ id, revision: 1 }));
const encounters = [['old90',100,16],['old30',40,16],['minority',2,1],['recent',1,12],['evening',150,1]].map(([questionId,age,players]) => ({ questionId, players, lastAt: at-age*day, count: players }));
const options = { at, needed: 6, playerCount: 16, encounters, roomUsedIds:['evening'] };
test('normal protection prioritizes all six encounter tiers, deduplicating stable question IDs across revisions', () => {
  const plan = quizRepetitionPlan([...reserve].reverse().concat({id:'new',revision:2}), options);
  assert.deepEqual(plan.pool.sort(compareQuizRepetition).map(row=>row.id), reserve.map(row=>row.id));
  assert.equal(plan.pool[0].revision,2); assert.equal(plan.summary.compatible,6);
  assert.equal(plan.summary.novel,1); assert.equal(plan.summary.relaxed,true);
  assert.equal(plan.summary.historyBasis,'recorded-encounters');
  assert.equal(JSON.stringify(plan.summary).includes('questionId'),false);
});
test('strict mode never relaxes its 30-day and room constraints; off and light still forbid within-match duplicate IDs', () => {
  const strict=quizRepetitionPlan(reserve,{...options,mode:'strict'});
  assert.deepEqual(strict.pool.map(row=>row.id),['new','old90','old30']);
  assert.throws(()=>requireQuizRepetition(strict),error=>error.status===409);
  for(const mode of ['off','light']) {
    const plan=quizRepetitionPlan(reserve.concat(reserve),{...options,mode});
    assert.equal(plan.pool.length,6); requireQuizRepetition(plan);
    if(mode==='off')assert(plan.pool.every(row=>row.repetitionPriority.every(value=>value===0)));
    else assert.equal(plan.pool.sort(compareQuizRepetition).at(-1).id,'evening');
  }
  assert.throws(()=>quizRepetitionPlan(reserve,{...options,mode:'invalid'}));
});
test('difficulty, category and format filters agree between server pool and client count', () => {
  const categories=[{id:'one',enabled:true},{id:'two',enabled:true}];
  const questions=['easy','medium','hard'].flatMap(difficulty=>categories.map(category=>({id:category.id+difficulty,revision:1,categoryId:category.id,status:'published',format:'boolean',difficulty})));
  const selected={themes:['one'],formats:['boolean'],difficulties:['hard']};
  assert.deepEqual(quizQuestionReserve(questions,categories,selected).map(row=>row.id),['onehard']);
  assert.equal(quizQuestionCount({coverage:questions.map(row=>({...row,count:1}))},selected.formats,selected.themes,selected.difficulties),1);
  assert.equal(quizQuestionReserve(questions,categories,{...selected,formats:['free']}).length,0);
});
test('selection projection preserves QCM-to-free compatibility without fetching question solutions', () => {
  const store=createQuizStore(':memory:');
  try {
    const category=store.saveCategory({name:'Selection'},'admin');
    const question=store.saveQuestion({format:'qcm',categoryId:category.id,status:'published',prompt:'Question?',source:'Fixture',explanation:'Explanation',verifiedAt:'2026-12-17',options:[{id:'a',text:'Alpha'},{id:'b',text:'Beta'}],solution:{optionIds:['a']}},'admin');
    const projection=store.selectionQuestions();
    assert.equal(projection[0].id,question.id); assert.equal(projection[0].freeCompatible,true);
    assert.equal(projection[0].solution,undefined); assert.equal(projection[0].prompt,undefined);
    const pool=quizQuestionReserve(projection,store.categories(),{themes:[category.id],formats:['free']});
    assert.equal(pool.length,1); assert.equal(pool[0].asFree,true);
    assert.deepEqual(store.historyStore.groupEncounters(['a','b']),[]);
  }finally{store.close();}
});
test('selection of a large bank uses bounded passes and grouped encounters for sixteen participants', () => {
  const bank=Array.from({length:50000},(_,i)=>({id:`q${i}`,revision:1}));
  const seen=bank.slice(0,40000).map((row,i)=>({questionId:row.id,players:i%16+1,lastAt:at-(i%100)*day,count:i%50+1}));
  const start=performance.now();
  const plan=quizRepetitionPlan(bank,{...options,encounters:seen,needed:200});
  const chosen=plan.pool.sort(compareQuizRepetition).slice(0,200);
  assert.equal(plan.summary.novel,10000); assert(chosen.every(row=>row.repetitionPriority[0]===0));
  assert(performance.now()-start<5000,'50k questions should not require quadratic selection');
});
