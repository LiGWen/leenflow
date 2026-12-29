export type BundleChange={path:string;text:string};
export type BundleTarget={id:string;path:string;revision:string;text:string};
export type BundleResult={path:string;state:'saved'|'failed'|'skipped';message?:string};
export type BundleAPI={apply(tree:string,targets:BundleTarget[]):Promise<{id:string;results:BundleResult[]}|null>;restore(tree:string,id:string):Promise<BundleResult[]|null>};
export function parseBundle(answer:string,allowed:string[]):BundleChange[]|undefined{
  if(answer.length>500000)return;
  const blocks=[...answer.matchAll(/```(?:json)?\s*\n([\s\S]*?)\n```/g)];
  if(blocks.length!==1)return;
  try{
    const value=JSON.parse(blocks[0][1]);
    if(!Array.isArray(value.files)||!value.files.length||value.files.length>8)return;
    const seen=new Set<string>();let size=0;
    for(const f of value.files){if(!f||typeof f.path!=='string'||!allowed.includes(f.path)||seen.has(f.path)||typeof f.text!=='string'||f.text.includes('\0')||(size+=f.text.length)>400000)return;seen.add(f.path)}
        return value.files.map((f:BundleChange)=>({path:f.path,text:f.text}));
  }catch{return}
}
