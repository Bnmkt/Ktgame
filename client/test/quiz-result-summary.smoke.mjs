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
const output = path.join(root, "docs/previews/quiz-result-summary", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  const preparation=page.getByRole('dialog',{name:'Préparation du casino',exact:true});
  await page.addLocatorHandler(preparation,async dialog=>{try{await dialog.getByRole('button',{name:'Entrer dans le casino',exact:true}).click({timeout:1500});}catch(error){if(await dialog.isVisible())throw error;}});
  async function create(route,body){const response=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,201);return response.json();}
  try {
    await request('/api/quiz/admin/settings','PATCH',{presentation:{enabled:true,compactTransitions:true,preset:'classic'},rules:{powersEnabled:false,totalQuestions:4,rounds:2,preparationMs:1000,correctionMs:1000,speedWeight:0,durations:{qcm:5000}}});
    const category=await create('/api/quiz/admin/categories',{name:'Culture jeux vidéo'});
    for(const [prompt,a,b] of [['Quel studio a créé Portal ?','Valve','Nintendo'],['Quel est le frère de Mario ?','Luigi','Sonic'],['Quel jeu se déroule à Hyrule ?','Zelda','Halo'],['Qui est un hérisson bleu ?','Sonic','Mario']])await create('/api/quiz/admin/questions',{format:'qcm',status:'published',categoryId:category.id,prompt,options:[{id:'a',text:a},{id:'b',text:b}],solution:{optionIds:['a']},difficulty:'easy',points:100,explanation:'La réponse attendue est '+a+'.',source:'Démonstration locale',verifiedAt:'2026-12-21'});
    const room=await as('admin','/rooms',{name:'Aperçu des scores',totalQuestions:4,rounds:2,capacity:5,formats:['qcm'],themes:[category.id],hostAdvance:true,finalReview:false}),route='/rooms/'+room.code;
    await connect('admin',room.code);
    for(let i=0;i<4;i++){const id='player'+i;await as(id,route+'/join',{});await connect(id,room.code);await as(id,route+'/actions',{type:'ready',requestId:crypto.randomUUID()});}
    await page.goto(origin+'/quiz/salon/'+room.code,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Je suis prêt',exact:true}).click();await page.getByRole('button',{name:'Lancer la partie',exact:true}).click();
    const confirmation=page.getByRole('dialog',{name:'Passer à la suite ?',exact:true});
    for(let question=0;question<2;question++){
      await until(()=>observedRoom?.session?.phase==='answer'&&observedRoom.questionInRound===question+1,'answer');
      const session=observedRoom.session;
      for(const [i,id] of ['admin','player0','player1','player2'].entries())await as(id,route+'/actions',{type:'answer',requestId:crypto.randomUUID(),sessionId:session.id,phaseNumber:session.phaseNumber,sequence:1,answer:{optionIds:[i<2?'a':'b']}});
      await until(()=>observedRoom?.session?.phase==='correction','correction');await page.locator('.quiz-question-results').waitFor();
      assert.equal(await page.locator('.quiz-result-player-list > li').count(),5);assert.equal(await page.locator('.quiz-result-player-list > [data-quiz-outcome=correct]').count(),2);assert.equal(await page.locator('.quiz-result-player-list > [data-quiz-outcome=incorrect]').count(),2);assert.equal(await page.locator('.quiz-result-player-list > [data-quiz-outcome=absent]').count(),1);
      assert.equal(await page.locator('.quiz-stage-ranking').count(),0);assert.equal(await page.locator('.quiz-stage-score-detail').count(),0);
      await page.locator('.quiz-result-calculation summary').first().click();assert((await page.locator('.quiz-result-calculation').first().innerText()).includes('100'));await page.locator('.quiz-result-calculation summary').first().click();
      for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'question-'+width+'.png'),fullPage:true});}
      const next=page.getByRole('button',{name:question===0?'Question suivante':'Voir le bilan de manche',exact:true});await next.click();await confirmation.waitFor();
      assert.equal((await as('admin',route)).session.id,session.id);assert.equal((await as('admin',route)).session.phase,'correction');await page.keyboard.press('Escape');await confirmation.waitFor({state:'hidden'});
      await next.click();await confirmation.getByRole('button',{name:'Rester sur les résultats',exact:true}).click();await next.click();await confirmation.getByRole('button',{name:'Confirmer et continuer',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Manche 1 terminée',exact:true}).waitFor();assert.equal(await page.locator('.quiz-round-player-list > li').count(),5);
    assert((await page.locator('.quiz-round-player-list > li').first().innerText()).includes('+200'));assert((await page.locator('.quiz-round-player-list > li').first().innerText()).includes('2/2'));
    await page.locator('.quiz-round-recap summary').click();assert.equal(await page.locator('.quiz-round-recap article').count(),2);await page.locator('.quiz-round-recap summary').click();
    for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'round-'+width+'.png'),fullPage:true});}
    await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Manche 1 terminée',exact:true}).waitFor();
    await page.getByRole('button',{name:'Manche suivante',exact:true}).click();await confirmation.waitFor();assert.equal((await as('admin',route)).phase,'summary');await confirmation.getByRole('button',{name:'Confirmer et continuer',exact:true}).click();await until(()=>observedRoom?.round===2,'next round');
    assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',correctIncorrectAbsent:true,points:true,noDuplicates:true,hostConfirmation:true,cancel:true,reload:true,roundRecap:true,viewports:3,output}));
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
