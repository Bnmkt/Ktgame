import { API_URL } from "../../../api.js";
export const quizAssetUrl = path => path?.startsWith("/api/") ? `${API_URL}${path}` : path;
export function preloadQuizAssets(assets = {}) {
  const images = [];
  for (const [key, path] of Object.entries(assets)) {
    if (!path || key.startsWith("music-") || key.startsWith("sound-") || key.startsWith("voice-")) continue;
    const image = new Image(); image.decoding = "async"; image.src = quizAssetUrl(path); images.push(image);
  }
  return () => { for (const image of images) { image.onload = null; image.onerror = null; image.src = ""; } };
}
