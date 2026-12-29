export type SyncAction={kind:'pull'|'push'|'abort'}|{kind:'ours'|'theirs'|'resolved';path:string};
export const syncLabels={pulled:['已拉取并合并，请重新载入受影响文件。','Pulled and merged. Reload affected files.'],pushed:['已推送。','Pushed.'],conflict:['合并出现冲突，请逐个解决后提交。','Resolve conflicts and commit the merge.'],resolved:['已暂存解决结果，解决全部冲突后请提交。','Resolution staged. Commit after all conflicts are resolved.'],aborted:['已中止合并。','Merge aborted.'],cancelled:['已取消。','Cancelled.']};
export type SyncResult=keyof typeof syncLabels;
export const conflicted=(x:string,y:string)=>['DD','AU','UD','UA','DU','AA','UU'].includes(x+y);
