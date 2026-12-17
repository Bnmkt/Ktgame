import test from "node:test";
import assert from "node:assert/strict";
import { quizLocationIssue, quizLocationAccuracy, quizLocationDistance } from "../../client/src/features/quiz/quiz-location.js";
import { normalizeQuizQuestion, publicQuizQuestion } from "../src/quiz/questions.js";
import { normalizeQuizAnswer } from "../src/quiz/formats.js";
import { normalizeQuizRules } from "../src/quiz/settings.js";
import { createQuizStore } from "../src/quiz/store.js";
import { createQuizQuestionSession, advanceQuizQuestionSession, submitQuizQuestionAnswer, quizQuestionSessionView } from "../src/quiz/question-session.js";
const media="a".repeat(64)+".png", target="b".repeat(64)+".png";
const solution=(region,aspect=2)=>({region,aspect,falloff:.2});
const rect=solution({type:"rectangle",x:.4,y:.3,width:.2,height:.4});
const question=(format="pinpoint")=>({format,status:"published",prompt:"Localise ce lieu",categoryId:"test",difficulty:"medium",points:100,mediaId:media,targetMediaId:target,solution:format === "locate" ? {...rect, reference:"Portal 2",variants:["Portal II"],recognitionWeight:.5}:rect,explanation:"La zone correspond au lieu.",source:"Fixture",verifiedAt:"2026-12-17"});
test("rectangles and circles score by distance to their boundary in image coordinates",()=>{
 assert.equal(quizLocationIssue(rect),"");assert.equal(quizLocationAccuracy(rect,{x:.5,y:.5}),1);
 assert(Math.abs(quizLocationAccuracy(rect,{x:.7,y:.5})-.5)<1e-10);
 assert.equal(quizLocationAccuracy(rect,{x:.9,y:.5}),0);
 // Equal physical distances on a 2:1 image, including a rectangle corner.
 assert(Math.abs(quizLocationDistance(rect,{x:.7,y:.7})-quizLocationDistance(rect,{x:.6,y:.9}))<1e-10);
 assert(Math.abs(quizLocationDistance(rect,{x:.7,y:.9})-Math.hypot(.1,.1))<1e-10);
 for(const aspect of [.5,1,2]) {
  const circle=solution({type:"circle",x:.5,y:.5,radius:.1},aspect);
  assert.equal(quizLocationIssue(circle),"");assert.equal(quizLocationAccuracy(circle,{x:.5,y:.5}),1);
 }
});
test("concave polygons use the nearest segment and reject malformed/self-crossing zones",()=>{
 const polygon=solution({type:"polygon",points:[{x:.1,y:.1},{x:.9,y:.1},{x:.9,y:.3},{x:.3,y:.3},{x:.3,y:.9},{x:.1,y:.9}]},1);
 assert.equal(quizLocationIssue(polygon),"");assert.equal(quizLocationAccuracy(polygon,{x:.2,y:.8}),1);assert.equal(quizLocationAccuracy(polygon,{x:.7,y:.7}),0);
 assert(Math.abs(quizLocationAccuracy(polygon,{x:.4,y:.6})-.5)<1e-10);
 for(const bad of [{...rect,falloff:0},{...rect,aspect:Infinity},solution({type:"rectangle",x:0,y:0,width:0,height:1}),solution({type:"circle",x:0,y:0,radius:.1}),solution({type:"polygon",points:[{x:0,y:0},{x:1,y:1},{x:0,y:1},{x:1,y:0}]}),solution({type:"polygon",points:[{x:0,y:0},{x:.5,y:.5},{x:1,y:1}]})]) assert(quizLocationIssue(bad));
});
test("one stored question retains both images, revision and export payload; private solution is projected away",()=>{
 const store=createQuizStore(":memory:");try {
  const category=store.saveCategory({name:"Location"},"author");
  const saved=store.saveQuestion({...question("locate"),categoryId:category.id},"author");
  assert.equal(store.questions().length,1);assert.equal(saved.mediaId,media);assert.equal(saved.targetMediaId,target);
  assert.equal(store.questionVersion(saved.id,1).targetMediaId,target);
  const projected=publicQuizQuestion(saved);assert.equal(projected.solution,undefined);assert.equal(projected.targetMediaId,target);
  assert.deepEqual(normalizeQuizQuestion(JSON.parse(JSON.stringify(saved)),null,"author").solution,saved.solution);
 } finally {store.close();}
});
test("coordinates reject forged payloads; deadlines, reconnection, spectators and fractional scoring remain authoritative",()=>{
 for(const format of ["pinpoint"]) {
  const q=normalizeQuizQuestion(question(format),null,"author");
  for(const answer of [{x:-.1,y:.5},{x:1.1,y:0},{x:".5",y:.5},{x:NaN,y:.5},{x:.5},{optionIds:[]}]) assert.throws(()=>normalizeQuizAnswer(q,answer),{status:400});
  assert.deepEqual(normalizeQuizAnswer(q,{x:.5,y:.5,accuracy:1,score:999}),{x:.5,y:.5});
  let s=createQuizQuestionSession({question:q,players:[{id:"a"},{id:"b"}],hostId:"a",now:0,rules:{powersEnabled:false,speedWeight:0,preparationMs:1000,durations:{[format]:5000}}});
  assert.equal(quizQuestionSessionView(s,"a",0).question.solution,undefined);
  s=advanceQuizQuestionSession(s,1000);
  const cmd={playerId:"a",sessionId:s.id,phaseNumber:s.phaseNumber,sequence:1,answer:{x:.7,y:.5}};
  assert.throws(()=>submitQuizQuestionAnswer(s,{...cmd,playerId:"spectator"},1100),{status:403});
  s=submitQuizQuestionAnswer(s,cmd,1100);
  const restored=quizQuestionSessionView(JSON.parse(JSON.stringify(s)),"a",2000);
  assert.deepEqual(restored.me.answer.value,cmd.answer);assert.equal(restored.question.solution,undefined);
  assert.equal(quizQuestionSessionView(s,"b",2000).players[0].answer,undefined);
  assert.throws(()=>submitQuizQuestionAnswer(s,{...cmd,sequence:2},6000),{status:409});
  s=advanceQuizQuestionSession(s,6000);assert.equal(s.phase,"correction");assert.equal(s.results[0].delta,50);assert.equal(s.results[1].delta,0);assert.deepEqual(quizQuestionSessionView(s,"a",6000).question.solution,rect);
 }
 const old=normalizeQuizRules({});delete old.durations.pinpoint;delete old.durations.locate;
 assert.equal(normalizeQuizRules({},old).durations.locate,45000);
});
