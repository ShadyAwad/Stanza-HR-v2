import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

export async function recordCanvasProbe(page:any,variant:'original'|'stable',zoom:number,theme:string){
 const style=await page.addStyleTag({content:variant==='original'?[
  '.composer-canvas-dots{display:none!important}',
  '.composer .composer-panel{background:radial-gradient(ellipse at 85% 18%,color-mix(in srgb,var(--stanza-accent) 28%,transparent),transparent 55%),radial-gradient(circle,color-mix(in srgb,var(--stanza-text-primary) 13%,transparent) 1px,transparent 1.2px) 0 0/18px 18px,var(--stanza-page-bg)!important}',
  '.composer-grid[data-editing]{background-image:radial-gradient(circle,var(--stanza-border-default) 1px,transparent 1px)!important;background-size:calc((100% + 12px)/12) 64px!important}',
 ].join(''):'/* stabilized canvas */'});
 const session=await page.context().newCDPSession(page);
 const frames:Array<{data:string;time:number}>=[];
 const onFrame=(event:any)=>{
  frames.push({data:event.data,time:event.metadata.timestamp});
  if(frames.length>120)frames.shift();
  void session.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
 };
 const prefix=path.join(os.tmpdir(),'stanza-pattern-'+variant+'-'+theme+'-'+zoom);
 await session.send('Tracing.start',{categories:'devtools.timeline,cc,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame',transferMode:'ReturnAsStream'});
 session.on('Page.screencastFrame',onFrame);
 await session.send('Page.startScreencast',{format:'png',everyNthFrame:2});
 const card=page.locator('.composer [data-widget-kind=container]').first();
 const grip=card.locator(':scope > header .composer-drag');
 await grip.scrollIntoViewIfNeeded();
 const g=await grip.boundingBox();
 await page.mouse.move(g.x+g.width/2,g.y+g.height/2);
 await page.mouse.down();
 await page.mouse.move(g.x+g.width/2,g.y+g.height/2+80,{steps:24});
 await session.send('Page.captureScreenshot',{format:'png'}).then((r:any)=>fs.writeFileSync(prefix+'-drag.png',Buffer.from(r.data,'base64')));
 await page.mouse.move(g.x+g.width/2,g.y+g.height/2,{steps:24});
 await page.mouse.up();
 const resize=card.locator(':scope > footer .composer-resize');
 await resize.scrollIntoViewIfNeeded();
 const r=await resize.boundingBox();
 await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();
 await page.mouse.move(r.x+r.width/2-90,r.y+r.height/2-64,{steps:24});
 await session.send('Page.captureScreenshot',{format:'png'}).then((r:any)=>fs.writeFileSync(prefix+'-resize.png',Buffer.from(r.data,'base64')));
 await page.mouse.move(r.x+r.width/2,r.y+r.height/2,{steps:24});await page.mouse.up();
 for(const top of [300,340,380,420,460,500,540,580,620,580,540,500,460,420,380,340,300]){
  await page.evaluate(top=>document.querySelectorAll('*').forEach(el=>{if(!el.closest('dialog')&&['auto','scroll'].includes(getComputedStyle(el).overflowY))el.scrollTop=top;}),top);
  await page.waitForTimeout(40);
 }
 await session.send('Page.stopScreencast');session.off('Page.screencastFrame',onFrame);
 const done=new Promise<any>(resolve=>session.once('Tracing.tracingComplete',resolve));
 await session.send('Tracing.end');const trace=await done;
 let json='';
 while(true){const part=await session.send('IO.read',{handle:trace.stream,size:1048576});json+=part.base64Encoded?Buffer.from(part.data,'base64').toString():part.data;if(part.eof)break;}
 await session.send('IO.close',{handle:trace.stream});
 fs.writeFileSync(prefix+'.json',json);
 const events=JSON.parse(json).traceEvents;
 console.log('CANVAS TRACE',variant,theme,zoom,Object.fromEntries(['Paint','RasterTask','UpdateLayerTree'].map(name=>[name,events.filter((event:any)=>event.name===name).length])));
 if(frames.length){
  const selected=frames.filter((_,index)=>index%Math.max(1,Math.floor(frames.length/24))===0).slice(0,24);
  const decoded=await Promise.all(selected.map(frame=>sharp(Buffer.from(frame.data,'base64')).ensureAlpha().raw().toBuffer({resolveWithObject:true})));
  const {width,height}=decoded[0].info;
  if(decoded.every(frame=>frame.info.width===width&&frame.info.height===height)){
   await sharp(Buffer.concat(decoded.map(frame=>frame.data)),{raw:{width,height:height*decoded.length,channels:4,pageHeight:height}})
    .webp({loop:0,delay:selected.map((frame,index)=>Math.max(40,Math.min(500,Math.round(((selected[index+1]?.time??frame.time+.1)-frame.time)*1000))))}).toFile(prefix+'.webp');
  }
 }
 console.log('CANVAS STYLE',variant,await page.locator('.composer-panel').evaluate((el:HTMLElement)=>({transform:getComputedStyle(el).transform,background:getComputedStyle(el).backgroundImage,grid:getComputedStyle(el.querySelector('.composer-grid')!).backgroundImage,dpr:devicePixelRatio})));
 await session.detach();await style.evaluate((el:HTMLElement)=>el.remove());
}
