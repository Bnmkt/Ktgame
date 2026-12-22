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
const output = path.join(root, "docs/previews/quiz-format-settings", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  const preparation=page.getByRole('dialog',{name:'Préparation du casino',exact:true});
  async function dismissPreparation(dialog){try{await dialog.getByRole('button',{name:'Entrer dans le casino',exact:true}).click({timeout:1500});}catch(error){if(await dialog.isVisible())throw error;}}
  await page.addLocatorHandler(preparation,dismissPreparation);
  const before=await request('/api/quiz/admin/questions'),ambiences=await request('/api/quiz/admin/ambiences');
  const denied=await fetch(api+'/api/quiz/admin/settings',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt.sign({id:'player',sessionVersion:0},secret)},body:JSON.stringify({formatDefinitions:{qcm:{name:'Denied'}}})});assert.equal(denied.status,403);
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Formats de questions',exact:true}).click();
  const panel=page.locator('.quiz-format-settings');await panel.getByRole('navigation').getByRole('button',{name:/Image à localiser/}).click();
  await panel.getByLabel('Nom affiché',{exact:true}).fill('Exploration');await panel.getByLabel('Description du format',{exact:true}).fill('Reconnais le jeu et trouve le lieu.');await panel.getByLabel('Durée par défaut (secondes)',{exact:true}).fill('60');await panel.getByLabel('Consigne proposée',{exact:true}).fill('Où sommes-nous dans ce jeu ?');
  assert.equal(await panel.getByLabel('Aperçu du format',{exact:true}).getByText('Exploration',{exact:true}).count(),1);
  await panel.getByRole('button',{name:'Enregistrer les formats',exact:true}).click();await panel.getByText('Formats enregistrés.',{exact:true}).waitFor();
  const publicFormats=await request('/api/quiz/formats');assert.equal(publicFormats.find(row=>row.id==='locate').name,'Exploration');assert.equal(publicFormats.find(row=>row.id==='locate').durationMs,60000);
  assert.deepEqual(await request('/api/quiz/admin/questions'),before);assert.deepEqual(await request('/api/quiz/admin/ambiences'),ambiences);
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});await panel.scrollIntoViewIfNeeded();assert(await panel.isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'formats-'+width+'.png'),fullPage:true});}
  await page.setViewportSize({width:1440,height:1000});await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Formats de questions',exact:true}).click();await panel.getByRole('navigation').getByRole('button',{name:/Exploration/}).click();assert.equal(await panel.getByLabel('Durée par défaut (secondes)',{exact:true}).inputValue(),'60');
  await page.getByRole('button',{name:'Bibliothèque',exact:true}).click();await page.getByRole('button',{name:'Nouvelle question',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Nouvelle question',exact:true});await editor.getByLabel('Format',{exact:true}).selectOption('locate');assert.equal(await editor.getByLabel('Énoncé',{exact:true}).inputValue(),'Où sommes-nous dans ce jeu ?');
  await editor.getByLabel('Énoncé',{exact:true}).fill('Mon propre énoncé');await editor.getByLabel('Format',{exact:true}).selectOption('qcm');assert.equal(await editor.getByLabel('Énoncé',{exact:true}).inputValue(),'Mon propre énoncé');await editor.getByLabel('Format',{exact:true}).selectOption('locate');assert.equal(await editor.getByLabel('Énoncé',{exact:true}).inputValue(),'Mon propre énoncé');
  await editor.getByRole('button',{name:'Utiliser l’énoncé proposé',exact:true}).click();assert.equal(await editor.getByLabel('Énoncé',{exact:true}).inputValue(),'Où sommes-nous dans ce jeu ?');await editor.getByRole('button',{name:'Annuler',exact:true}).click();
  await page.goto(origin+'/quiz/profil',{waitUntil:'domcontentloaded'});await page.getByLabel('Exploration',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',rename:true,duration:true,description:true,prompt:true,existingContentPreserved:true,permissions:true,reload:true,profileLabels:true,viewports:3,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
