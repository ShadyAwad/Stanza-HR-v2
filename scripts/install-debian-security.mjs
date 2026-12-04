import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync,rmSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

// Build-only: no service startup, no dependency upgrades outside this reviewed manifest.
assert.equal(process.platform,'linux');
assert.equal(process.getuid(),0,'Security packages are installed only during the privileged build stage.');
const architecture=process.arch==='x64'?'amd64':process.arch==='arm64'?'arm64':null;
assert(architecture,'Only the qualified AMD64 and ARM64 builds are supported.');
const manifest=JSON.parse(readFileSync(new URL('../deployment/debian-security-packages.json',import.meta.url),'utf8'));
const packages=manifest.packages[architecture];
assert.equal(packages.length,6);
const names=new Set(['libzstd1','libpam0g','libpam-modules','libpam-modules-bin','libpam-runtime','zlib1g']);
assert.deepEqual(new Set(packages.map(p=>p.name)),names);
for(const p of packages){assert(/^[a-z0-9][a-z0-9+.-]+$/.test(p.name));assert(/^[0-9A-Za-z.+:~_-]+$/.test(p.version));assert(/^[a-f0-9]{64}$/.test(p.sha256));assert(['all',architecture].includes(p.architecture));}
const env={...process.env,LC_ALL:'C',DEBIAN_FRONTEND:'noninteractive'};
const run=(command,args,capture=false)=>execFileSync(command,args,{env,encoding:'utf8',stdio:capture?'pipe':'inherit',timeout:300000,maxBuffer:10*1024*1024});
const inventory=()=>new Map(run('dpkg-query',['-W','-f=${binary:Package}\t${Version}\n'],true).trim().split('\n').map(line=>line.split('\t')));
const pinned=packages.map(p=>p.name+'='+p.version),options=['--no-install-recommends','--only-upgrade'];
const before=inventory();
run('apt-get',['-o','Acquire::Retries=0','-o','Acquire::http::Timeout=30','update']);
const simulation=run('apt-get',['-s','install',...options,...pinned],true);
const planned=[...simulation.matchAll(/^Inst ([^ :\n]+)/gm)].map(m=>m[1]);
assert.deepEqual(new Set(planned),names,'Reject missing packages or unrelated dependency churn.');
assert(!/^Remv /m.test(simulation),'Package removal is not permitted.');
run('apt-get',['install','-y','--download-only',...options,...pinned]);
// APT first authenticates repository metadata. Verify the downloaded bytes against
// the independently reviewed release manifest too, before invoking dpkg.
const archives='/var/cache/apt/archives',downloaded=readdirSync(archives).filter(name=>name.endsWith('.deb'));
assert.equal(downloaded.length,packages.length,'Reject unexpected cached package archives.');
const seen=new Set();
for(const file of downloaded){const bytes=readFileSync(archives+'/'+file),hash=createHash('sha256').update(bytes).digest('hex'),p=packages.find(p=>p.sha256===hash);assert(p,'Unreviewed package content: '+file);assert.equal(statSync(archives+'/'+file).size,p.bytes);assert(!seen.has(p.name));seen.add(p.name);}
assert.deepEqual(seen,names);
run('apt-get',['install','-y','--no-download',...options,...pinned]);
const after=inventory();assert.equal(after.size,before.size,'No new or removed packages.');
for(const [name,version]of after){const p=packages.find(p=>p.name===name.split(':')[0]);if(p)assert.equal(version,p.version);else assert.equal(version,before.get(name),'Unrelated installed version changed: '+name);}
run('apt-get',['clean']);
rmSync('/var/lib/apt/lists',{recursive:true,force:true});mkdirSync('/var/lib/apt/lists');
console.log('Verified six pinned Debian security packages and SHA-256 hashes for '+architecture+'.');
