export function minigamesPageSlug(hostname = globalThis.location?.hostname) {
  return /^(?!mg-)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.minigames\.ktga\.me$/.exec(hostname ?? "")?.[1] ?? null;
}
export function minigamesGameUrl(slug, hostname = globalThis.location?.hostname) {
  if (isUniverseHost(hostname) && minigamesPageSlug(`${slug}.minigames.ktga.me`) === slug) return `https://${slug}.minigames.ktga.me/`;
  return `${minigamesRoot(hostname)}/jeux/${encodeURIComponent(slug)}`;
}
const hosts = { lobby: "www.ktga.me", quiz: "quiz.ktga.me", minigames: "minigames.ktga.me" };
export const isUniverseHost = hostname => Object.values(hosts).includes(hostname) || Boolean(minigamesPageSlug(hostname)) || hostname === "ktga.me";
export function minigamesRoot(hostname = globalThis.location?.hostname, base = import.meta.env?.BASE_URL ?? "/") {
  if (minigamesPageSlug(hostname)) return "https://minigames.ktga.me";
  return hostname === hosts.minigames ? "" : `${base.replace(/\/$/, "")}/minigames`;
}
export function universeDestination(view, hostname = globalThis.location?.hostname, base = import.meta.env?.BASE_URL ?? "/") {
  if (!Object.hasOwn(hosts, view)) throw new Error("Univers indisponible.");
  if (isUniverseHost(hostname)) return `https://${hosts[view]}/`;
  return `${base.replace(/\/$/, "")}/${view === "lobby" ? "" : view}`;
}
export function centralLoginUrl(location = globalThis.location) {
  const gameSlug = minigamesPageSlug(location?.hostname);
  if (!gameSlug && ![hosts.quiz, hosts.minigames].includes(location?.hostname)) return null;
  const query = new URLSearchParams({ "universe-return": location.hostname === hosts.quiz ? "quiz" : "minigames", "universe-path": gameSlug ? `/jeux/${gameSlug}${location.search}` : location.pathname + location.search });
  return `https://www.ktga.me/?${query}`;
}
export function validatedUniverseReturn(search) {
  const query = new URLSearchParams(search), universe = query.get("universe-return");
  if (!["quiz", "minigames"].includes(universe)) return null;
  const path = query.get("universe-path") || "/";
  if (!path.startsWith("/") || path.startsWith("//") || /[\\\r\n]/.test(path)) return null;
  const target = new URL(path, `https://${hosts[universe]}`);
  if (target.hostname !== hosts[universe]) return null;
  const game = universe === "minigames" && /^\/jeux\/([a-z0-9-]+)$/.exec(target.pathname);
  return game ? minigamesGameUrl(game[1], hosts.minigames) + target.search : target.href;
}
