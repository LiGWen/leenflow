import {dialog,type BrowserWindow} from 'electron';
import {basename,dirname,extname} from 'node:path';
import {lstat,open} from 'node:fs/promises';
import { maxText,type KnowledgeDocument,type CodeFile } from '../shared/knowledge';
import {parseOffice} from './office';
const sources=['ts','tsx','js','jsx','mjs','cjs','vue','html','css','scss','py','java','kt','go','rs','cpp','h','c','cs','php','rb','swift','sql','md','txt','json','xml','yaml','yml','liquid'];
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
 const {name,bytes}=await selectedFile(path,sources,160000);
 return {name,group,text:decode(bytes)};
}
export async function importCodeFiles(win:BrowserWindow):Promise<CodeFile[]>{
 const result=await dialog.showOpenDialog(win,{properties:['openFile','multiSelections'],filters:[{name:'Source · UTF-8',extensions:sources}]});
 if(result.canceled)return [];
 if(result.filePaths.length>20)throw Error('一次最多选择 20 个源文件。');
 try{
   const files:CodeFile[]=[];
   for(const path of result.filePaths){const {name,bytes}=await selectedFile(path,sources,160000);files.push({name,group:basename(dirname(path)),text:decode(bytes)});}
   return files;
 }catch{throw Error('请选择 160 KB 以内的常规 UTF-8 源文件，不支持链接、隐藏文件或凭据配置。');}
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
