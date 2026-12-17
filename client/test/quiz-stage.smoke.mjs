import { createMinigamesBlocker } from "./helpers/minigames-blocker.mjs";
import { quizRoundQuestions } from "../src/features/quiz/room-setup.js";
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
const blocker = await createMinigamesBlocker(PlaywrightBlocker);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "ktga-quiz-experience-"));
const secret = "isolated-quiz-experience-browser-secret";
const db = new DatabaseSync(path.join(temporary, "main.sqlite"));
db.exec("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO meta VALUES('legacy-json-migrated','true'); CREATE TABLE users(id TEXT PRIMARY KEY,data TEXT NOT NULL,pseudo TEXT NOT NULL,email TEXT,guest INTEGER NOT NULL DEFAULT 0)");
const account = { id: "admin", pseudo: "Admin", email: "admin@example.test", active: true, admin: true, emailVerifiedAt: new Date().toISOString(), tokens: 10000, createdAt: new Date().toISOString(), profile: { birthDate: "1990-01-01" } };
const participantNames = ["Luna", "Hugo", "Mélie", "Sean", "Chloé", "Lucas", "Manon", "Théo", "Emma", "Max", "Sarah", "Enzo", "Jade", "Antoine", "Léa"];
const participantIcons = ["cat", "dog", "rabbit", "bird", "fish", "turtle", "squirrel", "snail", "paw", "rocket", "crown", "shield", "heart", "gem", "flame"];
for (const id of ["admin", ...Array.from({ length: 15 }, (_, i) => "player" + i), "observer"]) { const row = { ...account, id, pseudo: id === "admin" ? "Admin" : id === "observer" ? "Observateur" : participantNames[Number(id.replace("player", ""))], email: `${id}@example.test`, cosmetics: { equipped: { icon: participantIcons[Number(id.replace("player", ""))] ?? "star" } }, admin: id === "admin" }; db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(id, JSON.stringify(row), row.pseudo, row.email); } db.close();
async function freePort() { const server = createServer(); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port; }
const api = `http://127.0.0.1:${await freePort()}`, origin = api;
const processes = [], errors = []; let browser, logs = "";
const output = path.join(root, "docs/previews/quiz-stage", String(Date.now())); fs.mkdirSync(output, { recursive: true });
function start(args, cwd, env) { const child = spawn(process.execPath, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } }); child.stdout.on("data", chunk => logs += chunk); child.stderr.on("data", chunk => logs += chunk); processes.push(child); }
const token = jwt.sign({ id: "admin", sessionVersion: 0 }, secret);
async function request(route, method = "GET", body) { const response = await fetch(api + route, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data; }
async function until(check, label) { for (let i = 0; i < 600; i++) { try { if (await check()) return; } catch {} await new Promise(resolve => setTimeout(resolve, 100)); } throw Error(`Timeout: ${label}`); }
try {
  start(["src/index.js"], path.join(root, "server"), { DOTENV_CONFIG_PATH: path.join(temporary, "disabled.env"), NODE_ENV: "test", QUIZ_STARTER_CONTENT: "1", HOST: "127.0.0.1", PORT: new URL(api).port, CLIENT_DIST: path.join(root, "client/dist"), APP_BASE_PATH: "", JWT_SECRET: secret, CLIENT_ORIGIN: origin, PUBLIC_APP_URL: origin, ACCOUNTS_PROCESS_ENABLED: "0", GAME_WORKERS_ENABLED: "1", GAME_WORKERS: "2", HTTPS_KEY_PATH: "", HTTPS_CERT_PATH: "", HTTPS_PFX_PATH: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_FROM: "", SQLITE_PATH: path.join(temporary, "main.sqlite"), BUG_REPORT_UPLOAD_DIR: path.join(temporary, "bugs"), PATCHNOTES_UPLOAD_DIR: path.join(temporary, "images"), ...Object.fromEntries(["PARENTAL_DB_PATH", "TRIBUNAL_DB_PATH", "CHAT_DB_PATH", "STATUS_DB_PATH", "PATCHNOTES_DB_PATH", "REQUEST_LOG_PATH", "HELP_DB_PATH", "DATA_REQUEST_DB_PATH", "BUG_REPORT_DB_PATH", "CONTACT_NOTICE_DB_PATH", "EXECUTION_DB_PATH"].map(key => [key, path.join(temporary, `${key}.sqlite`)])) });

  await until(async () => (await fetch(api + "/api/health")).ok && (await fetch(origin)).ok, "servers");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.addInitScript(value => { localStorage.setItem("ktgame-token", value); localStorage.setItem("ktga-privacy-choice", JSON.stringify({ version: "2026-09-27", chosenAt: Date.now(), enabled: false })); }, token);
  const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message)); await blocker.enableBlockingInPage(page);

  page.setDefaultTimeout(20000);
  const clients = [];
  let observedRoom;
  const { io } = createRequire(path.join(root, "client/package.json"))("socket.io-client");
  async function as(id, route, body) {
    const response = await fetch(api + "/api/quiz" + route, { method: body === undefined ? "GET" : "POST", headers: { Authorization: "Bearer " + jwt.sign({ id, sessionVersion: 0 }, secret), "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data;
  }
  async function connect(id, code) {
    const ticket = await as(id, "/rooms/" + code + "/stream", {});
    const socket = io(api + "/quiz", { transports: ["websocket"], auth: ticket });
    if (id === "player0") socket.on("quiz-room", view => { observedRoom = view; });
    clients.push(socket); await new Promise((resolve, reject) => { socket.once("quiz-room", resolve); socket.once("connect_error", reject); }); return socket;
  }
  try {
    await request("/api/quiz/admin/settings", "PATCH", { presentation: { enabled: true }, rules: { totalQuestions: 2, rounds: 2, powersEnabled: true, inventorySize: 4, offeredCards: 8, draftMs: 3000, preparationMs: 1000, correctionMs: 3000, durations: { qcm: 20000 } } });
    const info = await request("/api/quiz");
    const room = await as("admin", "/rooms", { totalQuestions: 2, rounds: 2, capacity: 16, formats: ["qcm"], themes: info.categories.map(row => row.id) });
    await page.goto(origin + "/quiz/salon/" + room.code, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "La partie se prépare", exact: true }).waitFor();
    for (let i=0;i<15;i++) { const id="player"+i; await as(id, "/rooms/"+room.code+"/join", {}); await connect(id, room.code); await as(id, "/rooms/"+room.code+"/actions", { type:"ready", requestId:crypto.randomUUID() }); }
    await page.getByRole("button", { name: "Je suis prêt", exact: true }).click();
    await page.getByRole("button", { name: "Lancer la partie", exact: true }).click();
    await page.locator(".quiz-scene-intro").waitFor();
    assert.equal((await as("admin", "/rooms/"+room.code)).session, undefined);
    await page.screenshot({path:path.join(output,"intro.png")});
    await page.locator(".quiz-contestants").waitFor();
    assert.equal(await page.locator(".quiz-contestants article").count(),16);
    await page.screenshot({path:path.join(output,"candidates.png")});
    await page.reload({waitUntil:"domcontentloaded"});
    await until(()=> observedRoom?.session?.phase==="answer","answer");
    await page.locator(".quiz-answer-options button").first().waitFor();
    assert.equal(await page.locator(".quiz-stage-ranking li").count(),16);
    assert.equal(await page.locator(".quiz-desk-card").count(),4);
    assert.equal(await page.locator("header").count(),1);
    assert.equal(await page.locator(".legal-footer").count(),0);
    assert.equal(await page.locator(".quiz-match-hud").count(),0);
    assert.equal(await page.locator(".quiz-question-reference").count(),0);
    assert.equal((await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--site-page"))).trim().toLowerCase(), "#030b30");
    for(const [width,height] of [[1920,1080],[1600,900],[1536,864],[1366,768],[1280,720],[2560,1440],[3440,1440],[820,1180],[390,844]]) {
      await page.setViewportSize({width,height});
      assert(await page.locator(".quiz-stage-ranking").isVisible());
      assert(await page.locator(".quiz-segment-clock").isVisible());
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), "horizontal overflow "+width);
      if (width >= 1280) {
        const layout = await page.evaluate(() => ({ height: innerHeight, scroll: document.documentElement.scrollHeight, bounds: [".quiz-main-screen", ".quiz-answer-options", ".quiz-power-desk", ".quiz-stage-ranking"].map(selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { selector, top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }) }));
        assert(layout.scroll <= height + 1, JSON.stringify(layout));
        assert(layout.bounds.every(r => r.top >= 60 && r.bottom <= height), JSON.stringify(layout));
        assert(layout.bounds[0].bottom <= layout.bounds[1].top && layout.bounds[1].bottom <= layout.bounds[2].top, JSON.stringify(layout));
      }
      await page.screenshot({path:path.join(output,"question-"+width+".png"),fullPage:true});
    }
    await page.setViewportSize({width:1366,height:768});
    await page.locator(".quiz-answer-options button").first().click();
    await until(async()=> (await as("admin","/rooms/"+room.code)).session.me.answer.sequence>0,"recorded");
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator(".quiz-answer-picked").waitFor();
    await page.getByRole("button",{name:"Son et mise en scène",exact:true}).click();
    const settings = page.getByRole("dialog",{name:"Réglages du plateau",exact:true});
    await settings.getByLabel("Couper le son",{exact:true}).check();
    await settings.getByLabel("Réduire les mouvements",{exact:true}).check();
    await settings.getByRole("button",{name:"Fermer",exact:true}).click();
    assert.equal(await page.locator(".quiz-stage").getAttribute("data-quiz-motion"),"off");
    await until(()=> observedRoom?.session?.phase==="locked","locked");
    assert.equal((await as("admin","/rooms/"+room.code)).session.question.solution,undefined);
    await page.screenshot({path:path.join(output,"locked.png"),fullPage:true});
    await until(()=> observedRoom?.session?.phase==="correction","correction");
    await page.screenshot({path:path.join(output,"correction.png"),fullPage:true});
    await until(()=> observedRoom?.phase==="summary","summary");
    await page.screenshot({path:path.join(output,"round-results.png"),fullPage:true});
    await until(()=> observedRoom?.round===2 && observedRoom?.session?.phase==="answer","second answer");
    await page.locator(".quiz-answer-options button").first().click();
    await until(()=> observedRoom?.status==="finished","finished");
    await page.locator(".quiz-scene-finale").waitFor();
    await page.screenshot({path:path.join(output,"finale.png"),fullPage:true});
    await page.locator(".quiz-scene-finale").waitFor({state:"hidden",timeout:20000});
    await page.getByRole("heading",{name:"Bilan de la partie",exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    const result={passed:true,blocker:"Ghostery",actualServer:true,players:16,fourPowers:true,singleHeader:true,sapphireTheme:true,noDesktopScroll:true,opening:true,reconnection:true,privateSuspense:true,rounds:2,finale:true,viewports:9,errors,output};
    fs.writeFileSync(path.join(output,"results.json"),JSON.stringify(result,null,2)); console.log(JSON.stringify(result,null,2));
  } finally { for (const socket of clients) socket.disconnect(); }
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
