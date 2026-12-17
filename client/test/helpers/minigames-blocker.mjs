import { Resolver } from "node:dns/promises";
import { get } from "node:https";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Test tooling only. Resolve A records directly: Windows getaddrinfo can return
// only AAAA records even when A records exist and IPv6 routing is unavailable.
// Reuse a complete Ghostery engine for at most 24 hours; never run unprotected
// when downloads fail. The library rejects incompatible serialized engines.
function fetchList(url) {
  const target = new URL(url);
  if (target.protocol !== "https:" || target.hostname !== "raw.githubusercontent.com") throw new Error("Unexpected Ghostery list origin");
  return new Promise((resolve, reject) => {
    const resolver = new Resolver({ timeout: 2000, tries: 2 });
    const request = get(target, {
      lookup(host, options, callback) {
        resolver.resolve4(host).then(addresses => {
          if (!addresses.length) return callback(new Error("No IPv4 address for Ghostery lists"));
          if (options.all) callback(null, addresses.map(address => ({ address, family: 4 })));
          else callback(null, addresses[0], 4);
        }, callback);
      },
    }, response => {
      if (response.statusCode !== 200) { request.destroy(new Error(`Ghostery list download failed: HTTP ${response.statusCode}`)); return; }
      const chunks = []; let bytes = 0;
      response.on("data", chunk => {
        bytes += chunk.length;
        if (bytes > 16 * 1024 * 1024) request.destroy(new Error("Ghostery list exceeds test download limit"));
        else chunks.push(chunk);
      });
      response.on("error", reject);
      response.on("end", () => { clearTimeout(timer); resolve(new Response(Buffer.concat(chunks))); });
    });
    const timer = setTimeout(() => request.destroy(new Error("Ghostery list download timed out")), 15000);
    request.on("error", error => { clearTimeout(timer); resolver.cancel(); reject(error); });
  });
}

export async function createMinigamesBlocker(PlaywrightBlocker) {
  const cache = path.join(os.tmpdir(), "ktga-minigames-ghostery.bin");
  return PlaywrightBlocker.fromPrebuiltAdsAndTracking(fetchList, {
    path: cache,
    read: async file => {
      const stat = await fs.stat(file);
      if (Date.now() - stat.mtimeMs > 24 * 60 * 60 * 1000) throw new Error("Ghostery cache expired");
      return fs.readFile(file);
    },
    write: async (file, bytes) => {
      const temporary = `${file}.${randomUUID()}.tmp`;
      try { await fs.writeFile(temporary, bytes, { flag: "wx" }); await fs.rename(temporary, file); }
      finally { await fs.rm(temporary, { force: true }); }
    },
  });
}
