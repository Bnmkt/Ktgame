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
const output = path.join(root, "docs/previews/quiz-inventory", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  const before=await request('/api/me'), casino=await request('/api/shop');
  const catalogue=await request('/api/quiz/admin/shop');
  const png=Buffer.from(await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=960;canvas.height=84;const ctx=canvas.getContext('2d');const gradient=ctx.createLinearGradient(0,0,960,84);gradient.addColorStop(0,'#402278');gradient.addColorStop(1,'#153f8b');ctx.fillStyle=gradient;ctx.fillRect(0,0,960,84);ctx.strokeStyle='#ffd276';ctx.lineWidth=6;ctx.strokeRect(3,3,954,78);return canvas.toDataURL('image/png').split(',')[1];}),'base64');
  const uploaded=await fetch(api+'/api/quiz/admin/media',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'image/png','X-File-Name':'Plaque de recette.png'},body:png});assert.equal(uploaded.status,201);const illustration=await uploaded.json();
  const articles=[
    {id:'fixture-avatar',type:'avatar',name:'Renard de plateau',character:'lucky'},
    {id:'fixture-plate',type:'nameplate',name:'Saphir de plateau'},
    {id:'fixture-title',type:'title',name:'Génie en différé',title:'Génie en différé'},
    {id:'fixture-unowned',type:'title',name:'Titre non possédé',title:'Titre non possédé'},
  ].map(item=>({...item,enabled:true,price:100,description:'Collection de recette',mediaId:item.type==='nameplate'?illustration.id:'',conditions:{}}));
  let shop=await request('/api/quiz/admin/shop','PUT',{revision:catalogue.revision,items:articles});
  for(const item of articles.slice(0,3))await request('/api/quiz/shop/purchase','POST',{revision:shop.revision,itemId:item.id});
  // Owned snapshots remain usable after an article leaves the sale catalogue.
  await request('/api/quiz/admin/shop','PUT',{revision:shop.revision,items:shop.items.filter(item=>item.id!=='fixture-title')});
  await page.goto(origin+'/quiz/profil',{waitUntil:'domcontentloaded'});
  const statsTab=page.getByRole('tab',{name:'Statistiques',exact:true});await statsTab.click();
  await page.getByLabel('Visibilité de mes statistiques',{exact:true}).waitFor();
  assert.equal(await page.locator('main main').count(),0);
  await page.getByRole('tab',{name:'Connexion et sécurité',exact:true}).click();
  await page.getByLabel('Adresse email',{exact:false}).waitFor();
  await page.getByRole('heading',{name:'Double authentification',exact:true}).waitFor();
  assert.equal(await page.locator('.profile-card,.profile-tabs,.vip-card').count(),0);
  assert.equal(await page.getByRole('button',{name:'Mes jeux favoris',exact:true}).count(),0);
  await page.getByRole('tab',{name:'Profil public',exact:true}).click();
  const inventory=page.getByRole('region',{name:'Inventaire'});
  await inventory.waitFor();assert.equal(await inventory.locator('.quiz-inventory-slot').count(),3);
  await page.getByLabel('Nom affiché',{exact:true}).fill('Candidat en coulisses');
  for(const [action,name] of [['Choisir un avatar','Renard de plateau'],['Choisir une plaque de pseudo','Saphir de plateau'],['Choisir un titre','Génie en différé']]){
    await inventory.getByRole('button',{name:action,exact:true}).click();
    const dialog=page.getByRole('dialog',{name:action,exact:true});
    assert.equal(await dialog.getByText('Titre non possédé',{exact:true}).count(),0);
    await dialog.getByLabel('Rechercher dans ma collection',{exact:true}).fill(name);
    await dialog.getByRole('button',{name:'Équiper : '+name,exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    assert.equal(await page.getByLabel('Nom affiché',{exact:true}).inputValue(),'Candidat en coulisses');
  }
  await page.locator('.quiz-header .quiz-header-identity').getByText('Génie en différé',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Enregistrer le profil',exact:true}).click();
  await page.getByText('Profil public enregistré.',{exact:true}).waitFor();
  await page.reload({waitUntil:'domcontentloaded'});await inventory.waitFor();
  const identity=await request('/api/quiz/identity');assert.equal(identity.avatar.id,'shop-fixture-avatar');assert.equal(identity.title,'Génie en différé');assert.equal(identity.nameplate.id,'fixture-plate');assert.equal(identity.displayName,'Candidat en coulisses');
  for(const [width,height] of [[1440,1000],[820,1180],[390,844]]){
    await page.setViewportSize({width,height});assert(await inventory.isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const profile=page.locator('.quiz-profile-page');assert.equal(await profile.getByRole('button',{name:/boutique/i}).count(),0);assert.equal(await profile.getByRole('link',{name:/boutique/i}).count(),0);
    const frame=page.locator('.quiz-profile-identity');await frame.locator('.quiz-nameplate-art').evaluate(img=>img.decode());
    const shape=await frame.evaluate(el=>{const box=el.getBoundingClientRect(),avatar=el.querySelector('.quiz-public-avatar').getBoundingClientRect(),art=el.querySelector('.quiz-nameplate-art').getBoundingClientRect();return {height:box.height,avatarHeight:avatar.height,avatarWidth:avatar.width,avatarInside:avatar.left>=box.left&&avatar.right<=box.right&&avatar.top>=box.top&&avatar.bottom<=box.bottom,artInside:Math.abs(art.width-box.width)<=2&&Math.abs(art.height-box.height)<=2,fit:getComputedStyle(el.querySelector('.quiz-nameplate-art')).objectFit};});
    const header=page.locator('.quiz-header .quiz-header-identity');assert.equal(shape.height,await header.evaluate(el=>el.getBoundingClientRect().height));assert.equal(shape.avatarHeight,await header.locator('.quiz-public-avatar').evaluate(el=>el.getBoundingClientRect().height));assert.equal(shape.avatarWidth,shape.avatarHeight);assert(shape.avatarInside&&shape.artInside);assert.equal(shape.fit,'fill');assert.equal(await frame.locator('.quiz-nameplate-art').getAttribute('src'),await header.locator('.quiz-nameplate-art').getAttribute('src'));assert.equal(await frame.locator('small').innerText(),'Génie en différé');
    await page.screenshot({path:path.join(output,`profile-${width}.png`),fullPage:true});
    await inventory.getByRole('button',{name:'Choisir une plaque de pseudo',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Choisir une plaque de pseudo',exact:true});await dialog.waitFor();assert.equal(await dialog.getByRole('button',{name:/boutique/i}).count(),0);
    assert(await dialog.getByRole('button',{name:'Équipé : Saphir de plateau',exact:true}).isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.screenshot({path:path.join(output,`collection-${width}.png`),fullPage:true});await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  }
  for(const action of ['Choisir une plaque de pseudo','Choisir un titre']){
    await inventory.getByRole('button',{name:action,exact:true}).click();const dialog=page.getByRole('dialog',{name:action,exact:true});await dialog.getByRole('button',{name:'Retirer l’équipement',exact:true}).click();await dialog.waitFor({state:'hidden'});
  }
  await inventory.getByRole('button',{name:'Choisir un avatar',exact:true}).click();
  let dialog=page.getByRole('dialog',{name:'Choisir un avatar',exact:true});await dialog.getByRole('button',{name:'Équiper : Nixie',exact:true}).click();await dialog.waitFor({state:'hidden'});
  const cleared=await request('/api/quiz/identity');assert.equal(cleared.title,'');assert.equal(cleared.nameplate,null);assert.equal(cleared.avatar.id,'builtin-nixie');
  assert.equal((await request('/api/quiz/shop')).inventory.equipped.avatar,'');
  assert.deepEqual((await request('/api/me')).cosmetics,before.cosmetics);assert.equal((await request('/api/me')).tokens,before.tokens-300);assert.deepEqual(await request('/api/shop'),casino);
  // Failed equipment requests retain the collection and allow retry without claiming success.
  await inventory.getByRole('button',{name:'Choisir un titre',exact:true}).click();dialog=page.getByRole('dialog',{name:'Choisir un titre',exact:true});
  await page.route('**/api/quiz/shop/equip',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Équipement momentanément indisponible.'})}));
  await dialog.getByRole('button',{name:'Équiper : Génie en différé',exact:true}).click();await dialog.getByRole('alert').waitFor();assert.equal((await request('/api/quiz/identity')).title,'');await page.unroute('**/api/quiz/shop/equip');
  await dialog.getByRole('button',{name:'Équiper : Génie en différé',exact:true}).click();await dialog.waitFor({state:'hidden'});
  assert.equal((await request('/api/quiz/identity')).title,'Génie en différé');
  await page.getByRole('tab',{name:'Connexion et sécurité',exact:true}).click();
  await page.getByLabel('Nouveau mot de passe',{exact:true}).fill('FixturePassword123!');
  await page.getByLabel('Confirmer le nouveau mot de passe',{exact:true}).fill('Different123!');
  assert(await page.getByRole('button',{name:'Modifier le mot de passe',exact:true}).isDisabled());
  await page.getByLabel('Confirmer le nouveau mot de passe',{exact:true}).fill('FixturePassword123!');
  assert(await page.getByRole('button',{name:'Modifier le mot de passe',exact:true}).isEnabled());
  for(const width of [1440,820,390]){await page.setViewportSize({width,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'security-'+width+'.png'),fullPage:false});}
  await page.goto(origin+'/profil',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Connexion et sécurité',exact:true}).click();
  await page.getByLabel('Adresse email',{exact:false}).waitFor();
  await page.getByRole('heading',{name:'Double authentification',exact:true}).waitFor();
  assert.equal(await page.locator('.profile-card').count(),1);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:'Ghostery',statisticsTab:true,privateSecurityOnly:true,sharedSecurityPreserved:true,ownedOnly:true,retiredOwnedItem:true,threeEquipmentTypes:true,unequip:true,baseAvatar:true,draftPreserved:true,reload:true,headerUpdated:true,profileMatchesHeader:true,noProfileShopLinks:true,casinoUnchanged:true,retry:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
