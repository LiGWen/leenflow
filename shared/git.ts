export type GitFile={path:string;index:string;worktree:string};
export type GitStatus={branch:string;files:GitFile[];history:string[]};
export type GitAPI={status(tree:string):Promise<GitStatus|null>;diff(tree:string,path:string,staged:boolean):Promise<string>;action(tree:string,input:{kind:'stage'|'unstage'|'commit'|'branch';paths?:string[];message?:string;name?:string}):Promise<boolean>};
