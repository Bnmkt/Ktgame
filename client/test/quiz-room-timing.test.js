import test from 'node:test';
import assert from 'node:assert/strict';
import { quizDurationEstimate,quizRemainingEstimate } from '../src/features/quiz/quiz-room-timing.js';
const configuration={rules:{totalQuestions:10,rounds:2,powersEnabled:false,durations:{qcm:10000,free:20000},correctionMs:1000,hostValidationEstimateMs:30000,themeSelectionMs:5000},options:{totalQuestions:10,rounds:2,formats:['qcm','free'],themeChoice:'vote'}};
test('duration accounts for formats, validation, transitions and optional powers',()=>{
 const short=quizDurationEstimate(configuration,{enabled:false});assert(short.maxMs>short.minMs);
 const show=quizDurationEstimate(configuration,{enabled:true,introMs:5000,questionIntroMs:2000,roundIntroMs:1000,roundResultsMs:3000,suspenseMs:1000,finaleMs:5000});assert(show.minMs>short.minMs);
 const powers=quizDurationEstimate({...configuration,rules:{...configuration.rules,powersEnabled:true,preparationMs:3000,draftMs:10000}});assert(powers.minMs>short.minMs);
});
test('remaining duration decreases with completed questions and stays fixed while paused',()=>{
 const room={configuration,options:configuration.options,status:'playing',completedQuestions:4,session:{phase:'answer',startedAt:1000}};
 const before=quizRemainingEstimate(room,2000),later=quizRemainingEstimate(room,3000);assert(later.maxMs<before.maxMs);
 assert(quizRemainingEstimate({...room,completedQuestions:5},3000).maxMs<later.maxMs);
 assert.deepEqual(quizRemainingEstimate({...room,pause:{startedAt:2000}},9000),before);
 assert.equal(quizRemainingEstimate({...room,status:'finished'},9000).maxMs,0);
});
