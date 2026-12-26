# 工程文档导航

[最新进度](progress/CURRENT.md) · [项目首页](../README.md) · [阶段路线](progress/ROADMAP.md)

| 要回答的问题 | 阅读顺序 |
| --- | --- |
| 用户要完成什么？ | [产品说明](../KNOWVIA_PRODUCT_BRIEF.md) → [交互取舍](product/prototype.md) |
| 原型能运行到哪里？ | [本地运行](../README.md#本地体验) → [独立复验](testing/QA-01.md) |
| 谁拥有数据与写入权限？ | [系统边界](architecture/overview.md) → [领域模型草案](database/domain.md) |
| 长任务如何执行与恢复？ | [Java 与 Python 的通信](api/worker.md) |
| 我应该怎样提交一个可复验的改动？ | [开发流程](development/workflow.md) → [Agent 工作约定](../AGENTS.md) |

## 架构决策索引

| 记录 | 当前结论 |
| --- | --- |
| [0001 模块化单体](decisions/0001-modular-monolith.md) | Java 业务模块共用一个部署单元 |
| [0002 Java 与 Python](decisions/0002-java-python.md) | Java 管业务与写入，Python 执行智能处理。具体协议待定 |
| [0003 检索与索引](decisions/0003-retrieval.md) | 正式内容为依据。新版向量滞后时的读取策略待定 |
| [0004 笔记版本](decisions/0004-note-versions.md) | 提案，待讨论并发控制与历史存储 |

决策记录说明为什么选择某个方向。实现状态与验证结论以当前进度和对应测试记录为准。
