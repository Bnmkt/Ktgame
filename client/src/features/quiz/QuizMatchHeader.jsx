import { QuizQuestionReference } from "./QuizQuestionReference.jsx";
import { useState } from "react";
import { Compass, Volume2, VolumeX, Settings, Copy, Maximize, LogOut, MoreHorizontal } from "lucide-react";
import { Mascot } from "../../components/mascots/Mascot.jsx";
import { Dialog } from "../../components/common/Dialog.jsx";
import { LanguagePicker } from "../../locales/LocaleProvider.jsx";
import { useResourceStatus } from "../../pwa/ResourcePreparation.jsx";

export default function QuizMatchHeader({ user, onNavigate, match }) {
  const [menu, setMenu] = useState(false);
  const resources = useResourceStatus();
  const { room, connected, question, muted, toggleSound, settings, invite, fullscreen, leave, spectator } = match;
  return <header className="quiz-match-header" aria-label="Commandes de la partie KT Quiz">
    <div className="quiz-match-brand"><button type="button" className="secondary" title="Changer d’univers" aria-label="Changer d’univers" onClick={() => onNavigate("universes")}><Compass size={21}/></button><Mascot character="milo" size="small"/><strong>KT Quiz</strong></div>
    <div className="quiz-match-position">{room ? <><span>Manche <b>{Math.min(room.round, room.options.rounds)} / {room.options.rounds}</b></span><span>Question <b>{Math.min(room.questionInRound ?? 1, room.questionsInRound ?? room.options.totalQuestions)} / {room.questionsInRound ?? room.options.totalQuestions}</b></span></> : <span>Connexion au plateau…</span>}</div>
    <div className="quiz-match-controls"><span className="quiz-match-connection" data-quiz-connected={connected} role="status" aria-label={connected ? "Connecté" : "Connexion interrompue"} title={connected ? "Connecté" : "Connexion interrompue"}/>
      <button type="button" className="secondary" aria-label={muted ? "Activer le son" : "Couper le son"} title={muted ? "Activer le son" : "Couper le son"} aria-pressed={muted} onClick={toggleSound}>{muted ? <VolumeX size={21}/> : <Volume2 size={21}/>}</button>
      <button type="button" className="secondary" aria-label="Son et mise en scène" title="Son et mise en scène" onClick={settings}><Settings size={21}/></button>
      {!spectator && room && !room.me?.abandoned && <button type="button" className="secondary" aria-label="Inviter" title="Inviter" onClick={invite}><Copy size={20}/></button>}
      <button type="button" className="secondary" aria-label="Plein écran" title="Plein écran" onClick={fullscreen}><Maximize size={20}/></button>
      <button type="button" className="secondary" aria-label="Menu Quiz" title="Menu Quiz" onClick={() => setMenu(true)}><MoreHorizontal size={21}/></button>
      <button type="button" className="secondary" aria-label="Quitter la partie" title="Quitter la partie" onClick={leave}><LogOut size={21}/></button>
    </div>
    {menu && <Dialog title="Menu Quiz" onClose={() => setMenu(false)}><nav className="quiz-match-menu">{[["quiz", "Accueil Quiz"], ["quiz-profile", "Profil"], ["quiz-shop", "Boutique"], ["quiz-leaderboard", "Classement Quiz"], ...(user.admin ? [["quiz-admin", "Administration Quiz"]] : [])].map(([view, label]) => <button key={view} type="button" onClick={() => { setMenu(false); onNavigate(view); }}>{label}</button>)}</nav><LanguagePicker/>{resources?.failed && <p>Certaines ressources seront chargées à leur ouverture. <button type="button" onClick={resources.retry}>Réessayer le chargement</button></p>}{question && <details><summary>Signalement et référence de la question</summary><QuizQuestionReference id={question.id} revision={question.revision}/><p>Le signalement détaillé est disponible dans le récapitulatif de fin de partie.</p></details>}</Dialog>}
  </header>;
}
