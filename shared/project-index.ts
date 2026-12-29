export type IndexKind = 'symbol' | 'reference' | 'file' | 'text';
export type IndexHit = {id:string;path:string;line:number;preview:string};
export type IndexSummary = {indexed:number;skipped:number;limited:boolean;bytes:number};
export type IndexAPI = {
  build(tree:string):Promise<IndexSummary|null>;
  query(tree:string,kind:IndexKind,term:string):Promise<{hits:IndexHit[];more:boolean}>;
  clear(tree:string):Promise<void>;
};
