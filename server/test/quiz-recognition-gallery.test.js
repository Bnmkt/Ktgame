import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuizQuestion, publicQuizQuestion } from '../src/quiz/questions.js';
import { quizLocationFalloffShape, quizLocationAccuracy, quizRecognitionMedia } from '../../client/src/features/quiz/quiz-location.js';
const image=letter=>letter.repeat(64)+'.png';
test('recognition galleries survive revisions and public views without leaking the solution',()=>{
  const question=normalizeQuizQuestion({format:'visual',answerMode:'free',mediaId:image('a'),recognitionMediaIds:[image('b'),image('c')],solution:{reference:'Private title'}},null,'author');
  const next=normalizeQuizQuestion({prompt:'A panorama'},question,'author');
  assert.deepEqual(quizRecognitionMedia(next),[image('a'),image('b'),image('c')]);
  assert.equal(publicQuizQuestion(next).solution,undefined);
  assert.deepEqual(publicQuizQuestion(next).recognitionMediaIds,[image('b'),image('c')]);
  assert.throws(()=>normalizeQuizQuestion({recognitionMediaIds:[image('a')]},question,'author'));
  assert.throws(()=>normalizeQuizQuestion({recognitionMediaIds:[image('b'),image('b')]},question,'author'));
  assert.throws(()=>normalizeQuizQuestion({recognitionMediaIds:['../../private']},question,'author'));
  assert.throws(()=>normalizeQuizQuestion({recognitionMediaIds:Array.from({length:6},(_,i)=>image(String(i)))},question,'author'));
  assert.deepEqual(normalizeQuizQuestion({recognitionMediaIds:[]},question,'author').recognitionMediaIds,[]);
});
test('editor falloff shapes match the scoring distance on panoramas and portraits',()=>{
  for(const aspect of [4,.25,1]){
    const scale={x:Math.min(1,aspect),y:Math.min(1,1/aspect)};
    for(const region of [{type:'rectangle',x:.4,y:.4,width:.1,height:.1},{type:'circle',x:.5,y:.5,radius:.02},{type:'polygon',points:[{x:.4,y:.4},{x:.5,y:.4},{x:.5,y:.5},{x:.4,y:.5}]}]){
      const solution={aspect,falloff:.02,region},shape=quizLocationFalloffShape(solution);assert(shape);
      const edge=region.type==='circle'?.5+region.radius/scale.x:.5;
      assert(Math.abs(quizLocationAccuracy(solution,{x:edge+.01/scale.x,y:.45+(region.type==='circle'?.05:0)})-.5)<1e-8);
      assert(quizLocationAccuracy(solution,{x:edge+.02/scale.x,y:.45+(region.type==='circle'?.05:0)})<1e-8);
      if(region.type==='polygon'){assert.equal(shape.attributes.strokeWidth,.04);assert.equal(shape.attributes.strokeLinejoin,'round');}
      if(region.type==='rectangle'){assert.equal(shape.attributes.rx,.02);assert.equal(shape.attributes.width,.1*scale.x+.04);}
      if(region.type==='circle')assert.equal(shape.attributes.r,.04);
    }
  }
  assert.equal(quizLocationFalloffShape({region:null}),null);
});
