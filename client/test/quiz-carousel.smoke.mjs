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
const output = path.join(root, "docs/previews/quiz-carousel", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  async function create(route,body){const response=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();assert.equal(response.status,201,JSON.stringify(result));return result;}
  const category=await create('/api/quiz/admin/categories',{name:'Émission future'});
  let future=await create('/api/quiz/admin/ambiences',{name:'Voyage à venir',description:'Un concept en préparation',type:'classic',enabled:true,rules:{totalQuestions:2,rounds:1,powersEnabled:false},options:{themes:[category.id],formats:['boolean']}});
  let info=await request('/api/quiz');assert.equal(info.ambiences.find(row=>row.id===future.id).playable,false);assert.equal(info.ambiences.find(row=>row.id===future.id).availableQuestions,0);
  const launch=await fetch(api+'/api/quiz/rooms',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({ambienceId:future.id})});assert.equal(launch.status,409);
  // Simulate an ambience saved before retention and location formats existed.
  const legacyDb=new DatabaseSync(path.join(temporary,'main.sqlite.quiz.sqlite'));
  const legacy=JSON.parse(legacyDb.prepare('SELECT data FROM quiz_ambiences WHERE id=?').get(future.id).data);
  delete legacy.rules.historyRetentionDays;delete legacy.rules.durations.locate;delete legacy.rules.durations.pinpoint;
  legacy.rules.correctionMs=13000;
  legacyDb.prepare('UPDATE quiz_ambiences SET data=? WHERE id=?').run(JSON.stringify(legacy),future.id);legacyDb.close();
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Ambiances',exact:true}).click();
  const record=page.locator('.quiz-ambience-list article').filter({hasText:'Voyage à venir'});await record.getByRole('button',{name:'Modifier',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Modifier l’ambiance',exact:true});assert(await dialog.getByLabel('Visible dans le choix d’émission',{exact:true}).isChecked());assert.equal(await dialog.getByLabel('Conservation des événements détaillés (jours)',{exact:true}).inputValue(),'90');assert.equal(await dialog.getByLabel('Correction (secondes)',{exact:true}).inputValue(),'13');assert(await dialog.locator('form').evaluate(el=>el.checkValidity()));await dialog.getByRole('button',{name:'Enregistrer l’ambiance',exact:true}).click();await dialog.waitFor({state:'hidden'});
  await page.goto(origin+'/quiz',{waitUntil:'domcontentloaded'});const track=page.locator('.quiz-studio-presets'),active=track.locator('[aria-pressed=true]');await active.waitFor();
  assert.equal(await track.locator('.quiz-program-card').count(),info.ambiences.length*3);
  const unavailable=track.locator('.quiz-program-card').filter({hasText:'Voyage à venir'}).nth(1);
  const dots=page.locator('.quiz-program-dots');assert.equal(await dots.getByRole('button').count(),info.ambiences.length);assert.equal((await dots.innerText()).trim(),'');
  await dots.getByRole('button',{name:'Choisir l’émission : Voyage à venir · Indisponible',exact:true}).click();await until(async()=>(await active.getAttribute('data-quiz-program'))===future.id,'dot selection');
  assert.equal(await dots.locator('[aria-pressed=true]').count(),1);

  await active.focus();await page.keyboard.press('End');await until(async()=>(await unavailable.getAttribute('aria-pressed'))==='true','keyboard selection');
  assert(await page.getByRole('button',{name:'Créer un salon',exact:true}).isDisabled());assert.equal(await unavailable.getAttribute('data-quiz-available'),'false');assert.equal(await unavailable.evaluate(el=>getComputedStyle(el).filter),'grayscale(1)');
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(400);
    assert.equal(await active.getAttribute('data-quiz-program'),future.id,'Resize preserves selected show');
    assert(await page.getByRole('button',{name:'Créer un salon',exact:true}).isDisabled());
    await until(()=>active.evaluate(el=>{const box=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();return Math.abs((box.left+box.right-parent.left-parent.right)/2)<3;}),'centered selected card');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await until(()=>track.evaluate(el=>{const active=el.querySelector('[aria-pressed=true]'),other=el.querySelector('[aria-pressed=false]');return active.getBoundingClientRect().width>other.getBoundingClientRect().width*1.15;}),'selected scale');
    await page.removeLocatorHandler(preparation);if(await preparation.isVisible())await dismissPreparation(preparation);await page.addLocatorHandler(preparation,dismissPreparation);

    const layout=await page.locator('.quiz-program-window').evaluate(el=>{const box=el.getBoundingClientRect(),arrows=[...el.querySelectorAll('.quiz-program-arrow')].map(button=>{const rect=button.getBoundingClientRect();return {left:rect.left,right:rect.right,center:rect.top+rect.height/2,visible:button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))};}),style=getComputedStyle(el.querySelector('.quiz-studio-presets'));return {center:box.top+box.height/2,left:box.left,right:box.right,arrows,scrollbar:style.scrollbarWidth,mask:style.maskImage};});
    assert.equal(layout.scrollbar,'none');assert(layout.mask.includes('linear-gradient'));assert(layout.arrows.every(arrow=>arrow.visible&&Math.abs(arrow.center-layout.center)<2));assert(layout.arrows[0].left<=layout.left+5&&layout.arrows[1].right>=layout.right-5);
    await page.screenshot({path:path.join(output,'carousel-'+width+'.png'),fullPage:false});
  }
  await page.getByRole('button',{name:'Émission précédente',exact:true}).click();await until(async()=>(await unavailable.getAttribute('aria-pressed'))==='false','arrow selection');
  await track.hover();await page.mouse.wheel(-1500,0);await until(async()=>Number(await active.evaluate(el=>[...el.parentElement.children].indexOf(el)))%info.ambiences.length===0,'scroll selection');
  assert(await page.getByRole('button',{name:'Émission précédente',exact:true}).isEnabled());
  await page.getByRole('button',{name:'Émission précédente',exact:true}).click();
  await until(async()=>(await active.innerText()).includes('Voyage à venir'),'wrap backwards');
  await until(async()=>(await unavailable.getAttribute('aria-pressed'))==='true','wrap normalized');
  await page.getByRole('button',{name:'Émission suivante',exact:true}).click();
  await until(async()=>(await active.innerText()).includes(info.ambiences[0].name),'wrap forwards');
  await page.getByRole('button',{name:'Créer un salon',exact:true}).click();const creator=page.getByRole('dialog');await creator.getByRole('button',{name:'Continuer',exact:true}).click();assert(await creator.locator('.quiz-setup-preset').filter({hasText:'Voyage à venir'}).isDisabled());await page.keyboard.press('Escape');
  const questions=[];
  for(let i=0;i<2;i++)questions.push(await create('/api/quiz/admin/questions',{format:'boolean',status:'published',prompt:'Question de disponibilité '+i,explanation:'Vérification locale.',source:'Recette locale',verifiedAt:'2026-12-18',categoryId:category.id,solution:{value:true}}));
  info=await request('/api/quiz');assert.equal(info.ambiences.find(row=>row.id===future.id).playable,true);assert.equal(info.ambiences.find(row=>row.id===future.id).availableQuestions,2);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await until(async()=>(await unavailable.getAttribute('data-quiz-available'))==='true','live availability');await active.waitFor();await active.focus();await page.keyboard.press('End');await until(async()=>(await unavailable.getAttribute('aria-pressed'))==='true','ready selection');assert(await page.getByRole('button',{name:'Créer un salon',exact:true}).isEnabled());assert.equal(await unavailable.getAttribute('data-quiz-available'),'true');
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await unavailable.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  const room=await request('/api/quiz/rooms','POST',{ambienceId:future.id});assert.equal(room.options.totalQuestions,2);await request('/api/quiz/rooms/'+room.code+'/leave','POST',{});
  await request('/api/quiz/admin/questions/'+questions[0].id,'PATCH',{...questions[0],status:'disabled'});info=await request('/api/quiz');assert.equal(info.ambiences.find(row=>row.id===future.id).playable,false);
  future=(await request('/api/quiz/admin/ambiences')).find(row=>row.id===future.id);await request('/api/quiz/admin/ambiences/'+future.id+'/availability','PATCH',{revision:future.revision,enabled:false});assert(!(await request('/api/quiz')).ambiences.some(row=>row.id===future.id));
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',legacyAmbienceEditing:true,carousel:true,sideArrows:true,edgeFade:true,dotNavigation:true,hiddenScrollbar:true,infiniteWrap:true,liveAvailability:true,centeredSelection:true,keyboard:true,scroll:true,reducedMotion:true,unavailableVisible:true,adminSave:true,serverLaunchGuard:true,automaticAvailability:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
