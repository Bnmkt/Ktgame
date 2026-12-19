import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {zipSync} from 'fflate';
import {registerMediaRoutes} from '../../server/src/services/media-library.js';
import {createMinigamesBlocker} from './helpers/minigames-blocker.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const external=createRequire(path.join(process.env.KTGA_BROWSER_TOOLS,'package.json'));
const {chromium}=external('playwright'),{PlaywrightBlocker}=external('@ghostery/adblocker-playwright');
const express=createRequire(new URL('../../server/package.json',import.meta.url))('express');
const {createServer}=await import(pathToFileURL(path.join(root,'node_modules/vite/dist/node/index.js')));
const directory=await fs.mkdtemp(path.join(os.tmpdir(),'ktga-media-capacity-browser-'));
const output=path.join(root,'../docs/previews/media-capacity',String(Date.now()));await fs.mkdir(output,{recursive:true});
let browser,vite,server,posts=0,blocked=false;
try{
  await fs.writeFile(path.join(directory,'catalog.json'),JSON.stringify([{id:'a'.repeat(64)+'.png',mime:'image/png',bytes:200*1024*1024,archived:true,tags:[]}]));
  const app=express();app.use(express.json());
  app.use('/api/admin/media',(req,res,next)=>{if(req.method==='POST'){posts++;if(blocked)return res.status(409).json({code:'MEDIA_STORAGE_FULL',error:'Capacité de la médiathèque atteinte : quota de recette.'});}next();});
  const store=await registerMediaRoutes({app,directory,auth:(req,_res,next)=>{req.auth={id:'fixture'};req.backOfficeUser={admin:true};next();},requireBackOffice:(_req,_res,next)=>next()});
  app.get('/api/locales/:locale',(_req,res)=>res.json({messages:{}}));
  server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));const apiOrigin=`http://127.0.0.1:${server.address().port}`;
  process.env.VITE_API_URL='';process.env.VITE_BASE_PATH='/';
  vite=await createServer({root,server:{host:'127.0.0.1',port:0},logLevel:'error'});await vite.listen();const origin=`http://127.0.0.1:${vite.httpServer.address().port}`;
  browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));await(await createMinigamesBlocker(PlaywrightBlocker)).enableBlockingInPage(page);
  await page.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'content-type,authorization'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const result=await fetch(apiOrigin+url.pathname+url.search,{method:req.method(),headers:{'Content-Type':req.headers()['content-type']||'application/json'},...(req.postDataBuffer()?{body:req.postDataBuffer()}:{})});
    await route.fulfill({status:result.status,headers,contentType:result.headers.get('content-type')||'application/json',body:Buffer.from(await result.arrayBuffer())});
  });
  page.setDefaultTimeout(15000);await page.goto(origin+'/test/fixtures/media-archive.html',{waitUntil:'domcontentloaded',timeout:60000});
  const png=Buffer.from(await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=800;canvas.height=600;const context=canvas.getContext('2d');context.fillStyle='rgba(40,100,200,.5)';context.fillRect(0,0,800,600);return canvas.toDataURL('image/png').split(',')[1];}),'base64');
  const gif=Buffer.from('47494638396101000100800000000000ffffff21ff0b4e45545343415045322e30030100000021f904000a0000002c000000000100010000020244010021f904000a0000002c00000000010001000002024c01003b','hex');
  const archive=Buffer.from(zipSync({'transparent.png':png,'animation.gif':gif}));
  await page.getByRole('button',{name:'Importer un ZIP',exact:true}).click();
  let dialog=page.getByRole('dialog',{name:'Importer des images depuis un ZIP',exact:true});await dialog.getByRole('button',{name:'Choisir une archive ZIP',exact:true}).waitFor();
  await page.waitForFunction(()=>!document.querySelector('.media-archive-toolbar button').disabled);
  await dialog.locator('input[type=file]').setInputFiles({name:'images.zip',mimeType:'application/zip',buffer:archive});await dialog.locator('.media-archive-item').nth(1).waitFor();
  blocked=true;const start=posts;await dialog.getByRole('button',{name:'Importer 2 image(s)',exact:true}).click();await dialog.getByRole('button',{name:'Importer 2 image(s)',exact:true}).waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('.media-archive-actions button:last-child').disabled);
  assert.equal(posts-start,1,'stop the batch after capacity rejection');assert.equal(await dialog.locator('.media-archive-success').count(),0);
  blocked=false;await dialog.getByRole('button',{name:'Importer 2 image(s)',exact:true}).click();await dialog.getByRole('button',{name:'Terminer',exact:true}).waitFor();
  assert.equal(store.list().length,2);assert(store.usage().usedBytes>200*1024*1024);assert.deepEqual(await fs.readFile(store.target(store.list().find(row=>row.mime==='image/gif').id)),gif);
  await dialog.getByRole('button',{name:'Terminer',exact:true}).click();
  for(const [name,mimeType,buffer] of [['image.png','image/png',png],['image.gif','image/gif',gif]]){
    await page.getByRole('button',{name:'Importer une image',exact:true}).click();dialog=page.getByRole('dialog',{name:'Image · Médiathèque',exact:true});
    await page.waitForFunction(()=>!document.querySelector('.game-art-file').disabled);await dialog.locator('input[type=file]').setInputFiles({name,mimeType,buffer});
    await dialog.getByRole('img',{name:'Image à recadrer',exact:true}).waitFor();
    const action=dialog.getByRole('button',{name:mimeType==='image/gif'?'Importer le GIF animé':'Appliquer le recadrage',exact:true});
    if(mimeType==='image/png'){await dialog.getByLabel('Largeur',{exact:true}).fill('400');await dialog.getByLabel('Hauteur',{exact:true}).fill('300');}
    for(const width of [1366,390]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,`${name}-${width}.png`)});}
    await action.click();await dialog.waitFor({state:'hidden'});
  }
  const edited=store.list().find(row=>row.mime==='image/png'&&row.width===400);assert(edited);assert.equal(edited.height,300);
  assert.equal(store.list().filter(row=>row.mime==='image/gif').length,1,'deduplicate animated source without flattening');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,blocker:'Ghostery',overLegacyCapacity:true,pngAndGifZip:true,pngCrop:true,gifPreserved:true,quotaStopsBatch:true,retry:true,viewports:2,errors,output}));
}catch(error){
  const page=browser?.contexts()[0]?.pages()[0];if(page){console.error((await page.locator('body').innerText()).slice(-4000));await page.screenshot({path:path.join(output,'failure.png'),fullPage:true});}throw error;
}finally{
  await browser?.close();await vite?.close();if(server)await new Promise(resolve=>server.close(resolve));
  assert.equal(path.dirname(directory),os.tmpdir());assert(path.basename(directory).startsWith('ktga-media-capacity-browser-'));await fs.rm(directory,{recursive:true,force:true});
}
