import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { maxText } from '../shared/knowledge';

// A dedicated, packaged worker receives only the selected bytes, never a URL.
export async function pdfText(bytes:Uint8Array){
 const {getDocument,PDFWorker}=await import('pdfjs-dist');
 const port=new Worker(workerUrl,{type:'module'});
 const worker=PDFWorker.create({port});
 let timer:number|undefined;
 async function extract(){
  const pdf=await getDocument({data:new Uint8Array(bytes),worker,verbosity:0,useWorkerFetch:false,useWasm:false,disableFontFace:true,enableXfa:false}).promise;
  if(pdf.numPages>100)throw Error();
  let text='';
  for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i);const content=await page.getTextContent();
    const value=content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':''):'').join(' ').trim();
    if(value)text+=`[p.${i}]\n${value}\n`;
    page.cleanup();if(text.length>maxText)throw Error();
  }
  if(!text.trim())throw Error();return text;
 }
 try{return await Promise.race([extract(),new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(Error()),15000);port.onerror=()=>reject(Error());})]);}
 finally{window.clearTimeout(timer);worker.destroy();port.terminate();}
}
