import { useMemo, useState } from 'react';
import { conflictBlocks, resolveBlock, type Resolution } from '../shared/conflict-blocks';

type Props={text:string;zh:boolean;disabled:boolean;onChange:(text:string)=>void;onJump:(line:number)=>void};
export function ConflictEditor({text,zh,disabled,onChange,onJump}:Props){
  const [pos,select]=useState(0);
  const blocks=useMemo(()=>text.includes('<<<<<<<')?conflictBlocks(text):[],[text]);
  if(!blocks.length)return null;
  const index=Math.min(pos,blocks.length-1),block=blocks[index];
  const L=(cn:string,en:string)=>zh?cn:en;
  const apply=(choice:Resolution)=>{
    onChange(resolveBlock(text,block,choice));
    select(Math.max(0,Math.min(index,blocks.length-2)));
  };
  return <section className="conflict-editor" aria-label={L('按块解决冲突','Resolve by block')}>
    <div className="studio-row"><strong aria-live="polite">{L('冲突标记','Conflict markers')} {index+1} / {blocks.length}</strong>
      <button onClick={()=>onJump(block.line)}>{L('定位到行','Go to line')} {block.line}</button>
      <button disabled={!index} onClick={()=>select(index-1)}>{L('上一处','Previous')}</button>
      <button disabled={index+1===blocks.length} onClick={()=>select(index+1)}>{L('下一处','Next')}</button>
    </div>
    {block.base!==undefined&&<details><summary>{L('共同祖先','Common ancestor')}</summary><pre>{block.base}</pre></details>}
    <div className="editor-pair">{(['ours','theirs'] as const).map(side=><div key={side}>
      <button disabled={disabled} onClick={()=>apply(side)}>{side==='ours'?L('采用当前块','Accept current block'):L('采用传入块','Accept incoming block')}</button>
      <pre tabIndex={0}>{block[side]||L('（空）','(empty)')}</pre>
    </div>)}</div>
    <button disabled={disabled} onClick={()=>apply('both')}>{L('保留两块（当前在前）','Keep both (current first)')}</button>
    <small>{L(' 仅改编辑区并关闭自动保存。请检查结果、保存，再到 Git 面板暂存。',' Edits the buffer and turns off autosave. Review, save, then stage in Git.')}</small>
  </section>;
}
