import { fromBufferPromise } from 'yauzl';
import { SaxesParser } from 'saxes';
import { maxText } from '../shared/knowledge';

const unsafe = () => new Error('文档格式不支持、已加密或超出解析限制。');
export function officeText(xml:string,kind:'word'|'sheet'|'strings',strings:string[]=[]){
 const parser=new SaxesParser({xmlns:true});
 let depth=0, count=0, capturing=false, cellType='', cell='', value='';
 const out:string[]=[];
 parser.on('doctype',()=>{throw unsafe()});
 parser.on('opentag',tag=>{
   if(++depth>128 || ++count>150000) throw unsafe();
   const key=tag.local;
   if(kind==='word'){if(key==='tab')out.push('\t');if(key==='br')out.push('\n');}
   if(kind==='sheet'&&key==='c'){cellType=tag.attributes.t?.value??'';cell=tag.attributes.r?.value??'';value='';}
   if(key==='t'||(kind==='sheet'&&key==='v'))capturing=true;
 });
 const read=(text:string)=>{if(capturing){if(kind==='word')out.push(text);else value+=text;}};
 parser.on('text',read);parser.on('cdata',read);
 parser.on('closetag',tag=>{
   depth--;const key=tag.local;
   if(key==='t'||key==='v')capturing=false;
   if(kind==='strings'&&key==='si'){strings.push(value);value='';}
   if(kind==='word'&&key==='p')out.push('\n');
   if(kind==='sheet'){
     if(key==='row')out.push('\n');
     if(key==='c'&&value){const text=cellType==='s'?strings[Number(value)]:value;if(text===undefined)throw unsafe();
       const formatted=`${cell}: ${text}\t`;if((used+=formatted.length)>maxText)throw unsafe();out.push(formatted);}
   }
 });
 let used=0;
 parser.write(xml).close();
 return out.join('').trim();
}
// Read only document text / cached cell values. No extraction to disk, macros,
// formula evaluation, document relationships, or linked resource requests.
export async function parseOffice(data:Buffer,kind:'docx'|'xlsx'){
 const zip=await fromBufferPromise(data,{lazyEntries:true,validateEntrySizes:true});
 try{
   if(zip.entryCount>1000)throw unsafe();
   let budget=8*1024*1024;
   const files=new Map<string,string>();
   for await(const entry of zip.eachEntry()){
     const name=entry.fileName;
     if(kind==='docx'?name!=='word/document.xml':!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name))continue;
     if(entry.isEncrypted()||files.has(name)||entry.uncompressedSize>budget||files.size>=33)throw unsafe();
     const stream=await zip.openReadStreamPromise(entry);const chunks:Buffer[]=[];
     for await(const chunk of stream){budget-=chunk.length;if(budget<0)throw unsafe();chunks.push(chunk);}
     files.set(name,new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
   }
   if(kind==='docx')return officeText(files.get('word/document.xml')??'','word');
   const strings:string[]=[];const dict=files.get('xl/sharedStrings.xml');if(dict)officeText(dict,'strings',strings);
   let output='';
   for(const [name,xml] of files){if(!name.includes('/worksheets/'))continue;
    const text=officeText(xml,'sheet',strings);if(text)output+=`[${name.split('/').pop()}]\n${text}\n`;if(output.length>maxText)throw unsafe();}
   return output.trim();
 }finally{zip.close();}
}
