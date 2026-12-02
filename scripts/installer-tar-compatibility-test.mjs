import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {once} from 'node:events';
import vm from 'node:vm';
const require=createRequire(import.meta.url),tar=require('tar');

test('compatible tar patch preserves pinned ONNX installer streams and rejects non-finite PAX size',async()=>{
 assert.equal(require('tar/package.json').version,'7.5.24');
 assert.equal(require('onnxruntime-node/package.json').version,'1.21.0');
 assert.equal(require('onnxruntime-node/package.json').dependencies.tar,'^7.0.1');
 assert.notEqual(tar.Pax.parse('17 size=Infinity\n').size,Infinity);
 const entries=[['nested/libonnxruntime.so.1.21.0','synthetic-main'],['ignored.txt','do-not-copy'],['nested/libonnxruntime_providers_shared.so','synthetic-shared']];
 const chunks=[];
 for(const [name,value]of entries){
  const data=Buffer.from(value),header=new tar.Header({path:name,type:'File',mode:0o644,size:data.length,uid:0,gid:0,mtime:new Date(0)});
  header.encode();chunks.push(Buffer.from(header.block),data,Buffer.alloc((512-data.length%512)%512));
 }
 chunks.push(Buffer.alloc(1024));const archive=Buffer.concat(chunks);
 const root=await mkdtemp(path.join(tmpdir(),'stanza-installer-tar-'));
 let timer;
 try{
  const dest=path.join(root,'bin/napi-v3/linux/x64');await mkdir(dest,{recursive:true});
  const writes=[],fileNames=[];let done,failed;
  const complete=new Promise((resolve,reject)=>{done=resolve;failed=reject});
  const wrappedFs={...fs,createWriteStream(file){
   assert.equal(path.dirname(file),dest);fileNames.push(path.basename(file));
   const stream=fs.createWriteStream(file);writes.push(once(stream,'finish'));return stream;
  }};
  // In-memory response only: exercise the real stream consumer without fetching CUDA.
  const https={get(url,callback){
   assert(url.startsWith('https://github.com/microsoft/onnxruntime/'));
   queueMicrotask(()=>{
    const response=Readable.from([archive]);response.statusCode=200;response.headers={'content-type':'application/octet-stream'};
    const pipe=response.pipe;response.pipe=function(parser){parser.once('end',done);parser.once('error',failed);return pipe.call(this,parser)};
    callback(response);
   });return {};
  }};
  const dependencies={os:{platform:()=> 'linux',arch:()=> 'x64'},fs:wrappedFs,https,path,tar,'global-agent':{bootstrap(){}},'../package.json':{version:'1.21.0'},child_process:{execFileSync(){throw Error('Unexpected installer command execution')}}};
  const source=await readFile(new URL('../node_modules/onnxruntime-node/script/install.js',import.meta.url),'utf8');
  vm.runInNewContext(source,{
   require(name){assert(Object.hasOwn(dependencies,name),'Unexpected installer dependency '+name);return dependencies[name]},
   __dirname:path.join(root,'script'),
   process:{env:{ONNXRUNTIME_NODE_INSTALL_CUDA:'v12'},argv:[],exit(){throw Error('Unexpected installer skip')}},
   console:{log(){},warn(){}},
  });
  await Promise.race([complete,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Installer fixture timeout')),5000)})]);
  await Promise.all(writes);
  assert.deepEqual(fileNames.sort(),['libonnxruntime.so.1.21.0','libonnxruntime_providers_shared.so']);
  assert.equal(await readFile(path.join(dest,'libonnxruntime.so.1.21.0'),'utf8'),'synthetic-main');
  assert.equal(await readFile(path.join(dest,'libonnxruntime_providers_shared.so'),'utf8'),'synthetic-shared');
 }finally{
  clearTimeout(timer);assert.equal(path.dirname(root),tmpdir());assert(path.basename(root).startsWith('stanza-installer-tar-'));
  await rm(root,{recursive:true,force:true});
 }
});
