import { useState } from "react";
import { api, setToken } from "../../api.js";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { AccountLoginSettings } from "../../components/profile/AccountLoginSettings.jsx";
export default function QuizAccount({user,setUser}) {
  const {t}=useLocale();
  const [form,setForm]=useState({login:user.login??user.email??"",password:""});
  const [saving,setSaving]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState("");
  async function save(kind) {
    if(saving)return;
    setSaving(kind);setError("");setMessage("");
    try {
      if(kind==="email") {
        const result=await api("/api/me/email",{method:"POST",body:JSON.stringify({email:form.login})});
        if(result.token)setToken(result.token);
        if(result.user){setUser(result.user);setForm(current=>({...current,login:result.user.login??current.login}));}
        setMessage("Adresse enregistrée. Un email de vérification vient d’être envoyé.");
      } else {
        const result=await api("/api/me",{method:"PATCH",body:JSON.stringify({password:form.password})});
        if(result.sessionToken)setToken(result.sessionToken);
        setUser(result);setForm(current=>({...current,password:""}));setMessage("Mot de passe mis à jour.");
      }
    } catch(failure){setError(failure.message);} finally {setSaving("");}
  }
  return <section className="quiz-account-settings"><h2>{t("Connexion et sécurité")}</h2>{error&&<p role="alert" className="error">{t(error)}</p>}{message&&<p role="status">{t(message)}</p>}<AccountLoginSettings user={user} form={form} setForm={setForm} saving={saving} onSaveEmail={()=>save("email")} onSavePassword={()=>save("password")} onUser={setUser} onError={setError} onMessage={setMessage}/></section>;
}
