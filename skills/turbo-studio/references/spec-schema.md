# `spec.json` 数据契约、规则 ID 与 CLI 接口速查

> 本文档按需延迟加载：仅在编写/修复 `spec.json`、定位 CLI 报错规则 ID、编写精确 `acks[]` 路径或对接 `--json` 自动化输出时查阅。工作流规则见 [`workflow-shift-left.md`](workflow-shift-left.md)，模板契约见 [`../templates/CONTRACT.md`](../templates/CONTRACT.md)。

---

## 一、`spec.json` 封闭 Schema（`schema_version: "1.0"`）

核心 Schema 采用**封闭对象校验**：除下表声明的字段外，顶层及嵌套子对象均**严禁出现未知键**（`SCHEMA` 硬阻断）。键名统一英文，字段内容按 `language` 输出。

### 1. 顶层必填字段（15 项）

| 字段 | 类型 / 枚举 | 约束说明 |
| --- | --- | --- |
| `schema_version` | `"1.0"` | 固定版本字面量 |
| `title` | `string` | 非空项目标题 |
| `entry_mode` | `"from_scratch" \| "from_script"` | 入口模式，决定条件必填项与原文锁规则 |
| `mode` | `"dramatic" \| "commercial_info" \| "hybrid"` | 轻赛道视角开关（不改变核心物理校验） |
| `language` | `"zh" \| "en" \| "bilingual"` | 决定语速算术、去 AI 味规则及 `translation` 必填性 |
| `tone_anchor` | `string` | 非空，单次选题的动态定调锚点 |
| `target_duration_sec` | `number` | 严格大于 `0`；须等于各镜 `duration_sec` 之和（容差 `1e-6`） |
| `aspect_ratio` | `string` | 匹配 `^\d+(?:\.\d+)?:\d+(?:\.\d+)?$`（如 `"16:9"`、`"9:16"`、`"2.39:1"`） |
| `edit_permission` | `"faithful" \| "visual" \| "pacing" \| "story" \| "rewrite"` | 局部改稿权限，默认 `"faithful"` |
| `rejected_stock_solution` | `string` | 非空，明确封杀的最俗默认解（防滑坡锚点） |
| `phase_hashes` | `PhaseHashes` | 阶段指纹与退役镜号对象（见下表） |
| `decision_log` | `DecisionLogEntry[]` | 关键创作、模板与刷新锁稿的审计日志数组 |
| `acks` | `AckEntry[]` | 逐条确认的 L2 风险项数组 |
| `asset_bible` | `AssetBible` | `{ characters, locations, props }` 资产圣经 |
| `shots` | `Shot[]` | 非空分镜数组（`length >= 1`） |

### 2. 顶层条件必填与按需可选字段

| 字段 | 类型 | 条件与约束 |
| --- | --- | --- |
| `hero_moment` | `string \| null` | `from_scratch` **必填非空字符串**；`from_script` 可选 `string \| null` |
| `visual_spine` | `string \| null` | `from_script` **必填非空字符串**；`from_scratch` 可选 `string \| null` |
| `locked_source` | `LockedSource` | `from_script` **必填对象**；`from_scratch` **严禁出现（必须缺省）** |
| `hook_variants` | `HookVariant[]` | 可选；每项 `{ id, label, opening_visual, opening_line, translation?, target_hook_sec? }`，`id` 须唯一 |
| `active_template` | `null \| { ref, params }` | 可选；`ref` 为内置名或显式本地 `.mjs` 路径（相对 `spec.json` 所在目录），`params` 仅允许 `string \| number \| boolean` 值 |
| `template_data` | `null \| Record<string, unknown>` | 可选；存放激活模板声明的 `required_fields` 与扩展数据（全树同样受隐形字符与占位符扫描） |
| `safe_zones` | `null \| { top, right, bottom, left }` | 可选；每项须为 `[0, 1)` 数值，且 `left + right < 1`、`top + bottom < 1` |
| `capabilities` | `null \| Capabilities` | 可选；按目标生成管线解耦配置能力包络与声轨模式（省略或 `null` 时核心不设写死单镜硬顶，详见下文） |

### 3. 核心嵌套对象契约

#### `capabilities`（可选管线能力包络，零模型绑定）
```json
{
  "max_shot_sec": 30,
  "warn_shot_sec": 20,
  "min_beat_sec": 2,
  "zh_cps": 4.5,
  "en_wpm": 140,
  "audio_mode": "native | post | hybrid | null"
}
```
- 6 个子键全部可选（封闭对象，禁止未知键）；数值键须为严格大于 `0` 的有限数或 `null`，且同时提供 `max_shot_sec` 与 `warn_shot_sec` 时须满足 `warn_shot_sec <= max_shot_sec`。
- **与激活模板 `thresholds` 的最严交集合并**：同时存在时，`max_shot_sec`、`warn_shot_sec`、`zh_cps`、`en_wpm` 取 `Math.min`（不得放宽模板上限），`min_beat_sec` 取 `Math.max`。仅当 `capabilities` 非 `null` 时纳入 `concept` 阶段哈希，存量无该字段稿件保持既有指纹不变。

#### `phase_hashes`（Merkle 链式 SHA-256 指纹）
```json
{
  "concept": "<64-char sha256 hex> | null",
  "assets": "<64-char sha256 hex> | null",
  "shots": "<64-char sha256 hex> | null",
  "retired_ids": ["S04"]
}
```
- `assets` 指纹包含 `concept` 指纹，`shots` 指纹包含 `assets` 指纹；上游字段修改会导致下游阶段自动标红 `stale`。
- `retired_ids` 记录已删除的永久退役镜号，不得在 `shots[].shot_id` 中复用。

#### `decision_log[]` 与 `acks[]`
- `DecisionLogEntry`：`{ timestamp: string, phase: "concept"|"assets"|"shots"|"lock"|"review"|"template"|"general", decision: string, reason: string }`
- `AckEntry`：`{ rule_id: string, target: string, reason: string }`
  - 必须与当次活跃的 L2 `reviewRequired` 中的 `(rule_id, target)` 精确匹配；禁止重复、禁止悬空未匹配项、禁止 `*`、泛词（`all` / `any` / `everything` / `ignore` / `skip` / `pass` / `ok` / `none` / `全部` / `所有` / `全局` / `略过` / `忽略` / `跳过` / `无` 等）或少于 4 个有效字符的敷衍理由。

#### `locked_source`（仅 `from_script`）
```json
{
  "format": "text | srt | csv | md-table | rows-json",
  "source_file": "optional string | null",
  "baseline_hash": "<64-char sha256 hex>",
  "check_locked_copy": false,
  "duration_policy": "reference",
  "rows": [
    {
      "row_id": "R01",
      "text": "源旁白正文",
      "visual_note": "可选原表画面备注 | null",
      "start_sec": 0,
      "end_sec": 4.2,
      "duration_sec": 4.2,
      "translation": "可选译文 | null"
    }
  ]
}
```
- `rows[].row_id` 必须唯一；`start_sec` / `end_sec` 须成对出现，且为**全局时间轴秒数**。
- `lockHash` 按行序纳入 row_id、text、start_sec、end_sec、duration_sec（缺失时间按 null）及非空 translation。画面备注、文件名、审查开关、时长策略不进基线。旧无译文哈希保持兼容。原有含译文的旧哈希可继续读，报 `LEGACY_LOCK`，请先对照原件，经用户确认用 `stamp --refresh-lock --reason "核对源译文"` 升级。历史哈希无法证明此前译文未改。
- 可选 `duration_policy` 为 `reference`（默认）或 `strict`。前者允许参考时长上下浮动半秒，超出只提示，后者按 1e-6 秒核验。按映射连通组求和，混有真实时码或未定时行时已有时长合计仅作下限。真实时码始终检查覆盖与旁白窗口。两种策略都不能改写源行或绕过 TOTAL、TIMELINE、VO_TIME。
- CSV / Markdown 表识别“口播定稿、中文口播、画面参考、预计时长”等列名。显式选列优先，未映射的非空列以 warnings 报列名与序号，请检查后必要时用选列参数重跑。时长列的 `3-5s` 取 4 秒，`约5秒` 取 5 秒，均回显原值。时码列的范围、成对 start/end、时长列内带时钟或箭头的区间均按全局时码解释。表中参考时长与真实窗口冲突时提示并以时码为准。规范 rows-json 的数值时长仍须与窗口一致。隐形字符按去 BOM、归一换行后的行号和 Unicode 码点列号定位，均从 1 起。

#### `asset_bible` 与 `AssetItem`
- 结构：`{ characters: AssetItem[], locations: AssetItem[], props: AssetItem[] }`
- `AssetItem`：
  - `id`: `string`（跨三类资产全局唯一）
  - `name`?: `string`（可选展示名）
  - `invariants`: `string[]`（必填，至少 1 条不可漂移视觉不变量）
  - `state_timeline`: `Array<{ at: string, state: string }>`（随进程演化的状态节点，可为空数组 `[]`）
  - `voice_id`: `string | null`（固定声线标识，无声资产填 `null`）
  - `reference_authority`: `Record<string, string>`（每个参照维度严格为**单个非空字符串**主参，拒绝数组）

#### `shots[]`（`Shot`）
| 分组 | 字段 | 类型与约束 |
| --- | --- | --- |
| 核心必填 | `shot_id` | `string`，全局唯一且不在 `phase_hashes.retired_ids` 中 |
| 核心必填 | `duration_sec` | `number > 0` |
| 核心必填 | `shot_intent` | `string`，非空单镜意图 |
| 核心必填 | `in_frame_assets` | `string[]`，无重复且全部已在 `asset_bible` 声明 |
| 核心必填 | `keyframe_spec` | `string`，纯视觉静态起幅描述（禁止混入 `overlays` 文字） |
| 核心必填 | `motion_spec` | `{ action_delta: string, camera_move: string, action_beats: int >= 0, entry_state: string, end_state: string, continuation_mode: string }` |
| 核心必填 | `dialogue` | `Array<{ speaker: string, text: string, is_off_frame: boolean, mouth_visible: boolean, delivery_cues: string, translation?: string \| null, start_sec?: number, end_sec?: number }>` |
| 核心必填 | `voiceover` | `null \| { text: string, start_sec?: number, end_sec?: number, source_row_ids?: string[], translation?: string \| null }` |
| 核心必填 | `sfx_ambience` | `string` |
| 核心必填 | `music_cue` | `string` |
| 核心必填 | `overlays` | `Array<{ text: string, x?: number, y?: number, translation?: string \| null }>` |
| 渐进可选 | `start_sec`、`end_sec` | 成对出现的全局时间轴秒数，须与前序累计时长精确连续 |
| 渐进可选 | `source_row_ids` | `string[]`（`from_script` 有声镜必填，有序连续覆盖全部源行含无声行；纯静默片头/间隙/片尾镜可留空 `[]`） |
| 渐进可选 | `parent` | `string \| null`（父镜 `shot_id`，关键帧演化链须无环） |
| 渐进可选 | `head_handle_sec`、`tail_handle_sec` | `number >= 0`，计入单镜生成总长 |
| 渐进可选 | `staging` | `string \| null`（纯视觉调度说明，禁止混入 `overlays` 文字） |
| 渐进可选 | `qa_watch` | `string \| null`（本镜重点核验项） |
| 渐进可选 | `motif` | `string \| null`（显式母题标识，用于豁免 `MONOTONY` / `TRANSITION`） |
| 渐进可选 | `source_provenance` | `"source_fact" \| "agent_authored"` |

> **全局时间轴统一约定**：`shots[].start_sec/end_sec`、`voiceover.start_sec/end_sec` 与 `locked_source.rows[].start_sec/end_sec` 一律使用**全局时间轴秒数** `[0, target_duration_sec]`；且 `voiceover.start_sec..end_sec` 必须落在所属镜头的累计区间 `[cumStart, cumEnd]` 之内。

---

## 二、L1 `HARD` 硬阻断规则速查（退出码 `1`，不可豁免）

| 规则 ID | 判定逻辑 | 典型修复动作 |
| --- | --- | --- |
| `SCHEMA` | 封闭结构校验失败（缺必填项、类型/枚举错、未知键、`from_scratch` 含 `locked_source` 或缺 `hero_moment`、`from_script` 缺 `visual_spine`/`locked_source`、`reference_authority` 非单字符串） | 核对上表补齐/删去多余键，把多主参合并为单主参 |
| `INVISIBLE` | 全树字符串值与对象键名（含 `template_data`）检测到 18 种隐形 Unicode（`00AD, 034F, 061C, 180E, 200B–200F, 202A–202E, 2060–2062, FEFF`）或标签块（`E0000–E007F`）；绝不静默清洗 | 定位并手工删除非法隐形字符 |
| `PLACEHOLDER` | 检测到未解决占位符：`TODO` / `TBD` / `todo:` / 连续 3 个及以上下划线 `___` / `待补` | 补全真实内容后再验 |
| `ASSET_ID` | `asset_bible` 跨角色/场景/道具存在重复 `id` | 重命名为全局唯一资产 ID |
| `ASSET_REF` | `shots[].in_frame_assets` 存在重复项或引用了未声明资产 | 去重并在 `asset_bible` 补齐声明 |
| `SHOT_ID` | `shots[].shot_id` 重复，或复用了 `phase_hashes.retired_ids` 中的已退役镜号 | 改用全新未使用镜号 |
| `SPEAKER` | `dialogue[].speaker` 非已声明角色，或 `is_off_frame: false` 时未出现在本镜 `in_frame_assets` 中 | 补声明角色，或同步加入 `in_frame_assets` / 标为 `is_off_frame: true` |
| `LIP` | `dialogue[]` 中同时出现 `is_off_frame: true` 与 `mouth_visible: true` | 画外音必须置 `mouth_visible: false` |
| `PARENT` | `shots[].parent` 指向不存在的 `shot_id`，或关键帧父子链存在环路 | 修正父镜 ID，确保演化链为无环 DAG |
| `OVERLAY_LEAK` | `overlays[].text` / `.translation` 泄露进同镜 6 个纯视觉字段（纯拉丁/数字词按词边界匹配；单字符仅在带引号或显式排字词时拦截；已声明的画内实体资产名称在不带引号与显式排字指令时豁免误报） | 将画面文字与排字指令从纯视觉字段删干净，只保留在 `overlays` |
| `SAFE_ZONE` | 有效边距不满足 `left+right < 1` / `top+bottom < 1`（项目与模板同时配置时取四边 `Math.max` 最严交集）；或启用安全区后某条 `overlays` 缺少数值 `x, y` 或坐标落在有效安全区外 | 修正边距并补全落在 `[left, 1-right]`、`[top, 1-bottom]` 内的 `x, y` |
| `TOTAL` | 各镜 `duration_sec` 之和与 `target_duration_sec` 偏差超过 `1e-6` | 调整镜长或 `target_duration_sec` 使总时长严格守恒 |
| `TIMELINE` | `shots[].start_sec`/`end_sec` 或 `dialogue[].start_sec`/`end_sec` 未成对、倒置或越出累计时间轴/所属镜头区间 | 补齐成对时间或省略让系统自动累计 |
| `SHOT_CAP` | 显式配置了 `max_shot_sec`（来自 `capabilities.max_shot_sec` 或激活模板 `thresholds.max_shot_sec`）时，`duration_sec + head_handle_sec + tail_handle_sec > max_shot_sec`（未配置时默认 `null` 不设硬顶） | 按目标管线上限拆镜或缩减手柄余量 |
| `VO_TIME` | `voiceover.start_sec`/`end_sec` 未成对，或越出本镜全局区间 `[cumStart, cumEnd]` | 修正旁白起止时间至本镜窗口内 |
| `TRANSLATION` | `language === "bilingual"` 时，非空 `dialogue` / `voiceover` 缺少非空 `translation` | 补齐对应中/英文译文 |
| `SPEECH` | 新写对白、非锁稿旁白或同镜对白+旁白合计按 `max(主轨, 译文轨)` 估时超出可用窗口（剥离白名单舞台 cue 后累加计算：`汉字数 ÷ zh_cps` + `拉丁/数字词元 × 60 / en_wpm`，默认 `4.5` / `140`） | 精简台词或拉长镜长（注：`from_script` 锁稿旁白或含锁稿旁白的合计超时不报 `SPEECH`，自动降级为 `PACE` 轻建议） |
| `BASELINE` | `from_script` 下 `lockHash(locked_source)` 与 `locked_source.baseline_hash` 不一致 | 若经用户同意改稿，运行 `stamp --refresh-lock --reason "..."`；否则恢复原文 |
| `ROW_MAP` | `from_script` 下分镜 `source_row_ids` 缺失、引用未知行、重复、乱序、不连续或遗漏源行（含无声行）；或 `voiceover.source_row_ids` 非所属镜头 `source_row_ids` 的有序子集 | 按源表顺序连续完整覆盖全部 `row_id`（允许 1 拆多、多合一与边界承接） |
| `VERBATIM` | 按有声行组拼接主文与 bilingual 非空源译文。忽略白名单舞台 cue 和排版空白，保留拉丁词界、大小写、数字与标点。仅在内部行或镜头切口容许停顿标点增删或替换，末尾仍逐字锁定 | 部分缺译时将缺译行单独映镜补译，切勿在词中拆镜 |
| `SOURCE_TIME` | 映射镜头未覆盖真实起止时码、旁白时窗冲突或 strict 时长不符 | 先核源时码再调整镜长和映射 |
| `ACK` | `acks[]` 存在未匹配当前活跃 L2 的项、重复项、`rule_id`/`target` 含 `*` 通配符，或 `rule_id`/`target`/`reason` 为泛词（`all/any/everything/ignore/全部/所有/全局/略过/忽略`） | 删除无效项，为每条真实 L2 写明精确 `(rule_id, target, reason)` |
| `TEMPLATE_FIELD` / `TEMPLATE_PARAM` | 激活模板声明的 `required_fields` 在 `template_data` 中缺失、为 `null` 或空字符串；或 `active_template.params` 缺失/越界（`_example` 映射为 `EX_PARAMS`） | 按模板契约修正 `active_template.params` 并补齐 `template_data` |
| 模板自定义 `HARD` | 激活模板 `validate()` 返回的 `hardErrors`（如 `_example` 的 `EX_*` 硬门） | 按模板契约修复，详见 [`../templates/CONTRACT.md`](../templates/CONTRACT.md) |

---

## 三、L2 `Review-and-Ack` 软门禁与精确 `target` 路径表

未确认任意 L2 项时，`validate` 返回退出码 `1`；优先改稿消除，确需保留则在 `acks[]` 中按**下表精确 `target` 路径**逐条写明具体理由，确认后返回退出码 `0`。

报告的 `target` 直接复制到 ack。视觉命中按同一规则与镜号合并，`paths` 保存当前所有精确数组路径，文本仍区分字段。以下 ID 指 `shot_id`，编码 %、/、* 为 %25、%2F、%2A。旧下标确认仍按原路径匹配，须覆盖全部命中。插删调序前在原版运行 `stamp spec.json --migrate-acks`，校验通过后合并理由并写回稳定目标。已变更顺序的旧稿无法凭下标推断原镜号，需对照旧版。禁混用新旧目标确认同一项。

| 类别 | 规则 ID | 触发条件与防误报设计 | `acks[].target` 精确路径格式 |
| --- | --- | --- | --- |
| AIGC 物理、节拍与空间高危（视觉类按同镜同规则合并为 `shot:ID`，`paths` 保留全部精确字段路径） | `NEGATIVE` | 视觉负向运动/人物/光线指令（`no/without/avoid/don't/never + zoom/pan/cut/movement/camera/shake/blur/people/light/motion`、`不要/禁止/避免/不得 + 推拉/摇移/运镜/切镜/抖动/模糊/人物/灯光/运动/动作`）；**前置豁免防幽灵字幕与素面无标卫生锁**（`no subtitles/captions/on-screen text/watermarks`、`without logos/branding`、`无字幕/无花字/无水印/无外露标志`） | `shot:ID`（如 `shot:S01`） |
| | `META` | 构图元描述词（`composition`/`axis`/`构图`/`画框`/`轴线` 及排除物理复合词 `door/window/picture/bed/bike/bicycle/glass/eyeglass/photo/steel/wood/metal/wire/in/off/on + frame` 后的裸 `frame`） | `shot:ID` |
| | `DOOR` | 穿门/穿门洞动作（`穿过/穿越/走过/推开...走进...门`、`through/across ... door(way)`） | `shot:ID` |
| | `HANDOFF` | 直接手递手（`手递手/递给/递到...手/交到...手/从...手中接过`、`hand-to-hand` 及严格动词+限定词结构 `(?:passes\|hands\|passing\|handing) (?:the\|a\|an\|her\|his\|their\|its\|it\|one\|this\|that) ... to`，不误伤 `both hands move to`） | `shot:ID` |
| | `OFFSCREEN` | 隔门画外动作写入纯视觉（`隔门/门后动作`、`behind a/the closed door`） | `shot:ID` |
| | `PSEUDO_ACTION` | 镜头拍不出的否定伪动作（`看都没看/非但没跪/没有看`、`never/doesn't look/kneel/move`） | `shot:ID` |
| | `BOOSTER` | 空洞视觉加权词（`4K/8K/masterpiece/cinematic/ultra-detailed/电影级/超高清`；分辨率/HDR/帧率应置入下游系统参数而非视觉描述） | `shot:ID` |
| | `KEYFRAME_MOTION` | 起幅出现顺序、渐变提示或多个动作词 | `shot:ID` |
| | `ACTION_LOAD` | 动作或调度中命中至少四个大动作，或三个动作伴跨场调度。与自报拍数独立 | `shot:ID` |
| | `BEATS` | `motion_spec.action_beats > Math.max(1, Math.floor(duration_sec / min_beat_sec))`（默认 `min_beat_sec = 2` 秒，支持 `capabilities` / `thresholds` 覆盖） | `shot:ID` |
| | `INTERNAL_CUT` | 单个 `Shot` 视觉字段内嵌剪辑硬切/转场指令（`镜头切到/硬切至/cut to close-up`）或分段秒表脚本（`0-4s...4-10s...`、`At 4s...At 10s...`），防切口融化与时间戳串位 | `shot:ID` |
| | `IN_SCENE_TEXT` | 无论 `overlays` 是否为空，纯视觉字段出现后期字幕/花字/角标指令、二维码/密集参数小字，或未在入画 `asset_bible` 声明的非纯编号长引文排字（自动豁免防幽灵字幕锁、`留出空间落字幕` 负空间说明及入画资产既有短标识） | `shot:ID` |
| | `MULTI_SUBJECT_STAGING` | 单镜 `in_frame_assets` 同时含 `>= 2` 名已声明角色，但 `staging` 为空且 `keyframe_spec` 未包含左右/前景后景等空间方位锚点 | `shot:ID` |
| 节奏、口型与连贯 | `MULTI_SPEAKER_LIP` | 同一镜内 `>= 2` 名不同角色均为 `is_off_frame: false && mouth_visible: true` 且未声明严格不重叠的 `dialogue[].start_sec/end_sec` 时窗，或任意同镜对白显式时窗互相重叠 | `shot:ID/dialogue` |
| | `MONOTONY` | `shots.length >= 3` 且镜长总体变异系数 `CV < 0.25`；3–5 镜且最长/最短 ≥ 1.8，或**全片每镜**显式填写 `motif` 时豁免 | `shots` |
| | `TRANSITION` | 连续 `>= 3` 镜出现相同 `continuation_mode`（每段连串仅报 1 次）；连串内全镜均带 `motif` 时豁免 | `shot:ID/motion_spec.continuation_mode`（第三镜） |
| | `DRY_DIALOGUE` | 无 `action_beats` 支撑下连续超过 6 行纯对白 | `shot:ID/dialogue` |
| | `ABSTRACT_RUN` | 连续 3 镜命中抽象词库且不含入画资产名称、可观察物理线索或带单位的量值，孤立数字无效 | `shot:ID`（第三镜） |
| 高置信中英 AI 腔（锁稿旁白默认豁免，除非 `check_locked_copy: true`；同步扫描各文案轨及 `.translation`） | `REVERSAL` | 短句内「不是/并非…而是… / Not …, but …」翻案腔 | 精确文案路径（`shot:ID/dialogue[j].text\|translation`、`shot:ID/voiceover.text\|translation`、`shot:ID/overlays[j].text\|translation`、`hook_variants[k].opening_line\|translation`） |
| | `BUZZWORD` | 商业空词（`赋能/抓手/闭环/高级感拉满/颠覆性革新`、`game-changing/seamless/synergy/revolutionary/empower`），前置剥离技术反黑名单（如 `闭环控制/伺服闭环/反馈闭环/机械抓手/气动机械抓手/seamless (stainless) steel/pipe/tube/loop`） | 同上精确文案路径 |
| | `HEDGING` | 受审文案全片累计命中 `>= 2` 次辩证对冲词（`换言之/某种程度上/不可否认的是/与其说…不如说…`、`in other words/to some extent/arguably/in a sense`） | `project` |
| 激活模板软门 | 模板自定义 ID | 激活模板 `validate()` 返回的 `reviewRequired`（如 `_example` 的 `EX_RIG`/`EX_LIGHTING`/`EX_ANNOUNCER`） | 同样转换镜头路径，其他目标原样保留 |

### 非阻塞轻建议（`advisories`，不影响退出码）
- `HOOK_PACE` 在备选开场双轨较长者超出 `target_hook_sec`（未填则用首镜镜长）时提醒。`SOURCE_TIME` 参考偏差与 `LEGACY_LOCK` 见上文。
- `PACE` 也用于锁稿旁白与对白合计超镜长，新增对白独自超长仍报 `SPEECH`。`from_script` 未带真实起止时间戳的锁定旁白语速测算超出镜长窗口时输出（SRT 等真实时码优先覆盖估时，不发伪警告），提醒可拉长镜长或由作者自主减字，绝不硬阻断或私改原词。
- `MONOTONY`（锁定时长降级）：`from_script` 全部源行带参考时长或时码导致 `CV < 0.25` 时，自动从 L2 降级为非阻塞提示。
- `TRANSLATION_SYNC`：`bilingual` 项目中 `hook_variants` 或含可译正文的 `overlays` 漏填 `translation` 时输出提示。
- `LONG_SHOT`：仅当项目 `capabilities.warn_shot_sec` 或激活模板 `thresholds.warn_shot_sec` 显式配置了预警秒数且单镜含余量超限时，提醒中后段漂移与重抽成本风险。
- `AV_LOAD`：`audio_mode !== "post"` 时，单镜同时叠加画内可见口型对白、多拍肢体动作与非固定运镜（在 `audio_mode: "native"` 下 `action_beats >= 3`，或中性模式下 `action_beats >= 4` / 口型占比 `> 85%` 且 `action_beats >= 3`）时，提醒并发指令优先级丢弃与口型相位漂移。
- `NATIVE_AUDIO_MIX`：显式设 `capabilities.audio_mode === "native"` 且有声说话镜带非静默 `music_cue` 时，提醒原生混音难与人声分轨且切镜处易产生配乐硬断。
- 模板自定义 `advisories`：激活模板返回的非阻塞提示（如 `_example` 的 `EX_BUDGET` 镜数与 80% 口播规划预算提醒）。

---

## 四、CLI 子命令、退出码与 `--json` 输出契约

入口文件：`skill/scripts/turbo-studio.mjs`（Node.js 18+ 纯 ESM，零第三方依赖）。
- **退出码**：`0` 通过｜`1` L1 硬阻断 / 未确认 L2 / `render --check` 存在漂移｜`2` CLI 参数、文件 I/O、JSON 语法或模板契约错误。
- **原子写入保证**：所有写盘命令均写同级临时文件再 `renameSync` 原子替换，并**禁止输出路径覆盖输入路径**（`stamp` 显式原地更新 `spec.json` 除外）。
- **JSON 稳定性**：传入 `--json` 时，即使退出码为 `1` 或 `2`，`stdout` 仍输出合法 JSON 信封。

### 1. 子命令用法

| 子命令 | 完整语法 | 行为要点 |
| --- | --- | --- |
| `init` | `init [--from <file> 或 --duration <seconds> [--shot-sec <seconds>]] [--title <title>] [--mode <mode>] [--language <language>] [--aspect <w:h>] --out <spec.json> [--json]` | 从空白、原稿（可配 ingest 选列与格式）或 locked.json 起稿。默认 hybrid、zh（有译文则 bilingual）、16:9。空白起稿范围为大于 0 且不超过 50000 秒，默认 30 秒，按 `--shot-sec`（默认 5 秒）切分初始镜头。原稿取真实窗口、参考时长或双轨估时向上取整至少 3 秒，保留静默间隙。重叠窗口需先处理。TODO 阻止草稿误交付 |
| `critic pack` | `critic pack spec.json --brief brief.txt --out packet.json [--json]` | 仅放行稿可打包。按白名单取终稿字段，附用户原话与对应标尺，剔除决策、确认、模板私参、qa_watch、文件名与校验信息。与 init 均拒绝覆盖已有文件 |
| `critic check` | `critic check packet.json critic-report.md [--json]` | 对照[回执契约](critic-rubric.md)核包号、四段顺序、镜号与字段、替换方案和复核办法，拒常见评分与占位符。不合格返 1，损坏的包返 2。语义、预算可行性及独立性由导演核实 |
| `validate` | `validate <spec.json> [--json]` | 串联 Schema、隐形字符、占位符、引用/DAG、时长/语速、锁稿、L2、模板与 `ack` 裁决 |
| `render` | `render <spec.json> [--out <spec.md>] [--check] [--json]` | 纯内存渲染六视图 `spec.md`（仅 LF，缺省 `--out` 写入同目录 `spec.md`）；阻断态仍可写入供审阅但返回退出码 `1`；`--check` 仅折合磁盘 `\r\n→\n` 后字节全等比对（不 trim），漂移或文件缺失返 `1` |
| `template inspect` | `template inspect --template <name-or-path> [--json]` | 仅检验模板导出契约并返回 `meta` / `paramsSchema` / `hasRenderSection`，**不执行 `compile()`** |
| `template compile` | `template compile --template <name-or-path> [--params <json> \| --params-file <file>] [--json]` | 校验参数并同步纯函数编译，返回 `budget` / `constraints` / `thresholds` / `required_fields` / `prompts` / `pitfalls` / `data` |
| `ingest` | `ingest <file> [--format auto\|text\|srt\|csv\|md-table\|rows-json] [--vo-col <name>] [--translation-col <name>] [--visual-col <name>] [--duration-col <name>] [--out <file>] [--json]` | 零依赖摄取为规范 `locked_source`（自动去 BOM / 兼容 CRLF / 识别中英列别名；`rows-json` 接受数组或 `{ rows }`；**拒绝 `.xlsx`/`.xls` 与 ZIP/OOXML 魔数**，需上游先转为 `.csv` 或 `rows-json`） |
| `stamp` | `stamp <spec.json> [--migrate-acks] [--phase concept\|assets\|shots] [--refresh-lock --reason <why>] [--json]` | 缺省刷全三阶段 Merkle 指纹；传 `--phase` 仅刷单阶段；传 `--refresh-lock` 必须配 `--reason`（重算 `baseline_hash` 并写 `decision_log`，单独使用时默认不覆盖阶段指纹，可按需组合 `--phase`） |
| `selftest` | `selftest [--json]` | 运行内置确定性自证引擎，逐条构造破坏样本实证全部 L1/L2/锁稿/摄取/漂移与 `_example` 钩子（失败返 `1`） |

### 2. `ValidationReport` 与 `--json` 信封结构

```json
{
  "ok": true,
  "status": "pass | blocked",
  "hardErrors": [{ "rule_id": "TOTAL", "target": "target_duration_sec", "message": "..." }],
  "reviewRequired": [{ "rule_id": "HANDOFF", "target": "shot:S01", "paths": ["shots[0].motion_spec.action_delta"], "message": "..." }],
  "acknowledged": [{ "rule_id": "MONOTONY", "target": "shots", "paths": ["shots"], "message": "...", "reason": "..." }],
  "advisories": [{ "rule_id": "PACE", "target": "shots[1].voiceover", "message": "..." }],
  "counts": { "hardErrors": 0, "reviewRequired": 0, "acknowledged": 0, "advisories": 0 },
  "stalePhases": [],
  "phaseStatus": { "concept": "fresh | stale | unstamped", "assets": "...", "shots": "..." },
  "metrics": {
    "target_duration_sec": 30,
    "total_duration_sec": 30,
    "shot_count": 6,
    "max_shot_sec": null,
    "warn_shot_sec": null,
    "min_beat_sec": 2,
    "audio_mode": null,
    "zh_cps": 4.5,
    "en_wpm": 140,
    "total_vo_sec": 18.2,
    "total_dialogue_sec": 0,
    "total_spoken_sec": 18.2,
    "duration_cv": 0.34,
    "safe_zones": null
  },
  "template": null
}
```

各子命令 `--json` 顶层字段一览（`validate` / `render` / `render --check` 的文本输出均同步附带双语「本脚本未检查的内容 / What this script did NOT check」声明，`--json` 则以 `notChecked: string[]` 输出）：
- `init` 另返 `draft, outPath, entry_mode, shotCount, warnings`。盲审打包成功另返 `packet_id, outPath`，回执检查另返 `findings`（问题数）、`errors`。三者都有 `command, ok, exitCode`。
- `validate`：`{ command: "validate", ok, exitCode, specPath, report, notChecked }`
- `render`（写入）：`{ command: "render", mode: "write", ok, exitCode, specPath, outPath, bytesWritten, report, notChecked }`
- `render --check`：`{ command: "render", mode: "check", ok, exitCode, specPath, outPath, inSync, drift, report, notChecked }`（`ok === inSync`）
- `template inspect`：`{ command: "template inspect", ok, exitCode, ref, resolvedPath, meta, paramsSchema, hasRenderSection }`
- `template compile`：`{ command: "template compile", ok, exitCode, ref, resolvedPath, meta, params, compiled }`
- `ingest`：`{ command: "ingest", ok, exitCode, inputPath, outPath, format, rowCount, warnings, locked_source }`
- `stamp`：`{ command: "stamp", ok, exitCode, specPath, stampedPhases, refreshedLock, phase_hashes, baseline_hash }`
- `selftest`：`{ command: "selftest", ok, exitCode, passed, failed, total, cases }`
- 退出码 `2` 通用错误信封：`{ command, ok: false, exitCode: 2, error: { code, message } }`
