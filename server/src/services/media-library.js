import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import express from "express";
import { sanitizeBugImage } from "./bug-images.js";
import { initialMediaTags, normalizeMediaTags } from "./media-tags.js";

const filePattern = /^[a-f0-9]{64}\.(png|jpg|webp|gif)$/;
export const DEFAULT_MEDIA_UPLOAD_MB = 3;
export const MAX_MEDIA_UPLOAD_MB = 20;
export const DEFAULT_MEDIA_STORAGE_MB = 2048;
export const DEFAULT_MEDIA_MAX_FILES = 10000;
const quotaValue = (value, fallback, maximum) => {
  const number = value === undefined || value === "" ? fallback : Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum) throw new Error("Configuration de capacité de la médiathèque invalide.");
  return number;
};
export function mediaCapacitySettings(value = {}) {
  return {
    mediaStorageMaxMb: quotaValue(value.mediaStorageMaxMb ?? process.env.MEDIA_LIBRARY_MAX_MB,DEFAULT_MEDIA_STORAGE_MB,1048576),
    mediaMaxFiles: quotaValue(value.mediaMaxFiles ?? process.env.MEDIA_LIBRARY_MAX_FILES,DEFAULT_MEDIA_MAX_FILES,1000000)
  };
}
export function validateMediaCapacitySettings(input) {
  for(const [key,maximum,label] of [["mediaStorageMaxMb",1048576,"Le plafond total"],["mediaMaxFiles",1000000,"Le nombre maximal de fichiers"]]) {
    if(Object.hasOwn(input,key) && (!Number.isSafeInteger(input[key]) || input[key]<1 || input[key]>maximum))throw new Error(`${label} doit être un entier entre 1 et ${maximum}.`);
  }
}
const capacityError = (message, code="MEDIA_STORAGE_FULL", status=409) => Object.assign(new Error(message), {code,status});
export function validateMediaUploadLimit(value) {
  if (!Number.isInteger(value) || value < 1 || value > MAX_MEDIA_UPLOAD_MB) throw new Error("La limite de la médiathèque doit être un entier entre 1 et 20 Mo.");
  return value;
}
export function mediaUploadLimit(value = DEFAULT_MEDIA_UPLOAD_MB) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_MEDIA_UPLOAD_MB ? value : DEFAULT_MEDIA_UPLOAD_MB;
}
export const mediaPath = value => typeof value === "string" && /^\/api\/media\/[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(value) ? value : "";
const dimensions = (width, height) => {
  if (!width || !height || width > 4096 || height > 4096 || width * height > 16777216) throw new Error("Dimensions maximales : 4 096 pixels par côté.");
  return { width, height };
};

export function sanitizeMedia(body, mime, maxMb = DEFAULT_MEDIA_UPLOAD_MB) {
  const maxBytes = mediaUploadLimit(maxMb) * 1024 * 1024;
  if (!Buffer.isBuffer(body) || body.length < 20 || body.length > maxBytes) throw new Error(`Une image de ${mediaUploadLimit(maxMb)} Mo maximum est requise.`);
  if (mime === "image/png") {
    const data = sanitizeBugImage(body, maxBytes);
    return { data, mime, extension: "png", ...dimensions(data.readUInt32BE(16), data.readUInt32BE(20)) };
  }
  if (mime === "image/gif" && ["GIF87a", "GIF89a"].includes(body.toString("ascii", 0, 6)) && body.at(-1) === 0x3b) {
    // Animated GIFs are kept intact; the import explicitly warns about original metadata.
    return { data: body, mime, extension: "gif", ...dimensions(body.readUInt16LE(6), body.readUInt16LE(8)) };
  }
  if (mime === "image/jpeg" && body.readUInt16BE(0) === 0xffd8 && body.readUInt16BE(body.length - 2) === 0xffd9) {
    const chunks = [body.subarray(0, 2)]; let cursor = 2, size;
    while (cursor + 4 <= body.length) {
      const start = cursor;
      if (body[cursor++] !== 0xff) break;
      while (body[cursor] === 0xff) cursor++;
      const marker = body[cursor++], length = body.readUInt16BE(cursor), end = cursor + length;
      if (length < 2 || end > body.length) break;
      if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) size = dimensions(body.readUInt16BE(cursor + 5), body.readUInt16BE(cursor + 3));
      if (marker === 0xda && size) { chunks.push(body.subarray(start)); return { data: Buffer.concat(chunks), mime, extension: "jpg", ...size }; }
      if (!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) chunks.push(body.subarray(start, end));
      cursor = end;
    }
  }
  if (mime === "image/webp" && body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP" && body.readUInt32LE(4) + 8 === body.length) {
    const chunks = []; let cursor = 12, size, pixels = false;
    while (cursor + 8 <= body.length) {
      const type = body.toString("ascii", cursor, cursor + 4), length = body.readUInt32LE(cursor + 4), end = cursor + 8 + length + length % 2;
      if (end > body.length) break;
      const chunk = Buffer.from(body.subarray(cursor, end)), data = chunk.subarray(8);
      if (type === "VP8X" && length === 10) { size = dimensions(1 + data.readUIntLE(4, 3), 1 + data.readUIntLE(7, 3)); data[0] &= ~(0x20 | 0x08 | 0x04); }
      if (type === "VP8 " && length >= 10 && data.subarray(3, 6).equals(Buffer.from([0x9d, 0x01, 0x2a]))) { size ??= dimensions(data.readUInt16LE(6) & 0x3fff, data.readUInt16LE(8) & 0x3fff); pixels = true; }
      if (type === "VP8L" && length >= 5 && data[0] === 0x2f) { const bits = data.readUInt32LE(1); size ??= dimensions(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)); pixels = true; }
      if (["VP8X", "VP8 ", "VP8L", "ALPH"].includes(type)) chunks.push(chunk);
      cursor = end;
    }
    if (cursor === body.length && size && pixels) { const header = Buffer.from(body.subarray(0, 12)), data = Buffer.concat([header, ...chunks]); data.writeUInt32LE(data.length - 8, 4); return { data, mime, extension: "webp", ...size }; }
  }
  throw new Error("Image invalide. Formats acceptés : PNG, JPEG, WebP et GIF.");
}

export async function createMediaLibrary(directory, { uploadLimit = () => DEFAULT_MEDIA_UPLOAD_MB, capacityLimits = () => ({}), storageMaxMb = process.env.MEDIA_LIBRARY_MAX_MB, maxFiles = process.env.MEDIA_LIBRARY_MAX_FILES, availableBytes = async () => { const stats=await fs.statfs(directory);return stats.bavail*stats.bsize; } } = {}) {
  const capacityMb=quotaValue(storageMaxMb,DEFAULT_MEDIA_STORAGE_MB,1048576),capacityFiles=quotaValue(maxFiles,DEFAULT_MEDIA_MAX_FILES,1000000);
  const storageUsage = entries => {
    const current=capacityLimits();
    return {usedBytes:entries.reduce((sum,row)=>sum+(Number(row.bytes)||0),0),maxBytes:quotaValue(current.mediaStorageMaxMb,capacityMb,1048576)*1024*1024,files:entries.length,maxFiles:quotaValue(current.mediaMaxFiles,capacityFiles,1000000)};
  };
  await fs.mkdir(directory, { recursive: true, mode: 0o750 });
  const filename = path.join(directory, "catalog.json");
  let rows;
  try { rows = JSON.parse(await fs.readFile(filename, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; rows = []; }
  let queue = Promise.resolve();
  const change = operation => { const task = queue.then(async () => { const next = structuredClone(rows), result = await operation(next); const temporary = `${filename}.${randomUUID()}.tmp`; await fs.writeFile(temporary, JSON.stringify(next), { mode: 0o640 }); await fs.rename(temporary, filename); rows = next; return result; }); queue = task.catch(() => {}); return task; };
  // Seed legacy entries once; an intentionally emptied tag list stays empty.
  if (rows.some(row => !Array.isArray(row.tags))) await change(next => { for (const row of next) if (!Array.isArray(row.tags)) row.tags = initialMediaTags(row); });
  return {
    list: () => rows.filter(row => !row.archived),
    usage: () => storageUsage(rows),
    get: id => rows.find(row => row.id === id),
    target: id => filePattern.test(id ?? "") ? path.join(directory, id) : null,
    save: (body, mime, name, actor) => change(async next => {
      let image;
      try { image=sanitizeMedia(body,mime,uploadLimit()); } catch(error) { throw Object.assign(error,{status:400,code:"MEDIA_IMAGE_INVALID"}); }
      const id = `${createHash("sha256").update(image.data).digest("hex")}.${image.extension}`;
      let row = next.find(entry => entry.id === id);
      if (!row) {
        const usage=storageUsage(next);
        if(usage.files>=usage.maxFiles)throw capacityError(`Limite de la médiathèque atteinte : ${usage.files} / ${usage.maxFiles} images, archives comprises.`,"MEDIA_FILE_LIMIT");
        if(usage.usedBytes+image.data.length>usage.maxBytes)throw capacityError(`Capacité de la médiathèque atteinte : ${(usage.usedBytes/1048576).toFixed(2)} / ${usage.maxBytes/1048576} Mo utilisés. Cette image nécessite ${(image.data.length/1048576).toFixed(2)} Mo supplémentaires.`);
        if(await availableBytes()<image.data.length+512*1024*1024)throw capacityError("Espace disque insuffisant pour importer cette image en conservant la réserve du serveur.","MEDIA_DISK_FULL",507);
        await fs.writeFile(path.join(directory, id), image.data, { mode: 0o640, flag: "wx" }).catch(error => { if (error.code !== "EEXIST") throw error; });
        row = { id, image: `/api/media/${id}`, mime: image.mime, width: image.width, height: image.height, bytes: image.data.length, name: String(name || "Image").slice(0, 120), alt: "", createdAt: new Date().toISOString(), createdBy: actor };
        row.tags = initialMediaTags(row); next.unshift(row);
      }
      row.archived = false; return row;
    }),
    update: (id, input) => change(next => { const row = next.find(entry => entry.id === id); if (!row) throw new Error("Image introuvable."); for (const key of ["name", "alt"]) if (typeof input[key] === "string") row[key] = input[key].trim().slice(0, key === "name" ? 120 : 300); if (input.tags !== undefined) row.tags = normalizeMediaTags(input.tags); if (typeof input.archived === "boolean") row.archived = input.archived; return row; }),
    tagMany: ({ ids, tags, operation }) => change(next => {
      if (!Array.isArray(ids) || !ids.length || ids.length > 200 || ids.some(id => !filePattern.test(id)) || !["add", "remove", "replace"].includes(operation)) throw new Error("Sélectionne de 1 à 200 images et une opération valide.");
      const normalized = normalizeMediaTags(tags), targets = [...new Set(ids)].map(id => next.find(row => row.id === id && !row.archived));
      if (targets.some(row => !row)) throw new Error("Une image sélectionnée n’est plus disponible. Actualise la médiathèque.");
      for (const row of targets) row.tags = normalizeMediaTags(operation === "replace" ? normalized : operation === "add" ? [...new Set([...row.tags, ...normalized])] : row.tags.filter(tag => !normalized.includes(tag)));
      return targets;
    })
  };
}

export async function registerMediaRoutes({ app, auth, requireAdmin, requireBackOffice, directory, settings = () => ({}) }) {
  const uploadLimit = () => mediaUploadLimit(settings().mediaUploadMaxMb);
  const store = await createMediaLibrary(directory, { uploadLimit, capacityLimits:settings });
  app.get("/api/admin/media/limits", auth, requireBackOffice, (_req, res) => res.set("Cache-Control", "no-store").json({ maxMb: uploadLimit(), storage:store.usage() }));
  app.get("/api/admin/media", auth, requireBackOffice, (_req, res) => res.set("Cache-Control", "no-store").json(store.list()));
  app.post("/api/admin/media", auth, requireBackOffice, (req, res, next) => {
    const maxMb = uploadLimit();
    express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif"], limit: maxMb * 1024 * 1024 })(req, res, error => {
      if (error?.type === "entity.too.large") return res.status(413).json({ error: `Une image de ${maxMb} Mo maximum est requise.` });
      next(error);
    });
  }, async (req, res) => {
    try { res.status(201).json(await store.save(req.body, req.get("Content-Type")?.split(";")[0], req.query.name, req.auth.id)); } catch (error) { res.status(error.status ?? 400).json({ error: error.message, ...(error.code?.startsWith("MEDIA_")?{code:error.code}:{}) }); }
  });
  app.patch("/api/admin/media/tags", auth, requireBackOffice, async (req, res) => {
    try { res.json({ updated: await store.tagMany(req.body) }); } catch (error) { res.status(400).json({ error: error.message }); }
  });
  app.patch("/api/admin/media/:id", auth, requireBackOffice, async (req, res) => {
    if (req.body.archived !== undefined && !req.backOfficeUser?.admin) return res.status(403).json({ error: "Accès administrateur requis." });
    try { res.json(await store.update(req.params.id, req.body)); } catch (error) { res.status(400).json({ error: error.message }); }
  });
  app.get("/api/media/:id", (req, res) => {
    const row = store.get(req.params.id), target = store.target(req.params.id);
    if (!row || !target) return res.status(404).end();
    res.set("Cache-Control", "public, max-age=31536000, immutable").set("X-Content-Type-Options", "nosniff").type(row.mime).sendFile(target);
  });
  return store;
}
