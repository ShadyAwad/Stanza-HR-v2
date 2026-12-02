import {createReadStream,constants} from 'node:fs';
import {copyFile,lstat,mkdir,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const modelRelativePath='.cache/stanza-embeddings/Xenova/paraphrase-multilingual-MiniLM-L12-v2/2c4055b12046f11709e9df2c122e59ffbdc2f900';
export const modelFiles={
 'config.json':'05b570bff786faa5c4604152aa16f19f77ed6dfc31e47dd0f3dd987078693ac7',
 'tokenizer_config.json':'3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2',
 'tokenizer.json':'b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441',
 'onnx/model_quantized.onnx':'66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc',
};
async function safePath(root,relative,allowMissing=false){
 let current=root;
 for(const part of relative.split(/[\\/]/)){
  current=path.join(current,part);
  try{if((await lstat(current)).isSymbolicLink())throw Error('Model paths must not contain symbolic links')}
  catch(error){if(allowMissing&&error.code==='ENOENT')continue;throw error}
 }
 return current;
}
async function digest(file){
 if(!(await lstat(file)).isFile())throw Error('Model asset is not a regular file');
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(file))hash.update(chunk);
 return hash.digest('hex');
}
export async function verifyModelDirectory(directory){
 const root=await realpath(directory);
 for(const [file,expected] of Object.entries(modelFiles)){
  const source=await safePath(root,file);
  if(await digest(source)!==expected)throw Error('Pinned model hash mismatch: '+file);
 }
 return root;
}
export async function stageReleaseModel(sourceDirectory,contextDirectory){
 const source=await verifyModelDirectory(sourceDirectory),context=await realpath(contextDirectory);
 const destination=await safePath(context,modelRelativePath,true);
 // Validate every existing destination first. Never overwrite a different file.
 for(const [file,expected] of Object.entries(modelFiles)){
  const target=await safePath(context,modelRelativePath+'/'+file,true);
  try{if(await digest(target)!==expected)throw Error('Refusing to overwrite model asset: '+file)}
  catch(error){if(error.code!=='ENOENT')throw error}
 }
 for(const file of Object.keys(modelFiles)){
  const target=await safePath(context,modelRelativePath+'/'+file,true);
  await mkdir(path.dirname(target),{recursive:true});
  try{await copyFile(path.join(source,file),target,constants.COPYFILE_EXCL)}
  catch(error){if(error.code!=='EEXIST')throw error}
 }
 await verifyModelDirectory(destination);
 return destination;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2);
  if(args.length===2&&args[0]==='--verify')await verifyModelDirectory(path.join(await realpath(args[1]),modelRelativePath));
  else if(args.length===4&&args[0]==='--source'&&args[2]==='--context')await stageReleaseModel(args[1],args[3]);
  else throw Error('Usage: --verify <build-context> OR --source <approved-revision-directory> --context <build-context>');
  console.log('PASS four pinned MiniLM assets verified; no downloads performed');
 }catch(error){console.error('Release model staging failed: '+error.message);process.exitCode=1}
}
