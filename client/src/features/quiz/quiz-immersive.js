import { useLayoutEffect, useSyncExternalStore } from "react";

const listeners = new Set();
let owners = 0;
const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => owners > 0;
function notify() {
  if (owners) document.documentElement.dataset.quizImmersive = "true";
  else delete document.documentElement.dataset.quizImmersive;
  for (const listener of listeners) listener();
}
export function useQuizImmersive(activate = false) {
  useLayoutEffect(() => {
    if (!activate) return;
    owners++; notify();
    return () => { owners--; notify(); };
  }, [activate]);
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
