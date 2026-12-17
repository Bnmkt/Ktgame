const paths = { universes: "univers", quiz: "quiz", "quiz-admin": "quiz/administration", "quiz-room": "quiz/salon", "quiz-observer": "quiz/observer", "quiz-profile": "quiz/profil", "quiz-stats": "quiz/stats", "quiz-shop": "quiz/boutique", "quiz-leaderboard": "quiz/classements", lobby: "", games: "jeux", page: "pages", profile: "profil", shop: "shop", leaderboard: "classements", tribunal: "tribunal", admin: "admin", faq: "faq", guide: "guide", patchnotes: "patchnotes", status: "status", bugs: "bugs", room: "table", spectator: "observer", event: "evenement", terms: "conditions", legal: "mentions-legales", privacy: "confidentialite", cookies: "cookies", parents: "parents" };

export function appPath(view, id = "", base = import.meta.env?.BASE_URL ?? "/") {
  const prefix = `/${base.replace(/^\/+|\/+$/g, "")}`.replace(/\/$/, "");
  let segment = paths[view] ?? "";
  if (globalThis.location?.hostname === "quiz.ktga.me" && view.startsWith("quiz")) segment = segment.replace(/^quiz\/?/, "");
  return `${prefix}/${segment}${["games", "page", "room", "spectator", "event", "bugs", "quiz-room", "quiz-observer", "quiz-stats"].includes(view) && id ? `/${encodeURIComponent(id)}` : ""}`;
}

export function readRoute(location, base = import.meta.env?.BASE_URL ?? "/") {
  const root = appPath("lobby", "", base);
  const standaloneQuiz = location.hostname === "quiz.ktga.me";
  const path = standaloneQuiz && !location.pathname.startsWith("/quiz") && location.pathname !== "/univers" ? `/quiz${location.pathname === "/" ? "" : location.pathname}` : location.pathname;
  if (path !== root.slice(0, -1) && !path.startsWith(root)) return { view: "not-found" };
  const parts = path.slice(root.length).split("/").filter(Boolean);
  const query = new URLSearchParams(location.search);
  if (!parts.length || (parts.length === 1 && parts[0] === "index.html")) {
    if (query.get("room")) return { view: "room", id: query.get("room").toUpperCase() };
    if (query.get("event")) return { view: "event", id: query.get("event") };
    return { view: "lobby" };
  }
  if (parts.length === 1) {
    if (["univers", "quiz"].includes(parts[0])) return { view: parts[0] === "univers" ? "universes" : "quiz" };
    const view = Object.keys(paths).find((key) => paths[key] === parts[0]);
    if (["games", "profile", "shop", "leaderboard", "tribunal", "admin", "faq", "guide", "patchnotes", "status", "bugs", "terms", "legal", "privacy", "cookies", "parents"].includes(view)) return { view };
  }
  if (parts.length === 3 && parts[0] === "quiz" && parts[1] === "stats" && /^[A-Za-z0-9_-]{1,100}$/.test(parts[2])) return { view: "quiz-stats", id: parts[2] };
  if (parts.length === 3 && parts[0] === "quiz" && ["salon", "observer"].includes(parts[1]) && /^[A-Za-z0-9]{8,16}$/.test(parts[2])) return { view: parts[1] === "salon" ? "quiz-room" : "quiz-observer", id: parts[2].toUpperCase() };
  if (parts.length === 2 && parts[0] === "quiz" && parts[1] === "administration") return { view: "quiz-admin" };
  if (parts.length === 2 && parts[0] === "quiz" && ["profil", "boutique", "classements"].includes(parts[1])) return { view: parts[1] === "profil" ? "quiz-profile" : parts[1] === "boutique" ? "quiz-shop" : "quiz-leaderboard" };
  if (parts.length === 2 && parts[0] === "jeux" && /^[a-zA-Z0-9_-]+$/.test(parts[1])) return { view: "games", id: parts[1] };
  if (parts.length === 2 && parts[0] === "pages" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1]) && parts[1].length <= 80) return { view: "page", id: parts[1] };
  if (parts.length === 2 && parts[0] === "patchnotes" && /^[a-zA-Z0-9._-]+$/.test(parts[1])) return { view: "patchnotes", id: parts[1] };
  if (parts.length === 2 && parts[0] === "bugs" && /^\d{1,10}$/.test(parts[1])) return { view: "bugs", id: parts[1] };
  if (parts.length === 2 && ["table", "observer", "evenement"].includes(parts[0])) {
    try {
      const id = decodeURIComponent(parts[1]);
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) return { view: "not-found" };
      return { view: parts[0] === "table" ? "room" : parts[0] === "observer" ? "spectator" : "event", id: parts[0] === "evenement" ? id : id.toUpperCase() };
    } catch { return { view: "not-found" }; }
  }
  return { view: "not-found" };
}
