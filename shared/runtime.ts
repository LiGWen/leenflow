export const tools = ['node','npm','pnpm','yarn','python','python3','java','javac','mvn','gradle','go','cargo','rustc','gcc','g++','clang','cmake','dotnet','php','ruby','git','tsc','shopify'] as const;
export type Tool = typeof tools[number];
export type Job = { id:string; title:string; command:string; state:'running'|'stopping'|'done'|'error'|'stopped'; output:string; code?:number; started:number; finished?:number };
export type Launch = { shell:string; command:string; toolDir?:string };
export type RuntimeAPI = {
  environments(tree:string):Promise<{name:Tool;folders:string[]}[]>;
  shells(tree:string):Promise<string[]>;
  start(tree:string,request:Launch):Promise<string|null>;
  stop(tree:string,id:string):Promise<void>;
  jobs(tree:string):Promise<Job[]>;
  log(tree:string):Promise<string[]>;
};
