// The compiler sees only the authorized in-memory files. Never load repository
// plugins, tsconfig, npm modules, or default libraries from the host filesystem.
const { parentPort } = require('node:worker_threads');
const ts = require('typescript');
const files = new Map();
const options = {
  target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.Preserve,
  allowJs: true, checkJs: true, noLib: true, types: [], noEmit: true,
  moduleDetection: ts.ModuleDetectionKind.Force,
};
const host = {
  getCompilationSettings: () => options,
  getScriptFileNames: () => [...files.keys()],
  getScriptVersion: path => files.get(path)?.stamp ?? '',
  getScriptSnapshot: path => files.get(path)?.snapshot,
  getCurrentDirectory: () => '/', getDefaultLibFileName: () => '/lib.d.ts',
  useCaseSensitiveFileNames: () => true,
  fileExists: path => files.has(path), readFile: path => files.get(path)?.text,
  readDirectory: () => [], getDirectories: () => [],
};
const service = ts.createLanguageService(host);
let edges = [];
function update({remove, changed}) {
  for (const path of remove) files.delete('/'+path);
  for (const row of changed) files.set('/'+row.path, {...row, snapshot: ts.ScriptSnapshot.fromString(row.text)});
  const program = service.getProgram();
  edges = [];
  for (const [path, row] of files) {
    const source = program.getSourceFile(path);
    if (!source) continue;
    const imports = ts.preProcessFile(row.text, true, true).importedFiles;
    for (const item of imports) {
      const resolved = ts.resolveModuleName(item.fileName, path, options, host).resolvedModule;
      const target = files.get(resolved?.resolvedFileName);
      if (target) edges.push({from:row, to:target, line:source.getLineAndCharacterOfPosition(item.pos).line+1});
    }
  }
  return {files:files.size,edges:edges.length};
}
function query({kind,term,id,offset}) {
  const hits = [], keys = new Set();
  function hit(row,line,preview,position) {
    const key = JSON.stringify([row.id, line, preview, position]);
    if (keys.has(key)) return;
    keys.add(key);
    hits.push({id:row.id,path:row.path,line,preview:preview.slice(0,180),offset:position});
  }
  if (kind === 'dependencies' || kind === 'dependents') {
    for (const {from,to,line} of edges) {
      if (kind === 'dependencies' && from.path.toLowerCase().includes(term.toLowerCase())) hit(to,1,`${from.path}:${line} → ${to.path}`);
      if (kind === 'dependents' && to.path.toLowerCase().includes(term.toLowerCase())) hit(from,line,`${from.path} → ${to.path}`);
      if (hits.length>200) break;
    }
  } else if (kind === 'definition') {
    for (const item of service.getNavigateToItems(term, 201)) {
      const row = files.get(item.fileName);
      if (!row) continue;
      const source = service.getProgram().getSourceFile(item.fileName);
      const {line} = source.getLineAndCharacterOfPosition(item.textSpan.start);
      hit(row,line+1,`${item.kind} ${item.name}`,item.textSpan.start);
    }
  } else if (kind === 'usages') {
    const row = [...files.values()].find(f => f.id === id);
    if (!row || !Number.isInteger(offset) || offset<0 || offset>=row.text.length) throw Error('Invalid symbol');
    const refs = service.getReferencesAtPosition('/'+row.path,offset) ?? [];
    for (const ref of refs) {
      const file = files.get(ref.fileName);
      if (!file) continue;
      const source = service.getProgram().getSourceFile(ref.fileName);
      const {line,character} = source.getLineAndCharacterOfPosition(ref.textSpan.start);
      const begin=ref.textSpan.start-Math.min(character,50);
      hit(file,line+1,file.text.slice(begin,begin+160).split(/\r?\n/)[0].trim(),ref.textSpan.start);
      if (hits.length>200) break;
    }
  }
  return {hits:hits.slice(0,200),more:hits.length>200};
}
parentPort.on('message', message => {
  try { parentPort.postMessage({value:message.changed ? update(message) : query(message)}); }
  catch { parentPort.postMessage({failed:true}); }
});
