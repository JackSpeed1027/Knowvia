export type KnowledgeRelation = {
  source: string;
  target: string;
  kind: "相似" | "前置" | "互补" | "重复";
  reason: string;
};
export const relations: KnowledgeRelation[] = [
  {
    source: "r0",
    target: "r4",
    kind: "相似",
    reason: "两份资料都涉及按线程保存图状态，短期记忆示例侧重连续对话。",
  },
  {
    source: "r0",
    target: "r11",
    kind: "互补",
    reason: "实验日志用中断与恢复的实际步骤补充机制说明。",
  },
  {
    source: "r4",
    target: "r0",
    kind: "前置",
    reason: "先理解检查点和线程标识，再比较多轮对话的状态。",
  },
  {
    source: "r11",
    target: "r0",
    kind: "重复",
    reason: "两份资料都介绍恢复已有快照，阅读时可以跳过重复的术语说明。",
  },
  {
    source: "r9",
    target: "r2",
    kind: "前置",
    reason: "先了解检索增强生成的检索阶段，再评估候选文档的召回率。",
  },
  {
    source: "r1",
    target: "r10",
    kind: "互补",
    reason: "线程池关注任务调度，内存模型补充任务间可见性的约束。",
  },
];
export const assessments: Record<
  string,
  { depth: string; prerequisite: string; exercise: string }
> = {
  网页: {
    depth: "概念与机制，适合已有基础的读者",
    prerequisite: "熟悉资料标题涉及的核心术语",
    exercise: "从原文找出一个配置示例，解释每个参数影响的行为。",
  },
  视频: {
    depth: "分章讲解，适合第一次接触此主题的学习者",
    prerequisite: "能够运行简单的 Java 示例",
    exercise: "在章节切换处暂停，先预测示例结果再对照字幕。",
  },
  PDF: {
    depth: "研究方法与实验，适合有基础的研究者",
    prerequisite: "了解检索与基础的实验评估方法",
    exercise: "提取实验变量、基线和结果，比较作者结论的适用条件。",
  },
  文档: {
    depth: "专题记录，适合复习和动手练习",
    prerequisite: "了解所选专题的基本概念",
    exercise: "沿记录复现实验，补充观察到的异常和下一步问题。",
  },
};
