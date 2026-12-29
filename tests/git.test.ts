import {it,expect} from 'vitest';import {GitService} from '../electron/git';import {ProjectAccess} from '../electron/project-tree';import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {execFileSync} from 'node:child_process';
it('reads real local status and diff, approves commits and disables repository hooks',async()=>{const root=await mkdtemp(join(tmpdir(),'lf-git-'));const p=new ProjectAccess();const g=new GitService(p,async()=>true);const git=(...args:string[])=>execFileSync('git',args,{cwd:root,encoding:'utf8'});try{
 git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');await writeFile(join(root,'a.ts'),'old\n');git('add','--','a.ts');git('commit','-qm','initial');await writeFile(join(root,'a.ts'),'new\n');
 const tree=await p.list(root,new AbortController().signal);const status=await g.status(tree.id);expect(status?.files[0].path).toBe('a.ts');expect(await g.diff(tree.id,'a.ts')).toContain('+new');
 await expect(g.diff(tree.id,'../escape')).rejects.toThrow();await writeFile(join(root,'.gitattributes'),'a.ts filter=example\n');await expect(g.action(tree.id,{kind:'stage',paths:['a.ts']})).rejects.toThrow(/过滤器/);
 await writeFile(join(root,'.gitattributes'),'');
 const altered=new GitService(p,async()=>{await writeFile(join(root,'a.ts'),'changed during confirmation\n');return true});
 await expect(altered.action(tree.id,{kind:'stage',paths:['a.ts']})).rejects.toThrow(/变化/);expect(git('diff','--cached','--name-only')).toBe('');
 await writeFile(join(root,'a.ts'),'new\n');expect(await g.action(tree.id,{kind:'stage',paths:['a.ts']})).toBe(true);expect(await g.diff(tree.id,'a.ts',true)).toContain('+new');
 await writeFile(join(root,'.git','hooks','pre-commit'),'#!/bin/sh\nexit 99\n',{mode:0o755});
 expect(await g.action(tree.id,{kind:'commit',message:'reviewed'})).toBe(true);expect(git('log','-1','--format=%s').trim()).toBe('reviewed');expect(await g.action(tree.id,{kind:'branch',name:'feature/safe'})).toBe(true);expect(git('branch','--list','feature/safe')).toContain('feature/safe');
 git('config','core.fsmonitor','malicious-command');await expect(g.status(tree.id)).rejects.toThrow(/扩展/);git('config','--unset','core.fsmonitor');
 const denied=new GitService(p,async()=>false);expect(await denied.status(tree.id)).toBeNull();await expect(g.action(tree.id,{kind:'branch',name:'--bad'})).rejects.toThrow();
 }finally{g.dispose();await rm(root,{recursive:true,force:true,maxRetries:5})}
},30000);
