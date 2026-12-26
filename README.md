# Knowvia

个人学习与研究工作空间。从一条资料开始，带着选段提问，把有出处的研究结果整理成自己的 Markdown 笔记。

**2026-12-26 · 可交互前端原型 · 独立复验未通过**

| 当前进度 | 可核实的结果 |
| --- | --- |
| 已能体验 | 资料导入与整理、阅读续接、选段提问、研究计划、报告核验、笔记编辑与导出预览 |
| 最近一次复验 | 4 个原始回归用例通过。扩展复验发现 5 个问题，涉及笔记保护与检索范围 |
| 当前重点 | 先解决过期 AI 建议覆盖新版、冲突历史缺失及工作副本丢失。修复工作暂缓 |
| 设计进度 | 正在讨论领域模型。Java 业务后端和 Python 智能体服务尚未实现 |

[当前进度](docs/progress/CURRENT.md) · [复验清单](docs/testing/QA-01.md) · [路线图](docs/progress/ROADMAP.md) · [工程文档](docs/README.md)

## 本地体验

用 Node.js 24 和 npm 运行。项目从仓库根目录启动，开发服务器默认使用 5173 端口。

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

打开终端显示的本地地址。运行 `npm run build` 可检查 TypeScript 并生成生产构建。

建议使用独立浏览器配置和演示账号。登录、AI 回答、检索、研究推进和 GitHub 导出均为本地模拟，数据保存在浏览器中。请勿输入真实密钥或存放唯一一份笔记。示例中的研究内容与引用仅用于交互演示。

## 两分钟体验路径

1. 从首页继续阅读 Anthropic 技术文章，选中一段，点「问 Agent」。切到全屏，检查选段与提问范围。
2. 将问题升级为深度研究，确认计划。推进任务并追加一条要求，观察指令何时生效。
3. 打开待审阅报告，点引用编号查看原句。采纳为草稿，在笔记中再次核验出处，最后决定是否保存正式版本。

## 代码入口

| 想了解 | 从这里读 |
| --- | --- |
| 产品目标和边界 | [产品说明](KNOWVIA_PRODUCT_BRIEF.md) · [原型交互决定](docs/product/prototype.md) |
| 当前原型 | [页面](src/views/) · [模拟状态与持久化](src/services/knowviaStore.tsx) · [范围检索](src/services/scopedRetrieval.ts) |
| 下一阶段设计 | [架构概览](docs/architecture/overview.md) · [领域模型](docs/database/domain.md) · [长任务通信](docs/api/worker.md) |
| 参与协作 | [开发与验收流程](docs/development/workflow.md) · [Agent 工作约定](AGENTS.md) |
