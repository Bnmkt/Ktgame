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
const output = path.join(root, "docs/previews/quiz-interactions", String(Date.now())); fs.mkdirSync(output, { recursive: true });
function start(args, cwd, env) { const child = spawn(process.execPath, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } }); child.stdout.on("data", chunk => logs += chunk); child.stderr.on("data", chunk => logs += chunk); processes.push(child); }
const token = jwt.sign({ id: "admin", sessionVersion: 0 }, secret);
async function request(route, method = "GET", body) { const response = await fetch(api + route, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data; }
async function until(check, label) { for (let i = 0; i < 240; i++) { try { if (await check()) return; } catch {} await new Promise(resolve => setTimeout(resolve, 500)); } throw Error(`Timeout: ${label}`); }
try {
  start(["src/index.js"], path.join(root, "server"), { DOTENV_CONFIG_PATH: path.join(temporary, "disabled.env"), NODE_ENV: "test", QUIZ_STARTER_CONTENT: "1", HOST: "127.0.0.1", PORT: new URL(api).port, CLIENT_DIST: path.join(root, "client/dist"), APP_BASE_PATH: "", JWT_SECRET: secret, CLIENT_ORIGIN: origin, PUBLIC_APP_URL: origin, ACCOUNTS_PROCESS_ENABLED: "0", GAME_WORKERS_ENABLED: "1", GAME_WORKERS: "2", HTTPS_KEY_PATH: "", HTTPS_CERT_PATH: "", HTTPS_PFX_PATH: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_FROM: "", SQLITE_PATH: path.join(temporary, "main.sqlite"), BUG_REPORT_UPLOAD_DIR: path.join(temporary, "bugs"), PATCHNOTES_UPLOAD_DIR: path.join(temporary, "images"), ...Object.fromEntries(["PARENTAL_DB_PATH", "TRIBUNAL_DB_PATH", "CHAT_DB_PATH", "STATUS_DB_PATH", "PATCHNOTES_DB_PATH", "REQUEST_LOG_PATH", "HELP_DB_PATH", "DATA_REQUEST_DB_PATH", "BUG_REPORT_DB_PATH", "CONTACT_NOTICE_DB_PATH", "EXECUTION_DB_PATH"].map(key => [key, path.join(temporary, `${key}.sqlite`)])) });

  await until(async () => (await fetch(api + "/api/health")).ok && (await fetch(origin)).ok, "servers");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.addInitScript(value => { localStorage.setItem("ktgame-token", value); localStorage.setItem("ktga-privacy-choice", JSON.stringify({ version: "2026-09-27", chosenAt: Date.now(), enabled: false })); }, token);
  const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message)); await blocker.enableBlockingInPage(page);
  page.setDefaultTimeout(15000);
  await page.addLocatorHandler(page.getByRole('dialog',{name:'Préparation du casino',exact:true}),async dialog=>{await dialog.getByRole('button',{name:'Entrer dans le casino',exact:true}).click();});
  async function create(route,body){const response=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});const result=await response.json();assert.equal(response.status,201,JSON.stringify(result));return result;}
  const category=await create('/api/quiz/admin/categories',{name:'Interactions de recette'});
  const png=Buffer.from(await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=960;canvas.height=600;const ctx=canvas.getContext('2d');ctx.fillStyle='#192f67';ctx.fillRect(0,0,960,600);ctx.fillStyle='#ffd276';ctx.fillRect(400,200,160,200);return canvas.toDataURL('image/png').split(',')[1];}),'base64');
  const uploaded=await fetch(api+'/api/quiz/admin/media',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/png','X-File-Name':'Image de recette.png'},body:png});assert.equal(uploaded.status,201);const illustration=await uploaded.json();
  for(let i=0;i<2;i++)await create('/api/quiz/admin/questions',{format:'boolean',prompt:'La forme dorée est un rectangle '+i,categoryId:category.id,status:'published',difficulty:'easy',points:100,mediaId:illustration.id,solution:{value:true},source:'Fixture locale',explanation:'Le rectangle doré.',verifiedAt:'2026-12-17'});
  await request('/api/quiz/admin/settings','PATCH',{presentation:{enabled:false},rules:{powersEnabled:false,totalQuestions:2,rounds:1,correctionMs:1000,pausesEnabled:true,pauseMaxMs:60000,durations:{boolean:20000}}});
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Réactions',exact:true}).click();
  await page.getByRole('button',{name:'Enregistrer les réactions',exact:true}).waitFor();
  await page.locator('.quiz-control-record > summary').filter({hasText:'Bravo'}).click();
  await page.getByLabel('Nom anglais',{exact:true}).first().fill('Bravo');
  await page.getByRole('button',{name:'Enregistrer les réactions',exact:true}).click();await page.getByText('Réactions enregistrées.',{exact:true}).waitFor();
  const room=await request('/api/quiz/rooms','POST',{themes:[category.id],formats:['boolean'],totalQuestions:2,rounds:1,finalReview:false});const route='/api/quiz/rooms/'+room.code;
  async function player(suffix,body){const response=await fetch(api+route+suffix,{method:'POST',headers:{Authorization:'Bearer '+jwt.sign({id:'player',sessionVersion:0},secret),'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,200);return response.json();}
  const {io}=createRequire(path.join(root,'client/package.json'))('socket.io-client');
  const hostSocket=io(api+'/quiz',{transports:['websocket'],auth:await request(route+'/stream','POST',{})});
  await new Promise((resolve,reject)=>{hostSocket.once('quiz-room',resolve);hostSocket.once('connect_error',reject);});
  await player('/join',{});const socket=io(api+'/quiz',{transports:['websocket'],auth:await player('/stream',{})});
  try{
    await new Promise((resolve,reject)=>{socket.once('quiz-room',resolve);socket.once('connect_error',reject);});let pushed;hostSocket.on('quiz-room',state=>{pushed=state;});
    await page.goto(origin+'/quiz/salon/'+room.code,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Réactions rapides',exact:true}).click();let menu=page.getByRole('dialog',{name:'Réactions rapides',exact:true});
    await menu.getByRole('button',{name:'Favori : Bravo',exact:true}).click();await menu.getByLabel('Sons des réactions',{exact:true}).uncheck();
    await menu.getByRole('button',{name:'Bravo',exact:true}).click();await page.locator('[data-quiz-player="admin"] .quiz-reaction-bubble').waitFor();
    await page.waitForTimeout(200);
    const bubble=page.locator('[data-quiz-player="admin"] .quiz-reaction-bubble');assert(await bubble.getByText('Bravo',{exact:true}).isVisible());
    await page.screenshot({path:path.join(output,'reaction.png'),fullPage:false});
    await player('/actions',{type:'ready',requestId:crypto.randomUUID()});await page.getByRole('button',{name:'Je suis prêt',exact:true}).click();await page.getByRole('button',{name:'Lancer la partie',exact:true}).click();
    await page.getByRole('button',{name:'Vrai',exact:true}).waitFor();
    await page.getByRole('button',{name:'Demander une pause',exact:true}).click();const pauseDialog=page.getByRole('dialog',{name:'Demander une pause',exact:true});await pauseDialog.getByLabel('Motif facultatif',{exact:true}).fill('Pause de recette');await pauseDialog.getByRole('button',{name:'Confirmer la demande',exact:true}).click();
    await page.getByRole('button',{name:'Agrandir l’image',exact:true}).click();let zoom=page.getByRole('dialog',{name:'Image agrandie',exact:true});await zoom.waitFor();
    const timer=await zoom.getByRole('timer').innerText();await zoom.getByRole('button',{name:'Augmenter le zoom',exact:true}).click();assert.notEqual(await zoom.getByLabel('Niveau de zoom',{exact:true}).innerText(),'100 %');
    const surface=zoom.locator('.quiz-image-viewport');await surface.hover();await page.mouse.wheel(0,-200);await page.waitForTimeout(1200);assert.notEqual(await zoom.getByRole('timer').innerText(),timer);
    const box=await surface.boundingBox();await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.down();await page.mouse.move(box.x+box.width*.6,box.y+box.height*.6);await page.mouse.up();assert(!(await surface.locator('img').getAttribute('style')).includes('translate(0px, 0px)'));
    await surface.dblclick();assert.equal(await zoom.getByLabel('Niveau de zoom',{exact:true}).innerText(),'100 %');
    const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});
    const touch=await surface.boundingBox(),cy=touch.y+touch.height/2,cx=touch.x+touch.width/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-40,y:cy},{x:cx+40,y:cy}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-80,y:cy},{x:cx+80,y:cy}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
    assert.notEqual(await zoom.getByLabel('Niveau de zoom',{exact:true}).innerText(),'100 %');
    for(const width of [1366,820,390]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'zoom-'+width+'.png'),fullPage:false});}
    await page.keyboard.press('Escape');await zoom.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Vrai',exact:true}).click();
    await until(()=>pushed?.pause?.startedAt!=null,'safe pause');await page.getByText('Partie en pause',{exact:true}).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});await page.getByText('Partie en pause',{exact:true}).waitFor();assert.equal((await request(route)).pause.reason,'Pause de recette');
    await page.getByRole('button',{name:'Réactions rapides',exact:true}).click();menu=page.getByRole('dialog',{name:'Réactions rapides',exact:true});assert.equal(await menu.getByRole('button',{name:'Favori : Bravo',exact:true}).getAttribute('aria-pressed'),'true');assert.equal(await menu.getByLabel('Sons des réactions',{exact:true}).isChecked(),false);await menu.getByRole('button',{name:'Bravo',exact:true}).click();
    await page.getByRole('button',{name:'Reprendre la partie',exact:true}).click();await page.getByRole('timer').filter({hasText:'Reprise dans'}).waitFor();
    await page.getByRole('button',{name:'Vrai',exact:true}).waitFor();
    await page.locator('.quiz-stage').evaluate(el=>el.requestFullscreen());assert(await page.evaluate(()=>!!document.fullscreenElement));
    await page.getByRole('button',{name:'Agrandir l’image',exact:true}).click();zoom=page.getByRole('dialog',{name:'Image agrandie',exact:true});await zoom.waitFor();assert(await zoom.evaluate(el=>document.fullscreenElement.contains(el)));
    await until(()=>pushed?.status==='finished','finished');await zoom.waitFor({state:'hidden'});
    await page.evaluate(()=>document.fullscreenElement?document.exitFullscreen():undefined);
    await page.getByRole('button',{name:'Rejouer',exact:true}).click();await player('/actions',{type:'ready',requestId:crypto.randomUUID()});await page.getByRole('button',{name:'Lancer la partie',exact:true}).click();await page.getByRole('button',{name:'Vrai',exact:true}).waitFor();
    await page.getByRole('button',{name:/Quitter.*partie|Quitter.*salon/i}).first().click();const leave=page.getByRole('dialog',{name:'Quitter la partie ?',exact:true});await leave.waitFor();await leave.getByRole('button',{name:'Continuer à jouer',exact:true}).click();assert.equal((await request(route)).players.find(row=>row.id==='admin').abandoned,false);
    assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',pause:true,resume:true,reload:true,reactions:true,favorites:true,preferences:true,administration:true,zoom:true,wheel:true,pan:true,pinch:true,timer:true,fullscreen:true,automaticClose:true,abandonConfirmation:true,viewports:3,errors,output}));
  }finally{socket.disconnect();hostSocket.disconnect();}
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
