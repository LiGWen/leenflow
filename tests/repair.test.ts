import {it,expect} from 'vitest';
import {repairLoop} from '../shared/repair';
import type {Job} from '../shared/runtime';
const file={name:'demo.ts',relative:'demo.ts',text:'bad',group:'test'};
const job=(ok:boolean)=>({code:ok?0:1,state:ok?'done':'error',output:'error at line 2'} as Job);
const answer=(path:string,text:string)=>'```json\n'+JSON.stringify({files:[{path,text}]})+'\n```';
it('rechecks the exact build after applying a single-file repair',async()=>{
 let runs=0;
 expect(await repairLoop(file,{check(){},build:async()=>job(++runs>1),ask:async prompt=>{expect(prompt).toContain('line 2');return answer('demo.ts','correct')},apply:async(f,text)=>({...f,text})})).toBe(1);
 expect(runs).toBe(2);
});
it('bounds retries, rejects path changes and stops on cancellation',async()=>{
 let calls=0;const hooks={check(){},build:async()=>job(false),ask:async()=>answer('demo.ts',String(++calls)),apply:async()=>({...file,text:String(calls)})};
 await expect(repairLoop(file,hooks)).rejects.toThrow(/三轮/);expect(calls).toBe(3);
 await expect(repairLoop(file,{...hooks,ask:async()=>answer('other.ts','oops')})).rejects.toThrow(/单文件/);
 await expect(repairLoop(file,{...hooks,check(){throw Error('cancel')}})).rejects.toThrow(/cancel/);
});
