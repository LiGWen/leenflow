import {useState} from 'react';import type {Locale} from '../shared/types';import type {GitStatus} from '../shared/git';
import {conflicted,syncLabels,type SyncAction} from '../shared/git-sync';
export function GitPanel({tree,locale,onError,dirty,onConflict}:{tree:string;locale:Locale;onError:(e:unknown)=>void;dirty:boolean;onConflict:(path:string)=>Promise<void>}){
 const api=window.leenflow?.git,L=(a:string,b:string)=>locale.startsWith('zh')?a:b;
 const [state,setState]=useState<GitStatus|null>(),[diff,setDiff]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[branch,setBranch]=useState('');
 async function action(fn:()=>Promise<unknown>){setBusy(true);try{await fn()}catch(e){onError(e)}finally{setBusy(false)}}
 const [note,notify]=useState('');
 const [comparison,compare]=useState<{path:string;ours:string|null;theirs:string|null}>();
 const sync=(input:SyncAction)=>void action(async()=>{
  compare(undefined);setDiff('');notify('');const result=await api!.sync(tree,input);
  notify(L(...syncLabels[result] as [string,string]));
  if(result!=='cancelled')setState(await api!.status(tree));
 });
 return <section className="runtime-panel git-panel"><h2>{L('Git 版本管理','Git version control')}</h2>
 <p>{L('同步 origin 同名分支。拉取会合并到当前分支，请先保存并提交改动。只支持无凭据 HTTPS 或本地目录。不强推；解决冲突后需提交。','Sync the current branch with origin. Pull merges changes. Save and commit first. Credential-free HTTPS or local directory only. No force push. Commit after resolving conflicts.')}</p>
 <div className="studio-row">
 <button disabled={busy||!api||dirty} onClick={()=>sync({kind:'pull'})}>{L('拉取并合并','Pull and merge')}</button>
 <button disabled={busy||!api} onClick={()=>sync({kind:'push'})}>{L('推送当前分支','Push current branch')}</button>
 <button disabled={busy||!api||dirty} onClick={()=>sync({kind:'abort'})}>{L('中止合并','Abort merge')}</button>
 {busy&&<button onClick={()=>void api?.cancel(tree).catch(onError)}>{L('停止 Git 操作','Stop Git operation')}</button>}
 </div>
 {note&&<p role="status">{note}</p>}
 {dirty&&<p>{L('请先保存项目标签中的修改。','Save your project tabs first.')}</p>}
 <button disabled={busy||!api} onClick={()=>void action(async()=>{setState(await api!.status(tree));setDiff('')})}>{L('读取 / 刷新 Git 状态','Read / refresh Git status')}</button>
 {state&&<><h3>{state.branch}</h3><ul>{state.files.map((f,i)=><li key={i}><code>{f.index}{f.worktree} {f.path}</code><button disabled={busy} onClick={()=>void action(async()=>setDiff(await api!.diff(tree,f.path,false)))}>{L('工作区差异','Working diff')}</button><button disabled={busy} onClick={()=>void action(async()=>setDiff(await api!.diff(tree,f.path,true)))}>{L('暂存差异','Staged diff')}</button>{conflicted(f.index,f.worktree)?<div className="studio-row"><strong>{L('合并冲突','Merge conflict')}</strong><button disabled={busy||dirty} onClick={()=>void action(()=>onConflict(f.path))}>{L('打开冲突编辑器','Open conflict editor')}</button><button disabled={busy} onClick={()=>void action(async()=>{const pair=await api!.compare(tree,f.path);compare(pair?{path:f.path,...pair}:undefined)})}>{L('并排对比双方','Compare both sides')}</button>{comparison?.path===f.path&&<div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:10,width:'100%'}}>{(['ours','theirs'] as const).map(side=><div key={side}><strong>{side==='ours'?L('当前分支','Current'):L('传入分支','Incoming')}</strong><pre tabIndex={0} className="runtime-output">{comparison[side]??L('（已删除）','(Deleted)')}</pre></div>)}</div>}{(['ours','theirs','resolved'] as const).map((kind,i)=><button key={kind} disabled={busy||dirty} onClick={()=>sync({kind,path:f.path})}>{L(['保留当前整份文件','保留传入整份文件','已手动解决并保存，暂存'][i],['Use current file','Use incoming file','Stage manually resolved file'][i])}</button>)}</div>:<>{f.worktree!==' '&&f.worktree!=='D'&&!f.path.endsWith('/')&&<button disabled={busy||dirty} onClick={()=>void action(async()=>{if(await api!.action(tree,{kind:'stage',paths:[f.path]}))setState(await api!.status(tree))})}>{L('暂存此文件','Stage file')}</button>}{f.index!==' '&&f.index!=='?'&&<button disabled={busy} onClick={()=>void action(async()=>{if(await api!.action(tree,{kind:'unstage',paths:[f.path]}))setState(null)})}>{L('取消暂存','Unstage')}</button>}</>}</li>)}</ul>
 <div className="studio-row"><input aria-label={L('Git 提交说明','Git commit message')} maxLength={2000} value={message} onChange={e=>setMessage(e.target.value)}/><button disabled={busy||!message.trim()} onClick={()=>void action(async()=>{if(await api!.action(tree,{kind:'commit',message})){setMessage('');setState(null)}})}>{L('提交已有暂存','Commit staged files')}</button></div>
 <small>{L('预览提交身份：LeenFlow User <leenflow@localhost>。提交时不调用全局凭据与签名配置。','Preview commit identity: LeenFlow User <leenflow@localhost>. Global credentials and signing settings are not used.')}</small>
 <div className="studio-row"><input aria-label={L('新分支名称','New branch name')} value={branch} onChange={e=>setBranch(e.target.value)}/><button disabled={busy||!branch} onClick={()=>void action(async()=>{if(await api!.action(tree,{kind:'branch',name:branch})){setBranch('');setState(null)}})}>{L('创建分支（不切换）','Create branch (without switching)')}</button></div>
 <details><summary>{L('最近提交','Recent commits')}</summary>{state.history.map((h,i)=><p key={i}>{h}</p>)}</details></>}
 {diff&&<pre className="runtime-output" tabIndex={0}>{diff}</pre>}
 </section>;
}
