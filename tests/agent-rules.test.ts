import { afterEach, expect, it } from 'vitest';
import { mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { TaskEngine } from '../electron/task-engine';
import { AppStore } from '../electron/store';
const scope={workspaceId:'default'};
const input={...scope,prompt:'test',localOnly:false,preferredProviderId:'',mode:'auto' as const};
const rule={id:'writer',model:'',plugins:[],local:true};
const dirs:string[]=[];
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true});});
function setup(){
  const dir=mkdtempSync(join(tmpdir(),'lf-grants-'));
  dirs.push(dir);
  const open=()=>new AppStore(dir,{available:()=>false,encrypt:()=>'',decrypt:()=>''});
  const store=open();
  store.saveProvider({name:'local',kind:'openai-compatible',baseUrl:'http://localhost:9876',model:'fake',enabled:true});
  const engine=new TaskEngine(store,()=>{},async()=>{throw Error('unexpected request');});
  return {engine,store,open};
}
it('enforces per-role grants before scheduling and revokes in-flight approvals',()=>{
  const {engine,store,open}=setup();
  engine.setAgentRule(scope,'writer',rule);
  expect(open().agentRule(scope,'writer')).toMatchObject(rule);
  expect(()=>engine.createAgent('writer',{...input,pluginIds:['not-allowed']},false)).toThrow(/许可/);
  const t=engine.createAgent('writer',input,true);
  expect(t).toMatchObject({localOnly:true,mode:'confirm'});
  engine.start(t.id);
  engine.setAgentRule(scope,'writer',null);
  expect(store.task(t.id).status).toBe('cancelled');
  expect(()=>engine.continue(t.id,input)).toThrow(/角色/);
});
it('keeps grants scoped and removes them with their project',()=>{
  const {engine,store,open}=setup();
  const project=store.saveProject({...scope,name:'project',description:''});
  const p={...scope,projectId:project.id};
  engine.setAgentRule(p,'writer',rule);
  expect(store.agentRule(scope,'writer')).toBeUndefined();
  expect(()=>engine.setAgentRule(p,'writer',{...rule,plugins:['dup','dup']})).toThrow();
  store.deleteProject(project.id);
  expect(open().agentRule(p,'writer')).toBeUndefined();
});
