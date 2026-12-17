import test from "node:test";
import assert from "node:assert/strict";
import { quizQuestionReserve } from "../src/quiz/ambiences.js";
import { quizQcmAsFree } from "../src/quiz/questions.js";
import { createQuizRoom, createQuizPlayer, startQuizRoom } from "../src/quiz/match.js";
import { normalizeQuizRules, quizPowerCompatible } from "../src/quiz/settings.js";
import { advanceQuizQuestionSession, submitQuizQuestionAnswer, quizQuestionSessionView, validateQuizQuestionAnswer } from "../src/quiz/question-session.js";
import { quizQuestionCount } from "../../client/src/features/quiz/room-setup.js";

const categories=[{id:"science",name:"Sciences",enabled:true},{id:"closed",name:"Fermée",enabled:false}];
const qcm={id:"q",revision:7,status:"published",format:"qcm",answerMode:"qcm",categoryId:"science",points:15,difficulty:"medium",prompt:"Quelle saison suit le printemps ?",options:[{id:"a",text:"Été"},{id:"b",text:"Hiver"}],solution:{optionIds:["a"]},explanation:"L’été suit le printemps.",source:"Fixture",verifiedAt:"2026-12-16",authorId:"admin"};
const options=formats=>({formats,themes:["science"]});
test("QCM fallback is counted once, only when free is selected and QCM excluded",()=>{
  const library=[qcm,{...qcm,id:"free",format:"free",options:[],solution:{reference:"Été"}},{...qcm,id:"closed",categoryId:"closed"},{...qcm,id:"draft",status:"draft"},{...qcm,id:"bad",solution:{optionIds:[]}}];
  const free=quizQuestionReserve(library,categories,options(["free"]));
  assert.deepEqual(free.map(row=>[row.id,row.format,Boolean(row.asFree)]),[["q","free",true],["free","free",false]]);
  assert.deepEqual(quizQuestionReserve([qcm],categories,options(["boolean"])),[]);
  for(const formats of [["qcm"],["qcm","free"]]) {
    const reserve=quizQuestionReserve([qcm],categories,options(formats));
    assert.equal(reserve.length,1);assert.equal(reserve[0].format,"qcm");assert.equal(reserve[0].asFree,undefined);
  }
  const data={coverage:[{categoryId:"science",format:"qcm",count:2,freeCompatibleCount:1},{categoryId:"science",format:"free",count:3},{categoryId:"closed",format:"qcm",count:100,freeCompatibleCount:100}]};
  assert.equal(quizQuestionCount(data,["free"],["science"]),4);
  assert.equal(quizQuestionCount(data,["qcm","free"],["science"]),5);
  assert.equal(quizQuestionCount(data,["boolean"],["science"]),0);
});
test("a persisted QCM reference starts a free session without options or answer leaks and uses free timing and validation",()=>{
  const before=structuredClone(qcm),settings={rules:normalizeQuizRules({powersEnabled:false,totalQuestions:1,rounds:1,durations:{free:10000,qcm:5000}})};
  let room=createQuizRoom({user:{id:"host"},input:{...options(["free"]),totalQuestions:1,rounds:1},settings,categories,questions:[qcm],now:0});
  room.players.push(createQuizPlayer({id:"other"}));for(const player of room.players){player.ready=true;player.connected=true;}room.offlineSince=null;
  room=startQuizRoom(JSON.parse(JSON.stringify(room)),settings,[qcm],categories,0,{questionVersion:()=>qcm});
  assert.equal(room.reserve[0].asFree,true);assert.equal(room.session.question.format,"free");
  let session=room.session;assert.equal(session.phase,"answer");assert.equal(session.normalDurationMs,10000);
  assert.equal(quizPowerCompatible("shuffle",session.question,{...session.rules,powersEnabled:true}),false);
  const view=quizQuestionSessionView(session,"host",1);assert.deepEqual(view.question.options,[]);assert.equal(view.question.solution,undefined);
  assert.equal(view.question.points,15);assert.equal(view.question.id,qcm.id);assert.equal(view.question.revision,7);
  for(const [playerId,text] of [["host","été"],["other","la saison estivale"]])session=submitQuizQuestionAnswer(session,{sessionId:session.id,phaseNumber:session.phaseNumber,playerId,sequence:1,answer:{text}},100);
  session=advanceQuizQuestionSession(JSON.parse(JSON.stringify(session)),10000);
  assert.equal(session.phase,"validation");assert.equal(session.verdicts.host,true);assert.equal(session.verdicts.other,null);
  session=validateQuizQuestionAnswer(session,{sessionId:session.id,phaseNumber:session.phaseNumber,playerId:"host",subjectId:"other",correct:true},11000);
  assert.equal(session.phase,"correction");assert(session.results.every(row=>row.accuracy===1));
  assert.equal(quizQuestionSessionView(session,"host",11000).question.solution.reference,"Été");
  assert.deepEqual(qcm,before);
  assert.deepEqual(quizQcmAsFree(qcm).options,[]);
});
