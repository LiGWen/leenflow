import './editor-languages';
import { sourceLanguage, virtualPath } from './code-intelligence';
import { largeSource } from '../shared/knowledge';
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
  onEdit: (text: string) => boolean;
  fontSize: number;
  wrap: boolean;
  onFormat: () => void;
  line?: {number:number};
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
    const large = value.length > largeSource;
    const language = large ? 'plaintext' : sourceLanguage(name);
    node.dataset.language = language;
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
      if(!monaco.editor.getModel(otherUri)) models.push(monaco.editor.createModel(f.text,sourceLanguage(f.path),otherUri));
    }
    const editor = monaco.editor.create(node, {
      model,
      theme: theme(),
      automaticLayout: true,
      ariaLabel: name,
      fontFamily: '"Cascadia Mono", Consolas, Menlo, "Microsoft YaHei UI", "PingFang SC", monospace',
      fontSize: latest.current.fontSize,
      lineHeight: Math.round(latest.current.fontSize*1.65),
      padding: {top:12,bottom:12},
      wordWrap: latest.current.wrap && !large ? 'on' : 'off',
      wrappingIndent: 'indent',
      renderWhitespace: 'selection',
      guides: {indentation: !large, highlightActiveIndentation: true, bracketPairs: !large},
      bracketPairColorization: {enabled: !large},
      stickyScroll: {enabled: false},
      unicodeHighlight: {ambiguousCharacters:false,nonBasicASCII:false},
      renderLineHighlight: 'all',
      maxTokenizationLineLength: 12000,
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
    editor.addAction({id:'leenflow.format',label:'Format source',keybindings:[monaco.KeyMod.CtrlCmd|monaco.KeyMod.Shift|monaco.KeyCode.KeyF],run:()=>latest.current.onFormat()});
    instance.current = editor;
    const listener = editor.onDidChangeModelContent(() => {
      const text = editor.getValue();
      if (text === latest.current.value) return;
      if (!latest.current.onEdit(text)) editor.setValue(latest.current.value);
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
  const large=props.value.length > largeSource;
  useEffect(()=>{
    const editor=instance.current, model=editor?.getModel();
    const language=large?'plaintext':sourceLanguage(props.name);
    if(model && model.getLanguageId()!==language) monaco.editor.setModelLanguage(model,language);
    if(host.current)host.current.dataset.language=language;
    editor?.updateOptions({fontSize:props.fontSize,lineHeight:Math.round(props.fontSize*1.65),wordWrap:props.wrap&&!large?'on':'off',folding:!large,readOnly:props.disabled});
  },[props.disabled,props.fontSize,props.name,props.wrap,large]);
  useEffect(()=>{
    if(!props.line)return;
    instance.current?.setPosition({lineNumber:props.line.number,column:1});
    instance.current?.revealLineInCenter(props.line.number);
    instance.current?.focus();
  },[props.line]);
  return <div className="monaco-host" ref={host} />;
}
