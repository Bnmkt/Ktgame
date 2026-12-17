import assert from "node:assert/strict";
import test from "node:test";
import { normalizeQuizQuestion, publicQuizQuestion } from "../src/quiz/questions.js";
import { normalizeQuizAnswer, quizAnswerAccuracy } from "../src/quiz/formats.js";
import { createQuizQuestionSession, advanceQuizQuestionSession, submitQuizQuestionAnswer, validateQuizQuestionAnswer, quizQuestionSessionView } from "../src/quiz/question-session.js";
const source={format:"locate",status:"published",prompt:"Nomme le jeu puis situe cette salle",categoryId:"game",difficulty:"medium",points:100,mediaId:"a".repeat(64)+".png",targetMediaId:"b".repeat(64)+".png",explanation:"La salle de Portal 2",source:"Fixture",verifiedAt:"2026-12-17",solution:{aspect:2,falloff:.2,region:{type:"rectangle",x:.4,y:.3,width:.2,height:.4},reference:"Portal 2",variants:["Portal II"],recognitionWeight:.5}};
const question=()=>normalizeQuizQuestion(source,null,"author");
const command=(s,playerId,extra)=>({playerId,sessionId:s.id,phaseNumber:s.phaseNumber,...extra});
function session(mode="host") {return advanceQuizQuestionSession(createQuizQuestionSession({question:question(),players:[{id:"a"},{id:"b"},{id:"c"}],hostId:"a",arbiterId:"b",rules:{powersEnabled:false,speedWeight:0,validationMode:mode,preparationMs:1000,validationVoteMs:5000,durations:{locate:5000}},now:0}),1000);}
test("dual format requires an official name and validates variants and score weights",()=>{
 for(const patch of [{reference:""},{recognitionWeight:0},{recognitionWeight:1},{recognitionWeight:".5"},{variants:["portal 2"]},{variants:Array(21).fill("bad")}]) assert.throws(()=>normalizeQuizQuestion({...source,solution:{...source.solution,...patch}},null,"author"),{status:400});
 const q=question(), view=publicQuizQuestion(q);assert.equal(view.identify,true);assert.equal(view.solution,undefined);assert.equal(JSON.stringify(view).includes("Portal"),false);
 assert.deepEqual(normalizeQuizAnswer(q,{text:" Portal II ",x:.5,y:.5,score:999}),{text:"Portal II",x:.5,y:.5});
 assert.deepEqual(normalizeQuizAnswer(q,{text:"Portal 2"}),{text:"Portal 2"});assert.equal(normalizeQuizAnswer(q,{text:" "}),null);
 for(const input of [{x:.5,y:.5},{text:[],x:.5,y:.5},{text:"jeu",x:.5},{text:"jeu",x:Infinity,y:.5}])assert.throws(()=>normalizeQuizAnswer(q,input),{status:400});
 assert.equal(quizAnswerAccuracy(q,{text:"Portal 2"},true),.5);
 assert.equal(quizAnswerAccuracy(q,{text:"wrong",x:.5,y:.5},false),.5);
 assert(Math.abs(quizAnswerAccuracy(q,{text:"Portal 2",x:.7,y:.5},true)-.75)<1e-10);
 const weighted={...q,solution:{...q.solution,recognitionWeight:.8}};
 assert.equal(quizAnswerAccuracy(weighted,{text:"Portal 2"},true),.8);
 assert.equal(quizAnswerAccuracy(q,{text:"wrong",x:.5,y:.5}),null);
});
test("name and location persist together, reference/variants auto-accept, missing points earn only name credit",()=>{
 let s=session();
 for(const [id,answer] of [["a",{text:"portal ii",x:.5,y:.5}],["b",{text:"Portal 2"}],["c",{text:"",x:.5,y:.5}]])s=submitQuizQuestionAnswer(s,command(s,id,{sequence:1,answer}),1100);
 const resumed=quizQuestionSessionView(JSON.parse(JSON.stringify(s)),"a",1200);assert.deepEqual(resumed.me.answer.value,{text:"portal ii",x:.5,y:.5});assert.equal(resumed.question.solution,undefined);
 s=advanceQuizQuestionSession(s,6000);assert.equal(s.phase,"correction");assert.deepEqual(s.results.map(row=>row.delta),[100,50,50]);
});
test("player votes validate only recognition, preserve distance credit and prohibit self votes",()=>{
 let s=session("players");s=submitQuizQuestionAnswer(s,command(s,"b",{sequence:1,answer:{text:"Jeu inconnu",x:.5,y:.5}}),1100);s=advanceQuizQuestionSession(s,6000);assert.equal(s.phase,"validation");
 assert.throws(()=>validateQuizQuestionAnswer(s,command(s,"b",{subjectId:"b",correct:true}),6001),{status:403});
 s=validateQuizQuestionAnswer(s,command(s,"a",{subjectId:"b",correct:false}),6001);s=validateQuizQuestionAnswer(s,command(s,"c",{subjectId:"b",correct:true}),6002);
 assert.equal(s.phase,"correction");assert.equal(s.results.find(row=>row.playerId==="b").delta,50);
 let timed=session("players");timed=submitQuizQuestionAnswer(timed,command(timed,"b",{sequence:1,answer:{text:"inconnu",x:.7,y:.5}}),1100);timed=advanceQuizQuestionSession(timed,11000);assert.equal(timed.phase,"correction");assert.equal(timed.results.find(row=>row.playerId==="b").delta,25);
});
test("legacy image-only snapshots keep working without inventing a game name",()=>{
 const legacy=structuredClone(source);delete legacy.solution.reference;delete legacy.solution.variants;delete legacy.solution.recognitionWeight;
 const q=normalizeQuizQuestion(legacy,legacy,"author",{historical:true});assert.equal(q.identify,undefined);assert.equal(quizAnswerAccuracy(q,{x:.5,y:.5}),1);
 assert.throws(()=>normalizeQuizQuestion(legacy,legacy,"author"),{status:400});
});
