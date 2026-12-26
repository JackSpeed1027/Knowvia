# M0.2.1 · 从用户动作识别领域对象

**讨论稿。** 下图描述候选关系，暂未确定表结构、键类型或持久化方案。设计要能解释同一份资料出现在多个专题、同一篇笔记被同时编辑、引用多年以后仍可核验等情形。

```mermaid
erDiagram
    USER ||--o{ SOURCE : owns
    USER ||--o{ TOPIC : owns
    USER ||--o{ NOTE : owns
    TOPIC o|--o{ TOPIC : parent
    SOURCE ||--o{ SOURCE_TOPIC : assigned
    TOPIC ||--o{ SOURCE_TOPIC : contains
    NOTE ||--o{ NOTE_TOPIC : assigned
    TOPIC ||--o{ NOTE_TOPIC : contains
    SOURCE ||--o{ SOURCE_VERSION : revisions
    SOURCE_VERSION ||--o{ ANNOTATION : anchors
    NOTE ||--o{ NOTE_DRAFT : drafts
    NOTE ||--o{ NOTE_VERSION : history
    NOTE_VERSION ||--o{ CITATION : cites
    SOURCE_VERSION o|--o{ CITATION : sourceEvidence
    NOTE_VERSION o|--o{ CITATION : noteEvidence
```

## 资料的一生

一份资料有稳定身份。导入进入收件箱，解析失败仍可整理，放回收件箱也保留原 ID 和已确认分类。整理状态、解析进度、AI 分析、回收站状态分别变化。AI 推荐的专题和用户确认的成员关系需要分开。

以资料 101 为例，归入专题 1、2、3 时，关联模型有三对键。移出专题 2 只解除一对关系。关联表便于检查重复、限制跨用户关联和按专题反查，读取时需要连接。ID 数组简化整组读取，元素级约束、并发更新和反向查找需要额外设计。最终建表方案待议。

资料正文可能重抓或重新解析。定位需要记录具体正文版本、页码或时间戳等位置、原文片段和可选校验值。笔记引用可指向具体的历史笔记版本。图中两条证据关系是可选目标，单条库内引用应明确绑定其中一种。公开网络来源的留存边界待定。删除原资料应保留用户笔记并标明来源状态。

## 同一篇笔记的两个编辑者

| 步骤 | 需要保留的事实 |
| --- | --- |
| A 与 B 打开正式 v1 | 笔记身份一致，各自编辑所依据的版本可追踪 |
| A 基于 v1 生成 AI 建议 | 建议需绑定基准版本。展示差异不修改正式知识 |
| B 确认保存 v2 | 标题、正文和引用能够作为同一版本核验。检索与导出只用正式内容 |
| A 随后确认旧建议 | 拦截过期写入，保留 v2 与 A 的候选内容，供重新比较 |
| 用户确认合并或还原 | 追加一个新版本，保留 v1 与 v2 |

候选模型中，Note 保存身份和当前正式版本，NoteDraft 保存编辑内容及基准版本，NoteVersion 保存每次确认的历史。尚无正式版时允许只有草稿。版本检测与写入应在同一原子操作或事务中完成，具体实现待 M0.2.3 讨论。

## 接下来必须定的选择

- 按标签页、设备或编辑会话区分工作副本时，如何恢复并防止串写？
- 每版保存全部内容、保存差异，还是定期建立完整快照？比较读取、恢复、存储和审计代价。
- v3 已保存而向量仅有 v2 时，如何让检索反映真实版本？考虑版本过滤、关键词回退或等待索引，禁止把 v2 当成 v3 的证据。
- 会话与消息、研究任务与步骤、追加指令与中间产物怎样关联？搜索范围变更后，历史报告如何保留原始证据？

[笔记版本提案](../decisions/0004-note-versions.md) · [检索决策](../decisions/0003-retrieval.md) · [已复现的故障](../testing/QA-01.md)
