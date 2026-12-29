import {readSourceBytes} from './source-file';
import {isAbsolute,join} from 'node:path';
import {lstat,realpath} from 'node:fs/promises';
import type {Approval} from './runtime';
import type {SyncAction} from '../shared/git-sync';

type Run=(args:string[])=>Promise<string>;
const identity=['-c','user.name=LeenFlow User','-c','user.email=leenflow@localhost'];
export async function remoteTarget(run:Run,push:boolean){
 const urls=(await run(['remote','get-url',...(push?['--push']:[]),'--all','origin'])).trimEnd().split(/\r?\n/);
 const url=urls[0];
 if(urls.length!==1||!url||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(url))throw Error('需要唯一的 origin 地址。');
 if(isAbsolute(url)&&!/^[/\\]{2}/.test(url)){
  const local=process.platform==='win32'?url.replaceAll('/','\\'):url;
  if(await realpath(local)!==local||!(await lstat(local)).isDirectory())throw Error('本地远端目录无效。');
  return local;
 }
 if(!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?\/[\w./~-]+$/.test(url))throw Error('远端仅支持不含凭据的 HTTPS 或本机绝对目录。');
 return url;
}
async function stages(run:Run,path:string){
 if(typeof path!=='string'||!path||path.length>1024||isAbsolute(path)||/[\\:\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(path)||path.split('/').some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git'))throw Error('冲突路径不支持。');
 const entries=(await run(['ls-files','-u','-z','--',path])).split('\0').filter(Boolean);
 const ids:Record<string,string>={};
 for(const entry of entries){
  const match=/^100(?:644|755) ([a-f0-9]{40,64}) ([123])\t(.+)$/.exec(entry);
  if(!match||match[3]!==path)throw Error('仅支持普通文件冲突。');
  ids[match[2]]=match[1];
 }
 if(!entries.length)throw Error('该文件不再有冲突。');
 return {ids,signature:entries.join('\n')};
}
export async function previewConflict(root:string,run:Run,approve:Approval,path:string){
 const {ids}=await stages(run,path);
 if(!await approve('查看冲突版本 / Compare conflict',`${root}\n${path}\n读取双方暂存版本，仅在本地显示。`))return null;
 const load=async(id?:string)=>{
  if(!id)return null;
  if(Number(await run(['cat-file','-s',id]))>256000)throw Error('单侧内容超过 256 KB，请用外部工具对比。');
  const text=await run(['cat-file','blob',id]);
  if(/[\0\ufffd]/.test(text))throw Error('仅支持 UTF-8 文本对比。');
  return text;
 };
 return {ours:await load(ids[2]),theirs:await load(ids[3])};
}
export async function syncGit(root:string,run:Run,approve:Approval,input:SyncAction,check:()=>void){
 const branch=(await run(['symbolic-ref','--short','HEAD'])).trim();
 if(!/^[\w][\w./-]{0,180}$/.test(branch))throw Error('当前分支不支持同步。');
 const checkCleanMerge=async()=>{
  const pending=await lstat(join(root,'.git','MERGE_HEAD')).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e});
  if(pending)throw Error('请先完成或中止现有合并。');
 };
 const readHead=async()=> (await run(['rev-parse','--verify','HEAD'])).trim();
 const head=await readHead();
 const verify=async()=>{check();if(await readHead()!==head||(await run(['symbolic-ref','--short','HEAD'])).trim()!==branch)throw Error('当前分支或提交已变化。');check()};
 const unmerged=async()=> (await run(['diff','--no-ext-diff','--no-textconv','--name-only','--diff-filter=U','-z'])).split('\0').filter(Boolean);
 if(input.kind==='pull'||input.kind==='push'){
  await checkCleanMerge();
  const push=input.kind==='push';
  const url=await remoteTarget(run,push);
  const clean=async()=>{if((await run(['status','--porcelain','-z','--untracked-files=all'])).length)throw Error('拉取前请提交或移走工作区与未跟踪的改动。')};
  if(!push)await clean();
  const note=(isAbsolute(url)?'仅连接可信的本地仓库，远端可能执行其自身钩子。\n':'')+(push?'将当前提交和历史推送到远端同名分支。不强推。':'拉取并合并远端同名分支，可能写入项目文件或产生冲突。仅信任熟悉的仓库。');
  if(!await approve(push?'推送 / Push':'拉取并合并 / Pull and merge',`${note}\n${root}\norigin: ${url}\n${branch} @ ${head}`))return 'cancelled';
  await verify();if(await remoteTarget(run,push)!==url)throw Error('远端已变化，请重新确认。');
  if(push){await run(['push','--no-verify','--no-follow-tags','--recurse-submodules=no','--',url,`${head}:refs/heads/${branch}`]);return 'pushed'}
  await clean();
  await run(['fetch','--no-tags','--no-recurse-submodules','--',url,`refs/heads/${branch}`]);
  const remote=(await run(['rev-parse','--verify','FETCH_HEAD^{commit}'])).trim();
  if(!/^[a-f0-9]{40,64}$/.test(remote))throw Error('远端提交不可用。');
  await verify();await clean();
  try{await run([...identity,'merge','--no-edit','--no-verify','--no-autostash','--no-gpg-sign','--no-overwrite-ignore',remote]);return 'pulled'}
  catch(error){if((await unmerged()).length)return 'conflict';throw error}
 }
 if(input.kind==='abort'){
  if(!await approve('中止合并 / Abort merge',`${root}\n中止本次合并，丢弃本次冲突解决中的编辑。`))return 'cancelled';
  await verify();await run(['merge','--abort']);return 'aborted';
 }
 if(!['ours','theirs','resolved'].includes(input.kind)||!('path' in input))throw Error('不支持该操作。');
 const path=input.path;
 const validate=async()=>{
  const {ids,signature}=await stages(run,path);
  const dest=join(root,path),info=await lstat(dest);
  if(!info.isFile()||info.nlink!==1||await realpath(dest)!==dest)throw Error('文件类型不可用。');
  if(input.kind==='resolved'){
   const {text}=await readSourceBytes(dest);
   if(/^(?:<{7}|>{7}|\|{7})(?: |\r?$)/m.test(text))throw Error('还有冲突标记，请先在编辑器解决并保存。');
  }
  return {signature:`${signature}:${info.ino}:${info.size}:${info.ctimeMs}:${info.mtimeMs}`,remove:input.kind==='ours'?!ids[2]:input.kind==='theirs'?!ids[3]:false};
 };
 const before=await validate();
 const label=before.remove?'所选版本已删除文件，删除当前文件并暂存':input.kind==='ours'?'保留当前分支完整文件并暂存':input.kind==='theirs'?'保留传入分支完整文件并暂存':'将已手动解决的磁盘文件暂存';
 if(!await approve(label,`${root}\n${path}\n${label}。选择整份文件会覆盖当前文件编辑，提交需单独确认。`))return 'cancelled';
 await verify();if((await validate()).signature!==before.signature)throw Error('冲突内容已变化。');
 if(before.remove){await run(['rm','--',path]);return 'resolved'}
 if(input.kind!=='resolved')await run(['checkout',`--${input.kind}`,'--',path]);
 await run(['add','--',path]);return 'resolved';
}
