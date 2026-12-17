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
const output = path.join(root, "docs/previews/quiz-distinctions", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  await request('/api/quiz/admin/settings','PATCH',{presentation:{enabled:false},rules:{powersEnabled:false,totalQuestions:1,rounds:1,correctionMs:1000,durations:{boolean:5000}}});
  const shop=await request('/api/quiz/admin/shop');
  await request('/api/quiz/admin/shop','PUT',{revision:shop.revision,items:[...shop.items,{id:'fixture-title',name:'Titre de recette',type:'title',title:'Collectionneur de recette',enabled:false,price:0,conditions:{}}]});
  const catalogue=await request('/api/quiz/admin/distinctions');assert.equal(catalogue.items.length,49);
  const machine=catalogue.items.find(row=>row.id==='machine');machine.minQuestions=1;machine.conditions=[{metric:'questions',op:'gte',value:1}];machine.ranking={metric:'questions',mode:'max'};machine.reward={itemId:'fixture-title',threshold:2};
  await request('/api/quiz/admin/distinctions','PUT',catalogue);
  const before=await request('/api/quiz/profile');
  const room=await request('/api/quiz/rooms','POST',{formats:['boolean'],totalQuestions:1,rounds:1,autoStart:true,autoStartSeconds:5,finalReview:false});const route='/api/quiz/rooms/'+room.code;
  async function player(suffix,body){const response=await fetch(api+route+suffix,{method:'POST',headers:{Authorization:'Bearer '+jwt.sign({id:'player',sessionVersion:0},secret),'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(response.status,200);return response.json();}
  const {io}=createRequire(path.join(root,'client/package.json'))('socket.io-client');
  const hostSocket=io(api+'/quiz',{transports:['websocket'],auth:await request(route+'/stream','POST',{})});
  await new Promise((resolve,reject)=>{hostSocket.once('quiz-room',resolve);hostSocket.once('connect_error',reject);});
  await player('/join',{});const socket=io(api+'/quiz',{transports:['websocket'],auth:await player('/stream',{})});
  try{
    await new Promise((resolve,reject)=>{socket.once('quiz-room',resolve);socket.once('connect_error',reject);});
    let pushed;hostSocket.on('quiz-room',state=>{pushed=state;});
    await page.goto(origin+'/quiz/salon/'+room.code,{waitUntil:'domcontentloaded'});
    await player('/actions',{type:'ready',requestId:crypto.randomUUID()});
    await page.getByRole('button',{name:'Je suis prêt',exact:true}).click();
    await page.getByRole('region',{name:'Démarrage automatique',exact:true}).waitFor();
    await page.getByRole('button',{name:'Annuler le lancement',exact:true}).click();
    await page.getByRole('region',{name:'Démarrage automatique',exact:true}).waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Lancer la partie',exact:true}).click();
    await page.locator('.quiz-match-progress').waitFor();
    await page.locator('.quiz-match-progress summary').click();
    await page.getByText('Questions commencées',{exact:false}).waitFor();
    await page.screenshot({path:path.join(output,'progress.png'),fullPage:false});
    await until(()=>pushed?.status==='finished','first result');const first=pushed.matchId;
    await page.getByRole('button',{name:'Rejouer',exact:true}).click();
    await until(()=>pushed?.status==='waiting','same room');assert.equal(pushed.code,room.code);assert.equal(pushed.lastMatchId,first);assert(pushed.players.every(row=>row.score===0));
    await page.getByRole('button',{name:'Bilan précédent',exact:true}).click();
    const report=page.getByRole('dialog',{name:'Bilan précédent',exact:true});await report.locator('ol li').first().waitFor();
    for(const width of [1366,820,390]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'previous-'+width+'.png'),fullPage:false});}
    await page.keyboard.press('Escape');await report.waitFor({state:'hidden'});
    await player('/actions',{type:'ready',requestId:crypto.randomUUID()});
    await page.getByRole('region',{name:'Démarrage automatique',exact:true}).waitFor();
    await until(()=>pushed?.status==='playing','automatic rematch');assert.notEqual(pushed.matchId,first);
    await until(()=>pushed?.status==='finished','second result');
    assert.equal((await request('/api/quiz/profile')).games,before.games+2);
    await page.goto(origin+'/quiz/profil',{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Historique KT Quiz',exact:true}).click();
    const history=page.getByRole('region',{name:'Historique KT Quiz',exact:true});
    await history.locator('.quiz-history-list li').first().waitFor();
    assert.equal(await history.locator('.quiz-history-list li').count(),2);
    assert(await history.getByRole('button',{name:'Précédent',exact:true}).isDisabled());
    await history.getByText('Filtrer les parties',{exact:true}).click();
    await history.getByLabel('Du',{exact:true}).fill('2099-01-01');
    await history.getByRole('button',{name:'Appliquer les filtres',exact:true}).click();
    await history.getByText('0 parties enregistrées',{exact:true}).waitFor();
    await history.getByRole('button',{name:'Réinitialiser',exact:true}).click();
    await history.locator('.quiz-history-list li').first().waitFor();
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.screenshot({path:path.join(output,'history-'+width+'.png'),fullPage:false});
    }
    await history.locator('.quiz-history-list li button').first().click();
    const archive=page.getByRole('dialog',{name:'Bilan de la partie',exact:true});
    await archive.getByRole('tab',{name:'Manches',exact:true}).click();
    await archive.getByRole('tabpanel',{name:'Manches',exact:true}).locator('summary').first().click();
    await archive.getByRole('tab',{name:'Questions',exact:true}).click();
    await archive.getByLabel('Filtrer mes réponses',{exact:true}).selectOption('absent');
    const entry=archive.locator('.quiz-history-question');assert.equal(await entry.count(),1);
    await entry.locator('summary').first().click();
    await entry.getByText('Réponse officielle :',{exact:true}).waitFor();
    await entry.locator('.quiz-question-reference').waitFor();
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.screenshot({path:path.join(output,'historical-correction-'+width+'.png'),fullPage:false});
    }
    await archive.getByRole('tab',{name:'Résumé',exact:true}).click();
    await archive.locator('.quiz-history-ranking button').first().click();
    const statistics=page.getByRole('dialog',{name:/Statistiques de la partie/});
    await statistics.getByRole('tab',{name:'Comparer',exact:true}).click();assert.equal(await statistics.locator('tbody tr').count(),2);
    await page.keyboard.press('Escape');await statistics.waitFor({state:'hidden'});
    await page.keyboard.press('Escape');await archive.waitFor({state:'hidden'});
    await page.goto(origin+'/quiz/stats/admin',{waitUntil:'domcontentloaded'});
    const globalStats=page.locator('.quiz-global-statistics');
    await globalStats.getByRole('tab',{name:'Vue générale',exact:true}).waitFor();
    for(const name of ['Vue générale','Catégories','Formats','Difficultés','Pouvoirs','Rencontres','Évolution','Records']){
      await globalStats.getByRole('tab',{name,exact:true}).click();
      await globalStats.getByRole('tabpanel',{name,exact:true}).waitFor();
      if(name==='Records'){await globalStats.getByText('Records par catégorie',{exact:true}).click();assert.equal(await globalStats.locator('details[open] tbody tr').count(),1);}
      if(name==='Évolution'){
        await globalStats.getByLabel('Mesure',{exact:true}).selectOption('games');
        await globalStats.locator('.quiz-statistics-evolution circle').first().focus();
        assert((await globalStats.locator('figcaption').innerText()).includes('2.00'));
        await globalStats.getByText('Données du graphique',{exact:true}).click();
        assert.equal(await globalStats.locator('tbody tr').count(),1);
      }
    }
    await globalStats.getByRole('tab',{name:'Rencontres',exact:true}).click();
    await globalStats.getByRole('button',{name:'Comparer',exact:true}).click();
    const duel=page.getByRole('dialog',{name:'Comparer nos statistiques',exact:true});
    await duel.getByText('Face à face',{exact:true}).waitFor();
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.screenshot({path:path.join(output,'comparison-'+width+'.png'),fullPage:false});
    }
    await page.keyboard.press('Escape');await duel.waitFor({state:'hidden'});
    await globalStats.getByLabel('Visibilité de mes statistiques',{exact:true}).selectOption('private');
    await until(async()=>(await request('/api/quiz/statistics/privacy')).visibility==='private','privacy saved');
    const privateStats=await fetch(api+'/api/quiz/statistics/admin',{headers:{Authorization:'Bearer '+jwt.sign({id:'player',sessionVersion:0},secret)}});assert.equal(privateStats.status,403);
    await page.reload({waitUntil:'domcontentloaded'});await globalStats.getByRole('tab',{name:'Vue générale',exact:true}).waitFor();
    assert.equal(await globalStats.getByLabel('Visibilité de mes statistiques',{exact:true}).inputValue(),'private');
    await globalStats.getByLabel('Visibilité de mes statistiques',{exact:true}).selectOption('public');
    await globalStats.getByLabel('Période',{exact:true}).selectOption('7');await globalStats.getByRole('tab',{name:'Vue générale',exact:true}).waitFor();
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.screenshot({path:path.join(output,'global-'+width+'.png'),fullPage:false});
    }
    await globalStats.getByRole('tab',{name:'Distinctions',exact:true}).click();
    const collection=page.getByRole('region',{name:'Collection des distinctions',exact:true});
    await collection.locator('.quiz-distinction-grid > li').first().waitFor();
    assert.equal(await collection.locator('.quiz-distinction-grid > li').count(),49);
    await collection.getByLabel('Afficher',{exact:true}).selectOption('earned');
    assert.equal(await collection.locator('.quiz-distinction-grid > li').count(),1);
    await collection.getByText('2 obtentions',{exact:true}).waitFor();
    await collection.getByRole('button',{name:'Mettre en avant',exact:true}).click();
    await until(async()=>(await request('/api/quiz/statistics/admin/distinctions')).preferences.featured.includes('machine'),'featured');
    await collection.getByText('Préférences des distinctions',{exact:true}).click();
    await collection.getByLabel('Autoriser les distinctions moqueuses',{exact:true}).uncheck();
    await until(async()=>(await request('/api/quiz/statistics/admin/distinctions')).preferences.teasing===false,'teasing disabled');
    await until(async()=>(await request('/api/quiz/shop')).inventory?.owned.some(row=>row.id==='fixture-title'),'reward delivered');
    const owned=(await request('/api/quiz/shop')).inventory.owned.filter(row=>row.id==='fixture-title');assert.equal(owned.length,1);
    await collection.getByText('Conditions d’obtention',{exact:true}).click();
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await collection.getByRole('button',{name:'Retirer de la sélection',exact:true}).waitFor({state:'visible'});
      await page.screenshot({path:path.join(output,'collection-'+width+'.png'),fullPage:false});
    }
    await collection.getByRole('button',{name:'Voir la partie',exact:true}).click();
    const earnedReport=page.getByRole('dialog',{name:'Bilan de la partie',exact:true});await earnedReport.locator('.quiz-match-distinctions').waitFor();
    assert.equal(await earnedReport.locator('.quiz-match-distinctions article').count(),2);await page.keyboard.press('Escape');
    await page.goto(origin+'/quiz/profil',{waitUntil:'domcontentloaded'});
    await page.getByRole('region',{name:'Distinctions mises en avant',exact:true}).getByText('La machine',{exact:true}).waitFor();
    await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('region',{name:'Distinctions mises en avant',exact:true}).getByText('La machine',{exact:true}).waitFor();
    const playerToken=jwt.sign({id:'player',sessionVersion:0},secret);
    const denied=await fetch(api+'/api/quiz/admin/distinctions',{headers:{Authorization:'Bearer '+playerToken}});assert.equal(denied.status,403);
    await request('/api/quiz/statistics/privacy','PATCH',{visibility:'private'});
    const hidden=await fetch(api+'/api/quiz/statistics/admin/distinctions',{headers:{Authorization:'Bearer '+playerToken}});assert.equal(hidden.status,403);
    await page.goto(origin+'/quiz/administration',{waitUntil:'domcontentloaded'});
    await page.setViewportSize({width:1366,height:900});
    await page.getByRole('button',{name:'Distinctions',exact:true}).click();
    const editor=page.locator('.quiz-distinction-editor');await editor.getByRole('navigation',{name:'Catalogue des distinctions',exact:true}).waitFor();
    await editor.getByRole('navigation').getByRole('button',{name:'La machine',exact:true}).click();
    await editor.getByLabel('Description',{exact:true}).fill('Participation de recette');
    await editor.getByLabel('Texte humoristique',{exact:true}).fill('La machine est prête.');
    await editor.getByRole('button',{name:'Ajouter une condition',exact:true}).click();
    await editor.getByLabel('Mesure 2',{exact:true}).selectOption('players');await editor.getByLabel('Seuil 2',{exact:true}).fill('2');
    await editor.getByRole('button',{name:'Enregistrer les distinctions',exact:true}).click();await editor.getByText('Distinctions enregistrées.',{exact:true}).waitFor();
    for(const width of [1366,820,390]){
      await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'distinction-editor-'+width+'.png'),fullPage:false});
    }
    await editor.getByText('Tester sur une partie historique',{exact:true}).click();await editor.getByLabel('Identifiant de partie',{exact:true}).fill(first);
    await editor.getByRole('button',{name:'Tester les conditions',exact:true}).click();await until(async()=>(await editor.locator('[role=status]').allTextContents()).some(text=>text.includes('admin : La machine')),'historical evaluation');
    const beforeMaintenance=(await request('/api/quiz/shop')).inventory.owned.length;
    await page.setViewportSize({width:1366,height:900});
    await page.getByRole('button',{name:'Statistiques',exact:true}).click();const maintenance=page.locator('.quiz-statistics-maintenance');
    await maintenance.getByText('Aucune incohérence détectée dans ce lot.',{exact:true}).waitFor();
    await maintenance.getByRole('button',{name:'Reconstruire les statistiques',exact:true}).click();
    await until(async()=>(await maintenance.getByRole('status').innerText()).includes('Reconstruction terminée'),'statistics rebuild');
    assert.equal((await request('/api/quiz/shop')).inventory.owned.length,beforeMaintenance);
    assert.equal((await request('/api/quiz/statistics/admin')).metrics.games,2);
    await maintenance.getByLabel('Identifiant de partie',{exact:true}).fill(first);await maintenance.getByRole('button',{name:'Consulter le bilan',exact:true}).click();
    await page.getByRole('dialog',{name:'Bilan de la partie',exact:true}).getByRole('tab',{name:'Résumé',exact:true}).waitFor();await page.keyboard.press('Escape');
    await request('/api/quiz/admin/roles/player','PUT',{roles:['distinctions']});
    const allowedCatalogue=await fetch(api+'/api/quiz/admin/distinctions',{headers:{Authorization:'Bearer '+playerToken}});assert.equal(allowedCatalogue.status,200);assert.equal((await allowedCatalogue.json()).canTest,false);
    const deniedDiagnostics=await fetch(api+'/api/quiz/admin/statistics',{headers:{Authorization:'Bearer '+playerToken}});assert.equal(deniedDiagnostics.status,403);
    assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',distinctionEditor:true,historicalTest:true,diagnostics:true,rebuildWithoutRewards:true,distinctions:true,featured:true,preferences:true,cosmeticReward:true,permissions:true,globalStatistics:true,nineTabs:true,charts:true,comparison:true,privacy:true,history:true,historyFilters:true,historicalReport:true,questionVersion:true,privateAccessTested:true,sameRoomRematch:true,previousReport:true,automaticStart:true,cancelStart:true,manualStart:true,progress:true,viewports:3,errors,output}));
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
