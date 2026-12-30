# `turbo-studio`

> **100% 独立设计、零第三方依赖（Node.js 18+ 纯 ESM `.mjs`）、模型无关且 AIGC 制片优先的全能剧本与导演级制作方案（Spec）生成 Skill。**

`turbo-studio` 服务于短贴片、短视频至 15 分钟+中长片规模的商业广告、产品发布片、叙事科普/口播与 AIGC 概念片（架构零写死单镜或总长硬顶），打通两条高频创作入口——既能从零想法挖出反俗套全案（`from_scratch`），也能一字不改锁住既定旁白或表格脚本，设计连贯、反 PPT 的视觉母线（`from_script`）；最终通过单源 `spec.json` 与确定性 CLI 渲染出可直接交接下游多模态音画同出视频生成、关键帧生图、分轨配音与后期剪辑工装的六视图导演制作手册 `spec.md`。

---

## 一、快速安装（开箱即用）

**前置要求**：仅需 **Node.js >= 18**（Windows / macOS / Linux 通用，**零 `npm install`、零第三方依赖**）。

本仓库遵循 **Agent Skills 开放标准（`skills/turbo-studio/SKILL.md`）** 与 **Claude Code 插件/市场规范（`.claude-plugin/`）**，任选以下最顺手的方式安装：

### 方式 1：`npx skills add`（推荐，全平台主流一键安装）

支持自动识别并安装到 Claude Code、Cursor、OpenAI Codex、Antigravity、Gemini CLI、OpenCode、Windsurf 等 30+ 主流 AI Agent 工具：

```bash
# 从 GitHub 一键安装
npx skills add XuanWeiHo/turbo-studio

# 或在本地克隆后直接从本地路径安装
npx skills add ./turbo-studio
```

### 方式 2：Claude Code 原生插件市场

在 Claude Code 中依次执行：

```text
/plugin marketplace add XuanWeiHo/turbo-studio
/plugin install turbo-studio@turbo-studio-marketplace
```

### 方式 3：内置零依赖跨平台安装脚本（无需 `npx`）

```bash
git clone https://github.com/XuanWeiHo/turbo-studio.git
cd turbo-studio

# 查看所有支持的客户端预设路径
node scripts/sync-skill.mjs --list-targets

# 按你使用的工具一键安装到全局 Skill 目录（原子替换、LF 归一化、自动留 1 份回滚备份）
node scripts/sync-skill.mjs --target claude       # Claude Code (~/.claude/skills/turbo-studio)
node scripts/sync-skill.mjs --target cursor       # Cursor (~/.cursor/skills/turbo-studio)
node scripts/sync-skill.mjs --target codex        # OpenAI Codex (~/.codex/skills/turbo-studio)
node scripts/sync-skill.mjs --target antigravity  # Antigravity (~/.gemini/config/skills/turbo-studio)
node scripts/sync-skill.mjs --target gemini-cli   # Gemini CLI (~/.gemini/skills/turbo-studio)
node scripts/sync-skill.mjs --target opencode     # OpenCode (~/.config/opencode/skills/turbo-studio)
node scripts/sync-skill.mjs --target windsurf     # Windsurf (~/.codeium/windsurf/skills/turbo-studio)
node scripts/sync-skill.mjs --target agents       # 通用标准目录 (~/.agents/skills/turbo-studio)

# 或安装到指定项目的本地目录（默认落盘至 <项目>/.agents/skills/turbo-studio）
node scripts/sync-skill.mjs --project /path/to/your-project
node scripts/sync-skill.mjs --target claude --project /path/to/your-project
```

### 方式 4：手动复制

将整个 [`skills/turbo-studio/`](skills/turbo-studio/) 目录完整复制到你所用 AI 工具的 `skills/` 目录（例如 `~/.claude/skills/turbo-studio`、`~/.cursor/skills/turbo-studio`、`~/.codex/skills/turbo-studio`、`~/.agents/skills/turbo-studio` 或项目级 `.agents/skills/turbo-studio`）。

---

### 安装后如何调用与验证

- **显式调用（刻意防误触发）**：本 Skill 在 `SKILL.md` 中保留了 `disable-model-invocation: true`，不会在普通日常对话中被模型自动误激活。安装完成后，请使用以下方式显式启动：
  - 支持斜杠命令的客户端（Claude Code / Antigravity / Cursor 等）：直接输入 **`/turbo-studio`**（通过 Claude Code 插件市场安装时可使用 **`/turbo-studio:turbo-studio`**）；
  - 其他支持 Agent Skills 的客户端：在对话中显式指定使用 `turbo-studio` Skill。
- **一行自检**：运行已安装目录内的自证引擎确认本机 Node 环境正常（退出码 `0` 即就绪）：
  ```bash
  node "<已安装路径>/turbo-studio/scripts/turbo-studio.mjs" selftest
  ```

---

## 二、核心设计原则

- **彻底中性的工业底线**：核心不预设固定风格腔调，靠动态定调（`tone_anchor`）与轻赛道开关（`dramatic` / `commercial_info` / `hybrid`）适配不同选题，只守住「逻辑闭环、视听成立、AIGC 可落地」。
- **AIGC 制片优先，但彻底模型无关与去时间滞后**：围绕资产不变量与状态时间线、全模态维度单主参照权（`reference_authority`）、原子分镜切分、静态起幅（`keyframe_spec`）与动态增量（`action_delta`）、入镜/出镜咬合、多人空间站位与口型分离及独立后期图文层建模；随模型迭代波动的单镜时长上限、节拍基准与原生/后期声轨模式全部解耦为可选 `capabilities` 参数，零写死魔数、不耦合任何单一厂商提示词语法。
- **中英双语原生（`zh` / `en` / `bilingual`）**：内建中文 `4.5 字/秒` 与英文 `140 词/分` 人类生理语速算术（支持项目与模板级覆盖）、2026 实证校准的中英高置信去 AI 味规则，双语项目自动校验译文完整性并在 `spec.md` 中英对照渲染。
- **三层软硬分离防线**：
  - **L1 `HARD`（确定性硬阻断，退出码 `1`，不可豁免）**：封闭 Schema、18 种隐形 Unicode 与标签块、占位符、资产/镜号唯一与永久退役镜号、DAG 无环、口型逻辑、图文防泄露、安全区坐标、时长守恒、按需单镜上限（仅显式配置 `max_shot_sec` 时生效）、语速算术、原文逐字硬锁与模板硬门。
  - **L2 `Review-and-Ack`（有摩擦软门禁）**：动作过载与节拍密度（`BEATS`）、单镜内嵌伪切镜（`INTERNAL_CUT`）、画内文字与伪字幕防乱码（`IN_SCENE_TEXT`）、多人同框口型冲突（`MULTI_SPEAKER_LIP`）与空间调度缺失（`MULTI_SUBJECT_STAGING`）、AIGC 物理高危词（高精度正则并豁免防幽灵字幕/素面无标卫生锁）、节拍单调与转场连串、干聊/抽象串与高置信中英 AI 腔；未确认返 `1`，逐条写明具体理由 `ack` 后返 `0`（严禁通配符或敷衍泛词）。
  - **L3 独立新鲜上下文盲审**：正式终稿默认另开干净上下文盲审，无主观打分，每条 `Flat:` 必须附带 1–2 个沿用现有预算资产的可直接替换改法。
- **零隐式模板猜测 & 白熊隔离**：未显式点名模板时物理隔离 `templates/`；初稿起草前绝不加载去 AI 味黑名单。
- **零第三方依赖**：纯 Node.js 18+ 原生 ESM，无 `node_modules`，`skills/turbo-studio/` 目录可整包离线移植。

---

## 三、仓库目录结构

```text
turbo-studio/
  LICENSE                              # MIT 开源协议
  .gitattributes                       # 强制 LF 换行，防止 Windows 克隆漂移
  .gitignore
  package.json                         # "type": "module", engines >= 18, 零依赖
  README.md                            # 本手册
  DECISIONS.md                         # 品味与设计决策总账（含备选方案与取舍理由）
  .claude-plugin/
    plugin.json                        # Claude Code 插件清单
    marketplace.json                   # Claude Code 插件市场目录清单
  skills/
    turbo-studio/                      # 100% 自包含标准 Agent Skill 目录（分发与安装目标）
      SKILL.md                         # <= 300 行薄路由（单行触发式中文 description，保留显式触发）
      LICENSE                          # 随 Skill 整包携带的 MIT 协议
      references/
        workflow-shift-left.md         # 双入口左移流程、局部改稿、显式模板门与交付边界
        creative-elevation.md          # 苏格拉底利问、反 PPT 视觉母线、单点打透与巧译 AIGC
        craft-and-aigc-pitfalls.md     # 静态起幅 vs 动态增量、跨镜接缝、物理排雷与三遍自检
        de-ai-slop-zh-en.md            # 2026 中英去 AI 味实证与改前/改后/保留例三元组
        critic-rubric.md               # L3 独立新鲜上下文盲审指令与防平庸/反 PPT 标尺
        spec-schema.md                 # spec.json 封闭契约、L1/L2 规则 ID 与 CLI 速查
      scripts/
        turbo-studio.mjs               # 统一 CLI 入口（退出码 0/1/2）
        lib/
          hashes.mjs                   # Merkle 阶段指纹、stale 检测、cue 剥离、语速算术、lockHash
          schema.mjs                   # 零依赖封闭 Schema 校验器
          ingest.mjs                   # text / srt / csv / md-table / rows-json 摄取器（拒直读 .xlsx）
          lock.mjs                     # from_script 逐字硬锁、跨镜拼合、行号映射与时码核对
          review.mjs                   # L2 物理高危词、节奏连贯与中英高置信 AI 腔扫描
          validate.mjs                 # 统一串联 L1/L2、隐形字符、DAG、模板钩子与 ack 裁决
          render.mjs                   # 纯内存六视图导演制作手册渲染与 LF 零漂移校验
          template-loader.mjs          # 显式双路径 .mjs 模板加载器与同步纯 JSON 隔离边界
          workflow.mjs                 # 双入口骨架、盲审包与回执核验
          selftest.mjs                 # 确定性自证引擎
      templates/
        CONTRACT.md                    # 双向可编程模板契约与编写指南
        _example.mjs                   # 显式示范模板：9:16 原生纪实感单人出镜产品实拍讲解
  scripts/
    validate-package.mjs               # 静态包体检（frontmatter/W012/300行/大小写敏感断链/LF）
    sync-skill.mjs                     # 跨客户端原子安装/镜像同步脚本（支持 --target / --project / --check）
  tests/
    fixtures/                          # 7 套独立原创故事固件 + 1 套阻断态固件 + 5 份原始输入
    golden/                            # 7 份人工审阅黄金 Markdown 快照
    production.test.mjs
    ingest.test.mjs
    template.test.mjs
    package.test.mjs
    cli-render.test.mjs
```

---

## 四、双入口左移工作流

| 入口 | 适用场景 | 核心路径 |
| --- | --- | --- |
| **`from_scratch`** | 只有初步想法、产品卖点或命题 | Gate 1（1–2 轮苏格拉底利问定调、锁 `rejected_stock_solution` 与 `hero_moment`）→ Gate 2（先放飞再巧译 AIGC、锁 `asset_bible`）→ Gate 3（节拍/声画/图文分层；15–30s 短片可合并 Gate 2/3） |
| **`from_script`** | 已有定稿旁白、SRT、半成品脚本、MD 表、CSV 或 `.xlsx` | `ingest` 锁正文（`.xlsx` 先上游规范化为 CSV 或 `rows-json`）→ Gate 1（主动呈上 2–3 套反 PPT `visual_spine`）→ Gate 2（资产圣经与非机械跨镜映镜；擅改一字直报 `VERBATIM`，经用户同意后用 `stamp --refresh-lock --reason` 更新） |
| **局部改稿** | 已有 `spec.json`，需局部调整 | 默认 `edit_permission = "faithful"`；移动镜头保原 `shot_id`，删镜进 `retired_ids` 永不回收；上游修改自动标红下游 `stale` |

三路统一汇合后，进入 **Step 4 白熊隔离起草** → **Step 5 CLI 校验/盖章/单源渲染（自动修复上限 3 轮）** → **Step 6 L3 新鲜上下文盲审与导演取舍修订**。单个视频项目目录默认仅产出 `spec.json` 与 `spec.md`（可选留存 `critic-report.md`）。

---

## 五、CLI 子命令速查

所有命令均支持 `--json`（退出码 `0` 通过｜`1` 校验阻断或漂移｜`2` 参数/I/O/JSON/契约错误），写盘全部采用同级临时文件 + 原子 `renameSync`，并禁止输出覆盖输入：

```bash
# 新项目二选一，可将 script.csv 换成已生成的 locked.json
node skills/turbo-studio/scripts/turbo-studio.mjs init --title 夜班 --duration 30 [--shot-sec 5] --mode dramatic --out spec.json
node skills/turbo-studio/scripts/turbo-studio.mjs init --from script.csv --out spec.json

# 1. 校验 spec.json（L1 / L2 / 锁稿 / 模板 / ack）
node skills/turbo-studio/scripts/turbo-studio.mjs validate path/to/spec.json [--json]

# 2. 渲染六视图导演制作手册 spec.md，或校验磁盘文件零漂移
node skills/turbo-studio/scripts/turbo-studio.mjs render path/to/spec.json --out path/to/spec.md [--json]
node skills/turbo-studio/scripts/turbo-studio.mjs render path/to/spec.json --out path/to/spec.md --check [--json]

# 3. 写入阶段指纹，或经用户同意后刷新锁稿基线
node skills/turbo-studio/scripts/turbo-studio.mjs stamp path/to/spec.json [--migrate-acks] [--phase concept|assets|shots] [--json]
node skills/turbo-studio/scripts/turbo-studio.mjs stamp path/to/spec.json --refresh-lock --reason "用户确认改词说明" [--json]

# 4. 零依赖摄取纯文本 / SRT / CSV / Markdown 表格 / 预提取行 JSON（拒直读 .xlsx）
node skills/turbo-studio/scripts/turbo-studio.mjs ingest script.csv --format auto --out locked.json [--json]

# 5. 显式模板检视与编译（仅用户显式点名时使用）
node skills/turbo-studio/scripts/turbo-studio.mjs template inspect --template _example [--json]
node skills/turbo-studio/scripts/turbo-studio.mjs template compile --template _example --params '{"duration":30,"platform":"douyin","language":"zh"}' [--json]

# 6. 仅将 packet.json 交给独立上下文
node skills/turbo-studio/scripts/turbo-studio.mjs critic pack spec.json --brief brief.txt --out packet.json
node skills/turbo-studio/scripts/turbo-studio.mjs critic check packet.json critic-report.md

# 7. 引擎内置确定性自证
node skills/turbo-studio/scripts/turbo-studio.mjs selftest [--json]
```

初始化会保留待填的 `TODO`，交付前必须消除。旧稿在调整镜序前先运行 `stamp spec.json --migrate-acks`。仅源行时长默认作参考，确需硬锁可在 `locked_source` 设 `duration_policy: "strict"`。真实时码始终硬锁。完整参数及迁移边界见[数据契约](skills/turbo-studio/references/spec-schema.md)。人物对手戏、喜剧与中片分章示例见[创意手册](skills/turbo-studio/references/creative-elevation.md)。

---

## 六、双向可编程模板（零编译纯 `.mjs`）

- **显式调用与物理隔离**：未点名模板绝不扫描或加载 `templates/`。仅接受内置模板名（`^[A-Za-z0-9_-]+$`）或显式本地 `.mjs` 路径（绝对路径或含路径分隔符的相对路径，拒绝远程 URL 与裸文件名）。加载外部 `.mjs` 前必须由用户审阅代码确认信任。
- **同步纯函数隔离**：模板导出 `meta`、`paramsSchema`、同步纯函数 `compile(params)` 与 `validate(spec, compiled)`，以及可选 `renderSection(spec, compiled)`；入参与出参均经 `structuredClone` 与纯 JSON 校验隔离，模板只能叠加检查，不能关闭核心 L1 底线或改写 `spec`。
- **内置示范模板 `_example`**：9:16「原生纪实感单人出镜产品实拍讲解」（支持 15–900s、`douyin | xiaohongshu | reels | shorts`、`zh | en | bilingual`），内置第三人称画外手持手机他拍锁、平台安全边距预设、11 条 `EX_*` 硬门、3 条 `EX_*` 软门及自动本地化的实拍执行规范区块。完整编写规范见 [`skills/turbo-studio/templates/CONTRACT.md`](skills/turbo-studio/templates/CONTRACT.md)。

---

## 七、开发验证与多端同步脚本

要求 **Node.js >= 18**，无需执行 `npm install`（零外部依赖）：

```bash
# 运行全部 5 套 node:test 自动化测试（摄取、模板、打包同步、插件清单、CLI 与黄金快照）
npm test

# 运行核心引擎确定性自证（覆盖全部 L1/L2/锁稿/摄取/漂移与 _example 钩子）
npm run selftest

# 静态体检 skills/turbo-studio/ 包（frontmatter、W012、SKILL.md <= 300 行、大小写敏感相对链接、LF）
npm run check-pkg

# 查看全部内置客户端安装预设
npm run install:list

# 原子同步 skills/turbo-studio/ 至默认本地 Skill 目录（支持 --target / --project / --dest / --no-backup / --json）
npm run sync

# 检查目标副本与源仓 skills/turbo-studio/ 是否零漂移
npm run sync:check
```

---

## 八、诚实核验边界

`turbo-studio` 在纯文本制作方案阶段仅对确定性可验证的结构、算术、锁稿、引用、高危词与渲染零漂移负责；**绝不宣称已审核成片审美、商业主张真伪、下游视频真实物理运动、跨镜视觉一致性、字幕实际字号裁切或真实配音口型**。每一份由 CLI 渲染的 `spec.md` 均在页脚显式附带「本脚本未检查的内容 / What this script did NOT check」声明。

---

## 九、开源协议

本项目基于 [MIT License](LICENSE) 开源；独立分发的 Skill 目录内亦随附完整协议副本 [`skills/turbo-studio/LICENSE`](skills/turbo-studio/LICENSE)。
