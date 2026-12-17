import { QuizNameplate } from "./QuizNameplate.jsx";
import { useEffect, useState } from "react";
import { api, API_URL } from "../../api.js";
import { mascotAsset } from "../mascots/catalog.js";
import "./quiz-profile.css";

export function QuizAvatar({ avatar, name = "", className = "" }) {
  const [failed, setFailed] = useState("");
  const fallback = `${import.meta.env.BASE_URL}${mascotAsset(avatar?.character || "milo", "welcome")}`;
  const source = avatar?.mediaId ? `${API_URL}/api/media/${encodeURIComponent(avatar.mediaId)}` : fallback;
  return <span className={`quiz-public-avatar ${className}`}><img src={failed === source ? fallback : source} alt={name} width="80" height="80" decoding="async" onError={() => setFailed(source)}/></span>;
}
export function QuizHeaderIdentity({ user }) {
  const [identity, setIdentity] = useState(null);
  useEffect(() => {
    let active = true;
    const refresh = () => api("/api/quiz/identity", { deduplicate: false }).then(value => { if (active) setIdentity(value); }).catch(() => {});
    refresh(); window.addEventListener("quiz-identity-updated", refresh);
    return () => { active = false; window.removeEventListener("quiz-identity-updated", refresh); };
  }, [user.id]);
  return <QuizIdentityFrame identity={identity} name={identity?.displayName || user.pseudo}/>;
}

export function QuizIdentityFrame({ identity, name, className = "" }) {
  return <QuizNameplate plate={identity?.nameplate} className={`quiz-header-identity ${className}`}><QuizAvatar avatar={identity?.avatar}/><span><strong>{name}</strong>{identity?.title && <small>{identity.title}</small>}</span></QuizNameplate>;
}
