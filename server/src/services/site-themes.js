import express from "express";
import { mediaUploadLimit } from "./media-library.js";
import { createHash } from "node:crypto";
import { DEFAULT_THEME, universeDefaultTheme, normalizeTheme, validateTheme, themeVariables, THEME_VERSION } from "../../../client/src/features/theme/config.js";

export function validateThemeLibrary(value, mediaLibrary, scope = "casino") {
  if (!value || value.version !== THEME_VERSION || !Array.isArray(value.themes) || value.themes.length > 20 || typeof value.activeId !== "string") throw new Error("Bibliotheque de themes invalide (20 themes maximum).");
  const themes = value.themes.map(row => validateTheme(row, universeDefaultTheme(scope)));
  if (new Set(themes.map(row => row.id)).size !== themes.length || themes.some(row => row.id === DEFAULT_THEME.id)) throw new Error("Identifiant de theme reserve ou en double.");
  for (const theme of themes) {
    if (theme.backgroundImage && mediaLibrary && !mediaLibrary.get(theme.backgroundImage.split("/").at(-1))?.image) throw new Error("Image de fond introuvable dans la mediatheque.");
  }
  if (value.activeId !== DEFAULT_THEME.id && !themes.some(theme => theme.id === value.activeId)) throw new Error("Theme actif introuvable.");
  return { version: THEME_VERSION, activeId: value.activeId, themes };
}

export function registerThemeRoutes({ app, auth, requireAdmin, readDb, updateDb, settings, mediaLibrary, canManageUniverse = () => false }) {
  const universe = req => req.query.universe ?? "casino";
  const valid = value => ["casino", "quiz", "minigames"].includes(value);
  const authorize = (req, res, next) => {
    const scope = universe(req);
    if (!valid(scope)) return res.status(400).json({ error: "Univers invalide." });
    if (scope === "casino") return requireAdmin(req, res, next);
    if (!canManageUniverse(req, scope)) return res.status(403).json({ error: "Administration de cet univers requise." });
    next();
  };
  const appearance = scope => scope === "casino" ? settings().appearance : normalizeTheme(readDb().settings?.universeThemes?.[scope]?.appearance, scope);
  const library = (scope = "casino") => {
    const stored = scope === "casino" ? readDb().settings?.siteThemes : readDb().settings?.universeThemes?.[scope]?.library;
    try { return validateThemeLibrary(stored, undefined, scope); } catch { return { version: THEME_VERSION, activeId: DEFAULT_THEME.id, themes: [] }; }
  };
  app.get("/api/admin/themes", auth, authorize, (req, res) => {
    const value = library(universe(req));
    res.set("Cache-Control", "no-store").json({ ...value, revision: createHash("sha256").update(JSON.stringify(value)).digest("hex"), appearance: appearance(universe(req)) });
  });
  app.put("/api/admin/themes", auth, authorize, (req, res) => {
    try {
      const current = library(universe(req));
      const revision = createHash("sha256").update(JSON.stringify(current)).digest("hex");
      if (req.body.revision !== revision) return res.status(409).json({ error: "Les themes ont change. Recharge la bibliotheque avant d'enregistrer." });
      const next = validateThemeLibrary(req.body, mediaLibrary, universe(req));
      if (req.body.apply !== true && next.activeId !== current.activeId) throw new Error("Applique un theme avant de changer le theme actif.");
      const active = next.activeId === DEFAULT_THEME.id ? universeDefaultTheme(universe(req)) : next.themes.find(theme => theme.id === next.activeId);
      updateDb(db => {
        db.settings ??= {};
        if (universe(req) === "casino") {
          db.settings.siteThemes = next;
          if (req.body.apply === true) db.settings.platform = { ...(db.settings.platform ?? {}), appearance: active };
        } else {
          db.settings.universeThemes ??= {};
          const previous = db.settings.universeThemes[universe(req)] ?? {};
          db.settings.universeThemes[universe(req)] = { ...previous, library: next, ...(req.body.apply === true ? { appearance: active } : {}) };
        }
      });
      res.set("Cache-Control", "no-store").json({ ...next, revision: createHash("sha256").update(JSON.stringify(next)).digest("hex"), appearance: appearance(universe(req)) });
    } catch (error) { res.status(400).json({ error: error.message }); }
  });
  // The shared library contains public presentation assets only. Universe
  // administrators get selection/import, never Casino media mutation rights.
  app.get("/api/theme-media/limits", auth, authorize, (_req, res) => res.set("Cache-Control", "no-store").json({ maxMb: mediaUploadLimit(settings().mediaUploadMaxMb) }));
  app.get("/api/theme-media", auth, authorize, (_req, res) => res.set("Cache-Control", "no-store").json(mediaLibrary.list()));
  app.post("/api/theme-media", auth, authorize, (req, res, next) => {
    express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif"], limit: mediaUploadLimit(settings().mediaUploadMaxMb) * 1024 * 1024 })(req, res, error => {
      if (error?.type === "entity.too.large") return res.status(413).json({ error: "Image trop volumineuse." });
      next(error);
    });
  }, async (req, res) => {
    try { res.status(201).json(await mediaLibrary.save(req.body, req.get("Content-Type")?.split(";")[0], req.query.name, req.auth.id)); }
    catch (error) { res.status(400).json({ error: error.message }); }
  });
  app.get("/api/site-theme", (req, res) => {
    if (!valid(universe(req))) return res.status(400).json({ error: "Univers invalide." });
    res.set("Cache-Control", "no-store").json({ appearance: appearance(universe(req)) });
  });
  app.get("/api/site-theme.css", (req, res) => {
    if (!valid(universe(req))) return res.sendStatus(400);
    const theme = normalizeTheme(appearance(universe(req)), universe(req));
    const variables = themeVariables(theme);
    res.set("Cache-Control", "public, max-age=0, must-revalidate").type("text/css").send(`:root{${Object.entries(variables).map(([key, value]) => `${key}:${value}`).join(";")}}`);
  });
}
