import {it,expect,afterEach} from 'vitest';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {ProjectAccess} from '../electron/project-tree';
import {ProjectEdit} from '../electron/project-edit';
import {sourceLimit} from '../shared/knowledge';
import {unlink} from 'node:fs/promises';
it('reads and saves above 2 MB and checks the UTF-8 byte limit including BOM',async()=>{
  const {e,path,tree,id}=await setup();
  const text='文'.repeat(700000);
  await writeFile(path,'\ufeff'+text);
  const original=(await e.read(tree,id)).file;
  expect(original.text.length).toBe(700000);e.grant(tree,'save');
  const rev=await e.save(tree,id,original.revision,text+'x');
  await expect(e.save(tree,id,rev,'x'.repeat(sourceLimit-2))).rejects.toThrow(/8 MiB/);
  expect((await readFile(path,'utf8')).endsWith('x')).toBe(true);
});
it('distinguishes oversized files, invalid encodings, binary, missing files and closed folders',async()=>{
  const {e,path,tree,id,p}=await setup();
  for(const [data,pattern] of [[Buffer.alloc(sourceLimit+1),/8 MiB/],[Buffer.from([255,254,65,0]),/UTF-16/],[Buffer.from([195,40]),/有效的 UTF-8/],[Buffer.from([0]),/空字节/]] as const){
    await writeFile(path,data);await expect(e.read(tree,id)).rejects.toThrow(pattern);
  }
  await unlink(path); await expect(e.read(tree,id)).rejects.toThrow(/移动或删除/);
  p.close(); await expect(e.read(tree,id)).rejects.toThrow(/授权已失效/);
});
let root='';afterEach(async()=>{if(root)await rm(root,{recursive:true,force:true})});
async function setup(){
  root=await mkdtemp(join(tmpdir(),'lf-edit-'));const path=join(root,'app.ts');
  await writeFile(path,'\ufeffconst a=1;\r\n');const p=new ProjectAccess();const e=new ProjectEdit(p);
  const tree=await p.list(root,new AbortController().signal);const id=tree.files[0].id;
  return {p,e,path,tree:tree.id,id,version:(await e.read(tree.id,id)).file.revision};
}
it('scopes saves to open folders, preserves BOM and refuses stale snapshots',async()=>{
  const {p,e,path,tree,id,version}=await setup();
  await expect(e.save(tree,id,version,'x')).rejects.toThrow();e.grant(tree,'save');
  const rev=await e.save(tree,id,version,'y\r\n');expect(await readFile(path,'utf8')).toBe('\ufeffy\r\n');
  await writeFile(path,'external');await expect(e.save(tree,id,rev,'z')).rejects.toThrow(/磁盘/);expect(await readFile(path,'utf8')).toBe('external');
  p.close();await expect(e.save(tree,id,rev,'')).rejects.toThrow();
});
it('requires approvals and keeps search, moves and copies inside the selected folder',async()=>{
  const {e,tree}=await setup();const allow=async()=>true;const trash=async()=>{throw Error('unexpected')};
  await expect(e.find(tree,'const')).rejects.toThrow();e.grant(tree,'search');expect(await e.find(tree,'const')).toHaveLength(1);
  for(const to of ['../out.ts','C:/x.ts','.git/a.ts','secrets.json','app.ts','x:abc.ts'])await expect(e.change(tree,{action:'new',to},allow,trash)).rejects.toThrow();
  expect(await e.change(tree,{action:'trash',from:'app.ts'},async()=>false,trash)).toBe(false);
  await e.change(tree,{action:'mkdir',to:'src'},allow,trash);await e.change(tree,{action:'copy',from:'app.ts',to:'src/a.ts'},allow,trash);await e.change(tree,{action:'move',from:'src/a.ts',to:'src/b.ts'},allow,trash);
  expect(await readFile(join(root,'src/b.ts'),'utf8')).toContain('const');
});
