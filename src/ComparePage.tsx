import { useState } from 'react';
import { Columns2, ArrowUpRight, Copy, Square, Check } from 'lucide-react';
import type { AgentTask, AppState, Locale, Provider } from '../shared/types';
import { promptLimit } from '../shared/templates';
import { translate } from './i18n';
import { studioText } from './studio-i18n';
import MessageOutput from './MessageOutput';
import { copyText } from './clipboard';

export interface StudioProps {
  locale:Locale; workspaceId:string; projectId?:string; tasks:AgentTask[]; providers:Provider[];
  plugins:AppState['plugins']; localOnly:boolean; onOpen:(task:AgentTask)=>void;
  onError:(error:unknown)=>void; onNotice:(message:string)=>void; onModels:()=>void;
}
// Follow-ups in chat must not replace the answer that was actually compared.
export function originalRound(task:AgentTask){return task.turns?.[0] ?? task;}
export const inProgress = (status:string) => ['ready','running','awaiting-approval'].includes(status);
export function ComparePage(props:StudioProps){
 const {locale,workspaceId,projectId,tasks,providers,onOpen,onError,onNotice}=props;
 const t=(key:Parameters<typeof translate>[1])=>translate(locale,key);
 const s=(key:Parameters<typeof studioText>[1])=>studioText(locale,key);
 const [prompt,setPrompt]=useState('');
 const [selected,setSelected]=useState<string[]>([]);
 const [ids,setIds]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const api=window.leenflow;
 const available=providers.filter(p=>p.enabled && (!props.localOnly || p.local));
 const recipients=available.filter(p=>selected.includes(p.id));
 const results=ids.map(id=>tasks.find(item=>item.id===id)).filter((item):item is AgentTask=>!!item);
 const locked=busy||results.some(task=>inProgress(originalRound(task).status));
 const ready=api&&!locked&&prompt.trim()&&recipients.length>=2&&recipients.length<=3;
 async function send(){
   if (!ready||!api) return;
   setBusy(true);
   try{setIds(await api.compareModels({workspaceId,projectId,locale,localOnly:props.localOnly,prompt,recipients:recipients.map(({id,kind,model,name,baseUrl})=>({id,kind,model,name,baseUrl}))}));}
   catch(error){onError(error);}finally{setBusy(false);}
 }
 return <div className="page-content compare-page">
   <header className="page-title"><div><h1><Columns2 size={24}/> {s('compare')}</h1><p>{s('compareHint')}</p></div>
   {available.length<2 && <button onClick={props.onModels}>{t('models')} <ArrowUpRight size={15}/></button>}</header>
   <div className="studio-sheet">
   <div className="studio-row"><strong>{t('recipient')} · {recipients.length}/3</strong>{props.localOnly&&<span className="status">{t('localOnly')}</span>}</div>
   <div className="compare-picks">{available.map(p=>{
     const chosen=selected.includes(p.id);
     return <label key={p.id} className={chosen?'selected':''}><input type="checkbox" checked={chosen} disabled={locked||(!chosen&&recipients.length>=3)} onChange={()=>setSelected(chosen?selected.filter(id=>id!==p.id):[...recipients.map(r=>r.id),p.id])}/><span><strong>{p.name}</strong> · {p.model}<small>{p.local?t('local'):t('cloud')} · {p.baseUrl}</small></span></label>
   })}</div>
   {!available.length&&<p className="muted">{t('noModels')}</p>}
   <textarea aria-label={s('compare')} maxLength={promptLimit} rows={3} value={prompt} disabled={locked} placeholder={t('placeholder')} onChange={e=>setPrompt(e.target.value)}/>
   <div className="studio-row"><small>{prompt.length.toLocaleString(locale)} / {promptLimit.toLocaleString(locale)}</small><button className="primary compare-send" disabled={!ready} onClick={send}><Check size={16}/>{s('start')}</button></div>
   </div>
   {results.length>0&&<><p className="compare-question">{originalRound(results[0]).prompt}</p><div className="compare-answers" style={{gridTemplateColumns:`repeat(${results.length}, minmax(250px,1fr))`}}>
     {results.map(task=>{const round=originalRound(task);const step=round.steps[0];return <article className="studio-sheet compare-answer" key={task.id}>
       <div className="studio-row"><strong>{step.providerName}</strong><span role="status" className={`status ${round.status}`}>{t(round.status==='awaiting-approval'?'awaiting':round.status)}</span></div><small>{step.model}</small>
       <div className="compare-output">{step.output?<MessageOutput text={step.output} locale={locale} onError={onError} onNotice={onNotice}/>:inProgress(round.status)&&<p>{t('noOutput')}</p>}{step.error&&<p role="alert">{step.error}</p>}</div>
       <div className="studio-row"><button onClick={()=>onOpen(task)}>{s('open')}<ArrowUpRight size={15}/></button>
       {inProgress(round.status)?<button aria-label={t('stop')} onClick={()=>void api?.cancelTask(task.id).catch(onError)}><Square size={14}/></button>:<button disabled={!step.output} aria-label={t('copy')} title={t('copy')} onClick={()=>void copyText(step.output).then(()=>onNotice(t('copied'))).catch(onError)}><Copy size={15}/></button>}</div>
     </article>})}
   </div></>}
 </div>
}
