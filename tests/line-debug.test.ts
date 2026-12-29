import {it,expect} from 'vitest';
import {LineDebug} from '../electron/line-debug';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
for(const [file,text,n] of [
 ['Demo.java','public class Demo {\n public static void main(String[] args) {\n int x = 3;\n x++;\n System.out.println("OK" + x);\n }\n}',4],
 ['demo.py','x = 3\nx += 1\nprint("OK" + str(x))\n',2],
] as const)it.skipIf(!process.env.LEENFLOW_VERIFY_LANGUAGES)(`hits and steps past a real breakpoint in ${file}`,async()=>{
 const root=await mkdtemp(join(tmpdir(),'lf-lines-')),d=new LineDebug();
 try{
  const path=join(root,file);await writeFile(path,text);
  expect(await d.start(root,path,[n],async()=>false,async()=>true)).toBe(false);
  await d.start(root,path,[n],async()=>true,async()=>true);
  await expect.poll(()=>d.state().frames[0]?.line,{timeout:10000}).toBe(n);
  d.command('stepOver');await expect.poll(()=>d.state().frames[0]?.line,{timeout:5000}).toBe(n+1);
  d.command('resume');await expect.poll(()=>d.state().output,{timeout:5000}).toContain('OK4');
 }catch(e){console.log(d.state().output);throw e}finally{d.dispose();await rm(root,{recursive:true,force:true,maxRetries:5})}
},30000);
