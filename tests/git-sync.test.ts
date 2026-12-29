import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {GitService} from '../electron/git';import {ProjectAccess} from '../electron/project-tree';
import {conflicted} from '../shared/git-sync';
it('pushes, pulls, blocks dirty pulls, resolves and aborts real merges with local origin',async()=>{
 const dir=await realpath(await mkdtemp(join(tmpdir(),'lf-sync-'))),root=join(dir,'repo'),origin=join(dir,'remote.git'),other=join(dir,'other');
 const git=(cwd:string,...args:string[])=>execFileSync('git',['-c','user.name=Test','-c','user.email=test@example.invalid',...args],{cwd,encoding:'utf8'});
 const p=new ProjectAccess();let allow=false;const g=new GitService(p,async()=>allow);
 const commit=async(cwd:string,content:string)=>{await writeFile(join(cwd,'demo.ts'),content+'\n');git(cwd,'add','demo.ts');git(cwd,'commit','-qm','test '+content)};
 try{
  git(dir,'init','-q','--bare','-b','main',origin);git(dir,'init','-q','-b','main',root);git(root,'config','core.autocrlf','false');git(root,'remote','add','origin',origin);
  await commit(root,'start');const tree=(await p.list(root,new AbortController().signal)).id;
  expect(await g.sync(tree,{kind:'push'})).toBe('cancelled');allow=true;
  expect(await g.sync(tree,{kind:'push'})).toBe('pushed');git(dir,'clone','-q',origin,other);
  await commit(other,'second');git(other,'push','-q');await writeFile(join(root,'demo.ts'),'dirty');
  await expect(g.sync(tree,{kind:'pull'})).rejects.toThrow(/工作区/);git(root,'restore','demo.ts');
  expect(await g.sync(tree,{kind:'pull'})).toBe('pulled');expect(await readFile(join(root,'demo.ts'),'utf8')).toMatch(/second/);
  await commit(root,'ours');await commit(other,'theirs');git(other,'push','-q');
  expect(await g.sync(tree,{kind:'pull'})).toBe('conflict');const f=(await g.status(tree))!.files[0];expect(conflicted(f.index,f.worktree)).toBe(true);
  await expect(g.sync(tree,{kind:'resolved',path:'demo.ts'})).rejects.toThrow(/标记/);
  const pair=await g.compare(tree,'demo.ts');expect(pair?.ours?.trim()).toBe('ours');expect(pair?.theirs?.trim()).toBe('theirs');
  await expect(g.compare(tree,'../demo.ts')).rejects.toThrow();
  expect(await g.sync(tree,{kind:'abort'})).toBe('aborted');expect(await g.sync(tree,{kind:'pull'})).toBe('conflict');
  expect(await g.sync(tree,{kind:'theirs',path:'demo.ts'})).toBe('resolved');expect(await readFile(join(root,'demo.ts'),'utf8')).toMatch(/theirs/);
  expect(await g.action(tree,{kind:'commit',message:'resolved'})).toBe(true);expect(await g.sync(tree,{kind:'push'})).toBe('pushed');
  git(other,'pull','--ff-only','-q');git(other,'rm','-q','demo.ts');git(other,'commit','-qm','delete');git(other,'push','-q');await commit(root,'edited');
  expect(await g.sync(tree,{kind:'pull'})).toBe('conflict');expect((await g.compare(tree,'demo.ts'))?.theirs).toBeNull();
  expect(await g.sync(tree,{kind:'theirs',path:'demo.ts'})).toBe('resolved');expect(git(root,'ls-files','--','demo.ts')).toBe('');
  expect(await g.sync(tree,{kind:'abort'})).toBe('aborted');
  git(root,'remote','set-url','origin','ssh://example.invalid/repo');await expect(g.sync(tree,{kind:'push'})).rejects.toThrow(/HTTPS/);
 }finally{g.dispose();await rm(dir,{recursive:true,force:true,maxRetries:5})}
},60000);
