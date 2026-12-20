import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createQuizStore } from "../src/quiz/store.js";
import { registerQuizRoutes } from "../src/quiz/routes.js";
import { createQuizPlayer } from "../src/quiz/match.js";

test("Quiz avatar catalogue and public identity preserve account data and career, enforce permissions and revisions", async () => {
  const store = createQuizStore(":memory:"), app = express(); app.use(express.json());
  const users = { admin: { id: "admin", admin: true }, player: { id: "player", pseudo: "Joueur", email: "private@example.test", profile: { birthDate: "1990-01-01" }, cosmetics: { equipped: { icon: "cat" } } }, guest: { id: "guest", guest: true } };
  const before = structuredClone(users.player), mediaId = "a".repeat(64) + ".webp";
  registerQuizRoutes({ app, store, auth: (req,res,next) => { if (!users[req.get("Authorization")]) return res.sendStatus(401); req.auth={id:req.get("Authorization")}; next(); }, getUser: id => users[id], mediaLibrary: { list: () => [], get: id => id===mediaId ? { id, archived:false } : null } });
  const server = app.listen(0,"127.0.0.1"); await new Promise(resolve => server.once("listening",resolve));
  async function call(user,route,method="GET",body) { const result=await fetch(`http://127.0.0.1:${server.address().port}/api/quiz${route}`,{method,headers:{Authorization:user,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});const text=await result.text();return {status:result.status,data:result.headers.get("content-type")?.includes("json")?JSON.parse(text):text}; }
  try {
    assert.equal((await call("player","/admin/avatars")).status,403);
    assert.equal((await call("guest","/identity","PATCH",{avatarId:"builtin-milo"})).status,403);
    const catalogue=(await call("admin","/admin/avatars")).data;
    catalogue.items.push({id:"new-avatar",name:"Étoile",mediaId,enabled:true});
    const saved=await call("admin","/admin/avatars","PUT",catalogue);assert.equal(saved.status,200);
    assert.equal((await call("admin","/admin/avatars","PUT",catalogue)).status,409);
    assert.equal((await call("player","/identity","PATCH",{xp:999,avatarId:"new-avatar"})).status,400);
    assert.equal((await call("player","/identity","PATCH",{avatarId:"missing"})).status,409);
    const identity=(await call("player","/identity","PATCH",{avatarId:"new-avatar",displayName:"Luna Quiz",bio:"Amatrice de sciences"})).data;
    assert.equal(identity.avatar.mediaId,mediaId);assert.equal(identity.displayName,"Luna Quiz");
    const projection=createQuizPlayer({...users.player,quizIdentity:identity});assert.equal(projection.avatar.id,"new-avatar");assert.equal(projection.pseudo,"Luna Quiz");
    for (const key of ["email","birthDate","password","profile"]) { assert.equal(identity[key],undefined); assert.equal(projection[key],undefined); }
    assert.deepEqual(users.player,before);assert.equal(store.profile("player").xp,0);
    saved.data.items.find(row=>row.id==="new-avatar").enabled=false;
    assert.equal((await call("admin","/admin/avatars","PUT",saved.data)).status,200);
    assert.notEqual((await call("player","/identity")).data.avatar.id,"new-avatar");
    const current=(await call("admin","/admin/avatars")).data;current.items[0].mediaId="b".repeat(64)+".png";
    assert.equal((await call("admin","/admin/avatars","PUT",current)).status,400);
  } finally { await new Promise(resolve=>server.close(resolve));store.close(); }
});


test("avatar conditions combine real category XP and independent roles, and revoked eligibility falls back safely", () => {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"quiz-avatar-rules-"));
  const filename=path.join(directory,"quiz.sqlite"),store=createQuizStore(filename);
  const db=new DatabaseSync(filename), user={id:"player",pseudo:"Player",active:true,editor:true};
  try {
    const category=store.saveCategory({name:"Sciences"},"admin"), other=store.saveCategory({name:"Musique"},"admin");
    const catalogue=store.avatarCatalogue();
    catalogue.items[1].conditions={categoryXp:[{categoryId:category.id,minXp:500}],ktgaRoles:["admin","editor"],quizRoles:["creator","moderator"]};
    store.saveAvatarCatalogue(catalogue,"admin",()=>true);
    const availability=()=>store.availableQuizAvatars(user).find(row=>row.id==="builtin-midnight");
    const xp=value=>db.prepare("INSERT INTO quiz_profiles VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data").run(user.id,JSON.stringify({xp:10000,themes:{[category.id]:value,[other.id]:10000}}));
    xp(499);store.setRoles(user.id,["creator"],"admin");
    assert.equal(availability().unlocked,false);
    assert.throws(()=>store.saveQuizIdentity(user,{avatarId:"builtin-midnight"}),{status:403});
    xp(500);assert.equal(availability().unlocked,true);
    assert.equal(store.saveQuizIdentity(user,{avatarId:"builtin-midnight"}).avatar.id,"builtin-midnight");
    store.setRoles(user.id,[],"admin");assert.equal(availability().unlocked,false);
    assert.equal(store.quizIdentity(user).avatar.id,"builtin-milo");
    user.admin=true;assert.equal(availability().unlocked,false,"KTGA admin does not forge a Quiz role");
    store.setRoles(user.id,["moderator"],"admin");assert.equal(availability().unlocked,true);
    user.admin=false;user.editor=false;assert.equal(availability().unlocked,false);
    assert.throws(()=>store.saveQuizIdentity(user,{avatarId:"builtin-midnight",roles:["creator"]}),{status:400});
    for (const conditions of [
      {categoryXp:[{categoryId:category.id,minXp:-1}]},
      {categoryXp:[{categoryId:"missing",minXp:10}]},
      {categoryXp:[{categoryId:category.id,minXp:1.5}]},
      {ktgaRoles:["moderator"]}, {quizRoles:["owner"]}, {unknown:true}
    ]) {
      const current=store.avatarCatalogue();current.items[1].conditions=conditions;
      assert.throws(()=>store.saveAvatarCatalogue(current,"admin",()=>true),{status:400});
    }
    const restricted=store.avatarCatalogue();for(const avatar of restricted.items)avatar.conditions={ktgaRoles:["admin"]};
    assert.throws(()=>store.saveAvatarCatalogue(restricted,"admin",()=>true),{status:400});
  } finally {db.close();store.close();fs.rmSync(directory,{recursive:true,force:true});}
});

test("Quiz preferences validate formats and share the live public KTGA biography only",()=>{
 const store=createQuizStore(":memory:"),user={id:"p",pseudo:"P",profile:{bio:"KTGA bio",birthDate:"1990-01-01"}};
 try {
  const identity=store.saveQuizIdentity(user,{favoriteTopics:"Sciences",favoriteFormats:["visual","pinpoint"]});
  assert.equal(identity.sharedBio,"KTGA bio");assert.equal(identity.favoriteTopics,"Sciences");assert.deepEqual(identity.favoriteFormats,["visual","pinpoint"]);assert.equal(identity.birthDate,undefined);
  user.profile.bio="Updated elsewhere";assert.equal(store.quizIdentity(user).sharedBio,"Updated elsewhere");
  for(const favoriteFormats of [["unknown"],["visual","visual"],"visual",null])assert.throws(()=>store.saveQuizIdentity(user,{favoriteFormats}));
  assert.throws(()=>store.saveQuizIdentity(user,{favoriteTopics:"x".repeat(141)}));
 }finally{store.close();}
});
