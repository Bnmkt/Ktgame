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
  store.updateSettings({ enabled: true, rules: { totalQuestions: 1, rounds: 1, preparationMs: 1000, draftMs: 1000, correctionMs: 1000, durations: { qcm: 5000, free: 5000 } } }, "admin");
  const auth = (req, res, next) => { if (!users[req.get("x-user")]) return res.status(401).json({ error: "Auth" }); req.auth = { id: req.get("x-user") }; next(); };
  const server = createServer(app), sockets = new Server(server); const paid = [];
  const runtime = createQuizRuntime({ app, io: sockets, auth, store, getUser: id => users[id], now: () => now, autoTick: false, creditTokens: award => paid.push(award.id), ...runtimeOptions });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); const url = `http://127.0.0.1:${server.address().port}`, clients = [];
  const request = async (id, route, body) => {
    const response = await fetch(url + "/api/quiz" + route, { method: body === undefined ? "GET" : "POST", headers: { "x-user": id, "Content-Type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json() };
  };
  const connect = async (id, code) => {
    const ticket = await request(id, `/rooms/${code}/stream`, {}); assert.equal(ticket.status, 200);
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
