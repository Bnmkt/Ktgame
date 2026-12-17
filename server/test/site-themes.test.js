import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerThemeRoutes, validateThemeLibrary } from "../src/services/site-themes.js";
import { DEFAULT_THEME, DEFAULT_QUIZ_THEME, normalizeTheme } from "../../client/src/features/theme/config.js";

const custom = () => ({ ...structuredClone(DEFAULT_THEME), id: "theme-test", name: "Test", tokens: { ...DEFAULT_THEME.tokens, primary: "#00aa99", contentOpacity: .7, contentBlur: 8, contentShadowOpacity: .5, contentShadowBlur: 24 } });

test("Quiz defaults remain sapphire during fallback and partial custom themes preserve their overrides", () => {
  assert.deepEqual(normalizeTheme(null, "quiz"), DEFAULT_QUIZ_THEME);
  assert.deepEqual(normalizeTheme(DEFAULT_THEME, "quiz"), DEFAULT_QUIZ_THEME);
  const partial = normalizeTheme({ id: "my-quiz", name: "Personnel", tokens: { primary: "#aabbcc" } }, "quiz");
  assert.equal(partial.tokens.primary, "#aabbcc"); assert.equal(partial.tokens.page, "#030b30");
  assert.deepEqual(normalizeTheme(null, "casino"), DEFAULT_THEME);
  assert.deepEqual(normalizeTheme(null, "minigames"), DEFAULT_THEME);
});

test("theme libraries validate capacity, identifiers and stored images", () => {
  const model = { version: 1, activeId: "theme-test", themes: [custom()] };
  assert.equal(validateThemeLibrary(model).themes.length, 1);
  assert.throws(() => validateThemeLibrary({ ...model, themes: [custom(), custom()] }));
  assert.throws(() => validateThemeLibrary({ ...model, themes: [DEFAULT_THEME] }));
  assert.throws(() => validateThemeLibrary({ ...model, activeId: "unknown" }));
  assert.throws(() => validateThemeLibrary({ ...model, themes: Array.from({ length: 21 }, (_, index) => ({ ...custom(), id: `theme-${index}` })) }));
  const image = `/api/media/${"b".repeat(64)}.png`;
  assert.throws(() => validateThemeLibrary({ ...model, themes: [{ ...custom(), backgroundImage: image }] }, { get: () => undefined }));
  assert.ok(validateThemeLibrary({ ...model, themes: [{ ...custom(), backgroundImage: image }] }, { get: id => id === image.split("/").at(-1) ? { image } : null }));
});

test("admin themes persist drafts, apply explicitly, reject stale writes and protect private routes", async () => {
  let db = { settings: {} };
  const app = express(); app.use(express.json());
  const auth = (req, res, next) => req.get("X-Role") ? next() : res.sendStatus(401);
  const requireAdmin = (req, res, next) => req.get("X-Role") === "admin" ? next() : res.sendStatus(403);
  registerThemeRoutes({ app, auth, requireAdmin, readDb: () => db, updateDb: change => change(db), settings: () => ({ appearance: normalizeTheme(db.settings.platform?.appearance) }) });
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = (method = "GET", body, role = "admin", endpoint = "/api/admin/themes") => fetch(origin + endpoint, { method, headers: { ...(role ? { "X-Role": role } : {}), "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    assert.equal((await request("GET", null, "")).status, 401);
    assert.equal((await request("GET", null, "editor")).status, 403);
    let catalog = await (await request()).json();
    const firstRevision = catalog.revision;
    catalog = await (await request("PUT", { ...catalog, themes: [custom()] })).json();
    assert.equal(db.settings.siteThemes.themes[0].name, "Test");
    assert.equal(db.settings.platform?.appearance, undefined);
    assert.equal((await request("PUT", { ...catalog, revision: firstRevision })).status, 409);
    assert.equal((await request("PUT", { ...catalog, activeId: "theme-test" })).status, 400);
    catalog = await (await request("PUT", { ...catalog, activeId: "theme-test", apply: true })).json();
    assert.equal(db.settings.platform.appearance.tokens.primary, "#00aa99");
    assert.equal(db.settings.platform.appearance.tokens.contentOpacity, .7);
    assert.equal(db.settings.platform.appearance.tokens.contentBlur, 8);
    const css = await request("GET", null, "", "/api/site-theme.css");
    assert.match(css.headers.get("content-type"), /text\/css/);
    const stylesheet = await css.text();
    assert.match(stylesheet, /--site-primary:#00aa99/);
    assert.match(stylesheet, /--site-content-opacity:0.7/);
    assert.match(stylesheet, /--site-content-blur:8px/);
    assert.match(stylesheet, /--site-content-shadow-opacity:0.5/);
    catalog.themes[0].tokens.primary = "#112233";
    catalog = await (await request("PUT", catalog)).json();
    assert.equal(db.settings.platform.appearance.tokens.primary, "#00aa99", "saving the active template must not publish edits");
    db = JSON.parse(JSON.stringify(db));
    assert.equal((await (await request()).json()).themes[0].tokens.primary, "#112233");
    assert.equal((await (await request()).json()).themes[0].tokens.contentShadowBlur, 24);
    assert.equal((await request("PUT", { ...catalog, themes: [{ ...custom(), tokens: { ...custom().tokens, contentBlur: 999 } }] })).status, 400);
    catalog = await (await request("PUT", { ...catalog, activeId: DEFAULT_THEME.id, apply: true })).json();
    assert.deepEqual(catalog.appearance, DEFAULT_THEME);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test("universe administrators publish isolated themes and cannot edit another universe", async () => {
  const db = { settings: {} }, app = express(); app.use(express.json());
  const auth = (req, res, next) => req.get("X-Role") ? next() : res.sendStatus(401);
  const requireAdmin = (req, res, next) => req.get("X-Role") === "casino" ? next() : res.sendStatus(403);
  registerThemeRoutes({ app, auth, requireAdmin, readDb: () => db, updateDb: change => change(db), settings: () => db.settings.platform ?? {}, canManageUniverse: (req, scope) => req.get("X-Role") === scope });
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const root = `http://127.0.0.1:${server.address().port}`;
  const call = (scope, role, body) => fetch(`${root}/api/admin/themes?universe=${scope}`, { method: body ? "PUT" : "GET", headers: { "X-Role": role, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    for (const [scope, color] of [["quiz", "#112233"], ["minigames", "#445566"]]) {
      const library = await (await call(scope, scope)).json();
      assert.deepEqual(library.appearance, scope === "quiz" ? DEFAULT_QUIZ_THEME : DEFAULT_THEME);
      if (scope === "quiz") {
        const css = await (await fetch(`${root}/api/site-theme.css?universe=quiz`)).text();
        assert.match(css, /--site-page:#030b30/i); assert.match(css, /--site-secondary:#91adff/i);
      }
      const theme = custom(); theme.tokens.primary = color;
      const published = await call(scope, scope, { ...library, activeId: theme.id, themes: [theme], apply: true });
      assert.equal(published.status, 200); assert.equal((await published.json()).appearance.tokens.primary, color);
      assert.equal((await call(scope, "editor", library)).status, 403);
      assert.equal((await call(scope, scope === "quiz" ? "minigames" : "quiz", library)).status, 403);
      assert.equal((await call(scope, scope, { ...library, apply: true })).status, 409);
    }
    assert.equal(db.settings.platform, undefined); assert.equal(db.settings.siteThemes, undefined);
    assert.equal(db.settings.universeThemes.quiz.appearance.tokens.primary, "#112233");
    const publicTheme = await fetch(`${root}/api/site-theme?universe=minigames`);
    assert.equal((await publicTheme.json()).appearance.tokens.primary, "#445566");
    assert.equal((await call("unknown", "casino")).status, 400);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
