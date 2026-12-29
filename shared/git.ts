export type GitFile={path:string;index:string;worktree:string};
export type GitStatus={branch:string;files:GitFile[];history:string[]};
export type ConflictPreview={ours:string|null;theirs:string|null};
export type GitAPI={compare(tree:string,path:string):Promise<ConflictPreview|null>;sync(tree:string,input:import('./git-sync').SyncAction):Promise<import('./git-sync').SyncResult>;cancel(tree:string):Promise<void>;status(tree:string):Promise<GitStatus|null>;diff(tree:string,path:string,staged:boolean):Promise<string>;action(tree:string,input:{kind:'stage'|'unstage'|'commit'|'branch';paths?:string[];message?:string;name?:string}):Promise<boolean>};
