import {randomUUID} from 'node:crypto';
import {realpath} from 'node:fs/promises';
import type {IPty} from 'node-pty';
import {shellPaths,cleanEnv,type Approval} from './runtime';
import type {ProjectAccess} from './project-tree';
import type {ProjectEdit} from './project-edit';

export class TerminalService {
  private current?:{tree:string;id:string;proc:IPty;data:string;closed:boolean;timer:NodeJS.Timeout};
  private generation=0;
  private pending='';
  constructor(private project:ProjectAccess,private audit:ProjectEdit,private approve:Approval){}
  dispose(tree?:string){
    if(tree && this.current?.tree!==tree && this.pending!==tree)return;
    this.generation++;
    const s=this.current;this.current=undefined;
    if(s){clearTimeout(s.timer);if(!s.closed){s.closed=true;s.proc.kill()}}
  }
  async start(tree:string,shell:string){
    if(this.pending||this.current&&!this.current.closed)throw Error('请先关闭现有终端。');
    if(typeof shell!=='string'||!Object.hasOwn(shellPaths,shell))throw Error('请选择系统命令解释器。');
    const root=this.project.directory(tree),generation=++this.generation;
    this.pending=tree;
    try{
      const binary=shellPaths[shell];
      if(!await this.approve('启动交互终端 / Interactive terminal',`${binary}\n${root}\n授权本次完整会话，后续输入直接执行，不逐条确认。可访问项目外文件和网络，不是沙箱。请勿输入密钥。\nCommands execute as your user without per-command prompts until stopped.`))return null;
      const {spawn}=await import('node-pty');
      if(await realpath(root)!==root||generation!==this.generation||this.project.directory(tree)!==root)throw Error('目录已关闭。');
      const args=shell==='PowerShell'?['-NoLogo','-NoProfile']:shell==='CMD'?['/d']:shell==='Bash'?['--noprofile','--norc']:shell==='Zsh'?['-f']:[];
      const env=cleanEnv(undefined,root);delete env.ENV;delete env.BASH_ENV;
      const proc=spawn(binary,args,{cwd:root,env,name:'xterm-256color',cols:90,rows:20});
      const id=randomUUID();
      const timer=setTimeout(()=>{if(this.current?.id===id)this.stop(tree,id)},30*60_000);
      const s:NonNullable<typeof this.current>={tree,id,proc,data:'',closed:false,timer};
      this.current=s;
      this.audit.event(tree,'终端启动',shell);
      proc.onData(data=>{if(!s.closed)s.data=(s.data+data).slice(-256000)});
      proc.onExit(()=>{clearTimeout(timer);if(!s.closed&&this.current===s){s.closed=true;this.audit.event(tree,'终端退出',shell)}});
      return id;
    } finally {this.pending=''}
  }
  private session(tree:string,id:string){
    this.project.directory(tree);const s=this.current;
    if(!s||s.tree!==tree||s.id!==id)throw Error('终端会话无效。');return s;
  }
  read(tree:string,id:string){const s=this.session(tree,id);const data=s.data;s.data='';return {data,closed:s.closed}}
  write(tree:string,id:string,text:string){const s=this.session(tree,id);if(s.closed||typeof text!=='string'||!text||text.length>65536)throw Error('终端输入无效或过长。');s.timer.refresh();s.proc.write(text)}
  resize(tree:string,id:string,cols:number,rows:number){const s=this.session(tree,id);if(!s.closed&&Number.isInteger(cols)&&Number.isInteger(rows)&&cols>=2&&cols<=500&&rows>=1&&rows<=200)s.proc.resize(cols,rows)}
  stop(tree:string,id:string){const s=this.session(tree,id);if(!s.closed){s.closed=true;clearTimeout(s.timer);s.proc.kill();this.audit.event(tree,'终端停止','')}}
}
