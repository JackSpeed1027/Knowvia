import { KnowviaState } from '../domain/types';

export function createSeedState(): KnowviaState {
  return {
    isAuthenticated: true,
    user: {
      id: 'user-lin',
      email: 'lin.zhiwei@med-study.edu.cn',
      name: '林知微',
      bio: '临床医学硕士在读 · 兼修 AI 产品研究与个人知识体系搭建',
      workspaceName: '知微的知识工作空间',
      joinedAt: '2026-09-12',
    },
    topics: [
      {
        id: 'topic-med',
        name: '医学研究',
        parentId: null,
        description: '临床指南、循证医学论文与病例复习资料',
        accent: '#18794E',
        icon: 'stethoscope',
        pinned: true,
        createdAt: '2026-09-14',
      },
      {
        id: 'topic-cardio',
        name: '心血管临床',
        parentId: 'topic-med',
        description: '慢性心衰诊疗方案、临床随机对照试验（RCT）与指南分歧对比',
        accent: '#C93B5B',
        icon: 'heart-pulse',
        pinned: true,
        createdAt: '2026-10-02',
      },
      {
        id: 'topic-hf',
        name: '慢性心衰（HFrEF / HFpEF）',
        parentId: 'topic-cardio',
        description: 'SGLT2 抑制剂、ARNI 与传统四联疗法的证据演化',
        accent: '#2C4EC9',
        icon: 'activity',
        pinned: true,
        createdAt: '2026-11-05',
      },
      {
        id: 'topic-ebm',
        name: '循证方法学',
        parentId: 'topic-med',
        description: 'Meta 分析、亚组异质性与临床终点解读',
        accent: '#A15A1B',
        icon: 'microscope',
        pinned: false,
        createdAt: '2026-10-18',
      },
      {
        id: 'topic-product',
        name: '行业与产品研究',
        parentId: null,
        description: 'AI 知识工作流、产品调研报告与竞争格局分析',
        accent: '#6D48D6',
        icon: 'compass',
        pinned: true,
        createdAt: '2026-10-20',
      },
      {
        id: 'topic-tech',
        name: '技术与系统学习',
        parentId: null,
        description: '检索增强（RAG）、上下文工程与系统设计课程笔记',
        accent: '#0E7490',
        icon: 'cpu',
        pinned: false,
        createdAt: '2026-11-11',
      },
    ],
    sources: [
      {
        id: 'src-pdf-esc2026',
        title: '2026 ESC 慢性心力衰竭诊疗更新：HFrEF 与 HFpEF 药物起始顺序的临床分歧与共识',
        url: 'https://academic.oup.com/eurheartj/article/esc-hf-update-2026.pdf',
        normalizedUrl: 'academic.oup.com/eurheartj/article/esc-hf-update-2026.pdf',
        fileHash: 'sha256-esc2026-hf-pdf',
        type: 'pdf',
        domain: 'European Heart Journal (PDF)',
        author: 'McDonagh TA, Metra M, Adamo M, et al.',
        publishedAt: '2026-08-18',
        importedAt: '2026-12-20 09:30',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'organized',
        contentVersion: 1,
        topicIds: ['topic-cardio', 'topic-hf'],
        recommendedTopicIds: ['topic-hf'],
        tags: ['#指南共识', '#存在分歧', '#待精读'],
        recommendedTags: ['#指南共识'],
        preview: {
          overview: {
            background: '欧洲心脏病学会（ESC）针对 2023–2026 年间多项大型心衰临床试验结果发布更新声明，重点聚焦四联疗法快速滴定与 HFpEF 患者的 SGLT2i 地位。',
            summary: '指南将 SGLT2 抑制剂在 HFpEF 与 HFmrEF 中的推荐级别统一提升至 I 类（A 级证据），但在高龄（≥75 岁）且伴低血压倾向患者的起始顺序上，与北美 AHA/ACC 共识存在“同步小剂量启动 vs 阶梯滴定”的分歧。',
            takeaways: [
              'SGLT2 抑制剂（达格列净/恩格列净）现已覆盖全射血分数谱心衰，建议在住院稳定后尽早启动。',
              '针对收缩压 < 100 mmHg 的脆弱老年亚组，ESC 建议优先保留 SGLT2i 与小剂量 MRA，延缓 ARNI 上调。',
              '与 STRONG-HF 试验结论相比，真实世界队列提示高强度两周滴定在基层医院随访依从性下降 24%。',
            ],
            keyMeta: {
              文献类型: '临床指南更新（PDF · 5 页节选）',
              '样本/证据': '汇总 14 项大型 RCT（总样本 > 52,000 例）',
              核心分歧: '高龄低血压亚组的 ARNI 起始时机',
            },
          },
          valueAssessment: {
            coverageAndDepth: '结构严谨、证据链完整，既有 I–IIb 类推荐汇总表，也单独讨论了高龄与肾功能不全（eGFR 20–30）的真实世界落地困境。',
            practicalValue: '极高。对撰写慢性心衰综述和查房汇报可直接提供最新证据分级与对比指标。',
            prerequisites: '需要熟悉 HFrEF / HFpEF 分类标准及四联疗法（ARNI/ACEI、BB、MRA、SGLT2i）的基本药理机制。',
            recommendation: 'selective_read',
            recommendationLabel: '建议精读第 2–4 页（起始顺序与亚组分歧）',
            selectiveSections: '第 1 页背景概述可快速略过；第 2 页治疗路径、第 3 页老年低血压亚组与第 4 页与 AHA/ACC 分歧对比是核心价值所在。',
            libraryRelation: '你库里的正式笔记《心衰基础病理与一线用药笔记》已系统覆盖第 1 页的基础分型与药理机制，可直接跳读至第 2 页以后的最新试验分歧部分。',
          },
        },
        pdfPages: [
          {
            pageNumber: 1,
            heading: '第 1 页 · 摘要与证据更新背景',
            paragraphs: [
              {
                id: 'esc-p1-1',
                text: '近三年来，伴随 DELIVER、EMPEROR-Preserved 长期随访以及多项真实世界注册研究的公布，慢性心力衰竭的药物治疗范式正在从“按传统阶梯逐一加药”转向“早期多通路协同干预”。本更新旨在厘清全射血分数谱系（HFrEF、HFmrEF、HFpEF）中的核心证据变化。',
              },
              {
                id: 'esc-p1-2',
                text: '对于射血分数保留型心衰（HFpEF），长期以来缺乏显著降低硬终点的药物。综合最新 Meta 分析显示，SGLT2 抑制剂可使心血管死亡或心衰住院复合终点风险降低 20%（HR 0.80, 95% CI 0.73–0.87），且获益在合并或不合并 2 型糖尿病患者中高度一致。',
              },
            ],
          },
          {
            pageNumber: 2,
            heading: '第 2 页 · 四联疗法早期启动策略',
            paragraphs: [
              {
                id: 'esc-p2-1',
                text: '针对 HFrEF 住院患者，在血流动力学稳定、静脉利尿剂逐步减量后，指南推荐在出院前及出院后 6 周内尽快启动四类核心药物（ARNI 或 ACEI、β 受体阻滞剂、MRA 与 SGLT2 抑制剂）的小剂量联合方案，而非等待单一药物滴定至最大耐受剂量后再加用下一类。',
              },
              {
                id: 'esc-p2-2',
                text: '值得注意的是，早期联合策略的获益主要来源于前 30–90 天内再住院率的显著下降。在 STRONG-HF 试验中，高强度滴定组 180 天全因死亡或心衰再住院率较常规治疗组绝对降低 8.1%，但前提是前 6 周内完成 4 次门诊随访与 NT-proBNP 动态监测。',
              },
            ],
          },
          {
            pageNumber: 3,
            heading: '第 3 页 · 高龄（≥75 岁）与低血压亚组争议',
            paragraphs: [
              {
                id: 'esc-p3-1',
                text: '然而，欧洲多中心老年心衰注册队列（EURO-HF-Elder, n=6,420）提示，当患者年龄 ≥ 75 岁且基线收缩压位于 95–105 mmHg 区间时，同步起始 ARNI 与 β 受体阻滞剂导致症状性低血压中断治疗的比例高达 27.4%，显著高于 RCT 入组人群（11.2%）。',
              },
              {
                id: 'esc-p3-2',
                text: '因此，ESC 专家组对脆弱老年低血压亚组提出分层建议：优先起始对血压影响最小的 SGLT2 抑制剂与小剂量 MRA，待 2 周内体液容量与肾功能稳定后，再视静息心率与血压谨慎引入低剂量 ARNI 或选择性 β 受体阻滞剂。',
              },
            ],
          },
          {
            pageNumber: 4,
            heading: '第 4 页 · 与北美 AHA/ACC 共识的核心分歧',
            paragraphs: [
              {
                id: 'esc-p4-1',
                text: '与 ESC 的“血压表型分层顺序”不同，北美 2025 AHA/ACC 专家路径更强调“无论年龄，只要无症状性低血压即可尝试四联同步极小剂量启动”，认为延后 ARNI 启动可能错失早期左室逆重构窗口期。',
              },
              {
                id: 'esc-p4-2',
                text: '两派分歧的本质在于证据来源权重不同：AHA/ACC 高度依赖随机对照试验的意向性分析结果，而 ESC 更重视欧洲社区与老年共病队列中的停药风险与随访资源约束。',
              },
            ],
          },
          {
            pageNumber: 5,
            heading: '第 5 页 · 肾功能边界（eGFR 20–30）与随访建议',
            paragraphs: [
              {
                id: 'esc-p5-1',
                text: '启动 SGLT2 抑制剂后前 2–4 周内出现 eGFR 一过性下降 10%–15% 属于肾小球高滤过缓解的预期血流动力学效应，只要下降幅度不超过 30% 且无急性肾损伤征象，不应盲目停药。',
              },
            ],
          },
        ],
      },
      {
        id: 'src-pdf-aha2025',
        title: '2025 AHA/ACC 心衰快速四联启动路径：早期左室逆重构与真实世界依从性评估',
        url: 'https://www.ahajournals.org/doi/pdf/10.1161/aha-hf-pathway-2025',
        normalizedUrl: 'ahajournals.org/doi/pdf/10.1161/aha-hf-pathway-2025',
        fileHash: 'sha256-aha2025-hf-pdf',
        type: 'pdf',
        domain: 'Circulation (PDF)',
        author: 'Maddox TM, Januzzi JL, Allen LA, et al.',
        publishedAt: '2025-11-12',
        importedAt: '2026-12-20 09:42',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'organized',
        contentVersion: 1,
        topicIds: ['topic-cardio', 'topic-hf'],
        recommendedTopicIds: ['topic-hf'],
        tags: ['#指南共识', '#存在分歧'],
        recommendedTags: ['#存在分歧'],
        preview: {
          overview: {
            background: '北美心脏病学会推出的临床决策路径，主张打破“先老药后新药”的惯性，尽量在 2–4 周内铺齐四联基础剂量。',
            summary: '文章用 PROVE-HF 与 PIONEER-HF 随访数据论证：ARNI 早启动可使 6 个月左室射血分数（LVEF）平均提升 5.2%–9.4%，主张对无症状的轻度低血压（SBP 90–100 mmHg）不必过度保守。',
            takeaways: [
              '主张“先铺齐四类低剂量，再逐类滴定目标剂量”，优先于单药拉满。',
              '强调临床医生对“无症状低血压”的过度恐惧是导致 ARNI 处方率偏低的主因。',
              '提出电子病历（EHR）弹窗提醒可将出院 30 天四联达标率提升 18%。',
            ],
            keyMeta: {
              文献类型: '临床决策路径（PDF · 3 页节选）',
              主张立场: '倾向尽早四联同步极小剂量启动',
            },
          },
          valueAssessment: {
            coverageAndDepth: '实操流程图清晰，偏重临床执行路径，但对 ≥80 岁高龄衰弱人群的安全性讨论偏浅。',
            practicalValue: '非常适合与《2026 ESC 更新》对照阅读，构成综述的核心观点冲突对。',
            prerequisites: '了解基础心衰四联用药即可。',
            recommendation: 'deep_read',
            recommendationLabel: '值得精读全文（篇幅紧凑，且与 ESC 形成直接对照）',
            libraryRelation: '与《2026 ESC 慢性心力衰竭诊疗更新》在高龄低血压启动顺序上存在明确分歧。',
          },
        },
        pdfPages: [
          {
            pageNumber: 1,
            heading: '第 1 页 · 临床惯性与早期逆重构窗口',
            paragraphs: [
              {
                id: 'aha-p1-1',
                text: '美国 CHAMP-HF 注册研究显示，即使没有明确禁忌证，仍有超过 35% 的 HFrEF 患者在确诊 12 个月后未能同时接受四种基石药物治疗。延迟启动不仅造成可预防的再住院，也削弱早期心肌逆重构效应。',
              },
              {
                id: 'aha-p1-2',
                text: 'PROVE-HF 队列观察到，尽早以 24/26 mg 极小剂量起始沙库巴曲缬沙坦（ARNI），6 个月时患者平均 LVEF 较基线提升 5.2%，12 个月提升达 9.4%，且与 NT-proBNP 早期降幅显著相关。',
              },
            ],
          },
          {
            pageNumber: 2,
            heading: '第 2 页 · 无症状低血压的处理原则',
            paragraphs: [
              {
                id: 'aha-p2-1',
                text: '本共识明确区分“症状性低血压（伴头晕、黑矇、终末器官灌注不足）”与“无症状偏低血压（SBP 90–100 mmHg）”。对于后者，不建议仅仅因血压数值偏低而放弃或停用 ARNI，可先减停无预后获益的降压药或调整利尿剂剂量。',
              },
            ],
          },
          {
            pageNumber: 3,
            heading: '第 3 页 · 四联并行启动的门诊核查清单',
            paragraphs: [
              {
                id: 'aha-p3-1',
                text: '建议在出院后第 7 天与第 21 天分别复查血钾、血肌酐与容量状态；只要血钾 ≤ 5.2 mmol/L 且无明显症状性低血压，即维持四联小剂量并行推进。',
              },
            ],
          },
        ],
      },
      {
        id: 'src-web-chinese-cohort',
        title: '中国多中心高龄慢性心衰队列（China-HF-Senior）2 年随访：SGLT2i 优先策略的真实世界耐受性',
        url: 'https://www.cjcardiol.org.cn/article/china-hf-senior-2026',
        normalizedUrl: 'cjcardiol.org.cn/article/china-hf-senior-2026',
        type: 'web',
        domain: '中华心血管病研究网',
        author: '张明远, 李清岚 等（国内 18 家三甲医院协作组）',
        publishedAt: '2026-06-03',
        importedAt: '2026-12-21 15:10',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'organized',
        contentVersion: 1,
        topicIds: ['topic-cardio', 'topic-hf', 'topic-ebm'],
        recommendedTopicIds: ['topic-hf'],
        tags: ['#高价值', '#方法学'],
        recommendedTags: ['#高价值'],
        preview: {
          overview: {
            background: '国内首个针对 ≥75 岁慢性心衰住院患者的前瞻性真实世界队列，比较“SGLT2i 优先分步启动”与“传统四联同步启动”的 1 年持久治疗率。',
            summary: '在 2,840 例国内高龄患者中，SGLT2i 优先启动组在 90 天内因低血压或肾功能恶化停药的比例显著低于同步启动组（9.8% vs 21.6%），而 1 年全因再住院率无统计学劣效。',
            takeaways: [
              '国内高龄心衰患者平均体重指数（BMI）偏低，对起始标准剂量 ARNI 的低血压敏感性更高。',
              'SGLT2i 优先组 6 个月最终达成“三联及以上”比例反而高于同步组（71% vs 58%），印证“慢就是快”。',
              '局限性：为非随机前瞻队列，虽经倾向评分匹配（PSM），仍可能存在医生处方偏倚。',
            ],
            keyMeta: {
              研究设计: '前瞻性多中心真实世界队列（n=2,840）',
              核心结论: '高龄低体重人群 SGLT2i 优先分步耐受性更优',
            },
          },
          valueAssessment: {
            coverageAndDepth: '填补了欧美指南在东亚高龄低体重人群中的数据空白，并如实披露了倾向评分匹配后的残余混杂风险。',
            practicalValue: '非常适合作为本土证据补充进综述报告，与 ESC/AHA 分歧形成三角互证。',
            prerequisites: '了解倾向评分匹配（PSM）和观察性队列的偏倚来源。',
            recommendation: 'deep_read',
            recommendationLabel: '值得精读全文（本土数据稀缺，直接支撑高龄亚组讨论）',
            libraryRelation: '实证支持《2026 ESC 更新》第 3 页的保守分层观点，但证据等级低于 RCT。',
          },
        },
        sections: [
          {
            id: 'chf-sec-1',
            heading: '一、研究背景与国内人群特征',
            paragraphs: [
              {
                id: 'chf-p1',
                text: '欧美大型心衰随机对照试验中，亚洲患者占比通常不足 15%，且入组人群平均年龄多在 64–68 岁、BMI 超过 28 kg/m²。国内三甲医院心内科实际收治的慢性心衰住院患者中，≥75 岁人群占比已超四成，且普遍合并低体重与基础收缩压偏低。',
              },
            ],
          },
          {
            id: 'chf-sec-2',
            heading: '二、主要终点与 90 天停药率对比',
            paragraphs: [
              {
                id: 'chf-p2',
                text: '经倾向评分匹配后（每组 n=1,120），SGLT2 抑制剂优先分步启动组 90 天内因症状性低血压或肌酐升高 ≥30% 导致方案中断的比例为 9.8%，显著低于同步四联启动组的 21.6%（P < 0.001）。',
              },
              {
                id: 'chf-p3',
                text: '更有意思的是，随访至第 6 个月时，优先分步组因初期耐受良好、门诊失访率更低，最终稳定维持 ≥3 类指南导向药物（GDMT）的比例达到 71.2%，反而超过同步启动组的 58.4%。',
              },
            ],
          },
          {
            id: 'chf-sec-3',
            heading: '三、方法学局限与解读注意',
            paragraphs: [
              {
                id: 'chf-p4',
                text: '本研究并非随机对照试验，尽管校正了 28 项基线协变量，仍无法完全排除主治医师对衰弱程度的主观评估差异。因此结果应作为个体化临床决策的真实世界参考，而非否定同步策略在年轻耐受人群中的价值。',
              },
            ],
          },
        ],
      },
      {
        id: 'src-video-rag',
        title: '【深度课程】从零构建可溯源的个人知识 Agent：混合检索、记忆分层与防幻觉引用设计',
        url: 'https://www.bilibili.com/video/BV1Knowvia2026',
        normalizedUrl: 'bilibili.com/video/bv1knowvia2026',
        type: 'video',
        domain: '哔哩哔哩 · 课程视频',
        author: '系统架构课 · 陈远航',
        publishedAt: '2026-11-28',
        importedAt: '2026-12-22 20:15',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'organized',
        contentVersion: 1,
        topicIds: ['topic-tech', 'topic-product'],
        recommendedTopicIds: ['topic-tech'],
        tags: ['#高价值', '#方法学'],
        recommendedTags: ['#方法学'],
        preview: {
          overview: {
            background: '一节 38 分钟的系统工程实战课，剖析个人 AI 知识库为什么不能只靠“把文件塞进向量库”，重点讲解引用定位、记忆分层与人机确认边界。',
            summary: '讲师提出个人知识 Agent 的三大工程支柱：稳定锚点索引（页码/时间戳不漂移）、四层记忆解耦（会话/偏好/知识/任务工作记忆）、以及将 AI 产物严格限制为“草稿态”待人工确认。',
            takeaways: [
              '向量相似度检索对精确术语和数字指标容易漏召回，必须做 BM25 关键词 + 向量重排混合检索。',
              '把“用户偏好记忆”与“事实知识库”拆开管理，并对用户开放可视化编辑，是防止 Agent 跑偏的关键。',
              '引用校验应把“来源原话”“跨文档综合”“模型推理”分成三类，显著降低用户核查成本。',
            ],
            keyMeta: {
              视频时长: '38:20（已提取完整时间戳转录）',
              适用人群: 'AI 产品设计者、知识管理重度用户、工程学习者',
            },
          },
          valueAssessment: {
            coverageAndDepth: '概念拆解透彻，从实际翻车案例切入，没有空泛套话。',
            practicalValue: '可直接复用到产品设计与个人 RAG 实验架构中。',
            prerequisites: '了解基础 LLM 对话与文档分块（Chunking）概念即可。',
            recommendation: 'selective_read',
            recommendationLabel: '建议重点观看 08:40–26:10（锚点定位与记忆分层）',
            selectiveSections: '前 8 分钟为行业背景铺垫，已有了解可直接从 08:40 第二章开始。',
            libraryRelation: '与你「行业与产品研究」专题里的《2026 个人 AI 知识工作流调研》形成互补：一篇偏产品视角，本视频偏架构实现。',
          },
        },
        video: {
          durationSec: 2300,
          platform: 'Bilibili · 课程视频',
          chapters: [
            { title: '01 · 为什么传统稍后读和通用聊天都留不住知识', startSec: 0 },
            { title: '02 · 引用不漂移：段落、页码与时间戳锚点设计', startSec: 520 },
            { title: '03 · 四层记忆解耦与透明反哺机制', startSec: 1140 },
            { title: '04 · 长任务编排中的安全节点与补充指令', startSec: 1680 },
          ],
          transcript: [
            {
              id: 'vid-t1',
              startSec: 45,
              endSec: 118,
              speaker: '讲师',
              text: '大家都有过这种体验：收藏夹里躺了三百篇文章，ChatGPT 里聊了五十个窗口，结果真正要写报告的时候，还是得从零翻资料。问题的核心不是模型不够聪明，而是“资料存储”“阅读消化”和“Agent 记忆”三件事完全割裂。',
            },
            {
              id: 'vid-t2',
              startSec: 522,
              endSec: 605,
              speaker: '讲师',
              text: '做阅读器摘录和 AI 引用时，最容易踩的坑叫“锚点漂移”。比如用户在第 3 页划了一句话，打开摘录框还没点保存，顺手往下滚了两页看结论，结果糟糕的前端直接读取了当前滚动位置，把第 3 页的话记成了第 5 页。正确做法是在选中瞬间就把内容版本和原始定位拍成不可变快照。',
            },
            {
              id: 'vid-t3',
              startSec: 1145,
              endSec: 1235,
              speaker: '讲师',
              text: '很多产品把记忆做成了黑盒，用户随口说一句“帮我写幽默一点”，结果以后每次写严谨医学论文它都抖机灵。所以我们必须把长期偏好记忆做成透明的、带来源链接的卡片，让用户能看、能改、能删，同时把用户亲手确认保存的正式笔记当作最可信的知识记忆底座。',
            },
            {
              id: 'vid-t4',
              startSec: 1685,
              endSec: 1770,
              speaker: '讲师',
              text: '当 Agent 跑一个 5 分钟的多步研究任务时，用户半途突然想起加一个维度，千万不要把正在跑的检索粗暴 kill 掉重来。更好的体验是先明确显示“指令已收到”，等当前步骤完成进入安全节点后，复用前面依然有效的中间产物，只在受影响的步骤里应用新指令。',
            },
          ],
        },
      },
      {
        id: 'src-web-ai-workflow',
        title: '2026 个人 AI 知识工作流行业调研：从“聊天框”到“可溯源研究工作台”的演进',
        url: 'https://insights.productlab.io/2026-ai-knowledge-workspace',
        normalizedUrl: 'insights.productlab.io/2026-ai-knowledge-workspace',
        type: 'web',
        domain: 'ProductLab Insights',
        author: '周叙白 · 行业研究组',
        publishedAt: '2026-12-05',
        importedAt: '2026-12-23 11:05',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'organized',
        contentVersion: 1,
        topicIds: ['topic-product'],
        recommendedTopicIds: ['topic-product'],
        tags: ['#高价值'],
        recommendedTags: ['#高价值'],
        preview: {
          overview: {
            background: '调研 1,200 名科研人员、分析师与工程师使用 AI 工具处理长文档和文献的真实习惯。',
            summary: '78% 的深度用户表示“不敢直接把 AI 输出贴进正式笔记”，最核心的阻碍是无法快速分辨哪些是原文事实、哪些是 AI 脑补，以及担心 AI 误覆盖自己改好的文稿。',
            takeaways: [
              '用户对“AI 先出草稿、Diff 确认后再改正式笔记”的接受度比自动改写高 3.4 倍。',
              '单向导出到 GitHub / Obsidian 已成为重度知识管理者的安心底线（避免平台锁定）。',
            ],
            keyMeta: {
              调研样本: '1,200 名跨领域知识工作者',
              发布日期: '2026-12-05',
            },
          },
          valueAssessment: {
            coverageAndDepth: '一线用户访谈数据扎实，结论对产品设计有直接参考价值。',
            practicalValue: '高。适合做产品复盘与需求优先级论证。',
            prerequisites: '无特殊前置要求。',
            recommendation: 'deep_read',
            recommendationLabel: '值得精读全文（篇幅适中，数据扎实）',
            libraryRelation: '与你的视频课程《构建可溯源的个人知识 Agent》形成“产品需求 × 工程落地”互补关系。',
          },
        },
        sections: [
          {
            id: 'aiw-s1',
            heading: '一、聊天框范式的天花板',
            paragraphs: [
              {
                id: 'aiw-p1',
                text: '在过去两年里，大量 AI 产品试图用一个侧边聊天框解决所有阅读与研究问题。然而调研数据显示，一旦单次研究涉及超过 5 篇文献或需要反复迭代笔记结构，线性聊天记录会迅速淹没关键证据，用户不得不频繁上下翻找。',
              },
            ],
          },
          {
            id: 'aiw-s2',
            heading: '二、为什么「草稿隔离」与「三类溯源」决定信任度',
            paragraphs: [
              {
                id: 'aiw-p2',
                text: '受访的医学生与法学生普遍强调：他们并不排斥 AI 做跨文献归纳甚至合理推理，但前提是界面必须把“原文直接支持”“多篇综合归纳”“AI 补充推理”清楚分开，让他们把有限的核查精力集中在最关键的判断上。',
              },
            ],
          },
        ],
      },
      // --- INBOX ITEMS (unorganized, showing rich statuses) ---
      {
        id: 'src-inbox-1',
        title: 'FINEARTS-HF 亚组分析：非甾体盐皮质激素受体拮抗剂（Finerenone）在 HFmrEF/HFpEF 中的联合价值',
        url: 'https://www.nejm.org/doi/full/finearts-hf-subgroup-2026',
        normalizedUrl: 'nejm.org/doi/full/finearts-hf-subgroup-2026',
        type: 'pdf',
        domain: 'NEJM (PDF)',
        author: 'Solomon SD, McMurray JJV, et al.',
        publishedAt: '2026-12-10',
        importedAt: '2026-12-25 18:20',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'inbox',
        contentVersion: 1,
        topicIds: [],
        recommendedTopicIds: ['topic-hf', 'topic-cardio'],
        tags: [],
        recommendedTags: ['#待精读', '#高价值'],
        preview: {
          overview: {
            background: '探讨非甾体 MRA（非奈利酮）在已使用 SGLT2 抑制剂的 HFpEF 患者中叠加获益与高钾血症风险。',
            summary: '无论基线是否联合 SGLT2 抑制剂，非奈利酮均可进一步降低心衰恶化事件风险（RR 0.84），且联合 SGLT2i 组的高钾血症发生率较单用组反而略低。',
            takeaways: [
              'SGLT2i 与非奈利酮在 HFpEF 中呈现协同保护趋势，且 SGLT2i 有助于缓冲高钾风险。',
              '为 HFpEF “双基石”治疗提供最新高等级 RCT 证据。',
            ],
            keyMeta: {
              期刊: 'NEJM · 2026',
              推荐归类: '医学研究 / 心血管临床 / 慢性心衰',
            },
          },
          valueAssessment: {
            coverageAndDepth: '顶刊大样本亚组分析，统计严谨。',
            practicalValue: '极高，可直接补全你 HFpEF 综述中的 MRA 最新进展。',
            prerequisites: '了解 HFpEF 与 SGLT2i 基础机制。',
            recommendation: 'deep_read',
            recommendationLabel: '值得精读全文（直接补全 HFpEF 最新药物证据）',
            libraryRelation: '与你已整理的《2026 ESC 更新》高度互补，补充了 ESC 声明发布后的最新亚组数据。',
          },
        },
        pdfPages: [
          {
            pageNumber: 1,
            heading: '第 1 页 · FINEARTS-HF 联合 SGLT2i 亚组结果',
            paragraphs: [
              {
                id: 'fin-p1',
                text: '在 6,001 例 HFmrEF/HFpEF 患者中，基线联用 SGLT2 抑制剂亚组的复合终点相对风险降低幅度与未联用亚组一致（交互 P = 0.76），提示两者作用通路具有独立叠加价值。',
              },
              {
                id: 'fin-p2',
                text: '安全性分析显示，联合 SGLT2 抑制剂患者发生血钾 > 5.5 mmol/L 的比例为 8.1%，低于未联用组的 11.4%，可能与 SGLT2i 促进远端肾小管排钾有关。',
              },
            ],
          },
        ],
      },
      {
        id: 'src-inbox-2',
        title: '临床循证 Meta 分析中如何正确解读亚组交互 P 值（常见 5 个统计误区）',
        url: 'https://ebm-notes.org/subgroup-interaction-p-value',
        normalizedUrl: 'ebm-notes.org/subgroup-interaction-p-value',
        type: 'web',
        domain: 'EBM Notes',
        author: 'Prof. H. Altman',
        publishedAt: '2026-11-19',
        importedAt: '2026-12-25 19:05',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'inbox',
        contentVersion: 1,
        topicIds: [],
        recommendedTopicIds: ['topic-ebm'],
        tags: [],
        recommendedTags: ['#方法学'],
        preview: {
          overview: {
            background: '面向临床研究生的方法学短文，纠正常见的“只看某一亚组 P < 0.05 就宣称亚组差异”的错误。',
            summary: '判断亚组效应是否真实，必须看交互检验 P 值（P for interaction）、是否预先设定亚组以及生物学合理性，不能仅凭单一亚组置信区间是否跨 1 下结论。',
            takeaways: [
              '未做交互检验直接宣称“老年组无效、年轻组有效”是最常见的文献误读。',
              '事后探索性亚组结论应标注为“假设生成”，不可直接作为指南更改依据。',
            ],
            keyMeta: {
              阅读耗时: '约 6 分钟',
              推荐归类: '医学研究 / 循证方法学',
            },
          },
          valueAssessment: {
            coverageAndDepth: '短小精悍，举例直击临床读论文痛点。',
            practicalValue: '可直接用于核查你正在读的几篇心衰老年亚组论文统计是否过关。',
            prerequisites: '基础医学统计学。',
            recommendation: 'deep_read',
            recommendationLabel: '值得精读全文（6 分钟读完，立刻提升读论文准确度）',
            libraryRelation: '可作为《FINEARTS-HF 亚组分析》和《中国高龄心衰队列》的前置方法学参考。',
          },
        },
        sections: [
          {
            id: 'ebm-s1',
            heading: '为什么不能只看单个亚组的 P 值？',
            paragraphs: [
              {
                id: 'ebm-p1',
                text: '当把整体试验拆成 6 个亚组时，哪怕药物对所有人群效果完全一致，单纯因为样本量缩小和多重检验，也极容易出现某一亚组跨过无效线。正确做法是始终报告交互作用 P 值（P for interaction）。',
              },
            ],
          },
        ],
      },
      {
        id: 'src-inbox-3-failed',
        title: 'UpToDate 临床专题：射血分数降低型心衰的个体化滴定实践（受限页面）',
        url: 'https://www.uptodate.com/contents/hfref-pharmacologic-therapy-titration',
        normalizedUrl: 'uptodate.com/contents/hfref-pharmacologic-therapy-titration',
        type: 'web',
        domain: 'uptodate.com',
        author: 'UpToDate Editorial',
        publishedAt: '2026-12-01',
        importedAt: '2026-12-25 19:40',
        parseStatus: 'failed',
        parseError: '目标站点需要机构订阅登录（HTTP 403 / 付费墙限制），Knowvia 遵守站点规则未绕过访问控制。条目已保留为有效书签，你可以前往原站阅读或粘贴你合法获取的正文片段补充解析。',
        aiStatus: 'failed',
        aiError: '因正文尚未提取，AI 预览与价值评估暂未生成。补充正文后将自动触发分析。',
        organizeStatus: 'inbox',
        contentVersion: 1,
        topicIds: [],
        recommendedTopicIds: ['topic-hf'],
        tags: [],
        recommendedTags: ['#待精读'],
      },
      {
        id: 'src-inbox-4-partial',
        title: '【会议回放】2026 东方心脏病学会议：心衰多学科管理圆桌讨论（仅提取到前半段字幕）',
        url: 'https://www.bilibili.com/video/BV1OCC2026HF',
        normalizedUrl: 'bilibili.com/video/bv1occ2026hf',
        type: 'video',
        domain: '哔哩哔哩 · 会议视频',
        author: 'OCC 会议官方号',
        publishedAt: '2026-10-29',
        importedAt: '2026-12-25 20:10',
        parseStatus: 'partial',
        parseError: '视频前 25 分钟字幕已提取成功；后半段问答环节音频信噪比过低，暂未生成完整转录（已标记为部分可用）。',
        aiStatus: 'ready',
        organizeStatus: 'inbox',
        contentVersion: 1,
        topicIds: [],
        recommendedTopicIds: ['topic-cardio'],
        tags: [],
        recommendedTags: ['#待精读'],
        preview: {
          overview: {
            background: '仅基于已提取的前 25 分钟主旨发言生成概览（后半段问答未覆盖）。',
            summary: '多位心内科与全科主任讨论了基层医院随访心衰患者的真实瓶颈：出院后 14 天内复查血钾肌酐落实率不足 40%，导致滴定中断。',
            takeaways: [
              '基层随访断层是国内心衰四联达标率低的核心非药物因素。',
              '【部分可用提示】25:00 之后的专家自由问答尚未转录。',
            ],
            keyMeta: {
              可用范围: '00:00–25:00（部分可用）',
            },
          },
        },
        video: {
          durationSec: 2700,
          platform: 'Bilibili（部分转录可用）',
          chapters: [
            { title: '01 · 基层随访断层现状', startSec: 0 },
            { title: '02 · 护士主导的心衰门诊模式', startSec: 780 },
          ],
          transcript: [
            {
              id: 'occ-t1',
              startSec: 120,
              endSec: 195,
              speaker: '圆桌嘉宾',
              text: '很多指南写得非常理想，两周复查一次电解质和肾功能。但在地级市医院，很多高龄患者来一趟门诊非常折腾，结果自己停了药我们三个月后才知道。',
            },
          ],
        },
      },
      {
        id: 'src-inbox-5-analyzing',
        title: 'Anthropic Engineering Blog: Building Effective Research Agents with Tool-Use Checkpoints',
        url: 'https://www.anthropic.com/research/building-effective-research-agents',
        normalizedUrl: 'anthropic.com/research/building-effective-research-agents',
        type: 'web',
        domain: 'anthropic.com',
        author: 'Anthropic Engineering',
        publishedAt: '2026-12-18',
        importedAt: '2026-12-25 21:05',
        parseStatus: 'parsed',
        aiStatus: 'ready',
        organizeStatus: 'inbox',
        contentVersion: 1,
        topicIds: [],
        recommendedTopicIds: ['topic-tech', 'topic-product'],
        tags: [],
        recommendedTags: ['#方法学', '#高价值'],
        preview: {
          overview: {
            background: 'Anthropic 工程团队总结多步研究 Agent 在真实长任务中的可靠性经验，重点剖析可恢复检查点（Checkpoints）、运行中指令排队、来源范围隔离与长上下文记忆压缩策略。',
            summary: '高质量研究 Agent 应将规划、工具检索与报告综合拆分为可恢复的 checkpoints；用户中途补充指令需排队至当前工具批结束后生效，同时严格隔离单篇/专题检索边界以防跨领域串味。',
            takeaways: [
              '将长研究拆分为可恢复 checkpoints，可在工具超时或中途追问时复用已验证中间证据，无需推倒重来。',
              '运行中接收补充指令时，先标记“已收到”并等待当前工具批安全结束再增量应用，可避免中间状态损坏。',
              '文章倾向使用自动滚动摘要压缩会话记忆以节省 Token，这与你旧笔记中“透明可编辑记忆卡片”的治理立场存在分歧。',
            ],
            keyMeta: {
              阅读耗时: '约 9 分钟',
              推荐归类: '技术与系统学习 / 行业与产品研究',
            },
          },
          valueAssessment: {
            coverageAndDepth: '工程落地细节非常具体，直接覆盖长任务 checkpoints、steering 与上下文污染治理。',
            practicalValue: '极高，可直接对照你已沉淀的《可溯源个人知识库设计要点（课程复盘）》查漏补缺。',
            prerequisites: '了解基础 Agent 工具调用与 RAG 检索流程。',
            recommendation: 'deep_read',
            recommendationLabel: '值得精读（与你的旧笔记有 1 处重叠、1 处新补充与 1 处设计分歧）',
            selectiveSections: '重点阅读第 1 节（Checkpoints 排队机制）与第 3 节（记忆压缩分歧）。',
            libraryRelation: '与你的正式笔记《可溯源个人知识库设计要点（课程复盘）》和 B 站课程《构建可溯源的个人知识 Agent》高度相关，已在下方列出重叠、补充与分歧证据。',
          },
        },
        sections: [
          {
            id: 'ant-s1',
            heading: '1. Checkpoints and Graceful Steering in Long-Running Agents',
            paragraphs: [
              {
                id: 'ant-p1',
                text: 'Effective research agents separate planning, evidence gathering, and synthesis into resumable checkpoints. When users provide mid-flight guidance, queuing the directive until the current tool batch completes prevents corrupted intermediate state while preserving already-validated evidence.',
              },
              {
                id: 'ant-p2',
                text: 'Instead of restarting an entire research run when a user narrows a question or asks for an extra comparison table, checkpointed tool outputs act as immutable artifacts that downstream synthesis steps can selectively reuse.',
              },
            ],
          },
          {
            id: 'ant-s2',
            heading: '2. Explicit Scope Boundaries Prevent Cross-Domain Contamination',
            paragraphs: [
              {
                id: 'ant-p3',
                text: 'A frequent failure mode in personal knowledge agents is silent scope expansion: a user highlights a passage inside one technical article, clicks deepen research, and the orchestrator pulls unrelated workspace documents into the citation list. Scope must remain anchored to the active document unless the user explicitly widens retrieval.',
              },
            ],
          },
          {
            id: 'ant-s3',
            heading: '3. Automated Session Compaction vs. Explicit User Memory',
            paragraphs: [
              {
                id: 'ant-p4',
                text: 'To keep token budgets predictable during multi-hour investigations, we favor automatic background compaction that distills prior turns and user writing patterns into compact implicit memory summaries without interrupting the user for approval after every session.',
              },
            ],
          },
        ],
      },
    ],
    highlights: [
      {
        id: 'hl-1',
        sourceId: 'src-pdf-esc2026',
        anchor: {
          sourceId: 'src-pdf-esc2026',
          sourceTitle: '2026 ESC 慢性心力衰竭诊疗更新：HFrEF 与 HFpEF 药物起始顺序的临床分歧与共识',
          sourceType: 'pdf',
          contentVersion: 1,
          locatorType: 'pdf_page',
          locatorValue: 'p.3',
          locatorLabel: '第 3 页 · 第 1 段',
          quote: '当患者年龄 ≥ 75 岁且基线收缩压位于 95–105 mmHg 区间时，同步起始 ARNI 与 β 受体阻滞剂导致症状性低血压中断治疗的比例高达 27.4%，显著高于 RCT 入组人群（11.2%）。',
        },
        color: 'yellow',
        noteText: '关键真实世界数据！写综述“欧美分歧”那一节时，一定要把 27.4% vs 11.2% 和国内 China-HF-Senior 队列放进同一张对比表。',
        createdAt: '2026-12-21 16:40',
        linkedNoteId: 'note-hf-basics',
      },
      {
        id: 'hl-2',
        sourceId: 'src-video-rag',
        anchor: {
          sourceId: 'src-video-rag',
          sourceTitle: '【深度课程】从零构建可溯源的个人知识 Agent：混合检索、记忆分层与防幻觉引用设计',
          sourceType: 'video',
          contentVersion: 1,
          locatorType: 'timestamp',
          locatorValue: '08:42',
          locatorLabel: '08:42–10:05 · 转录片段',
          quote: '正确做法是在选中瞬间就把内容版本和原始定位拍成不可变快照。',
        },
        color: 'blue',
        noteText: '防漂移锚点原则：选段瞬间冻结定位，不以点击保存时的页面滚动位置为准。',
        createdAt: '2026-12-22 21:05',
      },
    ],
    relations: [
      {
        id: 'rel-ant-overlap',
        fromSourceId: 'src-inbox-5-analyzing',
        targetType: 'note',
        targetId: 'note-rag-architecture',
        relationType: 'overlap',
        reason: '与你旧笔记《可溯源个人知识库设计要点》在「以不可变中间产物保障可溯源与不覆盖主权」上观点重叠，无需重复记录基础理念。',
        evidence: 'Anthropic 第 1 节第 2 段 ↔ 你的旧笔记「核心原则」第 1–2 条',
        sourceLocator: '第 1 节 · Checkpoints',
        sourceQuote: 'checkpointed tool outputs act as immutable artifacts that downstream synthesis steps can selectively reuse.',
        targetLocator: '正式笔记 · 核心原则 第 1–2 条',
        targetQuote: '资料与笔记主权归用户：AI 只能产出草稿，绝不静默覆盖正式笔记；定位快照防漂移，划词瞬间冻结不可变定位。',
        status: 'confirmed',
        confidence: 'high',
      },
      {
        id: 'rel-ant-complement',
        fromSourceId: 'src-inbox-5-analyzing',
        targetType: 'note',
        targetId: 'note-rag-architecture',
        relationType: 'complementary',
        reason: '新文章补充了你旧笔记尚未展开的两项关键工程细节：运行中指令排队至工具批 checkpoints 后再应用，以及禁止静默扩大检索范围以防跨领域串味。',
        evidence: 'Anthropic 第 1–2 节 ↔ 你的旧笔记（尚缺长任务 checkpoints 与范围隔离小节）',
        sourceLocator: '第 2 节 · Explicit Scope Boundaries',
        sourceQuote: 'Scope must remain anchored to the active document unless the user explicitly widens retrieval.',
        targetLocator: '正式笔记 · 全文结构',
        targetQuote: '当前笔记仅覆盖了草稿主权、划词定位防漂移与记忆透明三项，尚未记录长任务 checkpoints 排队与单篇范围隔离规则。',
        status: 'suggested',
        confidence: 'high',
      },
      {
        id: 'rel-ant-conflict',
        fromSourceId: 'src-inbox-5-analyzing',
        targetType: 'note',
        targetId: 'note-rag-architecture',
        relationType: 'conflict',
        reason: '在长期记忆治理上存在明显分歧：Anthropic 主张后台自动压缩提炼隐式记忆以节省 Token 且不打扰用户；而你的旧笔记明确要求透明可编辑、可一键撤销的显式记忆机制。',
        evidence: 'Anthropic 第 3 节 ↔ 你的旧笔记「核心原则」第 3 条',
        sourceLocator: '第 3 节 · Automated Session Compaction',
        sourceQuote: 'we favor automatic background compaction that distills prior turns and user writing patterns into compact implicit memory summaries without interrupting the user for approval.',
        targetLocator: '正式笔记 · 核心原则 第 3 条',
        targetQuote: '透明可控的记忆反哺：展示每次回答参考了哪些旧笔记与个人偏好，允许用户一键修正或撤销。',
        status: 'suggested',
        confidence: 'high',
      },
      {
        id: 'rel-1',
        fromSourceId: 'src-pdf-esc2026',
        targetType: 'source',
        targetId: 'src-pdf-aha2025',
        relationType: 'conflict',
        reason: '两篇权威指南在“高龄且基线收缩压 95–105 mmHg 患者的 ARNI 启动顺序”上存在明显分歧：ESC 主张 SGLT2i/MRA 优先分层，AHA/ACC 主张无症状低血压仍尝试四联极小剂量并行启动。',
        evidence: 'ESC 更新第 4 页 vs AHA/ACC 路径第 2 页',
        sourceLocator: 'ESC 第 3–4 页',
        sourceQuote: '当患者年龄 ≥ 75 岁且基线收缩压位于 95–105 mmHg 区间时，建议优先起始对血压影响最小的 SGLT2 抑制剂与小剂量 MRA，待 2 周稳定后再评估 ARNI。',
        targetLocator: 'AHA/ACC 第 1–2 页',
        targetQuote: '对于无症状偏低血压（SBP 90–100 mmHg），不建议仅因数值偏低放弃 ARNI，可尝试 24/26 mg 极小剂量并行启动。',
        status: 'confirmed',
        confidence: 'high',
      },
      {
        id: 'rel-2',
        fromSourceId: 'src-pdf-esc2026',
        targetType: 'note',
        targetId: 'note-hf-basics',
        relationType: 'overlap',
        reason: '你的正式笔记《心衰基础病理与一线用药笔记》已梳理 HFrEF/HFpEF 诊断分型与四联基础药理，与本文第 1–2 页背景介绍重叠，可直接跳读至第 3 页高龄低血压亚组。',
        evidence: 'ESC 第 1–2 页 ↔ 个人笔记《心衰基础病理与一线用药笔记》第 1–2 节',
        sourceLocator: 'ESC 第 1–2 页',
        sourceQuote: 'HFrEF（LVEF ≤ 40%）一线治疗继续以 ARNI、β 受体阻滞剂、MRA 与 SGLT2i 四联为基础框架。',
        targetLocator: '正式笔记 · 第 1–2 节',
        targetQuote: '经典四联疗法（GDMT）药理对比：ARNI、β 受体阻滞剂、MRA、SGLT2i 机制与监测重点。',
        status: 'confirmed',
        confidence: 'high',
      },
      {
        id: 'rel-esc-note-comp',
        fromSourceId: 'src-pdf-esc2026',
        targetType: 'note',
        targetId: 'note-hf-basics',
        relationType: 'complementary',
        reason: '本文第 3 页用真实世界老年队列数据（同步启动停药率 27.4% vs RCT 11.2%）直接定量补充了你在旧笔记第 3 节写下的病房观察，可一键生成补充草稿。',
        evidence: 'ESC 第 3 页第 1 段 ↔ 你的旧笔记第 3 节「个人临床观察」',
        sourceLocator: 'ESC 第 3 页 · 第 1 段',
        sourceQuote: '当患者年龄 ≥ 75 岁且基线收缩压位于 95–105 mmHg 区间时，同步起始 ARNI 与 β 受体阻滞剂导致症状性低血压中断治疗的比例高达 27.4%，显著高于 RCT 入组人群（11.2%）。',
        targetLocator: '正式笔记 · 第 3 节 个人临床观察',
        targetQuote: '病房里遇到的 ≥75 岁老人，收缩压常在 95–105 mmHg 徘徊，直接四联同步启动极易出现头晕停药。',
        status: 'suggested',
        confidence: 'high',
      },
      {
        id: 'rel-3',
        fromSourceId: 'src-pdf-esc2026',
        targetType: 'source',
        targetId: 'src-web-chinese-cohort',
        relationType: 'complementary',
        reason: '国内 China-HF-Senior 队列提供了 2,840 例东亚高龄低体重患者的真实世界随访数据，实证补充了 ESC 对同步起始低血压停药风险的担忧。',
        evidence: 'China-HF-Senior 第二节（9.8% vs 21.6% 中断率）',
        sourceLocator: 'ESC 第 3 页',
        sourceQuote: '老年低血压人群同步起始四联停药率达 27.4%。',
        targetLocator: 'China-HF-Senior 第二节',
        targetQuote: 'SGLT2i 优先分步启动组 90 天停药率 9.8%，显著低于同步组 21.6%。',
        status: 'suggested',
        confidence: 'high',
      },
      {
        id: 'rel-4',
        fromSourceId: 'src-video-rag',
        targetType: 'source',
        targetId: 'src-web-ai-workflow',
        relationType: 'complementary',
        reason: '两份资料分别从“用户调研与产品信任原则”和“混合检索与记忆工程实现”解释了个人 AI 知识工作空间为何需要草稿隔离与三类溯源。',
        evidence: '视频 19:05 章节 & 调研报告第二节',
        status: 'confirmed',
        confidence: 'high',
      },
      {
        id: 'rel-5',
        fromSourceId: 'src-inbox-1',
        targetType: 'note',
        targetId: 'note-hf-basics',
        relationType: 'complementary',
        reason: 'FINEARTS-HF 亚组分析补充了你旧笔记中尚未纳入的非奈利酮联合 SGLT2i 交互数据（P = 0.76）及高钾血症风险下降证据（8.1% vs 11.4%）。',
        evidence: 'FINEARTS-HF 第 1 页 ↔ 你的旧笔记第 2 节 MRA 表格行',
        sourceLocator: 'FINEARTS-HF 第 1 页',
        sourceQuote: '联合 SGLT2 抑制剂患者发生血钾 > 5.5 mmol/L 的比例为 8.1%，低于未联用组的 11.4%。',
        targetLocator: '正式笔记 · 第 2 节 MRA 栏',
        targetQuote: 'MRA（螺内酯 / 非奈利酮）：阻断醛固酮受体、抗纤维化；常见不良反应为高钾血症、肾功能恶化。',
        status: 'suggested',
        confidence: 'high',
      },
    ],
    notes: [
      {
        id: 'note-hf-basics',
        title: '心衰基础病理与一线用药笔记',
        status: 'formal',
        topicIds: ['topic-cardio', 'topic-hf'],
        tags: ['#指南共识', '#高价值'],
        linkedSourceIds: ['src-pdf-esc2026', 'src-pdf-aha2025'],
        templateId: 'tpl-med-paper',
        updatedAt: '2026-12-22 14:20',
        currentVersion: 3,
        content: `# 心衰基础病理与一线用药笔记

## 1. 射血分数分型速览
- **HFrEF**：LVEF ≤ 40%，以心肌收缩力受损、神经内分泌过度激活为主。
- **HFmrEF**：LVEF 41%–49%，临床特征介于两者之间，SGLT2i 获益明确。
- **HFpEF**：LVEF ≥ 50%，核心病理为舒张功能障碍、微血管炎症与心室顺应性下降。

## 2. 经典四联疗法（GDMT）药理对比

| 药物类别 | 代表药物 | 核心机制 | 常见不良反应与监测重点 |
| :--- | :--- | :--- | :--- |
| ARNI | 沙库巴曲缬沙坦 | 脑啡肽酶抑制 + ARB 双重阻断 | 症状性低血压、血钾升高、肌酐波动 |
| β 受体阻滞剂 | 比索洛尔 / 美托洛尔 | 抑制交感过度激活、降低心率 | 心动过缓、乏力、支气管痉挛 |
| MRA | 螺内酯 / 非奈利酮 | 阻断醛固酮受体、抗纤维化 | 高钾血症、肾功能恶化 |
| SGLT2i | 达格列净 / 恩格列净 | 促尿钠排泄、改善心肌能量代谢 | 泌尿生殖道感染、早期 eGFR 一过性轻降 |

## 3. 我的个人临床观察与待追问
1. 病房里遇到的 ≥75 岁老人，收缩压常在 95–105 mmHg 徘徊，直接四联同步启动极易出现头晕停药。
2. 下一步需结合 2026 ESC 与 AHA/ACC 最新文献，整理一份高龄亚组起始顺序的对照综述。`,
        versions: [
          {
            version: 1,
            createdAt: '2026-11-10 10:15',
            kind: 'formal_save',
            summary: '初次整理 HFrEF / HFpEF 基础分型与四联机制',
            content: `# 心衰基础病理与一线用药笔记\n\n## 1. 射血分数分型速览\n- **HFrEF**：LVEF ≤ 40%\n- **HFmrEF**：LVEF 41%–49%\n- **HFpEF**：LVEF ≥ 50%\n\n## 2. 经典四联疗法\nARNI、β 受体阻滞剂、MRA、SGLT2i。`,
          },
          {
            version: 2,
            createdAt: '2026-12-08 19:30',
            kind: 'ai_diff_confirmed',
            summary: '确认应用 Agent 改写：将四联药理要点重构为对比表格',
            content: `# 心衰基础病理与一线用药笔记\n\n## 1. 射血分数分型速览\n- **HFrEF**：LVEF ≤ 40%，以心肌收缩力受损、神经内分泌过度激活为主。\n- **HFmrEF**：LVEF 41%–49%，临床特征介于两者之间。\n- **HFpEF**：LVEF ≥ 50%，核心病理为舒张功能障碍与心室顺应性下降。\n\n## 2. 经典四联疗法（GDMT）药理对比\n\n| 药物类别 | 代表药物 | 核心机制 | 常见不良反应与监测重点 |\n| :--- | :--- | :--- | :--- |\n| ARNI | 沙库巴曲缬沙坦 | 脑啡肽酶抑制 + ARB 双重阻断 | 症状性低血压、血钾升高 |\n| β 受体阻滞剂 | 比索洛尔 / 美托洛尔 | 抑制交感过度激活 | 心动过缓、乏力 |\n| MRA | 螺内酯 | 阻断醛固酮受体 | 高钾血症 |\n| SGLT2i | 达格列净 / 恩格列净 | 促尿钠排泄、改善心肌代谢 | 泌尿生殖道感染 |`,
          },
          {
            version: 3,
            createdAt: '2026-12-22 14:20',
            kind: 'formal_save',
            summary: '补充非奈利酮、SGLT2i 早期 eGFR 变化及个人病房观察',
            content: `# 心衰基础病理与一线用药笔记

## 1. 射血分数分型速览
- **HFrEF**：LVEF ≤ 40%，以心肌收缩力受损、神经内分泌过度激活为主。
- **HFmrEF**：LVEF 41%–49%，临床特征介于两者之间，SGLT2i 获益明确。
- **HFpEF**：LVEF ≥ 50%，核心病理为舒张功能障碍、微血管炎症与心室顺应性下降。

## 2. 经典四联疗法（GDMT）药理对比

| 药物类别 | 代表药物 | 核心机制 | 常见不良反应与监测重点 |
| :--- | :--- | :--- | :--- |
| ARNI | 沙库巴曲缬沙坦 | 脑啡肽酶抑制 + ARB 双重阻断 | 症状性低血压、血钾升高、肌酐波动 |
| β 受体阻滞剂 | 比索洛尔 / 美托洛尔 | 抑制交感过度激活、降低心率 | 心动过缓、乏力、支气管痉挛 |
| MRA | 螺内酯 / 非奈利酮 | 阻断醛固酮受体、抗纤维化 | 高钾血症、肾功能恶化 |
| SGLT2i | 达格列净 / 恩格列净 | 促尿钠排泄、改善心肌能量代谢 | 泌尿生殖道感染、早期 eGFR 一过性轻降 |

## 3. 我的个人临床观察与待追问
1. 病房里遇到的 ≥75 岁老人，收缩压常在 95–105 mmHg 徘徊，直接四联同步启动极易出现头晕停药。
2. 下一步需结合 2026 ESC 与 AHA/ACC 最新文献，整理一份高龄亚组起始顺序的对照综述。`,
          },
        ],
      },
      {
        id: 'note-rag-architecture',
        title: '可溯源个人知识库设计要点（课程复盘）',
        status: 'formal',
        topicIds: ['topic-tech', 'topic-product'],
        tags: ['#方法学', '#高价值'],
        linkedSourceIds: ['src-video-rag', 'src-web-ai-workflow'],
        templateId: 'tpl-video-summary',
        updatedAt: '2026-12-23 22:10',
        currentVersion: 1,
        content: `# 可溯源个人知识库设计要点（课程复盘）

## 核心原则
1. **资料与笔记主权归用户**：AI 只能产出草稿，绝不静默覆盖正式笔记。
2. **定位快照防漂移**：划词瞬间冻结 \`sourceId + contentVersion + locator\`。
3. **透明可控的记忆反哺**：展示每次回答参考了哪些旧笔记与个人偏好，允许用户一键修正或撤销。

## 参考来源
- 视频《从零构建可溯源的个人知识 Agent》（08:42, 19:05）
- 调研报告《2026 个人 AI 知识工作流行业调研》`,
        versions: [
          {
            version: 1,
            createdAt: '2026-12-23 22:10',
            kind: 'formal_save',
            summary: '初次沉淀视频课程与调研报告核心要点',
            content: `# 可溯源个人知识库设计要点（课程复盘）\n\n## 核心原则\n1. **资料与笔记主权归用户**：AI 只能产出草稿，绝不静默覆盖正式笔记。\n2. **定位快照防漂移**：划词瞬间冻结 \`sourceId + contentVersion + locator\`。\n3. **透明可控的记忆反哺**：展示每次回答参考了哪些旧笔记与个人偏好，允许用户一键修正或撤销。\n\n## 参考来源\n- 视频《从零构建可溯源的个人知识 Agent》（08:42, 19:05）\n- 调研报告《2026 个人 AI 知识工作流行业调研》`,
          },
        ],
      },
      {
        id: 'note-hf-draft-temp',
        title: '【草稿】HFpEF 双基石治疗随手记',
        status: 'draft',
        topicIds: ['topic-hf'],
        tags: ['#待精读'],
        linkedSourceIds: ['src-inbox-1'],
        updatedAt: '2026-12-25 18:45',
        currentVersion: 1,
        citations: [
          {
            id: 'ncit-hfpef-1',
            index: 1,
            sourceScope: 'personal_source',
            targetId: 'src-inbox-1',
            title: 'FINEARTS-HF 亚组分析：Finerenone 在 HFmrEF/HFpEF 中的联合价值',
            locatorLabel: '第 1 页 · 第 1–2 段',
            quote: '在 6,001 例 HFmrEF/HFpEF 患者中，基线联用 SGLT2 抑制剂亚组的复合终点相对风险降低幅度与未联用亚组一致（交互 P = 0.76）；血钾 > 5.5 mmol/L 比例为 8.1% vs 11.4%。',
          },
        ],
        content: `# HFpEF 双基石治疗随手记（草稿）

> 待确认 FINEARTS-HF 原文后再转正。

- SGLT2i + 非奈利酮在 HFpEF 中交互 P=0.76，存在独立叠加获益 [1]。
- 高钾血症风险在联用 SGLT2i 时反而有所下降（8.1% vs 11.4%）[1]。`,
        versions: [
          {
            version: 1,
            createdAt: '2026-12-25 18:45',
            kind: 'formal_save',
            summary: '草稿初始记录',
            content: `# HFpEF 双基石治疗随手记（草稿）\n\n- SGLT2i + 非奈利酮在 HFpEF 中交互 P=0.76，存在独立叠加获益。`,
          },
        ],
      },
    ],
    templates: [
      {
        id: 'tpl-med-paper',
        name: '医学文献精读与证据评估',
        category: '医学与科研',
        description: '按 PICO、核心结局、统计局限与临床启示结构化记录论文',
        content: `# [文献标题] 精读笔记

## 1. 研究背景与 PICO
- **研究人群（P）**：
- **干预措施（I）**：
- **对照方案（C）**：
- **主要终点（O）**：

## 2. 关键结果对比表
| 维度 | 干预组 | 对照组 | 统计意义与出处 |
| :--- | :--- | :--- | :--- |
| 主要复合终点 | | | |
| 关键安全性事件 | | | |

## 3. 方法学局限与与我库内资料的关系
- 局限性：
- 与已有笔记/指南的分歧：`,
      },
      {
        id: 'tpl-video-summary',
        name: '课程视频结构化复盘',
        category: '学习与课程',
        description: '记录关键时间戳、核心框架与可迁移行动点',
        content: `# [课程标题] 学习笔记

## 核心框架摘要
- 

## 关键时间戳摘录
- **[00:00]** 

## 我的实践迁移
1. `,
      },
      {
        id: 'tpl-industry',
        name: '行业与竞品研究分析',
        category: '职场与研究',
        description: '聚焦核心判断、数据证据、多方视角对比与待核验假设',
        content: `# [主题名称] 行业研究笔记

## 一句话核心判断
> 

## 多方案 / 竞品对比
| 维度 | 方案 A | 方案 B | 证据来源 |
| :--- | :--- | :--- | :--- |
| 核心定位 | | | |
| 优势与短板 | | | |

## 待验证假设与后续追踪
- `,
      },
      {
        id: 'tpl-review',
        name: '通用知识点与错题复盘',
        category: '通用学习',
        description: '适用于备考、面试与系统自学的精炼复盘模板',
        content: `# [主题] 复习笔记

## 核心概念（用自己的话）
- 

## 易错点 / 反直觉结论
- 

## 关联旧笔记
- `,
      },
    ],
    quickPrompts: [
      {
        id: 'qp-table-compare',
        name: '整理为分歧对比表格',
        description: '把当前资料或选段中的多方观点抽成结构化对比表，并标注出处',
        promptTemplate: '请结合当前上下文，将核心方案与观点分歧整理成清晰的 Markdown 对比表格，并标注每条结论的来源出处。',
        scopeHint: 'all',
      },
      {
        id: 'qp-link-my-notes',
        name: '对照我的旧笔记查漏补缺',
        description: '对比当前内容和我已保存的正式笔记，找出新增证据或矛盾点',
        promptTemplate: '请检索我个人库里的相关正式笔记，对比当前选段/资料：哪些我之前已经写过？哪些是新证据或与我旧笔记存在冲突？',
        scopeHint: 'reader',
      },
      {
        id: 'qp-med-limitations',
        name: '拆解统计方法与研究局限',
        description: '检查样本量、随机化、亚组交互 P 值与真实世界外推局限',
        promptTemplate: '请从循证医学方法学角度分析这段内容的证据等级、潜在偏倚、样本外推局限以及需要警惕的统计解读误区。',
        scopeHint: 'reader',
      },
      {
        id: 'qp-note-polish',
        name: '结合新文献增量补充本笔记',
        description: '不直接覆盖原文，以 Diff 形式建议新增章节与结构优化',
        promptTemplate: '请结合当前专题下的最新文献，为这篇正式笔记补充关键临床新证据与高龄亚组对比小节，保留我原有的个人观察风格，并以 Diff 形式供我审阅。',
        scopeHint: 'note',
      },
    ],
    memories: [
      {
        id: 'mem-1',
        category: 'preference',
        title: '偏好用对比表格梳理临床方案与观点分歧',
        detail: '在总结多篇文献或方案比较时，优先使用 Markdown 对比表格，明确列出「适用人群 / 优势 / 风险 / 证据来源」。',
        sourceLabel: '正式笔记《心衰基础病理与一线用药笔记》v2 确认记录',
        sourceType: 'note',
        sourceRefId: 'note-hf-basics',
        enabled: true,
        createdAt: '2026-12-08',
      },
      {
        id: 'mem-2',
        category: 'focus',
        title: '当前重点研究方向：高龄（≥75 岁）慢性心衰个体化用药',
        detail: '阅读心衰指南和 RCT 文献时，格外关注 ≥75 岁低血压/低体重亚组的真实世界耐受性与停药率数据。',
        sourceLabel: '正式笔记《心衰基础病理与一线用药笔记》第 3 节个人观察',
        sourceType: 'note',
        sourceRefId: 'note-hf-basics',
        enabled: true,
        createdAt: '2026-12-22',
      },
      {
        id: 'mem-3',
        category: 'habit',
        title: '习惯区分“RCT 证据”与“真实世界队列局限”',
        detail: '回答医学文献问题时，主动指出研究设计类型（RCT vs 观察性队列）与统计局限，避免把相关当因果。',
        sourceLabel: '专题对话《心血管临床 · 文献讨论》',
        sourceType: 'conversation',
        sourceRefId: 'conv-cardio',
        enabled: true,
        createdAt: '2026-12-21',
      },
      {
        id: 'mem-4',
        category: 'habit',
        title: '跨领域阅读偏好先看“与个人已有笔记的差异”',
        detail: '生成新资料预览或解释选段时，尽量先跳过基础定义，直接切入与库内已有知识的新增点和分歧点。',
        sourceLabel: '系统习惯提炼（可随时停用或删除）',
        sourceType: 'conversation',
        enabled: true,
        createdAt: '2026-12-23',
      },
    ],
    tasks: [
      {
        id: 'task-hf-review',
        title: '慢性心衰高龄亚组四联起始顺序分歧综述',
        prompt: '结合「慢性心衰」专题内的指南与队列文献，以及我之前写的《心衰基础病理与一线用药笔记》，梳理目前 ESC 与 AHA/ACC 在高龄低血压患者起始顺序上的核心分歧，生成一份可直接用于查房汇报的综述草稿。',
        topicId: 'topic-hf',
        conversationId: 'conv-cardio',
        scope: 'hybrid',
        modelTier: 'deep',
        modelUsed: 'Knowvia 平台默认 · 深入研究模型',
        status: 'completed',
        createdAt: '2026-12-25 14:10',
        updatedAt: '2026-12-25 14:16',
        planSteps: [
          {
            id: 'ps-1',
            title: '检索专题内文献与用户已有正式笔记',
            description: '调取《2026 ESC 更新》《2025 AHA/ACC 路径》《China-HF-Senior》及正式笔记《心衰基础病理与一线用药笔记》。',
            included: true,
          },
          {
            id: 'ps-2',
            title: '提取各指南推荐等级、血压阈值与停药率证据',
            description: '定位原文页码与核心试验指标（STRONG-HF、PROVE-HF、EURO-HF-Elder）。',
            included: true,
          },
          {
            id: 'ps-3',
            title: '核对观点分歧根源并补充本土真实世界证据',
            description: '交叉比对欧美指南分歧与国内高龄低体重队列，标注研究设计差异。',
            included: true,
          },
          {
            id: 'ps-4',
            title: '按个人偏好生成带三类溯源标签的对比综述草稿',
            description: '应用记忆偏好（对比表格 + 区分 RCT 与队列局限），输出可核验草稿。',
            included: true,
          },
        ],
        steps: [
          {
            id: 'st-1',
            index: 1,
            title: '检索专题内文献与用户已有正式笔记',
            description: '已完成个人资料库混合检索，命中 3 篇专题核心文献与 1 篇正式笔记。',
            status: 'completed',
            toolName: 'search_personal_library',
            durationSec: 4,
            evidenceCards: [
              {
                title: '2026 ESC 慢性心衰更新（第 3–4 页）',
                snippet: '≥75 岁且基线 SBP 95–105 mmHg 同步起始 ARNI+BB 停药率 27.4% vs RCT 11.2%。',
                sourceBadge: '个人库 · PDF',
              },
              {
                title: '你的正式笔记《心衰基础病理与一线用药笔记》',
                snippet: '已关联你在第 3 节记录的“病房 ≥75 岁低血压患者同步启动易头晕停药”观察。',
                sourceBadge: '个人正式笔记',
              },
            ],
          },
          {
            id: 'st-2',
            index: 2,
            title: '提取各指南推荐等级、血压阈值与停药率证据',
            description: '抽取 PROVE-HF、STRONG-HF 与 EURO-HF-Elder 核心数据并锁定页码锚点。',
            status: 'completed',
            toolName: 'extract_anchored_evidence',
            durationSec: 7,
            evidenceCards: [
              {
                title: '2025 AHA/ACC 快速启动路径（第 1–2 页）',
                snippet: 'PROVE-HF 显示早用 ARNI 6 个月 LVEF 提升 5.2%；区分症状性与无症状低血压。',
                sourceBadge: '个人库 · PDF',
              },
            ],
          },
          {
            id: 'st-3',
            index: 3,
            title: '核对分歧根源并结合本土队列做交叉分析',
            description: '已将补充指令“加入国内队列对比并标注非随机局限”应用到本步骤，复用了步骤 1–2 的全部证据。',
            status: 'completed',
            toolName: 'cross_check_conflicts',
            durationSec: 9,
            appliedDirectiveIds: ['dir-1'],
            evidenceCards: [
              {
                title: 'China-HF-Senior 国内多中心队列（第二节）',
                snippet: 'SGLT2i 优先分步组 90 天停药率 9.8% vs 同步组 21.6%（P < 0.001），6 个月 ≥3 联达成率更高。',
                sourceBadge: '个人库 · 网页',
              },
            ],
          },
          {
            id: 'st-4',
            index: 4,
            title: '按个人习惯偏好起草可溯源综述报告',
            description: '已套用你的偏好记忆「对比表格梳理分歧」与「标注 RCT/队列局限」，生成报告草稿。',
            status: 'completed',
            toolName: 'draft_structured_report',
            durationSec: 6,
          },
        ],
        directives: [
          {
            id: 'dir-1',
            text: '顺便把国内 China-HF-Senior 队列的 90 天停药率也放进对比表，并提醒方法学上非随机的局限。',
            createdAt: '2026-12-25 14:12',
            status: 'applied',
            appliedAtStepIndex: 3,
            appliedNote: '已复用步骤 1–2 产物，仅在步骤 3–4 增量纳入国内队列证据。',
          },
        ],
        usedMemoryIds: ['mem-1', 'mem-2', 'mem-3'],
        usedNoteIds: ['note-hf-basics'],
        reportTitle: '高龄慢性心衰四联起始顺序：ESC、AHA/ACC 与国内队列证据对比综述（草稿）',
        citations: [
          {
            id: 'cit-1',
            index: 1,
            sourceScope: 'personal_source',
            targetId: 'src-pdf-esc2026',
            title: '2026 ESC 慢性心力衰竭诊疗更新',
            locatorLabel: '第 3 页 · 第 1–2 段',
            quote: '当患者年龄 ≥ 75 岁且基线收缩压位于 95–105 mmHg 区间时，同步起始 ARNI 与 β 受体阻滞剂导致症状性低血压中断治疗的比例高达 27.4%……建议优先起始对血压影响最小的 SGLT2 抑制剂与小剂量 MRA。',
          },
          {
            id: 'cit-2',
            index: 2,
            sourceScope: 'personal_source',
            targetId: 'src-pdf-aha2025',
            title: '2025 AHA/ACC 心衰快速四联启动路径',
            locatorLabel: '第 1–2 页',
            quote: 'PROVE-HF 队列观察到尽早以 24/26 mg 极小剂量起始 ARNI，6 个月 LVEF 提升 5.2%；对于无症状偏低血压（SBP 90–100 mmHg），不建议仅因数值偏低放弃 ARNI。',
          },
          {
            id: 'cit-3',
            index: 3,
            sourceScope: 'personal_source',
            targetId: 'src-web-chinese-cohort',
            title: '中国多中心高龄慢性心衰队列（China-HF-Senior）',
            locatorLabel: '第二节 · 第 1–2 段',
            quote: 'SGLT2i 优先分步启动组 90 天停药率 9.8% 显著低于同步组 21.6%（P < 0.001）；第 6 个月稳定维持 ≥3 类 GDMT 比例 71.2% vs 58.4%。',
          },
          {
            id: 'cit-4',
            index: 4,
            sourceScope: 'personal_note',
            targetId: 'note-hf-basics',
            title: '你的正式笔记《心衰基础病理与一线用药笔记》',
            locatorLabel: '第 3 节 · 个人临床观察',
            quote: '病房里遇到的 ≥75 岁老人，收缩压常在 95–105 mmHg 徘徊，直接四联同步启动极易出现头晕停药。',
          },
          {
            id: 'cit-5',
            index: 5,
            sourceScope: 'public_web',
            title: 'ESC 2026 Heart Failure Congress Q&A 公开纪要',
            locatorLabel: '公开网络补充 · 专家问答摘要',
            quote: '欧洲基层全科医生随访间隔普遍为 4–8 周，难以复制 STRONG-HF 试验前 6 周 4 次密集门诊监测条件。',
            url: 'https://www.escardio.org/congress-2026-hf-qa',
          },
        ],
        reportBlocks: [
          {
            id: 'rb-1',
            kind: 'heading',
            level: 2,
            text: '一、核心结论与你的临床观察呼应',
          },
          {
            id: 'rb-2',
            kind: 'paragraph',
            provenance: 'cross_synthesis',
            citationIds: ['cit-1', 'cit-2', 'cit-4'],
            text: '你在《心衰基础病理与一线用药笔记》中记录的“高龄低血压患者同步四联易停药”困惑，恰好对应 2025–2026 年欧美两大指南最核心的分歧点：AHA/ACC 优先追求早期左室逆重构窗口，主张无症状低血压也可极小剂量并行启动；而 ESC 与国内队列更重视真实世界停药率，倾向以 SGLT2 抑制剂与小剂量 MRA 优先打底。',
          },
          {
            id: 'rb-3',
            kind: 'heading',
            level: 2,
            text: '二、三方证据与策略对比（按你的表格偏好生成）',
          },
          {
            id: 'rb-4',
            kind: 'table',
            table: {
              headers: ['来源 / 策略', '高龄低血压起始建议', '关键量化证据', '局限与注意'],
              rows: [
                {
                  cells: [
                    '2026 ESC 更新（分层优先）',
                    'SBP 95–105 mmHg 脆弱老人优先 SGLT2i + 小剂量 MRA，2 周后再加 ARNI',
                    '老年注册队列同步启动低血压停药率 27.4%（RCT 仅 11.2%）',
                    '依赖欧洲老年注册队列，延迟 ARNI 可能影响早期逆重构',
                  ],
                  provenance: 'source_fact',
                  citationIds: ['cit-1'],
                },
                {
                  cells: [
                    '2025 AHA/ACC 路径（并行启动）',
                    '区分症状性与无症状低血压；无症状 SBP 90–100 mmHg 仍尝试四联极小剂量并行',
                    'PROVE-HF 早用 ARNI 6 个月 LVEF 提升 5.2%，12 个月达 9.4%',
                    '高龄（≥80 岁）低体重衰弱亚组安全性数据相对有限',
                  ],
                  provenance: 'source_fact',
                  citationIds: ['cit-2'],
                },
                {
                  cells: [
                    'China-HF-Senior（国内队列）',
                    '东亚 ≥75 岁低体重人群 SGLT2i 优先分步启动耐受性显著更佳',
                    '90 天中断率 9.8% vs 21.6%；6 个月 ≥3 联维持率 71.2% vs 58.4%',
                    '前瞻观察性队列（PSM 匹配），非 RCT，仍存在处方选择偏倚',
                  ],
                  provenance: 'source_fact',
                  citationIds: ['cit-3'],
                },
              ],
            },
          },
          {
            id: 'rb-5',
            kind: 'heading',
            level: 2,
            text: '三、分歧根源剖析与临床实操建议',
          },
          {
            id: 'rb-6',
            kind: 'paragraph',
            provenance: 'cross_synthesis',
            citationIds: ['cit-1', 'cit-2', 'cit-5'],
            text: '综合欧美指南正文与公开会议纪要可见，两派并非对药物有效性有分歧，而是对“随访保障条件”的假设不同：STRONG-HF 的优异结果建立在前 6 周 4 次密集门诊监测之上，当基层医疗无法满足该随访频率时，高强度并行启动反而导致失访与断药。',
          },
          {
            id: 'rb-7',
            kind: 'callout',
            provenance: 'ai_inference',
            citationIds: ['cit-3', 'cit-4'],
            text: '【AI 推理与临床汇报补充建议】结合国内三甲与基层转诊现实，查房汇报时可提出“双轨判断标准”：若患者有条件在出院后 2 周内复诊且无直立性低血压，可参考 AHA/ACC 极小剂量并行；若为高龄独居、低 BMI 或随访不便者，采用 ESC + China-HF-Senior 支持的“SGLT2i 优先两周过渡”方案更具长期依从性。（此段为基于现有证据的综合推理，非单一指南原文条款，汇报前请结合科室共识核验。）',
          },
        ],
      },
      {
        id: 'task-running-demo',
        title: 'AI 知识工作空间防幻觉架构与产品信任机制调研',
        prompt: '结合我库里的课程视频《构建可溯源的个人知识 Agent》、行业调研报告与 Anthropic 最新工程文章，梳理“长任务可控性”与“草稿确认机制”的最佳实践。',
        topicId: 'topic-product',
        conversationId: 'conv-product',
        scope: 'topic',
        modelTier: 'auto',
        modelUsed: 'Knowvia 平台默认 · 深入研究模型（由自动档按复杂度选择）',
        modelNotice: '检测到本次任务涉及跨模态视频转录与多文档综合，自动模式已分配「深入研究模型」。',
        status: 'running',
        createdAt: '2026-12-25 21:14',
        updatedAt: '2026-12-25 21:18',
        planSteps: [
          {
            id: 'rp-1',
            title: '检索专题内的视频转录、行业调研与旧笔记',
            description: '提取 08:42、19:05、28:05 等关键时间戳段落与调研数据。',
            included: true,
          },
          {
            id: 'rp-2',
            title: '交叉比对「产品信任原则」与「工程实现机制」',
            description: '将用户调研痛点映射到锚点快照、记忆分层与安全节点机制。',
            included: true,
          },
          {
            id: 'rp-3',
            title: '整理架构设计检查清单草稿',
            description: '生成可直接复用的设计核查表并附原始时间戳与段落引用。',
            included: true,
          },
        ],
        steps: [
          {
            id: 'rst-1',
            index: 1,
            title: '检索专题内的视频转录、行业调研与旧笔记',
            description: '已完成检索，提取 4 段视频时间戳证言与 2 份文档片段。',
            status: 'completed',
            toolName: 'search_personal_library',
            durationSec: 5,
            evidenceCards: [
              {
                title: '视频《构建可溯源的个人知识 Agent》（08:42）',
                snippet: '选段瞬间拍成不可变快照，防止用户滚动或拖动进度条后定位漂移。',
                sourceBadge: '个人库 · 视频转录',
              },
              {
                title: '2026 个人 AI 知识工作流调研（第二节）',
                snippet: '78% 深度用户不敢直接把 AI 输出贴进正式笔记，草稿+Diff 接受度高 3.4 倍。',
                sourceBadge: '个人库 · 网页',
              },
            ],
          },
          {
            id: 'rst-2',
            index: 2,
            title: '交叉比对「产品信任原则」与「工程实现机制」',
            description: '正在映射调研痛点与工程落地方案（你现在可以在底部发送「运行中补充指令」，观察已收到 → 已应用流转）。',
            status: 'running',
            toolName: 'cross_check_conflicts',
          },
          {
            id: 'rst-3',
            index: 3,
            title: '整理架构设计检查清单草稿',
            description: '等待步骤 2 完成后生成带三类溯源标签的报告草稿。',
            status: 'pending',
            toolName: 'draft_structured_report',
          },
        ],
        directives: [],
        usedMemoryIds: ['mem-1', 'mem-4'],
        usedNoteIds: ['note-rag-architecture'],
        reportTitle: '个人 AI 知识工作台信任架构与长任务可控性检查清单（生成中）',
        citations: [
          {
            id: 'rcit-1',
            index: 1,
            sourceScope: 'personal_source',
            targetId: 'src-video-rag',
            title: '【深度课程】从零构建可溯源的个人知识 Agent',
            locatorLabel: '28:05–29:30 · 转录片段',
            quote: '先明确显示“指令已收到”，等当前步骤完成进入安全节点后，复用前面依然有效的中间产物，只在受影响的步骤里应用新指令。',
          },
          {
            id: 'rcit-2',
            index: 2,
            sourceScope: 'personal_source',
            targetId: 'src-web-ai-workflow',
            title: '2026 个人 AI 知识工作流行业调研',
            locatorLabel: '第二节',
            quote: '用户对“AI 先出草稿、Diff 确认后再改正式笔记”的接受度比自动改写高 3.4 倍。',
          },
        ],
        reportBlocks: [
          {
            id: 'rrb-1',
            kind: 'heading',
            level: 2,
            text: '一、已汇总的中间核心发现',
          },
          {
            id: 'rrb-2',
            kind: 'paragraph',
            provenance: 'source_fact',
            citationIds: ['rcit-2'],
            text: '一线调研显示，78% 的重度知识工作者不信任无确认的 AI 自动写入；提供草稿预览与 Diff 审阅使采纳意愿提升 3.4 倍。',
          },
          {
            id: 'rrb-3',
            kind: 'paragraph',
            provenance: 'cross_synthesis',
            citationIds: ['rcit-1', 'rcit-2'],
            text: '结合工程课程与调研结论，长任务可信度取决于两层保障：执行态支持“安全节点接收补充指令 + 复用已完成产物”，产物态坚持“三类溯源标签 + 人工显式转正”。',
          },
          {
            id: 'rrb-4',
            kind: 'callout',
            provenance: 'ai_inference',
            citationIds: ['rcit-1'],
            text: '【AI 建议】可在任务详情页提供“按溯源类型筛选高亮”按钮，帮助用户在 30 秒内集中抽查全部「AI 推理」段落。',
          },
        ],
      },
      {
        id: 'task-failed-demo',
        title: 'UpToDate 专题与本地临床指南交叉核对（已中断，可恢复）',
        prompt: '尝试解析 UpToDate 受限页面并与本地 ESC 指南对比。',
        topicId: 'topic-hf',
        scope: 'topic',
        modelTier: 'fast',
        modelUsed: 'Knowvia 平台默认 · 快速模型',
        status: 'failed',
        createdAt: '2026-12-25 19:50',
        updatedAt: '2026-12-25 19:51',
        planSteps: [
          { id: 'fp-1', title: '读取 ESC 2026 指南核心章节', description: '已从个人库完成读取', included: true },
          { id: 'fp-2', title: '读取 UpToDate 专题正文', description: '因目标源解析失败（403 权限受限）停止，未盲目重试', included: true },
        ],
        steps: [
          {
            id: 'fst-1',
            index: 1,
            title: '读取 ESC 2026 指南核心章节',
            description: '已完成并保留有效断点产物，恢复任务时无需重跑。',
            status: 'completed',
            toolName: 'search_personal_library',
            durationSec: 3,
          },
          {
            id: 'fst-2',
            index: 2,
            title: '读取 UpToDate 专题正文',
            description: '停止原因：原资料受付费墙权限限制暂无正文（权限类错误不盲目重试）。请先在收件箱手动补充正文，或排除该资料后从断点继续。',
            status: 'failed',
            toolName: 'read_source_content',
          },
        ],
        directives: [],
        usedMemoryIds: ['mem-2'],
        usedNoteIds: [],
        reportTitle: '任务尚未完成（可在断点恢复）',
        citations: [],
        reportBlocks: [],
      },
    ],
    conversations: [
      {
        id: 'conv-cardio',
        title: '高龄心衰四联起始顺序分歧探讨',
        contextType: 'topic',
        contextId: 'topic-hf',
        scope: 'hybrid',
        modelTier: 'deep',
        pinned: true,
        updatedAt: '2026-12-25 14:16',
        messages: [
          {
            id: 'msg-1',
            role: 'user',
            content: '帮我结合专题里的 ESC 2026、AHA/ACC 2025 和我之前的《心衰基础病理》笔记，深度研究一下高龄低血压患者到底该怎么安排四联起始顺序，生成一份综述草稿。',
            createdAt: '2026-12-25 14:10',
          },
          {
            id: 'msg-2',
            role: 'assistant',
            content: '已为你完成专题多步研究《慢性心衰高龄亚组四联起始顺序分歧综述》。\n\n本次研究结合了你专题内的 3 篇核心文献与正式笔记《心衰基础病理与一线用药笔记》，并按你的习惯整理了三方对比表格，明确区分了「来源事实 / 跨源综合 / AI 推理」。点击下方卡片即可进入研究工作台核验出处并决定是否保存为正式笔记。',
            createdAt: '2026-12-25 14:16',
            linkedTaskId: 'task-hf-review',
            modelLabel: '深入模式 · 平台默认',
            contextUsed: {
              scopeLabel: '专题「慢性心衰」+ 公开网络补充',
              sourceNames: ['2026 ESC 更新', '2025 AHA/ACC 路径', 'China-HF-Senior'],
              noteNames: ['心衰基础病理与一线用药笔记'],
              memoryLabels: ['偏好用对比表格梳理分歧', '关注 ≥75 岁高龄低血压亚组'],
              webUsed: true,
            },
          },
        ],
      },
      {
        id: 'conv-global-weekly',
        title: '本周知识复盘与跨专题联想',
        contextType: 'global',
        scope: 'personal',
        modelTier: 'auto',
        updatedAt: '2026-12-25 20:30',
        messages: [
          {
            id: 'msg-g1',
            role: 'user',
            content: '帮我盘点一下我最近一周沉淀的笔记和资料，哪些主题之间可以互相借鉴？',
            createdAt: '2026-12-25 20:28',
          },
          {
            id: 'msg-g2',
            role: 'assistant',
            content: '你本周主要围绕两条主线积累：\n\n| 研究主线 | 已沉淀核心产出 | 可延伸方向 |\n| :--- | :--- | :--- |\n| 慢性心衰高龄用药 | 3 篇核心文献 + 1 篇正式笔记 v3 + 1 份分歧综述 | 结合刚导入的 FINEARTS-HF 亚组，补全 HFpEF 双基石方案 |\n| 可溯源 AI 知识工作流 | 1 门深度视频课 + 1 份行业调研 + 1 篇复盘笔记 | 将「三类溯源」与「证据等级」思路结合到科研文献管理习惯中 |\n\n两条主线有一个有趣的交汇点：你在医学循证里极重视区分「RCT vs 队列偏倚」，这与知识工具里的「来源事实 vs AI 推理」分层高度同构。',
            createdAt: '2026-12-25 20:30',
            modelLabel: '自动档 · 平台默认',
            contextUsed: {
              scopeLabel: '全部个人资料库与正式笔记',
              sourceNames: ['2026 ESC 更新', '从零构建可溯源的个人知识 Agent', '2026 个人 AI 知识工作流调研'],
              noteNames: ['心衰基础病理与一线用药笔记', '可溯源个人知识库设计要点（课程复盘）'],
              memoryLabels: ['偏好用对比表格梳理分歧', '习惯区分 RCT 证据与真实世界队列局限'],
              webUsed: false,
            },
          },
        ],
      },
      {
        id: 'conv-source-esc',
        title: 'ESC 2026 第 3 页高龄停药率伴读',
        contextType: 'source',
        contextId: 'src-pdf-esc2026',
        scope: 'source',
        modelTier: 'fast',
        updatedAt: '2026-12-22 16:45',
        messages: [
          {
            id: 'msg-s1',
            role: 'user',
            content: '为什么 EURO-HF-Elder 队列的低血压停药率比 RCT 高了一倍多？',
            createdAt: '2026-12-22 16:43',
            attachedAnchor: {
              sourceId: 'src-pdf-esc2026',
              sourceTitle: '2026 ESC 慢性心力衰竭诊疗更新',
              sourceType: 'pdf',
              contentVersion: 1,
              locatorType: 'pdf_page',
              locatorValue: 'p.3',
              locatorLabel: '第 3 页 · 第 1 段',
              quote: '当患者年龄 ≥ 75 岁且基线收缩压位于 95–105 mmHg 区间时，同步起始 ARNI 与 β 受体阻滞剂导致症状性低血压中断治疗的比例高达 27.4%，显著高于 RCT 入组人群（11.2%）。',
            },
          },
          {
            id: 'msg-s2',
            role: 'assistant',
            content: '核心差异来自三点：\n\n1. **入组筛选差异（来源事实）**：大型 RCT 通常排除了极高龄、低体重及多脏器共病衰弱患者，而欧洲真实世界老年队列涵盖了这些脆弱人群 [1]。\n2. **门诊随访密度（跨源综合）**：临床试验具备密集的血压与容量微调随访，而社区医疗随访周期拉长，患者头晕后更易自行停药。\n3. **与你旧笔记的对应**：这直接解释了你在《心衰基础病理与一线用药笔记》第 3 节记录的病房观察 [2]。',
            createdAt: '2026-12-22 16:45',
            modelLabel: '快速模式 · 平台默认',
            citations: [
              {
                id: 'scit-1',
                index: 1,
                sourceScope: 'personal_source',
                targetId: 'src-pdf-esc2026',
                title: '2026 ESC 慢性心力衰竭诊疗更新',
                locatorLabel: '第 3 页 · 第 1 段',
                quote: '同步起始 ARNI 与 β 受体阻滞剂导致症状性低血压中断治疗的比例高达 27.4%，显著高于 RCT 入组人群（11.2%）。',
              },
              {
                id: 'scit-2',
                index: 2,
                sourceScope: 'personal_note',
                targetId: 'note-hf-basics',
                title: '心衰基础病理与一线用药笔记',
                locatorLabel: '第 3 节 · 个人临床观察',
                quote: '病房里遇到的 ≥75 岁老人，收缩压常在 95–105 mmHg 徘徊，直接四联同步启动极易出现头晕停药。',
              },
            ],
            contextUsed: {
              scopeLabel: '当前资料《2026 ESC 更新》及相关笔记',
              sourceNames: ['2026 ESC 慢性心力衰竭诊疗更新'],
              noteNames: ['心衰基础病理与一线用药笔记'],
              memoryLabels: ['关注 ≥75 岁高龄低血压亚组'],
              webUsed: false,
            },
          },
        ],
      },
      {
        id: 'conv-product',
        title: 'AI 知识工作台信任架构探讨',
        contextType: 'topic',
        contextId: 'topic-product',
        scope: 'topic',
        modelTier: 'auto',
        updatedAt: '2026-12-21 21:14',
        messages: [
          {
            id: 'msg-p1',
            role: 'user',
            content: '梳理我这个专题里的视频课和调研报告，看看可溯源工作台最关键的工程机制有哪些。',
            createdAt: '2026-12-21 21:14',
          },
          {
            id: 'msg-p2',
            role: 'assistant',
            content: '我正在后台为你执行研究任务《AI 知识工作空间防幻觉架构与产品信任机制调研》，目前进行到第 2 步（交叉比对产品原则与工程机制）。你可以随时打开研究工作台查看进度或在运行中追加指令。',
            createdAt: '2026-12-21 21:14',
            linkedTaskId: 'task-running-demo',
            modelLabel: '自动档 → 深入模式',
            contextUsed: {
              scopeLabel: '专题「行业与产品研究」',
              sourceNames: ['2026 个人 AI 知识工作流调研', '从零构建可溯源的个人知识 Agent'],
              noteNames: ['可溯源个人知识库设计要点'],
              memoryLabels: ['偏好对比表格', '先看与已有笔记的差异'],
              webUsed: false,
            },
          },
        ],
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        kind: 'task_completed',
        title: '研究任务已完成：高龄心衰四联起始顺序综述',
        body: '报告草稿已生成，包含 5 条可点击溯源引用与 1 条已应用的补充指令。点击前往审阅并决定是否保存为正式笔记。',
        createdAt: '今天 14:16',
        read: false,
        targetRoute: { view: 'task_detail', entityId: 'task-hf-review' },
      },
      {
        id: 'notif-2',
        kind: 'export_conflict',
        title: 'GitHub 导出检测到 1 个远端文件冲突',
        body: '文件 notes/医学研究/心血管临床/心衰基础病理与一线用药笔记.md 在 GitHub 远端已被外部修改，已暂停覆盖等待你确认处理方式。',
        createdAt: '今天 16:30',
        read: false,
        targetRoute: { view: 'settings', subTab: 'export' },
      },
      {
        id: 'notif-3',
        kind: 'task_failed',
        title: '研究任务中断（可从断点恢复）：UpToDate 专题核对',
        body: '步骤 2 因来源受付费墙限制停止，已完成步骤 1 产物已保留。',
        createdAt: '今天 19:51',
        read: false,
        targetRoute: { view: 'task_detail', entityId: 'task-failed-demo' },
      },
      {
        id: 'notif-4',
        kind: 'memory_added',
        title: 'Agent 记忆更新：已记录你的高龄心衰研究重点',
        body: '来源：正式笔记《心衰基础病理与一线用药笔记》。如不需要可随时编辑或移除。',
        createdAt: '12-22 14:21',
        read: true,
        targetRoute: { view: 'settings', subTab: 'memory' },
      },
    ],
    exportConfig: {
      githubConnected: true,
      repoFullName: 'lin-zhiwei/obsidian-knowledge-vault',
      branch: 'main',
      rootDir: 'Knowvia',
      pathMode: 'by_topic',
      items: [
        {
          id: 'exp-1',
          itemType: 'note',
          refId: 'note-hf-basics',
          title: '心衰基础病理与一线用药笔记',
          isDraft: false,
          selected: true,
          topicPath: '医学研究/心血管临床',
          targetPath: 'Knowvia/医学研究/心血管临床/心衰基础病理与一线用药笔记.md',
          hasRemoteConflict: true,
          conflictResolution: 'pending',
          localContent: `# 心衰基础病理与一线用药笔记

## 1. 射血分数分型速览
- **HFrEF**：LVEF ≤ 40%，以心肌收缩力受损、神经内分泌过度激活为主。
- **HFmrEF**：LVEF 41%–49%，临床特征介于两者之间，SGLT2i 获益明确。
- **HFpEF**：LVEF ≥ 50%，核心病理为舒张功能障碍、微血管炎症与心室顺应性下降。

## 3. 我的个人临床观察与待追问
1. 病房里遇到的 ≥75 岁老人，收缩压常在 95–105 mmHg 徘徊，直接四联同步启动极易出现头晕停药。
2. 下一步需结合 2026 ESC 与 AHA/ACC 最新文献，整理一份高龄亚组起始顺序的对照综述。`,
          remoteContent: `# 心衰基础病理与一线用药笔记

## 1. 射血分数分型速览
- **HFrEF**：LVEF ≤ 40%，以心肌收缩力受损为主。
- **HFmrEF**：LVEF 41%–49%。
- **HFpEF**：LVEF ≥ 50%，舒张功能障碍为主。

## 3. 我在本地 Obsidian 里补充的查房记录（远端外部修改）
- 2026-12-24 晚查房 18 床 79 岁患者，收缩压 98 mmHg，主任决定先给达格列净 10mg qd，两周后再评估 ARNI。`,
        },
        {
          id: 'exp-2',
          itemType: 'note',
          refId: 'note-rag-architecture',
          title: '可溯源个人知识库设计要点（课程复盘）',
          isDraft: false,
          selected: true,
          topicPath: '技术与系统学习',
          targetPath: 'Knowvia/技术与系统学习/可溯源个人知识库设计要点（课程复盘）.md',
          hasRemoteConflict: false,
          localContent: `# 可溯源个人知识库设计要点（课程复盘）\n\n## 核心原则\n1. 资料与笔记主权归用户\n2. 定位快照防漂移\n3. 透明可控的记忆反哺`,
        },
        {
          id: 'exp-3',
          itemType: 'report',
          refId: 'task-hf-review',
          title: '高龄慢性心衰四联起始顺序综述（研究报告产物）',
          isDraft: false,
          selected: true,
          topicPath: '医学研究/心血管临床/慢性心衰',
          targetPath: 'Knowvia/医学研究/心血管临床/慢性心衰/高龄心衰四联起始顺序综述.md',
          hasRemoteConflict: false,
          localContent: `# 高龄慢性心衰四联起始顺序综述\n\n- [来源事实] ESC 2026：≥75 岁 SBP 95–105 mmHg 同步起始低血压停药率 27.4%\n- [来源事实] China-HF-Senior：SGLT2i 优先组 90 天停药率 9.8% vs 21.6%\n- [跨源综合] 随访条件差异是欧美策略分歧的核心根源`,
        },
        {
          id: 'exp-4',
          itemType: 'note',
          refId: 'note-hf-draft-temp',
          title: '【草稿】HFpEF 双基石治疗随手记',
          isDraft: true,
          selected: false,
          topicPath: '医学研究/心血管临床/慢性心衰',
          targetPath: 'Knowvia/医学研究/心血管临床/慢性心衰/HFpEF 双基石治疗随手记（草稿）.md',
          hasRemoteConflict: false,
          localContent: `# HFpEF 双基石治疗随手记（草稿）\n\n- SGLT2i + 非奈利酮交互 P=0.76。`,
        },
      ],
    },
    pendingHabitSuggestions: [],
    recentActivities: [
      {
        id: 'act-esc-p3',
        kind: 'source',
        targetId: 'src-pdf-esc2026',
        title: '2026 ESC 慢性心力衰竭诊疗更新：HFrEF 与 HFpEF 药物起始顺序的临床分歧与共识',
        locatorLabel: 'PDF · 停在第 3 页（高龄低血压亚组）',
        pdfPage: 3,
        progressPercent: 60,
        updatedAt: '12 分钟前',
      },
      {
        id: 'act-anthropic-s1',
        kind: 'source',
        targetId: 'src-inbox-5-analyzing',
        title: 'Anthropic Engineering Blog: Building Effective Research Agents with Tool-Use Checkpoints',
        locatorLabel: '网页文章 · 读至第 1 节 Checkpoints & Steering',
        sectionId: 'ant-s1',
        progressPercent: 40,
        updatedAt: '35 分钟前',
      },
      {
        id: 'act-video-rag',
        kind: 'source',
        targetId: 'src-video-rag',
        title: '【深度课程】从零构建可溯源的个人知识 Agent：混合检索、记忆分层与防幻觉引用设计',
        locatorLabel: '课程视频 · 播至 08:42（锚点防漂移设计）',
        videoSec: 522,
        progressPercent: 23,
        updatedAt: '2 小时前',
      },
      {
        id: 'act-note-draft',
        kind: 'note',
        targetId: 'note-hf-draft-temp',
        title: '【草稿】HFpEF 双基石治疗随手记',
        locatorLabel: '笔记草稿 · 含 1 处可核验原文引用',
        progressPercent: 55,
        updatedAt: '今天 18:45',
      },
    ],
    settings: {
      theme: 'light',
      defaultModelTier: 'auto',
      usePlatformDefault: true,
      defaultNoteEditorMode: 'single',
      readerFontSize: 'normal',
      readerWidth: 'medium',
      byokProviders: [
        {
          id: 'byok-1',
          providerName: 'OpenAI',
          keyMask: 'sk-proj-••••••••••••••4f9A',
          enabled: false,
          defaultModel: 'gpt-5-mini / gpt-5',
          addedAt: '2026-12-10',
        },
        {
          id: 'byok-2',
          providerName: 'Google Gemini',
          keyMask: 'AIzaSy•••••••••••••••8xQ2',
          enabled: false,
          defaultModel: 'gemini-2.5-flash / pro',
          addedAt: '2026-12-15',
        },
      ],
    },
  };
}
