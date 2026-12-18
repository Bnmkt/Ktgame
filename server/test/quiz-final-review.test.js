import { leaveQuizRoom, quizRoomPresence } from "../src/quiz/match.js";
import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { Server } from "socket.io";
import { createQuizStore } from "../src/quiz/store.js";
import { createQuizRuntime } from "../src/quiz/runtime.js";
const { io } = createRequire(new URL("../../client/package.json", import.meta.url))("socket.io-client");

async function fixture(count = 2, format = "qcm", runtimeOptions = {}) {
  const store = createQuizStore(":memory:"), app = express(); app.use(express.json());
  let now = 1000;
  const users = Object.fromEntries(Array.from({ length: count + 1 }, (_, index) => [`p${index}`, { id: `p${index}`, pseudo: `Player ${index}`, active: true, sessionVersion: 0 }]));
  const category = store.saveCategory({ name: "Maths" }, "admin");
  for (let i = 0; i < 3; i++) store.saveQuestion({ format, status: "published", prompt: `Question ${i}`, categoryId: category.id, points: 100, source: "PRIVATE_SOURCE", explanation: "PRIVATE_EXPLANATION", verifiedAt: "2026-12-04", options: [{ id: "a", text: "Alpha" }, { id: "b", text: "Beta" }], solution: format === "free" ? { reference: "PRIVATE_REFERENCE" } : { optionIds: ["a"] } }, "admin");
  // Keep the legacy timing contract covered; presentation-specific cases enable it explicitly below.
  store.updateSettings({ enabled: true, presentation: { enabled: false }, rules: { totalQuestions: 1, rounds: 1, preparationMs: 1000, draftMs: 1000, correctionMs: 1000, durations: { qcm: 5000, free: 5000 } } }, "admin");
  const auth = (req, res, next) => { if (!users[req.get("x-user")]) return res.status(401).json({ error: "Auth" }); req.auth = { id: req.get("x-user") }; next(); };
  const server = createServer(app), sockets = new Server(server); const paid = [];
  const runtime = createQuizRuntime({ app, io: sockets, auth, store, getUser: id => users[id], now: () => now, autoTick: false, creditTokens: award => paid.push(award.id), ...runtimeOptions });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); const url = `http://127.0.0.1:${server.address().port}`, clients = [];
  const request = async (id, route, body, method = "POST") => {
    const response = await fetch(url + "/api/quiz" + route, { method: body === undefined ? "GET" : method, headers: { "x-user": id, "Content-Type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json() };
  };
  const connect = async (id, code, spectator = false) => {
    const ticket = await request(id, `/rooms/${code}/stream`, { spectator }); assert.equal(ticket.status, 200);
    const client = io(url + "/quiz", { autoConnect: false, transports: ["websocket"], auth: ticket.data }); clients.push(client);
    await new Promise((resolve, reject) => { client.once("quiz-room", resolve); client.once("connect_error", reject); client.connect(); }); return client;
  };
  const close = async () => { for (const client of clients) client.disconnect(); runtime.close(); await new Promise(resolve => sockets.close(resolve)); if (server.listening) await new Promise(resolve => server.close(resolve)); store.close(); };
  return { store, users, request, connect, paid, close, tick: at => { now = at; runtime.tick(); }, time: at => { now = at; }, category };
}
const action = async (f, id, code, payload) => { await new Promise(resolve => setTimeout(resolve, 110)); return f.request(id, `/rooms/${code}/actions`, { requestId: randomUUID(), ...payload }); };


async function reviewFixture(victory="score") {
 const f=await fixture(3,"free");try { f.store.updateSettings({rules:{powersEnabled:false,validationMode:"players",validationVoteMs:5000},rewards:[100,50,...Array(14).fill(0)]},"admin");
 const created=await f.request("p0","/rooms",{totalQuestions:1,rounds:1,capacity:4,finalReview:true,victory});assert.equal(created.status,200);const code=created.data.code;
 for(const id of ["p0","p1","p2"]){if(id!=="p0")await f.request(id,`/rooms/${code}/join`,{});await f.connect(id,code);await action(f,id,code,{type:"ready"});}
 let response=await f.request("p0",`/rooms/${code}/start`,{});assert.equal(response.status,200);const arbiter=response.data.arbiterId;assert.ok(["p1","p2"].includes(arbiter));
 f.tick(2000);let session=f.store.room(code).session;assert.equal(session.phase,"answer");
 assert.equal((await action(f,"p0",code,{type:"answer",sessionId:session.id,phaseNumber:session.phaseNumber,sequence:1,answer:{text:"Réponse hôte"}})).status,200);
 f.tick(7000);session=f.store.room(code).session;assert.equal(session.phase,"validation");
 for(const id of ["p1","p2"]){response=await action(f,id,code,{type:"validate",subjectId:"p0",correct:id===arbiter,sessionId:session.id,phaseNumber:session.phaseNumber});assert.equal(response.status,200);}
 assert.equal(f.store.room(code).session.verdicts.p0,true);
 f.tick(9000);assert.equal(f.store.room(code).phase,"adjustment");return {...f,code,arbiter};
 } catch(error) { await f.close(); throw error; }
}
test("adjustments alter final winners and rewards exactly once, with server permissions and immutable audit",async()=>{
 const f=await reviewFixture();try {
 const {code}=f;assert.equal(f.store.profile("p0").games,0);assert.equal(f.paid.length,0);
 const payload={type:"adjust-score",subjectId:"p1",delta:200,adjustmentVersion:0};
 assert.equal((await action(f,"p1",code,payload)).status,403);assert.equal((await action(f,"p3",code,payload)).status,403);
 assert.equal((await f.request("p3",`/rooms/${code}/join`,{})).status,409);
 for(const delta of [0,1.5,1000001,"50"]){assert.equal((await action(f,"p0",code,{...payload,delta})).status,400);}
 const requestId=randomUUID();let response=await action(f,"p0",code,{...payload,requestId});assert.equal(response.status,200,JSON.stringify(response.data));assert.equal(response.data.ranking[0].id,"p1");
 response=await action(f,"p0",code,{...payload,requestId});assert.equal(response.data.adjustments.length,1);assert.equal(response.data.adjustments[0].reason,"Ajustement de l’hôte");
 assert.equal((await action(f,"p0",code,{type:"finalize-results",adjustmentVersion:0})).status,409);
 response=await action(f,"p0",code,{...payload,delta:-100,subjectId:"p0",adjustmentVersion:1});assert.equal(response.status,200);assert.equal(response.data.players.find(row=>row.id==="p0").score,0);
 const committed=f.store.room(code);assert.equal(committed.adjustments.length,2);assert.equal(f.store.profile("p1").games,0);
 response=await action(f,"p0",code,{type:"finalize-results",adjustmentVersion:2});assert.equal(response.status,200);assert.equal(response.data.status,"finished");assert.equal(response.data.ranking[0].id,"p1");
 assert.equal(f.store.profile("p1").wins,1);assert.equal(f.store.profile("p0").wins,0);assert.equal(response.data.players.find(row=>row.id==="p1").score,200);
 const profile=f.store.profile("p1");f.tick(200000);assert.deepEqual(f.store.profile("p1"),profile);assert.equal(new Set(f.paid).size,f.paid.length);
 assert.equal((await action(f,"p0",code,{...payload,adjustmentVersion:2})).status,409);
 }finally{await f.close();}
});
test("round victory adjustments recalculate round wins and auto finalize even if everyone leaves",async()=>{
 const f=await reviewFixture("rounds");try {
 const payload={type:"adjust-score",subjectId:"p1",delta:200,reason:"Réponse acceptée",adjustmentVersion:0};
 assert.equal((await action(f,"p0",f.code,payload)).status,400);
 let response=await action(f,"p0",f.code,{...payload,round:1});assert.equal(response.status,200);assert.equal(response.data.ranking[0].id,"p1");assert.equal(response.data.ranking[0].roundWins,1);
 for(const id of ["p0","p1","p2"])await f.request(id,`/rooms/${f.code}/leave`,{});
 assert.equal(f.store.room(f.code).players.some(row=>row.abandoned),false);
 f.tick(200000);assert.equal(f.store.room(f.code).status,"finished");assert.equal(f.store.profile("p1").wins,1);
 }finally{await f.close();}
});

test("arbiter succession preserves the original draw and excludes abandoned players and the current host",()=>{
 const room={status:"playing",phase:"question",ownerId:"p0",arbiterId:"p1",arbiterOrder:["p1","p2","p3","p0"],rules:{validationMode:"players"},offlineSince:null,players:["p0","p1","p2","p3"].map(id=>({id,connected:true,abandoned:false}))};
 const left=leaveQuizRoom(room,"p1",1000);assert.equal(left.arbiterId,"p2");assert.deepEqual(left.arbiterOrder,room.arbiterOrder);
 const restored=quizRoomPresence(JSON.parse(JSON.stringify(left)),"p0",false,1001);assert.equal(restored.ownerId,"p2");assert.equal(restored.arbiterId,"p3");
});
