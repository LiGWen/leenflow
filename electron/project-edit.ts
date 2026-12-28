import {createHash,randomUUID} from 'node:crypto';
import {lstat,realpath,open,rename,unlink,mkdir,copyFile,constants} from 'node:fs/promises';
import {join,dirname,basename,relative} from 'node:path';
import {ProjectAccess,sourceName,safePart} from './project-tree';
import {sourceLimit,type EntryChange} from '../shared/knowledge';
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const bom=Buffer.from([239,187,191]);
export class ProjectEdit {
  private busy=false;
  private rights=new Set<string>();
  private log:string[]=[];
  private search=0;
  constructor(private project:ProjectAccess){}
  reset(){this.rights.clear();this.log=[];this.cancel()}
  cancel(){this.search++}
  history(tree:string){this.project.directory(tree);return this.log.slice()}
  private record(action:string,name:string){this.log.unshift(`${new Date().toLocaleTimeString()}  ${action}  ${name}`);this.log.length=Math.min(100,this.log.length)}
  grant(tree:string,kind:string){this.project.directory(tree);this.rights.add(tree+':'+kind);this.record('授权',kind)}
  private check(tree:string,kind:string){this.project.directory(tree);if(!this.rights.has(tree+':'+kind))throw Error('本次目录未授权此操作。')}
  async read(tree:string,id:string){
    const {path,group}=await this.project.resolve(tree,id);
    const handle=await open(path,'r');
    try {
      const info=await handle.stat();
      if(!info.isFile()||info.nlink!==1||info.size>sourceLimit)throw Error('文件过大或类型不支持。');
      const bytes=Buffer.alloc(info.size);let at=0;
      while(at<bytes.length){const r=await handle.read(bytes,at,bytes.length-at,at);if(!r.bytesRead)throw Error('文件读取时发生变化。');at+=r.bytesRead;}
      const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      if(text.includes('\0'))throw Error('非文本文件。');
      await this.project.resolve(tree,id);
      return {path,mode:info.mode&0o777,hasBom:bytes.subarray(0,3).equals(bom),file:{text,name:basename(path),group,revision:hash(bytes),treeId:tree,entryId:id,relative:relative(this.project.directory(tree),path).split('\\').join('/')}};
    } finally {await handle.close()}
  }
  async save(tree:string,id:string,revision:string,text:string,auto=false){
    const kind=auto?'auto':'save';this.check(tree,kind);
    if(this.busy||typeof text!=='string'||text.includes('\0')||Buffer.byteLength(text)>sourceLimit)throw Error('写入忙或内容超过 2 MB。');
    this.busy=true;
    try {
      const {file,path,mode,hasBom}=await this.read(tree,id);
      const conflict=()=>Error('磁盘内容已改变，已阻止覆盖。请先另存或重新载入。');
      if(file.revision!==revision)throw conflict();
      const bytes=Buffer.concat([hasBom?bom:Buffer.alloc(0),Buffer.from(text)]);
      if(bytes.length>sourceLimit)throw Error('文件超过 2 MB。');
      const tmp=join(dirname(path),`.leenflow-${randomUUID()}.tmp`);
      const out=await open(tmp,'wx',mode);
      try {
        try {await out.writeFile(bytes);await out.sync()} finally {await out.close()}
        if((await this.read(tree,id)).file.revision!==revision)throw conflict();
        this.check(tree,kind);await rename(tmp,path);
      } catch(e) {await unlink(tmp).catch(()=>{});throw e}
      this.record(auto?'自动保存':'保存',file.relative);return hash(bytes);
    } finally {this.busy=false}
  }
  async find(tree:string,query:string){
    this.check(tree,'search');const token=++this.search;
    if(typeof query!=='string'||!query||query.length>256)throw Error('请输入 1–256 个字符。');
    const hits:{id:string;line:number;preview:string;path:string}[]=[];
    this.record('搜索','');
    for(const [id] of this.project.entries(tree)){
      if(token!==this.search)throw Error('搜索已取消。');
      this.check(tree,'search');
      const row=await this.read(tree,id).catch(()=>null);if(!row)continue;
      const lines=row.file.text.split(/\r?\n/);
      for(let i=0;i<lines.length;i++){
        const pos=lines[i].indexOf(query);if(pos<0)continue;
        hits.push({id,line:i+1,preview:lines[i].slice(Math.max(0,pos-40),pos+100),path:row.file.relative});
        if(hits.length===200)return hits;
      }
    }
    this.check(tree,'search');return hits;
  }
  async change(tree:string,change:EntryChange,approve:(description:string)=>Promise<boolean>,trash:(path:string)=>Promise<void>){
    const root=this.project.directory(tree);
    const {action,from='',to=''}=change;
    if(this.busy||!['new','mkdir','move','copy','trash'].includes(action))throw Error('操作不可用。');
    const target=async (name:string)=>{
      if(typeof name!=='string'||name.length>1000||!name.split('/').every(safePart))throw Error('请输入有效项目相对路径。');
      const path=join(root,...name.split('/'));
      if(await realpath(dirname(path))!==dirname(path))throw Error('目录不可用。');
      return path;
    };
    this.busy=true;
    try {
      const validate=async()=>{
        const src=action==='new'||action==='mkdir'?'':await target(from);
        const dest=action==='trash'?'':await target(to);
        const info=src?await lstat(src):undefined;
        if(info && (info.isSymbolicLink()||await realpath(src)!==src||(!info.isDirectory()&&(!info.isFile()||info.nlink!==1||!sourceName(basename(src))))))throw Error('文件不可用。');
        if(dest){
          if(action!=='mkdir'&&!info?.isDirectory()&&!sourceName(basename(dest)))throw Error('文件类型不支持。');
          if(await lstat(dest).catch(e=>{if(e.code!=='ENOENT')throw e;return null}))throw Error('目标已存在。');
        }
        if(action==='copy'&&info?.isDirectory())throw Error('请选择单个文件复制。');
        this.project.directory(tree);return {src,dest};
      };
      const before=await validate();
      if(!await approve(`${action}\n${before.src}${before.src&&before.dest?' → ':''}${before.dest}`))return false;
      const {src,dest}=await validate();
      if(action==='new')await (await open(dest,'wx')).close();
      if(action==='mkdir')await mkdir(dest);
      if(action==='copy')await copyFile(src,dest,constants.COPYFILE_EXCL);
      if(action==='move')await rename(src,dest);
      if(action==='trash')await trash(src);
      this.record(action,[from,to].filter(Boolean).join(' → '));return true;
    }finally{this.busy=false}
  }
}
