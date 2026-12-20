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
const output = path.join(root, "docs/previews/quiz-catalogues", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Distinctions',exact:true}).click();
  const awards=page.locator('.quiz-distinction-editor');await awards.getByRole('navigation',{name:'Catalogue des distinctions',exact:true}).waitFor();
  assert(await awards.getByRole('button',{name:'Enregistrer les distinctions',exact:true}).isDisabled());
  await awards.getByRole('searchbox').fill('La machine');await awards.getByRole('navigation').getByRole('button',{name:'La machine',exact:true}).click();
  await awards.getByLabel('Description',{exact:true}).fill('Un aperçu de ma distinction.');await awards.getByRole('region',{name:'Aperçu en direct',exact:true}).getByText('Un aperçu de ma distinction.',{exact:true}).waitFor();
  await awards.getByRole('button',{name:'Ajouter une condition',exact:true}).click();const last=awards.getByLabel(/^Seuil [0-9]+$/).last();await last.fill('7');
  await awards.getByRole('button',{name:'Recharger',exact:true}).click();const discard=page.getByRole('dialog',{name:'Abandonner les modifications ?',exact:true});await discard.getByRole('button',{name:'Continuer à modifier',exact:true}).click();assert.equal(await last.inputValue(),'7');
  await awards.getByRole('button',{name:'Enregistrer les distinctions',exact:true}).click();await awards.getByText('Distinctions enregistrées.',{exact:true}).waitFor();
  assert.equal((await request('/api/quiz/admin/distinctions')).items.find(row=>row.id==='machine').description,'Un aperçu de ma distinction.');
  await awards.getByRole('button',{name:'Créer une distinction',exact:true}).click();await awards.getByLabel('Nom',{exact:true}).fill('Distinction atelier');await awards.getByLabel('Nom neutre',{exact:true}).fill('Distinction atelier');await awards.getByLabel('Rareté',{exact:true}).selectOption('epic');
  await awards.getByRole('button',{name:'Enregistrer les modifications',exact:true}).click();await awards.getByText('Distinctions enregistrées.',{exact:true}).waitFor();
  await awards.getByLabel('État du catalogue',{exact:true}).selectOption('inactive');await awards.getByRole('navigation').getByRole('button',{name:'Distinction atelier',exact:true}).waitFor();
  await awards.getByLabel('État du catalogue',{exact:true}).selectOption('all');
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});await awards.scrollIntoViewIfNeeded();assert(await awards.getByRole('region',{name:'Aperçu en direct',exact:true}).isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'distinctions-'+width+'.png'),fullPage:true});}
  await page.setViewportSize({width:1440,height:1000});await page.getByRole('button',{name:'Réactions',exact:true}).click();
  const reactions=page.locator('.quiz-reaction-editor');await reactions.getByRole('navigation',{name:'Catalogue des réactions',exact:true}).waitFor();
  await reactions.getByRole('button',{name:'Ajouter une réaction',exact:true}).click();await reactions.getByLabel('Nom',{exact:true}).fill('Bravo atelier');await reactions.getByLabel('Symbole',{exact:true}).fill('🎉');await reactions.getByLabel('Mascotte',{exact:true}).selectOption('nixie');await reactions.getByLabel('Disponible',{exact:true}).check();await reactions.getByLabel('Temps de recharge (secondes)',{exact:true}).fill('4.5');
  await reactions.getByRole('button',{name:'Tester l’animation',exact:true}).click();await reactions.locator('.quiz-catalogue-pulse').waitFor();assert.equal(await reactions.getByRole('region',{name:'Aperçu en direct',exact:true}).getByText('Bravo atelier',{exact:true}).count(),1);
  await reactions.getByRole('button',{name:'Choisir une illustration',exact:true}).click();await page.getByRole('dialog').last().waitFor();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
  await reactions.getByText('Accès et déblocage',{exact:false}).first().click();await reactions.locator('.quiz-avatar-conditions summary').click();await reactions.getByRole('button',{name:'Ajouter une condition d’XP',exact:true}).click();await reactions.getByLabel('XP minimum',{exact:true}).fill('150');
  await reactions.getByRole('button',{name:'Enregistrer les réactions',exact:true}).click();await reactions.getByText('Réactions enregistrées.',{exact:true}).waitFor();
  let saved=(await request('/api/quiz/admin/reactions')).items.find(row=>row.name==='Bravo atelier');assert.equal(saved.cooldownMs,4500);assert.equal(saved.conditions.categoryXp[0].minXp,150);assert.equal(saved.character,'nixie');
  await reactions.getByLabel('Nom',{exact:true}).fill('À abandonner');await reactions.getByRole('button',{name:'Recharger',exact:true}).click();await discard.getByRole('button',{name:'Abandonner et recharger',exact:true}).click();await until(async()=>(await reactions.getByLabel('Nom',{exact:true}).inputValue())==='Bravo atelier','discard reload');
  await reactions.getByText('Organisation et identifiant',{exact:true}).click();await reactions.getByRole('button',{name:'Dupliquer',exact:true}).click();assert.equal(await reactions.getByLabel('Nom',{exact:true}).inputValue(),'Bravo atelier (Copie)');assert.equal(await reactions.getByLabel('Disponible',{exact:true}).isChecked(),false);await reactions.getByRole('button',{name:'Enregistrer les réactions',exact:true}).click();await reactions.getByText('Réactions enregistrées.',{exact:true}).waitFor();
  await reactions.getByRole('searchbox').fill('introuvable');await reactions.getByText('Aucun résultat. Modifie la recherche ou crée un élément.',{exact:true}).waitFor();await reactions.getByRole('searchbox').fill('');
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});await reactions.scrollIntoViewIfNeeded();assert(await reactions.getByRole('region',{name:'Aperçu en direct',exact:true}).isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'reactions-'+width+'.png'),fullPage:true});}
  await page.setViewportSize({width:1440,height:1000});await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Réactions',exact:true}).click();await reactions.getByRole('navigation').getByRole('button',{name:'Bravo atelier',exact:true}).click();assert.equal(await reactions.getByLabel('Temps de recharge (secondes)',{exact:true}).inputValue(),'4.5');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',distinctions:true,reactions:true,creation:true,editing:true,livePreview:true,filters:true,discardProtection:true,duplication:true,conditions:true,persistence:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
