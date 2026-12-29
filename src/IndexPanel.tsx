import {useState} from 'react';
import type {IndexSummary,IndexHit,IndexKind} from '../shared/project-index';
export function IndexPanel({tree,onJump,onError,zh}:{tree:string;onJump:(hit:IndexHit)=>Promise<void>;onError:(e:unknown)=>void;zh:boolean}){
  const api=window.leenflow!.index;
  const L=(a:string,b:string)=>zh?a:b;
  const [status,setStatus]=useState<IndexSummary|null>(null),[term,setTerm]=useState(''),[kind,mode]=useState<IndexKind>('symbol');
  const [result,show]=useState<{hits:IndexHit[];more:boolean}>(),[busy,work]=useState(false);
  async function run(build:boolean){
    work(true);show(undefined);
    try{if(build){setStatus(null);setStatus(await api.build(tree))}else show(await api.query(tree,kind,term))}
    catch(e){onError(e)}finally{work(false)}
  }
  return <details className="index-panel"><summary>{L('工程索引','Project index')}</summary>
    <button disabled={busy} onClick={()=>void run(true)}>{status?L('重建索引','Rebuild index'):L('构建本地索引','Build local index')}</button>
    {(status||busy)&&<button onClick={()=>void api.clear(tree).then(()=>{setStatus(null);show(undefined)}).catch(onError)}>{L('停止并清除','Stop and clear')}</button>}
    {busy&&<small role="status">{L('处理中…','Working…')}</small>}
    {status&&<form onSubmit={e=>{e.preventDefault();void run(false)}}>
      <small>{L('已索引','Indexed')} {status.indexed} · {L('跳过','Skipped')} {status.skipped}{status.limited&&L(' · 目录已截断',' · Tree truncated')}<br/>{L('按磁盘快照匹配，符号和引用为词法候选。','Disk snapshot. Lexical matches only.')}</small>
      <select aria-label={L('索引类型','Index type')} value={kind} onChange={e=>{mode(e.target.value as IndexKind);show(undefined)}}>
        {['symbol','reference','file','text'].map((k,i)=><option key={k} value={k}>{zh?['符号','引用','文件','全文'][i]:k}</option>)}
      </select>
      <input aria-label={L('索引关键字','Index query')} maxLength={128} value={term} onChange={e=>{setTerm(e.target.value);show(undefined)}}/>
      <button disabled={!term.trim()||busy}>{L('查找索引','Search index')}</button>
      {result&&<small>{result.hits.length}{result.more?'+':''} {L('条结果','matches')}</small>}
      <div className="project-tree">{result?.hits.map(h=><button type="button" key={h.id+':'+h.line} onClick={()=>void onJump(h).catch(onError)}>{h.path}:{h.line} {h.preview}</button>)}</div>
    </form>}
  </details>;
}
