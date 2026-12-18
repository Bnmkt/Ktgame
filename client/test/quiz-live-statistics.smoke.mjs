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
for (const id of ["admin", "player", "observer"]) { const row = { ...account, id, pseudo: id === "admin" ? "Admin" : id === "player" ? "Joueur Étoile" : "Observer", email: `${id}@example.test`, admin: id === "admin" }; db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(id, JSON.stringify(row), row.pseudo, row.email); } db.close();
async function freePort() { const server = createServer(); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port; }
const api = `http://127.0.0.1:${await freePort()}`, origin = api;
const processes = [], errors = []; let browser, logs = "";
const output = path.join(root, "docs/previews/quiz-live-statistics", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  page.setDefaultTimeout(15000);
  const { io } = createRequire(path.join(root, "client/package.json"))("socket.io-client");
  const clients=[];
  async function as(id,route,body) {
    const response=await fetch(api+"/api/quiz"+route,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+jwt.sign({id,sessionVersion:0},secret),"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));return data;
  }
  async function create(route,body) {
    const response=await fetch(api+"/api/quiz/admin/"+route,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});assert.equal(response.status,201);return response.json();
  }
  try {
    const cat=await create("categories",{name:"Validation de recette"});
    await create("questions",{format:"free",status:"published",prompt:"Quelle saison suit le printemps ?",categoryId:cat.id,difficulty:"easy",points:10,options:[],solution:{reference:"Été"},explanation:"L’été suit le printemps.",source:"Fixture locale",verifiedAt:"2026-12-16"});
    await request("/api/quiz/admin/settings","PATCH",{presentation:{enabled:false},rules:{totalQuestions:1,rounds:1,powersEnabled:false,preparationMs:1000,correctionMs:1000,validationMode:"players",validationVoteMs:30000,durations:{free:10000}}});
    await page.goto(origin+"/quiz",{waitUntil:"domcontentloaded"});
    await page.getByRole("button",{name:"Créer un salon",exact:true}).click();
    const dialog=page.getByRole("dialog");
    await dialog.getByRole("button",{name:"Continuer",exact:true}).click();await dialog.getByRole("button",{name:"Continuer",exact:true}).click();
    await dialog.getByLabel("Validation des réponses",{exact:true}).selectOption("players");
    assert.equal(await dialog.getByLabel("Validation des réponses",{exact:true}).inputValue(),"players");
    await page.keyboard.press("Escape");
    const room=await as("admin","/rooms",{formats:["free"],themes:[cat.id],totalQuestions:1,rounds:1,capacity:3,validationMode:"players",finalReview:true});
    const route="/rooms/"+room.code;
    for(const id of ["admin","player","observer"]){
      if(id!=="admin")await as(id,route+"/join",{});
      const ticket=await as(id,route+"/stream",{}),socket=io(api+"/quiz",{transports:["websocket"],auth:ticket});clients.push(socket);
      await new Promise((resolve,reject)=>{socket.once("quiz-room",resolve);socket.once("connect_error",reject);});
      await as(id,route+"/actions",{type:"ready",requestId:crypto.randomUUID()});
    }
    await page.goto(origin+"/quiz/salon/"+room.code,{waitUntil:"domcontentloaded"});
    await page.getByRole("button",{name:"Lancer la partie",exact:true}).click();
    await page.getByRole("textbox",{name:"Ta réponse"}).fill("saison estivale");
    let state=await as("admin",route);const stamp={sessionId:state.session.id,phaseNumber:state.session.phaseNumber};
    await as("player",route+"/actions",{type:"answer",...stamp,sequence:1,answer:{text:"saison chaude"},requestId:crypto.randomUUID()});
    await page.locator(".quiz-verdicts").waitFor();
    assert.equal(await page.locator('[data-quiz-verdict="admin"]').getByRole("button").count(),0);
    assert(await page.locator('[data-quiz-verdict="player"]').getByRole("button",{name:"Accepter",exact:true}).isVisible());
    await page.getByText("Départage des votes",{exact:true}).click();
    const votingRules=page.locator(".quiz-verdicts details p");
    state=await as("admin",route);
    assert(await votingRules.isVisible());assert((await votingRules.innerText()).includes(state.players.find(row=>row.id===state.arbiterId).pseudo));
    assert.equal(await page.locator('[data-quiz-verdict="observer"]').getByText("Sans réponse",{exact:true}).count(),1);
    await page.getByText("Départage des votes",{exact:true}).click();
    for(const width of [1366,820,390]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,"voting-"+width+".png"),fullPage:true});}
    await page.setViewportSize({width:1366,height:900});
    await page.locator('[data-quiz-verdict="player"]').getByRole("button",{name:"Accepter",exact:true}).click();
    await page.reload({waitUntil:"domcontentloaded"});
    await page.getByText("Ton vote : accepter",{exact:true}).waitFor();
    state=await as("admin",route);const voteStamp={sessionId:state.session.id,phaseNumber:state.session.phaseNumber};
    for(const id of ["player","observer"])await as(id,route+"/actions",{type:"validate",...voteStamp,subjectId:"admin",correct:id===state.arbiterId,requestId:crypto.randomUUID()});
    await as("observer",route+"/actions",{type:"validate",...voteStamp,subjectId:"player",correct:false,requestId:crypto.randomUUID()});
    await page.getByRole("heading",{name:"Ajustement",exact:true}).waitFor();
    state=await as("admin",route);assert.equal(state.history[0].results.find(row=>row.playerId==="admin").accuracy,1);assert.equal(state.history[0].results.find(row=>row.playerId==="player").accuracy,1);assert.equal(state.me.award,undefined);
    assert.equal(await page.locator("[data-quiz-adjust-player]").count(),3);
    const adjustment=page.locator('[data-quiz-adjust-player="player"]');
    await adjustment.getByLabel("Points à ajouter ou retirer",{exact:true}).fill("25");
    assert.equal(await page.getByLabel("Motif de l’ajustement",{exact:true}).count(),0);
    await adjustment.getByRole("button",{name:"Appliquer l’ajustement",exact:true}).click();
    await page.getByText("Joueur Étoile : +25 pts",{exact:true}).waitFor();
    for(const width of [1366,820,390]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,"adjustment-"+width+".png"),fullPage:true});}
    await page.reload({waitUntil:"domcontentloaded"});await page.getByText("Joueur Étoile : +25 pts",{exact:true}).waitFor();
    await page.getByRole("button",{name:"Confirmer le classement final",exact:true}).click();
    await page.getByRole("heading",{name:"Bilan de la partie",exact:true}).waitFor();
    const final=await as("admin",route);assert.equal(final.ranking[0].id,"player");assert(final.me.award);assert.equal(final.adjustments.length,1);
    await page.locator('[data-quiz-player="player"] .quiz-ranking-profile').click();
    const stats=page.getByRole('dialog',{name:'Statistiques de la partie · Joueur Étoile',exact:true});
    await stats.waitFor();
    for(const name of ['Vue générale','Performances','Score','Pouvoirs','Historique','Comparer']) {
      await stats.getByRole('tab',{name,exact:true}).click();
      await stats.getByRole('tabpanel',{name,exact:true}).waitFor();
      if(name==='Score'){
        const lines=await stats.locator('.quiz-statistics-ledger li').count();assert(lines>=2);
        assert((await stats.innerText()).includes('Ajustement de l’hôte'));
      }
      if(name==='Comparer')assert.equal(await stats.locator('tbody tr').count(),3);
    }
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.screenshot({path:path.join(output,'statistics-'+width+'.png'),fullPage:false});
    }
    await page.keyboard.press('Escape');await stats.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({passed:true,actualServer:true,blocker:"Ghostery",liveStatistics:true,scoreLedger:true,comparison:true,keyboardClose:true,voteMode:true,noSelfVote:true,randomArbiter:true,tieBreak:true,reload:true,finalAdjustment:true,adjustedWinner:true,viewports:3,errors,output}));
  }finally{for(const socket of clients)socket.disconnect();}
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
