import {it,expect} from 'vitest';import {sourceLanguage,formatSource,virtualPath} from '../src/code-intelligence';
it('detects config languages and formats YAML with local plugins',async()=>{
  expect(['a.YML','a.cfg','server.properties','Dockerfile','build.kts','a.toml','pom.xml','theme.liquid','x.txt'].map(sourceLanguage)).toEqual(['yaml','ini','properties','dockerfile','kotlin','toml','xml','liquid','plaintext']);
  expect(await formatSource('server:\r\n    port: 8080','config.yml')).toBe('server:\r\n  port: 8080\r\n');
});
it('formats TypeScript and JSON locally without project config or plugins',async()=>{expect(await formatSource('const x:number=1','a.ts')).toBe('const x: number = 1;\n');expect(await formatSource('{"x":1}','a.json')).toBe('{ "x": 1 }\n');await expect(formatSource('x','a.java')).rejects.toThrow()});
it('uses encoded virtual paths and rejects traversal or absolute inputs',()=>{expect(virtualPath('scope','src/a b.ts')).toBe('file:///leenflow/scope/src/a%20b.ts');for(const p of ['../a.ts','/a.ts','a/../b.ts','a\0.ts'])expect(()=>virtualPath('s',p)).toThrow()});
