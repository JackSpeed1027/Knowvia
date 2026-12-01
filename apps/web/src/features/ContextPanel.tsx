import { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useWorkspace, update, uid } from "../services/workspace";
import { go } from "../components/shared";
export type PanelContext = {
  selection: string;
  location?: string;
  draftTitle?: string;
  draftBody?: string;
};
export function ContextPanel({
  page,
  id,
  name,
  context,
  close,
}: {
  page: string;
  id: string;
  name: string;
  context: PanelContext;
  close: () => void;
}) {
  const s = useWorkspace(),
    resource = ["resource", "reader"].includes(page)
      ? s.resources.find((r) => r.id === id)
      : undefined,
    note = page === "note" ? s.notes.find((n) => n.id === id) : undefined;
  const folder = s.folders.find(
    (f) =>
      f.id ===
      (resource?.folders[0] || note?.folder || (page === "folder" ? id : "")),
  );
  const [prompt, set] = useState(""),
    [messages, show] = useState<{ question: string; answer: string }[]>([]),
    [chatId] = useState(uid);
  const options = resource
    ? ["总结这份资料", "提取核心知识点"]
    : page === "note"
      ? ["检查逻辑", "生成总结"]
      : folder
        ? ["梳理专题资料", "列出学习顺序"]
        : ["梳理最近收藏", "查看研究进度"];
  function send(question: string) {
    const material =
      context.selection ||
      context.draftBody ||
      resource?.summary ||
      note?.body ||
      (folder
        ? s.resources
            .filter((r) => r.folders.includes(folder.id))
            .map((r) => r.title)
            .join("、")
        : s.resources
            .slice(0, 3)
            .map((r) => r.title)
            .join("、"));
    const text = material?.trim() || "当前上下文暂无可用内容。";
    const sentences = text
      .split(/[。！？\n]+/)
      .map((line) => line.trim())
      .filter(Boolean);
    let answer = "基于当前内容的模拟回答：" + text.slice(0, 300);
    if (question === "总结这份资料" || question === "生成总结")
      answer = "内容摘要：" + sentences.slice(0, 2).join("。");
    if (question === "提取核心知识点")
      answer = sentences
        .slice(0, 3)
        .map((line, index) => index + 1 + ". " + line)
        .join("\n");
    if (question === "检查逻辑")
      answer =
        "建议复核「" +
        sentences[0] +
        "」的前提、证据和适用范围，再检查后文结论。";
    if (question === "查看研究进度")
      answer = s.tasks
        .slice(0, 3)
        .map((t) => t.title + " · " + t.status)
        .join("\n");
    if (question === "列出学习顺序")
      answer =
        s.resources
          .filter((r) => r.folders.includes(folder?.id || ""))
          .slice(0, 5)
          .map((r, index) => index + 1 + ". " + r.title)
          .join("\n") || "当前专题暂无可排序的资料。";
    update((v) => {
      let chat = v.chats.find((c) => c.id === chatId);
      if (!chat) {
        chat = {
          id: chatId,
          title: question,
          scope: folder?.id || "library",
          messages: [],
        };
        v.chats.unshift(chat);
      }
      chat.messages.push(
        { role: "你", text: question },
        { role: "Agent", text: answer, source: resource?.id || note?.source },
      );
    });
    show([...messages, { question, answer }]);
    set("");
  }
  return (
    <aside className="context-panel" aria-label="上下文 Agent">
      <header>
        <h2>
          <Sparkles size={17} /> 上下文 Agent
        </h2>
        <button aria-label="关闭 Agent" onClick={close}>
          <X size={16} />
        </button>
      </header>
      <div className="context-body">
        <small>
          {name}
          {folder ? " / " + folder.title : ""}
        </small>
        <h3>
          {context.draftTitle ||
            resource?.title ||
            note?.title ||
            folder?.title ||
            name}
        </h3>
        {context.selection && (
          <blockquote>
            {context.selection}
            <small>{context.location}</small>
          </blockquote>
        )}
        <div className="filter-line">
          {options.map((q) => (
            <button key={q} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
        {messages.map((m, i) => (
          <div className="message" key={i}>
            <b>{m.question}</b>
            <p>{m.answer}</p>
          </div>
        ))}
      </div>
      <div className="context-compose">
        <textarea
          aria-label="向上下文 Agent 提问"
          placeholder="就当前内容提问…"
          value={prompt}
          onChange={(e) => set(e.target.value)}
        />
        <div className="bar">
          <button
            className="primary"
            disabled={!prompt.trim()}
            onClick={() => send(prompt)}
          >
            发送
          </button>
          <button onClick={() => go("agent/" + (folder?.id || ""))}>
            完整工作空间
          </button>
        </div>
        <small>本地模拟对话</small>
      </div>
    </aside>
  );
}
