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
const output = path.join(root, "docs/previews/quiz-clarity", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  const catalogue=await request('/api/quiz/admin/shop');
  const shop=await request('/api/quiz/admin/shop','PUT',{revision:catalogue.revision,items:[
    {id:'clarity-title',type:'title',name:'Génie en différé',title:'Génie en différé',description:'Connaît la réponse après la correction.',price:500,enabled:true},
    {id:'clarity-plate',type:'nameplate',name:'Saphir',description:'Une plaque aux couleurs du Quiz.',price:1000,enabled:true},
    {id:'clarity-title-other',type:'title',name:'Oracle',title:'Oracle du pifomètre',description:'Les intuitions du plateau.',price:500,enabled:true},
  ]});
  await request('/api/quiz/shop/purchase','POST',{revision:shop.revision,itemId:'clarity-title'});
  await request('/api/quiz/shop/equip','POST',{type:'title',itemId:'clarity-title'});
  const pages=[['home','/quiz','.quiz-studio'],['profile','/quiz/profil','.quiz-inventory'],['shop','/quiz/boutique','.quiz-shop-tabs'],['ranking','/quiz/classements','.quiz-rank-panel'],['admin','/quiz/administration','.quiz-control-content']];
  for(const [name,route,ready] of pages){
    await page.goto(origin+route,{waitUntil:'domcontentloaded'});await page.locator(ready).waitFor();
    if(name==='shop'){
      await page.getByRole('navigation',{name:'Types d’articles'}).getByRole('button',{name:'Titres',exact:true}).click();
      const first=page.locator('.quiz-shop-grid .quiz-shop-item').first();
      assert.equal((await first.innerText()).split('Génie en différé').length-1,1);
      assert(!(await first.innerText()).includes('Connaît la réponse'));
      await first.locator('summary').click();assert((await first.innerText()).includes('Connaît la réponse'));await first.locator('summary').click();
      assert.equal(await page.locator('.quiz-shop-page .page-heading').getByText(/jetons/).count(),0);
    }
    if(name==='profile'){
      const slot=page.getByRole('region',{name:'Titres',exact:true});assert.equal((await slot.innerText()).split('Génie en différé').length-1,1);
      assert(!(await page.locator('main').innerText()).includes('Les informations de connexion'));
    }
    if(name==='home'){
      await page.locator('.quiz-contribute > summary').click();assert.equal(await page.getByRole('heading',{name:'Contribuer aux questions',exact:true}).count(),0);await page.locator('.quiz-contribute > summary').click();
    }
    if(name==='ranking'){assert.equal(await page.getByRole('heading',{name:'Classement Quiz',exact:true}).count(),1);assert(!(await page.locator('main').innerText()).includes('indépendant des résultats du Casino'));}
    for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){
      await page.setViewportSize({width,height});assert(await page.locator(ready).isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+name+' '+width);
      await page.screenshot({path:path.join(output,`${name}-${width}.png`),fullPage:true});
    }
  }
  await page.setViewportSize({width:1440,height:1000});await page.goto(origin+'/quiz',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Créer un salon',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Créer une partie KT Quiz',exact:true});
  await dialog.getByRole('button',{name:'Continuer',exact:true}).click();await dialog.getByRole('button',{name:'Continuer',exact:true}).click();
  await dialog.getByLabel('Validation des réponses',{exact:true}).selectOption('players');
  assert(!(await dialog.innerText()).includes('Prête à être créée'));assert(!(await dialog.innerText()).includes('Le petit conseil'));
  for(const width of [1440,390]){await page.setViewportSize({width,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,`creator-${width}.png`),fullPage:true});}
  await dialog.getByText('Règles du vote',{exact:true}).click();assert((await dialog.innerText()).includes('le vote de l’hôte compte double'));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',pages:5,creator:true,singleTitlePerItem:true,detailsAccessible:true,votingRulesPreserved:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
