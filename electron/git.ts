import {spawn} from 'node:child_process';import {access,constants,lstat,realpath,readFile} from 'node:fs/promises';import {join,delimiter,isAbsolute,relative,sep} from 'node:path';
import {cleanEnv,terminate,type Approval} from './runtime';import type {GitStatus} from '../shared/git';
import {sourceName,safePart} from './project-tree';
import {readSourceBytes} from './source-file';
import {createHash} from 'node:crypto';
import {syncGit,previewConflict} from './git-sync';
import type {SyncAction,SyncResult} from '../shared/git-sync';
export class GitService{
 async compare(tree:string,path:string){
  const generation=this.generation;
  return previewConflict(this.project.directory(tree),args=>{
   if(generation!==this.generation)throw Error('操作已取消。');
   return this.run(tree,args);
  },this.approve,path);
 }
 async sync(tree:string,input:SyncAction):Promise<SyncResult>{
  if(this.busy||!input||typeof input!=='object')throw Error('Git 操作忙。');
  this.busy=true;const generation=this.generation;
  try{
   const {root}=await this.context(tree);
   const check=()=>{if(this.generation!==generation||this.project.directory(tree)!==root)throw Error('项目操作已取消。')};
   return await syncGit(root,args=>{check();return this.run(tree,args)},this.approve,input,check);
  }finally{this.busy=false}
 }
 private busy=false;private generation=0;private children=new Set<ReturnType<typeof spawn>>();
 constructor(private project:{directory(tree:string):string},private approve:Approval){}
 dispose(){this.generation++;for(const c of this.children)terminate(c);this.children.clear()}
 private async context(tree:string){
  const root=this.project.directory(tree);const dot=join(root,'.git');const info=await lstat(dot);if(!info.isDirectory()||info.isSymbolicLink()||await realpath(dot)!==dot)throw Error('请选择常规 Git 仓库根目录；暂不支持 worktree 或链接 .git。');
  const configPath=join(dot,'config'),configInfo=await lstat(configPath);if(!configInfo.isFile()||configInfo.isSymbolicLink()||configInfo.nlink!==1||configInfo.size>65536)throw Error('Git 配置不可用。');
  const config=await readFile(configPath,'utf8');
  if(/^\s*\[\s*(?:include|includeif|filter|credential|diff|merge|pager|interactive|alias|protocol|submodule|url|http|https|transfer|fetch|push|gpg)\b/im.test(config)||/^\s*(?:fsmonitor|sshcommand|hookspath|worktree|attributesfile|editor|askpass|pager|alternateRefsCommand|promisor|partialclonefilter|worktreeconfig|uploadpack|receivepack|vcs|mirror|proxy|proxyAuthMethod|helper|gitproxy)\s*=/im.test(config))throw Error('仓库配置包含可执行扩展或外部配置；请改用明确授权的命令面板。');
  for(const dir of (process.env.PATH??'').split(delimiter)){if(!isAbsolute(dir))continue;const rel=relative(root,dir);if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))continue;const binary=join(dir,process.platform==='win32'?'git.exe':'git');try{await access(binary,constants.X_OK);return {root,dot,binary}}catch{}}
  throw Error('Git 未安装。');
 }
 private async run(tree:string,args:string[]){
  const generation=this.generation;
  const {root,binary}=await this.context(tree);
  if(generation!==this.generation||this.project.directory(tree)!==root)throw Error('操作已取消。');
  const env=cleanEnv(undefined,root);for(const key of Object.keys(env))if(/^GIT_|^SSH_|^GPG_|^GNUPG/i.test(key))delete env[key];
  // Suppress executable extension points. Reading status/diff never invokes repo hooks or external helpers.
  Object.assign(env,{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_PAGER:'',GIT_OPTIONAL_LOCKS:'0',GIT_ATTR_NOSYSTEM:'1',GIT_NO_LAZY_FETCH:'1',GIT_NO_REPLACE_OBJECTS:'1'});
  const fixed=['-c','protocol.allow=never','-c','protocol.https.allow=always','-c','protocol.file.allow=always','-c','http.followRedirects=false','-c','credential.helper=','-c','submodule.recurse=false','-c','gc.auto=0','-c','maintenance.auto=false','--no-pager','--no-optional-locks','--literal-pathspecs','-c','core.hooksPath='+(process.platform==='win32'?'NUL':'/dev/null'),'-c','core.worktree='+root,'-c','core.bare=false','-c','core.fsmonitor=false','-c','core.untrackedCache=false','-c','diff.ignoreSubmodules=all','-c','core.attributesFile='+ (process.platform==='win32'?'NUL':'/dev/null'),'-c','diff.external=','-c','core.sshCommand=false','-c','commit.gpgSign=false','-c','tag.gpgSign=false'];
  return new Promise<string>((resolve,reject)=>{
   const child=spawn(binary,[...fixed,...args],{cwd:root,env,windowsHide:true,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});this.children.add(child);let out='',err='',overflow=false;
   const timer=setTimeout(()=>{overflow=true;terminate(child)},args[0]==='fetch'||args[0]==='push'?90000:15000);
   child.stdout!.setEncoding('utf8').on('data',(s:string)=>{out+=s;if(out.length>500000){overflow=true;terminate(child)}});child.stderr!.setEncoding('utf8').on('data',(s:string)=>{err=(err+s).slice(-2000)});
   child.once('error',()=>{clearTimeout(timer);this.children.delete(child);reject(Error('无法启动 Git。'))});
   child.once('close',code=>{clearTimeout(timer);this.children.delete(child);if(generation!==this.generation)return reject(Error('项目操作已取消。'));try{this.project.directory(tree)}catch{return reject(Error('项目授权已改变。'))}if(code||overflow)reject(Error(overflow?'Git 输出过大或超时。':'Git 操作失败。请检查仓库状态和身份配置。'));else resolve(out)});
  });
 }
 private path(path:string){if(typeof path!=='string'||!path||path.length>1000||isAbsolute(path)||path.split(/[\\/]/).some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||/[\x00-\x1f]/.test(path))throw Error('无效 Git 路径。');return path}
 async status(tree:string):Promise<GitStatus|null>{if(!await this.approve('读取 Git 状态 / Read Git status','读取当前仓库文件名、分支与最近提交，不发送到模型。\nRead changed filenames, branch and recent commits locally.\n'+this.project.directory(tree)))return null;const raw=await this.run(tree,['status','--porcelain=v1','-z','--untracked-files=all']);const entries=raw.split('\0');const files=[];for(let i=0;i<entries.length;i++){const s=entries[i];if(!s)continue;const index=s[0],worktree=s[1],path=s.slice(3);if(index==='R'||index==='C'||worktree==='R'||worktree==='C')i++;files.push({path,index,worktree});if(files.length>=1000)break}const branch=(await this.run(tree,['symbolic-ref','--quiet','--short','HEAD']).catch(()=>'(detached)')).trim();const history=(await this.run(tree,['log','-10','--format=%h %s','--no-show-signature']).catch(()=>'')).trim().split('\n').filter(Boolean);return {branch,files,history}}
 async diff(tree:string,path:string,staged=false){this.path(path);return this.run(tree,['diff','--no-ext-diff','--no-textconv','--no-renames',...(staged?['--cached']:[]),'--',path])}
 private async stageDigest(tree:string,path:string){
  const parts=path.split('/');
  if(!parts.every(safePart)||!sourceName(parts.at(-1)!))throw Error('只支持逐个暂存常规项目源文件。');
  const dest=join(this.project.directory(tree),...parts);
  if(await realpath(dest)!==dest)throw Error('不支持链接文件。');
  const {bytes,text}=await readSourceBytes(dest);
  if(/^(?:<{7}|>{7}|\|{7})(?: |\r?$)/m.test(text))throw Error('还有冲突标记，请先解决。');
  const attrs=await this.run(tree,['check-attr','-z','filter','--',path]);
  if(attrs!==`${path}\0filter\0unspecified\0`&&attrs!==`${path}\0filter\0unset\0`)throw Error('此文件使用 Git 过滤器，不能在面板中暂存。');
  if(await this.run(tree,['ls-files','-u','-z','--',path]))throw Error('请使用冲突处理按钮。');
  return createHash('sha256').update(bytes).digest('hex');
 }
 async action(tree:string,input:{kind:string;paths?:string[];message?:string;name?:string}){
  if(this.busy||!input||typeof input!=='object')throw Error('Git 操作忙。');this.busy=true;
  try{
   const generation=this.generation;const {root}=await this.context(tree);if(generation!==this.generation)throw Error('操作已取消。');const kind=input.kind;let args:string[];let paths:string[]=[];
   if(kind==='stage'||kind==='unstage'){
    if(!Array.isArray(input.paths)||!input.paths.length||input.paths.length>100)throw Error('请选择 1–100 个路径。');paths=input.paths.map(p=>this.path(p));
    if(kind==='stage'){
     if(paths.length!==1)throw Error('请逐个暂存文件。');
     const before=await this.stageDigest(tree,paths[0]);
     if(!await this.approve('暂存源文件 / Stage file',`${root}\n${paths[0]}\n用此文件当前磁盘内容替换暂存版本，不提交、不推送。`))return false;
     if(generation!==this.generation||await this.stageDigest(tree,paths[0])!==before||generation!==this.generation)throw Error('文件或授权已变化，请重试。');
     await this.run(tree,['add','--',paths[0]]);return true;
    }
    args=['reset','--quiet','--',...paths];
   }else if(kind==='commit'){
    if(typeof input.message!=='string'||!input.message.trim()||input.message.length>2000||/[\x00-\x08\x0b-\x1f]/.test(input.message))throw Error('提交说明无效。');
    args=['-c','user.name=LeenFlow User','-c','user.email=leenflow@localhost','commit','--no-verify','--no-gpg-sign','-m',input.message];
   }else if(kind==='branch'){
    if(typeof input.name!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,100}$/.test(input.name)||input.name.includes('..')||input.name.includes('//')||input.name.endsWith('/')||input.name.endsWith('.lock'))throw Error('分支名无效。');args=['branch','--',input.name];
   }else throw Error('此 Git 操作暂不支持。');
   if(!await this.approve('Git 操作 / Git action',`${kind}\n${root}\n${paths.join('\n')}\n${input.message??input.name??''}\n仅执行所示本地操作，不推送。Local operation only, no push.`))return false;
   if(generation!==this.generation||this.project.directory(tree)!==root)throw Error('项目授权已改变。');await this.run(tree,args);return true;
  }finally{this.busy=false}
 }
}
