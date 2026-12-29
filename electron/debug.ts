import {spawn,type ChildProcess} from 'node:child_process';
import {access,constants,realpath} from 'node:fs/promises';
import {delimiter,join,isAbsolute,relative,sep,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {cleanEnv,terminate,type Approval} from './runtime';
import type {DebugState} from '../shared/debug';
import {LineDebug} from './line-debug';
export class Debugger {
 private lines?:LineDebug;
 private child?:ChildProcess;private socket?:WebSocket;private tree='';private generation=0;private starting=false;private seq=0;
 private pending=new Map<number,{resolve:(v:any)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
 private view:DebugState={running:false,paused:false,output:'',frames:[],variables:[]};
 constructor(private project:{directory(tree:string):string;resolve(tree:string,file:string):Promise<{path:string}>},private approve:Approval){}
 private async node(root:string){for(const dir of (process.env.PATH??'').split(delimiter)){if(!isAbsolute(dir))continue;const rel=relative(root,dir);if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))continue;const file=join(dir,process.platform==='win32'?'node.exe':'node');try{await access(file,constants.X_OK);return await realpath(file)}catch{}}throw Error('未找到独立 Node.js，请先安装。')}
 private append(text:string){this.view.output=(this.view.output+text).slice(-96000)}
 private request(method:string,params:object={}){if(!this.socket||this.socket.readyState!==WebSocket.OPEN)return Promise.reject(Error('调试连接已关闭。'));const id=++this.seq;return new Promise<any>((resolve,reject)=>{const timer=setTimeout(()=>{this.pending.delete(id);reject(Error('调试请求超时。'))},5000);this.pending.set(id,{resolve,reject,timer});this.socket!.send(JSON.stringify({id,method,params}))})}
 private async event(data:string){
  if(data.length>2000000)return;
  let msg;try{msg=JSON.parse(data)}catch{return}
  if(msg.id){const p=this.pending.get(msg.id);if(p){clearTimeout(p.timer);this.pending.delete(msg.id);msg.error?p.reject(Error('调试操作失败。')):p.resolve(msg.result)}return}
  if(msg.method==='Debugger.paused'){this.view.paused=true;this.view.frames=(msg.params?.callFrames??[]).slice(0,30).map((f:any)=>({id:f.callFrameId,name:String(f.functionName||'(anonymous)').slice(0,200),line:(f.location?.lineNumber??0)+1,file:String(f.url||f.location?.scriptId||'').slice(0,300),scope:f.scopeChain?.find((s:any)=>s.type==='local')?.object?.objectId}));this.view.variables=[]}
  if(msg.method==='Debugger.resumed'){this.view.paused=false;this.view.frames=[];this.view.variables=[]}
 }
 state(tree:string){this.project.directory(tree);if(this.tree===tree&&this.lines)return this.lines.state();return this.tree===tree?structuredClone(this.view):{running:false,paused:false,output:'',frames:[],variables:[]} as DebugState}
 dispose(tree?:string){if(tree&&tree!==this.tree)return;this.generation++;this.lines?.dispose();this.lines=undefined;this.socket?.close();this.socket=undefined;if(this.child)terminate(this.child);this.child=undefined;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('调试已停止。'))}this.pending.clear();this.view.running=false;this.view.paused=false;this.view.frames=[];this.view.variables=[]}
 async start(tree:string,file:string,breakpoints:number[]){
  if(this.starting||this.child||this.lines?.state().running)throw Error('请先停止当前调试。');if(!Array.isArray(breakpoints)||breakpoints.length>100||breakpoints.some(n=>!Number.isInteger(n)||n<1||n>1000000))throw Error('断点无效。');
  this.starting=true;this.tree=tree;const generation=++this.generation;
  try{
   const root=this.project.directory(tree),source=(await this.project.resolve(tree,file)).path;
   this.lines=undefined;
   if(/\.(java|py)$/.test(source)){
    this.lines=new LineDebug();
    return await this.lines.start(root,source,[...new Set(breakpoints)],this.approve,async()=>generation===this.generation&&this.project.directory(tree)===root&&(await this.project.resolve(tree,file)).path===source);
   }
   if(!['.js','.mjs','.cjs'].includes(extname(source)))throw Error('请选择 JavaScript、Java 或 Python 文件。');
   const binary=await this.node(root);
   if(!await this.approve('启动 Node 调试 / Start Node debugging',`执行可信项目代码，具有当前用户权限，可能访问项目外文件和网络。不是沙箱。\nRuns project code as your user, not sandboxed.\n${binary}\n${source}\nBreakpoints: ${breakpoints.join(', ')}`))return false;
   if(generation!==this.generation||this.project.directory(tree)!==root||(await this.project.resolve(tree,file)).path!==source)throw Error('项目授权已改变。');
   this.view={running:true,paused:false,output:'',frames:[],variables:[]};
   const child=this.child=spawn(binary,['--inspect-brk=127.0.0.1:0',source],{cwd:root,env:cleanEnv(undefined,root),detached:process.platform!=='win32',windowsHide:true,stdio:['ignore','pipe','pipe']});
   const endpoint=await new Promise<string>((resolve,reject)=>{
    let buffer='';const timer=setTimeout(()=>reject(Error('调试启动超时。')),10000);
    child.stdout!.setEncoding('utf8').on('data',(text:string)=>this.append(text));
    child.stderr!.setEncoding('utf8').on('data',(text:string)=>{this.append(text);buffer=(buffer+text).slice(-8000);const match=buffer.match(/ws:\/\/127\.0\.0\.1:\d+\/[a-f0-9-]+/i);if(match){clearTimeout(timer);resolve(match[0])}});
    child.once('error',()=>{clearTimeout(timer);reject(Error('无法启动 Node。'))});
    child.once('close',()=>{clearTimeout(timer);if(this.child===child){this.child=undefined;this.view.running=false;this.view.paused=false;this.socket?.close()}reject(Error('调试进程已结束。'))});
   });
   if(generation!==this.generation)throw Error('调试已取消。');
   const socket=this.socket=new WebSocket(endpoint);
   await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('连接调试器超时。')),5000);socket.addEventListener('open',()=>{clearTimeout(timer);resolve()},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);reject(Error('调试连接失败。'))},{once:true})});
   socket.addEventListener('message',event=>void this.event(String(event.data)));
   socket.addEventListener('close',()=>{if(this.socket===socket){this.view.running=false;this.view.paused=false;}});
   await this.request('Runtime.enable');await this.request('Debugger.enable');
   for(const line of [...new Set(breakpoints)])await this.request('Debugger.setBreakpointByUrl',{lineNumber:line-1,url:pathToFileURL(source).href});
   await this.request('Runtime.runIfWaitingForDebugger');return true;
  }catch(e){this.dispose();throw e}finally{this.starting=false}
 }
 async command(tree:string,command:string,frame?:string){
  this.project.directory(tree);if(this.tree!==tree)throw Error('调试会话无效。');
  if(command==='stop'){this.dispose(tree);return}
  if(this.lines)return this.lines.command(command);
  if(command==='variables'){
   const scope=this.view.frames.find(f=>f.id===frame)?.scope;if(!scope)throw Error('请选择局部作用域。');
   const result=await this.request('Runtime.getProperties',{objectId:scope,ownProperties:true,generatePreview:false});
   this.view.variables=(result.result??[]).slice(0,100).map((p:any)=>({name:String(p.name).slice(0,200),value:String(p.value?.value??p.value?.description??p.value?.type??'(getter)').slice(0,1000)}));return;
  }
  if(!['resume','pause','stepOver','stepInto','stepOut'].includes(command))throw Error('无效调试操作。');
  await this.request('Debugger.'+command);
 }
}
