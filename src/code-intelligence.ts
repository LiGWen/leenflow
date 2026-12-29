const languages: Record<string,string> = {
  js:'javascript',jsx:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',
  py:'python',yaml:'yaml',yml:'yaml',ini:'ini',cfg:'ini',properties:'properties',conf:'conf',toml:'toml',
  config:'xml',csproj:'xml',props:'xml',targets:'xml',xml:'xml',json:'json',jsonc:'json',
  vue:'html',svelte:'html',html:'html',md:'markdown',sh:'shell',ps1:'powershell',cmd:'bat',bat:'bat',
  dockerfile:'dockerfile', kt:'kotlin',kts:'kotlin',rs:'rust',cs:'csharp',rb:'ruby',cc:'cpp',hpp:'cpp',cxx:'cpp',h:'cpp',c:'c',
};
export function sourceLanguage(name:string){
 const ext=name.split(/[/.]/).at(-1)!.toLowerCase();
 return Object.hasOwn(languages,ext)?languages[ext]:['java','css','scss','less','sql','go','cpp','php','liquid'].includes(ext)?ext:'plaintext';
}
export function virtualPath(scope:string,path:string){
 if(typeof scope!=='string'||scope.length>200||typeof path!=='string'||!path||path.length>1000||path.startsWith('/')||path.split(/[\\/]/).some(p=>!p||p==='.'||p==='..')||/[\x00-\x1f]/.test(path))throw Error('Invalid editor path');
 return `file:///leenflow/${encodeURIComponent(scope)}/${path.split(/[\\/]/).map(encodeURIComponent).join('/')}`;
}
export async function formatSource(text:string,name:string){
 if(text.length>500000)throw Error('格式化限 500 KB / Format limit: 500 KB');
 const ext=name.split('.').at(-1)?.toLowerCase();
 const parser=({js:'babel',jsx:'babel',mjs:'babel',cjs:'babel',ts:'typescript',tsx:'typescript',json:'json',jsonc:'json',yaml:'yaml',yml:'yaml',css:'css',scss:'scss',less:'less',html:'html',vue:'vue',md:'markdown'} as Record<string,string>)[ext??''];
 if(!parser)throw Error('此文件暂无格式化器 / No formatter for this file');
 const prettier=await import('prettier/standalone');
 const plugins=await Promise.all([import('prettier/plugins/babel'),import('prettier/plugins/estree'),import('prettier/plugins/typescript'),import('prettier/plugins/postcss'),import('prettier/plugins/html'),import('prettier/plugins/markdown'),import('prettier/plugins/yaml')]);
 return prettier.format(text,{parser,plugins:plugins.map(p=>p.default),tabWidth:2,endOfLine:text.includes('\r\n')?'crlf':'lf'});
}
