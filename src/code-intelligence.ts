export function virtualPath(scope:string,path:string){
 if(typeof scope!=='string'||scope.length>200||typeof path!=='string'||!path||path.length>1000||path.startsWith('/')||path.split(/[\\/]/).some(p=>!p||p==='.'||p==='..')||/[\x00-\x1f]/.test(path))throw Error('Invalid editor path');
 return `file:///leenflow/${encodeURIComponent(scope)}/${path.split(/[\\/]/).map(encodeURIComponent).join('/')}`;
}
export async function formatSource(text:string,name:string){
 if(text.length>500000)throw Error('格式化限 500 KB / Format limit: 500 KB');
 const ext=name.split('.').at(-1)?.toLowerCase();
 const parser=({js:'babel',jsx:'babel',mjs:'babel',cjs:'babel',ts:'typescript',tsx:'typescript',json:'json',css:'css',scss:'scss',less:'less',html:'html',vue:'vue',md:'markdown'} as Record<string,string>)[ext??''];
 if(!parser)throw Error('此文件暂无格式化器 / No formatter for this file');
 const prettier=await import('prettier/standalone');
 const plugins=await Promise.all([import('prettier/plugins/babel'),import('prettier/plugins/estree'),import('prettier/plugins/typescript'),import('prettier/plugins/postcss'),import('prettier/plugins/html'),import('prettier/plugins/markdown')]);
 return prettier.format(text,{parser,plugins:plugins.map(p=>p.default),tabWidth:2,endOfLine:text.includes('\r\n')?'crlf':'lf'});
}
