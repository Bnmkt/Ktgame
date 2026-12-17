import test from "node:test";
import assert from "node:assert/strict";
import { createQuizStore } from "../src/quiz/store.js";
import { normalizeQuizQuestion } from "../src/quiz/questions.js";
import { quizQuestionReserve } from "../src/quiz/ambiences.js";
import { quizQuestionCount } from "../../client/src/features/quiz/room-setup.js";

const source = {format:"boolean",status:"published",prompt:"La Terre est ronde",difficulty:"easy",points:10,solution:{value:true},explanation:"Un globe",source:"Fixture",verifiedAt:"2026-12-17"};
test("multiple nested categories persist as one versioned question and never duplicate the draw or coverage",()=>{
  const store=createQuizStore(":memory:");
  try {
    const root=store.saveCategory({name:"Sciences"},"a"), child=store.saveCategory({name:"Géographie",parentId:root.id},"a"), deep=store.saveCategory({name:"Planètes",parentId:child.id},"a"), other=store.saveCategory({name:"Astronomie",parentId:root.id},"a");
    const row=store.saveQuestion({...source,categoryId:root.id,subcategoryIds:[deep.id,other.id]},"a");
    assert.deepEqual(store.questionVersion(row.id,1).subcategoryIds,[deep.id,other.id]);
    for (const themes of [[root.id],[deep.id],[other.id],[root.id,deep.id,other.id]]) {
      const reserve=quizQuestionReserve([row],store.categories(),{formats:["boolean"],themes});
      assert.equal(reserve.length,1);assert.equal(reserve[0].rootId,root.id);
      assert.equal(quizQuestionCount({coverage:[{categoryId:root.id,subcategoryIds:[deep.id,other.id],format:"boolean",count:1}]},["boolean"],themes),1);
    }
    const updated=store.saveQuestion({...row,subcategoryIds:[other.id]},"a",row.id);
    assert.equal(updated.revision,2);assert.deepEqual(store.questionVersion(row.id,1).subcategoryIds,[deep.id,other.id]);
    // Any node can be the primary category, including an existing child.
    assert.equal(store.saveQuestion({...source,categoryId:child.id,subcategoryIds:[deep.id]},"a").categoryId,child.id);
    store.saveCategory({enabled:false},"a",other.id);
    assert.equal(quizQuestionReserve([updated],store.categories(),{formats:["boolean"],themes:[other.id]}).length,0);
  } finally {store.close();}
});
test("invalid category memberships are rejected without changing stored questions",()=>{
  const store=createQuizStore(":memory:");
  try {
    const root=store.saveCategory({name:"A"},"a"), unrelated=store.saveCategory({name:"B"},"a"), child=store.saveCategory({name:"C",parentId:root.id,enabled:false},"a");
    for (const subcategoryIds of [[unrelated.id],["missing"],[child.id],[root.id],[unrelated.id,unrelated.id],"wrong",[null]]) assert.throws(()=>store.saveQuestion({...source,categoryId:root.id,subcategoryIds},"a"),{status:400});
    assert.equal(store.questions().length,0);
    const legacy=normalizeQuizQuestion({...source,categoryId:root.id},null,"a");assert.deepEqual(legacy.subcategoryIds,[]);
    assert.equal(quizQuestionCount({coverage:[{categoryId:root.id,subcategoryIds:[child.id],format:"qcm",count:3,freeCompatibleCount:2}]},["free"],[root.id,child.id]),2);
  } finally {store.close();}
});
