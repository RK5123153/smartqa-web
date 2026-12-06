# SmartQA Web

SmartQA 智能问答平台前端。页面结构、交互流程与视觉 1:1 复刻腾讯开源项目 **WeKnora**，
后端替换为 **smartqa-service**（Spring Boot 微服务，网关 `http://127.0.0.1:8080`）。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 框架 | Vue 3.5（`<script setup lang="ts">`） |
| 语言 | TypeScript ~6.0 |
| 构建 | Vite 7 + `@vitejs/plugin-vue` + `@vitejs/plugin-vue-jsx` |
| 路由 | vue-router 4（history 模式） |
| 状态 | Pinia 3（+ 持久化到 localStorage） |
| 组件库 | TDesign Vue Next 1.21（`t-*`）+ tdesign-icons-vue-next |
| 样式 | Less 4 + CSS 变量设计令牌（`src/assets/theme/theme.css`） |
| 请求 | axios（REST）+ `@microsoft/fetch-event-source`（SSE 流式） |
| Markdown | marked + marked-katex-extension + katex + highlight.js + mermaid + dompurify |

## 目录结构

```
smartqa-web/
├── index.html                     入口 HTML（首屏主题脚本 + 本地 tdesign 图标 sprite）
├── vite.config.ts                 构建配置：@ 别名、/api 代理、manualChunks 拆包
├── env.d.ts                       *.vue 模块声明
├── docs/API-MAP.md                ★ 页面 → 后端接口对照表
├── public/
│   ├── favicon.ico
│   └── tdesign-icons/0.4.6/fonts/ 本地 SVG sprite + iconfont（离线渲染 <t-icon>）
└── src/
    ├── main.ts                    应用引导：pinia → router → TDesign → 指令 → mount
    ├── App.vue                    根组件
    ├── assets/theme/
    │   ├── theme.css              ★ 设计令牌（WeKnora 原样搬运：--td-* / --app-*）
    │   ├── base.css               全局基础样式
    │   ├── index.css              主题入口
    │   └── tdesign-overrides.less TDesign 组件皮肤覆盖
    ├── composables/
    │   ├── useTheme.ts            三态主题 light | dark | system（localStorage: smartqa.theme）
    │   ├── useSidebarLayout.ts    侧栏宽度 / 折叠（localStorage: smartqa.sidebar_*）
    │   ├── useSidebarSessions.ts  历史会话（转发 menu store）
    │   ├── useCommandPalette.ts   ⌘K 命令面板
    │   └── useChatStream.ts       SSE 流式对话状态封装
    ├── directives/stableHtml.ts   v-stable-html：流式 HTML 就地修补，避免闪烁
    ├── router/index.ts            路由表
    ├── utils/
    │   ├── request.ts             axios 基座（信封拆解 / 中文错误 / 可重试判定）
    │   ├── chatMarkdownRenderer.ts 流式 Markdown 防抖管线
    │   ├── markdownDomPurify.ts   DOMPurify 消毒配置
    │   ├── highlight.ts           highlight.js 精简注册
    │   ├── fileHash.ts            分片 MD5（WebCrypto 不支持 MD5）
    │   └── tdesign-icon-offline.ts 图标 CDN 离线化（占位桩）
    ├── api/
    │   ├── chat/                  会话 CRUD + 历史 + 回滚 + 反馈 + SSE
    │   ├── knowledge/             知识库 / 文件 / 分片上传 / 检索
    │   ├── catalog/               模型 / 工具 / 角色 / 模板
    │   └── media/                 TTS / 看图说话 / 文生图音视频 / 音色
    ├── stores/                    Pinia stores（settings/ui/menu/sessionActivity/models/knowledge/uploadTasks/uploadQueue/versionedRequest）
    ├── version.ts                 应用版本号（与 package.json 保持一致）
    ├── components/
    │   ├── EmptyState.vue         统一空状态（图标 / 标题 / 描述 / 操作区）
    │   ├── PlaceholderPage.vue    路由兜底占位页（页面文件缺失时降级用）
    │   ├── PlaceholderResourcePage.vue  「后端未接入」页面骨架（页头 + 工具条 + 空状态）—— 本轮已无页面使用，保留备用
    │   └── settings/SettingsModalShell.vue 全屏设置模态壳（左导航 + 右内容）
    └── views/
        ├── platform/index.vue     主布局（左菜单 + RouterView + 全局浮层）
        ├── chat/                  对话页 + 消息组件
        ├── creatChat/             新建对话页
        ├── knowledge/             知识库列表 / 详情 / 设置弹窗
        ├── settings/              设置中心
        │   ├── Settings.vue       模态壳 + 分区导航 + ?section= 定位
        │   ├── settingsConfig.ts  分区定义（哪些已实现 / 哪些「后端未接入」）
        │   ├── prefs.ts           本地偏好读写（smartqa.settings.* 前缀）
        │   ├── settings-sections.less  设置区共用版式
        │   └── sections/          各分区内容组件
        └── agents|artifacts|automation|organization|toolbox/  五个已接入后端的业务页面
```

## 功能状态

**已做实**（后端有对应能力）

| 功能 | 位置 |
| --- | --- |
| 知识库管理（列表 / 新建 / 编辑 / 删除 / 卡片网格 / 搜索 / 排序） | `/platform/knowledge-bases` |
| 知识库详情（文档列表 / 筛选 / 状态轮询 / 预览 / 重新切分 / 备注 / 删除） | `/platform/knowledge-bases/:kbId` |
| 知识库文件夹树（目录 / 移动文档 / 重命名 / 删除文件夹） | `/platform/knowledge-bases/:kbId` |
| 文档预览（markdown / text / **PDF 在线预览**） | 知识库详情页 |
| 分片上传（MD5 → 秒传/断点续传 → 传片 → 合并 → 异步向量化状态跟踪） | 知识库详情页 |
| 对话（流式输出 / 深度思考 / 联网来源 / 知识库命中 / 重新生成 / 赞踩 / 朗读） | `/platform/chat/:chatId` |
| 新建对话（推荐问题网格） | `/platform/creatChat` |
| Agent 管理（列表 / 4 个 scope tab / 搜索 / 新建 / 编辑 / 复制 / 收藏 / 对我停用 / 删除） | `/platform/agents` |
| 产物库（7 个分类 tab / 搜索 / 预览 / 下载 / 删除） | `/platform/artifacts` |
| 自动化（列表 / 新建 / 编辑 / cron 校验 / 暂停 / 恢复 / 立即运行 / 运行历史 / 人工放行授权） | `/platform/automations` |
| 组织（3 个 scope tab / 搜索 / 新建 / 成员 / 加入申请 / 智能体共享 / 邀请码 / 凭码加入） | `/platform/organizations` |
| 工具箱（技能包 / MCP 服务 / 工具目录 / 模型管理 / 浏览器连接） | `/platform/toolbox` |
| 站内通知（右上角铃铛 / 未读角标 / 全部已读） | 全局布局 |
| 设置中心（常规 / 默认对话 / 模型 / 工具 / 音色 / 角色 / 系统信息） | `/platform/settings` |
| 设置中心（助手偏好 / 我的记忆 / 空间信息 / 成员管理 / Ollama / 向量库 / 解析 / 存储 / 沙箱 / 联网搜索 / 任务队列 / 平台 API 密钥 / 审计日志） | `/platform/settings` |
| 全局布局（260px 可拖拽侧栏 / 历史会话分组 / 折叠 / ⌘K 命令面板 / 深色模式 / 拖拽上传遮罩） | 全局 |

**占位页**（后端无对应能力，界面标注「未接入」，**不伪造假数据**）

| 路由 | 页面文件 | 空状态文案 |
| --- | --- | --- |
| — | — | 本轮已无占位页 |

> 上一轮的 5 个占位页（`/platform/agents`、`/platform/artifacts`、`/platform/automations`、
> `/platform/organizations`、`/platform/toolbox`）已全部接入后端，改成真实页面；
> 侧边栏对应项的 `pending` 徽标已去掉（`src/components/menu.vue` 的 `topMenuItems[].pending`）。
> 列表为空时用 `EmptyState` 表达「后端真的没有数据」，**不渲染任何假数据**。
> `src/components/PlaceholderResourcePage.vue` 骨架目前已无页面使用（保留备用）。

## 设置中心

全屏模态承载（左导航 + 右内容），入口：侧边栏「设置」或直接访问 `/platform/settings`。
**分区靠 `?section=` 定位**，可直接深链：

```
http://127.0.0.1:5175/platform/settings?section=models
```

| 分组 | 分区 | 状态 |
| --- | --- | --- |
| 账户 | 常规设置 / 默认对话设置 | ✅ 已实现（偏好存 localStorage） |
| | 助手偏好 / 我的记忆 | ✅ 已接入后端 |
| 空间 | 空间信息 / 成员管理 | ✅ 已接入后端 |
| 模型与运行时 | 模型清单 / 工具配置 / 模型角色 / 语音音色 | ✅ 已实现 |
| | Ollama | ✅ 已接入后端 |
| 数据与扩展 | 向量库引擎 / 解析引擎 / 存储后端 / 沙箱 / 联网搜索配置 | ✅ 已接入后端 |
| 系统管理 | 系统信息 | ✅ 已实现 |
| | 任务队列 / 平台 API 密钥 / 审计日志 | ✅ 已接入后端 |
| | 发布集成 | ⛔ 后端未接入（本期不做） |

> **只有「发布集成」一个分区还是「后端未接入」**：它保留在导航里（对齐 WeKnora 的菜单结构），
> 为禁用态 + 「未接入」徽标，点击会弹出中文说明原因，**不会**跳到一个坏掉的空壳。
> 其余 13 个分区已全部接入后端真实接口。

设置项**没有后端持久化接口**，凡界面偏好一律存 localStorage，界面上标注「本地保存」：

| key | 内容 |
| --- | --- |
| `smartqa.theme` | 主题三态 `light` \| `dark` \| `system` |
| `smartqa.settings` | 对话设置（当前模型 / 联网搜索 / 工具勾选 / 温度 / TopK），`src/stores/settings.ts` 持有 |
| `smartqa.settings.language` | 界面语言（当前只有 `zh-CN`） |
| `smartqa.settings.voiceId` | 最近试听的音色 id |
| `smartqa.settings.speechText` | 语音试听文本 |

## 本地开发

前置条件：**smartqa-service 网关已启动**（`http://127.0.0.1:8080`）。

```bash
npm install     # 安装依赖
npm run dev     # 启动开发服务器 → http://localhost:5175/
```

> ⚠️ 端口固定 **5175**（本机 5173 已被占用，故避开）。
> Vite 已配 `strictPort: true`，端口被占时直接报错，不会静默跳号。

前端所有请求统一使用 `/api` 前缀，Vite 开发代理会剥掉前缀后转发到网关：

| 前端路径 | 实际转发 |
| --- | --- |
| `/api/chat/new` | `http://127.0.0.1:8080/chat/new` |
| `/api/customer-service/file/list` | `http://127.0.0.1:8080/customer-service/file/list` |

如需指向其他后端地址：

```bash
# Windows PowerShell
$env:VITE_DEV_PROXY_TARGET = "http://127.0.0.1:9090"; npm run dev
```

## 构建与部署

```bash
npm run build     # = type-check (vue-tsc --build) + vite build，产物在 dist/
npm run preview   # 本地预览生产构建产物 → http://localhost:4173/
```

`npm run build` 同时执行类型检查与打包，任一失败即整体失败。

## 设计系统约定

- **不要写死颜色**。所有颜色走 `theme.css` 的令牌：
  - `--td-brand-color*`（主绿 `#07c05f`）、`--td-bg-color-*`、`--td-text-color-*`
  - `--app-radius-*`、`--app-space-*`（4px 网格）、`--app-text-*`、`--app-motion-*`、`--z-*`
- 深色模式由 `:root[theme-mode="dark"]` 选择器接管；`useTheme()` 负责写入该属性。
- 品牌色 / 圆角 / 字号一律引用令牌，不要写字面量。

## 图标离线化（TDesign）

`<t-icon>` 的 SVG sprite **不走外网**：本地副本在 `public/tdesign-icons/0.4.6/fonts/`，
由 `index.html` 在 `<head>` 里同步加载；
`src/utils/tdesign-icon-offline.ts` 用**占位桩**拦住组件库对 `tdesign.gtimg.com` 的请求。

> ⚠️ 升级 `tdesign-vue-next` 时，本地 sprite 的版本号必须与「组件库硬编码请求的版本」一致
> （当前 `tdesign-icons-vue-next@0.4.12` 请求的是 `0.4.6`），
> 否则会注入两套 symbol、DOM 里出现重复 id，`<use>` 只命中先到的那套。
> 改版本时 `index.html` 的 `<script src>` 与该工具文件的 `LOCAL_SPRITE_VERSION` 要一起改。

## 与 WeKnora 的差异

- 后端接口全部换成 smartqa-service 的契约（响应信封 `{success,message,errorCode,data}`，
  **分页字段在信封顶层**；`/v2/ai/tools` 等老接口返回**裸数组**）。
- 图标改用 TDesign 图标（`<t-icon name="xxx">`），不引入 WeKnora 的 `assets/img/*.svg` 资源。
- 主题、间距、圆角、字号等令牌与 WeKnora 完全一致，保证视觉一致。
- WeKnora 的 Agent / 产物库 / 自动化 / 组织 / 工具箱 / 沙箱等页面，**本轮已全部接入 smartqa-service**
  （`/v13/agent/**`、`/v13/artifact/**`、`/v13/automation/**`、`/v13/org/**`、`/v13/toolbox/**`、
  `/v13/engine/**`），不再是占位页；布局仍与 WeKnora 保持一致。
- 目前只剩设置中心的「发布集成」一个分区是「后端未接入」禁用态（本期后端不做）。

接口对应关系见 [`docs/API-MAP.md`](docs/API-MAP.md)。
