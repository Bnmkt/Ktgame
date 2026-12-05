import { useEffect, useState } from "react";
import { api } from "../../api.js";

export function useQuizAccess(user, view) {
  const [access, setAccess] = useState(null);
  useEffect(() => {
    if (!user) { setAccess(null); return; }
    let active = true;
    const load = () => api("/api/quiz/access", { background: true }).then(value => {
      if (active) setAccess({ ...value, userId: user.id });
    }).catch(() => { if (active) setAccess({ available: false, canManage: Boolean(user.admin), userId: user.id }); });
    const visible = () => { if (document.visibilityState === "visible") load(); };
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener("ktga-quiz-access-updated", load);
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; clearInterval(timer); window.removeEventListener("ktga-quiz-access-updated", load); document.removeEventListener("visibilitychange", visible); };
  }, [user, view]);
  return access?.userId === user?.id ? { ...access, ready: true } : { ready: false, available: false, canManage: false };
}
