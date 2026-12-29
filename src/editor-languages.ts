import 'monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/xml/xml.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/shell/shell.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/powershell/powershell.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/dockerfile/dockerfile.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/bat/bat.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/liquid/liquid.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/kotlin/kotlin.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/go/go.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/rust/rust.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/csharp/csharp.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/php/php.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/ruby/ruby.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/less/less.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/scss/scss.contribution.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
// Lexical highlighting only: never parse, evaluate or expand configuration values.
for (const id of ['properties','toml','ini','conf']) {
  monaco.languages.register({id});
  monaco.languages.setMonarchTokensProvider(id, {
    tokenizer: {root: [
      [/^\s*[;#!].*$/, 'comment'], [/^\s*\[.+?\]/, 'type.identifier'],
      [/^(\s*)([^\s=:;#!]+)(\s*)([=:])/, ['', 'key', '', 'delimiter']],
      [/^\s*[\w.-]+(?=\s)/, 'keyword'], [/"(?:[^"\\]|\\.)*"|'[^']*'/, 'string'],
      [/\$\{[^}]*\}/,'variable'], [/\b(true|false|yes|no|on|off|null)\b/, 'keyword'],
      [/[+-]?\b\d+(?:\.\d+)?\b/, 'number'], [/[=:{},;\[\]]/,'delimiter'],
      [id==='properties'? /\S+/ : /#.*/, id==='properties'?'string':'comment'], [/[^\s#{}\[\],;]+/,'string']
    ]}
  });
}
