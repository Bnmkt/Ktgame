import assert from "node:assert/strict";
import test from "node:test";
import { createQuizRoom, createQuizPlayer, startQuizRoom, advanceQuizRoom, quizRoomView, quizRoomAction, quizRoomPresence } from "../src/quiz/match.js";
import { normalizeQuizRules } from "../src/quiz/settings.js";
import { normalizeQuizPresentation } from "../src/quiz/presentation.js";
import { createQuizStore } from "../src/quiz/store.js";

const categories = [{ id: "a", name: "Science", enabled: true }];
const questions = [0, 1].map(i => ({ id: `q${i}`, revision: 1, status: "published", format: "boolean", categoryId: "a", prompt: "Une question", solution: { value: true }, options: [], points: 10, difficulty: "easy", explanation: "PRIVATE_EXPLANATION", source: "PRIVATE_SOURCE", verifiedAt: "2026-12-15", authorId: "fixture" }));
const context = { questionVersion: id => questions.find(q => q.id === id) };
for (const count of [2, 4, 8, 16]) test(`collective scenes retain full answer time, private correction and persisted resume for ${count} players`, () => {
  const settings = { presentation: normalizeQuizPresentation({compactTransitions:false}), rules: normalizeQuizRules({ powersEnabled: false, totalQuestions: 2, rounds: 2, preparationMs: 1000, correctionMs: 1000, durations: { boolean: 5000 } }) };
  let room = createQuizRoom({ user: { id: "p0", pseudo: "Host" }, input: { capacity: count, themes: ["a"], formats: ["boolean"], totalQuestions: 2, rounds: 2 }, settings, questions, categories, now: 0 });
  for (let i = 1; i < count; i++) room.players.push(createQuizPlayer({ id: `p${i}`, pseudo: `Player ${i}` }));
  room.players.forEach(p => { p.connected = true; p.ready = true; }); room.offlineSince = null;
  room = startQuizRoom(room, settings, questions, categories, 0, context);
  assert.equal(room.phase, "intro"); assert.equal(room.until, 15000); assert.equal(room.session, undefined);
  settings.presentation.introMs = 0; assert.equal(room.presentation.introMs, 15000);
  const phases = new Set();
  for (let now = 0; now < 100000 && room.status === "playing"; now += 100) {
    const restored = advanceQuizRoom(JSON.parse(JSON.stringify(room)), now, context);
    const live = advanceQuizRoom(room, now, context);
    assert.deepEqual([restored.phase, restored.until, restored.session?.phase, restored.session?.startedAt, restored.session?.question.id], [live.phase, live.until, live.session?.phase, live.session?.startedAt, live.session?.question.id]); room = restored;
    phases.add(room.phase === "question" ? room.session.phase : room.phase);
    const publicView = quizRoomView(room, null, now);
    if (["intro", "round-intro"].includes(room.phase)) assert.equal(publicView.session, undefined);
    if (room.session?.phase === "question-intro") { assert.equal(room.session.startedAt, null); assert.equal(publicView.session.question.solution, undefined); }
    if (room.session?.phase === "answer") {
      assert.equal(room.session.collectiveDeadline - room.session.startedAt, 5000);
      if (!room.session.answers.p0.sequence) room = quizRoomAction(room, "p0", { type: "answer", sessionId: room.session.id, phaseNumber: room.session.phaseNumber, sequence: 1, answer: { value: true } }, now, context);
    }
    if (room.session?.phase === "locked") {
      assert.equal(room.session.results, null); assert(!JSON.stringify(publicView.session).includes("PRIVATE_"));
      assert.throws(() => quizRoomAction(room, "p0", { type: "answer", sessionId: room.session.id, phaseNumber: room.session.phaseNumber, sequence: 2, answer: { value: false } }, now, context), { status: 409 });
    }
  }
  assert.equal(room.status, "finished"); assert.equal(room.history.length, 2);
  for (const phase of ["intro", "round-intro", "question-intro", "answer", "locked", "correction", "summary"]) assert(phases.has(phase), phase);
  assert.equal(room.players[0].score, 20);
});
test("presentation settings validate durations and asset references without rewriting active rooms", () => {
  for (const value of [-1, 30001, NaN, "2000"]) assert.throws(() => normalizeQuizPresentation({ introMs: value }), { status: 400 });
  assert.throws(() => normalizeQuizPresentation({ assets: { background: "javascript:alert(1)" } }), { status: 400 });
  for (const config of [{ projectorCount: 0 }, { projectorCount: 13 }, { projectorAngle: 41 }, { lightColors: ["red"] }, { lightColors: ["#ffffff", "#000000", "#123456"] }]) assert.throws(() => normalizeQuizPresentation(config), { status: 400 });
  const lights = normalizeQuizPresentation({ projectorCount: 8, projectorAngle: 30, lightColors: ["#FFD276", "#175CFF"] });
  assert.equal(lights.projectorCount, 8); assert.deepEqual(lights.lightColors, ["#FFD276", "#175CFF"]);
  const db = createQuizStore(":memory:");
  try { const config = db.updateSettings({ presentation: { introMs: 12000, preset: "christmas" } }, "admin"); assert.equal(config.presentation.introMs, 12000); assert.equal(db.settings().presentation.preset, "christmas"); } finally { db.close(); }
});

test("compact transitions combine opening and round announcements without shortening answers", () => {
 const settings={presentation:normalizeQuizPresentation(),rules:normalizeQuizRules({powersEnabled:false,totalQuestions:2,rounds:2,correctionMs:1000,durations:{boolean:5000}})};
 let room=createQuizRoom({user:{id:"p0",pseudo:"Host"},input:{themes:["a"],formats:["boolean"],totalQuestions:2,rounds:2},settings,questions,categories,now:0});
 room.players.push(createQuizPlayer({id:"p1",pseudo:"Player"}));room.players.forEach(p=>{p.connected=true;p.ready=true;});room.offlineSince=null;
 room=startQuizRoom(room,settings,questions,categories,0,context);assert.equal(room.until,3000);
 const phases=new Set();
 for(let now=0;now<60000&&room.status==="playing";now+=100){room=advanceQuizRoom(room,now,context);phases.add(room.session?.phase??room.phase);if(room.session?.phase==="answer")assert.equal(room.session.collectiveDeadline-room.session.startedAt,5000);}
 assert.equal(room.status,"finished");assert.equal(room.history.length,2);assert(!phases.has("round-intro"));assert(!phases.has("question-intro"));
});

test("host-controlled progression persists correction, guards stale commands and transfers with the host",()=>{
 const settings={presentation:{enabled:false},rules:normalizeQuizRules({powersEnabled:false,totalQuestions:2,rounds:2,correctionMs:1000,durations:{boolean:5000}})};
 let room=createQuizRoom({user:{id:"p0",pseudo:"Host"},input:{hostAdvance:true,themes:["a"],formats:["boolean"],totalQuestions:2,rounds:2},settings,questions,categories,now:0});
 room.players.push(createQuizPlayer({id:"p1",pseudo:"Player"}));room.players.forEach(p=>{p.connected=true;p.ready=true;});room.offlineSince=null;
 room=startQuizRoom(room,settings,questions,categories,0,context);
 room=advanceQuizRoom(room,6000,context);assert.equal(room.session.phase,"correction");assert.equal(room.until,null);
 const points=room.players.map(p=>p.score);room=advanceQuizRoom(JSON.parse(JSON.stringify(room)),100000,context);
 assert.equal(room.session.phase,"correction");assert.equal(room.history.length,1);assert.deepEqual(room.players.map(p=>p.score),points);
 const command={type:"next",sessionId:room.session.id,phaseNumber:room.session.phaseNumber};
 assert.throws(()=>quizRoomAction(room,"p1",command,100001,context),{status:403});
 assert.throws(()=>quizRoomAction(room,"p0",{...command,sessionId:"old"},100001,context),{status:409});
 room=quizRoomPresence(room,"p0",false,100002);assert.equal(room.ownerId,"p1");
 room=quizRoomAction(room,"p1",command,100003,context);assert.equal(room.phase,"summary");assert.equal(room.until,null);
 assert.throws(()=>quizRoomAction(room,"p1",command,100004,context),{status:409});
 room=advanceQuizRoom(JSON.parse(JSON.stringify(room)),200000,context);assert.equal(room.phase,"summary");
 room=quizRoomAction(room,"p1",{type:"next",round:1,phase:"summary"},200001,context);assert.equal(room.session.phase,"answer");assert.equal(room.session.startedAt,200001);
 room=advanceQuizRoom(room,210000,context);assert.equal(room.session.phase,"correction");assert.equal(room.history.length,2);
 room=quizRoomAction(room,"p1",{type:"next",sessionId:room.session.id,phaseNumber:room.session.phaseNumber},210001,context);
 room=quizRoomAction(room,"p1",{type:"next",round:2,phase:"summary"},210002,context);assert.equal(room.status,"finished");assert.equal(room.history.length,2);
});
