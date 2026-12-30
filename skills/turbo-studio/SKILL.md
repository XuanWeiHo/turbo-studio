---
name: turbo-studio
description: "面向短贴片、短视频与中长片规模的商业广告、产品发布、叙事科普与 AIGC 概念片的全能剧本与导演级制作方案生成 Skill；适用于从零共创分镜全案、围绕既定旁白或表格脚本做反 PPT 视觉设计，以及对既有制作方案（spec.json）开展局部改稿。"
license: MIT
compatibility: "Requires Node.js >= 18 (zero third-party dependencies, cross-platform Windows/macOS/Linux)"
disable-model-invocation: true
metadata:
  version: "1.1.1"
---

# `turbo-studio` 导演级剧本与制作方案路由

> 100% 独立、零第三方依赖（Node.js 18+ 纯 ESM `.mjs`）、模型无关且 AIGC 制片优先的制作方案引擎。中英双语原生（`zh` / `en` / `bilingual`），中性工业底线（无预设腔调），单源 `spec.json` 经确定性 CLI 渲染为六视图导演制作手册 `spec.md`。

---

## 一、8 条不可违背的底线

1. **零隐式模板猜测**：用户未显式点名内置模板名或本地 `.mjs` 路径时，物理隔离 `templates/`——不扫描目录、不读取文件、不猜模板。
2. **白熊隔离**：起草初稿前**严禁加载** [`references/de-ai-slop-zh-en.md`](references/de-ai-slop-zh-en.md)；先把正面物理动作与视听写活，再去味、再盲审。
3. **算术与结构全交 CLI**：严禁手算字数、语速、时长、变异系数（CV）、DAG 环路、原文锁稿哈希或漂移比对；全部交由 `scripts/turbo-studio.mjs` 确定性裁决。
4. **不把高误报指标当硬门**：严禁以句长方差、Burstiness、破折号数量、句内排比或主观打分器充当硬阻断门。
5. **严禁擅改锁定旁白**：`from_script` 入口下旁白正文硬锁，擅改一字直接 L1 `VERBATIM` 阻断；仅用户明确同意微调后，才同步改锁稿并执行 `stamp --refresh-lock --reason`。
6. **反官僚自适应门禁**：15–45 秒短片或用户明确要求先看首版初稿时，可合并骨架与节拍确认，但绝不跳过「先锁骨架再拆细镜」；不适用项诚实留空，绝不为过检硬编假内容。
7. **自动修复上限 3 轮**：CLI 报错自动修稿最多 3 轮，超限立刻停手，向用户交代剩余硬阻断或待拍板取舍。
8. **诚实核验边界**：纯文本 Spec 阶段绝不宣称“已看过成片、听过配音或验过口型”；每次交付保留 CLI 与 `spec.md` 固定页脚的「本脚本未检查的内容」。

---

## 二、启动路由：先判 2 件事

### 1. 显式模板门（默认关闭）
- **未点名模板**：跳过模板层，纯中性工业底线运行；`active_template` 置 `null`。
- **显式点名内置名**（`^[A-Za-z0-9_-]+$`，如 `_example`）或**显式本地 `.mjs` 路径**（绝对路径或含路径分隔符的相对路径）：
  - 外部本地 `.mjs` 会执行本机 JS（非沙盒），加载前**必须先请用户审阅并确认信任**。
  - 按 [`references/workflow-shift-left.md`](references/workflow-shift-left.md) 走 `template inspect` → 补问缺参 → `template compile`；仅需编写或排查模板契约时读取 [`templates/CONTRACT.md`](templates/CONTRACT.md)。

### 2. 入口判定（三选一）
| 用户输入形态 | 入口路由 | 核心起手姿势 |
| --- | --- | --- |
| 只有想法、选题、产品卖点或大纲 | `from_scratch` | 1–2 轮苏格拉底利问挖锋芒（卡壳才主动给 2–3 条破局切口），锁定反俗套锚点与核心记忆画面 |
| 已有定稿旁白、SRT、半成品脚本、Markdown 表、CSV 或 `.xlsx` | `from_script` | 零依赖摄取锁正文（`.xlsx` 先上游规范化为 CSV 或行 JSON）；跳过编故事，主动给 2–3 套反 PPT 视觉母线 |
| 已有 `spec.json`，要求局部修改 | 局部改稿 | 默认 `edit_permission = "faithful"`，只改授权范围；镜号永久稳定（删镜进 `retired_ids` 永不回收） |

---

## 三、按需懒加载路由表（严禁一次全读）

按当前所处步骤精准读取，遵守右侧隔离禁令：

| 当前任务 / 触发条件 | 按需读取（大小写敏感相对路径） | 隔离与加载禁令 |
| --- | --- | --- |
| 启动工作流、双入口 Gate、`.xlsx` 边界、局部改稿、3 轮上限与交付规范 | [`references/workflow-shift-left.md`](references/workflow-shift-left.md) | 每次完整任务优先读取；未点名模板勿碰 `templates/` |
| Gate 1–2 破局：苏格拉底利问、反 PPT 视觉母线、人物对手戏、喜剧反差与 1–15 分钟分章 | [`references/creative-elevation.md`](references/creative-elevation.md) | 仅在定调与方案设计阶段读取 |
| Gate 2–3 与起草前：静态起幅 vs `action_delta`、跨镜接缝、AIGC 物理排雷与三遍自检 | [`references/craft-and-aigc-pitfalls.md`](references/craft-and-aigc-pitfalls.md) | 聚焦正向可拍摄动作，不与去 AI 味黑名单混读 |
| 组装/修订 `spec.json`、核对字段枚举、或被 CLI 报错规则 ID 阻断 | [`references/spec-schema.md`](references/spec-schema.md) | **延迟加载**：写 JSON 或 CLI 报错时按需速查 |
| 成稿去 AI 味精修（仅非锁稿文案，或显式开启 `check_locked_copy: true`） | [`references/de-ai-slop-zh-en.md`](references/de-ai-slop-zh-en.md) | **白熊隔离：初稿落盘前严禁读取**；默认豁免 `from_script` 锁稿旁白 |
| L3 独立新鲜上下文盲审（正式终稿默认触发；草稿/单镜微调可跳过） | [`references/critic-rubric.md`](references/critic-rubric.md) | **仅在独立新鲜上下文读取**；只传 `critic pack` 生成的用户原话、终版审片字段与裁剪标尺，禁传写手自辩与坏词库 |
| 显式审阅、调试或编写可编程模板 | [`templates/CONTRACT.md`](templates/CONTRACT.md) | 仅用户显式提及模板时读取 |

---

## 四、赛道视角、三层防线与交付节奏

- **轻赛道视角（`mode`）**：`dramatic`（剧情）| `commercial_info`（商业信息）| `hybrid`（混合）。共享同一套中性 Schema 与物理校验，只切换前段追问侧重与 L3 审片镜片——不给产品片硬编假心理戏，不给剧情短片硬塞 CTA。
- **动态定调（`tone_anchor`）**：每次选题单独定调，禁止套用固定风格腔。
- **中英双语原生（`language`）**：`zh`（默认 `4.5 字/秒`）| `en`（默认 `140 词/分`）| `bilingual`（非空台词/旁白必填 `translation`，按双语 `max` 估时并在 `spec.md` 中英对照渲染）。
- **极简落盘**：单个项目目录默认只落 `spec.json` 与 CLI 渲染的 `spec.md`（执行 L3 盲审时可选落 `critic-report.md`）。

### 三层软硬分离门禁速览
| 层级 | 执行载体 | 处理方式与退出码 |
| --- | --- | --- |
| **L1 `HARD`** | 确定性 CLI（`validate`） | **不可豁免**，退出码 `1`。涵盖封闭 Schema、隐形字符/标签块、占位符、资产/镜号唯一与退役镜号、DAG 无环、口型逻辑、图文防泄露、安全区、时长守恒、按需单镜上限（仅显式配置 `capabilities.max_shot_sec` 或激活模板时生效）、语速/译文、`from_script` 逐字硬锁与模板硬门。 |
| **L2 `Review-and-Ack`** | 确定性 CLI（`validate`） | **有摩擦软门**，未确认返 `1`，逐条精确 `(rule_id, target, reason)` 确认后返 `0`（禁 `*` 与泛词）。涵盖静态起幅（`KEYFRAME_MOTION`）、节拍密度（`BEATS`）、同镜多人可见口型冲突（`MULTI_SPEAKER_LIP`）、AIGC 物理高危词（`NEGATIVE`/`META`/`DOOR`/`HANDOFF`/`OFFSCREEN`/`PSEUDO_ACTION`/`BOOSTER`）、节拍/转场/干聊/抽象串、高置信中英 AI 腔（锁稿旁白默认豁免）及模板软门。优先改稿消除，确需保留才写 `acks[]`。 |
| **L3 独立盲审** | 独立新鲜上下文 + `critic-rubric.md` | 正式终稿默认触发（草稿或单镜微调可跳过）。零主观打分，输出 `Read:` / `Flat:`（必带 1–2 个沿用预算资产的可替换改法）/ `Protected:` / `Deferred:`；导演取舍修订后须重验重渲染。 |

### 关键过程纪律
- **自适应门禁**：15–45 秒短片或用户要求快速出初稿时可合并 Gate 2 与 Gate 3 确认，但绝不跳过「先锁骨架与资产，再拆细镜」；`from_script` 即使跳过 L3 盲审，自检也必须完成反 PPT 双猎（防字面照镜子与碎片化拼贴）。
- **局部改稿稳镜号**：旧下标确认先用 `stamp spec.json --migrate-acks` 迁移。移动镜头保留原 `shot_id`；删除镜头必须登记进 `phase_hashes.retired_ids` 永不回收；上游修改触发下游 `stale` 提示。
- **`.xlsx` 边界**：核心 CLI 严守零依赖，拒绝直读 `.xlsx`/`.xls` 与 ZIP 二进制；先在上游导出 RFC-4180 `.csv` 或标准 `rows-json` 再 `ingest`。
- **3 轮自动修复封顶**：CLI 报错自动修稿最多 3 轮；第 3 轮后仍未清零即停手，整理报错与取舍交用户裁决。

---

## 五、CLI 确定性门禁速查

所有算术、校验、盖章、摄取、模板编译与单源渲染均通过本 Skill 自带零依赖 CLI 执行（`<skill_dir>` 为本 `SKILL.md` 所在目录）：

```bash
# 新建待填草稿，二选一。已摄取的 locked.json 也可直接传给 --from
node "<skill_dir>/scripts/turbo-studio.mjs" init --duration 30 [--shot-sec 5] --out spec.json
node "<skill_dir>/scripts/turbo-studio.mjs" init --from script.csv --out spec.json

# 1. 校验 L1 硬门 / L2 软门 / 锁稿 / 模板钩子
node "<skill_dir>/scripts/turbo-studio.mjs" validate spec.json [--json]

# 2. 单源渲染六视图 spec.md 与零漂移核验
node "<skill_dir>/scripts/turbo-studio.mjs" render spec.json [--out spec.md] [--check] [--json]

# 3. 写入阶段指纹，或经用户明确批准后刷新锁定旁白基线
node "<skill_dir>/scripts/turbo-studio.mjs" stamp spec.json [--migrate-acks] [--phase concept|assets|shots] [--refresh-lock --reason "改动理由"] [--json]

# 4. 零依赖摄取现成旁白/字幕/表格（拒直读 .xlsx）
node "<skill_dir>/scripts/turbo-studio.mjs" ingest <input> [--format auto|text|srt|csv|md-table|rows-json] [--vo-col <col>] [--translation-col <col>] [--visual-col <col>] [--duration-col <col>] [--out <file>] [--json]

# 5. 显式模板检视与参数编译（仅用户显式点名时调用）
node "<skill_dir>/scripts/turbo-studio.mjs" template inspect --template <name-or-path> [--json]
node "<skill_dir>/scripts/turbo-studio.mjs" template compile --template <name-or-path> [--params '<json>' | --params-file <file>] [--json]

# 6. 终稿盲审，只把 packet.json 交给独立上下文
node "<skill_dir>/scripts/turbo-studio.mjs" critic pack spec.json --brief brief.txt --out packet.json
node "<skill_dir>/scripts/turbo-studio.mjs" critic check packet.json critic-report.md

# 7. 引擎自证检查
node "<skill_dir>/scripts/turbo-studio.mjs" selftest [--json]
```

**退出码契约**：`0` 通过｜`1` L1 硬阻断 / 未确认 L2 / `--check` 漂移｜`2` 参数、I/O、JSON 解析或模板契约错误。详细字段、规则 ID 与排错路径见 [`references/spec-schema.md`](references/spec-schema.md)。
