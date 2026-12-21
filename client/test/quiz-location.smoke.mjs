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
const output = path.join(root, "docs/previews/quiz-location", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  await page.addLocatorHandler(page.getByRole("dialog", {name:"Préparation du casino",exact:true}), async dialog => { await dialog.getByRole("button", {name:"Entrer dans le casino",exact:true}).click(); });
  async function create(route,body) {const response=await fetch(api+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();assert.equal(response.status,201,JSON.stringify(data));return data;}
  async function upload(color,width,height) {
    const png=Buffer.from(await page.evaluate(({color,width,height})=>{const c=document.createElement('canvas');c.width=width;c.height=height;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,width,height);x.fillStyle='#ffd276';x.fillRect(width*.4,height*.3,width*.2,height*.4);return c.toDataURL('image/png').split(',')[1];},{color,width,height}),'base64');
    const response=await fetch(api+'/api/quiz/admin/media',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/png','X-File-Name':'Localisation.png'},body:png});assert.equal(response.status,201);return response.json();
  }
  const map=await upload('#192f67',1200,600),photo=await upload('#314e39',600,800);
  const categories={},questions={};
  for(const format of ['pinpoint','locate']) {
    categories[format]=await create('/api/quiz/admin/categories',{name:'Recette '+format});
    questions[format]=await create('/api/quiz/admin/questions',{format,prompt:'Localise la zone dorée '+format,categoryId:categories[format].id,status:'published',difficulty:'easy',points:100,mediaId:format==='locate'?photo.id:map.id,targetMediaId:format==='locate'?map.id:'',solution:{...(format==='locate'?{reference:'Portal 2',variants:['Portal II'],recognitionWeight:.5}:{}),aspect:999,falloff:.25,region:{type:'rectangle',x:.4,y:.3,width:.2,height:.4}},source:'Fixture locale',explanation:'Le centre de la zone dorée.',verifiedAt:'2026-12-17'});
    assert.equal(questions[format].solution.aspect,2);
  }
  const missing=await fetch(api+'/api/quiz/admin/questions',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...questions.locate,targetMediaId:'f'.repeat(64)+'.png'})});assert.equal(missing.status,400);
  await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Gérer la bibliothèque',exact:false}).click();
  await page.getByRole('searchbox').fill('Localise la zone dorée pinpoint');
  await page.getByRole('button',{name:'Modifier',exact:true}).click();
  const dialog=page.getByRole('dialog').filter({has:page.getByRole('tab',{name:'Édition',exact:true})});
  const region=dialog.locator('.quiz-location-region');
  async function clickAt(surface,x,y){await surface.scrollIntoViewIfNeeded();const box=await surface.boundingBox();await surface.click({position:{x:box.width*x,y:box.height*y}});}
  const draw=region.getByRole('button',{name:'Dessiner la zone',exact:true});
  await draw.waitFor();
  await region.getByLabel('Forme de la zone').selectOption('circle');await clickAt(draw,.5,.5);await clickAt(draw,.6,.5);assert.equal(await region.locator('ellipse.quiz-location-zone').count(),1);
  await region.getByLabel('Forme de la zone').selectOption('polygon');for(const [x,y] of [[.2,.2],[.8,.2],[.5,.8]])await clickAt(draw,x,y);assert.equal(await region.locator('polygon.quiz-location-zone').count(),1);
  await page.screenshot({path:path.join(output,'editor-polygon.png'),fullPage:true});
  await region.getByLabel('Forme de la zone').selectOption('rectangle');await clickAt(draw,.4,.3);await clickAt(draw,.6,.7);assert.equal(await region.locator('rect.quiz-location-zone').count(),1);
  await dialog.getByRole('button',{name:'Enregistrer et publier',exact:true}).click();await dialog.waitFor({state:'hidden'});
  questions.pinpoint=(await request('/api/quiz/admin/questions')).find(row=>row.id===questions.pinpoint.id);assert.equal(questions.pinpoint.revision,2);assert.equal(questions.pinpoint.solution.region.type,'rectangle');
  await page.getByRole('searchbox').fill('Localise la zone dorée locate');
  await page.getByRole('button',{name:'Modifier',exact:true}).click();
  await dialog.getByLabel('Nom du jeu attendu',{exact:true}).waitFor();
  assert.equal(await dialog.getByLabel('Nom du jeu attendu',{exact:true}).inputValue(),'Portal 2');
  assert.equal(await dialog.getByLabel('Part des points pour le nom (%)',{exact:true}).inputValue(),'50');
  await dialog.getByLabel('Part des points pour le nom (%)',{exact:true}).fill('50');
  await dialog.getByRole('button',{name:'Enregistrer et publier',exact:true}).click();await dialog.waitFor({state:'hidden'});
  const exported=await request('/api/quiz/admin/questions/export');assert.equal(exported.questions.filter(row=>row.id===questions.locate.id).length,1);assert.equal(exported.questions.find(row=>row.id===questions.locate.id).targetMediaId,map.id);
  await request('/api/quiz/admin/settings','PATCH',{presentation:{enabled:false},rules:{powersEnabled:false,speedWeight:0,totalQuestions:1,rounds:1,preparationMs:1000,correctionMs:15000,durations:{pinpoint:30000,locate:30000}}});
  const {io}=createRequire(path.join(root,'client/package.json'))('socket.io-client');
  for(const format of ['pinpoint','locate']) {
    const room=await request('/api/quiz/rooms','POST',{formats:[format],themes:[categories[format].id],totalQuestions:1,rounds:1,capacity:2,finalReview:false,hostAdvance:true});const route='/api/quiz/rooms/'+room.code;
    async function player(suffix,body){const response=await fetch(api+route+suffix,{method:'POST',headers:{Authorization:'Bearer '+jwt.sign({id:'player',sessionVersion:0},secret),'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,200);return response.json();}
    const hostTicket=await request(route+'/stream','POST',{});
    const hostSocket=io(api+'/quiz',{transports:['websocket'],auth:hostTicket});
    await new Promise((resolve,reject)=>{hostSocket.once('quiz-room',resolve);hostSocket.once('connect_error',reject);});
    await player('/join',{});const ticket=await player('/stream',{});const socket=io(api+'/quiz',{transports:['websocket'],auth:ticket});
    let pushedRoom;hostSocket.on('quiz-room',state=>{pushedRoom=state;});
    try {
      await new Promise((resolve,reject)=>{socket.once('quiz-room',resolve);socket.once('connect_error',reject);});await player('/actions',{type:'ready',requestId:crypto.randomUUID()});
      await page.goto(origin+'/quiz/salon/'+room.code,{waitUntil:'domcontentloaded'});
      await page.getByRole('button',{name:'Je suis prêt',exact:true}).click();await page.getByRole('button',{name:'Lancer la partie',exact:true}).click();
      await page.locator('.quiz-location-answer').waitFor();if(format==='locate'){await page.getByRole('img',{name:'Image à reconnaître',exact:true}).waitFor();await page.screenshot({path:path.join(output,'recognition-name.png'),fullPage:true});assert(await page.getByRole('button',{name:'2 · Emplacement',exact:true}).isDisabled());await page.getByLabel('Nom du jeu',{exact:true}).fill('Portal II');await until(async()=> (await request(route)).session.me.answer.value?.text==='Portal II','name saved');await page.reload({waitUntil:'domcontentloaded'});await page.getByLabel('Nom du jeu',{exact:true}).waitFor();assert.equal(await page.getByLabel('Nom du jeu',{exact:true}).inputValue(),'Portal II');for(const [width,height] of [[1280,720],[1920,1080],[390,844]]){
        await page.setViewportSize({width,height});
        const controls=page.locator('.quiz-location-tabs');await controls.scrollIntoViewIfNeeded();
        assert(await controls.evaluate(el=>{const box=el.getBoundingClientRect(),prompt=document.querySelector('.quiz-main-screen').getBoundingClientRect();return box.top>=prompt.bottom;}));
        for(const label of ['1 · Nom du jeu','2 · Emplacement'])assert(await page.getByRole('button',{name:label,exact:true}).evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}));
        assert.equal(await page.locator('.quiz-image-workspace-body .quiz-image-tools').count(),0);
        assert.equal(await page.locator('.quiz-image-control-panel .quiz-image-tools').count(),1);
        await page.screenshot({path:path.join(output,'controls-'+width+'.png')});
      }
      await page.getByRole('button',{name:'2 · Emplacement',exact:true}).click();}
      let surface=page.getByRole('button',{name:'Placer le repère',exact:true});await surface.waitFor();
      let state=await request(route);assert.equal(state.session.question.solution,undefined);assert.equal(await page.locator('.quiz-location-zone').count(),0);
      await clickAt(surface,.5,.5);await until(async()=>Math.abs((await request(route)).session.me.answer.value?.x-.5)<.01,'mouse saved');
      await page.reload({waitUntil:'domcontentloaded'});await surface.waitFor();await page.waitForFunction(()=>document.querySelector('.quiz-location-answer svg[aria-disabled="false"]'));
      assert.equal(await page.locator('.quiz-location-pin').count(),1);await surface.focus();await page.keyboard.press('ArrowRight');await until(async()=>Math.abs((await request(route)).session.me.answer.value?.x-.51)<.01,'keyboard saved');
      for(const [width,height] of [[1280,720],[1920,1080],[390,844]]) {
        await page.setViewportSize({width,height});await surface.scrollIntoViewIfNeeded();assert(await surface.isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        const box=await surface.boundingBox();assert(box.width>100&&box.height>100);
        await page.screenshot({path:path.join(output,`${format}-${width}.png`),fullPage:true});
      }
      const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true});const box=await surface.boundingBox();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width*.5,y:box.y+box.height*.5}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
      await until(async()=>Math.abs((await request(route)).session.me.answer.value?.x-.5)<.005,'touch saved');
      state=await request(route);await player('/actions',{type:'answer',sessionId:state.session.id,phaseNumber:state.session.phaseNumber,sequence:1,answer:{...(format==='locate'?{text:'Mauvais jeu'}:{}),x:.725,y:.5},requestId:crypto.randomUUID()});
      if(format==='locate') {
        await page.locator('.quiz-verdicts').getByText('Validez le nom du jeu uniquement. La proximité du repère est calculée automatiquement.',{exact:true}).waitFor({timeout:40000});
        const ballot=page.locator('.quiz-corrections article').filter({hasText:'Mauvais jeu'});
        assert.equal(await ballot.count(),1);
        assert.equal((await request(route)).session.hostId,'admin');
        await ballot.getByRole('button',{name:'Refuser',exact:true}).click();
      }
      await until(()=>pushedRoom?.history?.length>0,'history');
      await page.locator('.quiz-location-correction .quiz-location-zone').waitFor({timeout:12000});
      await page.reload({waitUntil:'domcontentloaded'});await page.locator('.quiz-location-correction .quiz-location-zone').waitFor();
      state=await request(route);assert.equal(state.session.results.find(row=>row.playerId==='admin').delta,100);assert.equal(state.session.results.find(row=>row.playerId==='player').delta,format==='locate'?25:50);
      await page.locator('.quiz-location-correction .quiz-location-zone').waitFor();assert.equal(await page.locator('.quiz-location-player-pin').count(),2);
      await page.getByRole('button',{name:'Voir le placement de Joueur Étoile',exact:true}).click();
      const selected=page.locator('.quiz-result-player-list > [data-quiz-selected=true]');assert((await selected.innerText()).includes('50 %'));
      const marker=page.locator('.quiz-location-player-pin[data-quiz-location-player=player]');assert.equal(await marker.getAttribute('aria-pressed'),'true');
      const colour=await marker.evaluate(el=>getComputedStyle(el).getPropertyValue('--quiz-pin-colour').trim());assert.equal(colour,await selected.evaluate(el=>getComputedStyle(el).getPropertyValue('--quiz-pin-colour').trim()));
      assert.notEqual(colour,await page.locator('.quiz-location-player-pin[data-quiz-location-player=admin]').evaluate(el=>getComputedStyle(el).getPropertyValue('--quiz-pin-colour').trim()));
      assert.equal(Number(await marker.locator('.quiz-location-marker-shape').evaluate(el=>getComputedStyle(el).fillOpacity)),.82);
      const beforeZoom=await marker.boundingBox();await page.locator('.quiz-result-map').getByRole('button',{name:'Augmenter le zoom',exact:true}).click();const afterZoom=await marker.boundingBox();assert(Math.abs(beforeZoom.width-afterZoom.width)<1);
      const plane=await page.locator('.quiz-result-map .quiz-location-canvas').boundingBox();assert(Math.abs(afterZoom.x+afterZoom.width/2-(plane.x+plane.width*.725))<2);assert(Math.abs(afterZoom.y+afterZoom.height-(plane.y+plane.height*.5))<2);
      await page.locator('.quiz-result-map').getByRole('button',{name:'Réinitialiser',exact:true}).click();

      if(format==='locate'){assert((await selected.innerText()).includes('Mauvais jeu'));await page.locator('.quiz-result-solution').getByRole('heading',{name:'Portal 2',exact:true}).waitFor();}
      assert.equal(await page.locator('.quiz-stage-ranking').count(),0);assert.equal(await page.locator('.quiz-verdicts').count(),0);
      for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){await page.setViewportSize({width,height});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,`${format}-correction-${width}.png`),fullPage:true});}
      await page.getByRole('button',{name:'Voir le bilan de manche',exact:true}).click();
      const confirmation=page.getByRole('dialog',{name:'Passer à la suite ?',exact:true});await confirmation.waitFor();assert.equal((await request(route)).session.phase,'correction');
      await confirmation.getByRole('button',{name:'Rester sur les résultats',exact:true}).click();assert.equal((await request(route)).session.phase,'correction');
      await page.getByRole('button',{name:'Voir le bilan de manche',exact:true}).click();await confirmation.getByRole('button',{name:'Confirmer et continuer',exact:true}).click();
      await page.getByRole('button',{name:'Voir le classement final',exact:true}).click();await confirmation.getByRole('button',{name:'Confirmer et continuer',exact:true}).click();
      await until(()=>pushedRoom?.status==='finished','finished');
    } finally {socket.disconnect();hostSocket.disconnect();}
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',formats:2,shapes:3,oneQuestionTwoImages:true,serverDimensions:true,colouredPointers:true,transparentPins:true,preciseZoomAnchor:true,hostProgression:true,placementAccuracy:true,separateControls:true,mouse:true,touch:true,keyboard:true,reload:true,privateZone:true,partialScore:true,identification:true,nameVariants:true,hostValidation:true,weightedScore:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
