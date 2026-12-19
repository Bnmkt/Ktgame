import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import test, { before, after } from "node:test";
import jwt from "jsonwebtoken";
import { createRequire } from "node:module";
import { softBanOptions, defaultSoftBanRestrictions } from "../../client/src/features/accounts/softban.js";
const { io } = createRequire(new URL("../../client/package.json", import.meta.url))("socket.io-client");

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ktga-media-settings-api-"));
const secret = "isolated-contact-configuration-test-secret";
let child, url, port, output = "";
async function request(id, route, method = "GET", body, origin = "https://www.ktga.me") {
  const response = await fetch(`${url}${route}`, { method, headers: { Origin: origin, "Content-Type": "application/json", ...(id ? { Authorization: `Bearer ${jwt.sign({ id, sessionVersion: 0 }, secret, { expiresIn: "1h" })}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await response.text();
  return { status: response.status, headers: response.headers, data: response.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text };
}
async function start(accountsProcess = "1") {
  child = spawn(process.execPath, ["src/index.js"], { cwd: new URL("../", import.meta.url), windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
    NODE_ENV: "production", DOTENV_CONFIG_PATH: path.join(directory, "disabled.env"), ACCOUNTS_PROCESS_ENABLED: accountsProcess ?? undefined, PORT: String(port), HOST: "127.0.0.1", TLS_TERMINATION: "proxy", TRUST_PROXY: "loopback", APP_BASE_PATH: "", JWT_SECRET: secret, CLIENT_DIST: "", CLIENT_ORIGIN: "https://www.ktga.me", PUBLIC_APP_URL: "https://www.ktga.me", CONTACT_EMAIL: "environment@example.com", HTTPS_KEY_PATH: "", HTTPS_CERT_PATH: "", HTTPS_PFX_PATH: "", SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_FROM: "",
    SQLITE_PATH: path.join(directory, "main.sqlite"), PATCHNOTES_UPLOAD_DIR: path.join(directory, "note-images"), BUG_REPORT_UPLOAD_DIR: path.join(directory, "bug-images"),
    ...Object.fromEntries(["PARENTAL_DB_PATH", "TRIBUNAL_DB_PATH", "CHAT_DB_PATH", "STATUS_DB_PATH", "REQUEST_LOG_PATH", "HELP_DB_PATH", "DATA_REQUEST_DB_PATH", "BUG_REPORT_DB_PATH", "PATCHNOTES_DB_PATH", "CONTACT_NOTICE_DB_PATH"].map((key) => [key, path.join(directory, `${key}.sqlite`)]))
  } });
  child.stdout.on("data", (data) => output += data); child.stderr.on("data", (data) => output += data);
  for (let attempt = 0; attempt < 150; attempt++) {
    try { if ((await fetch(`${url}/api/health`)).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Startup failed: ${output.slice(-2000)}`);
}
async function stop() {
  if (child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once("exit", resolve)); child.kill(); await exited;
  }
}
before(async () => {
  const db = new DatabaseSync(path.join(directory, "main.sqlite"));
  db.exec("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO meta VALUES('legacy-json-migrated','true'); CREATE TABLE users(id TEXT PRIMARY KEY,data TEXT NOT NULL,pseudo TEXT NOT NULL,email TEXT,guest INTEGER)");
  for (const id of ["player", "editor", "admin", "revoked"]) {
    const user = { id, pseudo: id, email: `${id}@example.com`, emailVerifiedAt: new Date().toISOString(), active: true, admin: id === "admin", editor: id === "editor", tokens: 1000, passwordHash: "unused-test-hash", profile: { birthDate: "1990-01-01" }, createdAt: new Date().toISOString() };
    db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(id, JSON.stringify(user), id, user.email);
  }
  db.close();
  const listener = net.createServer(); await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  port = listener.address().port; await new Promise((resolve) => listener.close(resolve)); url = `http://127.0.0.1:${port}`;
  await start();
});
after(async () => {
  await stop(); assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(directory).startsWith("ktga-media-settings-api-")); fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

test("media quotas require administration, persist across restart and immediately control shared and Quiz uploads",async()=>{
  const patch={mediaStorageMaxMb:2,mediaMaxFiles:1};
  for(const id of ['player','editor'])assert.equal((await request(id,'/api/admin/settings','PATCH',patch)).status,403);
  for(const value of [0,1.5,'5',null])assert.equal((await request('admin','/api/admin/settings','PATCH',{mediaMaxFiles:value})).status,400);
  assert.equal((await request('admin','/api/admin/settings','PATCH',patch)).status,200);
  let limits=await request('admin','/api/admin/media/limits');assert.equal(limits.data.storage.maxFiles,1);assert.equal(limits.data.storage.maxBytes,2*1024*1024);
  async function upload(file,quiz=false){const res=await fetch(url+(quiz?'/api/quiz/admin/media':'/api/admin/media'),{method:'POST',headers:{'Content-Type':'image/png',Authorization:'Bearer '+jwt.sign({id:'admin',sessionVersion:0},secret)},body:fs.readFileSync(new URL('../../client/public/pwa/'+file,import.meta.url))});return {status:res.status,data:await res.json()};}
  const first=await upload('icon-192.png');assert.equal(first.status,201,JSON.stringify(first));
  const blocked=await upload('icon-180.png',true);assert.equal(blocked.status,409);assert.equal(blocked.data.code,'MEDIA_FILE_LIMIT');
  await request('admin','/api/admin/settings','PATCH',{mediaMaxFiles:2});assert.equal((await upload('icon-180.png',true)).status,201);
  await stop();await start();limits=await request('admin','/api/admin/media/limits');assert.equal(limits.data.storage.maxFiles,2);assert.equal(limits.data.storage.files,2);assert.equal(limits.data.storage.maxBytes,2*1024*1024);
  await request('admin','/api/admin/settings','PATCH',{mediaMaxFiles:1});assert.equal((await request('admin','/api/admin/media')).data.length,2);
  assert.equal((await upload('icon-192.png')).status,201);assert.equal((await upload('icon-512.png')).status,409);
});
