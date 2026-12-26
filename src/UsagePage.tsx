import { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { summarize } from '../shared/usage';
import type { AgentTask,Locale } from '../shared/types';
import { studioText } from './studio-i18n';
import { translate } from './i18n';
export function UsagePage({tasks,locale}:{tasks:AgentTask[];locale:Locale}){
 const [filter,setFilter]=useState('');const groups=summarize(tasks);
 const s=(key:Parameters<typeof studioText>[1])=>studioText(locale,key);
 const visible=groups.filter(g=>`${g.model} ${g.name}`.toLowerCase().includes(filter.trim().toLowerCase()));
 const format=(n:number)=>n.toLocaleString(locale,{maximumFractionDigits:8});
 const total=visible.reduce((a,g)=>a+g.count,0);
 return <div className="page-content usage-page"><header className="page-title"><div><h1><ChartColumn size={24}/> {s('usage')}</h1><p>{s('metrics')}</p></div></header>
 <div className="studio-row"><input type="search" aria-label={translate(locale,'model')} placeholder={translate(locale,'model')} value={filter} onChange={e=>setFilter(e.target.value)}/><strong>{s('requests')} · {format(total)}</strong></div>
 {!visible.length&&<p className="empty-state">{translate(locale,'noHistory')}</p>}
 {visible.map(group=>{
 const stat=(value:{value:number;n:number},mean=false)=>value.n?`${format(mean?Math.round(value.value/value.n):value.value)}${value.n===group.count?'':` (${value.n}/${group.count})`}`:'—';
 return <article className="studio-sheet usage-group" key={group.id}><div className="studio-row"><strong>{group.name} · {group.model}</strong><small>{s('requests')} · {format(group.count)}</small></div>
 <dl>{[[s('tokens'),stat(group.total)],['Token ↓ / ↑',`${stat(group.input)} / ${stat(group.output)}`],[s('latency'),stat(group.first,true)],[s('duration'),stat(group.duration,true)],[s('cost'),stat(group.usd)]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></article>})}
 </div>
}
