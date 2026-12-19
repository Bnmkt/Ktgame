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
const output = path.join(root, "docs/previews/quiz-studio", String(Date.now())); fs.mkdirSync(output, { recursive: true });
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
  await page.goto(origin + "/quiz", { waitUntil: "domcontentloaded" });
  await page.locator(".quiz-studio-board").waitFor();
  const info = await request("/api/quiz");
  assert(info.ambiences.every(row => row.options.initialTheme === "random"));
  for (const preset of info.ambiences) {
    await page.locator(".quiz-studio-presets button").filter({ has: page.getByText(preset.name, { exact: true }) }).nth(1).click();
    const counts = await page.locator(".quiz-studio-board .quiz-round-program strong").allTextContents();
    assert.deepEqual(counts.map(Number), quizRoundQuestions(preset.rules.totalQuestions, preset.rules.rounds));
  }
  const selected = info.ambiences.at(-1);
  for (const [name, width] of [["desktop", 1440], ["tablet", 820], ["mobile", 390]]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await page.locator(".quiz-studio").isVisible());
    assert.equal(await page.locator(".quiz-program-card").count(), info.ambiences.length*3);
    assert(await page.locator(".quiz-program-selected").isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(el=>({class:el.className,right:el.getBoundingClientRect().right})))));
    await page.screenshot({ path: path.join(output, name + ".png"), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const before = await page.locator(".quiz-studio-board").evaluate(el => getComputedStyle(el).backgroundColor);
  await page.evaluate(() => {
    const tokens = { page: "#edf1fa", header: "#f6f0ff", surface: "#ffffff", card: "#f0f3ff", raised: "#e3e8f7", text: "#152139", muted: "#4e5e76", primary: "#633ac0", secondary: "#176c83", border: "#b0bcd3", input: "#ffffff", "input-text": "#152139" };
    for (const [key, value] of Object.entries(tokens)) document.documentElement.style.setProperty("--site-" + key, value, "important");
  });
  const after = await page.locator(".quiz-studio-board").evaluate(el => getComputedStyle(el).backgroundColor);
  assert.notEqual(before, after); assert.equal(after, "rgb(240, 243, 255)");
  await page.getByText("Détail des manches", { exact: true }).click();
  assert.equal(await page.locator(".quiz-round-program li").first().evaluate(el => getComputedStyle(el).backgroundColor), "rgb(227, 232, 247)");
  assert.equal(await page.locator(".quiz-header .casino-header-inner").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(246, 240, 255)");
  assert.equal(await page.locator(".quiz-header .casino-brand-label").evaluate(el => getComputedStyle(el).color), "rgb(99, 58, 192)");
  await page.screenshot({ path: path.join(output, "light-theme.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 1000 });
  assert.equal(await page.locator(".quiz-header .casino-mobile-navigation").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(246, 240, 255)");
  await page.getByRole("navigation", { name: "Navigation mobile", exact: true }).getByRole("button", { name: "Menu", exact: true }).click();
  await page.locator(".casino-mobile-menu").waitFor();
  assert.equal(await page.locator(".casino-mobile-menu").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
  await page.screenshot({ path: path.join(output, "header-menu-light-mobile.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await page.locator(".casino-mobile-menu").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1440, height: 1000 });

  await page.getByRole("button", { name: "Créer un salon", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nom du salon", { exact: true }).fill("Plateau de recette");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: /Personnalisée/ }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  const firstTheme = dialog.getByLabel("Premier thème", { exact: true });
  assert.equal(await firstTheme.inputValue(), "random");
  assert.equal(await firstTheme.locator('option[value="random"]').textContent(), "Aléatoire");
  const fixedTheme = await firstTheme.locator('option:not([value="random"])').first().getAttribute("value");
  await firstTheme.selectOption(fixedTheme); assert.equal(await firstTheme.inputValue(), fixedTheme);
  await firstTheme.selectOption("random"); assert.equal(await firstTheme.inputValue(), "random");
  await dialog.getByRole("button", { name: "Précédent", exact: true }).click();
  await dialog.locator(".quiz-setup-preset").filter({ has: page.getByText(selected.name, { exact: true }) }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  if (selected) assert.deepEqual((await dialog.locator(".quiz-round-program strong").allTextContents()).map(Number), quizRoundQuestions(selected.rules.totalQuestions, selected.rules.rounds));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await dialog.locator(".quiz-round-program").isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(el=>({class:el.className,right:el.getBoundingClientRect().right})))));
    await page.screenshot({ path: path.join(output, "creator-" + width + ".png"), fullPage: true });
  }
  await dialog.getByRole("button", { name: "Créer la partie", exact: true }).click();
  await page.getByRole("heading", { name: "La partie se prépare", exact: true }).waitFor();
  const room = (await request("/api/quiz/rooms")).find(row => row.name === "Plateau de recette");
  assert(room);
  assert.equal((await request(`/api/quiz/rooms/${room.code}`)).options.initialTheme, "random");
  assert(await page.locator(".quiz-waiting .quiz-round-program").isVisible());
  assert.equal(await page.locator(".quiz-play-surface").evaluate(el => getComputedStyle(el).color), "rgb(21, 33, 57)");
  await page.screenshot({ path: path.join(output, "waiting-mobile.png"), fullPage: true });
  await page.goto(origin + "/quiz/profil", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Mon profil", exact: true }).waitFor();
  await page.getByLabel("Nom affiché", { exact: true }).fill("Luna Quiz");
  await page.getByRole("button", { name: "Choisir un avatar", exact: true }).click();
  await page.getByRole("button", { name: "Équiper : Nixie", exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer le profil", exact: true }).click();
  await page.getByText("Profil public enregistré.", { exact: false }).waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await page.getByLabel("Nom affiché", { exact: true }).inputValue(), "Luna Quiz");
  await page.getByRole("button", { name: "Choisir un avatar", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Équipé : Nixie", exact: true }).getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".quiz-header .quiz-header-identity strong").textContent(), "Luna Quiz");
  assert(!((await page.locator("body").innerText()).includes("admin@example.test")));
  for (const width of [1440,390]) { await page.setViewportSize({width,height:1000}); assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)); await page.screenshot({path:path.join(output,"profile-"+width+".png"),fullPage:true}); }
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(origin + "/quiz/administration", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Avatars Quiz", exact: true }).click();
  await page.getByRole("heading", { name: "Avatars des joueurs Quiz", exact: true }).waitFor();
  assert.equal(await page.locator(".quiz-avatar-library article").count(),5);
  await page.getByLabel("Nom de Milo", { exact: true }).fill("Milo Quiz");
  await page.getByRole("button", { name: "Enregistrer les avatars", exact: true }).click();
  await page.getByText("Catalogue des avatars enregistré.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Ajouter depuis la médiathèque", exact: true }).click();
  await page.getByRole("dialog", { name: "Choisir dans la médiathèque", exact: true }).waitFor();
  const existingMedia = new Set((await request("/api/quiz/admin/media")).map(row => row.id));
  await page.getByRole("button", { name: "Importer", exact: false }).first().click();
  await page.waitForFunction(() => { const input=document.querySelector('input[type="file"][aria-label="Importer une image"]'); return input && !input.disabled; });
  await page.getByLabel("Importer une image", { exact: true }).setInputFiles(path.join(root,"client/public/mascotte_assets/ui/milo-welcome-360.webp"));
  await page.getByRole("button", { name: "Appliquer le recadrage", exact: true }).click();
  await page.getByRole("dialog", { name: "Choisir dans la médiathèque", exact: true }).waitFor();
  const imported = (await request("/api/quiz/admin/media")).find(row => !existingMedia.has(row.id)); assert(imported);
  await page.locator(".media-library-item").filter({has:page.locator(`img[src$="${imported.id}"]`)}).getByRole("button").click();
  await page.getByRole("button", { name: "Choisir", exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer les avatars", exact: true }).click();
  await page.getByText("Catalogue des avatars enregistré.", { exact: true }).waitFor();
  assert((await request("/api/quiz/admin/avatars")).items.some(row=>row.mediaId===imported.id));
  await page.getByRole("button", { name: "Ambiances", exact: true }).click();
  await page.getByRole("button", { name: "Modifier", exact: true }).first().click();
  await page.getByRole("button", { name: "Choisir ou importer l’affiche", exact: true }).click();
  await page.locator(".media-library-item").filter({has:page.locator(`img[src$="${imported.id}"]`)}).getByRole("button").click();
  await page.getByRole("button", { name: "Choisir", exact: true }).click();
  await page.getByRole("button", { name: "Enregistrer l’ambiance", exact: true }).click();
  await page.getByRole("dialog", { name: "Modifier l’ambiance", exact: true }).waitFor({state:"hidden"});
  assert((await request("/api/quiz")).ambiences.some(row=>row.posterMediaId===imported.id));
  await page.goto(origin+"/quiz",{waitUntil:"domcontentloaded"});
  await page.locator(`.quiz-program-card[aria-pressed=true] .quiz-poster-art > img[src$="${imported.id}"]`).waitFor();
  assert(await page.locator(`.quiz-program-card[aria-pressed=true] .quiz-poster-art > img[src$="${imported.id}"]`).evaluate(image=>image.complete && image.naturalWidth>0));
  await page.screenshot({path:path.join(output,"avatar-administration.png"),fullPage:true});
  await page.goto(origin+"/quiz/administration",{waitUntil:"domcontentloaded"});
  await page.getByRole("button", { name: "Avatars Quiz", exact: true }).click();
  const avatarCard = page.locator(".quiz-avatar-library article").first();
  await avatarCard.locator("summary").click();
  await avatarCard.getByRole("button", { name: "Ajouter une condition d’XP", exact: true }).click();
  await avatarCard.getByLabel("XP minimum", { exact: true }).fill("500");
  await avatarCard.getByLabel("Éditeur KTGA", { exact: true }).check();
  await avatarCard.getByLabel("Créateur KT Quiz", { exact: true }).check();
  await page.getByRole("button", { name: "Enregistrer les avatars", exact: true }).click();
  await page.getByText("Catalogue des avatars enregistré.", { exact: true }).waitFor();
  const restrictions=(await request("/api/quiz/admin/avatars")).items[0].conditions;
  assert.equal(restrictions.categoryXp[0].minXp,500);
  assert.deepEqual(restrictions.ktgaRoles,["editor"]);assert.deepEqual(restrictions.quizRoles,["creator"]);
  await page.goto(origin+"/quiz/profil",{waitUntil:"domcontentloaded"});
  await page.getByRole("button", { name: "Choisir un avatar", exact: true }).click();
  const collection = page.getByRole("dialog", { name: "Choisir un avatar", exact: true });
  await collection.locator(".quiz-inventory-locked summary").click();
  const locked = collection.locator(".quiz-inventory-locked > div").first();
  await locked.waitFor();assert((await locked.innerText()).includes("500 XP"));
  const restrictedAvatar=(await request("/api/quiz/admin/avatars")).items[0];
  assert.equal(await collection.getByRole("button", { name: "Équiper : " + restrictedAvatar.name, exact: true }).count(),0);
  const denied=await fetch(api+"/api/quiz/identity",{method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({avatarId:restrictedAvatar.id})});
  assert.equal(denied.status,403);
  await page.screenshot({path:path.join(output,"avatar-conditions.png"),fullPage:true});
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, actualServer: true, blocker: "Ghostery", themeSwitch: true, headerTheme: true, mobileMenuTheme: true, exactRoundCounts: true, selectedAmbienceRetained: true, randomInitialTheme: true, roomCreated: true, quizProfileSaved: true, avatarAdministration: true, avatarConditions: true, mediaUpload: true, ambiencePoster: true, viewports: ["desktop", "tablet", "mobile"], errors, output }, null, 2));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  console.error(error); console.error(JSON.stringify({ errors })); throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-experience-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
