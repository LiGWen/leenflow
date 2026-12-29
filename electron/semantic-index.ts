import { Worker } from 'node:worker_threads';
import type { IndexResults } from '../shared/project-index';

type Input = {id:string;path:string;text:string;stamp:string};
type Request = {kind:'definition'|'dependencies'|'dependents';term:string} | {kind:'usages';id:string;offset:number};
export class SemanticIndex {
  private worker?: Worker;
  private stamps = new Map<string,string>();
  private pending?: (error:Error)=>void;
  private busy = false;
  constructor(private script:string) {}
  close() {
    const worker=this.worker;
    this.worker=undefined;
    this.stamps.clear();
    this.pending?.(Error('工程分析已取消。'));
    if(worker)void worker.terminate();
  }
  private request(worker:Worker,data:unknown){
    return new Promise<IndexResults>((resolve,reject)=>{
      const finish=()=>{clearTimeout(timer);this.pending=undefined;worker.off('message',receive)};
      const receive=(message:{failed?:boolean;value:IndexResults})=>{
        finish();
        if(message.failed)reject(Error('无法分析工程，请检查源文件。'));
        else resolve(message.value);
      };
      const timer=setTimeout(()=>{finish();reject(Error('工程分析超时，请缩小项目范围。'))},30000);
      this.pending=error=>{finish();reject(error)};
      worker.once('message',receive);
      worker.postMessage(data);
    });
  }
  async query(docs:Input[],input:Request){
    if(this.busy)throw Error('正在分析工程。');
    this.busy=true;
    try {
      const files=docs.filter(f=>/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(f.path));
      if(!files.length)return {hits:[],more:false};
      if(!this.worker){
        const worker=this.worker=new Worker(this.script,{resourceLimits:{maxOldGenerationSizeMb:384}});
        worker.on('error',()=>{
          if(worker===this.worker){this.pending?.(Error('工程分析进程异常或内存不足。'));this.close()}
        });
        worker.on('exit',()=>{if(worker===this.worker)this.close()});
      }
      const worker=this.worker;
      const next=new Map(files.map(f=>[f.path,f.stamp]));
      const remove=[...this.stamps.keys()].filter(path=>!next.has(path));
      const changed=files.filter(f=>this.stamps.get(f.path)!==f.stamp).map(({id,path,text,stamp})=>({id,path,text,stamp}));
      if(changed.length||remove.length){
        await this.request(worker,{changed,remove});
        if(worker!==this.worker)throw Error('工程分析已取消。');
        this.stamps=next;
      }
      return await this.request(worker,input);
    }catch(error){this.close();throw error}
    finally{this.busy=false}
  }
}
