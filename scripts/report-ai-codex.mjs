import {spawn} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {mkdtemp,rm,mkdir,readdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function checkPrivateFiles(directory,token){
 for(const entry of await readdir(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name);
  if(entry.isDirectory())await checkPrivateFiles(file,token);
  else if(entry.isFile()){
   let tail='';
   for await(const chunk of createReadStream(file)){const text=tail+chunk.toString('latin1');
    if(text.includes(token))throw Error('Session credential found in client files');
    tail=text.slice(-token.length);
   }
  }
 }
}

export async function tryCodex(model,modelOrigin,sessionEnv,prompt){
 const home=await mkdtemp(path.join(os.tmpdir(),'stanza-codex-demo-'));
 const workspace=path.join(home,'workspace');await mkdir(workspace);
 const env={};
 for(const name of ['PATH','SystemRoot','USERPROFILE','LOCALAPPDATA','TEMP','TMP','COMSPEC','PATHEXT','APPDATA'])if(process.env[name])env[name]=process.env[name];
 Object.assign(env,sessionEnv,{TZ:'UTC',CODEX_HOME:home,CODEX_OSS_BASE_URL:modelOrigin+'/v1',CODEX_OSS_PORT:new URL(modelOrigin).port,OLLAMA_HOST:modelOrigin,NO_PROXY:'127.0.0.1,localhost',DO_NOT_TRACK:'1'});
 const cfg={'features.shell_tool':false,'features.apps':false,'features.plugins':false,'analytics.enabled':false,'check_for_update_on_startup':false,'web_search':'disabled','mcp_servers.stanza.command':process.execPath,'mcp_servers.stanza.args':[path.resolve('scripts/report-mcp.mjs')],'mcp_servers.stanza.env_vars':Object.keys(sessionEnv),'mcp_servers.stanza.required':true};
 const args=['exec','--oss','--local-provider','ollama','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--json','-m',model];
 for(const [k,v] of Object.entries(cfg))args.push('-c',k+'='+JSON.stringify(v));
 args.push(prompt);
 const events=[];
 try{return await new Promise((resolve,reject)=>{
  if(args.some(a=>a.includes(sessionEnv.STANZA_REPORT_SESSION)))throw Error('Credential in client arguments');
  const child=spawn(process.env.STANZA_CODEX_EXE,args,{env,cwd:workspace,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';const timer=setTimeout(()=>child.kill(),180000);
  child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',reject);
  child.on('close',code=>{clearTimeout(timer);
   if((stdout+stderr).includes(sessionEnv.STANZA_REPORT_SESSION)){reject(Error('Credential in client output'));return}
   for(const line of stdout.split(/\r?\n/))try{const event=JSON.parse(line);if(event.item?.type!=='reasoning')events.push(event)}catch{}
   resolve({code,events,diagnostics:stderr.slice(-3500)});
  });
 })}finally{try{await checkPrivateFiles(home,sessionEnv.STANZA_REPORT_SESSION)}finally{await rm(home,{recursive:true,force:true})}}
}
