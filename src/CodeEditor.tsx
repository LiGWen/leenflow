import { formatSource, virtualPath } from './code-intelligence';
import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api.js";
import Worker from "monaco-editor/esm/vs/editor/editor.worker.js?worker";
import "monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js";
import "monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js";
import "monaco-editor/esm/vs/basic-languages/python/python.contribution.js";
import "monaco-editor/esm/vs/basic-languages/java/java.contribution.js";
import "monaco-editor/esm/vs/basic-languages/css/css.contribution.js";
import "monaco-editor/esm/vs/basic-languages/html/html.contribution.js";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution.js";
import "monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js";
import "monaco-editor/esm/vs/editor/contrib/folding/browser/folding.js";
import "monaco-editor/esm/vs/editor/contrib/find/browser/findController.js";
import "monaco-editor/esm/vs/editor/contrib/bracketMatching/browser/bracketMatching.js";

import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker.js?worker';
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker.js?worker';
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker.js?worker';
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker.js?worker';
import 'monaco-editor/esm/vs/language/typescript/monaco.contribution.js';
import 'monaco-editor/esm/vs/language/json/monaco.contribution.js';
import 'monaco-editor/esm/vs/language/css/monaco.contribution.js';
import 'monaco-editor/esm/vs/language/html/monaco.contribution.js';
import 'monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController.js';
import 'monaco-editor/esm/vs/editor/contrib/gotoSymbol/browser/goToCommands.js';
import 'monaco-editor/esm/vs/editor/contrib/hover/browser/hoverContribution.js';
import 'monaco-editor/esm/vs/editor/contrib/parameterHints/browser/parameterHints.js';
self.MonacoEnvironment = { getWorker: (_id,label) => label==='typescript'||label==='javascript'?new TsWorker():label==='json'?new JsonWorker():['css','scss','less'].includes(label)?new CssWorker():['html','handlebars','razor'].includes(label)?new HtmlWorker():new Worker() };
type Props = {
  name: string;
  value: string;
  disabled: boolean;
  onEdit: (text: string) => void;
  path?:string;
  projectFiles?:{path:string;text:string}[];
};
export default function CodeEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const node = host.current!;
    const { name, value } = latest.current;
    const ext = "." + name.split(".").pop()?.toLowerCase();
    const language =
      monaco.languages.getLanguages().find((l) => l.extensions?.includes(ext))
        ?.id ?? "plaintext";
    const theme = () =>
      getComputedStyle(document.documentElement).colorScheme === "dark"
        ? "vs-dark"
        : "vs";
    const models:monaco.editor.ITextModel[]=[];
    const scope=crypto.randomUUID();
    const uri=monaco.Uri.parse(virtualPath(scope,latest.current.path??name));
    const model=monaco.editor.createModel(value,language,uri);models.push(model);
    for(const f of (latest.current.projectFiles??[]).slice(0,20)){
      if(f.path===(latest.current.path??name)||f.text.length>500000)continue;
      const otherUri=monaco.Uri.parse(virtualPath(scope,f.path));
      if(!monaco.editor.getModel(otherUri)){const e='.'+f.path.split('.').at(-1);const lang=monaco.languages.getLanguages().find(l=>l.extensions?.includes(e))?.id??'plaintext';models.push(monaco.editor.createModel(f.text,lang,otherUri))}
    }
    const editor = monaco.editor.create(node, {
      model,
      theme: theme(),
      automaticLayout: true,
      ariaLabel: name,
      fontSize: 13,
      lineNumbersMinChars: 3,
      minimap: { enabled: false },
      links: false,
      scrollBeyondLastLine: false,
      contextmenu: false,
      folding: true,
      tabSize: 2,
      wordBasedSuggestions: "off",
      readOnly: latest.current.disabled,
    });
    editor.addAction({id:'leenflow.format',label:'Format source',keybindings:[monaco.KeyMod.CtrlCmd|monaco.KeyMod.Shift|monaco.KeyCode.KeyF],run:async()=>{if(latest.current.disabled)return;try{const before=editor.getValue();const formatted=await formatSource(before,latest.current.name);if(editor.getValue()===before&&!latest.current.disabled)editor.executeEdits('format',[{range:model.getFullModelRange(),text:formatted}])}catch{/* Keep unsupported formats unchanged. */}}});
    instance.current = editor;
    const listener = editor.onDidChangeModelContent(() => {
      const text = editor.getValue();
      if (text === latest.current.value) return;
      if (text.length > 2000000) {
        editor.setValue(latest.current.value);
        return;
      }
      latest.current.onEdit(text);
    });
    const observer = new MutationObserver(() =>
      monaco.editor.setTheme(theme()),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      observer.disconnect();
      listener.dispose();
      editor.dispose();
      for(const model of models)model.dispose();
      instance.current = null;
    };
  }, []);
  useEffect(() => {
    const editor = instance.current;
    if (editor && editor.getValue() !== props.value)
      editor.setValue(props.value);
  }, [props.value]);
  useEffect(
    () => instance.current?.updateOptions({ readOnly: props.disabled }),
    [props.disabled],
  );
  return <div className="monaco-host" ref={host} />;
}
