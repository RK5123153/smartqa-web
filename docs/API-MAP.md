# API-MAP —— 页面 → 后端接口对照表

> 用途:排查「某个页面报了个接口错误」时,直接从页面跳到接口,不用翻代码。
>
> **所有请求统一走网关 `http://127.0.0.1:8080`,前端一律用 `/api` 前缀**,
> 开发期由 Vite 代理(`vite.config.ts`)把 `/api` 剥掉转发到网关根路径;
> 生产期由 nginx 做同样的转发。代码里**不写死后端地址**。
>
> ⚠️ **路径已统一到 `/v1/**`**(映射表见 `smartqa-service/docs/API-UNIFICATION.md` §3)。
> 旧路径在网关侧保留**一个周期的别名路由**(§4.3),所以没切干净的调用点暂时还能用 ——
> 但**新代码一律写 `/v1/**`**。
>
> ⚠️ **所有请求都带 `Authorization: Bearer <token>`**(登录接口除外),
> 身份**只**来自 JWT —— 详见「六、鉴权」。

---

## 一、路由表 → 页面 → 接口

| 路由 | 页面 | 调用的后端接口 |
|---|---|---|
| `/platform/knowledge-bases` | 知识库列表 `views/knowledge/KnowledgeBaseList.vue` | `GET /v1/knowledge-bases/list`<br>`POST /v1/knowledge-bases/list-all`<br>`POST /v1/knowledge-bases/create`<br>`POST /v1/knowledge-bases/delete` |
| `/platform/knowledge-bases/:kbId` | 知识库详情 `views/knowledge/KnowledgeBase.vue` | `POST /v1/knowledge-bases/detail`<br>`POST /v1/knowledge-bases/update`<br>`POST /v1/files/list`<br>`GET /v1/files/{id}/preview`<br>`GET /v1/files/{id}/pdf`<br>`GET /v1/files/{id}/content`<br>`GET /v1/files/{id}/status`<br>`POST /v1/files/remark`<br>`POST /v1/files/delete`<br>`POST /v1/files/delete-upload`<br>`POST /v1/files/re-vectorize`<br>`POST /v1/files/check`<br>`POST /v1/files/upload-chunk`<br>`POST /v1/files/merge-chunk`<br>`GET /v1/folders/tree`<br>`POST /v1/folders/file/list`<br>`POST /v1/folders/move`<br>`POST /v1/folders/rename`<br>`POST /v1/folders/delete` |
| `/platform/chat/:chatId` | 对话页 `views/chat/index.vue` | `POST /v1/chat/completions`（**SSE**）<br>`POST /v1/chats/message/list`<br>`POST /v1/chats/list`<br>`POST /v1/chats/summary/rename`<br>`POST /v1/chats/delete`<br>`DELETE /v1/chats/{uuid}/last-turn`<br>`POST /v1/chat/feedback`<br>`POST /v1/speeches`<br>`GET /v1/models` |
| `/platform/creatChat` | 新建对话 `views/creatChat/creatChat.vue` | `POST /v1/chats/new`<br>`GET /v1/models`<br>`GET /v1/chat/tools`<br>`GET /v1/knowledge-bases/list` |
| `/platform/settings` | 设置中心 `views/settings/Settings.vue` | 按分区，见下方「设置中心分区明细」 |
| `/platform/agents` | Agent 列表 `views/agents/AgentList.vue` | `POST /v1/agents/list`<br>`POST /v1/agents/favorite/list`<br>`POST /v1/agents/favorite/toggle`<br>`POST /v1/agents/detail`<br>`POST /v1/agents/create`<br>`POST /v1/agents/update`<br>`POST /v1/agents/copy`<br>`POST /v1/agents/toggle`<br>`POST /v1/agents/delete`<br>`POST /v1/agents/suggested-questions`<br>`GET /v1/agents/placeholders`<br>`GET /v1/agents/type-presets`<br>`GET /v1/agents/tools`<br>`GET /v1/models` |
| `/platform/artifacts` | 产物库 `views/artifacts/ArtifactLibrary.vue` | `POST /v1/artifacts/list`<br>`GET /v1/artifacts/content`<br>`GET /v1/artifacts/download`<br>`POST /v1/artifacts/delete` |
| `/platform/automations` | 自动化 `views/automation/AutomationList.vue` | `POST /v1/automations/list`<br>`POST /v1/automations/detail`<br>`POST /v1/automations/create`<br>`POST /v1/automations/update`<br>`POST /v1/automations/delete`<br>`POST /v1/automations/pause`<br>`POST /v1/automations/resume`<br>`POST /v1/automations/run`<br>`POST /v1/automations/validate-trigger`<br>`POST /v1/automations/runs/list`<br>`POST /v1/automations/run/cancel`<br>`POST /v1/automations/grant/list`<br>`POST /v1/automations/grant/create`<br>`POST /v1/automations/grant/delete` |
| `/platform/organizations` | 组织 `views/organization/OrganizationList.vue` | `POST /v1/organizations/list`<br>`POST /v1/organizations/detail`<br>`POST /v1/organizations/create`<br>`POST /v1/organizations/update`<br>`POST /v1/organizations/delete`<br>`POST /v1/organizations/invite-code`<br>`GET /v1/organizations/preview`<br>`POST /v1/organizations/search`<br>`POST /v1/organizations/join`<br>`POST /v1/organizations/join-by-id`<br>`POST /v1/organizations/leave`<br>`POST /v1/organizations/request-upgrade`<br>`POST /v1/organizations/member/list`<br>`POST /v1/organizations/member/invite`<br>`POST /v1/organizations/member/update-role`<br>`POST /v1/organizations/member/delete`<br>`POST /v1/organizations/join-request/list`<br>`POST /v1/organizations/join-request/review`<br>`POST /v1/organizations/agent-share/list`<br>`POST /v1/organizations/agent-share/create`<br>`POST /v1/organizations/agent-share/delete`<br>`POST /v1/organizations/tenant-search`<br>`POST /v1/agents/list` |
| `/platform/toolbox` | 工具箱 `views/toolbox/Toolbox.vue` | `GET /v1/browsers/status`<br>`POST /v1/skills/catalog/list`<br>`POST /v1/skills/catalog/register`<br>`POST /v1/skills/catalog/install`<br>`POST /v1/skills/catalog/delete`<br>`POST /v1/skills/list`<br>`POST /v1/skills/file/list`<br>`POST /v1/skills/file/content`<br>`POST /v1/mcp-services/list`<br>`POST /v1/mcp-services/detail`<br>`POST /v1/mcp-services/create`<br>`POST /v1/mcp-services/update`<br>`POST /v1/mcp-services/delete`<br>`POST /v1/mcp-services/test`<br>`POST /v1/mcp-services/tool/list`<br>`POST /v1/mcp-services/credential/update`<br>`POST /v1/mcp-services/credential/delete`<br>`GET /v1/tools/catalog`<br>`GET /v1/tools/selection`<br>`POST /v1/tools/selection`<br>`GET /v1/models`<br>`POST /v1/models/create`<br>`POST /v1/models/update`<br>`POST /v1/models/delete`<br>`POST /v1/models/credential/update`<br>`GET /v1/models/credential/status` |

### 全局（布局壳 / 侧边栏）

| 触发点 | 接口 |
|---|---|
| 侧边栏历史会话、⌘K 命令面板 | `POST /v1/chats/list`（游标分页） |
| 侧边栏重命名 / 删除会话 | `POST /v1/chats/summary/rename`、`POST /v1/chats/delete` |
| 右上角通知铃铛 + 面板（`views/platform/index.vue` + `views/automation/NotificationPanel.vue`） | `GET /v1/notifications/list`（游标分页，`data` 是**对象** `{items, pending, unread, readCount, nextCursor}`，`pending` 是**数组**）<br>`POST /v1/notifications/read`（全部已读，返回影响行数） |

### 设置中心分区明细（`views/settings/`）

设置中心是**全屏模态**，靠 `?section=<key>` 定位分区（可直接深链
`/platform/settings?section=models`）。分区定义在 `views/settings/settingsConfig.ts`。

| 分区 key | 导航名 | 状态 | 调用的后端接口 | 备注 |
|---|---|---|---|---|
| `general` | 常规设置 | ✅ | — | 主题 / 语言**纯本地** |
| `defaults` | 默认对话设置 | ✅ | `GET /v1/models`<br>`GET /v1/chat/tools` | 默认模型 / 联网搜索 / 工具勾选 / 温度 / TopK → localStorage |
| `models` | 模型清单 | ✅ | `GET /v1/models` | 统一信封 `data[]`；字段 `code`/`name`/`provider`/`description`/`webSearch` |
| `tools` | 工具配置 | ✅ | `GET /v1/chat/tools` | **裸数组**；`available=false` 时展示后端给的 `unavailableReason` |
| `roles` | 模型角色 | ✅ | `GET /v1/prompts/roles` | **裸数组**；`role`/`messageType`/`name`/`purpose` |
| `voice` | 语音音色 | ✅ | `GET /v1/audios/voices`<br>`POST /v1/speeches` | **裸数组**；后端 TTS 返 501 → 自动回退浏览器 `speechSynthesis` |
| `system` | 系统信息 | ✅ | `GET /v1/models` | 兼作网关探活接口 + 前端版本 |
| `assistant` | 助手偏好 | ✅ | `GET /v1/settings/assistant`<br>`POST /v1/settings/assistant/update` | `displayName` 后端 `@NotBlank`（**空串报 10001**，不是「用默认名」）；`maxAccessLevel` ∈ `read_only`/`confirm`/`auto_write` |
| `mymemory` | 我的记忆 | ✅ | `GET /v1/settings/memory`<br>`GET /v1/settings?scopeType=user&scopeId=<操作者>`<br>`POST /v1/settings/memory/update`<br>`POST /v1/settings/memory/enabled` | 本期**只有配置**，条目 CRUD 不做（`itemCount` 恒 0）。⚠️ `/memory/update` 是**整体覆盖**，所以保存前先读 `/v1/settings` 全量再 spread 回去，避免把读不到的高级字段抹成 null |
| `tenant` | 空间信息 | ✅ | `GET /v1/tenants/info`<br>`POST /v1/tenants/update` | 后端只开放「名称 + 描述」；`storageQuota`/`storageUsed` 恒 null，如实显示「未配置」 |
| `members` | 成员管理 | ✅ | `POST /v1/members/list`<br>`POST /v1/members/invite`<br>`POST /v1/members/update-role`<br>`POST /v1/members/delete`<br>`POST /v1/members/leave` | 角色只有 `admin`/`editor`/`viewer`（非法值 20068）；移除/降级最后一个 admin → 20067，前端原样展示后端中文 message |
| `ollama` | Ollama | ✅ | `GET /v1/engines/ollama/status`<br>`POST /v1/engines/ollama/model/list`<br>`POST /v1/engines/ollama/model/check`<br>`POST /v1/engines/ollama/model/download`<br>`GET /v1/engines/ollama/download/progress`<br>`POST /v1/engines/ollama/download/task/list` | 连不上是**正常返回**（`available=false` + 后端原因），不是接口报错；有 pending/running 任务时才轮询 |
| `vectorstore` | 向量库引擎 | ✅ | `GET /v1/engines/vector-store/types`<br>`POST /v1/engines/vector-store/list`<br>`POST /v1/engines/vector-store/create`<br>`POST /v1/engines/vector-store/update`<br>`POST /v1/engines/vector-store/delete`<br>`POST /v1/engines/vector-store/test` | 表单字段由 `types` 动态下发；密钥出参只有掩码 |
| `parser` | 解析引擎 | ✅ | `GET /v1/engines/parser/list`<br>`GET /v1/engines/parser/config`<br>`POST /v1/engines/parser/config/update`<br>`POST /v1/engines/parser/check`<br>`POST /v1/engines/parser/reconnect` | `config` 是 **26 个字段**：13 字符串 + 10 布尔开关 + 3 密钥，读写两侧全搬运。⚠️ 布尔是**三态**（`null` = 从没配过 ≠ `false` = 显式关掉）；密钥**下发的是掩码**（`sk-a****yz`），回传掩码会被跳过、留空 = 不修改。`reconnect` 地址必填（空抛 10001） |
| `storage` | 存储后端 | ✅ | `GET /v1/engines/storage/types`<br>`POST /v1/engines/storage/list`<br>`POST /v1/engines/storage/create`<br>`POST /v1/engines/storage/update`<br>`POST /v1/engines/storage/delete`<br>`POST /v1/engines/storage/set-default`<br>`POST /v1/engines/storage/test` | ⚠️ `update` 只搬运 7 个连接字段且 config 整体替换 → `useSsl`/`forcePathStyle`/临时桶保存后会被清成 null（UI 已明示）。密钥走独立凭据表，出参只有掩码。`description` 出参已补出（可读可回填，老数据可能 null） |
| `sandbox` | 沙箱 | ✅ | `POST /v1/engines/sandbox/config/list`<br>`POST /v1/engines/sandbox/config/create`<br>`POST /v1/engines/sandbox/config/update`<br>`POST /v1/engines/sandbox/config/delete`<br>`POST /v1/engines/sandbox/config/inventory`<br>`POST /v1/engines/sandbox/check`<br>`POST /v1/engines/sandbox/template/query` | ⚠️ 后端**没有沙箱运行时**：`check` 恒 `ok=false`、`template/query` 恒空、`inventory` 恒 `unverifiable=true`。UI 原样展示并提示「不要把这个 0 当成沙箱都被清了」 |
| `websearch` | 联网搜索 | ✅ | `GET /v1/engines/web-search/types`<br>`POST /v1/engines/web-search/list`<br>`POST /v1/engines/web-search/create`<br>`POST /v1/engines/web-search/update`<br>`POST /v1/engines/web-search/patch`<br>`POST /v1/engines/web-search/delete`<br>`POST /v1/engines/web-search/test` | **「改展示属性」走 `patch`（不碰 parameters），「编辑」走 `update`（改全部）**，两个是不同端点；凭据出参只有 `{configured, masked}` |
| `runtime-queues` | 任务队列 | ✅ | `GET /v1/queues/list`<br>`POST /v1/queues/task/list` | 队列宿主是知识库 worker，取不到指标时 `available=false`，**不做任何兜底假数据**。⚠️ 模型并发限流恒「未接入」（后端无此限流器）。状态白名单只有 `pending/active/completed/retry`，**没有「失败」**（传 `failed` 会 400） |
| `platform-api-keys` | 平台 API 密钥 | ✅ | `POST /v1/api-keys/list`<br>`POST /v1/api-keys/create`<br>`POST /v1/api-keys/update`<br>`POST /v1/api-keys/delete` | 列表永远是掩码（前 4 + 后 4）；**明文只在签发那一次返回**，关掉就只剩掩码。`knowledgeBaseIds`/`capabilities` 本期不支持逐个勾选（列表接口不提供知识库清单） |
| `system-audit-log` | 审计日志 | ✅ | `POST /v1/audit-logs/list` | **游标分页**（按 id 倒序往下翻），`nextCursor` 是**字符串**，`"0"` = 没有更老的行（不是 null 也不是数字 0） |
| `integrations` | 发布集成 | ⛔ | — | **后端未接入**（本期不做）：导航保留但为禁用态 + 「未接入」徽标，点击弹中文原因 |

**设置项没有后端持久化接口**，一律落 localStorage：

| localStorage key | 内容 |
|---|---|
| `smartqa.theme` | 主题三态 `light` \| `dark` \| `system` |
| `smartqa.settings` | 对话设置（当前模型 / 联网搜索 / 工具勾选 / 温度 / TopK），`src/stores/settings.ts` 持有 |
| `smartqa.settings.language` | 界面语言（当前只有 `zh-CN`） |
| `smartqa.settings.voiceId` | 最近试听的音色 id |
| `smartqa.settings.speechText` | 语音试听文本 |

### 五个已接入页面（`views/agents|artifacts|automation|organization|toolbox/`）

五个页面已从「占位页」改成真实页面，**不再是** `PlaceholderResourcePage` 骨架，
列表为空时用 `EmptyState` 表达「后端真的没有数据」，**不渲染任何假数据**。

| 路由 | 页面文件 | 备注 |
|---|---|---|
| `/platform/agents` | `views/agents/AgentList.vue` | 4 个 scope tab（`all`/`mine`/`favorites`/`recents`）+ 搜索（停手 300ms 防抖，回车立即发）+ 收藏 / 复制 / 对我停用 / 推荐问题 / 删除。⚠️「最近使用」恒空（后端没有任何代码写 `lastUsedAt`），页面有 info 说明条。`toggle` 改的是 `disabledByMe`（**对我停用**），不是全局 `enabled` |
| `/platform/artifacts` | `views/artifacts/ArtifactLibrary.vue` | 7 个分类 tab → 扩展名白名单（`fileTypes`）。⚠️ `ArtifactVO.fileType` = **扩展名**（列表 tag），`ArtifactContentVO.fileType` = **预览类型**（`markdown`/`pdf`/`text`）—— **同名不同义**。PDF 的 `content` 是 `null` 不是报错；docx/xlsx/pptx/图片 → 20046「不支持在线预览」+ 下载按钮。列表**不返 URL**，下载走独立端点 |
| `/platform/automations` | `views/automation/AutomationList.vue` | cron **一律 6 段（秒起）**，`@daily` 与 5 段都 → 20054；`trigger.timezone` 是 IANA 名，空 = UTC。编辑器里「校验」按钮走 `validate-trigger` 看未来 3 次触发时间 |
| `/platform/organizations` | `views/organization/OrganizationList.vue` | 3 个 scope tab + 搜索（回车 / 清空触发）+ 详情抽屉 4 个页签（成员 / 加入申请 / 智能体共享 / 邀请码）。⚠️ 组织角色只有 `admin`/`editor`/`viewer`；不能移除或降级最后一个 admin → 20067。列表 / 成员 / 申请 / 共享**不是成员就看不到**（20069）。本轮**没有鉴权层**，「我是谁」靠请求体 `operatorUserId`（缺省 `default-user`） |
| `/platform/toolbox` | `views/toolbox/Toolbox.vue` | 3 个 tab（技能 / MCP 服务 / 工具与模型）。⚠️ 技能包 `source` **必须带 scheme**（后端走 HTTP 拉 zip）。MCP 连通性「连不上」是**结论不是错误**（信封 `success` 仍为 true，界面按 `data.success` 显示 warning）；工具清单连不上抛 20073。⚠️ `GET /v1/models` 只列「provider 在 `application-models.yml` 配了 key」的模型 + 30 秒缓存，写接口写的是 DB，**新建的模型不一定立刻出现在清单里**（面板有黄色提示） |

---

## 二、按后端模块归类

### 对话（`/v1/chats/**` 归 memory · `/v1/chat/**` 归 chat）

> ⚠️ **`/v1/chats/**` 与 `/v1/chat/**` 只差一个字母**，极易写错：
> `/v1/chats/**` 是 memory 的会话管理，`/v1/chat/**` 是 chat 服务本身。

| 方法 | 路径 | 请求体 | 说明 |
|---|---|---|---|
| POST | `/v1/chats/new` | `{ message }` | 建会话，返回 `data.uuid`（后续当 `chatId` 用） |
| POST | `/v1/chats/list` | `{ size?, cursor? }` | 会话列表。**游标分页字段在信封顶层** |
| POST | `/v1/chats/message/list` | `{ chatId, size?, cursor? }` | 历史消息，按游标往上翻页 |
| POST | `/v1/chats/delete` | `{ uuid }` | 彻底删除会话 |
| POST | `/v1/chats/summary/rename` | `{ id, summary }` | 改标题。⚠️ `id` 是**数字 id**，不是 uuid |
| GET | `/v1/chats/{uuid}` | — | 全量归档（无分页） |
| DELETE | `/v1/chats/{uuid}` | — | 软删除会话（消息仍留库） |
| DELETE | `/v1/chats/{uuid}/last-turn` | — | 回滚最后一轮。**重新生成的前置动作** |
| POST | `/v1/chat/completions` | `{ message, chatId?, modelName?, networkSearch?, temperature?, tools? }` | **SSE 流式对话** |
| POST | `/v1/chat/feedback` | `{ chatId, turnIndex, rating: 'up'\|'down' }` | 点赞 / 点踩 |

### 模型与工具（`/v1/models/**`、`/v1/chat/tools`、`/v1/prompts/**`、`/v1/prompt-templates/**`）

| 方法 | 路径 | 服务 | 说明 |
|---|---|---|---|
| GET | `/v1/models` | catalog | 模型清单 → 模型选择器 |
| GET | `/v1/chat/tools` | **chat** | 工具清单 → 工具开关（**裸数组**） |
| GET | `/v1/prompts/roles` | catalog | 模型角色说明（**裸数组**） |
| GET | `/v1/prompts` | catalog | 提示词说明书（**裸对象**，GET + query，不调模型） |
| GET | `/v1/prompt-templates/templates` | catalog | 提示词模板清单（**裸数组**） |
| GET | `/v1/prompt-templates/template` | catalog | 模板详情（**裸对象**） |

> ⚠️ **`/v1/prompts/**` 与 `/v1/prompt-templates/**` 是两个不同 Controller**
> （`PromptController` / `PromptTemplateController`），路径不重叠，**别合并**。

### 知识库与文件（`/v1/knowledge-bases/**`、`/v1/files/**`，服务 `smartqa-knowledge`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/knowledge-bases/list` | 知识库清单（**只含启用中的**） |
| POST | `/v1/knowledge-bases/list-all` | 全部知识库（含停用 + 统计） |
| POST | `/v1/knowledge-bases/create` | 新建知识库 |
| POST | `/v1/knowledge-bases/update` | 改知识库（只改传了的字段） |
| POST | `/v1/knowledge-bases/delete` | 删知识库。⚠️ 默认库禁删（20025）、有文件禁删（20024） |
| POST | `/v1/knowledge-bases/detail` | 知识库详情 + `fileCount/chunkCount/vectorCount` |
| POST | `/v1/files/list` | 文件列表。**页码分页字段在信封顶层** |
| POST | `/v1/files/check` | 秒传 / 断点续传判断 |

> ⚠️ **已废弃的路径（后端已移除，前端禁止使用）**
>
> `/customer-service/md/list`、`/customer-service/md/remark`、`/customer-service/md/delete`
> —— 这三个是「只支持 Markdown」时代的旧栈路径，后端已删，改用 `/v1/files/*`。
>
> ⚠️ 但 **`/v1/files/md/upload`（单文件上传）和 `/v1/customer-services/md/search`（检索）仍然有效**，
> 只是路径名是老时代定的（后端源码注释里写明「路径还叫 md/upload，那是只支持 Markdown 时代定的」）。
> 本前端**没有调用** `/md/upload`——UI 的上传统一走分片三步（`file/check` → `file/upload-chunk` → `file/merge-chunk`），
> 单文件也是同一套流程（`enqueueFile` 一个文件 → 1 个分片）。
| POST | `/v1/files/upload-chunk` | 分片上传（multipart） |
| POST | `/v1/files/merge-chunk` | 合并分片（幂等） |
| POST | `/v1/files/remark` | 改备注 |
| POST | `/v1/files/delete` | 删已入库文件 |
| POST | `/v1/files/delete-upload` | 删未合并的上传会话 |
| POST | `/v1/files/re-vectorize` | 按当前切分参数重切 + 重向量（异步） |
| GET | `/v1/files/{id}/content` | 文件内容预览（旧入口，PDF 的 `content` 为 `null`） |
| GET | `/v1/files/{id}/preview` | 文件预览信息（新入口），`fileType` 是**预览类型**（`markdown`/`pdf`/`text`） |
| GET | `/v1/files/{id}/pdf` | PDF 预览字节流（`application/pdf`）。非 PDF 文件打这个端点 → 20046 |
| GET | `/v1/files/{id}/status` | 文件处理状态 |

### 知识库文件夹（`/v1/folders/**`，服务 `smartqa-knowledge`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/folders/tree` | 文件夹树。返回 `{rootDocumentCount, totalDocumentCount, folders[]}` |
| POST | `/v1/folders/file/list` | 某文件夹里的文件。⚠️ **不支持搜索 / 状态筛选**，那两个是客户端过滤 |
| POST | `/v1/folders/move` | 把文件移进 / 移出文件夹（目标选「根目录」= 移出） |
| POST | `/v1/folders/rename` | 重命名文件夹 / 换上级文件夹 |
| POST | `/v1/folders/delete` | 删文件夹。⚠️ **不删文件** —— 文件全部挪到根目录，切片和向量不受影响 |

> ⚠️ **路径串模型**：文件夹是从文档的路径串现算出来的，所以**没有「新建空文件夹」能力**；
> 文件夹里的文件全被移走后，该文件夹会自动从树上消失。

### 运行时队列（`/v1/queues/**`，服务 `smartqa-knowledge`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/queues/list` | 队列实时快照。取不到指标时 `available=false` |
| POST | `/v1/queues/task/list` | 任务明细（**游标分页**）。状态白名单 `pending`/`active`/`completed`/`retry` |
| POST | `/v1/queues/task/action` | 按 `allowedActions` 执行动作（空数组 = 当前状态无可执行动作） |
| POST | `/v1/queues/task/purge-archived` | 清理归档 |

### 智能体（`/v1/agents/**`，服务 `smartqa-catalog`）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/v1/agents/list` | 列表。`scope` = `all`\|`mine`\|`favorites`\|`recents`，`keyword`，页码分页（size 上限 100） |
| POST | `/v1/agents/detail` | 详情 |
| POST | `/v1/agents/create` / `update` / `delete` | 增改删。内置智能体（`isBuiltin=true`）不可改（20033）/ 不可删 |
| POST | `/v1/agents/copy` | 复制（副本名 = 「原名 副本」） |
| POST | `/v1/agents/toggle` | **对本人停用 / 启用** —— 改的是 `disabledByMe`，全局 `enabled` 不变 |
| POST | `/v1/agents/favorite/list` / `favorite/toggle` | 收藏清单 / 切换（返回的是**收藏后的状态**） |
| POST | `/v1/agents/suggested-questions` | 推荐问题 |
| GET | `/v1/agents/placeholders` / `type-presets` / `tools` | 编辑器三个目录接口 |

> ⚠️ `knowledgeBases` / `mcpServices` / `selectedSkills` 是**不透明 ID 数组**，编辑器里是 tag-input 手填，后端不校验 —— 填错不报错但也不生效。

### 产物库（`/v1/artifacts/**`，服务 `smartqa-chat`）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/v1/artifacts/list` | 列表。`fileTypes` 是**扩展名数组**；「全部」不传 |
| GET | `/v1/artifacts/content` | 预览。⚠️ PDF 的 `content` 是 `null` 不是报错；docx/xlsx/pptx/图片 → 20046 |
| GET | `/v1/artifacts/download` | 下载字节流（列表**不返 URL**，`sourcePath` 不是可访问 URL） |
| POST | `/v1/artifacts/delete` | 删除 |
| GET | `/v1/artifacts/categories` | 分类扩展名清单。⚠️ **前端不调用**（分类白名单是客户端常量 `ARTIFACT_CATEGORIES`）—— 对应的 `getArtifactCategories()` 包装函数已删除 |

### 自动化与通知（`/v1/automations/**`、`/v1/notifications/**`，服务 `smartqa-chat`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/automations/options` | **枚举取值域**（⚠️ 这一条是 **GET**）。`data` = `{sessionModes, misfirePolicies, overlapPolicies, accessLevels}`，每项 `{value, label}`，前端直接渲染下拉、不自己维护中文文案 |
| POST | `/v1/automations/list` / `detail` / `create` / `update` / `delete` | 增删改查 |
| POST | `/v1/automations/pause` / `resume` / `run` | 暂停 / 恢复 / 立即运行 |
| POST | `/v1/automations/validate-trigger` | 校验触发条件，返回未来 3 次 `nextRuns` |
| POST | `/v1/automations/runs/list` / `run/cancel` | 运行历史 / 取消 |
| POST | `/v1/automations/grant/list` / `create` / `delete` | 人工放行授权 |
| GET | `/v1/notifications/list` | 通知列表（游标分页）。`data` 是**对象**，`pending` 是**数组不是条数** |
| POST | `/v1/notifications/read` | 全部已读，返回影响行数 |

> ⚠️ cron **一律 6 段（秒起）**：`0 0 9 * * MON-FRI`。`@daily` → 20054，5 段也 → 20054。
> ⚠️ `/v1/automations/options` 的枚举校验**只在 create / update 时做**，已落库的行照常读。

### 组织（`/v1/organizations/**`，服务 `smartqa-memory`）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/v1/organizations/list` / `detail` / `create` / `update` / `delete` | 增删改查。`scope` = `all`\|`mine`\|`shared` |
| POST | `/v1/organizations/invite-code` | 生成 / 重新生成邀请码 |
| GET | `/v1/organizations/preview` | 凭邀请码**预览**组织（先预览再加入） |
| POST | `/v1/organizations/search` / `join` / `join-by-id` / `leave` | 搜索 / 凭码加入 / 按 ID 申请 / 退出 |
| POST | `/v1/organizations/request-upgrade` | 申请升级角色（只能选比当前高的档位） |
| POST | `/v1/organizations/member/list` / `invite` / `update-role` / `delete` | 成员管理 |
| POST | `/v1/organizations/join-request/list` / `review` | 加入申请 / 审批 |
| POST | `/v1/organizations/agent-share/list` / `create` / `delete` | 智能体共享。⚠️ `agent-share/delete` 必须**同时传 `id` + `shareId`** |
| POST | `/v1/organizations/tenant-search` | 从空间里挑代表用户。⚠️ `q` **必填**（空串被后端 10001 拦下） |

> ⚠️ 组织角色只有 `admin`/`editor`/`viewer`（非法值 20068）。**不能移除 / 降级最后一个 `admin`** → 20067。
> 列表 / 成员 / 申请 / 共享**不是成员就看不到**（20069）。时间字段是 `"2026-12-06 18:17:48"`（空格分隔、无时区后缀），不是 ISO-8601。

### 工具箱（`/v1/browsers/**`、`/v1/mcp-services/**`、`/v1/skills/**`、`/v1/tools/**`，服务 `smartqa-catalog`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/browsers/status` | 浏览器连接状态（能力开关 / 连接 / 扩展） |
| POST | `/v1/skills/catalog/list` / `register` / `install` / `delete` | 技能包目录。⚠️ `source` **必须带 scheme** |
| POST | `/v1/skills/list` | 已装技能清单（`skillsAvailable=false` 表示沙箱侧没配好） |
| POST | `/v1/skills/file/list` / `file/content` | 技能包文件清单 / 内容（`binary=true` 给 base64） |
| POST | `/v1/mcp-services/list` / `detail` / `create` / `update` / `delete` | MCP 服务 CRUD |
| POST | `/v1/mcp-services/test` | 连通性测试。⚠️「连不上」是**结论**（信封 `success` 仍 true），看 `data.success` |
| POST | `/v1/mcp-services/tool/list` | 工具清单。连不上抛 20073 |
| POST | `/v1/mcp-services/credential/update` / `delete` | 凭据。**只写不读**，出参只有 `{configured, masked}` |
| GET | `/v1/tools/catalog` / `tools/selection` | 工具目录（含 `unavailableReason` / `danger`）/ 当前选择 |
| POST | `/v1/tools/selection` | 保存选择。⚠️ 全关传 `none`、全开传 `all`，**不能传空串**（后端 `@NotBlank`） |
| POST | `/v1/models/create` / `update` / `delete` | 模型管理写操作（写的是 DB） |
| POST | `/v1/models/credential/update`<br>GET | `/v1/models/credential/status` | 模型凭据（明文永不回下发） |

### 引擎（`/v1/engines/**`，服务 `smartqa-catalog`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/engines/ollama/status` | 连不上是**正常返回**（`available=false` + 后端原因） |
| POST | `/v1/engines/ollama/model/list` / `check` / `download` | 模型清单 / 检查 / 下载（下载只受理，进度靠轮询） |
| GET | `/v1/engines/ollama/download/progress`<br>POST | `/v1/engines/ollama/download/task/list` | 下载进度 / 任务清单。失败时 `error` 可能是 null，**状态以 `status` 为准** |
| GET | `/v1/engines/vector-store/types`<br>POST | `/v1/engines/vector-store/list` / `create` / `update` / `delete` / `test` | 向量库 |
| GET | `/v1/engines/parser/list` / `config`<br>POST | `/v1/engines/parser/config/update` / `check` / `reconnect` | 解析引擎。`config` = 26 字段（13 字符串 + 10 三态布尔 + 3 密钥掩码） |
| GET | `/v1/engines/storage/types`<br>POST | `/v1/engines/storage/list` / `create` / `update` / `delete` / `set-default` / `test` | 存储后端。⚠️ **没有 `isDefault` 字段** —— 默认后端只能从 `defaultStorageBackendId` 认 |
| POST | `/v1/engines/sandbox/config/list` / `create` / `update` / `delete` / `inventory`<br>`/v1/engines/sandbox/check` / `template/query` | 沙箱。⚠️ **没有沙箱运行时**：`check` 恒 `ok=false`、`template/query` 恒空、`inventory` 恒 `unverifiable=true` |
| GET | `/v1/engines/web-search/types`<br>POST | `/v1/engines/web-search/list` / `create` / `update` / `patch` / `delete` / `test` | 联网搜索。⚠️ `patch` 只改展示属性（不碰 `parameters`），`update` 改全部 |

### 系统设置 / 租户 / 成员 / 密钥 / 审计（`/v1/settings/**`、`/v1/tenants/**`、`/v1/members/**`、`/v1/api-keys/**`、`/v1/audit-logs/**`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/v1/settings/assistant`<br>POST | `/v1/settings/assistant/update` | 助手偏好。`displayName` 后端 `@NotBlank`（**空串报 10001**）；`maxAccessLevel` ∈ `read_only`/`confirm`/`auto_write` |
| GET | `/v1/settings/memory`<br>POST | `/v1/settings/memory/update` / `memory/enabled` | 记忆配置。⚠️ `/memory/update` 是**整体覆盖**（没传的字段写成 null） |
| GET | `/v1/settings?scopeType=user&scopeId=<id>` | 全量原始配置。⚠️ 保存记忆前先读它再 spread 回去，避免抹掉读不到的高级字段 |
| GET | `/v1/tenants/info`<br>POST | `/v1/tenants/update` | 空间信息（只开放名称 + 描述）。`storageQuota`/`storageUsed` 恒 null |
| POST | `/v1/members/list` / `invite` / `update-role` / `delete` / `leave` | 空间成员。页码分页字段在信封顶层 |
| POST | `/v1/api-keys/list` / `create` / `update` / `delete` | 平台 API 密钥。**明文只在 `create` 那一次返回**（`token` 字段），列表只有掩码 |
| POST | `/v1/audit-logs/list` | 审计日志。**游标分页**，`nextCursor` 是**字符串**，`"0"` = 没有更老的行 |

### 多模态（`/v1/images/**`、`/v1/audios/**`、`/v1/videos/**`、`/v1/multimodal-chats/**`、`/v1/speeches`，服务 `smartqa-media`）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/v1/speeches` | TTS。**返回 501 = 后端 TTS 已关**，前端退回浏览器 `speechSynthesis` |
| GET/POST | `/v1/multimodal-chats/generateStream` | 看图说话（POST 为 multipart，**SSE**） |
| GET/POST | `/v1/images/text2img` | 文生图 |
| GET/POST | `/v1/audios/text2audio` | 文生音频 |
| GET | `/v1/audios/voices` | 音色清单 |
| GET/POST | `/v1/videos/text2video` | 文生视频（返回 `taskId`，再轮询 `/v1/videos/task/{taskId}`） |

---

## 三、响应信封（前端解析器：`src/utils/request.ts`）

新接口统一返回：

```json
{ "success": true, "message": null, "errorCode": null, "data": { } }
```

⚠️ **三条必须记住的解析规则**：

1. **分页字段在信封顶层，不在 `data` 里**
   - 页码分页：`total` / `size` / `current` / `pages`
   - 游标分页：`size` / `hasMore` / `nextCursor`
   → 用 `unwrapEnvelopeWithMeta(res)` 拆，不要自己解包。

2. **裸数组 / 裸对象端点没有信封**
   `/v1/chat/tools`、`/v1/prompts/roles`、`/v1/prompts`、`/v1/prompt-templates/templates`、
   `/v1/prompt-templates/template`、`/v1/audios/voices`、`/v1/manual-memories/chats`
   → `unwrapEnvelope(res)` 会原样返回，解析器已兼容。

3. **业务失败可能是 HTTP 200 + `success:false`**
   → 解析器会抛 `ApiError`，`message` 用后端的中文原文，可直接展示。

错误体（Spring 默认形状）：`{ timestamp, status, error, message, path, errorCode? }`

---

## 四、SSE 事件协议

聊天类端点（`/v1/chat/completions`、`/v1/customer-services/chat`）共用：

| event | data | 含义 |
|---|---|---|
| `message` | `{"v":"分片正文"}` | 正文增量 |
| `thinking` | `{"v":"思考链增量"}` | 深度思考增量（**要单独监听**） |
| `source` | **裸数组** `[{title,url}]` | 联网搜索来源 |
| `knowledge` | **裸数组** `[{file,heading,distance}]` | 知识库命中块 |
| `retry` | `{"v":"中文提示"}` | 厂商中断，后端要重试 |
| `error` | `{"v":"中文原因"}` | 本轮失败。**失败也走 SSE，不是 HTTP 错误码** |

> 视频 SSE（`/v1/videos/text2video/stream`）格式**不同**：`progress` / `result` / `error`，data 是**裸 JSON 对象**，没有 `{"v":...}` 信封。

> ⚠️ **SSE 的鉴权**：SSE 不走 axios 拦截器，`Authorization: Bearer <token>` 由
> `src/api/chat/streame.ts` 的 `buildStreamHeaders()` 自己拼。token **只能走请求头**，
> 不能放 query（URL 会进网关访问日志 / Referer / 浏览器历史）。

---

## 五、后端不可用时的表现

| 情况 | 前端表现 |
|---|---|
| 网关没起 | axios 抛 `ApiError`，`status` 为空 → `isRetryableError` 判为**可重试** |
| SSE 流超时 | `curl -m 10` 会返回 `000`，**那是超时不是接口报错**；用 `curl -sN` 不加 `-m` 才看得到帧 |
| 后端某能力缺失 | 对应入口置灰 / 标「未接入」，**不伪造假数据** |
| 鉴权依赖不可用（Redis 挂） | 503 + `20099` → 提示「服务暂时不可用，请稍后重试」，**保留 token 不跳登录** |

---

## 六、鉴权（`/v1/auth/**`，服务 `smartqa-auth`）

| 方法 | 路径 | 入参 | 出参 `data` | 说明 |
|---|---|---|---|---|
| POST | `/v1/auth/login` | `{ username, password }` | `{ token, tokenType:"Bearer", expiresAt, mustChangePassword, user }` | **唯一免 token 的业务接口** |
| GET | `/v1/auth/me` | — | `UserVO` | 当前用户（身份只来自 token） |
| POST | `/v1/auth/logout` | — | `true` | 吊销当前 token（**必须带 token**） |
| POST | `/v1/auth/password` | `{ oldPassword, newPassword }` | `true` | 改密。⚠️ **会吊销该用户全部旧 token → 必须重新登录** |

### 前端接线

| 位置 | 职责 |
|---|---|
| `src/utils/auth.ts` | token / 会话存取（localStorage）、错误码分类、失败回调注册 |
| `src/api/auth/index.ts` | 四个端点的封装（`login` / `getCurrentUser` / `logout` / `changePassword`） |
| `src/utils/request.ts` | 请求拦截器自动加 `Authorization: Bearer <token>`；响应拦截器按状态码 + 错误码分类 |
| `src/api/chat/streame.ts` | SSE 自己拼 `Authorization` 头（不过 axios 拦截器） |

### 错误码 → 前端动作

| HTTP | `errorCode` | 含义 | 前端动作 |
|---|---|---|---|
| 401 | `20090` `AUTH_REQUIRED` | 没带 token | **清 token → 跳登录** |
| 401 | `20091` `AUTH_TOKEN_INVALID` | token 过期 / 签名错 / 已吊销 | **清 token → 跳登录** |
| 401 | `20092` `AUTH_LOGIN_FAILED` | 用户名或密码错 | 登录页自己展示（**不跳页**） |
| 403 | `20093` `AUTH_ACCOUNT_DISABLED` | 账号被停用 | 提示，不跳页 |
| 403 | `20094` `AUTH_PASSWORD_MUST_CHANGE` | 初始密码未改 | **跳强制改密页**（token 保留） |
| 400 | `20095` / `20096` | 旧密码错 / 新密码不合规 | 改密页自己展示 |
| 403 | `20097` `AUTH_PERMISSION_DENIED` | 身份层越权 | 提示「没有权限」（token 保留） |
| 400 | `20069` `ORG_PERMISSION_DENIED` | 组织域权限不够 | 提示「没有权限」（token 保留） |
| 429 | `20098` `AUTH_TOO_MANY_ATTEMPTS` | 登录锁定 15 分钟 | 提示「登录失败次数过多，请 15 分钟后重试」（**不是**「密码错误」） |
| 503 | `20099` `AUTH_SERVICE_UNAVAILABLE` | 鉴权依赖不可用 | 提示「服务暂时不可用」（**保留 token，不跳登录**） |

> ⚠️ **身份只从 JWT 来**。网关会剥掉客户端自报的身份头
> （`X-User-Id` / `X-Auth-*` / `X-Operator-Id` 等 14 个），客户端传的一律无效；
> 请求体里的 `operatorUserId` 字段保留但**服务端不再当身份依据**。

