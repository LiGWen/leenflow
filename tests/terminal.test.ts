import {it,expect} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {ProjectAccess} from '../electron/project-tree';
import {ProjectEdit} from '../electron/project-edit';
import {TerminalService} from '../electron/terminal';
it('requires session approval, consumes PTY input, rejects invalid sessions and revokes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lf-pty-')),project=new ProjectAccess(),edit=new ProjectEdit(project);
 let approved=false;const s=new TerminalService(project,edit,async()=>approved);
 try{
  const tree=(await project.list(root,new AbortController().signal)).id;
  const shell=process.platform==='win32'?'CMD':'Bash';
  expect(await s.start(tree,shell)).toBeNull();approved=true;
  const id=(await s.start(tree,shell))!;expect(id).toBeTruthy();
  expect(()=>s.write(tree,'other','x')).toThrow();s.resize(tree,id,100,30);
  s.write(tree,id,'echo LF_TERMINAL_TEST\r');let output='';
  for(let i=0;i<100&&!/LF_TERMINAL_TEST[\s\S]+LF_TERMINAL_TEST/.test(output);i++){await delay(50);output+=s.read(tree,id).data}
  expect(output).toMatch(/LF_TERMINAL_TEST[\s\S]+LF_TERMINAL_TEST/);
  s.stop(tree,id);expect(s.read(tree,id).closed).toBe(true);expect(edit.history(tree).join('')).not.toContain('LF_TERMINAL_TEST');
  s.dispose(tree);expect(()=>s.read(tree,id)).toThrow();
 }finally{s.dispose();await rm(root,{recursive:true,force:true,maxRetries:5})}
},15000);
