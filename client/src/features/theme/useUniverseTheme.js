import { useEffect, useState } from "react";
import { api } from "../../api.js";
import { universeDefaultTheme } from "./config.js";
import { useSiteTheme } from "./useSiteTheme.js";

export function useUniverseTheme(universe, casinoAppearance) {
  const [loaded, setLoaded] = useState(null);
  const appearance = loaded?.universe === universe ? loaded.appearance : universeDefaultTheme(universe);
  useEffect(() => {
    if (universe === "casino") return;
    let alive = true;
    const refresh = () => api(`/api/site-theme?universe=${universe}`, { deduplicate: false }).then(result => { if (alive) setLoaded({ universe, appearance: result.appearance }); }).catch(() => {});
    const changed = event => { if (event.detail === universe) void refresh(); };
    void refresh(); window.addEventListener("ktga-universe-theme-updated", changed);
    return () => { alive = false; window.removeEventListener("ktga-universe-theme-updated", changed); };
  }, [universe]);
  useSiteTheme(universe === "casino" ? casinoAppearance : appearance, universe);
}
