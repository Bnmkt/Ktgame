import { useState } from "react";
import { quizAssetUrl } from "./preload.js";

export const quizStageResources = {
  background: "Fond du studio", audience: "Public et gradins", lights: "Rampes et projecteurs",
  stage: "Scène et escaliers", screen: "Décoration de l’écran", desk: "Décoration du pupitre",
  logo: "Logo KT Quiz", mascot: "Mascotte"
};

function ResourceImage({ source, className, fallback, decorative }) {
  const [failed, setFailed] = useState(false);
  return failed ? fallback : <img className={className} src={quizAssetUrl(source)} alt="" aria-hidden={decorative || undefined} onError={() => setFailed(true)}/>;
}

// Every replacement has an independent fallback; a missing image never removes
// text, controls or the layout occupied by the native stage element.
export function QuizStageResource({ source, className, children = null, decorative = true }) {
  return source ? <ResourceImage key={source} source={source} className={className} fallback={children} decorative={decorative}/> : children;
}
