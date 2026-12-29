import { useEffect, useState } from 'react';
import type { Locale } from '../shared/types';
import type { Job, Tool } from '../shared/runtime';
import { profileCommand, type ProjectProfiles } from '../shared/project-runtime';
import './runtime.css';
export function RuntimePanel({tree,locale,onError}:{tree:string;locale:Locale;onError:(error:unknown)=>void}) {
  const zh=locale.startsWith('zh'); const L=(cn:string,en:string)=>zh?cn:en;
  const api=window.leenflow?.runtime;
  const [shells,setShells]=useState<string[]>([]),[shell,setShell]=useState('');
  const [command,setCommand]=useState(''),[history,setHistory]=useState<string[]>([]);
  const [jobs,setJobs]=useState<Job[]>([]),[selected,select]=useState(''),[busy,setBusy]=useState(false);
  const [env,setEnv]=useState<{name:Tool;folders:string[]}[]>(),[toolDir,setToolDir]=useState('');
  const [profiles,setProfiles]=useState<ProjectProfiles|null>();
  const [log,setLog]=useState<string[]>([]);
  useEffect(()=>{
    let alive=true, fetching=false;
    setJobs([]);setEnv(undefined);setToolDir('');setHistory([]);setCommand('');setLog([]);select('');
    void api?.shells(tree).then(list=>{if(alive){setShells(list);setShell(list[0]??'')}}).catch(onError);
    const poll=async()=>{if(!api||fetching)return;fetching=true;try{const rows=await api.jobs(tree);if(alive)setJobs(rows)}catch{}finally{fetching=false}};
    void poll();const timer=setInterval(()=>void poll(),750);
    return()=>{alive=false;clearInterval(timer)};
  },[tree,api]);
  async function run(){if(!api||busy||!command.trim())return;setBusy(true);try{
    const id=await api.start(tree,{command,shell,...(toolDir?{toolDir}:{})});
    if(id){select(id);setHistory(h=>[command,...h.filter(c=>c!==command)].slice(0,30));setJobs(await api.jobs(tree))}
  }catch(e){onError(e)}finally{setBusy(false)}}
  const job=jobs.find(j=>j.id===selected)??jobs.at(-1);
  return <section className="runtime-panel" aria-label={L('项目命令与环境','Project commands and environments')}>
    <h2>{L('项目命令与环境','Project commands and environments')}</h2>
    <p>{L('命令以当前用户身份运行，可访问项目外文件和网络。每次执行需要系统窗口确认。当前为非交互命令面板，不支持密码输入或全屏终端程序。','Commands run as your user and can access files outside this folder and the network. Every launch needs native confirmation. This non-interactive panel does not accept passwords or full-screen terminal applications.')}</p>
    <div className="studio-row">
      <select aria-label={L('命令解释器','Command shell')} value={shell} onChange={e=>setShell(e.target.value)}>{shells.map(s=><option key={s}>{s}</option>)}</select>
      <button disabled={busy||!api} onClick={()=>{setBusy(true);void api?.environments(tree).then(setEnv).catch(onError).finally(()=>setBusy(false))}}>{L('检测开发工具（不执行）','Detect tools (without executing)')}</button>
      <select aria-label={L('优先工具目录','Preferred tools directory')} value={toolDir} onChange={e=>setToolDir(e.target.value)}><option value="">{L('系统 PATH','System PATH')}</option>{[...new Set(env?.flatMap(r=>r.folders)??[])].map(p=><option key={p}>{p}</option>)}</select>
    </div>
    {env&&<details open><summary>{L('发现的工具路径，不代表版本或可用性已验证','Discovered paths; versions and functionality are not verified')}</summary><ul>{env.map(r=><li key={r.name}><strong>{r.name}</strong> · {r.folders.join(' · ')||L('未发现','Not found')}</li>)}</ul></details>}
    <div className="run-profiles"><button disabled={busy||!api} onClick={()=>{setBusy(true);void api?.profiles(tree).then(setProfiles).catch(onError).finally(()=>setBusy(false))}}>{L('识别项目及运行配置','Detect project and run profiles')}</button>
      {profiles&&<><p>{profiles.types.join(' · ')||L('未识别项目类型','Project type unknown')}</p><p>{L('选择配置仅填入命令，仍需点击运行并确认；安装依赖可能联网并执行安装脚本。运行前请保存文件。','Choosing a profile only fills the command. Run and approve it separately. Installing dependencies may access the network and execute scripts. Save files first.')}</p><div className="studio-row">{profiles.profiles.map(p=><button key={p.id} title={p.kind} onClick={()=>{try{setCommand(profileCommand(p,shell))}catch(e){onError(e)}}}>{p.label}</button>)}</div>{profiles.notes.map((n,i)=><small key={i}>{n}<br/></small>)}</>}
    </div>
    <form className="studio-row" onSubmit={e=>{e.preventDefault();void run()}}>
      <input className="runtime-command" aria-label={L('项目命令','Project command')} placeholder={L('例如 npm run dev 或 javac Main.java','For example: npm run dev or javac Main.java')} value={command} maxLength={3000} onChange={e=>setCommand(e.target.value)}/>
      <button className="primary" disabled={busy||!shell||!command.trim()}>{busy?L('等待确认','Awaiting confirmation'):L('运行命令','Run command')}</button>
    </form>
    {!!history.length&&<select aria-label={L('本次命令历史','Session command history')} value="" onChange={e=>setCommand(e.target.value)}><option value="">{L('选择历史命令，不自动执行','Choose a previous command without running')}</option>{history.map((h,i)=><option key={i}>{h}</option>)}</select>}
    <div className="runtime-tabs" role="tablist" aria-label={L('任务标签','Job tabs')}>{jobs.map(j=><button key={j.id} role="tab" aria-selected={j.id===job?.id} onClick={()=>select(j.id)}>{j.title} · {j.state}{j.code!==undefined?` (${j.code})`:''}</button>)}</div>
    {job&&<><div className="studio-row"><code>{job.command}</code><span>{L('耗时','Duration')}: {Math.round(((job.finished??Date.now())-job.started)/1000)}s</span><button disabled={!['running','stopping'].includes(job.state)||job.state==='stopping'} onClick={()=>void api?.stop(tree,job.id).catch(onError)}>{L('停止进程树','Stop process tree')}</button></div><pre className="runtime-output" tabIndex={0} aria-label={L('命令输出','Command output')}>{job.output||L('等待输出…','Waiting for output…')}</pre></>}
    <details onToggle={e=>{if(e.currentTarget.open)void api?.log(tree).then(setLog).catch(onError)}}><summary>{L('命令操作记录（当前会话）','Command audit (current session)')}</summary>{log.map((r,i)=><p key={i}>{r}</p>)}</details>
  </section>;
}
