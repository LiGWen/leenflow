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

self.MonacoEnvironment = { getWorker: () => new Worker() };
type Props = {
  name: string;
  value: string;
  disabled: boolean;
  onEdit: (text: string) => void;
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
    const editor = monaco.editor.create(node, {
      value,
      language,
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
