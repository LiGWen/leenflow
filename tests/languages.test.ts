import {it,expect} from 'vitest';
import {mkdtemp,writeFile,rm,realpath} from 'node:fs/promises';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {Runtime} from '../electron/runtime';
it.runIf(process.env.LEENFLOW_VERIFY_LANGUAGES==='1')('compiles Java and executes Java, Python and Node in a disposable project',async()=>{
 const raw=await mkdtemp(join(tmpdir(),'lf-languages-'));const root=await realpath(raw);const r=new Runtime({directory:()=>root},async()=>true);
 try{
  const shell=(await r.shells('test'))[0];const toolDir=(await r.environments('test')).find(t=>t.name==='javac')?.folders[0];expect(toolDir).toBeTruthy();
  await writeFile(join(root,'Main.java'),'public class Main { public static void main(String[] args) { System.out.println("JAVA_OK"); } }');
  await writeFile(join(root,'app.py'),'print("PYTHON_OK")');await writeFile(join(root,'app.js'),'console.log("NODE_OK")');
  for(const [command,expected] of [['javac Main.java',''],['java Main','JAVA_OK'],['python app.py','PYTHON_OK'],['node app.js','NODE_OK']]){
   const id=await r.start('test',{shell,command,toolDir});await expect.poll(()=>r.jobs('test').find(j=>j.id===id)?.state,{timeout:30000}).toBe('done');
   if(expected)expect(r.jobs('test').find(j=>j.id===id)?.output).toContain(expected);
  }
 }finally{r.dispose();await rm(raw,{recursive:true,force:true,maxRetries:5})}
},120000);
