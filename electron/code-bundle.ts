import {randomUUID} from 'node:crypto';
import type {ProjectEdit} from './project-edit';
import type {Approval} from './runtime';
import type {BundleTarget,BundleResult} from '../shared/code-bundle';
export class CodeBundle{
  private busy=false;
  private backups=new Map<string,{tree:string;files:{id:string;path:string;before:string;afterRevision:string}[]}>();
  constructor(private edit:ProjectEdit,private approve:Approval){}
  dispose(tree?:string){for(const [id,b] of this.backups)if(!tree||b.tree===tree)this.backups.delete(id)}
  async apply(tree:string,targets:BundleTarget[]){
    if(this.busy||!Array.isArray(targets)||!targets.length||targets.length>8)throw Error('修改清单无效或正在写入。');
    this.busy=true;
    try{
      let total=0;const seen=new Set<string>();
      const prepared=[];
      for(const t of targets){
        if(!t||typeof t.id!=='string'||typeof t.path!=='string'||typeof t.revision!=='string'||typeof t.text!=='string'||t.text.includes('\0')||(total+=Buffer.byteLength(t.text))>1500000||seen.has(t.id))throw Error('修改清单无效或过大。');
        seen.add(t.id);const original=await this.edit.read(tree,t.id);
        if(original.file.revision!==t.revision||original.file.relative!==t.path)throw Error('磁盘内容已改变，请重新载入。');
        prepared.push({target:t,before:original.file.text});
      }
      if(!await this.approve('应用多文件修改 / Apply multi-file changes','将依次写入以下现有项目文件，非原子事务。请先备份；失败会停止，已保存文件可在本次会话尝试恢复。\nSequential writes, not atomic. Review every diff first.\n'+prepared.map(p=>p.target.path).join('\n')))return null;
      for(const p of prepared)if((await this.edit.read(tree,p.target.id)).file.revision!==p.target.revision)throw Error('确认期间磁盘内容已改变。');
      this.edit.grant(tree,'save');
      const id=randomUUID();const saved:{id:string;path:string;before:string;afterRevision:string}[]=[];const results:BundleResult[]=[];let failed=false;
      for(const {target:t,before} of prepared){
        if(failed){results.push({path:t.path,state:'skipped'});continue}
        try{const revision=await this.edit.save(tree,t.id,t.revision,t.text);saved.push({id:t.id,path:t.path,before,afterRevision:revision});results.push({path:t.path,state:'saved'})}
        catch{failed=true;results.push({path:t.path,state:'failed',message:'保存失败或发生冲突 / Save failed or conflict detected'})}
      }
      if(this.backups.size>=5)this.backups.delete(this.backups.keys().next().value!);
      this.backups.set(id,{tree,files:saved});return {id,results};
    }finally{this.busy=false}
  }
  async restore(tree:string,id:string){
    if(this.busy)throw Error('正在写入。');const backup=this.backups.get(id);if(!backup||backup.tree!==tree)throw Error('本次快照不可用。');
    this.busy=true;
    try{
      for(const f of backup.files)if((await this.edit.read(tree,f.id)).file.revision!==f.afterRevision)throw Error('应用后文件又有改动，已阻止恢复覆盖。');
      if(!await this.approve('恢复修改前文件 / Restore original files','恢复本次多文件写入前的内存快照。不是多文件事务。\nRestore session snapshots sequentially.\n'+backup.files.map(f=>f.path).join('\n')))return null;
      this.edit.grant(tree,'save');const results:BundleResult[]=[];
      for(const f of backup.files){try{await this.edit.save(tree,f.id,f.afterRevision,f.before);results.push({path:f.path,state:'saved'})}catch{results.push({path:f.path,state:'failed'});break}}
      this.backups.delete(id);return results;
    }finally{this.busy=false}
  }
}
