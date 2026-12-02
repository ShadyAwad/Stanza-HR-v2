import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,access,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),spawn=require('cross-spawn');
const expected='7.1.0';
test('one patched cross-spawn copy serves both unchanged production parents',async()=>{
 const lock=JSON.parse(await readFile(new URL('../package-lock.json',import.meta.url),'utf8'));
 const copies=Object.entries(lock.packages).filter(([key])=>key.endsWith('node_modules/cross-spawn'));
 assert.equal(copies.length,1);assert.equal(copies[0][1].version,expected);
 assert.equal(require('cross-spawn/package.json').version,expected);
 const mcp=require.resolve('@modelcontextprotocol/client'),crossEnv=require.resolve('cross-env');
 for(const parent of [mcp,crossEnv])assert.equal(createRequire(parent).resolve('cross-spawn'),require.resolve('cross-spawn'));
 assert.equal(lock.packages['node_modules/@modelcontextprotocol/client'].version,'2.4.0');
 assert.equal(lock.packages['node_modules/@react-three/drei'].version,'10.7.7');
 assert.equal(lock.packages['node_modules/cross-env'].version,'7.0.3');
});
async function fixture(run){
 const dir=await mkdtemp(path.join(tmpdir(),'stanza-spawn-regression-'));
 try{
  const reporter=path.join(dir,'argv.cjs'),batch=path.join(dir,'forward.cmd');
  await writeFile(reporter,'process.stdout.write(JSON.stringify(process.argv.slice(2)))');
  await writeFile(batch,'@echo off\r\n"'+process.execPath+'" "%~dp0argv.cjs" %*\r\n');
  await run({dir,reporter,batch});
 }finally{assert.equal(path.dirname(dir),tmpdir());assert(path.basename(dir).startsWith('stanza-spawn-regression-'));await rm(dir,{recursive:true,force:true});}
}
function roundtrip(command,args,dir,expectedArgs,env=process.env){
 const result=spawn.sync(command,args,{cwd:dir,env,encoding:'utf8',timeout:10000,windowsHide:true});
 assert.ifError(result.error);assert.equal(result.status,0,result.stderr);
 assert.deepEqual(JSON.parse(result.stdout),expectedArgs);
}
test('native Node executable preserves Unicode, spaces, metacharacters and newlines',()=>fixture(async({dir,reporter})=>{
 const args=['plain','two words','"quoted"','& | < > ^ % !','مرحبا بالعالم','line\nbreak'];
 roundtrip(process.execPath,[reporter,...args],dir,args);
}));
test('Windows forwarding batch preserves literal hostile arguments without executing them',{skip:process.platform!=='win32'},()=>fixture(async({dir,batch})=>{
 const args=['plain','two words','" & echo STANZA_INJECTION>stanza-injected.txt & "','& | < > ^','%STANZA_SPAWN_TEST%','!STANZA_SPAWN_TEST!','مرحبا بالعالم'];
 const env={...process.env,STANZA_SPAWN_TEST:'MUST_NOT_EXPAND','STANZA_SPAWN_TEST^':'MUST_NOT_EXPAND'};
 roundtrip(batch,args,dir,args,env);
 await assert.rejects(access(path.join(dir,'stanza-injected.txt')),{code:'ENOENT'});
}));
test('Windows batch rejects line breaks and unsafe aliases cannot execute injected commands',{skip:process.platform!=='win32'},()=>fixture(async({dir,batch})=>{
 for(const value of ['first\nsecond','first\rsecond','first\r\nsecond'])assert.throws(()=>spawn.sync(batch,[value],{cwd:dir}),TypeError);
 for(const suffix of ['.',' ']){
  const args=['" & echo STANZA_INJECTION>stanza-injected.txt & "'];
  const result=spawn.sync(batch+suffix,args,{cwd:dir,encoding:'utf8',timeout:10000,windowsHide:true});
  if(result.error)assert.equal(result.error.code,'ENOENT');
  else {assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),args);}
 }
 await assert.rejects(access(path.join(dir,'stanza-injected.txt')),{code:'ENOENT'});
}));
