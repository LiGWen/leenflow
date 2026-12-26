import type { AgentTask } from '../shared/types';
import type { Plugin } from '../shared/plugins';

export type NodeKind = 'step'|'condition'|'plugin';
export type FlowNode = { id:string; kind:NodeKind; text:string; model:string; plugin:string };
export function moveNode(nodes:FlowNode[],from:number,to:number){
  if(!nodes[from]||!nodes[to]||from===to) return nodes;
  const next=[...nodes]; next.splice(to,0,...next.splice(from,1)); return next;
}
// Recompute from task IDs rather than keeping a second copy of deleted answers.
export function evaluateFlow(input:string, nodes:FlowNode[], runs:Record<string,string>, tasks:AgentTask[]){
  let value=input;
  for(const [index,node] of nodes.entries()){
    if(node.kind==='condition'){
      if(!node.text.trim() || !value.includes(node.text.trim())) return {state:'blocked',index,value} as const;
      continue;
    }
    const id=runs[node.id];
    if(!id)return {state:'next',index,value} as const;
    const task=tasks.find(t=>t.id===id);
    if(!task)return {state:'stale',index,value:''} as const;
    const round=task.turns?.[0]??task;
    if(round.status!=='completed')return {state:'task',task,round,index,value} as const;
    value=round.steps.at(-1)?.output??'';
    if(!value.trim())return {state:'blocked',index,value} as const;
  }
  return {state:'done',index:nodes.length,value} as const;
}
export function catalogMatch(plugin:Plugin,query:string,kind:string,enabled:string){
 if(kind && plugin.kind!==kind)return false;
 if(enabled && (enabled==='enabled')!==plugin.enabled)return false;
 const needle=query.trim().toLowerCase();
 if(!needle)return true;
 const fields=plugin.kind==='mcp'?[plugin.url,...plugin.tools.flatMap(tool=>[tool.name,tool.description])]:[plugin.description];
 return [plugin.name,...fields].some(text=>text.toLowerCase().includes(needle));
}
