import {SemanticIndex} from './semantic-index';
import {join} from 'node:path';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import type {IndexKind,IndexHit,IndexSummary} from '../shared/project-index';
import type {ProjectAccess} from './project-tree';
import type {ProjectEdit} from './project-edit';
import type {Approval} from './runtime';

type Document = {id:string;path:string;text:string;stamp:string;lines:Uint32Array;symbols:Map<number,string[]>};
const declaration = /(?:^|\s)(?:class|interface|enum|struct|record|trait|type|function\*?|def|fn|func|const|let|var|object|module|namespace|val|fun)\s+([\p{L}_$][\p{L}\p{N}_$]*)/gu;
const method = /^\s*(?:(?:public|private|protected|static|async|final|override|abstract)\s+){0,6}(?:[\w$.<>\[\]]+\s+)?([\p{L}_$][\p{L}\p{N}_$]*)\s*\([^;{}]*\)\s*(?:throws [\w., ]+)?\s*\{/u;
const key = /^\s*["']?([\w.-]+)["']?\s*[:=]/;
const identifier = /[\p{L}\p{N}_$]/u;
const maxBytes=64*1024*1024;
const maxLines=1_000_000;
function outline(text:string,config:boolean){
  const symbols=[...text.matchAll(declaration)].map(m=>m[1]);
  const name=(config?key:method).exec(text)?.[1];
  if(name&&!['if','for','while','switch','catch'].includes(name))symbols.push(name);
  return symbols;
}
export class ProjectIndex {
  private snapshot?:{tree:string;docs:Document[]};
  private active='';
  private generation=0;
  private semantic:SemanticIndex;
  constructor(private project:ProjectAccess,private edit:ProjectEdit,private approve:Approval,script=join(process.cwd(),'electron','semantic-worker.cjs')){this.semantic=new SemanticIndex(script)}
  dispose(tree?:string){
    if(tree&&this.active!==tree)return;
    this.generation++;this.active='';this.snapshot=undefined;this.semantic.close();
  }
  async build(tree:string):Promise<IndexSummary|null>{
    const limited=this.project.limited(tree);
    const root=this.project.directory(tree);
    if(this.active&&!this.snapshot)throw Error('索引正在构建。');
    if(this.snapshot?.tree!==tree)this.dispose();
    const previous=new Map(this.snapshot?.docs.map(d=>[d.id,d]));
    this.snapshot=undefined;this.active=tree;
    const token=++this.generation;
    const check=()=>{if(token!==this.generation||this.project.directory(tree)!==root)throw Error('已取消索引。')};
    try {
      if(!await this.approve('本地工程索引 / Local project index',`${root}\n读取目录树内支持的源文件，在本次会话内存中建立文件、符号与全文索引。上限 64 MiB、100 万行。不发送给模型。\nRead supported source files into a local, temporary index. No model requests.`))return null;
      check();this.edit.grant(tree,'index');
      const docs:Document[]=[];let bytes=0,lines=0,skipped=0,reused=0;
      for(const [id] of this.project.entries(tree)){
        check();
        if(bytes>=maxBytes||lines>=maxLines){skipped++;continue}
        const cached=previous.get(id);
        if(cached&&(await this.project.resolve(tree,id).catch(()=>null))?.stamp===cached.stamp){
          check();const size=Buffer.byteLength(cached.text);
          if(bytes+size>maxBytes||lines+cached.lines.length>maxLines){skipped++;continue}
          docs.push(cached);bytes+=size;lines+=cached.lines.length;reused++;continue;
        }
        const row=await this.edit.read(tree,id).catch(()=>null);check();
        if(!row){skipped++;continue}
        const {text,relative:path,stamp}=row.file;
        const size=Buffer.byteLength(text);
        if(bytes+size>maxBytes){skipped++;continue}
        const starts:number[]=[],symbols=new Map<number,string[]>();
        const config=/\.(jsonc?|toml|properties|ya?ml|ini|conf|cfg)$/i.test(path);
        for(let i=0;i<=text.length;){
          if(lines+starts.length>=maxLines){starts.length=0;break}
          if(starts.length%4096===0){await yieldTurn();check()}
          const end=text.indexOf('\n',i);
          const names=outline(text.slice(i,Math.min(i+2048,end<0?text.length:end)),config);
          if(names.length)symbols.set(starts.length,names);
          starts.push(i);if(end<0)break;i=end+1;
        }
        if(!starts.length){skipped++;continue}
        bytes+=size;lines+=starts.length;
        docs.push({id,path,text,stamp,lines:Uint32Array.from(starts),symbols});
      }
      check();this.snapshot={tree,docs};
      return {indexed:docs.length,bytes,limited,skipped,reused};
    } finally {if(token===this.generation&&!this.snapshot)this.dispose()}
  }
  private async analyze(tree:string,input:Parameters<SemanticIndex['query']>[1]){
    this.project.directory(tree);
    const state=this.snapshot;
    if(!state||state.tree!==tree)throw Error('请先构建本项目索引。');
    const validate=async()=>{
      for(const doc of state.docs){
        if(!/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(doc.path))continue;
        const current=await this.project.resolve(tree,doc.id).catch(()=>null);
        if(state!==this.snapshot)throw Error('索引已关闭。');
        if(current?.stamp!==doc.stamp)throw Error('工程文件已变化，请重建索引。');
      }
    };
    await validate();
    const result=await this.semantic.query(state.docs,input);
    if(state!==this.snapshot)throw Error('索引已关闭。');
    await validate();return result;
  }
  usages(tree:string,id:string,offset:number){
    if(!Number.isSafeInteger(offset)||offset<0)throw Error('符号位置无效。');
    return this.analyze(tree,{kind:'usages',id,offset});
  }
  async query(tree:string,kind:IndexKind,term:string){
    this.project.directory(tree);
    const state=this.snapshot;
    if(!state||state.tree!==tree)throw Error('请先构建本项目索引。');
    if(typeof term!=='string'||!term.trim()||term.length>128)throw Error('请输入 1–128 个字符。');
    if(kind==='definition'||kind==='dependencies'||kind==='dependents')return this.analyze(tree,{kind,term});
    if(!['symbol','reference','file','text'].includes(kind))throw Error('查询类型无效。');
    const hits:IndexHit[]=[];
    const check=()=>{if(this.snapshot!==state)throw Error('索引已关闭。')};
    for(const doc of state.docs){
      const {id,path,text,lines,symbols}=doc;
      const current=await this.project.resolve(tree,id).catch(()=>null);check();
      if(current?.stamp!==doc.stamp)throw Error('工程文件已变化，请重建索引。');
      if(kind==='file'){
        if(path.toLowerCase().includes(term.toLowerCase()))hits.push({id,path,line:1,preview:''});
      } else {
        for(let n=0;n<lines.length;n++){
          if(n&&n%8192===0){await yieldTurn();check()}
          const line=text.slice(lines[n],lines[n+1]??text.length);
          let pos=line.indexOf(term);
          if(pos<0)continue;
          if(kind==='symbol'&&!symbols.get(n)?.some(name=>name.includes(term)))continue;
          if(kind==='reference'){
            while(pos>=0&&(identifier.test(line[pos-1]??'')||identifier.test(line[pos+term.length]??'')))pos=line.indexOf(term,pos+term.length);
            if(pos<0)continue;
          }
          hits.push({id,path,line:n+1,preview:line.slice(Math.max(0,pos-36),pos+110).trim()});
          if(hits.length>200)break;
        }
      }
      if(hits.length>200)break;
    }
    check();return {hits:hits.slice(0,200),more:hits.length>200};
  }
}
