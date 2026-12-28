import type { Provider } from './types';

// Each answer can be checked locally. Never evaluate generated code, or use a
// paid judge model. Writing checks instruction adherence, not literary quality.
export const probes = {
  general: {
    prompt: 'LeenFlow benchmark 1. Reply with just the sum of 17 and 26 as digits, without punctuation.',
    pass: (s:string) => s.trim()==='43',
  },
  analysis: {
    prompt:'LeenFlow reasoning. Mia finished before Bo. Lin finished after Bo but before Ava. Write their names in finishing order, separated by commas, nothing else.',
    pass: (s:string)=>s.toLowerCase().replace(/\s/g,'')==='mia,bo,lin,ava',
  },
  coding:{
    prompt:'LeenFlow programming. What exact JSON does JavaScript JSON.stringify([1,2,3,4,5].filter(n=>n%2).map((n,i)=>n*i)) return? Reply only with the array.',
    pass:(s:string)=>s.replace(/\s/g,'')==='[0,3,10]',
  },
  writing:{
    prompt:'LeenFlow writing. Write an English invitation for a workshop. Exactly two nonempty lines, each 5 to 12 words. First line must contain the word workshop, second line the word Friday. No numbers.',
    pass:(s:string)=>{
      const lines=s.trim().split(/\r?\n/);
      return lines.length===2 && /\bworkshop\b/i.test(lines[0]) && /\bFriday\b/i.test(lines[1]) && !/\d/.test(s) && lines.every(line=>{const n=line.trim().split(/\s+/).length;return n>=5 && n<=12;});
    },
  },
};
export type Probe=keyof typeof probes;
export const probeKeys=Object.keys(probes) as Probe[];
export const matchProbe=(prompt:string)=>probeKeys.find(k=>probes[k].prompt===prompt);
export type Capability={ key:string; context:number; vision:boolean };
export const fingerprint=(p:Provider)=>JSON.stringify([p.id,p.kind,p.baseUrl,p.model]);
export function validateCapabilities(raw:Capability[]){
  if(!Array.isArray(raw)||raw.length>100||raw.some(v=>!v||typeof v.key!=='string'||!v.key||v.key.length>4096||!Number.isSafeInteger(v.context)||v.context<0||v.context>10000000||typeof v.vision!=='boolean')||new Set(raw.map(v=>v.key)).size!==raw.length)throw Error('模型能力配置无效。');
  return raw.map(({key,context,vision})=>({key,context,vision}));
}
export function demand(prompt:string){
  // Rough text-only estimate with room for instructions, not tokenization.
  const tokens=Math.ceil(prompt.length*0.35 + (prompt.match(/[^\x00-\x7f]/g)?.length??0)*0.9)+512;
  const complex=prompt.length>600 || /综合|推理|架构|多步|比较|分析|复杂|debug|analy[sz]e|architecture|compare|reasoning/i.test(prompt);
  const vision = /识图|看图|分析图片|图片分析|截图|图像识别|image analysis|analy[sz]e (?:an? |the )?image|screenshot|\bocr\b/i.test(prompt);
  return {tokens,complex,vision};
}
