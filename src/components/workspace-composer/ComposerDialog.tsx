import {StanzaIcon} from '../ui/StanzaIcon';
import './composer.css';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../lib/LanguageContext';
export function ComposerDialog({title,children,onClose,footer,descriptionId,fallbackFocus,trapFocus=false}:{title:string;children:ReactNode;onClose:()=>void;footer?:ReactNode;descriptionId?:string;fallbackFocus?:()=>HTMLElement|null;trapFocus?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);const {isRtl}=useLanguage();
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;const dialog=ref.current!;dialog.showModal();dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus({preventScroll:true});return()=>{dialog.close();const target=previous?.isConnected&&!previous.matches(':disabled')?previous:fallbackFocus?.();target?.focus({preventScroll:true});};},[]);
 return createPortal(<dialog ref={ref} aria-label={title} aria-describedby={descriptionId} dir={isRtl?'rtl':'ltr'} className="composer-dialog stanza-scrollbar" onKeyDown={event=>{
 if(!trapFocus||event.key!=='Tab')return;
 const dialog=event.currentTarget;
 const targets=Array.from(dialog.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')).filter(node=>!node.matches(':disabled')&&node.getClientRects().length>0&&getComputedStyle(node).visibility!=='hidden');
 const first=targets[0],last=targets.at(-1);
 if(!first){event.preventDefault();return;}
 if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last?.focus({preventScroll:true});}
 else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus({preventScroll:true});}
 }} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
 <header><h2>{title}</h2><button type="button" className="stanza-close-action" onClick={onClose} aria-label={isRtl?'إغلاق':'Close'}><StanzaIcon name="close"/></button></header><div className="composer-dialog-body stanza-scrollbar">{children}</div>{footer&&<footer className="composer-dialog-footer">{footer}</footer>}</dialog>,document.body);
}
