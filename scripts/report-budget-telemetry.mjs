import https from 'node:https';
import {syncBuiltinESMExports} from 'node:module';
import {appendFileSync} from 'node:fs';

// Preloaded only by the local evaluation client. Never persist URLs, headers containing
// identities, request bodies, response bodies, handles or authentication material.
const original=https.request;
https.request=function(...args){
 const req=original.apply(this,args);
 req.prependOnceListener('response',res=>{
  const route=req.path==='/api/auth/session'?'session':req.path==='/api/command-router/reports'?'catalog':
    req.path.startsWith('/api/command-router/reports/')?'execution':'other';
  const integer=name=>/^\d+$/.test(res.headers[name]??'')?Number(res.headers[name]):null;
  appendFileSync(process.env.STANZA_BUDGET_LOG,JSON.stringify({at:Date.now(),route,status:res.statusCode,
    limit:integer('ratelimit-limit'),remaining:integer('ratelimit-remaining'),resetSeconds:integer('ratelimit-reset'),
    retryAfter:integer('retry-after')})+'\n');
 });
 return req;
};
syncBuiltinESMExports();
