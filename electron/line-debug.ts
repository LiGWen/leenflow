import {spawn,type ChildProcess} from 'node:child_process';
import {access,constants,mkdtemp,rm,realpath} from 'node:fs/promises';
import {basename,delimiter,dirname,isAbsolute,join,relative,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {cleanEnv,terminate,type Approval} from './runtime';
import {readSourceBytes} from './source-file';
import type {DebugState} from '../shared/debug';

const win=process.platform==='win32';
async function tool(root:string,names:string[]){
 for(const name of names)for(const dir of (process.env.PATH??'').split(delimiter)){
  if(!isAbsolute(dir)||dir.startsWith('\\\\'))continue;
  try{
   const file=await realpath(join(dir,name+(win?'.exe':''))),rel=relative(root,file);
   if(!isAbsolute(rel)&&!rel.startsWith('..'+sep))continue;
   await access(file,constants.X_OK);return file;
  }catch{}
 }
 throw Error('未找到调试工具：'+names.join(' / '));
}
export class LineDebug {
 private child?:ChildProcess;
 private generation=0;
 private java=false;
 private buffer='';
 private view:DebugState={running:false,paused:false,frames:[],variables:[],output:''};
 state(){return structuredClone(this.view)}
 dispose(){this.generation++;if(this.child)terminate(this.child);this.child=undefined;this.view.running=false;this.view.paused=false;this.view.frames=[]}
 async start(root:string,path:string,lines:number[],approve:Approval,valid:()=>Promise<boolean>){
  const token=++this.generation;
  this.java=path.endsWith('.java');
  const binary=await tool(root,this.java?['jdb']:win?['python','python3']:['python3','python']);
  const javac=join(dirname(binary),win?'javac.exe':'javac');
  const title=this.java?'Java · javac / jdb':'Python · pdb';
  if(!await approve(title,`编译或执行所选文件，具有当前用户权限，不是沙箱。仅运行可信程序。\nRun trusted code only. Not sandboxed.\n${binary}\n${path}\n${lines.join(', ')}`))return false;
  const check=async()=>{if(!await valid()||this.generation!==token)throw Error('调试已取消。')};
  await check();const env=cleanEnv(undefined,root);
  for(const k of Object.keys(env))if(/^(?:JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|JDK_.*OPTIONS|CLASSPATH|PYTHON.*)$/i.test(k))delete env[k];
  const opts={cwd:root,detached:!win,windowsHide:true,env};
  this.view={running:true,paused:false,frames:[],variables:[],output:''};this.buffer='';
  const append=(s:string)=>{this.view.output=(this.view.output+s).slice(-96000)};
  let temp='';
  try{
   let args:string[],initial:string;
   if(this.java){
    const name=basename(path,'.java');if(!/^[a-zA-Z_$][\w$]*$/.test(name))throw Error('Java 文件名不支持。');
    const pkg=/^\s*package\s+([\w.$]+)\s*;/m.exec((await readSourceBytes(path)).text)?.[1];
    const main=pkg?pkg+'.'+name:name;
    temp=await mkdtemp(join(tmpdir(),'lf-jdb-'));await check();
    await new Promise<void>((resolve,reject)=>{
     const c=this.child=spawn(javac,['-proc:none','-encoding','UTF-8','-g','-d',temp,path],opts);
     const timeout=setTimeout(()=>terminate(c),30000);
     c.stderr!.setEncoding('utf8').on('data',append);c.stdout!.setEncoding('utf8').on('data',append);
     c.once('error',()=>reject(Error('无法启动 javac。')));
     c.once('close',code=>{clearTimeout(timeout);if(this.child===c)this.child=undefined;code===0?resolve():reject(Error('Java 编译未通过，请查看调试输出。'))});
    });
    await check();args=['-J-Duser.language=en','-J-Duser.country=US','-classpath',temp,main];
    initial=(lines.length?lines.map(n=>`stop at ${main}:${n}`).join('\n'):`stop in ${main}.main`)+'\nrun\n';
   }else{
    args=['-E','-s','-u','-m','pdb',...lines.flatMap(n=>['-c',`break ${n}`]),...(lines.length?['-c','continue']:[]),path];initial='';
   }
   const child=this.child=spawn(binary,args,opts);
   const finish=()=>{if(this.child===child){this.child=undefined;this.view.running=false;this.view.paused=false}if(temp)void rm(temp,{recursive:true,force:true,maxRetries:6}).catch(()=>{})};
   child.once('error',()=>{append('调试工具启动失败。');finish()});child.once('close',finish);
   child.stdin!.on('error',()=>{});
   const output=(s:string)=>{
    if(token!==this.generation)return;append(s);this.buffer=(this.buffer+s).slice(-16000);
    if(this.java?/The application exited|The application has been disconnected/.test(this.buffer):/The program finished and will be restarted|The program exited via sys.exit/.test(this.buffer)){this.dispose();return}
    const matches=this.java?[...this.buffer.matchAll(/(?:Breakpoint hit|Step completed):[^\n]*?([\w.$<>]+)\(\), line=([\d,]+)/g)]:[...this.buffer.matchAll(/^> (.+?)\((\d+)\)([^\r\n]*)/gm)];
    const match=matches.at(-1);
    if(match&&(this.java?/\[\d+\]\s*$/:/\(Pdb\)\s*$/).test(this.buffer)){
     this.view.frames=[{id:'top',line:Number(match[2].replaceAll(',','')),file:basename(path),name:this.java?match[1]:match[3]}];this.view.paused=true;this.buffer='';
    }
   };
   child.stdout!.setEncoding('utf8').on('data',output);child.stderr!.setEncoding('utf8').on('data',output);
   if(initial)child.stdin!.write(initial);return true;
  }catch(e){if(temp)await rm(temp,{recursive:true,force:true,maxRetries:6}).catch(()=>{});this.dispose();throw e}
 }
 command(command:string){
  const operations:Record<string,string[]>={resume:['continue','cont'],stepOver:['next','next'],stepInto:['step','step'],stepOut:['return','step up']};
  if(!this.child||!this.view.paused||!Object.hasOwn(operations,command))throw Error('请在断点暂停后使用单步或继续。');
  this.view.paused=false;this.view.frames=[];this.buffer='';this.child.stdin!.write(operations[command][Number(this.java)]+'\n');
 }
}
