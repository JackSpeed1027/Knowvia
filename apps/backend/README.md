# Knowvia 核心后端

B 后端使用 Java 21 和 PostgreSQL 18.7，启动时自动应用 Flyway 迁移。本地后端监听 `127.0.0.1:8080`。B2 提供邮箱注册、验证、重发、登录、退出与个人工作空间查询。

## 在 Windows 上启动

已完成本机配置且已安装前端依赖时，双击仓库根目录的 `Start-Knowvia.cmd`。脚本检查 Docker Desktop，启动数据库、邮件服务、Java 和 Vite，确认前端能访问后端后打开浏览器。日志位于 `output/knowvia-acceptance-runtime/`。重复执行会复用健康服务。修改后端代码后需先停止原 Java 服务，再双击启动以触发重新打包。

启动使用 Linux 引擎的 Docker Desktop。在仓库根目录打开 PowerShell，首次初始化本地配置后启动数据库。

```powershell
if (-not (Test-Path infra/.env)) {
    $password = [guid]::NewGuid().ToString('N')
    $example = Get-Content infra/.env.example -Raw
    [IO.File]::WriteAllText((Join-Path (Get-Location) 'infra/.env'), $example.Replace('POSTGRES_PASSWORD=', "POSTGRES_PASSWORD=$password"))
}
docker compose --env-file infra/.env -f infra/compose.yaml up -d --wait
```

数据库绑定到本机回环地址，默认端口为 15432。端口已被占用时，在启动前修改 `infra/.env` 中的 `POSTGRES_PORT`。命名卷在正常重启时保留数据。PostgreSQL 创建卷时读取初始凭据，请保留本地配置，使后续启动继续使用相同凭据。

从仓库根目录打开第二个 PowerShell 终端。

```powershell
Set-Location apps/backend
.\mvnw.cmd -Ppostgres-it verify
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"
```

`postgres-it` 使用独立测试 schema 验证迁移、HTTP 健康和双用户认证，并向本地 Mailpit 发出实际验证邮件。它保留测试 schema 和测试邮件供检查。直接运行 `verify` 可在无 PostgreSQL 的环境构建产物。

访问 `http://127.0.0.1:8080/api/v1/health`，预期返回 `{"status":"UP"}`。Vite 运行时，可从其开发地址访问同一路径，验证开发代理。

本地 Java 若改用其他端口，在启动 Vite 的 PowerShell 中设置 `$env:KNOWVIA_DEV_API_TARGET = 'http://127.0.0.1:8081'`，或在 `apps/web/.env.local` 中设置同名变量。此值仅用于开发代理。浏览器端使用相对 `/api/` 路径，部署时由入口负责同源转发。邮件里的公开链接独立使用 `APP_PUBLIC_ORIGIN`，部署环境需显式配置。

## B 站视频总结的本地工具

视频与网页共用收藏入口。前端在收藏前提示自动摘要会把转录文本发送到工作空间配置的模型。后端用独立视频任务获取字幕或音轨，默认无字幕时在本机转写。

在仓库根目录准备隔离的 Python 环境。需要在 PATH 中提供 FFmpeg。首次准备语音模型需要联网，运行转写时只读模型缓存。

```powershell
python -m venv output/video-runtime
& .\output\video-runtime\Scripts\python.exe -m pip install -r apps/backend/tools/bilibili/requirements.txt
& .\output\video-runtime\Scripts\python.exe -c "from faster_whisper.utils import download_model; download_model('small')"
$env:KNOWVIA_VIDEO_PYTHON = (Resolve-Path .\output\video-runtime\Scripts\python.exe).Path
Set-Location apps/backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local"
```

如从其他目录启动 JAR，将 `KNOWVIA_VIDEO_SCRIPT` 指向仓库内 `apps/backend/tools/bilibili/transcribe.py` 的绝对路径。语音模型默认 `small`，可用 `KNOWVIA_VIDEO_ASR_MODEL` 指定已下载的模型。适配器固定使用 yt-dlp 2026.12.6 和 faster-whisper 1.2.1，可分别更新并用相同视频回归；它们的上游许可分别见 [yt-dlp](https://github.com/yt-dlp/yt-dlp) 和 [faster-whisper](https://github.com/SYSTRAN/faster-whisper)。

普通视频支持 BV/AV 链接、能展开到视频的 b23.tv 短链和指定分 P，单 P 上限为 60 分钟。每完成两分钟音轨就持久化一个转写检查点；重试优先使用同一资料的一天期本地临时音轨，完成后清除缓存。缓存过期时会重新获取音轨，文件指纹一致仍可继续。长视频摘要按时段生成，问答在全片中匹配片段。验收时可用 [短视频](https://www.bilibili.com/video/BV1Qwby6DEu1/) 和 [约 40 分钟的 Docker 教程](https://www.bilibili.com/video/BV1THKyzBER6/) 检查两个流程。

### 可选的 Fun-ASR 快转内测

在启动 Java 的终端设置北京地域百炼工作空间 ID、该空间的独立 API 密钥和整套部署可预留的测试秒数。默认额度为 `0`，快转关闭。

```powershell
$env:KNOWVIA_FUN_ASR_WORKSPACE = '<百炼北京地域工作空间 ID>'
$env:KNOWVIA_FUN_ASR_KEY = Read-Host '百炼 API 密钥' -MaskInput
$env:KNOWVIA_FUN_ASR_ALLOWANCE_SECONDS = '3000'
$env:KNOWVIA_FUN_ASR_TEST_PACK_SECONDS = '3600'
```

从同一个终端启动后端，收藏一个没有可用字幕的普通视频，在详情选择快转。`ALLOWANCE_SECONDS` 约束整套部署，`TEST_PACK_SECONDS` 配置每个空间的测试分钟包，默认 3600 秒。使用约 40 分钟的教程时，两层余额都应够预留当前分 P 的时长。测试分钟包用于 Knowvia 验收，百炼账户仍按供应商规则计费。临时存储及任务协议见 [百炼临时文件文档](https://www.alibabacloud.com/help/en/model-studio/get-temporary-file-url) 和 [Fun-ASR HTTP API](https://help.aliyun.com/en/model-studio/fun-asr-recorded-speech-recognition-http-api)。

### B 站视频六步验收

先按上面的 Windows 步骤启动数据库、后端和前端，在正式工作空间配置文字模型并确认 FFmpeg 可由后端进程调用。可使用 [短技术视频](https://www.bilibili.com/video/BV1Qwby6DEu1/) 和 [约 40 分钟的 Docker 教程](https://www.bilibili.com/video/BV1THKyzBER6/)。需要比较两种转写方式时，可在两个测试工作空间分别收藏同一个无可用字幕的分 P。

| 步骤 | 怎么操作 | 通过标准 |
| --- | --- | --- |
| 1. 收藏、转录、摘要 | 分别收藏有字幕与无可用字幕的公开视频。打开详情，等待转录和摘要，点击一条重点的时间链接。 | 有可用字幕时使用来源字幕。无可用字幕时可以走本机转写。重点链接跳到对应分 P 和时间。 |
| 2. 视频问答与专题笔记 | 点击「就这条视频提问」，问视频中的具体内容，打开回答引用。把回答或摘要整理为笔记，编辑 Markdown、选择专题并保存。 | 引用与问题相符，能回到原视频。保存后从专题重开，修改和来源均可见。 |
| 3. 长视频断点和后半段问答 | 用 Docker 教程选本机转写，在已有转写进度后暂停后端，再按原配置启动并等待任务恢复。处理完成后询问后半段的 Compose 或容器网络。 | 后台从已提交的检查点继续，已确认时长不丢失，引用能跳到后半段。重启后需等待原领取租约到期。 |
| 4. 云端快转 | 按上节配置百炼，在另一个工作空间用同一个无字幕分 P 选择快转。确认前核对供应商和预计额度，观察上传、排队和转写，记录总耗时。 | 同一任务重试复用原额度与可查询的任务 ID。比较本机与云端耗时、中文技术术语和时间戳。云端失败时仍可选择本机。 |
| 5. 图文报告 | 打开有代码演示、终端输出或架构图的视频摘要，点「生成画面报告」。如需模型说明，先保存支持图片的 OpenAI 模型（例如 `gpt-5.2`），再勾选分析画面。完成后点击时间链接，并重新打开「将摘要整理为笔记」保存到专题。 | 最多四张不同画面。核对图片与相关转录、实际帧时间、分 P 和跳转一致。看不清的内容标为待核对，失败时仍可阅读文字摘要。刷新后可重开报告和截图笔记。 |
| 6. 转写测试分钟包 | 用两个空间分别打开无可用字幕的视频。记录各自可用余额，然后只在一个空间确认快转。刷新详情查看预留，完成后核对已用和退回差额。可把每空间测试额度设置为低于当前分 P 时长，查看不足提示，并尝试本机转写。 | 预留等于当前分 P 时长，同一任务重复确认只预留一次。成功按有效语音向上取整到秒且最多扣预留时长，缺少用量时按预留结算。明确失败释放预留，结果未知时保持原预留或通过切回本机释放空间额度。另一个空间的余额保持独立。 |

自动复验失败和重复结算时，在 `apps/backend` 运行 `.\mvnw.cmd -Ppostgres-it verify`。其中分钟包用例使用本地 PostgreSQL 和模拟供应商结果，覆盖成功、明确失败、提交未知后改用本机，以及双账户隔离。

图文报告支持可直接获取的 HTTPS 视频轨道，单分 P 最长 60 分钟，临时视频上限 192 MiB。刷新或换设备登录同一空间仍可查看已生成的截图。包含私有截图链接的 Markdown 在 Knowvia 中需要有效会话。

## B2 本地邮件与账户验收

### 在浏览器调试

先按上面步骤启动 Compose 和 Java。再在 `apps/web` 目录运行 `npm.cmd run dev -- --host 127.0.0.1`，打开终端显示的 Vite 地址并加上 `/#/auth-debug`。也可以从原型登录页点「调试真实账户」。

1. 点「注册」，输入一个新的测试邮箱（例如 `debug-alice@example.test`）及至少 12 字符的密码。
2. 在本地 Mailpit 找到发给该地址的邮件，打开链接并点「确认验证邮箱」。
3. 回到调试页输入同一邮箱和密码登录。页面会显示真实账户与私人工作空间 ID。刷新后会话应恢复，退出后刷新应回到登录表单。
4. 用 InPrivate 窗口注册第二个地址，分别登录后可对比两个不同的工作空间 ID。

调试入口只在 Vite 开发模式可用。调试页和邮件确认页建议都用 `127.0.0.1` 访问。开发代理异常时先检查 `http://127.0.0.1:8080/api/v1/health`，再检查 Vite 地址下的 `/api/v1/health`。

### 使用 PowerShell 验收

Compose 启动的测试邮箱默认在 `http://127.0.0.1:8025`，SMTP 端口为 `1025`。本地环境使用 `APP_PUBLIC_ORIGIN=http://127.0.0.1:8080` 生成邮件链接。端口冲突时可设置 `SMTP_PORT` 和 `MAILPIT_WEB_PORT`。如测试箱 Web 端口有改动，运行集成测试时用 `"-Dmailpit.web.port=端口"` 指定。正式 SMTP 可通过 `SMTP_HOST`、`SMTP_PORT`、`AUTH_MAIL_FROM`、`APP_PUBLIC_ORIGIN` 和 Spring Mail 认证及 TLS 配置接入。正式邮件投递另行验收。

在一个 PowerShell 终端运行下列命令，用测试地址注册。重复验收时换一个未使用的测试地址。

```powershell
$origin = 'http://127.0.0.1:8080'
$credentials = @{ email = 'knowvia-check@example.test'; password = 'local-test-password' } | ConvertTo-Json
$csrf = Invoke-RestMethod "$origin/api/v1/auth/csrf" -SessionVariable knowvia
$headers = @{}
$headers[$csrf.headerName] = $csrf.token
Invoke-WebRequest "$origin/api/v1/auth/register" -Method Post -WebSession $knowvia -Headers $headers -ContentType 'application/json' -Body $credentials
```

1. 检查注册返回 `202`，在 Mailpit 打开最新邮件。访问链接后点击「确认验证邮箱」。注册或重发的 `202` 表示请求已受理，发送失败会记录不含地址或令牌的日志，稍后可申请重发。
2. 用同一组测试凭据登录，检查当前用户、工作空间和退出结果。

```powershell
Invoke-WebRequest "$origin/api/v1/auth/login" -Method Post -WebSession $knowvia -Headers $headers -ContentType 'application/json' -Body $credentials
Invoke-RestMethod "$origin/api/v1/auth/me" -WebSession $knowvia
Invoke-RestMethod "$origin/api/v1/me/workspace" -WebSession $knowvia
$csrf = Invoke-RestMethod "$origin/api/v1/auth/csrf" -WebSession $knowvia
$headers[$csrf.headerName] = $csrf.token
Invoke-WebRequest "$origin/api/v1/auth/logout" -Method Post -WebSession $knowvia -Headers $headers
```

3. 再请求当前用户，预期收到 `401`。用不同邮箱和另一 PowerShell 会话重复步骤，两人应获得不同的工作空间 ID。

验证链接默认有效 30 分钟。重发端点为 `POST /api/v1/auth/verification/resend`，提交 `{"email":"knowvia-check@example.test"}`，同一账户的验证邮件至少间隔一分钟。每次登录会更新会话 ID 与 CSRF 令牌，登录后发送写请求前重新获取令牌。邮箱验证页由后端提供，正式登录页已接入真实接口，演示登录仍可从独立演示入口访问。

Mailpit 使用 MIT 许可证，本地通过标准 SMTP 接入，可替换为其他测试邮件捕获器。它只绑定回环地址，用于本地查看含验证链接的测试邮件。镜像固定为 `axllent/mailpit:v1.34.0`，该版本包含 SMTP 安全修复。[Mailpit 版本与修复记录](https://github.com/axllent/mailpit/releases/tag/v1.34.0) · [许可证](https://github.com/axllent/mailpit/blob/v1.34.0/LICENSE)


## B3 专题、标签与网页收藏

从真实账户页登录后点「调试资料库与收件箱」，或直接在 Vite 地址打开 `/#/library-debug`。页面自动读取当前工作空间，并为写请求附上会话与 CSRF 信息。创建专题、创建标签、收藏和归类可通过表单完成。连续点两次「收藏示例」，新账号依次看到 `201` 与 `200`。下方显示实际请求路径、HTTP 状态码和响应内容。

重启到包含 V3 的 Java 后端后，Flyway 会在现有开发库创建资料库表。继续使用 B2 的登录会话，先调用 `GET /api/v1/me/workspace` 取得自己的空间 ID。下表路径中的 `{workspaceId}` 均使用该值。

| 请求 | 请求体与结果 |
|---|---|
| `GET /api/v1/workspaces/{workspaceId}/folders` | 返回当前空间的专题列表。 |
| `POST /api/v1/workspaces/{workspaceId}/folders` | `{"name":"研究","parentId":null}` 创建根专题，或提供同空间的父专题 ID。成功返回 `201` 和专题。 |
| `GET /api/v1/workspaces/{workspaceId}/tags` | 返回当前空间的标签列表。 |
| `POST /api/v1/workspaces/{workspaceId}/tags` | `{"name":"Java"}`。成功返回 `201` 和标签。 |
| `POST /api/v1/workspaces/{workspaceId}/resources` | `{"url":"https://example.test/article","title":"可选标题"}`。首次返回 `201` 和 `{resource,reused:false}`，重复收藏返回 `200` 和 `{resource,reused:true}`，保留原资料和标题。 |
| `PATCH /api/v1/workspaces/{workspaceId}/resources/{resourceId}/classification` | 提交 `version`，以及可选的 `folderIds` 或 `tagIds`。提供的数组替换对应关联，空数组清空关系，省略的一类保持。返回 `{resource,folderIds,tagIds}`，包含新版本。 |

写请求沿用 B2 的会话 Cookie 与 CSRF 请求头。请求无效返回 `400`，无权访问的空间或关联返回 `404`，同级专题重名、标签重名和资料版本过时返回 `409`。

收藏阶段仅保存 HTTP(S) URL 和标题。去重按空间内的规范 URL 进行，忽略协议和主机大小写、默认端口及片段，保留路径与查询参数。缺省标题使用规范 URL。新资料为 `pending`，修改分类不会改变整理状态。

运行 `.\mvnw.cmd -Ppostgres-it verify` 可复验两个已登录用户各自收藏同一链接、重复保存保留原标题、拒绝外空间专题和标签，以及版本冲突。B3 可通过浏览器调试页或直接调用接口验收。V4 将业务表及字段的中文注释写入 PostgreSQL，数据库工具刷新对象元数据后即可查看。正式资料库页面可按 B5 小节操作。

## B4 收件箱与整理

在同一调试页先收藏网页，再打开「收件箱与全部资料」。保留当前分类后点「确认整理」，或先选择目标专题，再点「移入专题并完成整理」。切到「全部资料」可对原条目执行「放回收件箱」。批量按钮显示本页选择数量，执行结果显示实际更新数量。

以下接口均位于 `/api/v1/workspaces/{workspaceId}`。写请求仍需会话和 CSRF 请求头。

| 请求 | 用法 |
|---|---|
| `GET /inbox`、`GET /resources` | 返回 `{items,nextCursor,inboxCount}`，支持 `limit`（1–100，默认 30）和服务端返回的 `cursor`。 |
| `GET /resources/{resourceId}` | 返回资料状态、版本、专题和标签 ID。 |
| `POST /resources/{resourceId}/complete-organization` | 保留分类并完成，可选 `destinationFolderId` 在同一事务替换专题。 |
| `POST /resources/batch-complete-organization` | 提交最多 100 个 `resourceIds`，可选 `destinationFolderId`。不存在或跨空间的对象使整批返回 404。返回 `selectedCount`、`changedCount` 和 `inboxCount`。重复 ID 按一项计算。 |
| `POST /resources/{resourceId}/return-to-inbox` | 原资料恢复待整理，保持分类和 ID。 |

单项整理和回箱返回 `{item,changedCount,inboxCount}`。资料已在目标状态时，重试返回实际变更 0。V5 增加列表及收件箱查询索引。

## B5 正式前端验收

启动 Compose、Java 和 Vite 后，从 Vite 首页进入正式登录。创建专题和标签，再收藏三条链接。其中一条可在专题内收藏，弹窗默认选择当前专题。打开收件箱，点资料标题可以编辑专题和标签，保存后资料仍待整理。试用标签筛选，再明确确认整理。切到全部资料放回其中一条并刷新，核对状态和侧栏计数。列表接口支持同空间的 `folderId` 和 `tagId`，收件箱总数仍按整个空间计算。

退出后用不同账户登录，检查专题、标签、资料和笔记互相隔离。通过「打开演示空间」可以继续访问本机原型数据，包括原型笔记和 Agent 页面。

正式空间打开一篇已提取正文的网页，在同一段内选中文字并点击「保存摘录」。保存后可继续阅读或打开笔记；笔记侧栏可跳回原文段落并返回笔记。V13 持久化 Markdown 笔记、正文版本与独立摘录。

Markdown 编辑器使用 MIT 许可的 [CodeMirror React 4.25.12](https://github.com/uiwjs/react-codemirror/releases/tag/v4.25.12) 和 Markdown 扩展 6.5.3，按需加载并共用既有 `react-markdown` 预览。正文由服务端原样保存；本次预览范围为 CommonMark，Obsidian 特有语法可原样编辑和保存。

## 网页正文提取与阅读

新收藏的网页进入提取队列，旧收藏可在资料详情点「提取正文」。点资料标题查看状态、原站简介、纯文本正文和原网页入口。失败或仅有部分信息的提取可手动开启新一轮，按资料持久化 5 秒冷却。每轮最多领取三次，后台租约到期可接续任务，正文提取不改变专题、标签及收件箱状态。下载诊断分别标识 DNS、连接、TLS、HTTP 响应、读取超时和解析失败。

提取器面向无需登录的公开 HTML 页面。需要运行脚本、其他文件格式和访问受限的页面可从原网页入口查看。下载器仅访问 HTTP(S) 默认端口，逐跳校验 DNS 地址，阻止内网、回环及专用地址。最多跟随三次跳转，解压后的文本限 1 MiB，每跳请求最多 8 秒，界面正文限 100,000 个 UTF-16 代码单元。收到部分网页时尝试保留实际取得的元数据。可设置 `KNOWVIA_WEB_CONTENT_WORKER_ENABLED=false` 停止该实例的后台领取。

- `GET /api/v1/workspaces/{workspaceId}/resources/{resourceId}/content` 读取正文状态。
- `POST /api/v1/workspaces/{workspaceId}/resources/{resourceId}/content/retry` 触发旧资料的首次提取或重新排队可重试任务。

V6 保存任务状态、领取租约和正文。jsoup 1.24.1（MIT）封装在 HTML 适配器中，Apache HttpClient 5.6.5（Apache 2.0）封装在下载适配器中。提取优先使用网页的结构化正文区域，实际效果取决于站点标记。公共网络访问仍受运行环境的出站配置限制。[jsoup 发布说明](https://jsoup.org/news/release-1.24.1) · [Apache HttpComponents 项目状态](https://hc.apache.org/status.html)

V7 增加来源类型、可选作者和发布日期。旧规则产出的就绪正文显示「待重新提取」，可在原收藏详情点「重新提取正文」。验收时确认正文首段和后续章节可在「阅读全文」中看到，原资料 ID 与分类保持。商品和普通网页可只展示网页信息与原文入口。缺少作者和发布日期时省略这些字段。

## DeepSeek 阅读辅助

正式工作空间打开「设置 → AI 模型」，选择 DeepSeek、OpenAI、通义千问中国站、Gemini 或 Groq，填写各平台的模型 ID 和 API 密钥，点击「保存并设为默认」。已保存的供应商可以留空密钥并切换。连接测试通常查询模型列表。通义千问测试发送一条短消息，可能消耗少量额度。模型列表通过只表示当前凭据可查询目标模型，生成能力和计费状况以实际调用为准。

V10 保留原 DeepSeek 密文并设为原空间的默认配置。默认模型的变更适用于新任务。正在运行的任务沿用入队时的供应商和模型。任务阶段、耗时和供应商提供的等待时间在重新打开资料后可恢复。报错使用结构化错误映射，供应商原始响应正文不进入任务记录。

本地 `local` 模式首次保存会在用户目录生成 `.knowvia/model-vault.key`，用户无需手配。部署环境通过密钥管理设施设置 `KNOWVIA_MODEL_MASTER_KEY`，值为 32 字节随机数据的 Base64 编码。备份时将主密钥和数据库分别保护，恢复时使用同一份主密钥。生产站点使用 HTTPS。V9 仅保存按空间隔离的凭据密文。

### 部署端默认模型

如要配置服务器默认模型，可在启动后端的 PowerShell 7 窗口使用下列环境变量。网页已保存个人密钥时优先使用个人密钥。

```powershell
$env:KNOWVIA_MODEL_BASE_URL = 'https://api.deepseek.com'
$env:KNOWVIA_MODEL_NAME = 'deepseek-flash'
$env:KNOWVIA_MODEL_API_KEY = Read-Host 'DeepSeek API Key' -MaskInput
```

使用提供 OpenAI 兼容接口的本地模型服务时，将地址改为服务的 API 基址，例如 `http://127.0.0.1:11434/v1`，模型名填服务实际公布的名称。无鉴权的本地服务可通过 `Remove-Item Env:KNOWVIA_MODEL_API_KEY -ErrorAction SilentlyContinue` 从当前终端移除继承的密钥。适配器会给基址追加 `/chat/completions`。

可按服务能力设置 `KNOWVIA_MODEL_JSON_MODE=false`，由提示词请求 JSON，再由服务端校验。超时默认 `45s`，可配置 `KNOWVIA_MODEL_TIMEOUT`，有效范围为大于零且至多 `90s`。通过 `KNOWVIA_MODEL_MAX_OUTPUT_TOKENS` 配置生成上限，默认 `2400`。地址和模型名未配置时仍可正常阅读正文。密钥只留在后端环境变量中。[DeepSeek 官方接入文档](https://api-docs.deepseek.com/quick_start/agent_integrations/)

打开已提取的文章，在资料详情点「生成阅读辅助」，等待梗概和重点。点击重点旁的段落入口，核对阅读视图中的定位。刷新后重新打开资料可复用结果。同一版正文最多领取三次，首次失败后可手动重试。正文较长时标明结果只覆盖开头的部分文本，最多提交 24,000 个 Unicode 字符的正文。

V8 增加 `web_content.headings` 和 `reading_assistance`。新提取的文章可使用原文目录。旧收藏仍可参与生成并按需使用 AI 阅读导航。接口 `GET /api/v1/workspaces/{workspaceId}/resources/{resourceId}/reading-assistance` 读取状态，同路径 `POST` 提交正文接口返回的 `{"bodyVersion":"..."}`，需要已认证会话及 CSRF 头。正文变化时返回 `409`，应重新读取正文再提交。

## 评论快照导入与读取

以下路径相对于 `/api/v1/workspaces/{workspaceId}/resources/{resourceId}/discussion-snapshots`。请求使用当前会话 Cookie，导入同时需要 CSRF 请求头。请提交你有权使用的评论数据。

| 操作 | 请求及结果 |
|---|---|
| 导入 | `POST`，`Content-Type: application/json`。返回 `{snapshot, reused}`，相同内容复用同一资料下的已有快照。 |
| 查询自动获取能力 | `GET /capability`。按已保存链接返回 `{available, source}`。 |
| 获取公开评论 | `POST /fetch`。公开 GitHub Issue 读取第一页，最多 50 条，并生成本地清洗预览。结果包含 `snapshot`、`reused`、`more` 和 `skipped`。无可保存的评论时 `snapshot` 为空。 |
| 列出快照 | `GET ?limit=50&before={id}`，首次可省略 `before`。按首次导入时间倒序，返回 `{items, nextCursor}`。 |
| 分页读取评论 | `GET /{snapshotId}/comments?limit=50&after=0`。按首次导入顺序返回 `{items, nextCursor}`。 |
| 读取清洗预览 | `GET /{snapshotId}/preparation`。返回 `{report}`，首次生成前 `report` 为空。 |
| 生成清洗预览 | `POST /{snapshotId}/preparation`。需要 CSRF 头，同一快照与同一规则版本复用已有报告。 |

```json
{
  "source": "示例论坛",
  "coverage": "partial",
  "comments": [
    {"id": "c1", "text": "一条原始评论", "author": "访客"},
    {"id": "c2", "parentId": "c1", "text": "回复", "url": "https://example.test/topic#c2"}
  ]
}
```

单次请求上限为 2 MiB，包含 1 至 2000 条评论，单条正文最多 10,000 个 UTF-16 单元。来源、评论 ID 和正文必填。覆盖可填 `unknown`（默认）、`partial` 或 `complete`，是导入者的声明，服务端另行返回实际保存数量。部分和未知覆盖允许父评论未包含在快照，完整覆盖要求父评论同批提供。重复 ID、循环引用和非法链接会拒绝整批。分页大小为 1 至 100，`nextCursor` 为空表示已读完。

清洗预览从本地 PostgreSQL 读取快照，返回评论与回复数量、按来源 ID 记录的排除原因，以及全部保留材料的 Token 区间。区间包含正文、引用标识及记录开销，是按字符类型计算的启发式估算。生成预览的模型调用量为零。

自动获取复用 GitHub 官方评论 REST API 和项目现有 Apache HttpClient。请求固定发往 GitHub API，遵守公开请求限流。公开 Issue 支持普通评论，Pull Request 行内评审、私有仓库和 B 站字幕或评论属于其他渠道。已核对的 B 站开放平台能力包含授权账号稿件和评论数；普通收藏链接的评论、字幕渠道待验证。[GitHub 评论 API](https://docs.github.com/en/rest/issues/comments#list-issue-comments) · [B 站开放平台](https://open.bilibili.com/doc)
