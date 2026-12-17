import { useEffect, useLayoutEffect, useState } from "react";
import { API_URL } from "../../api.js";
import { normalizeTheme, themeVariables } from "./config.js";

export function useSiteTheme(active, universe = "casino") {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    setPreview(null);
    const change = event => { if ((event.universe ?? "casino") === universe) setPreview(event.detail ? { universe, theme: normalizeTheme(event.detail, universe) } : null); };
    window.addEventListener("ktga-theme-preview", change);
    return () => window.removeEventListener("ktga-theme-preview", change);
  }, [universe]);
  useLayoutEffect(() => {
    if (!active && !preview) return;
    const theme = normalizeTheme(preview?.universe === universe ? preview.theme : active, universe);
    const root = document.documentElement;
    const variables = themeVariables(theme, image => `${API_URL}${image}`);
    for (const [key, value] of Object.entries(variables)) root.style.setProperty(key, value);
    root.dataset.siteWallpaper = theme.backgroundImage ? "true" : "false";
    root.dataset.siteWallpaperLayout = theme.backgroundLayout;
    return () => { for (const key of Object.keys(variables)) root.style.removeProperty(key); delete root.dataset.siteWallpaper; delete root.dataset.siteWallpaperLayout; };
  }, [active, preview, universe]);
}
