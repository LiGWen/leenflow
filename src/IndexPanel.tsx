import {useState} from 'react';
import type {IndexSummary,IndexHit,IndexKind,IndexResults} from '../shared/project-index';

const modes = [
  ['symbol','符号候选','Symbols'],['reference','引用候选','References'],['file','文件','Files'],['text','全文','Text'],
  ['definition','JS/TS 定义','JS/TS definitions'],['dependencies','JS/TS 文件依赖','JS/TS dependencies'],['dependents','JS/TS 被谁引用','JS/TS dependents'],
] as const;
export function IndexPanel({tree,onJump,onError,zh}:{tree:string;onJump:(hit:IndexHit)=>Promise<void>;onError:(e:unknown)=>void;zh:boolean}){
  const api=window.leenflow!.index;
  const L=(a:string,b:string)=>zh?a:b;
  const [status,setStatus]=useState<IndexSummary|null>(null),[term,setTerm]=useState(''),[kind,mode]=useState<IndexKind>('symbol');
  const [result,show]=useState<IndexResults>(),[busy,work]=useState(false),[origin,select]=useState<IndexHit>();
  const byPath=kind==='dependencies'||kind==='dependents';
  function reset(){show(undefined);select(undefined)}
  async function run(build:boolean,symbol?:IndexHit){
    if(busy)return;
    work(true);reset();
    try{
      if(build){setStatus(null);setStatus(await api.build(tree))}
      else if(symbol?.offset!==undefined){select(symbol);show(await api.usages(tree,symbol.id,symbol.offset))}
      else show(await api.query(tree,kind,term));
    }catch(e){onError(e)}finally{work(false)}
  }
  return <details className="index-panel"><summary>{L('工程索引','Project index')}</summary>
    <button disabled={busy} onClick={()=>void run(true)}>{status?L('增量更新索引','Update index'):L('构建本地索引','Build local index')}</button>
    {(status||busy)&&<button onClick={()=>void api.clear(tree).then(()=>{setStatus(null);reset()}).catch(onError)}>{L('停止并清除','Stop and clear')}</button>}
    {busy&&<small role="status">{L('处理中…','Working…')}</small>}
    {status&&<form onSubmit={e=>{e.preventDefault();void run(false)}}>
      <small>{L('已索引','Indexed')} {status.indexed} · {L('复用','Reused')} {status.reused} · {L('跳过','Skipped')} {status.skipped}{status.limited&&L(' · 目录已截断',' · Tree truncated')}</small>
      <select disabled={busy} aria-label={L('索引类型','Index type')} value={kind} onChange={e=>{mode(e.target.value as IndexKind);reset()}}>
        {modes.map(([key,cn,en])=><option key={key} value={key}>{L(cn,en)}</option>)}
      </select>
      <small>{byPath?L('输入相对路径或文件名，查找项目内直接依赖。','Enter a path to find direct project dependencies.'):kind==='definition'?L('查找定义后，选择其中一个查看语义引用。','Pick a definition to see semantic references.'):L('按磁盘快照匹配，符号和引用为词法候选。','Disk snapshot. Lexical matches only.')}</small>
      <input disabled={busy} aria-label={L('索引关键字','Index query')} maxLength={128} value={term} onChange={e=>{setTerm(e.target.value);reset()}}/>
      <button disabled={!term.trim()||busy}>{origin?L('返回定义列表','Back to definitions'):L('查找索引','Search index')}</button>
      {origin&&<small>{L('引用（含定义）','References including definition')}: {origin.path}:{origin.line}</small>}
      {result&&<small role="status">{result.hits.length}{result.more?'+':''} {L('条结果','matches')}</small>}
      <div className="project-tree">{result?.hits.map((h,i)=><div key={i}>
        <button type="button" onClick={()=>void onJump(h).catch(onError)}>{h.path}:{h.line} {h.preview}</button>
        {kind==='definition'&&!origin&&<button type="button" onClick={()=>void run(false,h)}>{L('查看语义引用','Show references')}</button>}
      </div>)}</div>
    </form>}
  </details>;
}
