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
const blocker = process.env.KTGA_SKIP_BLOCKER === "1" ? null : await PlaywrightBlocker.fromPrebuiltAdsAndTracking(fetch);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "ktga-quiz-content-"));
const secret = "isolated-quiz-content-browser-secret";
const db = new DatabaseSync(path.join(temporary, "main.sqlite"));
db.exec("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO meta VALUES('legacy-json-migrated','true'); CREATE TABLE users(id TEXT PRIMARY KEY,data TEXT NOT NULL,pseudo TEXT NOT NULL,email TEXT,guest INTEGER NOT NULL DEFAULT 0)");
const account = { id: "admin", pseudo: "Admin", email: "admin@example.test", active: true, admin: true, emailVerifiedAt: new Date().toISOString(), tokens: 10000, createdAt: new Date().toISOString(), profile: { birthDate: "1990-01-01" } };
db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(account.id, JSON.stringify(account), account.pseudo, account.email);
const contributor = { ...account, id: "contributor", pseudo: "Contributeur", admin: false, email: "contributor@example.test" };
db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(contributor.id, JSON.stringify(contributor), contributor.pseudo, contributor.email); db.close();
async function freePort() { const server = createServer(); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port; }
const api = `http://127.0.0.1:${await freePort()}`, origin = `http://127.0.0.1:${await freePort()}`;
const processes = [], errors = []; let browser, logs = "";
const output = path.join(root, "docs/previews/quiz-content-20261204", String(Date.now())); fs.mkdirSync(output, { recursive: true });
function start(args, cwd, env) { const child = spawn(process.execPath, args, { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } }); child.stdout.on("data", chunk => logs += chunk); child.stderr.on("data", chunk => logs += chunk); processes.push(child); }
const token = jwt.sign({ id: "admin", sessionVersion: 0 }, secret);
async function request(route, method = "GET", body) { const response = await fetch(api + route, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data)); return data; }
async function until(check, label) { for (let i = 0; i < 600; i++) { try { if (await check()) return; } catch {} await new Promise(resolve => setTimeout(resolve, 100)); } throw Error(`Timeout: ${label}`); }
try {
  start(["src/index.js"], path.join(root, "server"), { DOTENV_CONFIG_PATH: path.join(temporary, "disabled.env"), NODE_ENV: "test", HOST: "127.0.0.1", PORT: new URL(api).port, CLIENT_DIST: "", APP_BASE_PATH: "", JWT_SECRET: secret, CLIENT_ORIGIN: origin, PUBLIC_APP_URL: origin, ACCOUNTS_PROCESS_ENABLED: "0", GAME_WORKERS_ENABLED: "1", GAME_WORKERS: "2", HTTPS_KEY_PATH: "", HTTPS_CERT_PATH: "", HTTPS_PFX_PATH: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_FROM: "", SQLITE_PATH: path.join(temporary, "main.sqlite"), BUG_REPORT_UPLOAD_DIR: path.join(temporary, "bugs"), PATCHNOTES_UPLOAD_DIR: path.join(temporary, "images"), ...Object.fromEntries(["PARENTAL_DB_PATH", "TRIBUNAL_DB_PATH", "CHAT_DB_PATH", "STATUS_DB_PATH", "PATCHNOTES_DB_PATH", "REQUEST_LOG_PATH", "HELP_DB_PATH", "DATA_REQUEST_DB_PATH", "BUG_REPORT_DB_PATH", "CONTACT_NOTICE_DB_PATH", "EXECUTION_DB_PATH"].map(key => [key, path.join(temporary, `${key}.sqlite`)])) });
  start(["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", new URL(origin).port, "--strictPort"], path.join(root, "client"), { VITE_API_URL: api, VITE_BASE_PATH: "/", VITE_SOCKET_URL: api, VITE_SOCKET_PATH: "/socket.io" });
  await until(async () => (await fetch(api + "/api/health")).ok && (await fetch(origin)).ok, "servers");
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.addInitScript(value => { localStorage.setItem("ktgame-token", value); localStorage.setItem("ktga-privacy-choice", JSON.stringify({ version: "2026-09-27", chosenAt: Date.now(), enabled: false })); }, token);
  const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message)); await blocker?.enableBlockingInPage(page);
  await page.goto(origin + "/quiz/administration");
  await page.getByRole("heading", { name: "Préparer les prochaines parties" }).waitFor();
  await page.getByRole("button", { name: "Catégories", exact: true }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Sciences");
  await page.getByRole("button", { name: "Créer la catégorie", exact: true }).click();
  await page.locator(".quiz-category-list > li").filter({ hasText: "Sciences" }).waitFor();
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.getByRole("button", { name: "Nouvelle question", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Énoncé", { exact: true }).fill("Quel nombre est pair ?");
  for (const [index, value] of ["Deux", "Trois", "Cinq", "Sept"].entries()) await dialog.getByLabel(`Proposition ${index + 1}`, { exact: true }).fill(value);
  await dialog.getByLabel("Bonne réponse 1", { exact: true }).check();
  await dialog.getByLabel("Explication", { exact: true }).fill("Deux est divisible par deux.");
  await dialog.getByLabel("Source de vérification", { exact: true }).fill("https://example.test/mathematiques");
  await dialog.getByLabel("Date de vérification", { exact: true }).fill("2026-12-04");
  await dialog.getByRole("button", { name: "Publier", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByText("Quel nombre est pair ?", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  assert.equal(await dialog.getByLabel("Points", { exact: true }).inputValue(), "100");
  await dialog.getByLabel("Points", { exact: true }).fill("150");
  await dialog.getByRole("button", { name: "Enregistrer et publier", exact: true }).click();
  await dialog.waitFor({ state: "hidden" });
  await page.reload();
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.getByText(/150 points/).waitFor();
  const exported = await request("/api/quiz/admin/questions/export");
  assert.equal(exported.questions.length, 1); assert.equal(exported.questions[0].revision, 2);
  assert.deepEqual(exported.questions[0].solution, { optionIds: ["a"] });
  for (const [name, viewport] of [["desktop", { width: 1366, height: 768 }], ["large", { width: 1920, height: 1080 }], ["mobile", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    assert.ok(await page.locator(".quiz-surface").isVisible(), `${name}: library visible`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name}: no horizontal overflow`);
    await page.screenshot({ path: path.join(output, `bibliotheque-${name}.png`), fullPage: true });
    await page.getByRole("button", { name: "Modifier", exact: true }).click();
    assert.ok(await dialog.isVisible());
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${name}: editor fits`);
    await dialog.getByRole("button", { name: "Annuler", exact: true }).click();
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  const image = fs.readFileSync(path.join(root, "client/public/mascotte_assets/ui/milo-welcome-360.webp"));
  const uploaded = await fetch(api + "/api/quiz/admin/media", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "image/webp", "X-File-Name": "Milo" }, body: image });
  assert.equal(uploaded.status, 201);
  const media = await uploaded.json();
  await page.reload();
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  for (const [format, label] of [["boolean", "Vrai ou faux"], ["free", "Réponse libre"], ["order", "Remise en ordre"], ["visual", "Reconnaissance visuelle"], ["multiple", "Réponses multiples"]]) {
    const prompt = `Recette : ${label}`;
    await page.getByRole("button", { name: "Nouvelle question", exact: true }).click();
    await dialog.getByLabel("Format", { exact: true }).selectOption(format);
    await dialog.getByLabel("Énoncé", { exact: true }).fill(prompt);
    const preview = dialog.getByRole("complementary", { name: "Aperçu de la question" });
    await preview.getByRole("heading", { name: prompt, exact: true }).waitFor();
    if (format === "boolean") {
      await dialog.getByLabel("Réponse officielle", { exact: true }).selectOption("false");
      await preview.getByRole("button", { name: "Vrai", exact: true }).click();
      assert.equal(await preview.getByRole("button", { name: "Vrai", exact: true }).getAttribute("aria-pressed"), "true");
    } else if (format === "free") {
      await dialog.getByLabel("Réponse officielle", { exact: true }).fill("Le mont Everest");
      await dialog.getByRole("button", { name: "Ajouter une variante" }).click();
      await dialog.getByLabel("Variante 1", { exact: true }).fill("Everest");
      await preview.getByLabel("Ta réponse").fill("Everest");
    } else {
      for (const [index, text] of ["Alpha", "Bêta", "Gamma", "Delta"].entries()) await dialog.getByLabel(`Proposition ${index + 1}`, { exact: true }).fill(text);
      if (format === "order") {
        await dialog.getByRole("button", { name: "Monter l’élément 2", exact: true }).first().click();
        await preview.getByRole("button", { name: "Confirmer cet ordre" }).click();
      } else {
        await dialog.getByLabel("Bonne réponse 1", { exact: true }).check();
        if (format === "multiple") await dialog.getByLabel("Bonne réponse 2", { exact: true }).check();
        if (format === "visual") {
          await dialog.getByLabel("Image", { exact: true }).selectOption(media.id);
          await preview.getByRole("img", { name: "Image de la question" }).waitFor();
          await preview.getByRole("button", { name: /Alpha/ }).click();
          await dialog.screenshot({ path: path.join(output, "question-preview.png") });
        }
      }
    }
    await dialog.getByLabel("Explication", { exact: true }).fill("Explication de recette");
    await dialog.getByLabel("Source de vérification", { exact: true }).fill("Recette locale");
    await dialog.getByLabel("Date de vérification", { exact: true }).fill("2026-12-05");
    await dialog.getByRole("button", { name: "Publier", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    const row = page.getByRole("row").filter({ hasText: prompt });
    await row.getByRole("button", { name: "Modifier", exact: true }).click();
    await dialog.getByLabel("Points", { exact: true }).fill("125");
    await dialog.getByRole("button", { name: "Enregistrer et publier", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    await row.getByText("125 points", { exact: true }).waitFor();
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole("button", { name: "Permissions Quiz", exact: true }).click();
  await page.getByRole("combobox", { name: /Compte KTGA/ }).fill("contributor");
  await page.getByRole("option", { name: /Contributeur.*contributor/ }).click();
  await page.getByRole("checkbox", { name: /Créateur de contenu/ }).check();
  await page.getByRole("button", { name: "Enregistrer les permissions", exact: true }).click();
  await page.getByText("Permissions Quiz enregistrées.", { exact: true }).waitFor();
  await page.reload(); await page.getByRole("button", { name: "Permissions Quiz", exact: true }).click();
  await page.getByRole("combobox", { name: /Compte KTGA/ }).fill("contributor");
  await page.getByRole("option", { name: /Contributeur.*contributor/ }).click();
  assert.ok(await page.getByRole("checkbox", { name: /Créateur de contenu/ }).isChecked());
  await page.getByRole("button", { name: "Paramètres", exact: true }).click();
  await page.getByLabel("Nombre de questions", { exact: true }).fill("24");
  await page.getByText("Quinze pouvoirs", { exact: true }).click();
  const sabotage = page.locator(".quiz-power-settings fieldset").filter({ has: page.locator("legend", { hasText: "Sabotage" }) });
  await sabotage.getByLabel("Proportion (%)", { exact: true }).fill("40");
  await page.getByRole("button", { name: "Enregistrer les règles Quiz", exact: true }).click();
  await page.getByText("Réglages Quiz enregistrés.", { exact: true }).waitFor();
  const configuration = (await request("/api/quiz/admin")).settings.rules;
  assert.equal(configuration.totalQuestions, 24); assert.equal(configuration.powers.sabotage.ratio, 0.4);
  await page.reload(); await page.getByRole("button", { name: "Paramètres", exact: true }).click();
  assert.equal(await page.getByLabel("Nombre de questions", { exact: true }).inputValue(), "24");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Quinze pouvoirs", { exact: true }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "mobile: settings fit");
  await page.screenshot({ path: path.join(output, "reglages-mobile.png"), fullPage: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await request("/api/quiz/admin/settings", "PATCH", { enabled: true });
  await page.goto(origin + "/univers"); await page.getByRole("heading", { name: "Choisis ton univers" }).waitFor();
  await page.screenshot({ path: path.join(output, "univers-desktop.png"), fullPage: true });
  await page.getByRole("button", { name: /Entrer au Casino/ }).click();
  await until(() => new URL(page.url()).pathname === "/", "existing Casino route preserved");
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ ok: true, output, blocker: blocker ? "Ghostery" : false, publication: true, sixFormats: true, preview: true, revisions: 2, exports: true, rolesPersisted: true, viewports: [1366, 1920, 390], errors }, null, 2));
  console.log(JSON.stringify({ ok: true, output, blocker: Boolean(blocker), persisted: true }));
} catch (error) {
  console.error(logs.slice(-2000));
  const page = browser?.contexts()[0]?.pages()[0]; if (page) { await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }); console.error((await page.locator('body').innerText()).slice(-3000)); }
  throw error;
} finally {
  await browser?.close();
  for (const child of processes) if (child.exitCode === null && !child.signalCode) { const exited = new Promise(resolve => child.once('exit', resolve)); child.kill(); await exited; }
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(os.tmpdir())); assert.ok(path.basename(temporary).startsWith('ktga-quiz-content-')); fs.rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
