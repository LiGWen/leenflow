import { expect,it } from 'vitest';
import { probes, fingerprint, matchProbe } from '../shared/benchmarks';
import { rank,defaultPolicy, validatePolicy,stats, type Sample } from '../shared/routing';
import { createPlan } from '../electron/planner';
const a={id:'a',name:'A',kind:'gemini' as const,baseUrl:'https://example.org',model:'text',local:false,enabled:true,hasApiKey:false};
const b={...a,id:'b',model:'other'};
const input={prompt:'hello',preferredProviderId:'',localOnly:false,mode:'auto' as const};
it('grades reasoning, code and constrained writing locally',()=>{
  expect(matchProbe(probes.coding.prompt)).toBe('coding');
  expect(probes.coding.pass('[0, 3, 10]')).toBe(true);
  expect(probes.coding.pass('console.log(0)')).toBe(false);
  expect(probes.analysis.pass('Mia, Bo, Lin, Ava')).toBe(true);
  expect(probes.writing.pass('Come to our writing workshop\nJoin us on Friday afternoon')).toBe(true);
  expect(probes.writing.pass('Workshop\nFriday')).toBe(false);
});
it('prefers tagged models for image questions without overriding budget or local preference',()=>{
  const policy={...defaultPolicy,profiles:[{key:fingerprint(b),context:0,vision:true}]};
  expect(rank([a,b],'general',policy,[],'分析图片')[0].provider.id).toBe('b');
  expect(rank([a,b],'general',policy,[],'hello')[0].provider.id).toBe('a');
  expect(rank([{...a,local:true},b],'general',{...policy,strategy:'local'},[],'OCR')[0].provider.id).toBe('a');
  const history:Sample[]=[{probe:undefined,step:{...createPlan(input,[b]).steps[0],status:'completed',requests:[{reported:{amount:1,currency:'USD'}}]}}];
  expect(rank([a,b],'general',{...policy,limit:0.5},history,'OCR')[0].provider.id).toBe('a');
});
it('applies limits by fingerprint and checks budget fields',()=>{
  const policy=validatePolicy({...defaultPolicy,profiles:[{key:fingerprint(a),context:1024,vision:true}],daily:1,monthly:5});
  expect(rank([a,b],'writing',policy,[],'文'.repeat(1000)).map(item=>item.provider.id)).toEqual(['b']);
  expect(rank([{...a,model:'new'}],'writing',policy,[],'文'.repeat(1000))).toHaveLength(1);
  for(const bad of [{daily:-1},{monthly:NaN},{profiles:[{key:'a',context:Infinity,vision:true}]}])expect(()=>validatePolicy({...policy,...bad})).toThrow();
});
it('uses the matching specialty and computes throughput from measured tokens',()=>{
  const history:Sample[]=[a,b].flatMap(p=>(['coding','analysis'] as const).map(probe=>({probe,step:{...createPlan(input,[p]).steps[0],status:'completed' as const,output:p===a?'Mia,Bo,Lin,Ava':'[0,3,10]',requests:[{firstMs:20,durationMs:1020,output:31}]}})));
  expect(stats(a,history,'USD').throughput).toBe(30);
  expect(rank([a,b],'coding',defaultPolicy,history)[0].provider.id).toBe('b');
  expect(rank([b,a],'analysis',defaultPolicy,history)[0].provider.id).toBe('a');
});
