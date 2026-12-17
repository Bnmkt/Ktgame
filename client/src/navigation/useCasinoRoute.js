import { universeDestination, isUniverseHost } from "./universes.js";
import { useCallback, useEffect, useState } from "react";
import { appPath, readRoute } from "./routes.js";
import { activityNavigationUrl } from "../features/discord/context.js";

export function useCasinoRoute() {
  const [route, setRoute] = useState(() => readRoute(window.location));
  useEffect(() => {
    const onPopState = () => { setRoute(readRoute(window.location)); window.scrollTo({ top: 0, behavior: "auto" }); };
    window.addEventListener("popstate", onPopState);
    const query = new URLSearchParams(window.location.search);
    if (query.has("room") || query.has("event")) {
      const initial = readRoute(window.location);
      window.history.replaceState({}, "", activityNavigationUrl(appPath(initial.view, initial.id)));
    }
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = useCallback((view, id = "", { replace = false, search = "", hash = "" } = {}) => {
    if (isUniverseHost(location.hostname) && ((view === "quiz" && location.hostname !== "quiz.ktga.me") || (view === "lobby" && location.hostname === "quiz.ktga.me") || view === "minigames")) { location.assign(universeDestination(view)); return; }
    const target = new URL(appPath(view, id), window.location.origin);
    target.search = search;
    target.hash = hash;
    const path = activityNavigationUrl(target.pathname + target.search + target.hash);
    if (window.location.pathname + window.location.search + window.location.hash !== path) window.history[replace ? "replaceState" : "pushState"]({}, "", path);
    setRoute(readRoute(window.location));
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  return [route, navigate];
}
