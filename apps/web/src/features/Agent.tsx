import { useState } from "react";
import Markdown from "react-markdown";
import { useWorkspace, update, uid } from "../services/workspace";
import { report, steps } from "../services/data";
import { go, Section, Empty, notify } from "../components/shared";
import { draftFrom } from "./Notes";
export function Agent({ scope }: { scope: string }) {
  const s = useWorkspace(),
    [id, I] = useState(
      s.chats.find((c) => c.scope === scope)?.id ||
        (!scope ? s.chats[0]?.id : ""),
    ),
    [ctx, C] = useState(scope || "library"),
    [mode, M] = useState(s.settings.mode),
    [msg, Q] = useState(() => sessionStorage.getItem("knowvia.prompt") || ""),
    [task, T] = useState("");
  const chat = s.chats.find((c) => c.id === id);
  function send() {
    if (!msg.trim()) return;
    const cid = id || uid(),
      tid = uid(),
      complex =
        mode === "复杂" || (mode === "自动" && /整理|研究|报告|笔记/.test(msg));
    update((v) => {
      let c = v.chats.find((c) => c.id === cid);
      if (!c) {
        c = { id: cid, title: msg.slice(0, 28), scope: ctx, messages: [] };
        v.chats.unshift(c);
      }
      const r =
        v.resources.find((r) => r.folders.includes(ctx)) ||
        (ctx === "library" ? v.resources[0] : undefined);
      c.scope = ctx;
      c.messages.push(
        { role: "你", text: msg },
        {
          role: "Agent",
          text: complex
            ? "已建立模拟研究计划，可以在任务面板查看进度。"
            : r
              ? "**模拟回答**\n\n" + r.summary
              : "当前范围使用模拟研究，没有可引用的来源。",
          source: r?.id,
        },
      );
      if (complex)
        v.tasks.unshift({
          id: tid,
          title: msg.slice(0, 60),
          step: 0,
          status: "正在执行",
          scope: ctx,
          updates: [],
        });
    });
    if (complex) T(tid);
    I(cid);
    Q("");
    sessionStorage.removeItem("knowvia.prompt");
  }
  return (
    <>
      <h1>Agent 工作空间</h1>
      <div className="chatlayout">
        <section className="card">
          <button
            onClick={() => {
              I("");
              T("");
              Q("");
            }}
          >
            ＋ 新建会话
          </button>
          {s.chats.map((c) => (
            <button
              className="row"
              key={c.id}
              onClick={() => {
                I(c.id);
                C(c.scope);
                T("");
              }}
            >
              {c.title}
            </button>
          ))}
        </section>
        <Section title={chat?.title || "新会话"}>
          <div className="bar">
            <select
              aria-label="研究范围"
              value={ctx}
              onChange={(e) => C(e.target.value)}
            >
              <option value="library">个人知识库</option>
              <option value="web">互联网研究</option>
              {s.folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
            <select
              aria-label="任务模式"
              value={mode}
              onChange={(e) => M(e.target.value)}
            >
              {["自动", "简单", "复杂"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          {chat?.messages.map((m, i) => (
            <article className="message" key={i}>
              <small>{m.role} · 模拟会话</small>
              <Markdown>{m.text}</Markdown>
              {m.source && (
                <button onClick={() => go("resource/" + m.source)}>
                  来源 · {s.resources.find((r) => r.id === m.source)?.title}
                </button>
              )}
              {m.role === "Agent" && (
                <button
                  onClick={() =>
                    navigator.clipboard
                      .writeText(m.text)
                      .then(() => notify("已复制"))
                      .catch(() => notify("浏览器未授权复制"))
                  }
                >
                  复制
                </button>
              )}
            </article>
          ))}
          <button
            className="link"
            onClick={() =>
              Q(
                "结合我收藏的 LangGraph 资料，帮我整理 Checkpoint 的工作原理，并形成系统化学习笔记。",
              )
            }
          >
            使用 Checkpoint 研究示例
          </button>
          <textarea
            value={msg}
            onChange={(e) => Q(e.target.value)}
            placeholder="向 Agent 提问或描述研究目标…"
          />
          <button className="primary" disabled={!msg.trim()} onClick={send}>
            发送
          </button>
        </Section>
      </div>
      {task && <TaskView id={task} />}
    </>
  );
}
export function Tasks() {
  const s = useWorkspace(),
    [status, F] = useState("");
  return (
    <>
      <h1>Agent 任务中心</h1>
      <div className="tabs">
        {["", "正在执行", "已完成", "已失败", "已取消"].map((x) => (
          <button
            className={status === x ? "active" : ""}
            key={x}
            onClick={() => F(x)}
          >
            {x || "全部"}
          </button>
        ))}
      </div>
      <div className="grid">
        {s.tasks
          .filter((t) => !status || t.status === status)
          .map((t) => (
            <button
              className="card left"
              key={t.id}
              onClick={() => go("task/" + t.id)}
            >
              <span className="pill">{t.status}</span>
              <h2>{t.title}</h2>
              <small>{steps[t.step]}</small>
              <progress value={t.step + 1} max="6" />
            </button>
          ))}
      </div>
    </>
  );
}
export function TaskView({ id }: { id: string }) {
  const s = useWorkspace(),
    t = s.tasks.find((t) => t.id === id),
    [msg, M] = useState("");
  if (!t) return <Empty />;
  const r = s.resources.find((r) => r.folders.includes(t.scope));
  return (
    <>
      <h1>{t.title}</h1>
      <Section title="执行计划">
        <span className="pill">{t.status} · 本地模拟</span>
        <ol>
          {steps.map((x, i) => (
            <li key={x}>
              {i < t.step ? "✓ " : i === t.step ? "● " : "○ "}
              {x}
            </li>
          ))}
        </ol>
        {t.step >= 2 && r && (
          <button onClick={() => go("resource/" + r.id)}>
            中间成果 · {r.title}
          </button>
        )}
        {t.status === "正在执行" && (
          <button
            onClick={() =>
              update((v) => {
                v.tasks.find((x) => x.id === id)!.status = "已取消";
              })
            }
          >
            取消任务
          </button>
        )}
        {t.status === "已失败" && (
          <p>
            模拟检索超时。
            <button
              onClick={() =>
                update((v) => {
                  v.tasks.find((x) => x.id === id)!.status = "正在执行";
                })
              }
            >
              从当前步骤重试
            </button>
          </p>
        )}
      </Section>
      <Section title="追加研究指令">
        {t.updates.map((x, i) => (
          <p key={i}>{x}</p>
        ))}
        <input
          placeholder="补充关注的问题"
          value={msg}
          onChange={(e) => M(e.target.value)}
        />
        <button
          disabled={!msg.trim() || ["已取消", "已失败"].includes(t.status)}
          onClick={() => {
            update((v) => {
              const task = v.tasks.find((x) => x.id === id)!;
              task.updates.push(msg);
              if (task.status === "已完成") {
                task.step = 3;
                task.status = "正在执行";
              }
            });
            M("");
          }}
        >
          提交指令
        </button>
      </Section>
      {t.status === "已完成" && (
        <Section title="研究报告 · 模拟草稿">
          <Markdown>{report(t) + "\n\n" + t.updates.join("\n\n")}</Markdown>
          <button
            className="primary"
            onClick={() =>
              draftFrom(
                t.title,
                report(t) + "\n\n" + t.updates.join("\n\n"),
                r?.id || "",
                t.scope,
              )
            }
          >
            审阅并保存为笔记
          </button>
        </Section>
      )}
    </>
  );
}
