import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuizStore } from '../src/quiz/store.js';
test('reaction catalogue validates media, sounds, conditions and owned-item unlocks with revision protection',()=>{
 const store=createQuizStore(':memory:');
 try{
  const user={id:'player',active:true};assert.equal(store.reactionsFor(user).filter(row=>row.unlocked).length,16);
  let draft=store.reactionCatalogue();draft.items[0].mediaId='bad';assert.throws(()=>store.saveReactions(draft,'admin',()=>true),{status:400});
  draft=store.reactionCatalogue();draft.items[0].soundId='missing';assert.throws(()=>store.saveReactions(draft,'admin',()=>true),{status:400});
  draft=store.reactionCatalogue();draft.items[0].conditions={quizRoles:['administrator']};const saved=store.saveReactions(draft,'admin',()=>true);assert.equal(saved.revision,1);assert.equal(store.reactionsFor(user)[0].unlocked,false);
  assert.throws(()=>store.saveReactions(draft,'admin',()=>true),{status:409});
  const shop=store.shopCatalogue();store.saveShopCatalogue({...shop,items:[{id:'unlock',type:'title',name:'Accès',title:'Accès',price:0,enabled:true,conditions:{}}]},'admin',()=>true);
  draft=store.reactionCatalogue();draft.items[1].requiredItemId='unlock';store.saveReactions(draft,'admin',()=>true);
  assert.equal(store.reactionsFor(user)[1].unlocked,false);assert.equal(store.reactionsFor({...user,quizCosmetics:{owned:[{id:'unlock',type:'title'}],equipped:{}}})[1].unlocked,true);
 }finally{store.close();}
});
