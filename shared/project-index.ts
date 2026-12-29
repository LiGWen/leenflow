export type IndexKind = 'symbol' | 'reference' | 'file' | 'text' | 'definition' | 'dependencies' | 'dependents';
export type IndexHit = {id:string;path:string;line:number;preview:string;offset?:number};
export type IndexResults = {hits:IndexHit[];more:boolean};
export type IndexSummary = {indexed:number;skipped:number;limited:boolean;bytes:number;reused:number};
export type IndexAPI = {
  build(tree:string):Promise<IndexSummary|null>;
  query(tree:string,kind:IndexKind,term:string):Promise<IndexResults>;
  usages(tree:string,id:string,offset:number):Promise<IndexResults>;
  clear(tree:string):Promise<void>;
};
