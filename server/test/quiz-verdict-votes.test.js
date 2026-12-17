import assert from "node:assert/strict";
import test from "node:test";
import { createQuizQuestionSession, advanceQuizQuestionSession, confirmQuizQuestionPower, submitQuizQuestionAnswer, validateQuizQuestionAnswer, transferQuizQuestionHost, quizQuestionSessionView, joinQuizQuestionSession } from "../src/quiz/question-session.js";

const question = (format = "qcm") => ({ id: "question", revision: 1, status: "published", format, points: 100,
  prompt: "Énoncé officiel", explanation: "Explication privée jusqu’au verrouillage", source: "https://source.example.test",
  verifiedAt: "2026-12-04", categoryId: "science", difficulty: "medium", authorId: "author",
  options: ["a", "b", "c", "d"].map(id => ({ id, text: `Option ${id}` })),
  solution: format === "free" ? { reference: "Référence officielle" } : { optionIds: ["a"] } });
const create = (format = "qcm", count = 2) => createQuizQuestionSession({ question: question(format),
  players: Array.from({ length: count }, (_, i) => ({ id: `p${i}`, pseudo: `Joueur ${i}`, inventory: ["sabotage", "extra-time", "silence", "shuffle"], score: 100 })), hostId: "p0", now: 0 });
const command = (session, playerId, extra = {}) => ({ sessionId: session.id, phaseNumber: session.phaseNumber, playerId, ...extra });
const answer = (session, playerId, at, ids = ["a"], sequence = 1) => submitQuizQuestionAnswer(session, command(session, playerId, { sequence, answer: { optionIds: ids } }), at);


function voting(count = 3, subject = "p0") {
  let s = createQuizQuestionSession({question:question("free"),players:Array.from({length:count},(_,i)=>({id:`p${i}`,pseudo:`Joueur ${i}`,inventory:[]})),hostId:"p0",arbiterId:"p1",rules:{validationMode:"players",validationVoteMs:5000},now:0});
  s=advanceQuizQuestionSession(s,8000);
  s=submitQuizQuestionAnswer(s,command(s,subject,{sequence:1,answer:{text:"Variante à valider"}}),9000);
  return advanceQuizQuestionSession(s,38000);
}
const vote=(s,id,correct,subjectId="p0",at=38001)=>validateQuizQuestionAnswer(s,command(s,id,{subjectId,correct}),at);
test("host response ties use the persisted independent arbiter and prohibit self votes",()=>{
 let s=voting();assert.equal(s.phase,"validation");assert.equal(s.until,43000);
 assert.throws(()=>vote(s,"p0",true),{status:403});assert.throws(()=>vote(s,"spectator",true),{status:403});
 s=vote(s,"p1",true);assert.throws(()=>vote(s,"p1",false),{status:409});
 const view=quizQuestionSessionView(s,"p2",38002);assert.equal(view.ballots[0].myVote,null);assert.equal(JSON.stringify(view).includes('validationVotes'),false);
 s=transferQuizQuestionHost(JSON.parse(JSON.stringify(s)),"p2");
 s=vote(s,"p2",false);assert.equal(s.phase,"correction");assert.equal(s.verdicts.p0,true);
 let rejected=vote(voting(),"p1",false);rejected=vote(rejected,"p2",true);assert.equal(rejected.verdicts.p0,false);
});
test("ordinary ties double the host vote, and arbiter still cannot vote for himself",()=>{
 let s=voting(3,"p1");assert.throws(()=>vote(s,"p1",true,"p1"),{status:403});s=vote(s,"p0",true,"p1");s=vote(s,"p2",false,"p1");assert.equal(s.verdicts.p1,true);
});
test("majority prevails over tie breaker; timeouts and late arrivals cannot block validation",()=>{
 let s=voting(4);s=vote(s,"p1",true);s=vote(s,"p2",false);s=vote(s,"p3",false);assert.equal(s.verdicts.p0,false);
 s=voting();s=joinQuizQuestionSession(s,{id:"late",pseudo:"Late",inventory:[],score:0});assert.throws(()=>vote(s,"late",true),{status:403});
 s=vote(s,"p2",true);s=advanceQuizQuestionSession(s,43000);assert.equal(s.verdicts.p0,true);assert.equal(s.results.find(row=>row.playerId==="late").participated,false);
 assert.equal(advanceQuizQuestionSession(voting(),43000).verdicts.p0,false);
 assert.throws(()=>vote(voting(),"p1",true,"p0",43000),{status:409});
 let two=voting(2);two=vote(two,"p1",true);assert.equal(two.phase,"correction");
});
test("only unmatched free responses need votes; host-only validation stays available",()=>{
 let s=createQuizQuestionSession({question:{...question("free"),solution:{reference:"Exact",variants:["Exact"]}},players:[{id:"p0",inventory:[]},{id:"p1",inventory:[]}],hostId:"p0",arbiterId:"p1",rules:{validationMode:"players"},now:0});
 s=advanceQuizQuestionSession(s,8000);s=submitQuizQuestionAnswer(s,command(s,"p0",{sequence:1,answer:{text:"exact"}}),9000);assert.equal(advanceQuizQuestionSession(s,38000).phase,"correction");
 s=advanceQuizQuestionSession(create("free"),8000);s=submitQuizQuestionAnswer(s,command(s,"p1",{sequence:1,answer:{text:"Variante"}}),9000);s=advanceQuizQuestionSession(s,38000);assert.throws(()=>vote(s,"p1",true,"p1"),{status:403});s=vote(s,"p0",true,"p1");assert.equal(s.verdicts.p1,true);
});
