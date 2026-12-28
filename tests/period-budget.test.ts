import { expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { AppStore } from '../electron/store';
import { TaskEngine } from '../electron/task-engine';
import { defaultPolicy } from '../shared/routing';
import { localDay, reservePeriod, readPeriods } from '../electron/period-budget';
const policy={...defaultPolicy,daily:1,monthly:2};
it('uses local dates, fails closed on unpriced calls, and rolls over natural periods',()=>{
  const day=new Date(2026,10,30,23,59);
  const id=crypto.randomUUID();
  const date=localDay(day);
  const rows=[{id,date,cost:{amount:1,currency:'USD' as const}}];
  expect(()=>reservePeriod(rows,policy,0,day)).toThrow(/每日/);
  expect(()=>reservePeriod([{id,date}],policy,0,day)).toThrow(/未知/);
  expect(()=>reservePeriod(rows,{...policy,daily:0},1.01,day)).toThrow(/每月/);
  expect(readPeriods(rows,new Date(2026,11,1))).toEqual([]);
  expect(()=>readPeriods([{id,date,cost:{amount:-1,currency:'USD'}}])).toThrow();
});
it('persists reservations before a call, reconciles invoices and never resets after chat deletion/restart',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'lf-period-'));
  try{
    const open=()=>new AppStore(dir,{available:()=>false,encrypt:()=>'',decrypt:()=>''});
    const store=open();
    store.updateSettings({policy,persistHistory:false});
    store.saveProvider({name:'mock',kind:'openai-compatible',baseUrl:'http://localhost:9800',model:'fake',enabled:true});
    let requests=0;
    const engine=new TaskEngine(store,()=>{},async(_p,_k,_m,_signal,emit,_f,meter)=>{
      requests++;
      expect(()=>open().reserveRequest({})).toThrow(/未知/);
      meter!.reported={currency:'USD',amount:0.5};
      emit('done');return 'done';
    });
    const input={prompt:'hello',mode:'auto' as const,preferredProviderId:'',localOnly:true};
    const t=engine.create(input);
    engine.start(t.id);
    await vi.waitFor(()=>expect(store.task(t.id).status).toBe('completed'));
    store.setInvoice(t.id,t.steps[0].id,0,{currency:'USD',amount:1});
    engine.delete(t.id);
    const restarted=open();
    expect(restarted.tasks()).toEqual([]);
    expect(()=>restarted.reserveRequest({})).toThrow(/每日/);
    const next=engine.create(input);
    engine.start(next.id);
    await vi.waitFor(()=>expect(store.task(next.id).status).toBe('failed'));
    expect(requests).toBe(1);
    expect(store.task(next.id).steps[0].requests).toBeUndefined();
  }finally{rmSync(dir,{recursive:true,force:true});}
});
