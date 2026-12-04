import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';import test from 'node:test';
import {readFile,mkdtemp,mkdir,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';import path from 'node:path';import vm from 'node:vm';
import {modelRelativePath,modelFiles,stageReleaseModel,verifyModelDirectory} from './stage-release-model.mjs';
test('pinned multiarch stages, CPU installs, runtime immutability and one-shot tooling',async()=>{
 const docker=await readFile('Dockerfile','utf8'),ci=await readFile('.github/workflows/ci.yml','utf8');
 assert.equal((docker.match(/FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb/g)||[]).length,2);
 assert.equal((docker.match(/ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip/g)||[]).length,2);
 for(const [name,hash]of Object.entries(modelFiles))assert(docker.includes(hash+'  '+modelRelativePath+'/'+name));
 assert(docker.includes('chmod -R a-w .cache/stanza-embeddings'));assert(docker.includes('USER node'));
 assert(docker.includes('FROM build AS maintenance'));assert(docker.includes('RUN node scripts/stage-release-model.mjs --verify /app'));assert(docker.includes('CMD ["--help"]'));
 assert(ci.includes('ONNXRUNTIME_NODE_INSTALL_CUDA: skip'));assert(ci.indexOf('ONNXRUNTIME_NODE_INSTALL_CUDA: skip')<ci.indexOf('- run: npm ci'));
 const ignore=await readFile('.dockerignore','utf8');for(const value of ['.env','.env.*','.git','uploads','*.key','.cache/*'])assert(ignore.includes(value));
 for(const file of Object.keys(modelFiles))assert(ignore.includes('!'+modelRelativePath+'/'+file));
});
test('npm logs/cache hygiene and non-root maintenance defaults',async()=>{
 const docker=await readFile('Dockerfile','utf8');
 const build=docker.split('AS build')[1].split('FROM build AS maintenance')[0];
 const maintenance=docker.split('FROM build AS maintenance')[1].split('FROM node:')[0];
 const runtime=docker.split('AS runtime')[1];
 for(const stage of [build,runtime]){
  assert(stage.includes('ENV NPM_CONFIG_LOGS_MAX=0'),'prevent npm debug files at creation, including later npm commands');
  assert.match(stage,/RUN npm ci[^\n]*&& npm cache clean --force/,'clean download cache in the dependency-install layer');
 }
 assert.match(maintenance,/USER node/);assert.match(maintenance,/chown -R node:node \/data/);
 assert.match(maintenance,/chmod -R a-w \.cache\/stanza-embeddings/);
 assert(maintenance.includes('DEMO_RECOVERY_DIRECTORY=/data/demo-recovery'));assert(maintenance.includes('chmod 700 /data/demo-recovery'));
});

test('Debian backports pin both architectures and reject unrelated package families',async()=>{
 const docker=await readFile('Dockerfile','utf8'),manifest=JSON.parse(await readFile('deployment/debian-security-packages.json','utf8'));
 assert.equal((docker.match(/RUN node \/opt\/stanza-build\/scripts\/install-debian-security.mjs/g)||[]).length,2);
 const expected={libzstd1:'1.5.4+dfsg2-5+deb12u1',libpam0g:'1.5.2-6+deb12u3','libpam-modules':'1.5.2-6+deb12u3','libpam-modules-bin':'1.5.2-6+deb12u3','libpam-runtime':'1.5.2-6+deb12u3',zlib1g:'1:1.2.13.dfsg-1+deb12u1'};
 for(const architecture of ['amd64','arm64']){
  const packages=manifest.packages[architecture];assert.equal(packages.length,6);assert.deepEqual(Object.fromEntries(packages.map(p=>[p.name,p.version])),expected);
  for(const p of packages){assert(['all',architecture].includes(p.architecture));assert.match(p.sha256,/^[a-f0-9]{64}$/);assert(Number.isInteger(p.bytes)&&p.bytes>0);assert(p.filename.startsWith('pool/updates/main/'));}
 }
 assert.equal(manifest.baseImage,'node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb');
});

test('Linux x64 installer with skip exits before network bootstrap',async()=>{
 // Execute the pinned installer under simulated Linux/x64 with every network module forbidden.
 const source=await readFile('node_modules/onnxruntime-node/script/install.js','utf8');let exited=false;
 const process={env:{ONNXRUNTIME_NODE_INSTALL_CUDA:'skip'},argv:[],platform:'linux',arch:'x64',exit(code){assert.equal(code,0);exited=true;throw Error('expected-install-exit')}};
 const require=(name)=>{
  if(name==='os')return {platform:()=> 'linux',arch:()=> 'x64'};
  if(name==='fs')return {existsSync:()=>true};
  if(name==='path')return path;
  if(name==='global-agent')return {bootstrap(){}};
  if(name==='../package.json')return {version:'pinned'};
  if(name==='https'||name==='tar')return new Proxy({},{get(){throw Error('GPU/network operation attempted')}});
  if(name==='child_process')return {execFileSync(){throw Error('Installer subprocess attempted')}};
  throw Error('Unexpected installer dependency '+name);
 };
 assert.throws(()=>vm.runInNewContext(source,{require,process,__dirname:'/pinned/onnxruntime-node/script',console}),/expected-install-exit/);assert(exited);
});
test('staging uses only four hash-verified files and fails without modifying destination',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'stanza-model-staging-'));
 try{
  const context=path.join(root,'context');await mkdir(context);
  await assert.rejects(()=>stageReleaseModel(path.join(root,'missing'),context));
  assert.deepEqual(await readdir(context),[]);
  const bad=path.join(root,'invalid');await mkdir(bad);await writeFile(path.join(bad,'config.json'),'not the pinned config');
  await assert.rejects(()=>stageReleaseModel(bad,context),/hash mismatch/);assert.deepEqual(await readdir(context),[]);
 }finally{await rm(root,{recursive:true,force:true})}
});
test('provided approved assets stage idempotently and mismatched destinations are preserved',{skip:!existsSync(path.join(modelRelativePath,'config.json'))},async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'stanza-model-approved-'));
 try{const context=path.join(root,'context');await mkdir(context);
  await verifyModelDirectory(path.resolve(modelRelativePath));
  await stageReleaseModel(path.resolve(modelRelativePath),context);await stageReleaseModel(path.resolve(modelRelativePath),context);
  const files=await readdir(path.join(context,modelRelativePath),{recursive:true});assert.equal(files.filter(x=>x.endsWith('.json')||x.endsWith('.onnx')).length,4);
  const target=path.join(context,modelRelativePath,'config.json');await writeFile(target,'corrupt');
  await assert.rejects(()=>stageReleaseModel(path.resolve(modelRelativePath),context),/Refusing to overwrite/);
  assert.equal(await readFile(target,'utf8'),'corrupt');
 }finally{await rm(root,{recursive:true,force:true})}
});
