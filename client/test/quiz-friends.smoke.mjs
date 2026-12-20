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
const output = path.join(root, "docs/previews/quiz-friends", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  const playerToken=jwt.sign({id:'player',sessionVersion:0},secret);
  async function player(route,body){const res=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+playerToken,'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(res.status,200);return res.json();}
  await player('/api/friends/request',{userId:'admin'});
  const identityUpdate=await fetch(api+'/api/quiz/identity',{method:'PATCH',headers:{Authorization:'Bearer '+playerToken,'Content-Type':'application/json'},body:JSON.stringify({favoriteTopics:'Sciences',favoriteFormats:['visual','pinpoint']})});assert.equal(identityUpdate.status,200);
  await page.addLocatorHandler(page.getByRole('dialog',{name:'Préparation du casino',exact:true}),async dialog=>{try{await dialog.getByRole('button',{name:'Entrer dans le casino',exact:true}).click({timeout:1500});}catch(error){if(await dialog.isVisible())throw error;}});
  await page.goto(origin+'/quiz',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Amis',exact:true}).click();
  const modal=page.getByRole('dialog',{name:'Amis',exact:true});await modal.getByRole('button',{name:/Demandes/}).click();await modal.getByRole('button',{name:'Accepter',exact:true}).click();
  await until(async()=>(await request('/api/friends')).friends.length===1,'shared friendship');
  await modal.getByRole('button',{name:'Amis',exact:true}).click();await modal.getByRole('button',{name:'Profil : Joueur Étoile',exact:true}).click();
  const profile=page.getByRole('dialog',{name:'Profil public',exact:true});await profile.waitFor();await profile.getByText('Sciences',{exact:true}).waitFor();await profile.getByText('Reconnaissance visuelle',{exact:true}).waitFor();await page.keyboard.press('Escape');await profile.waitFor({state:'hidden'});
  assert(await modal.getByRole('button',{name:'Demandes (0)',exact:true}).isDisabled());await modal.getByRole('textbox').fill('Observer');await modal.getByRole('listitem').getByRole('button',{name:'Ajouter',exact:true}).click();await modal.getByText('En attente',{exact:true}).waitFor();
  await modal.getByRole('textbox').fill('');
  for(const [width,height] of [[1366,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});assert(await modal.isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'friends-'+width+'.png')});}
  await modal.getByRole('button',{name:'Fermer',exact:true}).click();
  await page.goto(origin+'/quiz/profil',{waitUntil:'domcontentloaded'});
  await page.getByLabel('Thèmes favoris',{exact:true}).fill('Histoire');await page.getByLabel('Reconnaissance visuelle',{exact:true}).check();await page.getByRole('button',{name:'Enregistrer le profil',exact:true}).click();await until(async()=>(await request('/api/quiz/identity')).favoriteTopics==='Histoire','favorite topics saved');
  await page.getByLabel('Bio',{exact:true}).fill('Une bio partagée');await page.getByRole('button',{name:'Enregistrer la bio',exact:true}).click();await page.getByText('Bio enregistrée.',{exact:true}).waitFor();assert.equal((await request('/api/me')).profile.bio,'Une bio partagée');assert.equal((await request('/api/quiz/identity')).sharedBio,'Une bio partagée');
  await page.reload({waitUntil:'domcontentloaded'});await page.getByLabel('Thèmes favoris',{exact:true}).waitFor();assert.equal(await page.getByLabel('Thèmes favoris',{exact:true}).inputValue(),'Histoire');
  await page.getByRole('button',{name:'Amis',exact:true}).click();
  const room=await player('/api/quiz/rooms',{visibility:'public',totalQuestions:1,rounds:1});await page.evaluate(()=>window.dispatchEvent(new Event('ktga-connections-updated')));await modal.getByRole('button',{name:'Rejoindre',exact:true}).click();await page.waitForURL('**/quiz/salon/'+room.code);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,blocker:'Ghostery',sharedFriends:true,requests:true,search:true,quizProfile:true,quizRoom:true,viewports:3,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
