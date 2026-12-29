import {useState,useRef,useEffect} from 'react';
import {Terminal} from '@xterm/xterm';
import {FitAddon} from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import type {Locale} from '../shared/types';
export function TerminalPanel({tree,locale,onError}:{tree:string;locale:Locale;onError:(e:unknown)=>void}){
 const api=window.leenflow!, L=(a:string,b:string)=>locale.startsWith('zh')?a:b;
 const host=useRef<HTMLDivElement>(null);
 const [shells,setShells]=useState<string[]>([]),[shell,setShell]=useState(''),[id,setId]=useState(''),[busy,wait]=useState(false),[closed,close]=useState(false);
 useEffect(()=>{void api.runtime.shells(tree).then(list=>{setShells(list);setShell(list[0]??'')}).catch(onError)},[tree]);
 useEffect(()=>{
  if(!id)return;
  const node=host.current!;
  let active=true,reading=false;
  const term=new Terminal({fontSize:15,lineHeight:1.2,scrollback:3000,allowProposedApi:false,theme:{background:'#151921',foreground:'#e8eaf0'}});
  const fit=new FitAddon();term.loadAddon(fit);term.open(node);
  const resize=()=>{if(node.clientWidth>60&&node.clientHeight>50)fit.fit()};
  const observer=new ResizeObserver(resize);observer.observe(node);
  term.onResize(({cols,rows})=>void api.terminal.resize(tree,id,cols,rows).catch(onError));
  term.onData(data=>{if(active)void api.terminal.write(tree,id,data).catch(onError)});
  resize();term.focus();
  const timer=setInterval(async()=>{
    if(!active||reading)return;reading=true;
    try{const result=await api.terminal.read(tree,id);if(!active)return;
      if(result.data)term.write(result.data);
      if(result.closed){active=false;close(true);clearInterval(timer);term.options.disableStdin=true}
    }catch(error){if(active){active=false;close(true);onError(error);clearInterval(timer)}}finally{reading=false}
  },45);
  return()=>{active=false;clearInterval(timer);observer.disconnect();term.dispose();void api.terminal.stop(tree,id).catch(()=>{})};
 },[id,tree]);
 const running=!!id&&!closed;
 return <section className="runtime-panel terminal-panel"><h2>{L('交互终端','Interactive terminal')}</h2>
  <p>{L('授权后，输入和粘贴会直接交给系统执行，不逐条确认。30 分钟无输入自动结束。','Commands and pasted text go directly to the shell. Ends after 30 minutes without input.')}</p>
  <div className="studio-row"><select aria-label={L('终端解释器','Terminal shell')} disabled={running||busy} value={shell} onChange={e=>setShell(e.target.value)}>{shells.map(s=><option key={s}>{s}</option>)}</select>
  <button disabled={busy||!shell} onClick={async()=>{wait(true);try{if(running)await api.terminal.stop(tree,id);else{const next=await api.terminal.start(tree,shell);if(next){close(false);setId(next)}}}catch(e){onError(e)}finally{wait(false)}}}>{running?L('停止终端','Stop terminal'):L('启动终端','Start terminal')}</button></div>
  {id&&<div ref={host} style={{height:340,marginTop:10,padding:8,overflow:'hidden',background:'#151921'}}/>}
  {closed&&<small role="status">{L('终端已结束','Terminal closed')}</small>}
 </section>;
}
