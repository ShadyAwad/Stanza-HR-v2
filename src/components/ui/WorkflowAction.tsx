import type {ButtonHTMLAttributes} from 'react';
import {Check, X, Undo2, LoaderCircle, CheckCheck} from 'lucide-react';
type Kind = 'approve' | 'reject' | 'withdraw' | 'process';
export function WorkflowAction({kind,busy=false,children,disabled,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{kind:Kind;busy?:boolean}) {
 const Icon = busy ? LoaderCircle : {approve:Check,reject:X,withdraw:Undo2,process:CheckCheck}[kind];
 return <button {...props} type="button" className={kind==='reject'?'stanza-workflow-action stanza-destructive-action':'stanza-workflow-action'} data-kind={kind} disabled={disabled||busy} aria-busy={busy}><Icon aria-hidden="true" className={busy?'animate-spin motion-reduce:animate-none':''}/>{children}</button>;
}
