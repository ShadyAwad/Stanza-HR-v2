import {useLayoutEffect,useRef} from 'react';

/** Align the canvas texture to physical pixels without continuous animation work. */
export function CanvasBackground(){
 const ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const layer=ref.current!,owner=layer.parentElement!;
  let frame=0,last='',texture='';
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
  const align=()=>{
   frame=0;
   const rect=owner.getBoundingClientRect();
   const ratio=window.devicePixelRatio||1;
   const computed=getComputedStyle(owner);
   const cssWidth=parseFloat(computed.width);
   const scale=cssWidth>0?Math.round(rect.width/cssWidth*10000)/10000:1;
   const x=rect.left+owner.clientLeft*scale,y=rect.top+owner.clientTop*scale;
   const dx=Math.round((Math.round(x*ratio)/ratio-x)/scale*10000)/10000;
   const dy=Math.round((Math.round(y*ratio)/ratio-y)/scale*10000)/10000;
   const physicalRatio=ratio*scale;
   const pixels=Math.max(1,Math.round(18*physicalRatio));
   const color=computed.getPropertyValue('--stanza-text-primary').trim()||computed.color;
   const signature=color+'|'+pixels+'|'+physicalRatio.toFixed(4);
   if(context&&texture!==signature){
    canvas.width=canvas.height=pixels;
    context.globalAlpha=.13;context.fillStyle=color;
    context.beginPath();context.arc(pixels/2,pixels/2,1.1*physicalRatio,0,Math.PI*2);context.fill();
    layer.style.backgroundImage='url("'+canvas.toDataURL('image/png')+'")';
    layer.style.backgroundSize=(pixels/physicalRatio)+'px '+(pixels/physicalRatio)+'px';
    texture=signature;
   }
   const transform='translate3d('+dx+'px,'+dy+'px,0)';
   if(transform!==last){layer.style.transform=transform;last=transform;}
  };
  const queue=()=>{if(!frame)frame=requestAnimationFrame(align);};
  const ancestors:HTMLElement[]=[];
  for(let node=owner.parentElement;node;node=node.parentElement){
   ancestors.push(node);node.addEventListener('scroll',queue,{passive:true});
  }
  const theme=new MutationObserver(queue);theme.observe(document.documentElement,{attributes:true});
  const resize=new ResizeObserver(queue);resize.observe(owner);
  if(owner.parentElement)resize.observe(owner.parentElement);
  window.addEventListener('resize',queue);
  window.addEventListener('scroll',queue,{passive:true});
  align();
  return()=>{
   cancelAnimationFrame(frame);resize.disconnect();theme.disconnect();
   for(const node of ancestors)node.removeEventListener('scroll',queue);
   window.removeEventListener('resize',queue);window.removeEventListener('scroll',queue);
  };
 },[]);
 return <div ref={ref} className="composer-canvas-dots" aria-hidden="true"/>;
}
