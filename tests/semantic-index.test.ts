import {it,expect} from 'vitest';
import {mkdtemp,writeFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ProjectAccess} from '../electron/project-tree';
import {ProjectEdit} from '../electron/project-edit';
import {ProjectIndex} from '../electron/project-index';

it('resolves aliased imports, separates same-name symbols and updates changed files only',async()=>{
  const root=await mkdtemp(join(tmpdir(),'lf-semantic-'));
  const project=new ProjectAccess();
  const index=new ProjectIndex(project,new ProjectEdit(project),async()=>true);
  try {
    await mkdir(join(root,'src'));
    await writeFile(join(root,'src','library.ts'),'export function calculate(){return 1}');
    await writeFile(join(root,'other.ts'),'export function calculate(){return 2}\ncalculate();');
    await writeFile(join(root,'secrets.ts'),'export const secretValue = 1;');
    await writeFile(join(root,'main.ts'),"import {calculate as alias} from './src/library';\nconst x = alias();\n// calculate()");
    const tree=(await project.list(root,new AbortController().signal)).id;
    expect((await index.build(tree))?.indexed).toBe(3);
    const defs=await index.query(tree,'definition','calculate');
    expect(defs.hits).toHaveLength(2);
    const lib=defs.hits.find(h=>h.path==='src/library.ts')!;
    const refs=await index.usages(tree,lib.id,lib.offset!);
    expect(refs.hits.some(h=>h.path==='main.ts'&&h.line===2)).toBe(true);
    expect(refs.hits.some(h=>h.path==='other.ts'||h.line===3)).toBe(false);
    expect((await index.query(tree,'definition','secretValue')).hits).toHaveLength(0);
    expect((await index.query(tree,'dependencies','main.ts')).hits[0].path).toBe('src/library.ts');
    expect((await index.query(tree,'dependents','library.ts')).hits[0].path).toBe('main.ts');
    await writeFile(join(root,'main.ts'),"import {calculate} from './other';\ncalculate();");
    await expect(index.query(tree,'dependencies','main.ts')).rejects.toThrow(/重建/);
    expect((await index.build(tree))?.reused).toBe(2);
    expect((await index.query(tree,'dependencies','main.ts')).hits[0].path).toBe('other.ts');
    expect((await index.usages(tree,lib.id,lib.offset!)).hits.every(h=>h.path===lib.path)).toBe(true);
    index.dispose(tree);await expect(index.query(tree,'definition','calculate')).rejects.toThrow();
  }finally{index.dispose();await rm(root,{recursive:true,force:true})}
},20000);
