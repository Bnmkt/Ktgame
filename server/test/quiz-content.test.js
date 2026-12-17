import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { createQuizStore } from "../src/quiz/store.js";
import { normalizeQuizQuestion, publicQuizQuestion } from "../src/quiz/questions.js";
import { quizCan, quizPermissions, searchQuizAccounts } from "../src/quiz/permissions.js";
import { registerQuizRoutes } from "../src/quiz/routes.js";

const published = (format = "qcm", extra = {}) => ({
  format, status: "published", prompt: "Quel élément convient ?", explanation: "Explication vérifiée.",
  source: "https://example.test/reference", verifiedAt: "2026-12-04", categoryId: "science", points: 100,
  options: [{ id: "a", text: "Alpha" }, { id: "b", text: "Beta" }, { id: "c", text: "Gamma" }],
  solution: format === "free" ? { reference: "Alpha" } : format === "boolean" ? { value: false } : { optionIds: format === "order" ? ["c", "b", "a"] : format === "multiple" ? ["a", "c"] : ["a"] },
  ...(format === "visual" ? { mediaId: "image.png" } : {}), ...extra
});

test("six formats require complete valid publication, stable solution IDs and immutable authors", () => {
  for (const format of ["qcm", "boolean", "free", "order", "visual", "multiple"]) {
    const row = normalizeQuizQuestion(published(format), null, "creator");
    assert.equal(row.points, 100); assert.equal(row.authorId, "creator");
    for (const key of ["prompt", "explanation", "source", "verifiedAt", "categoryId"]) {
      assert.throws(() => normalizeQuizQuestion(published(format, { [key]: "" }), null, "creator"), { status: 400 });
    }
    const updated = normalizeQuizQuestion({ ...row, authorId: "forged", id: "forged", prompt: "Correction" }, row, "other");
    assert.equal(updated.id, row.id); assert.equal(updated.authorId, "creator");
  }
  for (const patch of [{ points: 0 }, { points: 2.5 }, { verifiedAt: "2026-02-31" }, { format: "audio" }, { solution: { optionIds: ["missing"] } }, { options: [{ id: "a" }, { id: "a" }] }]) {
    assert.throws(() => normalizeQuizQuestion(published("qcm", patch), null, "creator"), { status: 400 });
  }
  assert.throws(() => normalizeQuizQuestion(published("multiple", { solution: { optionIds: ["a", "b", "c"] } }), null, "creator"), { status: 400 });
  assert.throws(() => normalizeQuizQuestion(published("order", { solution: { optionIds: ["a"] } }), null, "creator"), { status: 400 });
  assert.equal(normalizeQuizQuestion({ prompt: "" }, null, "creator").status, "draft");
  assert.equal(normalizeQuizQuestion(published("visual", { answerMode: "free", solution: { reference: "Alpha" } }), null, "creator").solution.reference, "Alpha");
});

test("live projections never disclose the correction or verification metadata", () => {
  const row = normalizeQuizQuestion(published(), null, "creator"), view = publicQuizQuestion(row);
  for (const key of ["solution", "explanation", "source", "verifiedAt", "authorId"]) assert.equal(Object.hasOwn(view, key), false, key);
  assert.deepEqual(publicQuizQuestion(row, { correction: true }), row);
});

test("Quiz roles are isolated from common editor rights and unavailable to guests or disabled users", () => {
  assert.deepEqual(quizPermissions({ id: "editor", editor: true }), []);
  assert.equal(quizCan({ id: "creator" }, ["creator"], "content:publish"), true);
  assert.equal(quizCan({ id: "creator" }, ["creator"], "roles:manage"), false);
  assert.equal(quizCan({ id: "moderator" }, ["moderator"], "content:write"), false);
  assert.equal(quizCan({ id: "admin", admin: true }, [], "roles:manage"), true);
  for (const user of [null, { admin: true, guest: true }, { admin: true, active: false }]) assert.deepEqual(quizPermissions(user, ["administrator"]), []);
  assert.deepEqual(quizPermissions({ id: "player" }, ["__proto__", "constructor", "unknown"]), []);
});

test("dedicated database persists revisions, detects conflicts and rejects category cycles", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ktga-quiz-store-")), filename = path.join(directory, "quiz.sqlite");
  let store;
  try {
    store = createQuizStore(filename);
    assert.equal(store.settings().enabled, false);
    const category = store.saveCategory({ name: "Science" }, "admin", "science");
    const child = store.saveCategory({ name: "Physique", parentId: category.id }, "admin");
    assert.throws(() => store.saveCategory({ parentId: child.id }, "admin", category.id), { status: 400 });
    assert.equal(store.saveCategory({ parentId: null }, "admin", child.id).parentId, null);
    const first = store.saveQuestion(published(), "creator");
    const second = store.saveQuestion({ revision: 1, prompt: "Nouvel énoncé" }, "other", first.id);
    assert.equal(second.id, first.id);
    assert.deepEqual(store.questions({ search: first.id.toUpperCase() }), [second]);
    store.reportQuestion("player", first.id, "L’énoncé joué est ambigu.", first.revision);
    assert.equal(store.reports()[0].revision, first.revision);
    assert.equal(store.reports()[0].questionId, first.id);
    assert.equal(second.revision, 2);
    assert.throws(() => store.saveQuestion({ revision: 1, prompt: "Écrasement" }, "creator", first.id), { status: 409 });
    assert.deepEqual(store.questionVersion(first.id, 1), first);
    assert.equal(store.question(first.id).authorId, "creator");
    store.setRoles("creator", ["creator"], "admin");
    assert.throws(() => store.setRoles("creator", ["admin"], "admin"), { status: 400 });
    assert.throws(() => store.updateSettings(null, "admin"), { status: 400 });
    assert.throws(() => store.questions({ status: [] }), { status: 400 });
    store.close();
    const previousSchema = new DatabaseSync(filename);
    previousSchema.exec("DROP TABLE quiz_ambiences");
    previousSchema.close();
    store = createQuizStore(filename);
    store.seedAmbiences();
    const initialAmbiences = store.ambiences();
    assert.ok(initialAmbiences.length > 0);
    store.seedAmbiences();
    assert.deepEqual(store.ambiences(), initialAmbiences);
    assert.deepEqual(store.question(first.id), second);
    assert.deepEqual(store.roles("creator"), ["creator"]);
    store.saveCategory({ enabled: false }, "admin", category.id);
    assert.throws(() => store.saveQuestion(published(), "creator"), { status: 400 });
    assert.deepEqual(store.summary(), { questions: 1, published: 1, pending: 0 });
    store.deleteForUser("creator");
    assert.deepEqual(store.roles("creator"), []);
    assert.equal(store.question(first.id).authorId, "deleted-user");
    assert.equal(store.questionVersion(first.id, 1).authorId, "deleted-user");
    assert.equal(store.question(first.id).revision, 2);
    assert.equal(store.question(first.id).prompt, second.prompt);
  } finally {
    store?.close();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("ktga-quiz-store-"));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("actual HTTP permissions, exports, publication and malformed requests stay isolated", async () => {
  const store = createQuizStore(":memory:"), app = express();
  app.use(express.json());
  const users = Object.fromEntries(["admin", "editor", "creator", "player", "moderator"].map(id => [id, { id, admin: id === "admin", editor: id === "editor", active: true }]));
  const auth = (req, res, next) => { const id = req.get("Authorization"); if (!users[id]) return res.status(401).json({ error: "Connexion requise" }); req.auth = { id }; next(); };
  store.setRoles("creator", ["creator"], "admin"); store.setRoles("moderator", ["moderator"], "admin");
  registerQuizRoutes({ app, auth, getUser: id => users[id], store, publicationAccess: user => ({ allowed: !user.publicationBlocked, code: "SOFT_BAN" }), mediaLibrary: { list: () => [], get: id => id === "image.png" ? { id, archived: true } : null } });
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const request = async (id, route, method = "GET", body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/quiz${route}`, { method, headers: { ...(id ? { Authorization: id } : {}), "Content-Type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text(); return { status: response.status, headers: response.headers, data: response.headers.get("Content-Type")?.includes("json") ? JSON.parse(text) : text };
  };
  try {
    assert.equal((await request(null, "")).data.features.rooms, false);
    assert.equal((await request(null, "/admin")).status, 401);
    for (const id of ["player", "editor"]) assert.equal((await request(id, "/admin")).status, 403);
    assert.equal((await request("moderator", "/admin/ambiences")).status, 403);
    assert.equal((await request("player", "/admin/ambiences", "POST", {})).status, 403);
    assert.equal((await request("creator", "/admin/questions", "POST", { format: "qcm", status: "draft" })).status, 400);
    assert.equal((await request("moderator", "/admin")).status, 200);
    assert.equal((await request("moderator", "/admin/categories", "POST", { name: "Interdit" })).status, 403);
    assert.equal((await request("creator", "/admin/settings", "PATCH", { enabled: true })).status, 403);
    const category = await request("creator", "/admin/categories", "POST", { name: "Sciences" }); assert.equal(category.status, 201);
    const row = published("qcm", { categoryId: category.data.id, prompt: "=Question" });
    const saved = await request("creator", "/admin/questions", "POST", row); assert.equal(saved.status, 201, JSON.stringify(saved.data));
    const catalog = (await request(null, "")).data;
    assert.deepEqual(catalog.coverage, [{ categoryId: category.data.id, format: "qcm", difficulty: "medium", count: 1, freeCompatibleCount: 1 }]);
    assert.equal(JSON.stringify(catalog).includes("solution"), false);
    assert.equal((await request("creator", `/admin/questions/${saved.data.id}`, "PATCH", { revision: 0, prompt: "Conflict" })).status, 409);
    users.creator.publicationBlocked = true;
    const restricted = await request("creator", `/admin/questions/${saved.data.id}`, "PATCH", { revision: 1, prompt: "Publication contournée" });
    assert.equal(restricted.status, 403); assert.equal(restricted.data.code, "SOFT_BAN");
    users.creator.publicationBlocked = false;
    assert.equal((await request("creator", "/admin/questions", "POST", published("visual", { categoryId: category.data.id }))).status, 400);
    assert.equal((await request("creator", "/admin/questions", "POST", [])).status, 400);
    assert.equal((await request("creator", "/admin/questions?status=published&status=draft")).status, 400);
    const exported = await request("creator", "/admin/questions/export");
    assert.deepEqual(exported.data.questions[0].solution, { optionIds: ["a"] });
    const model = { name: "Tournoi", type: "event", enabled: false,
      rules: { totalQuestions: 1, rounds: 1, powersEnabled: false },
      options: { themes: [category.data.id], formats: ["qcm"] } };
    const made = await request("admin", "/admin/ambiences", "POST", model);
    assert.equal(made.status, 201);
    assert.deepEqual((await request(null, "")).data.ambiences, []);
    const route = `/admin/ambiences/${made.data.id}`;
    const activated = await request("admin", route + "/availability", "PATCH", { enabled: true, revision: 1 });
    assert.equal(activated.status, 200);
    assert.equal((await request(null, "")).data.ambiences[0].name, "Tournoi");
    const updated = await request("admin", route, "PUT", { ...activated.data, description: "Edition du soir" });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.description, "Edition du soir");
    const duplicate = await request("admin", "/admin/ambiences", "POST", { ...updated.data, name: "Copie", enabled: false });
    assert.equal(duplicate.status, 201);
    assert.notEqual(duplicate.data.id, made.data.id);
    assert.equal((await request("admin", `/admin/ambiences/${duplicate.data.id}`, "DELETE")).status, 200);
    assert.equal((await request("admin", "/admin/ambiences")).data.length, 1);
    const csv = await request("creator", "/admin/questions/export?format=csv");
    assert.ok(csv.data.split('\r\n')[0].split(',').includes('solution')); assert.ok(csv.data.includes("'=Question"));
    assert.equal((await request(null, "/admin/questions/export")).status, 401);
    const metadata = await request(null, ""); assert.equal(metadata.headers.get("Cache-Control"), "no-store");
    assert.equal(metadata.data.published, 1); assert.equal(JSON.stringify(metadata.data).includes("=Question"), false);
    assert.equal((await request("admin", "/admin/roles/player", "PUT", { roles: ["creator"] })).status, 200);
    assert.equal((await request("player", "/admin")).status, 200);
    assert.equal(users.player.editor, false); assert.equal(users.player.admin, false);
  } finally { await new Promise(resolve => server.close(resolve)); store.close(); }
});


test("account completion accepts IDs and accented pseudos, restricts disclosure and resolves permissions unambiguously", async () => {
  const store = createQuizStore(":memory:"), app = express(); app.use(express.json());
  const users = [
    { id: "admin", pseudo: "Admin", admin: true, active: true },
    { id: "account-123", pseudo: "Joueur Étoile", active: true, email: "private@example.test", passwordHash: "private-password" },
    { id: "account-456", pseudo: "Invité", guest: true },
    { id: "account-789", pseudo: "Inactif", active: false },
    { id: "reader", pseudo: "Lecteur", active: true },
    { id: "same-1", pseudo: "Doublon", active: true }, { id: "same-2", pseudo: "Doublon", active: true }
  ];
  const getUser = id => users.find(row => row.id === id);
  const auth = (req, res, next) => { if (!getUser(req.get("x-user"))) return res.sendStatus(401); req.auth = { id: req.get("x-user") }; next(); };
  registerQuizRoutes({ app, auth, getUser, searchAccounts: query => searchQuizAccounts(users, query), store, mediaLibrary: { list: () => [] } });
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  async function request(user, route, body) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/quiz${route}`, { method: body ? "PUT" : "GET", headers: { "x-user": user, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, text: await response.text() };
  }
  try {
    assert.equal((await request("reader", "/admin/accounts?q=account")).status, 403);
    assert.equal((await request("none", "/admin/accounts?q=account")).status, 401);
    assert.deepEqual(JSON.parse((await request("admin", "/admin/accounts?q=e")).text), []);
    const matches = JSON.parse((await request("admin", "/admin/accounts?q=etoile")).text);
    assert.deepEqual(matches, [{ id: "account-123", pseudo: "Joueur Étoile", administrator: false, roles: [] }]);
    const byId = JSON.parse((await request("admin", "/admin/accounts?q=account")).text);
    assert.deepEqual(byId.map(row => row.id), ["account-123"]);
    assert.equal((await request("admin", "/admin/roles/Joueur%20%C3%89toile", { roles: ["creator"] })).status, 200);
    assert.deepEqual(store.roles("account-123"), ["creator"]);
    assert.equal((await request("admin", "/admin/roles/Doublon", { roles: ["administrator"] })).status, 409);
    assert.deepEqual(store.roles("same-1"), []); assert.deepEqual(store.roles("same-2"), []);
    assert.equal((await request("admin", "/admin/roles/account-123", { roles: [] })).status, 200);
    assert.deepEqual(store.roles("account-123"), []);
  } finally { await new Promise(resolve => server.close(resolve)); store.close(); }
});
