import { useEffect, useState } from "react";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";

const extensions = [
  markdown({ base: markdownLanguage, completeHTMLTags: false }),
  EditorView.lineWrapping,
  EditorView.contentAttributes.of({ "aria-label": "Markdown 正文" }),
];

/** 编辑原始 Markdown，输入法、撤销和语法高亮由 CodeMirror 提供。 */
export default function MarkdownNoteEditor({ value, onChange, readOnly }: {
  value: string; onChange: (value: string) => void; readOnly: boolean;
}) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.dataset.theme === "dark"));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return <CodeMirror value={value} onChange={onChange} readOnly={readOnly}
    theme={dark ? "dark" : "light"} extensions={extensions}
    basicSetup={{ lineNumbers: false, foldGutter: false, highlightActiveLine: false, highlightActiveLineGutter: false }}
    minHeight="260px" />;
}
