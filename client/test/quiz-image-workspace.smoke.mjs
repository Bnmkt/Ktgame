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
const output = path.join(root, "docs/previews/quiz-image-workspace", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  await page.addLocatorHandler(page.getByRole("dialog", {name:"Préparation du casino",exact:true}), async dialog => { try { await dialog.getByRole("button", {name:"Entrer dans le casino",exact:true}).click({timeout:1500}); } catch(error) { if(await dialog.isVisible())throw error; } });
  async function create(route,body) {const response=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,201,JSON.stringify(data));return data;}
  async function upload(color,width,height) {
    const png=Buffer.from(await page.evaluate(({color,width,height})=>{const c=document.createElement('canvas');c.width=width;c.height=height;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,width,height);x.fillStyle='#ffd276';x.fillRect(width*.4,height*.3,width*.2,height*.4);return c.toDataURL('image/png').split(',')[1];},{color,width,height}),'base64');
    const response=await fetch(api+'/api/quiz/admin/media',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/png','X-File-Name':'Localisation.png'},body:png});assert.equal(response.status,201);return response.json();
  }
  const panorama=await upload('#192f67',2400,400),portrait=await upload('#314e39',600,800),map=await upload('#173877',1200,600);
  const category=await create('/api/quiz/admin/categories',{name:'Images interactives'});
  const common={categoryId:category.id,status:'published',difficulty:'easy',points:100,source:'Fixture locale',explanation:'Correction de recette.',verifiedAt:'2026-12-19'};
  const visual=await create('/api/quiz/admin/questions',{...common,format:'visual',answerMode:'free',prompt:'Reconnaître le panorama',mediaId:panorama.id,recognitionMediaIds:[portrait.id,map.id],solution:{reference:'Portal 2',variants:['Portal II']}});
  const pinpoint=await create('/api/quiz/admin/questions',{...common,format:'pinpoint',prompt:'Pointer la carte',mediaId:map.id,solution:{region:{type:'rectangle',x:.4,y:.3,width:.2,height:.4},falloff:.1,aspect:2}});
  const missing=await fetch(api+'/api/quiz/admin/questions',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...visual,recognitionMediaIds:['f'.repeat(64)+'.png']})});assert.equal(missing.status,400);
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Gérer la bibliothèque',exact:false}).click();await page.getByRole('searchbox').fill(visual.prompt);await page.getByRole('button',{name:'Modifier',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Modifier la question',exact:true});assert.equal(await editor.locator('.quiz-recognition-editor-row').count(),2);
  await editor.getByRole('button',{name:'Monter l’image 3',exact:true}).click();await editor.getByRole('tab',{name:'Prévisualisation',exact:true}).click();
  await editor.getByLabel('Ta réponse',{exact:true}).fill('Portal II');await editor.getByRole('button',{name:'Agrandir l’image',exact:true}).click();
  let zoom=page.getByRole('dialog',{name:'Image agrandie',exact:true});await zoom.waitFor();
  const input=zoom.getByLabel('Ta réponse',{exact:true}),surface=zoom.locator('.quiz-image-pan-viewport');assert.equal(await input.inputValue(),'Portal II');
  const before=await input.boundingBox();await surface.hover();await page.mouse.wheel(0,-500);await until(async()=>Number((await zoom.getByLabel('Niveau de zoom',{exact:true}).innerText()).replace(' %',''))>100,'wheel zoom');const after=await input.boundingBox();assert(Math.abs(before.x-after.x)<1&&Math.abs(before.y-after.y)<1);
  await input.fill('Titre en zoom');await zoom.getByRole('button',{name:'Image 2',exact:true}).click();assert.equal(await input.inputValue(),'Titre en zoom');await zoom.getByRole('button',{name:'Image 3',exact:true}).click();
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){
    await page.setViewportSize({width,height});await input.waitFor();const box=await surface.boundingBox();assert(box.height<=height*.49);for(const label of ['Réinitialiser','Fermer'])assert(await zoom.getByRole('button',{name:label,exact:true}).evaluate(el=>{const b=el.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}));assert(await input.evaluate(el=>{const box=el.getBoundingClientRect();return el.contains(document.elementFromPoint(box.left+15,box.top+15));}));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'recognition-'+width+'.png'),fullPage:false});
  }
  await page.keyboard.press('Escape');await zoom.waitFor({state:'hidden'});assert.equal(await editor.getByLabel('Ta réponse',{exact:true}).inputValue(),'Titre en zoom');await editor.getByRole('tab',{name:'Édition',exact:true}).click();await editor.getByRole('button',{name:'Enregistrer et publier',exact:true}).click();await editor.waitFor({state:'hidden'});
  const stored=(await request('/api/quiz/admin/questions')).find(row=>row.id===visual.id);assert.deepEqual(stored.recognitionMediaIds,[map.id,portrait.id]);assert.deepEqual((await request('/api/quiz/admin/questions/export')).questions.find(row=>row.id===visual.id).recognitionMediaIds,stored.recognitionMediaIds);
  await page.getByRole('searchbox').fill(pinpoint.prompt);await page.getByRole('button',{name:'Modifier',exact:true}).click();await editor.locator('.quiz-location-falloff rect').waitFor();
  assert.equal(Number(await editor.locator('.quiz-location-falloff rect').getAttribute('rx')),.1);await editor.getByLabel('Distance pour atteindre zéro point (% du grand côté)',{exact:true}).fill('20');assert.equal(Number(await editor.locator('.quiz-location-falloff rect').getAttribute('rx')),.2);
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:path.join(output,'editor-falloff.png'),fullPage:false});
  await editor.getByRole('tab',{name:'Prévisualisation',exact:true}).click();assert.equal(await editor.getByRole('tabpanel',{name:'Prévisualisation',exact:true}).locator('.quiz-location-falloff').count(),0);await editor.getByRole('button',{name:'Agrandir l’image',exact:true}).click();zoom=page.getByRole('dialog',{name:'Image agrandie',exact:true});await zoom.waitFor();
  const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  const touchBox=await zoom.locator('.quiz-image-pan-viewport').boundingBox(),cx=touchBox.x+touchBox.width/2,cy=touchBox.y+touchBox.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-40,y:cy},{x:cx+40,y:cy}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-80,y:cy},{x:cx+80,y:cy}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
  assert.notEqual(await zoom.getByLabel('Niveau de zoom',{exact:true}).innerText(),'100 %');assert.equal(await zoom.locator('.quiz-location-pin').count(),0,'pinch must not submit a point');await zoom.getByRole('button',{name:'Réinitialiser',exact:true}).click();
  assert.equal(await zoom.locator('.quiz-image-pan-viewport').evaluate(el=>el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}))),false);
  assert.equal(await zoom.locator('.quiz-image-edge-left').getAttribute('data-quiz-available'),'false');
  await zoom.locator('.quiz-image-pan-viewport').hover();await page.mouse.wheel(0,-450);await until(async()=>Number((await zoom.getByLabel('Niveau de zoom',{exact:true}).innerText()).replace(' %',''))>100,'map zoom');assert.equal(await zoom.locator('.quiz-image-edge-left').getAttribute('data-quiz-available'),'true');assert.equal(await zoom.locator('.quiz-image-guide').count(),1);assert.equal(await zoom.locator('.quiz-image-mouse').count(),2);
  const viewport=zoom.locator('.quiz-image-pan-viewport');const bounds=await viewport.boundingBox();await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.35);await page.mouse.down();await page.mouse.move(bounds.x+bounds.width*.55,bounds.y+bounds.height*.4);await page.mouse.up();assert.equal(await zoom.locator('.quiz-location-pin').count(),0,'pan must not submit a point');
  const target={x:bounds.x+bounds.width*.55,y:bounds.y+bounds.height*.4},plane=await zoom.locator('.quiz-location-canvas').boundingBox();await page.mouse.click(target.x,target.y);await zoom.locator('.quiz-location-pin ellipse').waitFor();assert(Math.abs(Number(await zoom.locator('.quiz-location-pin ellipse').getAttribute('cx'))-(target.x-plane.x)/plane.width)<.005);assert(Math.abs(Number(await zoom.locator('.quiz-location-pin ellipse').getAttribute('cy'))-(target.y-plane.y)/plane.height)<.005);
  const markerBefore=await zoom.locator('.quiz-location-pin ellipse').evaluate(el=>[el.getAttribute('cx'),el.getAttribute('cy')]);const beforeRight=await zoom.locator('.quiz-image-plane').getAttribute('style');await page.mouse.move(target.x,target.y);await page.mouse.down({button:'right'});await page.mouse.move(target.x+35,target.y+25,{steps:5});await page.mouse.up({button:'right'});assert.notEqual(await zoom.locator('.quiz-image-plane').getAttribute('style'),beforeRight);assert.deepEqual(await zoom.locator('.quiz-location-pin ellipse').evaluate(el=>[el.getAttribute('cx'),el.getAttribute('cy')]),markerBefore);
  await zoom.getByRole('button',{name:'Placer au centre',exact:true}).click();
  await page.keyboard.press('Escape');await zoom.waitFor({state:'hidden'});await page.keyboard.press('Escape');await editor.waitFor({state:'hidden'});
  await request('/api/quiz/admin/settings','PATCH',{presentation:{enabled:false},rules:{powersEnabled:false,totalQuestions:1,rounds:1,preparationMs:1000,correctionMs:1000,durations:{visual:20000}}});
  const room=await request('/api/quiz/rooms','POST',{formats:['visual'],themes:[category.id],totalQuestions:1,rounds:1,capacity:2,finalReview:false}),route='/api/quiz/rooms/'+room.code;
  const {io}=createRequire(path.join(root,'client/package.json'))('socket.io-client');
  const hostSocket=io(api+'/quiz',{transports:['websocket'],auth:await request(route+'/stream','POST',{})});
  await new Promise((resolve,reject)=>{hostSocket.once('quiz-room',resolve);hostSocket.once('connect_error',reject);});
  const playerToken=jwt.sign({id:'player',sessionVersion:0},secret);
  async function player(suffix,body){const res=await fetch(api+route+suffix,{method:'POST',headers:{Authorization:'Bearer '+playerToken,'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(res.status,200);return res.json();}
  await player('/join',{});const playerSocket=io(api+'/quiz',{transports:['websocket'],auth:await player('/stream',{})});
  try {
    await new Promise((resolve,reject)=>{playerSocket.once('quiz-room',resolve);playerSocket.once('connect_error',reject);});await player('/actions',{type:'ready',requestId:crypto.randomUUID()});
    await page.goto(origin+'/quiz/salon/'+room.code,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Couper le son',exact:true}).click();
    assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('ktga-audio-mix')).muted&&JSON.parse(localStorage.getItem('ktga-quiz-presentation')).muted));
    await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Activer le son',exact:true}).click();
    assert(await page.evaluate(()=>!JSON.parse(localStorage.getItem('ktga-audio-mix')).muted&&!JSON.parse(localStorage.getItem('ktga-quiz-presentation')).muted));
    await page.evaluate(()=>{localStorage.setItem('ktga-audio-mix',JSON.stringify({master:.75,muted:true}));window.dispatchEvent(new Event('ktga-sounds-updated'));});
    await page.getByRole('button',{name:'Activer le son',exact:true}).waitFor();
    await page.getByRole('button',{name:'Je suis prêt',exact:true}).click();await page.getByRole('button',{name:'Lancer la partie',exact:true}).click();
    await page.getByLabel('Ta réponse',{exact:true}).waitFor();await page.getByRole('button',{name:'Agrandir l’image',exact:true}).click();zoom=page.getByRole('dialog',{name:'Image agrandie',exact:true});await zoom.waitFor();const time=await zoom.getByRole('timer').innerText();
    await zoom.getByLabel('Ta réponse',{exact:true}).fill('Portal II');await until(async()=>(await request(route)).session.me.answer.value?.text==='Portal II','live title saved');
    await zoom.getByRole('button',{name:'Image 2',exact:true}).click();assert.equal(await zoom.getByLabel('Ta réponse',{exact:true}).inputValue(),'Portal II');await until(async()=>(await zoom.getByRole('timer').innerText())!==time,'live timer continues');
    await page.keyboard.press('Escape');await zoom.waitFor({state:'hidden'});await page.reload({waitUntil:'domcontentloaded'});await page.getByLabel('Ta réponse',{exact:true}).waitFor();assert.equal(await page.getByLabel('Ta réponse',{exact:true}).inputValue(),'Portal II');
    await page.getByRole('button',{name:'Agrandir l’image',exact:true}).click();await zoom.waitFor();await zoom.waitFor({state:'hidden',timeout:30000});
  } finally {playerSocket.disconnect();hostSocket.disconnect();}
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',liveTitleSaved:true,liveTimer:true,reload:true,automaticClose:true,multipleImages:true,panorama:true,externalControls:true,fixedViewport:true,rightDrag:true,directionalEdges:true,noContextMenu:true,singleClickPlacement:true,sharedMute:true,muteReload:true,wheel:true,pinch:true,mapPanWithoutAnswer:true,zoomedCoordinates:true,falloffShape:true,privateZone:true,persistence:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
