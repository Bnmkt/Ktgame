export const hasQuizRecognition = question => question?.format === "locate" && (question.identify === true || typeof question.solution?.reference === "string");
export const isQuizLocation = question => ["pinpoint", "locate"].includes(question?.format);
export const quizLocationMedia = question => question.format === "locate" ? question.targetMediaId : question.mediaId;
// Number and colour are shared by the map marker and the player list.
const quizMarkerColours = ["#73c8ff", "#ffb35c", "#df9bff", "#ff829e", "#79e5dd", "#e9df7b", "#9ba9ff", "#ff9b78", "#b3d5ff", "#f6b8eb", "#afecbe", "#e2be94", "#a4dddc", "#d2baff", "#ffd2a8", "#d1e4ee"];
export const quizMarkerColour = number => quizMarkerColours[(Math.max(1, number) - 1) % quizMarkerColours.length];
export const quizUnitPoint = point => point && typeof point.x === "number" && typeof point.y === "number" && Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
const cross = (a, b, c) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function segmentDistance(p, a, b) {
  const dx=b.x-a.x, dy=b.y-a.y, length=dx*dx+dy*dy;
  const t=length ? Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/length)) : 0;
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
function intersects(a,b,c,d) {
  const on=(p,q,r)=>Math.abs(cross(p,q,r))<1e-10 && segmentDistance(r,p,q)<1e-10;
  return cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0 || on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
// Distances use the image's longest side, never CSS pixels or viewport dimensions.
export function quizLocationScale(aspect) { return { x:Math.min(1,aspect), y:Math.min(1,1/aspect) }; }
export function quizLocationIssue(solution) {
  const {region:r,falloff,aspect}=solution ?? {};
  if (typeof aspect!=="number" || !Number.isFinite(aspect) || aspect<1/4096 || aspect>4096) return "Dimensions de l’image invalides.";
  if (typeof falloff!=="number" || !Number.isFinite(falloff) || falloff<.001 || falloff>2) return "La distance de décroissance doit être comprise entre 0,1 et 200 % du grand côté.";
  if (!r || !["rectangle","circle","polygon"].includes(r.type)) return "Dessine la zone attendue.";
  if (r.type==="rectangle") {
    if (!quizUnitPoint(r) || !Number.isFinite(r.width) || !Number.isFinite(r.height) || r.width<=0 || r.height<=0 || r.x+r.width>1+1e-10 || r.y+r.height>1+1e-10) return "Le rectangle doit être non vide et contenu dans l’image.";
  } else if (r.type==="circle") {
    const scale=quizLocationScale(aspect);
    if (!quizUnitPoint(r) || !Number.isFinite(r.radius) || r.radius<=0 || r.radius>Math.min(r.x*scale.x,(1-r.x)*scale.x,r.y*scale.y,(1-r.y)*scale.y)+1e-10) return "Le cercle doit être non vide et contenu dans l’image.";
  } else {
    const points=r.points;
    if (!Array.isArray(points) || points.length<3 || points.length>64 || !points.every(quizUnitPoint)) return "Le polygone exige de 3 à 64 points dans l’image.";
    let area=0;
    for(let i=0;i<points.length;i++) {
      const a=points[i],b=points[(i+1)%points.length];
      if(Math.hypot(a.x-b.x,a.y-b.y)<1e-8) return "Les sommets doivent être distincts.";
      area+=a.x*b.y-b.x*a.y;
      for(let j=i+1;j<points.length;j++) if(j!==i+1 && !(i===0 && j===points.length-1) && intersects(a,b,points[j],points[(j+1)%points.length])) return "Les côtés du polygone ne doivent pas se croiser.";
    }
    if(Math.abs(area)<1e-8) return "Le polygone doit avoir une surface non nulle.";
  }
  return "";
}
export function quizLocationDistance(solution, point) {
  const scale=quizLocationScale(solution.aspect), map=p=>({x:p.x*scale.x,y:p.y*scale.y});
  const p=map(point), r=solution.region;
  if(r.type==="circle") return Math.max(0,Math.hypot(p.x-r.x*scale.x,p.y-r.y*scale.y)-r.radius);
  if(r.type==="rectangle") return Math.hypot(Math.max(r.x*scale.x-p.x,0,p.x-(r.x+r.width)*scale.x),Math.max(r.y*scale.y-p.y,0,p.y-(r.y+r.height)*scale.y));
  const points=r.points.map(map);let inside=false, distance=Infinity;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const a=points[i],b=points[j];distance=Math.min(distance,segmentDistance(p,a,b));
    if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside || distance<1e-10 ? 0 : distance;
}
export function quizLocationAccuracy(solution, point) {
  return Math.max(0,1-quizLocationDistance(solution,point)/solution.falloff);
}

export const quizRecognitionMedia = question => [question.mediaId, ...(question.recognitionMediaIds ?? [])].filter(Boolean);
// Euclidean dilation in the same longest-side coordinates as the scoring engine.
export function quizLocationFalloffShape(solution) {
  if (quizLocationIssue(solution)) return null;
  const {region:r,falloff:f}=solution,scale=quizLocationScale(solution.aspect);
  const transform=`scale(${1/scale.x} ${1/scale.y})`;
  if(r.type==="circle")return {tag:"circle",attributes:{cx:r.x*scale.x,cy:r.y*scale.y,r:r.radius+f,transform}};
  if(r.type==="rectangle")return {tag:"rect",attributes:{x:r.x*scale.x-f,y:r.y*scale.y-f,width:r.width*scale.x+2*f,height:r.height*scale.y+2*f,rx:f,ry:f,transform}};
  return {tag:"polygon",attributes:{points:r.points.map(p=>`${p.x*scale.x},${p.y*scale.y}`).join(" "),strokeWidth:2*f,strokeLinejoin:"round",transform}};
}
