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
const output = path.join(root, "docs/previews/quiz-shop-sounds", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  await page.addInitScript(() => { const NativeAudio=window.Audio; window.quizAudioSamples=[]; window.Audio=function(...args){const sample=new NativeAudio(...args);window.quizAudioSamples.push(sample);return sample;}; });
  const before=await request("/api/me"), casino=await request("/api/shop");
  await page.goto(origin+"/quiz/administration",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Sons Quiz",exact:true}).click();
  await page.getByRole("heading",{name:"Studio sonore KT Quiz",exact:true}).waitFor();
  const wav=Buffer.alloc(44+16000*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(wav.length-44,40);for(let i=0;i<16000;i++)wav.writeInt16LE(Math.round(Math.sin(i/8000*440*Math.PI*2)*3000),44+i*2);
  await page.getByLabel("Importer un son",{exact:true}).setInputFiles({name:"Son de recette.wav",mimeType:"audio/wav",buffer:wav});
  await page.getByText("Fichier importé. Enregistrez pour l’utiliser dans les prochaines parties.",{exact:true}).waitFor();
  await page.getByLabel("Début (secondes)",{exact:true}).fill("0.2");
  await page.getByLabel("Fin (secondes, vide = fichier entier)",{exact:true}).fill("0.8");
  await page.getByLabel("Lecture en boucle",{exact:true}).uncheck();
  await page.getByRole("button",{name:"Écouter l’aperçu",exact:true}).click();
  await page.waitForFunction(()=>window.quizAudioSamples.some(audio=>audio.readyState>=2 && audio.currentTime>=.2));
  await page.waitForFunction(()=>window.quizAudioSamples.some(audio=>audio.paused && audio.currentTime>=.8 && audio.currentTime<1.3));
  await page.getByRole("button",{name:"Arrêter l’aperçu",exact:true}).click();
  await page.getByRole("button",{name:"Enregistrer les sons",exact:true}).click();
  await page.getByText("Sons enregistrés pour les prochaines parties.",{exact:true}).waitFor();
  const sounds=await request("/api/quiz/admin/sounds");assert.equal(sounds.presentation.audio["music-waiting"].start,.2);assert.equal(sounds.presentation.audioRevision,1);
  await page.screenshot({path:path.join(output,"sounds.png"),fullPage:true});
  await page.getByRole("button",{name:"Boutique Quiz",exact:true}).click();
  for(const [label,name] of [["Titres","Astronome"],["Plaques de pseudo","Nuit étoilée"],["Avatars","Milo de recette"]]){
    await page.getByRole("button",{name:"Ajouter · "+label,exact:true}).click();
    const item=page.locator(".quiz-shop-editor .quiz-shop-item").last();
    await item.getByLabel("Nom de l’article",{exact:true}).fill(name);
    await item.getByLabel("Prix en jetons",{exact:true}).fill("100");
    if(label==="Titres")await item.getByLabel("Titre affiché",{exact:true}).fill("Astronome du Quiz");
    await item.getByLabel("Disponible à l’achat",{exact:true}).check();
  }
  await page.getByRole("button",{name:"Enregistrer la boutique",exact:true}).click();
  await page.getByText("Boutique Quiz enregistrée.",{exact:true}).waitFor();
  await page.screenshot({path:path.join(output,"catalogue.png"),fullPage:true});
  await page.goto(origin+"/quiz/boutique",{waitUntil:"domcontentloaded"});
  for(const label of ["Avatars","Plaques de pseudo","Titres"]){
    await page.getByRole("navigation",{name:"Types d’articles"}).getByRole("button",{name:label,exact:true}).click();
    const item=page.locator(".quiz-shop-grid .quiz-shop-item").first();
    await item.getByRole("button",{name:"Acheter",exact:true}).click();await item.getByRole("button",{name:"Confirmer l’achat",exact:true}).click();
    await item.getByRole("button",{name:"Équiper",exact:true}).click();await item.getByRole("button",{name:"Équipé",exact:true}).waitFor();
  }
  const after=await request("/api/me");assert.equal(after.tokens,before.tokens-300);assert.deepEqual(after.cosmetics,before.cosmetics);assert.deepEqual(await request("/api/shop"),casino);
  await page.locator(".quiz-header-identity").getByText("Astronome du Quiz",{exact:true}).waitFor();
  for(const [width,height] of [[1366,768],[820,1180],[390,844]]){
    await page.setViewportSize({width,height});assert(await page.locator(".quiz-shop-grid").isVisible());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert((await page.locator(".quiz-header-identity").boundingBox()).height<=56);
    await page.screenshot({path:path.join(output,`shop-${width}.png`),fullPage:true});
  }
  await page.setViewportSize({width:1366,height:900});
  const bonus=page.locator(".daily-bonus-button");assert(await bonus.isVisible());await bonus.click();await bonus.waitFor({state:"hidden"});
  const awarded=await request("/api/me");assert(awarded.tokens>after.tokens);
  const repeat=await fetch(api+"/api/me/daily-claim",{method:"POST",headers:{Authorization:"Bearer "+token}});assert(repeat.ok);const repeated=await repeat.json();assert.equal(repeated.alreadyClaimed,true);assert.equal(repeated.award,null);assert.equal((await request("/api/me")).tokens,awarded.tokens);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,actualServer:true,blocker:"Ghostery",audioImport:true,audioTrimPlayback:true,audioSaved:true,shopEditor:true,sharedWallet:true,separateInventory:true,equipment:true,dailyBonus:true,headerHeight:true,viewports:3,errors,output}));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
