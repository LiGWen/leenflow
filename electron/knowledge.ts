import {dialog,type BrowserWindow} from 'electron';
import {basename,dirname,extname} from 'node:path';
import {lstat,open} from 'node:fs/promises';
import { maxText,type KnowledgeDocument,type CodeFile } from '../shared/knowledge';
import {parseOffice} from './office';
import { codeExtensions as sources, sourceLimit } from '../shared/knowledge';
import {readSourceBytes,SourceError} from './source-file';
import {sourceName} from './project-tree';
const docs=['txt','md','csv','pdf','docx','xlsx'];
const decode=(bytes:Buffer)=>{const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);if(text.includes('\0'))throw Error();return text;};
async function selectedFile(path:string,extensions:string[],limit:number){
 const name=basename(path),ext=extname(name).slice(1).toLowerCase();
 if(name.length>180||name.startsWith('.')||/^(?:credentials|secrets?|id_rsa|\.env)(?:\.|$)/i.test(name)||!extensions.includes(ext)||!(await lstat(path)).isFile())throw Error();
 const file=await open(path,'r');
 try{
  const stat=await file.stat();if(!stat.isFile()||stat.size>limit)throw Error();
  const bytes=Buffer.alloc(stat.size);let offset=0;
  while(offset<bytes.length){const part=await file.read(bytes,offset,bytes.length-offset,offset);if(!part.bytesRead)throw Error();offset+=part.bytesRead;}
  return {name,ext,bytes};
 }finally{await file.close();}
}
export async function readSource(path:string,group:string):Promise<CodeFile>{
 const name=basename(path);
 if(!sourceName(name))throw new SourceError('此文件名或类型不支持。已排除隐藏文件和敏感配置。');
 const {text,hasBom}=await readSourceBytes(path);
 return {name,group,text,hasBom};
}
export async function importCodeFiles(win:BrowserWindow):Promise<CodeFile[]>{
 const result=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Source · UTF-8',extensions:sources},{name:'All files',extensions:['*']}]});
 if(result.canceled)return [];
 if(result.filePaths.length>20)throw Error('一次最多选择 20 个源文件。');
 const files:CodeFile[]=[];
 let total=0;
 for(const path of result.filePaths){
   const file=await readSource(path,basename(dirname(path)));
   total+=Buffer.byteLength(file.text);
   if(total>4*sourceLimit)throw new SourceError('一次导入的总大小限 32 MiB，请分批打开。');
   files.push(file);
 }
 return files;
}
export async function importKnowledge(win:BrowserWindow):Promise<KnowledgeDocument|null>{
 const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Documents',extensions:docs}]});
 if(result.canceled||!result.filePaths.length)return null;
 try{
   const {name,ext,bytes}=await selectedFile(result.filePaths[0],docs,8*1024*1024);
   if(ext==='pdf')return {name,text:'',pdf:new Uint8Array(bytes)};
   const text=ext==='docx'||ext==='xlsx'?await parseOffice(bytes,ext):decode(bytes);
   if(!text.trim()||text.length>maxText)throw Error();
   return {name,text};
 }catch{throw Error('导入失败。请选择未加密的受支持文档（≤8 MiB，正文≤50万字符，纯文本须为 UTF-8）。');}
}
