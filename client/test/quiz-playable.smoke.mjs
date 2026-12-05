import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import jwt from "../../server/node_modules/jsonwebtoken/index.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const external = createRequire(path.join(process.env.KTGA_BROWSER_TOOLS, "package.json"));
const { chromium } = external("playwright"), { PlaywrightBlocker } = external("@ghostery/adblocker-playwright");
const blocker = await PlaywrightBlocker.fromPrebuiltAdsAndTracking(fetch);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "ktga-quiz-playable-"));
const secret = "isolated-quiz-playable-browser-secret";
const db = new DatabaseSync(path.join(temporary, "main.sqlite"));
db.exec("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO meta VALUES('legacy-json-migrated','true'); CREATE TABLE users(id TEXT PRIMARY KEY,data TEXT NOT NULL,pseudo TEXT NOT NULL,email TEXT,guest INTEGER NOT NULL DEFAULT 0)");
const account = { id: "admin", pseudo: "Admin", email: "admin@example.test", active: true, admin: true, emailVerifiedAt: new Date().toISOString(), tokens: 10000, createdAt: new Date().toISOString(), profile: { birthDate: "1990-01-01" } };
for (const id of ["admin", "player", "observer"]) { const row = { ...account, id, pseudo: id === "admin" ? "Admin" : id === "player" ? "Player" : "Observer", email: `${id}@example.test`, admin: id === "admin" }; db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(id, JSON.stringify(row), row.pseudo, row.email); } db.close();
async function freePort() { const server = createServer(); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port; }
const api = `http://127.0.0.1:${await freePort()}`, origin = `http://127.0.0.1:${await freePort()}`;
const processes = [], errors = []; let browser, logs = "";
const output = path.join(root, "docs/previews/quiz-playable-20261204", String(Date.now())); fs.mkdirSync(output, { recursive: true });
function start(args, cwd, env) { const child = spawn(process.execPath, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } }); child.stdout.on("data", chunk => logs += chunk); child.stderr.on("data", chunk => logs += chunk); processes.push(child); }
const token = jwt.sign({ id: "admin", sessionVersion: 0 }, secret);
async function request(route, method = "GET", body) { const response = await fetch(api + route, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data; }
async function until(check, label) { for (let i = 0; i < 600; i++) { try { if (await check()) return; } catch {} await new Promise(resolve => setTimeout(resolve, 100)); } throw Error(`Timeout: ${label}`); }
try {
  start(["src/index.js"], path.join(root, "server"), { DOTENV_CONFIG_PATH: path.join(temporary, "disabled.env"), NODE_ENV: "test", QUIZ_STARTER_CONTENT: "1", HOST: "127.0.0.1", PORT: new URL(api).port, CLIENT_DIST: "", APP_BASE_PATH: "", JWT_SECRET: secret, CLIENT_ORIGIN: origin, PUBLIC_APP_URL: origin, ACCOUNTS_PROCESS_ENABLED: "0", GAME_WORKERS_ENABLED: "1", GAME_WORKERS: "2", HTTPS_KEY_PATH: "", HTTPS_CERT_PATH: "", HTTPS_PFX_PATH: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_FROM: "", SQLITE_PATH: path.join(temporary, "main.sqlite"), BUG_REPORT_UPLOAD_DIR: path.join(temporary, "bugs"), PATCHNOTES_UPLOAD_DIR: path.join(temporary, "images"), ...Object.fromEntries(["PARENTAL_DB_PATH", "TRIBUNAL_DB_PATH", "CHAT_DB_PATH", "STATUS_DB_PATH", "PATCHNOTES_DB_PATH", "REQUEST_LOG_PATH", "HELP_DB_PATH", "DATA_REQUEST_DB_PATH", "BUG_REPORT_DB_PATH", "CONTACT_NOTICE_DB_PATH", "EXECUTION_DB_PATH"].map(key => [key, path.join(temporary, `${key}.sqlite`)])) });
  start(["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", new URL(origin).port, "--strictPort"], path.join(root, "client"), { VITE_API_URL: api, VITE_BASE_PATH: "/", VITE_SOCKET_URL: api, VITE_SOCKET_PATH: "/socket.io" });
  await until(async () => (await fetch(api + "/api/health")).ok && (await fetch(origin)).ok, "servers");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.addInitScript(value => { localStorage.setItem("ktgame-token", value); localStorage.setItem("ktga-privacy-choice", JSON.stringify({ version: "2026-09-27", chosenAt: Date.now(), enabled: false })); }, token);
  const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message)); await blocker.enableBlockingInPage(page);
  const settings = { totalQuestions: 2, rounds: 1, draftMs: 15000, preparationMs: 4000, correctionMs: 3000, durations: { qcm: 30000 } };
  const rewards = Array(16).fill(0); rewards[0] = 100; rewards[1] = 50;
  const patch = await fetch(api + "/api/quiz/admin/settings", { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ rules: settings, rewards }) });
  assert.equal(patch.status, 200);
  const playerContext = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const playerToken = jwt.sign({ id: "player", sessionVersion: 0 }, secret);
  await playerContext.addInitScript(value => { localStorage.setItem("ktgame-token", value); localStorage.setItem("ktga-privacy-choice", JSON.stringify({ version: "2026-09-27", chosenAt: Date.now(), enabled: false })); }, playerToken);
  const other = await playerContext.newPage(); other.on("pageerror", error => errors.push(error.message)); await blocker.enableBlockingInPage(other);
  await page.goto(origin + "/quiz");
  await page.getByRole("button", { name: "Créer un salon", exact: true }).click();
  const dialog = page.getByRole("dialog");
  assert.equal(await dialog.getByLabel("Nom du salon").inputValue(), "Salon de Admin");
  await dialog.getByLabel("Nom du salon").fill("Recette KT Quiz");
  const next = () => dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await next();
  await dialog.getByRole("button", { name: /Personnalisée/ }).click();
  await next();
  for (const name of ["Vrai ou faux", "Réponse libre", "Remise en ordre", "Reconnaissance visuelle", "Réponses multiples"]) await dialog.locator(".quiz-ambience-fields > fieldset").first().getByLabel(name, { exact: true }).uncheck();
  for (const name of ["Logique", "L’univers KTGA"]) await dialog.getByRole("checkbox", { name: new RegExp(name) }).uncheck();
  await dialog.getByLabel("Nombre de questions").fill("2");
  await dialog.getByLabel("Nombre de manches").fill("1");
  await next();
  await dialog.getByRole("button", { name: "Créer la partie", exact: true }).click();
  await page.getByRole("heading", { name: "La partie se prépare" }).waitFor();
  const code = new URL(page.url()).pathname.split("/").at(-1);
  await other.goto(origin + `/quiz/salon/${code}`); await other.getByRole("heading", { name: "La partie se prépare" }).waitFor();
  await page.getByRole("button", { name: "Je suis prêt", exact: true }).click(); await other.getByRole("button", { name: "Je suis prêt", exact: true }).click();
  await page.getByRole("button", { name: "Lancer la partie", exact: true }).click();
  await page.getByRole("heading", { name: "Compose ta main de pouvoirs" }).waitFor();
  await page.locator(".quiz-power-tile").first().click();
  await page.getByRole("button", { name: "Confirmer le pouvoir", exact: true }).click();
  await page.getByText("Choix confirmé.", { exact: false }).first().waitFor();
  assert.equal((await request(`/api/quiz/rooms/${code}`)).phase, "draft");
  await page.screenshot({ path: path.join(output, "distribution-desktop.png"), fullPage: true });
  await other.locator(".quiz-power-tile").first().click();
  await other.getByRole("button", { name: "Confirmer le pouvoir", exact: true }).click();
  let questionsAnswered = [];
  for (let number = 0; number < 2; number++) {
    await until(async () => { const view = await request(`/api/quiz/rooms/${code}`); return view.session?.phase === "answer" && !questionsAnswered.includes(view.session.id); }, "answer phase");
    const view = await request(`/api/quiz/rooms/${code}`), library = await request("/api/quiz/admin/questions/export");
    const question = library.questions.find(row => row.id === view.session.question.id);
    const right = question.options.find(option => option.id === question.solution.optionIds[0]).text;
    const wrong = question.options.find(option => option.id !== question.solution.optionIds[0]).text;
    await page.locator(".quiz-answer-options button").filter({ hasText: right }).click();
    await other.locator(".quiz-answer-options button").filter({ hasText: wrong }).click();
    await until(async () => (await request(`/api/quiz/rooms/${code}`)).session.me.answer.sequence > 0, "answer recorded");
    assert.equal(view.session.question.solution, undefined);
    questionsAnswered.push(view.session.id);
    if (number === 0) {
      assert.ok(await page.locator(".quiz-play-surface").evaluate(node => node.getBoundingClientRect().bottom <= document.querySelector(".quiz-player-panel").getBoundingClientRect().top));
      await page.getByRole("progressbar", { name: "Temps de réponse restant" }).waitFor();
      await page.setViewportSize({ width: 1366, height: 768 }); await page.screenshot({ path: path.join(output, "question-laptop.png"), fullPage: true });
      await page.getByRole("button", { name: "Plein écran", exact: true }).click();
      assert.ok(await page.evaluate(() => Boolean(document.fullscreenElement)));
      assert.ok(await page.locator(".quiz-arena").evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await page.screenshot({ path: path.join(output, "question-fullscreen.png") });
      await page.getByRole("button", { name: "Plein écran", exact: true }).click();
      await other.reload();
      await other.locator(".quiz-answer-picked").waitFor();
      await other.setViewportSize({ width: 390, height: 844 });
      assert.ok(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "mobile has no horizontal overflow");
      await other.screenshot({ path: path.join(output, "question-mobile.png"), fullPage: true });
      await other.setViewportSize({ width: 1366, height: 768 });
    }
  }
  await page.getByRole("heading", { name: "Bilan de la partie", exact: true }).waitFor({ timeout: 45000 });
  await other.getByRole("heading", { name: "Bilan de la partie", exact: true }).waitFor();
  await page.screenshot({ path: path.join(output, "bilan-desktop.png"), fullPage: true });
  assert.equal(await page.locator(".quiz-final-result details").getAttribute("open"), null);
  await until(async () => (await request("/api/me")).tokens === 10100, "wallet reward delivered once");
  const progress = await request("/api/quiz/profile"); assert.equal(progress.games, 1); assert.equal(progress.wins, 1); assert.ok(progress.xp > 0);
  await page.reload(); await page.getByRole("heading", { name: "Bilan de la partie", exact: true }).waitFor();
  await new Promise(resolve => setTimeout(resolve, 1500)); assert.equal((await request("/api/me")).tokens, 10100);
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ ok: true, output, blocker: "Ghostery", realBrowsers: 2, questions: 2, reconnection: true, fullscreen: true, walletAfter: 10100, profile: progress, errors }, null, 2));
  console.log(JSON.stringify({ ok: true, output, blocker: true, walletOnce: true }));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-playable-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
