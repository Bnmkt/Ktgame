import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createMediaLibrary, registerMediaRoutes, validateMediaCapacitySettings } from '../src/services/media-library.js';
import { registerQuizRoutes } from '../src/quiz/routes.js';
import { createQuizStore } from '../src/quiz/store.js';

const mb=1024*1024;
const gif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7','base64');
const png=await fs.readFile(new URL('../../client/public/pwa/icon-192.png',import.meta.url));
async function fixture(t,bytes,options={}){
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ktga-media-capacity-'));
  t.after(()=>fs.rm(directory,{recursive:true,force:true}));
  if(bytes)await fs.writeFile(path.join(directory,'catalog.json'),JSON.stringify([{id:'a'.repeat(64)+'.png',mime:'image/png',bytes,tags:[],archived:true}]));
  return {directory,store:await createMediaLibrary(directory,options)};
}
test('existing 200 MB catalogues accept PNG and GIF with the expanded default capacity and preserve animations',async t=>{
  const {store,directory}=await fixture(t,200*mb);
  const images=await Promise.all([store.save(png,'image/png','PNG','admin'),store.save(gif,'image/gif','GIF','admin')]);
  assert.equal(store.usage().maxBytes,2048*mb);assert(store.usage().usedBytes>200*mb);
  assert.deepEqual(await fs.readFile(store.target(images[1].id)),gif);
  const reopened=await createMediaLibrary(directory);assert.equal(reopened.list().length,2);
  assert.equal(reopened.usage().usedBytes,store.usage().usedBytes);
});
test('capacity includes archives, serializes simultaneous uploads and permits duplicates even at capacity',async t=>{
  const {store,directory}=await fixture(t,mb-gif.length,{storageMaxMb:1});
  const results=await Promise.allSettled([store.save(gif,'image/gif','GIF','admin'),store.save(png,'image/png','PNG','admin')]);
  assert.equal(results[0].status,'fulfilled');assert.equal(results[1].reason.code,'MEDIA_STORAGE_FULL');assert.equal(results[1].reason.status,409);
  assert.equal(store.usage().usedBytes,mb);assert.match(results[1].reason.message,/1\.00 \/ 1 Mo/);
  await store.update(results[0].value.id,{archived:true});
  assert.equal((await store.save(gif,'image/gif','GIF','admin')).id,results[0].value.id);
  assert.equal(store.usage().files,2);assert.equal((await fs.readdir(directory)).filter(name=>name.endsWith('.png')).length,0);
});
test('file count and disk reserve give distinct errors and failed saves do not poison the write queue',async t=>{
  let free=0;const {store}=await fixture(t,0,{maxFiles:1,availableBytes:async()=>free});
  await assert.rejects(store.save(gif,'image/gif','GIF','admin'),{code:'MEDIA_DISK_FULL',status:507});
  assert.equal(store.usage().files,0);free=1024*mb;
  await store.save(gif,'image/gif','GIF','admin');
  await assert.rejects(store.save(png,'image/png','PNG','admin'),{code:'MEDIA_FILE_LIMIT',status:409});
  assert.equal(store.usage().files,1);
});
test('shared and Quiz upload routes report quota and PNG/GIF validation errors without generic 500 responses',async t=>{
  const {directory}=await fixture(t,2048*mb);
  const app=express(),auth=(req,_res,next)=>{req.auth={id:'admin'};next();};
  const media=await registerMediaRoutes({app,auth,directory,requireBackOffice:(_req,_res,next)=>next()});
  const quiz=createQuizStore(':memory:');t.after(()=>quiz.close());
  registerQuizRoutes({app,auth,store:quiz,getUser:()=>({id:'admin',admin:true}),mediaLibrary:media});
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  for(const endpoint of ['/api/admin/media','/api/quiz/admin/media']){
    for(const [mime,body] of [['image/png',png],['image/gif',gif]]){
      const res=await fetch(`http://127.0.0.1:${server.address().port}${endpoint}`,{method:'POST',headers:{'Content-Type':mime},body});
      assert.equal(res.status,409);assert.equal((await res.json()).code,'MEDIA_STORAGE_FULL');
    }
    const invalid=await fetch(`http://127.0.0.1:${server.address().port}${endpoint}`,{method:'POST',headers:{'Content-Type':'image/png'},body:'invalid'});
    assert.equal(invalid.status,400);assert.equal((await invalid.json()).code,'MEDIA_IMAGE_INVALID');
  }
});

test('capacity settings validate strict integer values and take effect on an open library',async t=>{
  for(const key of ['mediaStorageMaxMb','mediaMaxFiles'])for(const value of [0,-1,1.5,'10',null,Infinity,10000000])assert.throws(()=>validateMediaCapacitySettings({[key]:value}));
  validateMediaCapacitySettings({mediaStorageMaxMb:2048,mediaMaxFiles:10000});
  let settings={mediaStorageMaxMb:1,mediaMaxFiles:1};const {store}=await fixture(t,0,{capacityLimits:()=>settings});
  await store.save(gif,'image/gif','GIF','admin');
  await assert.rejects(store.save(png,'image/png','PNG','admin'),{code:'MEDIA_FILE_LIMIT'});
  settings={mediaStorageMaxMb:2,mediaMaxFiles:2};await store.save(png,'image/png','PNG','admin');
  assert.equal(store.usage().maxBytes,2*mb);assert.equal(store.usage().files,2);
  settings={mediaStorageMaxMb:1,mediaMaxFiles:1};assert.equal(store.list().length,2);
  assert.equal((await store.save(gif,'image/gif','GIF','admin')).mime,'image/gif');
});
