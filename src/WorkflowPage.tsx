import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Bot, GripVertical, ListFilter, Plus, Puzzle, Trash2, Workflow } from 'lucide-react';
import { promptLimit } from '../shared/templates';
import { translate } from './i18n';
import { studioText } from './studio-i18n';
import { pluginText } from './plugin-i18n';
import { evaluateFlow,moveNode,type FlowNode,type NodeKind } from './studio';
import { inProgress, type StudioProps } from './ComparePage';

const icons = {step:Bot,condition:ListFilter,plugin:Puzzle};
const makeNode=(kind:NodeKind):FlowNode=>({id:crypto.randomUUID(),kind,text:'',model:'',plugin:''});
export function WorkflowPage({tasks,providers,plugins,localOnly,workspaceId,projectId,locale,onOpen,onError,onModels,onDirtyChange}:StudioProps & {onDirtyChange:(value:boolean)=>void}){
 const t=(key:Parameters<typeof translate>[1])=>translate(locale,key);
 const s=(key:Parameters<typeof studioText>[1])=>studioText(locale,key);
 const [nodes,setNodes]=useState(()=>[makeNode('step')]);
 const [input,setInput]=useState('');
 const [runs,setRuns]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false);
 const [preview,setPreview]=useState(false);
 const dragging=useRef<string | null>(null);
 const dirty = Boolean(input.trim() || nodes.length > 1 || nodes.some(n => n.text || n.model || n.plugin));
 useEffect(() => { onDirtyChange(dirty); }, [dirty,onDirtyChange]);
 const flow=evaluateFlow(input,nodes,runs,tasks);
 const current=nodes[flow.index];
 const enabled=providers.filter(p=>p.enabled&&(!localOnly||p.local));
 const options=plugins.filter(p=>p.enabled);
 const api=window.leenflow;
 const valid=!!input.trim() && nodes.some(n=>n.kind!=='condition') && nodes.every(n=>n.text.trim() && (n.kind==='condition'||(enabled.some(p=>p.id===n.model)&&(n.kind!=='plugin'||options.some(p=>p.id===n.plugin)))));
 const frozen=busy||preview;
 const model=enabled.find(p=>p.id===current?.model);
 const plugin=options.find(p=>p.id===current?.plugin);
 const prompt=flow.state==='next'?`${current.text.trim()}\n\n${s('before')}:\n${flow.value}`:'';
 function editNode(id:string,patch:Partial<FlowNode>){setNodes(list=>list.map(n=>n.id===id?{...n,...patch}:n));}
 async function create(){
  if(busy||!api||!model||!preview||flow.state!=='next'||!valid||prompt.length>promptLimit)return;
  setBusy(true);
  try{
   // Never run the next model on an effect. Each node is created only on a
   // click and passes through the ordinary model and per-tool approval UI.
   const task=await api.createTask({workspaceId,projectId,locale,localOnly,mode:'confirm',prompt,preferredProviderId:model.id,pluginIds:plugin?[plugin.id]:[]});
   setRuns(old=>({...old,[current.id]:task.id}));
   await api.startTask(task.id);
  }catch(error){onError(error);}finally{setBusy(false);}
 }
 return <div className="page-content flow-page">
  <header className="page-title"><div><h1><Workflow size={24}/> {s('flow')}</h1><p>{s('flowHint')}</p></div>{!enabled.length&&<button onClick={onModels}>{t('models')}</button>}</header>
  <div className="studio-sheet"><label>{s('input')}<textarea aria-label={s('input')} rows={3} disabled={frozen} maxLength={promptLimit} value={input} onChange={e=>setInput(e.target.value)}/></label></div>
  <ol className="flow-list">{nodes.map((node,i)=>{
    const Icon=icons[node.kind];const task=tasks.find(item=>item.id===runs[node.id]);const status=task?.turns?.[0]?.status??task?.status;
    return <li key={node.id} className="studio-sheet flow-node" aria-current={preview&&i===flow.index?'step':undefined}
      onDragOver={e=>{if(!frozen&&dragging.current)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(!frozen)setNodes(moveNode(nodes,nodes.findIndex(n=>n.id===dragging.current),i));dragging.current=null;}}>
     <div className="studio-row"><span className="flow-handle" draggable={!frozen} onDragStart={e=>{e.dataTransfer.setData('text/plain',node.id);dragging.current=node.id;}} onDragEnd={()=>dragging.current=null}><GripVertical size={16}/> {i+1} <Icon size={17}/> {s(node.kind)}</span>
     {task&&status?<button onClick={()=>onOpen(task)}>{t(status==='awaiting-approval'?'awaiting':status)} · {s('open')}</button>:!frozen&&<div className="flow-actions">
      <button className="icon-button" aria-label={s('up')} disabled={!i} onClick={()=>setNodes(moveNode(nodes,i,i-1))}><ArrowUp size={16}/></button>
      <button className="icon-button" aria-label={s('down')} disabled={i===nodes.length-1} onClick={()=>setNodes(moveNode(nodes,i,i+1))}><ArrowDown size={16}/></button>
      <button className="icon-button" aria-label={t('remove')} disabled={nodes.length===1} onClick={()=>setNodes(nodes.filter(n=>n.id!==node.id))}><Trash2 size={16}/></button></div>}
     </div>
     <div className="flow-fields">
      {node.kind!=='condition'&&<select aria-label={t('recipient')} disabled={frozen} value={node.model} onChange={e=>editNode(node.id,{model:e.target.value})}><option value="">{t('recipient')}</option>{enabled.map(p=><option key={p.id} value={p.id}>{p.name} · {p.model}</option>)}</select>}
      {node.kind==='plugin'&&<select aria-label={s('plugin')} disabled={frozen} value={node.plugin} onChange={e=>editNode(node.id,{plugin:e.target.value})}><option value="">{pluginText(locale,'plugins')}</option>{options.map(p=><option key={p.id} value={p.id}>{p.kind} · {p.name}</option>)}</select>}
      <input aria-label={s(node.kind==='condition'?'condition':'rule')} disabled={frozen} maxLength={2000} value={node.text} placeholder={s(node.kind==='condition'?'condition':'rule')} onChange={e=>editNode(node.id,{text:e.target.value})}/>
     </div>
     {node.kind==='plugin'&&!options.length&&<p className="muted">{pluginText(locale,'empty')}</p>}
    </li>})}</ol>
  {!preview?<div className="flow-actions">{(['step','condition','plugin'] as const).map(kind=><button key={kind} disabled={nodes.length>=8} onClick={()=>setNodes([...nodes,makeNode(kind)])}><Plus size={14}/>{s(kind)}</button>)}<button className="primary flow-preview" disabled={!api||!valid} onClick={()=>setPreview(true)}>{s('next')}</button></div>:
   <div className="studio-sheet flow-review">
   <div className="studio-row"><strong role="status">{flow.state==='done'?t('completed'):flow.state==='stale'?s('stale'):flow.state==='blocked'?s('blocked'):flow.state==='task'?t(flow.round.status==='awaiting-approval'?'awaiting':flow.round.status):`${flow.index+1} · ${s('next')}`}</strong>
    <button disabled={busy||(flow.state==='task'&&inProgress(flow.round.status))} onClick={()=>{setPreview(false);setRuns({});setNodes(nodes.map(n=>({...n,plugin:''})));}}>{s('again')}</button></div>
   {flow.state==='next'&&<><p>{t('recipient')}: {model?`${model.name} · ${model.model} · ${model.baseUrl}`:t('noModels')}</p>
    {plugin&&<><p>{plugin.name} · {plugin.kind==='mcp'?plugin.url:plugin.description}</p><p className="plugin-warning">{pluginText(locale,'selectHint')}</p></>}
    <pre>{prompt}</pre>{prompt.length>promptLimit&&<p role="alert">{prompt.length} &gt; {promptLimit}</p>}
    <button className="primary flow-run" disabled={!valid||busy||prompt.length>promptLimit} onClick={create}>{s('run')}</button></>}
   {flow.state==='task'&&<button className="primary" onClick={()=>onOpen(flow.task)}>{s('open')}</button>}
   {flow.state==='done'&&<pre>{flow.value}</pre>}
  </div>}
 </div>
}
