import {useEffect,useRef,useState} from 'react';
import type {CodeFile} from '../shared/knowledge';
import {repairLoop} from '../shared/repair';
import type {StudioProps} from './ComparePage';
import {diffLines} from 'diff';

type Props=StudioProps&{tree:string;file?:CodeFile&{edited:string};onReload:(next:CodeFile)=>void};
type Gate={prompt?:string;before?:string;after?:string;accept:()=>void};
export function RepairPanel(props:Props){
 const {tree,file}=props, api=window.leenflow!;
 const L=(a:string,b:string)=>props.locale.startsWith('zh')?a:b;
 const [command,cmd]=useState(''),[shells,list]=useState<string[]>([]),[shell,choose]=useState('');
 const [model,setModel]=useState(''),[running,run]=useState(false),[message,status]=useState(''),[output,show]=useState('');
 const [gate,review]=useState<Gate>(),[snapshots,backup]=useState<{id:string;path:string}[]>([]);
 const enabled=props.providers.filter(p=>p.enabled&&(!props.localOnly||p.local));
 const target=enabled.find(p=>p.id===model)??enabled[0];
 const source=useRef(props);source.current=props;
 const stop=useRef<()=>void>(()=>{});
 useEffect(()=>{void api.runtime.shells(tree).then(rows=>{list(rows);choose(rows[0]??'')}).catch(props.onError);return()=>stop.current()},[tree]);
 useEffect(()=>{if(running)stop.current()},[file?.entryId,props.localOnly]);
 async function start(){
  if(running||!target||!file?.entryId||file.edited!==file.text)return;
  run(true);show('');let cancelled=false,job='',task='',rejectGate:(()=>void)|undefined;
  stop.current=()=>{cancelled=true;rejectGate?.();if(job)void api.runtime.stop(tree,job).catch(()=>{});if(task)void api.cancelTask(task).catch(()=>{})};
  const check=()=>{if(cancelled)throw Error(L('已停止。','Stopped.'));const f=source.current.file;if(!f||f.entryId!==file.entryId||f.edited!==f.text)throw Error(L('当前文件已变化，已停止。','File changed. Stopped.'))};
  const consent=(info:Omit<Gate,'accept'>)=>new Promise<void>((resolve,reject)=>{
    rejectGate=()=>reject(Error(L('已停止。','Stopped.')));
    review({...info,accept:()=>{review(undefined);rejectGate=undefined;resolve()}});
  });
  const ensureSource=async(current:CodeFile)=>{
   check();const disk=await api.openProjectFile(tree,current.entryId!);check();
   if(disk.revision!==current.revision)throw Error(L('磁盘内容已改变，请重新载入后验证。','Disk contents changed. Reload before checking.'));
  };
  let expected:CodeFile=file;
  let count=0;
  try{
   const result=await repairLoop(file,{
    check,
    build:async()=>{
     await ensureSource(expected);
     status(`${L('运行验证命令','Checking')} · ${++count}`);
     job=await api.runtime.start(tree,{command,shell})??'';
     if(!job)throw Error(L('已取消执行。','Command declined.'));
     for(;;){
      check();const row=(await api.runtime.jobs(tree)).find(r=>r.id===job);
      if(!row)throw Error('任务已关闭。');show(row.output);
      if(row.finished){job='';await ensureSource(expected);return row}
      await new Promise(r=>setTimeout(r,250));
     }
    },
    ask:async prompt=>{
     status(L('发送前检查源码和错误输出是否含敏感信息。','Review diagnostics and source before sending.'));
     await consent({prompt});await ensureSource(expected);
     task=await api.askFile({workspaceId:props.workspaceId,projectId:props.projectId,locale:props.locale,localOnly:props.localOnly,mode:'confirm',preferredProviderId:target.id,prompt});
     check();const pending=(await api.getState()).tasks.find(t=>t.id===task),step=pending?.steps[0];
     if(!step||step.providerId!==target.id||step.model!==target.model||step.connectionFingerprint!==`${target.kind}|${target.baseUrl}`||pending?.status!=='awaiting-approval')throw Error('接收模型已变化，请重新确认。');
     check();await api.approveStep(task);status(L('等待模型修复提案','Waiting for model'));
     for(;;){
      check();const row=(await api.getState()).tasks.find(t=>t.id===task);
      if(!row||row.turns?.length||['failed','cancelled'].includes(row.status))throw Error(row?.error||'模型请求已终止。');
      if(row.status==='completed'){task='';return row.steps[0].output}
      await new Promise(r=>setTimeout(r,350));
     }
    },
    apply:async(before,text)=>{
     status(L('审核修复差异','Review changes'));await consent({before:before.text,after:text});check();
     const saved=await api.bundle.apply(tree,[{path:before.relative!,id:before.entryId!,revision:before.revision!,text}]);
     if(!saved||saved.results[0]?.state!=='saved')throw Error(L('未写入修复，已停止。','Fix not saved. Stopped.'));
     backup(rows=>[...rows.slice(-4),{id:saved.id,path:before.relative!}]);
     const next=await api.openProjectFile(tree,before.entryId!);
     if(next.text!==text)throw Error('磁盘内容已改变，请重新载入。');
     expected=next;props.onReload(next);return next;
    }
   });
   status(`${L('验证通过，修复轮数','Check passed. Fixes')}: ${result}`);
  }catch(e){status(e instanceof Error?e.message:'已停止。')}
  finally{stop.current();stop.current=()=>{};review(undefined);run(false)}
 }
 return <section className="repair-panel runtime-panel"><h2>{L('编译与 AI 修错','Build and repair')}</h2>
  <p>{L('仅修改当前已保存的项目文件。验证失败后审核错误输出与源码，确认接收模型并审核差异。写入后自动发起同一命令的复验，每次执行均须批准，最多修复 3 轮。命令可访问项目外数据。','Current saved project file only. Review diagnostics and source before sending and approve each change. Each command requires approval and is not sandboxed. Up to 3 fixes.')}</p>
  <p>{file?.relative??L('请打开项目文件。','Open a project file.')}</p>
  <fieldset disabled={running} className="studio-row" style={{minWidth:0,border:0,padding:0}}>
   <select aria-label={L('验证解释器','Check shell')} value={shell} onChange={e=>choose(e.target.value)}>{shells.map(s=><option key={s}>{s}</option>)}</select>
   <input aria-label={L('验证命令','Check command')} className="runtime-command" maxLength={3000} placeholder="npm run build" value={command} onChange={e=>cmd(e.target.value)}/>
   <select aria-label={L('修复模型','Repair model')} value={target?.id??''} onChange={e=>setModel(e.target.value)}>{enabled.map(p=><option key={p.id} value={p.id}>{p.name} · {p.model}</option>)}</select>
   <button disabled={!shell||!command.trim()||!target||!file?.treeId||file.text!==file.edited} onClick={()=>void start()}>{L('开始验证与修复','Build and repair')}</button>
  </fieldset>
  {running&&<button onClick={()=>stop.current()}>{L('停止修复','Stop repair')}</button>}
  <p role="status">{message}</p>{output&&<pre className="runtime-output">{output}</pre>}
  {gate&&<>{gate.prompt?<><p>{target?.model} · {target?.baseUrl}</p><pre className="runtime-output">{gate.prompt}</pre></>:<div className="code-diff"><pre>{diffLines(gate.before!,gate.after!,{timeout:150,maxEditLength:1000})?.map((p,i)=><span key={i} className={p.added?'added':p.removed?'removed':''}>{p.added?'+ ':p.removed?'- ':' '}{p.value}</span>)??`- ${gate.before}\n+ ${gate.after}`}</pre></div>}
   <button className="primary" onClick={gate.accept}>{gate.prompt?L('确认发送修复请求','Send repair request'):L('应用修复并重新验证','Apply and recheck')}</button></>}
  {snapshots.length>0&&<button disabled={running||file?.edited!==file?.text||file?.relative!==snapshots.at(-1)?.path} onClick={async()=>{if(!file?.entryId)return;try{const result=await api.bundle.restore(tree,snapshots.at(-1)!.id);if(result?.[0]?.state==='saved'){backup(s=>s.slice(0,-1));props.onReload(await api.openProjectFile(tree,file.entryId));status(L('已恢复','Restored'))}}catch(e){props.onError(e)}}}>{L('撤销上一轮修复','Undo last fix')}</button>}
 </section>;
}
