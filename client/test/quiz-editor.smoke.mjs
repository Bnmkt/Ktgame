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
const output = path.join(root, "docs/previews/quiz-editor", String(Date.now())); fs.mkdirSync(output, { recursive: true });
function start(args, cwd, env) { const child = spawn(process.execPath, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } }); child.stdout.on("data", chunk => logs += chunk); child.stderr.on("data", chunk => logs += chunk); processes.push(child); }
const token = jwt.sign({ id: "admin", sessionVersion: 0 }, secret);
async function request(route, method = "GET", body) { const response = await fetch(api + route, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data; }
async function until(check, label) { for (let i = 0; i < 240; i++) { try { if (await check()) return; } catch {} await new Promise(resolve => setTimeout(resolve, 500)); } throw Error(`Timeout: ${label}`); }
try {
  start(["src/index.js"], path.join(root, "server"), { DOTENV_CONFIG_PATH: path.join(temporary, "disabled.env"), NODE_ENV: "test", QUIZ_STARTER_CONTENT: "1", HOST: "127.0.0.1", PORT: new URL(api).port, CLIENT_DIST: path.join(root, "client/dist"), APP_BASE_PATH: "", JWT_SECRET: secret, CLIENT_ORIGIN: origin, PUBLIC_APP_URL: origin, ACCOUNTS_PROCESS_ENABLED: "0", GAME_WORKERS_ENABLED: "1", GAME_WORKERS: "2", HTTPS_KEY_PATH: "", HTTPS_CERT_PATH: "", HTTPS_PFX_PATH: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_FROM: "", SQLITE_PATH: path.join(temporary, "main.sqlite"), BUG_REPORT_UPLOAD_DIR: path.join(temporary, "bugs"), PATCHNOTES_UPLOAD_DIR: path.join(temporary, "images"), ...Object.fromEntries(["PARENTAL_DB_PATH", "TRIBUNAL_DB_PATH", "CHAT_DB_PATH", "STATUS_DB_PATH", "PATCHNOTES_DB_PATH", "REQUEST_LOG_PATH", "HELP_DB_PATH", "DATA_REQUEST_DB_PATH", "BUG_REPORT_DB_PATH", "CONTACT_NOTICE_DB_PATH", "EXECUTION_DB_PATH"].map(key => [key, path.join(temporary, `${key}.sqlite`)])) });

  await until(async () => (await fetch(api + "/api/health")).ok && (await fetch(origin)).ok, "servers");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.addInitScript(value => { if (!localStorage.getItem("ktgame-token")) localStorage.setItem("ktgame-token", value); localStorage.setItem("ktga-privacy-choice", JSON.stringify({ version: "2026-09-27", chosenAt: Date.now(), enabled: false })); }, token);
  const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message)); await blocker.enableBlockingInPage(page);
  page.setDefaultTimeout(15000);
  await page.addLocatorHandler(page.getByRole('dialog',{name:'Préparation du casino',exact:true}),async dialog=>{await dialog.getByRole('button',{name:'Entrer dans le casino',exact:true}).click();});
  async function create(route,body) {const response=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,201);return response.json();}
  const rootCat=await create('/api/quiz/admin/categories',{name:'Culture de recette'});
  const child=await create('/api/quiz/admin/categories',{name:'Sciences de recette',parentId:rootCat.id});
  const deep=await create('/api/quiz/admin/categories',{name:'Planètes de recette',parentId:child.id});
  const sibling=await create('/api/quiz/admin/categories',{name:'Nature de recette',parentId:rootCat.id});
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Gérer la bibliothèque',exact:false}).click();
  await page.getByRole('button',{name:'Nouvelle question',exact:true}).click();
  let editor=page.getByRole('dialog',{name:'Nouvelle question',exact:true});
  await editor.getByRole('button',{name:'Catégorie principale : Culture de recette',exact:true}).click();
  const deepLabel='Sous-catégorie : Culture de recette › Sciences de recette › Planètes de recette', siblingLabel='Sous-catégorie : Culture de recette › Nature de recette';
  await editor.getByRole('button',{name:deepLabel,exact:true}).click();await editor.getByRole('button',{name:siblingLabel,exact:true}).click();
  assert.equal(await editor.getByLabel('Catégorie',{exact:true}).count(),0);
  await editor.getByLabel('Énoncé',{exact:true}).fill('Une question interactive de recette');
  await editor.getByLabel('Format',{exact:true}).selectOption('boolean');
  await editor.getByLabel('Réponse officielle',{exact:true}).selectOption('true');
  await editor.getByLabel('Explication',{exact:true}).fill('La réponse correcte est vraie.');
  await editor.getByLabel('Source de vérification',{exact:true}).fill('Fixture locale');
  await editor.getByLabel('Date de vérification',{exact:true}).fill('2026-12-17');
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){
    await page.setViewportSize({width,height});const box=await editor.boundingBox();assert(Math.abs(box.width-width)<2&&Math.abs(box.height-height)<2,JSON.stringify(box));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert(await editor.getByRole('button',{name:'Publier',exact:true}).evaluate(el=>{const box=el.getBoundingClientRect();return el.contains(document.elementFromPoint(box.right-12,box.top+12));}));
    const dimensions=await editor.locator('input:not([type=checkbox]):not([type=radio]),select').evaluateAll(rows=>rows.filter(el=>el.getClientRects().length).map(el=>({height:el.getBoundingClientRect().height,radius:getComputedStyle(el).borderRadius})));
    assert(dimensions.every(row=>row.height>=44&&row.radius==='8px'),JSON.stringify(dimensions));
    await page.screenshot({path:path.join(output,`editor-${width}.png`),fullPage:false});
    await editor.getByRole('tab',{name:'Prévisualisation',exact:true}).click();
    assert.equal(await editor.getByLabel('Énoncé',{exact:true}).isVisible(),false);
    await editor.getByRole('button',{name:'Vrai',exact:true}).click();
    assert.equal(await editor.getByRole('button',{name:'Vrai',exact:true}).getAttribute('aria-pressed'),'true');
    await editor.getByRole('button',{name:'Voir la correction',exact:true}).click();await editor.getByText('Réponse attendue : Vrai',{exact:true}).waitFor();
    await page.screenshot({path:path.join(output,`preview-${width}.png`),fullPage:false});
    await editor.getByRole('tab',{name:'Édition',exact:true}).click();
    assert.equal(await editor.getByLabel('Énoncé',{exact:true}).inputValue(),'Une question interactive de recette');
    assert.equal(await editor.getByRole('button',{name:deepLabel,exact:true}).getAttribute('aria-pressed'),'true');
  }
  await editor.getByRole('button',{name:'Publier',exact:true}).click();await editor.waitFor({state:'hidden'});
  let stored=(await request('/api/quiz/admin/questions')).find(row=>row.prompt==='Une question interactive de recette');assert.deepEqual(new Set(stored.subcategoryIds),new Set([deep.id,sibling.id]));
  const data=await request('/api/quiz');assert.equal(data.coverage.filter(row=>row.categoryId===rootCat.id).reduce((sum,row)=>sum+row.count,0),1);
  const {quizQuestionCount}=await import('../src/features/quiz/room-setup.js');assert.equal(quizQuestionCount(data,['boolean'],[rootCat.id,deep.id,sibling.id]),1);
  await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Gérer la bibliothèque',exact:false}).click();
  await page.getByLabel('Catégorie',{exact:true}).selectOption(deep.id);await page.getByRole('button',{name:'Modifier',exact:true}).click();editor=page.getByRole('dialog',{name:'Modifier la question',exact:true});
  assert.equal(await editor.getByRole('button',{name:deepLabel,exact:true}).getAttribute('aria-pressed'),'true');
  await editor.getByRole('tab',{name:'Édition',exact:true}).focus();await page.keyboard.press('ArrowRight');assert.equal(await editor.getByRole('tab',{name:'Prévisualisation',exact:true}).getAttribute('aria-selected'),'true');await page.keyboard.press('Escape');await editor.waitFor({state:'hidden'});
  // The same full-screen editor is available to an ordinary contributor.
  await page.evaluate(value=>localStorage.setItem('ktgame-token',value),jwt.sign({id:'player',sessionVersion:0},secret));
  await page.goto(origin+'/quiz',{waitUntil:'domcontentloaded'});await page.getByText('Contribuer aux questions',{exact:true}).click();await page.getByRole('button',{name:'Proposer une question',exact:true}).click();
  editor=page.getByRole('dialog',{name:'Nouvelle question',exact:true});
  await editor.getByRole('button',{name:'Catégorie principale : Culture de recette',exact:true}).click();await editor.getByRole('button',{name:deepLabel,exact:true}).click();await editor.getByRole('button',{name:siblingLabel,exact:true}).click();
  await editor.getByLabel('Énoncé',{exact:true}).fill('Proposition interactive de recette');await editor.getByLabel('Format',{exact:true}).selectOption('free');
  await editor.getByLabel('Réponse officielle',{exact:true}).fill('Réponse de recette');await editor.getByLabel('Explication',{exact:true}).fill('Explication de la proposition');await editor.getByLabel('Source de vérification',{exact:true}).fill('Fixture locale');await editor.getByLabel('Date de vérification',{exact:true}).fill('2026-12-17');
  await editor.getByRole('tab',{name:'Prévisualisation',exact:true}).click();await editor.getByLabel('Ta réponse',{exact:true}).fill('Mon essai');await editor.getByRole('button',{name:'Voir la correction',exact:true}).click();await editor.getByText('Réponse attendue : Réponse de recette',{exact:true}).waitFor();
  assert.equal(await editor.getByRole('button',{name:'Publier',exact:true}).count(),0);await page.screenshot({path:path.join(output,'contribution.png'),fullPage:false});
  await editor.getByRole('button',{name:'Soumettre à la validation',exact:true}).click();await editor.waitFor({state:'hidden'});
  const pending=(await request('/api/quiz/admin/questions')).find(row=>row.prompt==='Proposition interactive de recette');assert.equal(pending.status,'pending');assert.equal(pending.authorId,'player');assert.deepEqual(new Set(pending.subcategoryIds),new Set([deep.id,sibling.id]));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',fullScreen:true,previewInteraction:true,previewCorrection:true,consistentInputs:true,multipleSubcategories:true,nestedCategories:true,coverageDeduplicated:true,persistence:true,contribution:true,keyboard:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
