import {it,expect} from 'vitest';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ProjectAccess} from '../electron/project-tree';
import {ProjectEdit} from '../electron/project-edit';
import {ProjectIndex} from '../electron/project-index';
it('indexes unopened files only on approval, rejects stale results and clears on cancellation',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lf-index-'));
 try{
  await writeFile(join(root,'Lib.java'),'class Lib {\n public void load() { }\n}');
  await writeFile(join(root,'main.py'),'def load():\n  pass\nload()\nreload()');
  await writeFile(join(root,'secrets.ts'),'const load=1;');
  const p=new ProjectAccess(),e=new ProjectEdit(p),t=(await p.list(root,new AbortController().signal)).id;
  let allow=false;const index=new ProjectIndex(p,e,async()=>allow);
  expect(await index.build(t)).toBeNull();await expect(index.query(t,'file','Lib')).rejects.toThrow();
  allow=true;expect((await index.build(t))?.indexed).toBe(2);
  expect((await index.query(t,'symbol','load')).hits).toHaveLength(2);
  expect((await index.query(t,'reference','load')).hits).toHaveLength(3);
  expect((await index.query(t,'text','load')).hits).toHaveLength(4);
  expect((await index.query(t,'file','lib')).hits[0].path).toBe('Lib.java');
  await writeFile(join(root,'main.py'),'new');await expect(index.query(t,'text','pass')).rejects.toThrow(/重建/);
  const building=index.build(t);index.dispose(t);await expect(building).rejects.toThrow();
  await expect(index.query(t,'symbol','load')).rejects.toThrow();
 }finally{await rm(root,{recursive:true,force:true})}
});
