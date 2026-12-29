import {it,expect} from 'vitest';import {Debugger} from '../electron/debug';import {ProjectAccess} from '../electron/project-tree';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
it('debugs a real Node script with entry pause, line breakpoint and local variables',async()=>{const root=await mkdtemp(join(tmpdir(),'lf-debug-'));const p=new ProjectAccess();const d=new Debugger(p,async()=>true);try{
 await writeFile(join(root,'app.js'),'const first = 41;\nconst second = first + 1;\nconsole.log("DEBUG_OK", second);\n');const tree=await p.list(root,new AbortController().signal);
 expect(await d.start(tree.id,tree.files[0].id,[3])).toBe(true);
 await expect.poll(()=>d.state(tree.id).paused,{timeout:10000}).toBe(true);await d.command(tree.id,'resume');
 await expect.poll(()=>d.state(tree.id).frames[0]?.line,{timeout:10000}).toBe(3);const frame=d.state(tree.id).frames[0];await d.command(tree.id,'variables',frame.id);
 expect(d.state(tree.id).variables.some(v=>v.name==='second'&&v.value==='42')).toBe(true);await d.command(tree.id,'resume');await expect.poll(()=>d.state(tree.id).output,{timeout:10000}).toContain('DEBUG_OK 42');await d.command(tree.id,'stop');expect(d.state(tree.id).running).toBe(false);
 }finally{d.dispose();await new Promise(r=>setTimeout(r,100));await rm(root,{recursive:true,force:true,maxRetries:5})}
},30000);
it('rejects unsupported files and cancelled debugging without launching a process',async()=>{const root=await mkdtemp(join(tmpdir(),'lf-debug-'));const p=new ProjectAccess();const d=new Debugger(p,async()=>false);try{await writeFile(join(root,'a.ts'),'const x=1');await writeFile(join(root,'a.js'),'console.log(1)');const t=await p.list(root,new AbortController().signal);await expect(d.start(t.id,t.files.find(f=>f.parts[0]==='a.ts')!.id,[])).rejects.toThrow(/JavaScript/);expect(await d.start(t.id,t.files.find(f=>f.parts[0]==='a.js')!.id,[])).toBe(false);expect(d.state(t.id).running).toBe(false)}finally{d.dispose();await rm(root,{recursive:true,force:true})}});
