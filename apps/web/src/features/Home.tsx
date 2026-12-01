import {useState} from "react";
import {
  ArrowRight,
  Folder,
  Sparkles,
  ScanLine,
} from "lucide-react";
import { useWorkspace, importItems, linkItem } from "../services/workspace";
import { go, Row, Section } from "../components/shared";
export function Home({ open }: { open: () => void }) {
  const [value,setValue]=useState(""),[error,setError]=useState(""),[result,setResult]=useState<{id:string;reused:boolean}|null>(null);
  const s = useWorkspace(),
    active = s.resources.filter(
      (r) => r.parse !== "已完成" || r.ai === "正在分析",
    );
  return (
    <>
      <header className="study-heading"><div><small>{new Intl.DateTimeFormat("zh-CN",{month:"long",day:"numeric",weekday:"long"}).format(new Date())}</small><h1>我的书房</h1></div><span>{s.settings.name}</span></header>
      <section className="capture-box"><h2>收藏链接</h2><form onSubmit={e=>{e.preventDefault();try{
        const [result]=importItems([linkItem(value)],"");setResult(result);setValue("");setError("");
      }catch(e){setError(e instanceof Error?e.message:"收藏失败")}}}>
        <input aria-label="收藏链接" value={value} onChange={e=>{setValue(e.target.value);setError("");setResult(null)}} placeholder="粘贴网页或视频链接" required/>
        <button className="primary">存入收件箱</button></form>
        {error&&<p role="alert">{error}</p>}
        <div className="capture-foot">{result?<span role="status">{result.reused?"已收藏过，沿用原资料。":"已存入收件箱，等待模拟解析。"} <button className="link" onClick={()=>go("resource/"+result.id)}>查看资料 →</button></span>:<small>先收藏，稍后整理</small>}
        <button className="link" onClick={open}>批量导入或选择文件</button></div></section>
      <div className="columns">
        <div>
          <Section title="最近收藏" action={() => go("resources")}>
            {s.resources.slice(0, 5).map((r) => (
              <Row r={r} key={r.id} />
            ))}
          </Section>
          <Section title="常用专题" action={() => go("folders")}>
            <div className="topics">
              {s.folders
                .filter((f) => !f.parent)
                .map((f) => (
                  <button key={f.id} onClick={() => go("folder/" + f.id)}>
                    <Folder />
                    {f.title}
                  </button>
                ))}
            </div>
          </Section>
        </div>
        <div>
          <section className="card study-task">
            <header>
              <span>
                <Sparkles size={17} /> Agent 研究台
              </span>

            </header>
            <h2>{s.tasks[0].title}</h2>
            <p>
              {s.tasks[0].status} · 步骤 {s.tasks[0].step + 1} / 6
            </p>
            <progress value={s.tasks[0].step + 1} max="6" />
            <button onClick={() => go("task/" + s.tasks[0].id)}>
              查看研究进度 <ArrowRight size={15} />
            </button>
          </section>
          <Section title="最新研究成果" action={() => go("tasks")}>
            {s.tasks
              .filter((t) => t.status === "已完成")
              .slice(0, 2)
              .map((t) => (
                <button
                  className="row"
                  key={t.id}
                  onClick={() => go("task/" + t.id)}
                >
                  <ScanLine size={18} />
                  <span>
                    <b>{t.title}</b>
                    <small>研究报告 · 模拟生成</small>
                  </span>
                </button>
              ))}
          </Section>
        </div>
      </div>
      <Section title="处理队列" action={() => go("inbox")}>
        {active.slice(0, 2).map((r) => (
          <Row key={r.id} r={r} />
        ))}
      </Section>
      <Section title="最近活动" action={() => go("notifications")}>
        {s.alerts.slice(0, 3).map((a, i) => (
          <button className="row" key={i} onClick={() => go(a.target)}>
            {a.title}
          </button>
        ))}
      </Section>
    </>
  );
}
