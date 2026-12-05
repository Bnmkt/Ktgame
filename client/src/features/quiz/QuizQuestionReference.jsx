import { useState } from "react";
import { Copy } from "lucide-react";
import { copyText } from "../../utils/presentation.jsx";

export function QuizQuestionReference({ id, revision }) {
  const [notice, setNotice] = useState("");
  if (!id) return null;
  async function copy() {
    try { await copyText(id); setNotice("Copié"); }
    catch { setNotice("Copie indisponible"); }
  }
  return <div className="quiz-question-reference">
    <span>Identifiant <code>{id}</code>{revision != null && <> · v{revision}</>}</span>
    <button type="button" className="secondary icon-toggle" title="Copier l’identifiant" aria-label="Copier l’identifiant de la question" onClick={copy}><Copy size={15}/></button>
    {notice && <small role="status">{notice}</small>}
  </div>;
}
