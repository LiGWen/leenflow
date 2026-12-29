export type Resolution = 'ours' | 'theirs' | 'both';
export type ConflictBlock = {start:number;end:number;line:number;ours:string;theirs:string;base?:string};

// Match complete marker lines, retaining original line endings and untouched text.
// Ambiguous, nested and incomplete blocks require manual editing.
export function conflictBlocks(text:string):ConflictBlock[] {
  const blocks:ConflictBlock[]=[];
  let start=-1, line=0, first=0, ancestor=-1, incoming=-1, ours='', base:string|undefined;
  const markers=/^(<{7}|\|{7}|={7}|>{7})(?: [^\r\n]*)?(?:\r?\n|$)/gm;
  let previous=0, lineNo=1;
  for(const match of text.matchAll(markers)) {
    const pos=match.index!, after=pos+match[0].length;
    for(let i=previous;i<pos;i++)if(text[i]==='\n')lineNo++;
    previous=pos;
    switch(match[1][0]){
      case '<':
        if(start>=0)return [];
        start=pos;line=lineNo;first=after;ancestor=incoming=-1;base=undefined;break;
      case '|':
        if(start<0||ancestor>=0||incoming>=0)return [];
        ours=text.slice(first,pos);ancestor=after;break;
      case '=':
        if(start<0||incoming>=0||match[0].trim()!=='=======')return [];
        if(ancestor>=0)base=text.slice(ancestor,pos);else ours=text.slice(first,pos);
        incoming=after;break;
      case '>':
        if(start<0||incoming<0||blocks.length>=500)return [];
        blocks.push({start,end:after,line,ours,base,theirs:text.slice(incoming,pos)});
        start=-1;break;
    }
  }
  return start<0?blocks:[];
}
export function resolveBlock(text:string,block:ConflictBlock,choice:Resolution){
  const replacement=choice==='both'?block.ours+block.theirs:block[choice];
  return text.slice(0,block.start)+replacement+text.slice(block.end);
}
