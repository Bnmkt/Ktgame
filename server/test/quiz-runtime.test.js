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
const action = (f, id, code, payload) => f.request(id, `/rooms/${code}/actions`, { requestId: randomUUID(), ...payload });

test("universe availability follows opening, maintenance and individual access without granting Casino editors Quiz administration", async () => {
  const f = await fixture(2, "qcm", { featureAccess: (user, feature) => ({ allowed: user.id !== "p1" || feature !== "game:kt-quiz" }) });
  try {
    f.users.p0.admin = true; f.users.p2.editor = true;
    assert.deepEqual((await f.request("p0", "/access")).data, { available: true, canManage: true });
    assert.deepEqual((await f.request("p1", "/access")).data, { available: false, canManage: false });
    assert.deepEqual((await f.request("p2", "/access")).data, { available: true, canManage: false });
    assert.equal((await f.request("p1", "/rooms", {})).status, 403);
    f.store.updateSettings({ enabled: false }, "admin");
    assert.deepEqual((await f.request("p0", "/access")).data, { available: false, canManage: true });
    f.store.updateSettings({ enabled: true, maintenance: true }, "admin");
    assert.equal((await f.request("p0", "/access")).data.available, false);
    f.store.updateSettings({ maintenance: false }, "admin"); f.users.p2.active = false;
    assert.equal((await f.request("p2", "/access")).data.available, false);
    assert.equal((await f.request("unknown", "/access")).status, 401);
  } finally { await f.close(); }
});

test("sixteen real WebSocket clients finish a game with private views, stable scoring and exactly-once progression", async () => {
  const f = await fixture(16);
  try {
    let response = await f.request("p0", "/rooms", { totalQuestions: 1, rounds: 1, capacity: 16 }); assert.equal(response.status, 200);
    const code = response.data.code;
    await f.connect("p0", code);
    for (let i = 1; i < 16; i++) { assert.equal((await f.request(`p${i}`, `/rooms/${code}/join`, {})).status, 200); await f.connect(`p${i}`, code); }
    assert.equal((await f.request("p16", `/rooms/${code}/join`, {})).status, 409);
    const observer = await f.connect("p16", code); let observerView;
    observer.on("quiz-room", data => { observerView = data; });
    const ready = await Promise.all(Array.from({ length: 16 }, (_, i) => action(f, `p${i}`, code, { type: "ready" })));
    assert.ok(ready.every(row => row.status === 200));
    assert.equal((await f.request("p1", `/rooms/${code}/start`, {})).status, 403);
    response = await f.request("p0", `/rooms/${code}/start`, {}); assert.equal(response.status, 200, JSON.stringify(response.data));
    f.tick(2000); f.tick(3000);
    const current = (await f.request("p0", `/rooms/${code}`)).data;
    assert.equal(current.session.phase, "answer"); assert.equal(current.session.question.solution, undefined);
    const answers = await Promise.all(Array.from({ length: 16 }, (_, i) => action(f, `p${i}`, code, { type: "answer", sessionId: current.session.id, phaseNumber: current.session.phaseNumber, sequence: 1, answer: { optionIds: [i % 2 ? "b" : "a"] } })));
    assert.ok(answers.every(row => row.status === 200), JSON.stringify(answers.find(row => row.status !== 200)));
    assert.equal(f.store.room(code).session.phase, "answer");
    const view = (await f.request("p1", `/rooms/${code}`)).data;
    assert.equal(JSON.stringify(view).includes("PRIVATE_"), false); assert.equal(view.players[0].answer, undefined); assert.equal(view.session.players[0].answer, undefined);
    assert.equal((await action(f, "p16", code, { type: "answer", sessionId: current.session.id, phaseNumber: current.session.phaseNumber, sequence: 1, answer: { optionIds: ["a"] } })).status, 403);
    await new Promise(resolve => setTimeout(resolve, 20)); assert.equal(observerView.me, undefined); assert.equal(observerView.session.me, undefined);
    f.tick(8000); assert.equal(f.store.room(code).session.phase, "correction");
    f.tick(9000); f.tick(10000); assert.equal(f.store.room(code).status, "finished");
    const profile = f.store.profile("p0"); assert.equal(profile.games, 1); assert.ok(profile.xp > 0);
    f.tick(20000); assert.deepEqual(f.store.profile("p0"), profile); assert.equal(new Set(f.paid).size, f.paid.length); assert.equal(f.paid.length, 16);
  } finally { await f.close(); }
});

test("lost acknowledgements do not toggle readiness twice", async () => {
  const f = await fixture();
  try {
    const created = await f.request("p0", "/rooms", { totalQuestions: 1, rounds: 1 }); const code = created.data.code;
    const payload = { type: "ready", requestId: randomUUID() };
    assert.equal((await f.request("p0", `/rooms/${code}/actions`, payload)).data.players[0].ready, true);
    assert.equal((await f.request("p0", `/rooms/${code}/actions`, payload)).data.players[0].ready, true);
    assert.equal(f.store.room(code).players[0].ready, true);
    assert.equal((await f.request("unknown", `/rooms/${code}`)).status, 401);
    assert.equal((await f.request("p0", "/rooms", {})).status, 409);
  } finally { await f.close(); }
});

test("host disconnect transfers manual validation; reconnection restores the same question", async () => {
  const f = await fixture(2, "free");
  try {
    const code = (await f.request("p0", "/rooms", { totalQuestions: 1, rounds: 1 })).data.code;
    const host = await f.connect("p0", code); await f.request("p1", `/rooms/${code}/join`, {}); await f.connect("p1", code);
    await action(f, "p0", code, { type: "ready" }); await action(f, "p1", code, { type: "ready" }); await f.request("p0", `/rooms/${code}/start`, {});
    f.tick(2000); f.tick(3000); const session = f.store.room(code).session;
    await action(f, "p0", code, { type: "answer", sessionId: session.id, phaseNumber: session.phaseNumber, sequence: 1, answer: { text: "Réponse" } });
    f.tick(8000); assert.equal(f.store.room(code).session.phase, "validation");
    host.disconnect(); await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(f.store.room(code).ownerId, "p1");
    await f.connect("p0", code); assert.equal(f.store.room(code).session.id, session.id); assert.equal(f.store.room(code).ownerId, "p1");
    const validation = f.store.room(code).session;
    assert.equal((await action(f, "p1", code, { type: "validate", sessionId: session.id, phaseNumber: validation.phaseNumber, subjectId: "p0", correct: true })).status, 200);
    assert.equal(f.store.room(code).session.phase, "correction");
  } finally { await f.close(); }
});

test("a waiting host can leave while the remaining player is offline without orphaning the room", async () => {
  const f = await fixture();
  try {
    const code = (await f.request("p0", "/rooms", { totalQuestions: 1, rounds: 1 })).data.code;
    await f.request("p1", `/rooms/${code}/join`, {});
    assert.equal((await f.request("p0", `/rooms/${code}/leave`, {})).status, 200);
    assert.equal(f.store.room(code).ownerId, "p1");
    await f.connect("p1", code);
    await f.request("p2", `/rooms/${code}/join`, {}); await f.connect("p2", code);
    await action(f, "p1", code, { type: "ready" }); await action(f, "p2", code, { type: "ready" });
    assert.equal((await f.request("p1", `/rooms/${code}/start`, {})).status, 200);
  } finally { await f.close(); }
});

test("late arrivals share the collective deadline and cannot play a card before the next question", async () => {
  const f = await fixture();
  try {
    const code = (await f.request("p0", "/rooms", { totalQuestions: 1, rounds: 1 })).data.code;
    await f.connect("p0", code); await f.request("p1", `/rooms/${code}/join`, {}); await f.connect("p1", code);
    await action(f, "p0", code, { type: "ready" }); await action(f, "p1", code, { type: "ready" });
    await f.request("p0", `/rooms/${code}/start`, {}); f.tick(2000); f.tick(3000); f.time(6000);
    assert.equal((await f.request("p2", `/rooms/${code}/join`, {})).status, 200);
    await f.connect("p2", code);
    const view = (await f.request("p2", `/rooms/${code}`)).data, session = view.session;
    assert.equal(session.me.deadline, 8000); assert.equal(session.me.powerEligible, false);
    assert.equal((await action(f, "p2", code, { type: "answer", sessionId: session.id, phaseNumber: session.phaseNumber, sequence: 1, answer: { optionIds: ["a"] } })).status, 200);
    f.tick(8000); const result = f.store.room(code).history[0].results.find(row => row.playerId === "p2");
    assert.equal(result.elapsedMs, 3000); assert.ok(result.delta > 0);
  } finally { await f.close(); }
});


function customRoom(f, rules = {}, options = {}) {
  return { ambienceId: "custom", configuration: {
    rules: { totalQuestions: 1, rounds: 1, offeredCards: 2, inventorySize: 1, ...rules },
    options: { themes: [f.category.id], ...options }
  } };
}

async function startWithConnections(f, input, total = 3) {
  const created = await f.request("p0", "/rooms", input);
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const { code } = created.data;
  const clients = [];
  for (let i = 0; i < total; i++) {
    if (i) assert.equal((await f.request(`p${i}`, `/rooms/${code}/join`, {})).status, 200);
    clients.push(await f.connect(`p${i}`, code));
    assert.equal((await action(f, `p${i}`, code, { type: "ready" })).status, 200);
  }
  const started = await f.request("p0", `/rooms/${code}/start`, {});
  assert.equal(started.status, 200, JSON.stringify(started.data));
  return { code, clients, started };
}

for (const order of ["host-first", "host-last", "simultaneous", "one-timeout", "two-timeouts", "reconnect"]) {
  test(`power selection starts once with ${order} and keeps player selections private`, async () => {
    const f = await fixture(3);
    try {
      const { code, clients, started } = await startWithConnections(f, customRoom(f));
      const observer = await f.connect("p3", code);
      const views = new Map();
      for (const [index, socket] of [...clients, observer].entries()) socket.on("quiz-room", row => views.set(index, row));
      const key = `/rooms/${code}`;
      const choose = async index => {
        const id = `p${index}`;
        const state = (await f.request(id, key)).data;
        const response = await action(f, id, code, { type: "draft", round: 1, cards: state.me.cards.slice(0, 1) });
        assert.equal(response.status, 200, JSON.stringify(response.data));
      };
      assert.equal(started.data.phase, "draft");
      if (order === "simultaneous") await Promise.all([0, 1, 2].map(choose));
      else {
        const first = order === "host-last" ? 1 : 0;
        await choose(first);
        let room = f.store.room(code);
        assert.equal(room.phase, "draft"); assert.equal(room.session, undefined);
        const observerView = (await f.request("p3", key)).data;
        assert.equal(observerView.me, undefined);
        assert.equal(observerView.players.find(row => row.id === `p${first}`).selectionReady, true);
        assert.equal(JSON.stringify(observerView).includes("inventory"), false);
        if (order === "reconnect") {
          clients[0].disconnect(); await new Promise(resolve => setTimeout(resolve, 25));
          await f.connect("p0", code);
          const resumed = (await f.request("p0", key)).data;
          assert.equal(resumed.me.chosen, true); assert.equal(resumed.until, started.data.until);
        }
        if (order !== "two-timeouts") await choose(first === 0 ? 1 : 2);
        if (order.endsWith("timeout") || order.endsWith("timeouts")) {
          f.tick(started.data.until - 1); assert.equal(f.store.room(code).phase, "draft");
          f.tick(started.data.until);
        } else await choose(first === 0 ? 2 : 0);
      }
      const room = f.store.room(code), sessionId = room.session.id;
      assert.equal(room.phase, "question");
      assert.ok(room.players.every(player => player.inventory.length === 1 && room.offers[player.id].includes(player.inventory[0])));
      f.tick(room.session.until);
      assert.equal(f.store.room(code).session.id, sessionId);
      assert.equal(f.store.room(code).session.phase, "answer");
      await new Promise(resolve => setTimeout(resolve, 25));
      assert.equal(views.get(3)?.session.id, sessionId);
      assert.equal(views.get(3)?.session.me, undefined);
      assert.equal((await f.request("p0", key + "?spectator=1")).data.me, undefined);
    } finally { await f.close(); }
  });
}

test("event snapshots, strict categories and expected counts survive room edits and event deactivation", async () => {
  const f = await fixture();
  try {
    const hidden = f.store.saveCategory({ name: "Excluded", parentId: f.category.id }, "admin");
    const reference = f.store.questions()[0];
    f.store.saveQuestion({ ...reference, categoryId: hidden.id, prompt: "Excluded question" }, "admin");
    const event = f.store.saveAmbience({
      name: "Event de test", type: "event", enabled: true,
      rules: { totalQuestions: 2, rounds: 2, powersEnabled: false },
      options: { themes: [f.category.id], formats: ["qcm"] }
    }, "admin");
    const insufficient = await f.request("p0", "/rooms", customRoom(f, { totalQuestions: 4 }));
    assert.equal(insufficient.status, 409);
    const created = await f.request("p0", "/rooms", { ambienceId: event.id, totalQuestions: 99 });
    assert.equal(created.data.name, "Salon de Player 0");
    assert.equal(created.data.options.totalQuestions, 2);
    const { code } = created.data;
    const updated = await f.request("p0", `/rooms/${code}`, { name: "Salon corrigé", ambienceId: event.id }, "PATCH");
    assert.equal(updated.data.name, "Salon corrigé");
    assert.equal((await f.request("p1", `/rooms/${code}`, customRoom(f), "PATCH")).status, 403);
    await f.connect("p0", code);
    await f.request("p1", `/rooms/${code}/join`, {}); await f.connect("p1", code);
    await action(f, "p0", code, { type: "ready" }); await action(f, "p1", code, { type: "ready" });
    const started = await f.request("p0", `/rooms/${code}/start`, {});
    assert.equal(started.data.phase, "question"); assert.equal(started.data.session.phase, "answer");
    assert.ok(f.store.room(code).reserve.every(row => row.categoryId === f.category.id));
    f.store.setAmbienceAvailability(event.id, { revision: event.revision, enabled: false }, "admin");
    assert.equal((await f.request("p2", "/rooms", { ambienceId: event.id })).status, 409);
    assert.equal((await f.request("p0", `/rooms/${code}`, customRoom(f), "PATCH")).status, 409);
    assert.equal(f.store.room(code).configuration.rules.powersEnabled, false);
    f.tick(30000);
    assert.equal(f.store.room(code).status, "finished"); assert.equal(f.store.room(code).history.length, 2);
  } finally { await f.close(); }
});

test("no compatible power skips the draft even when powers are turned on", async () => {
  const f = await fixture();
  try {
    const powers = Object.fromEntries(Object.keys(f.store.settings().rules.powers).map(id => [id, { enabled: false }]));
    powers.shuffle = { enabled: true, formats: ["order"] };
    const { started } = await startWithConnections(f, customRoom(f, { powers }), 2);
    assert.equal(started.data.session.phase, "answer");
  } finally { await f.close(); }
});

for (const count of [2, 16]) test(`automatic countdown and three rematches keep ${count} players, archives and exactly-once rewards`, async () => {
  const f = await fixture(count);
  try {
    const input = {...customRoom(f, { powersEnabled: false, autoStart: true, autoStartSeconds: 3 }),capacity:count};
    const created = await f.request('p0', '/rooms', input);assert.equal(created.status,200,JSON.stringify(created.data));
    const code = created.data.code;
    for (let i=0;i<count;i++) {if(i) await f.request(`p${i}`, `/rooms/${code}/join`, {});await f.connect(`p${i}`,code);}
    const matches=[];
    for(let n=0;n<3;n++) {
      const at=1000+n*60000; f.time(at);
      for(let i=0;i<count;i++)assert.equal((await action(f,`p${i}`,code,{type:'ready'})).status,200);
      let room=f.store.room(code);assert.equal(room.autoStartAt,at+3000);
      f.tick(at+2999);assert.equal(f.store.room(code).status,'waiting');
      f.tick(at+3000);room=f.store.room(code);assert.equal(room.status,'playing');matches.push(room.matchId);
      f.tick(at+3000);assert.equal(f.store.room(code).matchId,matches[n]);
      assert.equal((await f.request('p0',`/rooms/${code}/start`,{})).status,400);
      f.tick(at+30000);room=f.store.room(code);assert.equal(room.status,'finished');
      const archive=f.store.historyStore.match(room.matchId);assert.equal(archive.history.length,1);
      assert.equal(f.store.profile('p0').games,n+1);
      const command={type:'return-lobby',requestId:randomUUID(),lobbyEpoch:room.lobbyEpoch,matchId:room.matchId};
      assert.equal((await f.request('p1',`/rooms/${code}/actions`,command)).status,200);
      assert.equal((await f.request('p1',`/rooms/${code}/actions`,command)).status,200);
      room=f.store.room(code);assert.equal(room.code,code);assert.equal(room.ownerId,'p0');assert.equal(room.status,'waiting');
      assert.equal(room.players.length,count);assert(room.players.every(row=>!row.ready&&row.score===0&&row.inventory.length===0));
      assert.equal((await action(f,'p0',code,{type:'ready',matchId:matches[n]})).status,409);
      assert.deepEqual(f.store.historyStore.match(matches[n]),archive);
      assert.equal((await f.request('p0',`/rooms/${code}/previous`)).data.id,matches[n]);
      assert.equal((await f.request(`p${count}`,`/rooms/${code}/previous`)).status,404);
      assert(room.roomUsedIds.includes(archive.history[0].question.id));
    }
    assert.equal(new Set(matches).size,3);assert.equal(new Set(f.paid).size,count*3);assert.equal(f.paid.length,count*3);
  } finally {await f.close();}
});

test('automatic countdown cancels on readiness, arrival, disconnection, configuration, leave and host cancellation', async()=>{
 const f=await fixture(3);
 try {
  const input=customRoom(f,{powersEnabled:false,autoStart:true,autoStartSeconds:5});
  const code=(await f.request('p0','/rooms',input)).data.code;
  const host=await f.connect('p0',code);await f.request('p1',`/rooms/${code}/join`,{});await f.connect('p1',code);
  await action(f,'p0',code,{type:'ready'});await action(f,'p1',code,{type:'ready'});assert.equal(f.store.room(code).autoStartAt,6000);
  await action(f,'p1',code,{type:'ready'});assert.equal(f.store.room(code).autoStartAt,null);
  await action(f,'p1',code,{type:'ready'});await f.request('p2',`/rooms/${code}/join`,{});assert.equal(f.store.room(code).autoStartAt,null);
  await f.connect('p2',code);await action(f,'p2',code,{type:'ready'});assert.equal(f.store.room(code).autoStartAt,6000);
  host.disconnect();await new Promise(resolve=>setTimeout(resolve,30));assert.equal(f.store.room(code).autoStartAt,null);assert.equal(f.store.room(code).ownerId,'p1');
  await f.connect('p0',code);assert.equal(f.store.room(code).autoStartAt,6000);
  assert.equal((await action(f,'p0',code,{type:'cancel-start'})).status,403);
  await action(f,'p1',code,{type:'cancel-start'});f.tick(7000);assert.equal(f.store.room(code).status,'waiting');assert.equal(f.store.room(code).autoStartAt,null);
  assert.equal((await f.request('p1',`/rooms/${code}`,input,'PATCH')).status,200);assert(f.store.room(code).players.every(row=>!row.ready));
  for(const id of ['p0','p1','p2'])await action(f,id,code,{type:'ready'});
  assert.equal(f.store.room(code).autoStartAt,12000);
  await f.request('p2',`/rooms/${code}/leave`,{});assert.equal(f.store.room(code).autoStartAt,null);
  assert.equal((await f.request('p1',`/rooms/${code}/start`,{})).status,200);
 } finally {await f.close();}
});

test('automatic launch rechecks question stock at the deadline without leaking future questions',async()=>{
 const f=await fixture();
 try {
  const code=(await f.request('p0','/rooms',customRoom(f,{powersEnabled:false,autoStart:true,autoStartSeconds:3}))).data.code;
  await f.connect('p0',code);await f.request('p1',`/rooms/${code}/join`,{});await f.connect('p1',code);
  for(const id of ['p0','p1'])await action(f,id,code,{type:'ready'});
  for(const question of f.store.questions())f.store.saveQuestion({...question,status:'disabled'},'admin',question.id);
  f.tick(4000);assert.equal(f.store.room(code).status,'waiting');assert.equal(f.store.room(code).autoStartAt,null);assert(f.store.room(code).startIssue);
  const view=(await f.request('p0',`/rooms/${code}`)).data;assert.equal(view.reserve,undefined);assert.equal(view.session,undefined);
 }finally{await f.close();}
});


test('pause waits for question closure, preserves scores and resumes after three seconds with a new owner', async()=>{
 const f=await fixture();
 try{
  const {code,clients}=await startWithConnections(f,customRoom(f,{totalQuestions:2,powersEnabled:false}),2);
  let room=f.store.room(code);const deadline=room.session.until,sessionId=room.session.id;
  f.time(2000);assert.equal((await action(f,'p1',code,{type:'pause'})).status,403);
  assert.equal((await action(f,'p0',code,{type:'pause',reason:'Un instant'})).status,200);
  assert.equal(f.store.room(code).pause.startedAt,null);assert.equal(f.store.room(code).session.until,deadline);
  const session=f.store.room(code).session;
  await action(f,'p0',code,{type:'answer',sessionId,phaseNumber:session.phaseNumber,sequence:1,answer:{optionIds:['a']}});
  f.tick(deadline);assert.equal(f.store.room(code).pause.startedAt,null);assert.equal(f.store.room(code).session.phase,'correction');
  f.tick(deadline+1000);room=f.store.room(code);assert.equal(room.pause.startedAt,deadline+1000);assert.equal(room.history.length,1);
  const score=room.players[0].score;f.tick(deadline+6000);assert.equal(f.store.room(code).session.id,sessionId);assert.equal(f.store.room(code).players[0].score,score);
  assert.equal((await action(f,'p0',code,{type:'theme',themeId:f.category.id})).status,409);
  clients[0].disconnect();await new Promise(resolve=>setTimeout(resolve,30));assert.equal(f.store.room(code).ownerId,'p1');
  await f.connect('p0',code);assert.equal(f.store.room(code).pause.startedAt,deadline+1000);
  assert.equal((await action(f,'p0',code,{type:'resume'})).status,403);
  await action(f,'p1',code,{type:'resume'});assert.equal(f.store.room(code).pause.resumeAt,deadline+9000);
  f.tick(deadline+8999);assert.equal(f.store.room(code).session.id,sessionId);
  f.tick(deadline+9000);room=f.store.room(code);assert.equal(room.pause,null);assert.notEqual(room.session.id,sessionId);assert.equal(room.session.until,deadline+14000);assert.equal(room.pausedMs,8000);
  f.tick(deadline+40000);room=f.store.room(code);assert.equal(room.status,'finished');assert.equal(room.activeDurationMs,room.finishedAt-room.startedAt-8000);
  const events=f.store.historyStore.events(room.matchId);assert.equal(events.filter(row=>row.type==='match.paused').length,1);assert.equal(events.filter(row=>row.type==='match.resumed').length,1);
 }finally{await f.close();}
});

test('pause policy comes from administration and automatic expiry survives serialized state',async()=>{
 const f=await fixture();
 try{
  f.store.updateSettings({rules:{pauseMaxMs:10000,pauseLimit:1}},'admin');
  const {code}=await startWithConnections(f,customRoom(f,{totalQuestions:2,powersEnabled:false,pauseMaxMs:3600000}),2);
  let room=f.store.room(code);const deadline=room.session.until;
  await action(f,'p0',code,{type:'pause'});f.tick(deadline+1000);room=f.store.room(code);
  assert.equal(room.pause.automaticResumeAt,deadline+11000);
  f.store.saveRoom(JSON.parse(JSON.stringify(room)));
  f.tick(deadline+11000);assert.equal(f.store.room(code).pause.resumeAt,deadline+14000);
  f.tick(deadline+14000);assert.equal(f.store.room(code).pause,null);
  assert.equal((await action(f,'p0',code,{type:'pause'})).status,409);
 }finally{await f.close();}
});


test('reactions use a compact private-room stream, reject spam and remain available during safe pauses',async()=>{
 const f=await fixture(3);
 try{
  const code=(await f.request('p0','/rooms',{...customRoom(f,{totalQuestions:2,powersEnabled:false}),visibility:'private'})).data.code;
  const host=await f.connect('p0',code);await f.request('p1',`/rooms/${code}/join`,{});await f.connect('p1',code);
  const received=[];host.on('quiz-reaction',row=>received.push(row));
  const route=`/rooms/${code}/reactions`, payload={reactionId:'bravo',requestId:randomUUID()};
  assert.equal((await f.request('p0',route)).data.items.length,16);
  assert.equal((await f.request('p3',route,payload)).status,403);
  assert.equal((await f.request('p0',route,payload)).status,200);
  assert.equal((await f.request('p0',route,payload)).data.duplicate,true);
  assert.equal((await f.request('p0',route,{...payload,requestId:randomUUID()})).status,429);
  await new Promise(resolve=>setTimeout(resolve,25));assert.equal(received.length,1);assert.equal(received[0].history,undefined);assert.equal(received[0].reaction.conditions,undefined);assert.equal(received[0].until-received[0].at,2500);
  await action(f,'p0',code,{type:'reactions-toggle',enabled:false});f.time(5000);
  assert.equal((await f.request('p0',route,{...payload,requestId:randomUUID()})).status,409);
  await action(f,'p0',code,{type:'reactions-toggle',enabled:true});
  await new Promise(resolve=>setTimeout(resolve,1100));
  for(const id of ['p0','p1'])await action(f,id,code,{type:'ready'});
  await f.request('p0',`/rooms/${code}/start`,{});
  assert.equal((await f.request('p0',route,{...payload,requestId:randomUUID()})).status,409);
  const deadline=f.store.room(code).session.until;await action(f,'p0',code,{type:'pause'});f.tick(deadline+1000);
  assert.equal((await f.request('p0',route,{...payload,requestId:randomUUID()})).status,200);
  assert.equal((await f.request('p0',route,payload)).data.duplicate,true);
  const next=f.store.reactionCatalogue();next.items[0].enabled=false;f.store.saveReactions(next,'admin',()=>true);f.time(deadline+5000);
  assert.equal((await f.request('p0',route,{...payload,requestId:randomUUID()})).status,403);
 }finally{await f.close();}
});


test('rematch selection exhausts unseen questions before repeats and strict stock remains private',async()=>{
 const f=await fixture();
 try{
  const code=(await f.request('p0','/rooms',customRoom(f,{powersEnabled:false,repetitionMode:'normal'}))).data.code;
  await f.connect('p0',code);await f.request('p1',`/rooms/${code}/join`,{});await f.connect('p1',code);
  assert.equal((await f.request('p2',`/rooms/${code}/stock`)).status,403);
  const ids=[];
  for(let turn=0;turn<3;turn++){
   if(turn)await new Promise(resolve=>setTimeout(resolve,1100));
   const stock=(await f.request('p0',`/rooms/${code}/stock`)).data;
   assert.equal(stock.compatible,3);assert.equal(stock.novel,3-turn);
   assert.equal(stock.pool,undefined);assert.equal(stock.encounters,undefined);
   for(const id of ['p0','p1'])await action(f,id,code,{type:'ready'});
   const response=await f.request('p0',`/rooms/${code}/start`,{});assert.equal(response.status,200,JSON.stringify(response.data));
   let current=f.store.room(code);ids.push(current.roundQuestions[0].id);
   f.tick(current.startedAt+20000);current=f.store.room(code);assert.equal(current.status,'finished');
   assert.equal((await action(f,'p0',code,{type:'return-lobby'})).status,200);
  }
  assert.equal(new Set(ids).size,3);
  const stored=f.store.room(code), group=f.store.historyStore.groupEncounters(['p0','p1']);
  assert.equal(group.length,3);assert(group.every(row=>row.players===2&&row.count===2));
  const input=customRoom(f,{powersEnabled:false,repetitionMode:'strict'});
  assert.equal((await f.request('p0',`/rooms/${code}`,input,'PATCH')).status,200);
  const strict=(await f.request('p0',`/rooms/${code}/stock`)).data;
  assert.equal(strict.available,0);assert.equal(strict.canStart,false);
  await new Promise(resolve=>setTimeout(resolve,1100));
  for(const id of ['p0','p1'])await action(f,id,code,{type:'ready'});
  assert.equal((await f.request('p0',`/rooms/${code}/start`,{})).status,409);
  assert.equal(f.store.room(code).status,'waiting');assert.equal(stored.roomUsedIds.length,3);
 }finally{await f.close();}
});


test('historical HTTP access is participant-only, paginated and preserves the played question revision after edits',async()=>{
 const f=await fixture();
 try{
  const {code}=await startWithConnections(f,{...customRoom(f,{powersEnabled:false}),visibility:'private'},2);
  const initial=f.store.room(code);assert.equal((await f.request('p0',`/history/${initial.matchId}`)).status,404);
  f.tick(initial.startedAt+20000);const finished=f.store.room(code), matchId=finished.matchId;
  const summary=await f.request('p0','/history?limit=1&page=1');assert.equal(summary.status,200);assert.equal(summary.data.total,1);assert.equal(summary.data.items.length,1);assert.equal(summary.data.items[0].history,undefined);
  assert.equal((await f.request('p2','/history')).data.total,0);
  assert.equal((await f.request('p2',`/history/${matchId}`)).status,404);
  assert.equal((await f.request('p0','/history?limit=1000')).status,400);
  const question=f.store.question(finished.history[0].question.id);f.store.saveQuestion({...question,prompt:'A later revision'},'admin',question.id);
  const report=(await f.request('p1',`/history/${matchId}`)).data;
  assert.equal(report.history[0].question.revision,1);assert.notEqual(report.history[0].question.prompt,'A later revision');assert.equal(report.reserve,undefined);
  const filters=(await f.request('p0','/history/filters')).data;assert.equal(filters.participants.length,1);assert.equal(filters.categories[0].name,'Maths');
  f.store.purgeRooms(8*86400000);assert.equal((await f.request('p0',`/history/${matchId}`)).status,200);
  f.store.deleteForUser('p1');assert.equal((await f.request('p1','/history')).data.total,0);assert.equal((await f.request('p1',`/history/${matchId}`)).status,404);
  const remaining=(await f.request('p0',`/history/${matchId}`)).data;assert.equal(remaining.players.find(row=>row.id!=='p0').pseudo,'Joueur supprimé');
 }finally{await f.close();}
});


test('statistics privacy applies to global and comparison routes, including friends and private match scopes',async()=>{
 const f=await fixture();
 try{
  const {code}=await startWithConnections(f,{...customRoom(f,{powersEnabled:false}),visibility:'private'},2);
  f.tick(f.store.room(code).startedAt+20000);
  assert.equal((await f.request('p0','/statistics/p0')).data.metrics.games,1);
  assert.equal((await f.request('p2','/statistics/p0')).data.metrics.games,0);
  assert.equal((await f.request('p1','/statistics/p0')).data.metrics.games,1);
  assert.equal((await f.request('p0','/statistics/privacy',{visibility:'private'},'PATCH')).status,200);
  assert.equal((await f.request('p1','/statistics/p0')).status,403);
  assert.equal((await f.request('p1','/statistics/p1/compare/p0')).status,403);
  assert.equal((await f.request('p0','/statistics/privacy',{visibility:'friends'},'PATCH')).status,200);
  assert.equal((await f.request('p1','/statistics/p0')).status,403);
  f.users.p0.friends=['p1'];assert.equal((await f.request('p1','/statistics/p0')).status,200);
  const comparison=(await f.request('p1','/statistics/p1/compare/p0')).data;assert.equal(comparison.headToHead.games,1);
  assert.equal((await f.request('p0','/statistics/p0?period=bogus')).status,400);
  assert.equal((await f.request('p0','/statistics/privacy',{visibility:'everyone'},'PATCH')).status,400);
 }finally{await f.close();}
});

test("ambiences with insufficient stock can be saved and enabled but cannot create rooms until stocked", async () => {
  const f = await fixture();
  try {
    const needed=f.store.questions().filter(row=>row.status==="published").length+1;
    let ambience=f.store.saveAmbience({name:"Émission à venir",type:"classic",enabled:true,rules:{totalQuestions:needed,rounds:1},options:{themes:[f.category.id],formats:["qcm"]}},"admin");
    assert.equal(ambience.enabled,true);
    assert.equal((await f.request("p0","/rooms",{ambienceId:ambience.id})).status,409);
    ambience=f.store.setAmbienceAvailability(ambience.id,{revision:ambience.revision,enabled:false},"admin");
    ambience=f.store.setAmbienceAvailability(ambience.id,{revision:ambience.revision,enabled:true},"admin");
    assert.equal((await f.request("p0","/rooms",{ambienceId:ambience.id})).status,409);
    f.store.saveQuestion({...f.store.questions()[0],prompt:"Question complémentaire"},"admin");
    const response=await f.request("p0","/rooms",{ambienceId:ambience.id});assert.equal(response.status,200,JSON.stringify(response.data));
    assert.equal(response.data.options.totalQuestions,needed);
  } finally { await f.close(); }
});

test("Quiz friends expose only accessible Quiz rooms and shared connection identities", async () => {
  const f=await fixture(3);
  try {
    f.users.p0.friends=['p1'];f.users.p1.friends=['p0'];
    let room=(await f.request('p1','/rooms',{visibility:'private',totalQuestions:1,rounds:1})).data;
    let result=await f.request('p0','/friends');assert.equal(result.status,200);assert.equal(result.data.length,1);assert.equal(result.data[0].activeRoom,null);assert.equal(result.data[0].identity.displayName,'Player 1');
    assert.deepEqual((await f.request('p2','/friends')).data,[]);
    await f.request('p1',`/rooms/${room.code}/leave`,{});
    room=(await f.request('p1','/rooms',{visibility:'friends',totalQuestions:1,rounds:1})).data;
    assert.equal((await f.request('p0','/friends')).data[0].activeRoom.code,room.code);
    f.users.p1.blockedUsers=['p0'];assert.deepEqual((await f.request('p0','/friends')).data,[]);
  } finally {await f.close();}
});
