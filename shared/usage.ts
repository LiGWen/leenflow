import type { AgentTask, ProviderKind, TaskStep } from './types';

export interface Meter {
 input?:number;output?:number;total?:number;usd?:number;durationMs?:number;firstMs?:number;
}
// Stream events carry cumulative snapshots, not increments. Never store arbitrary metadata.
export function updateMeter(m:Meter,kind:ProviderKind,payload:any){
 const u=kind==='gemini'?payload?.usageMetadata:payload?.usage??payload?.message?.usage;
 if(!u||typeof u!=='object')return;
 const tokens=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=1_000_000_000;
 const input=kind==='gemini'?u.promptTokenCount:kind==='anthropic'?u.input_tokens:u.prompt_tokens;
 const output=kind==='gemini'?u.candidatesTokenCount:kind==='anthropic'?u.output_tokens:u.completion_tokens;
 const total=kind==='gemini'?u.totalTokenCount:u.total_tokens;
 if(tokens(input))m.input=input;
 if(tokens(output))m.output=output;
 if(tokens(total))m.total=total;
 // Only accept an explicitly denominated USD value, never infer currency from `cost`.
 const cost=u.cost_usd??(u.currency==='USD'?u.cost:undefined);
 if(typeof cost==='number'&&Number.isFinite(cost)&&cost>=0&&cost<1e9)m.usd=cost;
}
export async function measure<T>(step:TaskStep,emit:(text:string)=>void,request:(onChunk:(text:string)=>void,meter:Meter)=>Promise<T>){
 const m:Meter={}; (step.requests??=[]).push(m);const start=performance.now();
 try{return await request(text=>{if(text)m.firstMs??=Math.round(performance.now()-start);emit(text);},m);}
 finally{m.durationMs=Math.round(performance.now()-start);}
}
export function summarize(tasks:AgentTask[]){
 const groups=new Map<string,{name:string;model:string;meters:Meter[]}>();
 for(const task of tasks)for(const round of [...(task.turns??[]),task])for(const step of round.steps){
  if(!step.requests?.length)continue;
  const id=JSON.stringify([step.providerId,step.connectionFingerprint,step.model]);
  const group=groups.get(id)??{name:step.providerName,model:step.model,meters:[] as Meter[]};
  group.meters.push(...step.requests);groups.set(id,group);
 }
 return Array.from(groups,([id,group])=>{
  function sum(key:keyof Meter){const values=group.meters.map(m=>key==='total'&&m.total===undefined&&m.input!==undefined&&m.output!==undefined?m.input+m.output:m[key]).filter((n):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0);return {value:values.reduce((a,b)=>a+b,0),n:values.length};}
  return {id,name:group.name,model:group.model,count:group.meters.length,input:sum('input'),output:sum('output'),total:sum('total'),usd:sum('usd'),duration:sum('durationMs'),first:sum('firstMs')};
 });
}
