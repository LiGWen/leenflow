export interface CodeFile {name:string; text:string; group:string}
export interface KnowledgeDocument {name:string; text:string; pdf?: Uint8Array}
export const maxText = 500_000;
export function searchDocs(docs:KnowledgeDocument[],query:string){
 const terms=[...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean))].slice(0,10);
 if(!terms.length)return [];
 const hits:{name:string;offset:number;text:string;score:number}[]=[];
 for(const doc of docs){
   for(let i=0;i<doc.text.length;i+=700){
     const text=doc.text.slice(i,i+840),lower=text.toLowerCase();
     const score=terms.reduce((sum,t)=>sum+(lower.includes(t)?1:0),0);
     if(score>0)hits.push({name:doc.name,offset:i+1,text,score});
   }
 }
 return hits.sort((a,b)=>b.score-a.score).slice(0,5);
}
