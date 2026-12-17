import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createQuizStore } from "../src/quiz/store.js";
import { registerQuizRoutes } from "../src/quiz/routes.js";
import { createQuizPlayer } from "../src/quiz/match.js";

test("Quiz shop authorizes purchases, preserves Casino cosmetics, charges once, and projects only public equipment", async () => {
  const store=createQuizStore(":memory:"), app=express(); app.use(express.json());
  const users={admin:{id:"admin",admin:true,tokens:1000},player:{id:"player",pseudo:"Player",tokens:100,cosmetics:{equipped:{icon:"casino"}}},guest:{id:"guest",guest:true,tokens:1000},restricted:{id:"restricted",tokens:1000}}, debits=[];
  registerQuizRoutes({app,store,auth:(req,res,next)=>{if(!users[req.get("Authorization")])return res.sendStatus(401);req.auth={id:req.get("Authorization")};next();},getUser:id=>users[id],shopAccess:user=>user.id!=="restricted",mediaLibrary:{list:()=>[],get:()=>null},mutateQuizUser:(id,work)=>{const copy=structuredClone(users[id]);const pending=[];const result=work(copy,(amount,item)=>{copy.tokens-=amount;pending.push(item);});users[id]=copy;debits.push(...pending);return result;}});
  const server=app.listen(0,"127.0.0.1");await new Promise(resolve=>server.once("listening",resolve));
  async function call(user,route,method="GET",body){const result=await fetch(`http://127.0.0.1:${server.address().port}/api/quiz${route}`,{method,headers:{Authorization:user,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});const text=await result.text();return {status:result.status,data:result.headers.get("content-type")?.includes("json")?JSON.parse(text):text};}
  try{
    assert.equal((await call("player","/admin/shop")).status,403);assert.equal((await call("guest","/shop")).status,403);assert.equal((await call("restricted","/shop")).status,403);
    const items=[{id:"plate",type:"nameplate",name:"Étoile",price:40,enabled:true},{id:"title",type:"title",name:"Champion",title:"Champion Quiz",price:20,enabled:true},{id:"avatar",type:"avatar",name:"Milo",price:20,enabled:true},{id:"locked",type:"title",name:"Réservé",title:"Éditeur",price:1,enabled:true,conditions:{ktgaRoles:["editor"]}}];
    const saved=await call("admin","/admin/shop","PUT",{revision:0,items});assert.equal(saved.status,200,JSON.stringify(saved.data));
    assert.equal((await call("admin","/admin/shop","PUT",{revision:0,items})).status,409);
    assert.equal((await call("player","/shop/purchase","POST",{itemId:"plate",revision:0})).status,409);
    assert.equal((await call("player","/shop/purchase","POST",{itemId:"locked",revision:1})).status,403);
    assert.equal((await call("player","/shop/equip","POST",{itemId:"plate",type:"nameplate"})).status,403);
    for(const id of ["plate","plate","title","avatar"]){assert.equal((await call("player","/shop/purchase","POST",{itemId:id,revision:1})).status,200);}
    assert.equal(users.player.tokens,20);assert.deepEqual(debits,["plate","title","avatar"]);assert.deepEqual(users.player.cosmetics,{equipped:{icon:"casino"}});
    for(const [type,itemId] of [["nameplate","plate"],["title","title"],["avatar","avatar"]])assert.equal((await call("player","/shop/equip","POST",{type,itemId})).status,200);
    const identity=(await call("player","/identity")).data;assert.equal(identity.title,"Champion Quiz");assert.equal(identity.avatar.id,"shop-avatar");assert.equal(identity.nameplate.id,"plate");assert.equal(identity.nameplate.acquiredAt,undefined);
    const player=createQuizPlayer({...users.player,quizIdentity:identity});assert.equal(player.nameplate.id,"plate");assert.equal(player.title,"Champion Quiz");
    assert.equal((await call("player","/shop/equip","POST",{type:"title",itemId:"plate"})).status,403);
    assert.equal((await call("player","/identity","PATCH",{avatarId:"builtin-midnight"})).status,200);assert.equal((await call("player","/identity")).data.avatar.id,"builtin-midnight");
    await call("admin","/admin/shop","PUT",{revision:1,items:[]});assert.equal((await call("player","/shop")).data.inventory.owned.length,3);assert.equal((await call("player","/identity")).data.nameplate.id,"plate");
    assert.equal((await call("player","/shop/purchase","POST",{itemId:"plate",revision:1})).status,200);assert.equal(users.player.tokens,20);
  }finally{await new Promise(resolve=>server.close(resolve));store.close();}
});

test("sound settings preserve scenery, reject invalid trims and lost updates, and keep snapshots independent",()=>{
 const store=createQuizStore(":memory:");try{
  store.updateSettings({presentation:{preset:"halloween",assets:{background:"/api/media/decor.webp"}}},"admin");
  const original=store.settings().presentation, file=store.savePresentationMedia(Buffer.from("RIFF0000WAVE"),"audio/wav","Test","admin");
  const input={revision:0,assets:{"music-answer":file.url},audio:{"music-answer":{enabled:true,volume:.4,start:1,end:3,loop:true}}};
  const saved=store.saveSounds(input,"admin");assert.equal(saved.audioRevision,1);assert.equal(saved.preset,"halloween");assert.equal(saved.assets.background,"/api/media/decor.webp");assert.equal(original.assets["music-answer"],undefined);
  assert.equal(store.settings().presentation.audioRevision,1);assert.equal(store.soundLibrary()[0].url,file.url);assert.throws(()=>store.saveSounds(input,"admin"),{status:409});
  for(const patch of [{volume:2},{start:5,end:3},{volume:"1"},{enabled:"yes"},{end:-1}])assert.throws(()=>store.saveSounds({...input,revision:1,audio:{"music-answer":{...input.audio["music-answer"],...patch}}},"admin"),{status:400});
  assert.throws(()=>store.saveSounds({...input,revision:1,assets:{"music-answer":"/api/quiz/presentation-media/missing"}},"admin"),{status:400});
  assert.equal(store.settings().presentation.audioRevision,1);assert.equal(store.settings().presentation.audio["music-answer"].volume,.4);
  store.saveSounds({...input,revision:1,audio:{"music-answer":{enabled:false}}},"admin");assert.equal(store.settings().presentation.audioRevision,2);
 }finally{store.close();}
});
