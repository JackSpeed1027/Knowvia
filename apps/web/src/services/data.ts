export type Resource = {
  organization_status?: "pending" | "organized"; // Older local snapshots omit this field.
  id: string;
  title: string;
  type: string;
  author: string;
  folders: string[];
  tags: string[];
  parse: string;
  ai: string;
  summary: string;
  url: string;
  date: string;
  fav: boolean;
  key?: string;
};
export type Note = {
  id: string;
  title: string;
  body: string;
  folder: string;
  tags: string[];
  source: string;
  date: string;
  versions: string[];
};
export type Task = {
  id: string;
  title: string;
  step: number;
  status: string;
  updates: string[];
  scope: string;
};
export type Chat = {
  id: string;
  title: string;
  messages: { role: string; text: string; source?: string }[];
  scope: string;
};
export type Folder = { id: string; title: string; parent: string };
export const steps = [
  "理解研究目标",
  "检索个人知识库",
  "阅读相关资料",
  "整理证据",
  "生成研究报告",
  "等待用户检查",
];
export const tags = [
  "工作流",
  "持久化",
  "阅读中",
  "并发",
  "数据库",
  "论文",
  "案例",
  "索引",
  "实践",
  "算法",
];
const topics = [
  ["agent", "AI Agent", ""],
  ["lang", "LangGraph", "agent"],
  ["checkpoint", "Checkpoint", "lang"],
  ["memory", "Memory", "lang"],
  ["rag", "RAG", "agent"],
  ["mcp", "MCP", "agent"],
  ["java", "Java 后端", ""],
  ["thread", "并发编程", "java"],
  ["spring", "Spring", "java"],
  ["redis", "Redis", "java"],
  ["algo", "算法", ""],
  ["leet", "LeetCode", "algo"],
];
export const folders: Folder[] = topics.map(([id, title, parent]) => ({
  id,
  title,
  parent,
}));
const catalog = [
  [
    "LangGraph 持久化与 Checkpoint 机制",
    "网页",
    "LangChain",
    "lang",
    "持久化",
    "检查点在图执行的步骤边界保存状态，使研究任务可以从已有进度继续。",
    "https://docs.langchain.com/oss/python/langgraph/persistence",
  ],
  [
    "Java 并发编程：理解线程池的执行流程",
    "视频",
    "技术学习频道",
    "thread",
    "并发",
    "从任务提交、工作队列到拒绝策略，梳理线程池的执行路径。",
    "https://www.bilibili.com",
  ],
  [
    "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks",
    "PDF",
    "Patrick Lewis 等",
    "rag",
    "论文",
    "理解检索器与生成器如何协同利用外部文档。",
    "https://arxiv.org/abs/2005.11401",
  ],
  [
    "PostgreSQL 查询计划与索引扫描",
    "网页",
    "PostgreSQL",
    "java",
    "索引",
    "通过执行计划理解顺序扫描与索引扫描的成本。",
    "https://www.postgresql.org/docs/current/using-explain.html",
  ],
  [
    "LangGraph 多轮对话中的短期记忆",
    "Markdown",
    "个人摘录",
    "memory",
    "工作流",
    "用线程标识组织跨轮次的对话状态。",
    "",
  ],
  [
    "Redis 持久化策略比较",
    "网页",
    "Redis",
    "redis",
    "数据库",
    "比较快照和追加日志在恢复时间与数据丢失窗口上的差异。",
    "https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/",
  ],
  [
    "Spring Boot 配置优先级速查",
    "Word",
    "学习小组",
    "spring",
    "实践",
    "记录环境变量、配置文件和命令行参数的覆盖顺序。",
    "",
  ],
  [
    "LeetCode 146：LRU 缓存",
    "网页",
    "LeetCode",
    "leet",
    "算法",
    "哈希表和双向链表分别负责定位与维护访问顺序。",
    "https://leetcode.com/problems/lru-cache/",
  ],
  [
    "MCP 工具接口设计记录",
    "TXT",
    "个人摘录",
    "mcp",
    "案例",
    "为工具声明清晰的输入结构与可恢复错误。",
    "",
  ],
  [
    "向量检索中的召回率评估",
    "PDF",
    "读书会",
    "rag",
    "论文",
    "用标注集比较不同检索参数的召回结果。",
    "",
  ],
  [
    "Java 内存模型与可见性",
    "视频",
    "技术学习频道",
    "thread",
    "并发",
    "观察同步边界对变量可见性的影响。",
    "https://www.bilibili.com",
  ],
  [
    "检查点恢复实验日志",
    "Markdown",
    "个人摘录",
    "checkpoint",
    "持久化",
    "记录中断前后的状态快照和恢复步骤。",
    "",
  ],
];
export const resources: Resource[] = catalog.map(
  ([title, type, author, folder, tag, summary, url], i) => ({
    id: "r" + i,
    organization_status: "pending",
    title,
    type,
    author,
    folders: [folder],
    tags: [tag],
    summary,
    url,
    date: "2026-11-" + String(28 - i),
    parse: ["已完成", "部分解析", "已完成", "正在解析", "解析失败", "等待处理"][
      i % 6
    ],
    ai: i === 2 ? "正在分析" : i % 6 === 0 ? "已完成" : "等待处理",
    fav: false,
  }),
);
export const notes: Note[] = resources.slice(0, 6).map((r, i) => ({
  id: "n" + i,
  title: r.title + " · 学习笔记",
  body: "## 阅读摘记\n\n" + r.summary,
  folder: r.folders[0],
  tags: r.tags,
  source: r.id,
  date: r.date,
  versions: [],
}));
export const chats: Chat[] = resources.slice(0, 3).map((r, i) => ({
  id: "c" + i,
  title: r.title,
  scope: r.folders[0],
  messages: [{ role: "Agent", text: r.summary, source: r.id }],
}));
export const tasks: Task[] = [
  "Checkpoint 工作原理研究",
  "RAG 论文阅读报告",
  "线程池执行路径整理",
  "索引选择实验",
  "Redis 恢复策略比较",
].map((title, i) => ({
  id: "t" + i,
  title,
  scope: ["lang", "rag", "thread", "java", "redis"][i],
  status: ["正在执行", "已完成", "已完成", "已失败", "已取消"][i],
  step: [2, 5, 5, 2, 1][i],
  updates: [],
}));
export function report(t: Task) {
  if (/checkpoint/i.test(t.title) && t.scope !== "web")
    return "## Checkpoint 工作原理学习笔记\n\n### 状态保存\n图在执行边界记录状态与接下来的工作。线程标识把同一条执行历史关联起来。\n\n### 中断与恢复\n研究中断时先定位对应线程，加载最近一次有效的状态，再继续剩余步骤。\n\n### 实践检查\n1. 用同一线程执行两轮输入。\n2. 在中断前后比较状态快照。\n3. 检查具有外部副作用的步骤是否会被重复执行。\n\n模拟综合说明，供对照资料验证。";
  return (
    "## " +
    t.title +
    "\n\n### 研究摘要\n" +
    (resources.find((r) => r.folders.includes(t.scope))?.summary ??
      "已整理当前范围内的资料。") +
    "\n\n### 学习建议\n对照原始资料复述机制，再用一个最小示例验证。"
  );
}
