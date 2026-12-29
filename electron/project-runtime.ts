import {opendir,open,realpath,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {detectProfiles,type ProjectProfiles} from '../shared/project-runtime';
import type {Approval} from './runtime';
export class ProjectRuntime{
  constructor(private project:{directory(tree:string):string},private approve:Approval){}
  async profiles(tree:string):Promise<ProjectProfiles|null>{
    const root=this.project.directory(tree);
    if(!await this.approve('识别项目 / Detect project','只读取项目根目录文件名和 package.json 的 scripts，不执行项目代码。\nRead root filenames and package.json scripts only; no execution.\n'+root))return null;
    if(this.project.directory(tree)!==root||await realpath(root)!==root)throw Error('项目授权已改变。');
    const names:string[]=[];
    for await(const ent of await opendir(root)){if(ent.isFile()&&!ent.isSymbolicLink())names.push(ent.name);if(names.length>=2000)break}
    let scripts:unknown={};
    if(names.includes('package.json')){
      const path=join(root,'package.json');const st=await lstat(path);
      if(!st.isFile()||st.nlink!==1||st.size>262144||await realpath(path)!==path)throw Error('package.json 不支持或过大。');
      const handle=await open(path,'r');try{
        const bytes=Buffer.alloc(262145);const {bytesRead}=await handle.read(bytes,0,bytes.length,0);
        if(bytesRead>262144)throw Error('package.json 过大。');
        scripts=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,bytesRead))).scripts;
      }finally{await handle.close()}
    }
    if(this.project.directory(tree)!==root)throw Error('项目授权已改变。');
    return detectProfiles(names,scripts);
  }
}
