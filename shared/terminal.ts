export type TerminalAPI={
 start(tree:string,shell:string):Promise<string|null>;
 write(tree:string,id:string,text:string):Promise<void>;
 resize(tree:string,id:string,cols:number,rows:number):Promise<void>;
 read(tree:string,id:string):Promise<{data:string;closed:boolean}>;
 stop(tree:string,id:string):Promise<void>;
};
