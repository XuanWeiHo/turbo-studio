# 双入口左移工作流与交付操作手册

> 本手册覆盖 `turbo-studio` 全部三条业务路径（`from_scratch` / `from_script` / `spec.json` 局部改稿）、显式模板门、全形态接稿、白熊隔离起草、3 轮自动修复上限、L3 新鲜上下文盲审及诚实核验边界。配套路由见 [`../SKILL.md`](../SKILL.md)，创意破局见 [`creative-elevation.md`](creative-elevation.md)，视听排雷见 [`craft-and-aigc-pitfalls.md`](craft-and-aigc-pitfalls.md)，字段与规则速查见 [`spec-schema.md`](spec-schema.md)。

---

## 一、总览：三条入口汇入同一套单源交付体系

```text
[用户启动]
   ├─ 显式模板门（默认关闭）
   │    ├─ 用户显式点名内置名或本地 .mjs → 确认信任 → template inspect → 缺参补问 → template compile
   │    └─ 未点名 → 物理隔离 templates/，纯中性底线运行
   │
   ├─ 入口 1｜from_scratch（从零共创）
   │    Gate 1（1–2 轮苏格拉底利问定调）→ Gate 2（骨架/资产圣经/巧译 AIGC）→ Gate 3（节拍/声画/图文分层）
   │    * 15–45 秒短片或用户明确要求快速出初稿时可合并 Gate 2 与 Gate 3，但绝不跳过「先锁骨架再拆细镜」
   │
   ├─ 入口 2｜from_script（现成旁白/表格脚本切入）
   │    ingest 摄取（.xlsx 先上游规范化）→ Gate 1（主动给 2–3 套反 PPT 视觉母线）→ Gate 2（资产圣经与非机械映镜）
   │    * 锁住旁白正文与双语源译文，擅改一字即 L1 硬阻断；默认免 L2 去 AI 味骚扰，超时降级为 PACE 轻建议
   │
   ├─ 入口 3｜局部改稿（已有 spec.json）
   │    默认 edit_permission = "faithful" → 只动授权范围 → 镜号永久稳定（删镜进 retired_ids）→ 上游变更标红下游 stale
   │
   ▼ （三路统一汇合）
   Step 4｜白熊隔离起草 spec.json（严禁提前读取 de-ai-slop-zh-en.md）
   Step 5｜CLI 校验与单源渲染（自动修复上限 3 轮）：validate → stamp → render & --check
   Step 6｜L3 独立新鲜上下文盲审（正式终稿默认触发）→ 导演取舍修订 → 重验重渲染交付
```

### 极简项目落盘约定
每个视频项目目录默认仅保留 **2 个核心文件**：
1. `spec.json`：唯一真源（含创作定调、资产圣经、分镜表、阶段指纹 `phase_hashes`、决策日志 `decision_log`、永久退役镜号 `retired_ids`、锁稿基线 `locked_source` 与逐条 `acks`）。
2. `spec.md`：由 CLI 纯内存渲染的六视图导演制作手册（严禁手改 `spec.md`，一切修改回 `spec.json` 后重渲染）。
3. `critic-report.md`（可选）：仅在执行 L3 独立盲审且需要留档审片意见时生成。

---

### 快速建稿

- 从零用 `init --title 夜班 --mode dramatic --duration 45 [--shot-sec 5] --out spec.json`。先确认骨架，按需要增删暂排镜头、配置可选 `capabilities`（如目标管线单镜硬上限 `max_shot_sec`、重抽预警 `warn_shot_sec` 或原生/后期声轨 `audio_mode`），补上 `TODO` 和真实资产。
- 原稿用 `init --from 甲方.csv --out spec.json`。可带摄取选列参数，或改用 `--from locked.json` 复用已摄取基线。先核对 warnings 与源行，特别留意未用的画面列和时长换算。真实时码间隙自动建静默镜。暂排一行一镜，长行与跨镜动作仍由导演拆分。
- 初始化成功只说明草稿已生成。新命令拒绝覆盖现有文件。留在镜头里的 TODO 会被 L1 拦下。

## 二、显式模板门（Zero-Implicit Isolation）

`turbo-studio` 的核心是中性工业底线，绝不替用户猜风格或猜平台模板。

### 1. 触发与隔离规则
- **未显式点名模板时**：彻底跳过模板层，严禁列目录、读取或隐式匹配 `templates/`；`spec.json` 中 `active_template` 写为 `null`。
- **仅两种合法显式寻址**：
  - **内置模板名**：仅允许 `^[A-Za-z0-9_-]+$`（无扩展名），如 `_example`，映射至 `skill/templates/_example.mjs`。
  - **外部本地 `.mjs` 路径**：必须以 `.mjs` 结尾，且为显式绝对路径或带路径分隔符的相对路径（如 `./brand-live.mjs`、`../shared/tvc.mjs`）；拒绝裸文件名与远程 URL。独立 CLI 相对当前工作目录 `cwd` 解析，写入 `spec.json` 的 `active_template.ref` 相对 `spec.json` 所在目录解析。

### 2. 安全与信任边界
加载 `.mjs` 模板会在本机 Node.js 中直接执行同步 JavaScript（非沙盒环境）。面对任何外部或第三方提供的 `.mjs` 路径，**执行 `inspect` / `compile` 前必须先请用户审阅代码并明确确认信任**。

### 3. 三步标准接入流程
1. **检视契约与参数**：运行 `template inspect --template <ref> --json`。此命令只校验导出结构并读取 `paramsSchema`，**绝不执行 `compile()`**。
2. **只追问缺失参数**：对照用户已给条件与 `paramsSchema` 默认值，只补问缺失的必填项或关键取舍（例如 `_example` 的 `duration`、`platform`、`language`），绝不重复盘问已知信息。
3. **编译注入**：运行 `template compile --template <ref> --params '<json>' --json`，把返回的 `budget`、`constraints`、`thresholds`、`required_fields`、`prompts`、`pitfalls` 纳入创作边界，并在 `spec.json` 写入 `active_template: { ref, params }` 与 `template_data`。
   - 模板只能**叠加**项目级校验规则与定制渲染区块，永远不可关闭核心 L1 底线或改写 `spec.json`。契约编写规范详见 [`../templates/CONTRACT.md`](../templates/CONTRACT.md)。

---

## 三、入口 1：`from_scratch`（从零共创）

适用于只有模糊想法、产品特性、品牌命题或简短大纲的选题。目标是在拆第一条分镜之前，把“工整但无聊的默认套路”拦在门外。

### Gate 1｜定调与苏格拉底破局（1–2 轮轻量收敛）
- **起手禁令**：禁止盘问“目标受众几岁 / 核心卖点列三条 / 希望什么调性”这类表单废话。
- **利问姿态**：每次只抛最卡脖子的 **2–3 记利问**，直戳四个切口（完整问法对照见 [`creative-elevation.md`](creative-elevation.md)）：
  1. **反常识阻力**：主角或用户在行动前真正被什么具体物件卡住？
  2. **静音记忆画面**：关掉声音只留 3 秒，观众明天唯一记得的动作是什么？
  3. **外行编不出来的私密细节**：只有当事人知道的触感、习惯或尴尬微动作是什么？
  4. **最俗默认解**：如果交给普通外包团队，他们第一反应会拍成什么样？——写进 `rejected_stock_solution` 彻底封杀。
- **卡壳切换规则**：默认由用户主导收敛；**仅当用户明确卡壳**（如说“没想好 / 你来给方向”）时，才切入提供 **2–3 条视角截然不同的破局切口**供选，绝不替用户一路包办到底。
- **贯穿案例落点**（与 [`creative-elevation.md`](creative-elevation.md) 基准样本一致）：
  - 剧情短片「柜台交钥匙」：封杀“前台微笑接过钥匙 + 逆光叹气告别”的默认解，用利问钉出真实阻力——陈默交还「402」黄铜门钥匙前，先把缠在钥匙环上的防叮当蓝橡皮筋摘下套回自己左手食指，再让裸钥匙平推过玻璃递物槽撞进托盘发出“嚓——”；以此锁死 `hero_moment`。
  - 商业演示「单手开包扣」：封杀“纯白棚拍转盘 360° 慢放 + 空手微笑开合”的默认解，用利问锁死“林夏右手物理锁死在杯沿挂着咖啡珠的九分满热美式上，左手大拇指盲摸侧拨 15° 弹开磁吸包扣、咖啡珠纹丝不动”的静音记忆锚点。
- **本门必锁字段**：`entry_mode: "from_scratch"`、`mode`、`language`、`target_duration_sec`、`aspect_ratio`、`tone_anchor`、`rejected_stock_solution`、`hero_moment`（严禁出现 `locked_source`），以及全片只打透 **1–2 个主创意杠杆**。

### Gate 2｜骨架、资产圣经与创意巧译
- **先放飞找魂，再巧译落地**：Gate 1 绝不用 AI 物理限制泼冷水；进入 Gate 2 后，用制片 + 剪辑思维把大胆巧思拆解为 AIGC 可稳拍的镜头接缝（静态起幅 + 动态增量 `action_delta`、匹配切、声画桥接、切特写避穿帮，详见 [`craft-and-aigc-pitfalls.md`](craft-and-aigc-pitfalls.md)）。
- **诚实建议实拍的红线**：若产品核心信任点依赖不可作假的连续手部阻尼演示（如「单手开包扣」的真实单手弹开瞬间），坦诚标明“该关键镜头建议实拍验证，其余环境与过渡用 AIGC”，绝不用剪辑障眼法伪造物理演示。
- **锁定资产圣经（`asset_bible`）**：按 `characters` / `locations` / `props` 建档，严格区分：
  - `invariants`（不可漂移的视觉不变量，如「柜台交钥匙」中挂着褪色红牌「402」与蓝橡皮筋的黄铜钥匙 `prop_key_bundle`；「单手开包扣」中哑光黑尼龙斜挎包 `prop_commuter_bag` 与侧推式磁吸快拆包扣 `prop_mag_buckle`）。
  - `state_timeline`（随剧情/演示推进允许发生的状态变化，如橡皮筋从缠紧钥匙到摘回食指、咖啡珠从剧晃欲滴到纹丝不动）。
  - `voice_id`（有声角色指定固定声线标识，无声资产填 `null`）。
  - `reference_authority`（每个参照维度严格绑定**单字符串唯一主参**，杜绝多图打架）。

### Gate 3｜节拍、声画路由与后期分层
- **节奏起伏与原子分镜**：明确快慢呼吸与停顿位，避免全片机械等长切分（否则 L2 `MONOTONY` 报警，除非全片统一声明刻意 `motif`）。坚持 `1 Shot = 1 原子机位`，绝不把多切镜混塞进单条 `Shot`（L2 `INTERNAL_CUT`）；若目标生成管线有明确单次时长硬上限或高重抽成本红线，按需写入顶层 `capabilities`（中性缺省不设写死单镜硬顶）。
- **声画路由与独立图文层**：按目标管线明确走原生音画同出、后期分轨还是混合声轨（可选 `capabilities.audio_mode`），规划先声夺人 / 留声切画（J-cut / L-cut），避开同镜双人可见口型冲突（L2 `MULTI_SPEAKER_LIP`）；把字幕、卖点角标、价格标签全部隔离进 `overlays`（绝不混写进纯视觉 `keyframe_spec` / `staging` / `motion_spec`，否则触发 L1 `OVERLAY_LEAK` 或 L2 `IN_SCENE_TEXT`）。若项目或模板启用 `safe_zones`，同步规划每条叠加字的 `x, y` 安全锚点。
- **可选商业抓手**：商业/混合赛道可按需提供 2–3 条差异化的 `hook_variants` 用于前 3 秒测试；纯剧情片不适用则省略。

### 15–45 秒短片与快速初稿自适应门禁
面对 15–45 秒短片或用户明确提出“先快速出一版初稿看看”的场景，可将 **Gate 2 与 Gate 3 合并为一次紧凑确认**，避免官僚式多次敲章；但**绝不跳过「先锁骨架与资产，再拆细镜」**的顺序。任何不适用模块（如无台词短片的空 `dialogue`、纯剧情片无 `hook_variants`）均诚实留空，严禁为了“表格好看”硬凑假心理戏或假 CTA。

---

## 四、入口 2：`from_script`（现成旁白 / 表格脚本中途切入）

适用于用户已经把旁白、口播稿、字幕或分镜表格定稿，核心诉求是“**一字别动我的词，帮我把画面做出连贯巧思，不要配成廉价 PPT**”。

### 1. 全形态接稿（`ingest`）与 `.xlsx` 上游规范化边界

先用零依赖 CLI 将输入转化为规范的 `locked_source` 行结构（命令参数见 [`spec-schema.md`](spec-schema.md)）：

| 输入形态 | `--format` | 接稿边界与时间处理规则 |
| --- | --- | --- |
| 纯旁白文本（`.txt` 或直接粘贴） | `text` | 按行/段拆为源行；**无真实时码时仅在下游校验按语速估算，绝不把估时持久化为源行 `start_sec`/`end_sec` 硬约束** |
| SRT / 带真实时间戳文稿 | `srt` | 精确读取真实起止时间窗口；**真实时码优先覆盖语速估算，完整保留原稿静默间隙**，视觉可用纯动作镜头填充静默段 |
| 半成品脚本（含部分画面备注或时长） | `csv` / `md-table` / `rows-json` | 完整保留原稿已有画面备注与单行时长参考，只对空白视觉行展开导演创作，不推翻用户已写明的画面意图 |
| Markdown 表格 / RFC-4180 `.csv` | `md-table` / `csv` | 零依赖 CLI 原生直读，自动兼容 UTF-8 BOM 与 CRLF，支持 `--vo-col` / `--translation-col` / `--visual-col` / `--duration-col` 指定列名 |
| **Excel 表格（`.xlsx`）** | **上游先规范化** | 核心 CLI 严守零第三方依赖，**拒绝直读 `.xlsx`**。上游必须先通过轻量脚本或表格工具导出为 RFC-4180 `.csv`，或提取为标准 `rows-json`（保留行号、旁白正文、源译文、已有画面备注与时长/时码），再走 `ingest` 锁定 |

### 2. Gate 1｜视觉母线破局（主动出题）
- 跳过“从零编故事”。先通读锁定旁白，标出真正的情绪重音、换气间隙与态度转折，当场点破最容易滑进去的“逐词字面配图 PPT”（例如旁白念到“单手省力”就切大拇指点赞、念到“通勤高效”就切写字楼空镜）。
- **直接呈上 2–3 套覆盖全片、视角迥异的视觉母线方案（`visual_spine`）**，最多补问 1–2 个实拍/美学取舍。
  - 例（「单手开包扣」同套 4 行定稿旁白）：母线 A《右手咖啡杯赌注》（全片把右手锁死在九分满热美式上，咖啡珠剧晃 vs 纹丝不动形成实证对照）｜母线 B《腰部 30cm 包扣微距》（全片去人脸，贴近前翻盖高度演完单手脱扣与回吸）｜母线 C《早高峰闷压降速 vs 磁扣原速清音》（靠声画对位抽空底噪突出“咔哒”一声，详见 [`creative-elevation.md`](creative-elevation.md)）。
- 用户拍板或杂交后，锁定 `visual_spine` 与 `rejected_stock_solution`。

### 3. Gate 2｜资产圣经与非机械映镜
- 围绕选定的 `visual_spine` 建立最小闭环的 `asset_bible`，不为某一句旁白临时塞一次性孤立资产（防止滑回素材拼贴）。
- **打破“一行 = 一镜”的机械对应**：
  - **长行无损跨镜拆分**：原表 1 行 12 秒长旁白，可按视觉转折拆进 3 个连续镜头，每镜承接该行对应片段；CLI 会按镜序拼接校验，一字不差即通过。
  - **短行共享连贯动作**：多条紧凑短句可落在同一段连贯动作或同一镜中，避免碎切。
  - **有序连续行号映射**：每镜记录 `source_row_ids`，全片覆盖全部源行（含无声纯视觉行），保证与原表格可双向追溯；原表真实时码始终硬锁。仅给单行时长时默认作参考，偏差超过半秒提示，客户要求严格对齐则设 `locked_source.duration_policy` 为 `strict`。

### 4. 原文硬锁、合法改字通道与防骚扰机制
- **分轨锁稿**。按行组比对旁白和双语项目非空源译文，忽略白名单非朗读舞台标注及排版空白。保留英文词界、大小写、数字和标点，仅在内部切口允许调整停顿标点。源译文有缺行时将缺译行单独映镜补译。见 [锁稿契约](spec-schema.md)。
- **擅改一字即 L1 硬阻断**：任何未经授权的增删改词都会触发 `VERBATIM` 硬错误（退出码 `1`）。
- **用户同意微调后的合法刷新流程**：只有当用户明确确认改动某句原词，才同步修改 `locked_source` 源行与对应分镜 `voiceover.text`，并执行：
  ```bash
  node "<skill_dir>/scripts/turbo-studio.mjs" stamp spec.json --refresh-lock --reason "用户确认：第 3 行「大拇指往侧边一拨」改为「大拇指侧拨 15°」，匹配 2.2s 气口"
  ```
  CLI 会重新计算 `baseline_hash` 并在 `decision_log` 中追加审计记录（若此前阶段已盖章且仅同步修改了分镜旁白，CLI 会自动刷新 `shots` 阶段指纹；若同时改动了上游 `concept`/`assets`，再补跑一次完整 `stamp`）。
- **默认免 L2 去 AI 味骚扰**：锁定旁白默认不触发 L2 的 `REVERSAL` / `BUZZWORD` / `HEDGING` 审查（尊重作者定稿权）；仅当用户在 `locked_source` 显式设置 `check_locked_copy: true` 时才扫描锁稿文本。
- **超时降级为 `PACE` 轻建议**：若锁定旁白或其与同镜对白的合计估时超过镜长，CLI **不报 L1 `SPEECH` 阻断**，而是输出非阻塞 `PACE` 轻建议，提示创作者“可适度拉长该镜时长，或由作者自主删减字数”，绝不逼模型擅改原词。

---

## 五、入口 3：已有 `spec.json` 的局部改稿通道

面向已经落地、甚至已进入下游生图/配音管线的 `spec.json`，防止“改一镜毁全片”。

### 1. 修改权限阶梯（`edit_permission`）
| 权限档位 | 允许改动范围 | 禁止越界行为 |
| --- | --- | --- |
| `faithful`（**默认**） | 仅修改用户明确指定的字段或镜头 | 禁止顺手重写周边分镜、改动未授权台词、更换资产不变量或打乱镜序 |
| `visual` | 可重设计画面起幅、调度、运镜与接缝 | 不得改写对白/旁白正文与总节奏结构 |
| `pacing` | 可调镜长、切分或合并镜头（总时长守恒） | 不得偏离已锁故事弧与核心台词原意 |
| `story` | 可调整剧情/信息弧、台词与资产状态线 | 仍须走 Gate 确认重大转向并重盖章 |
| `rewrite` | 经用户明确批准推翻重做 | 须明确记录废弃原方案的决策日志 |

### 2. 镜号永久稳定法则与 `stale` 级联提醒
- **先迁移旧确认**。旧稿仍有 `shots[i]` 确认时，在改动顺序前对通过校验的原版执行 `stamp spec.json --migrate-acks`。新版直接复制报告的 `target`，如 `shot:S05`。删镜、消除风险后删去对应悬空确认。
- **移动镜头顺序**：保持原 `shot_id` 不变（例：把 `S05` 调到 `S02` 前面，镜号仍是 `S05`，不重新编号，保护下游首帧图与配音文件映射）。
- **新增镜头**：使用从未出现过的新 `shot_id`（如 `S09` 或 `S02B`）。
- **删除镜头**：必须把被删镜号写入 `phase_hashes.retired_ids`，**永久退役绝不回收**；误复用已退役镜号将触发 L1 `SHOT_ID` 硬阻断。
- **上游改动自动标红 `stale`**：每次大改概念（`concept`）或资产圣经（`assets`）后，CLI 对比规范化 SHA-256 指纹会自动标出已过期的下游阶段（`stale`）。先确认受影响的下游镜头已同步消化上游改动，再运行 `stamp --phase shots` 清除过期标记。

---

## 六、三路汇合：起草、3 轮门禁闭环与 L3 盲审

### Step 4｜白熊隔离起草 `spec.json`
1. **严格隔离去 AI 味黑名单**：初稿起草阶段**严禁读取** [`de-ai-slop-zh-en.md`](de-ai-slop-zh-en.md)。先集中精力写活正面物理动作、可拍摄静态起幅（`keyframe_spec`）、单一可执行的动态增量（`action_delta`）与入镜/出镜状态咬合（`entry_state` → `end_state`）。
2. **延迟查阅 Schema**：仅在组装 `spec.json` 核对字段结构或遭遇 CLI 报错时查阅 [`spec-schema.md`](spec-schema.md)。
3. **成稿后再做去味精修**：`spec.json` 初稿落盘后，若存在自拟对白、非锁稿旁白或方案描述（或 `check_locked_copy: true`），再独立加载 [`de-ai-slop-zh-en.md`](de-ai-slop-zh-en.md) 做一轮去 AI 味精修，避免先入为主写僵。

### Step 5｜CLI 校验、盖章、渲染与 3 轮自动修复上限
按固定顺序跑通确定性门禁：
1. `validate spec.json --json`：
   - **L1 `HARD` 必须清零**（不可豁免；包括封闭 Schema、隐形字符、占位符、资产/镜号唯一、口型逻辑、DAG 无环、图文防泄露、安全区、时长守恒、按需单镜上限 `SHOT_CAP`、语速/译文、原文锁稿与模板硬门）。
   - **L2 `Review-and-Ack` 优先修改消除**：例如把“推开公寓铁门走出”拆成门内推缝 + 室外接步（解 `DOOR`），把「柜台交钥匙」中“把钥匙递进管理员手心”改写成“松手落入不锈钢托盘中转，再由管理员捏起”（解 `HANDOFF`），把混写在同一镜里的硬切拆回独立 `shots[]`（解 `INTERNAL_CUT`），为多人同框补齐 `staging` 方位关系（解 `MULTI_SUBJECT_STAGING`）。确属刻意创作选择时，才在 `acks[]` 中逐条登记精确 `rule_id` + `target` + 具体导演理由（严禁 `*`、`all`、`全部`、`忽略` 等通配或敷衍词）。
2. **3 轮自动修复上限**：
   - 模型自动执行「读取 CLI 报错 → 修订 `spec.json` → 重新 `validate`」最多 **3 轮**。
   - 若第 3 轮结束仍有未解决的 L1 阻断或必须由导演裁决的 L2 冲突，**立即停手**，列出精确的 `rule_id`、`target`、报错原因与 2 个备选处理方案交给用户拍板，严禁盲目死循环。
3. `stamp spec.json`：锁定当前 `concept` / `assets` / `shots` 阶段指纹，清零非预期 `stale`。
4. `render spec.json --out spec.md` 与 `render spec.json --out spec.md --check`：生成六视图导演制作手册并校验零漂移（退出码 `0`）。

### Step 6｜L3 独立新鲜上下文盲审
- **触发规则**：
  - **正式终稿默认触发**（包括商业提案、产品发布、正式短片全案与已走完双入口的完整交付）。
  - **可跳过场景**：15–30 秒极速草稿验证、或单镜局部小修（且用户已确认无需重审整片）。注意：`from_script` 模式下即便跳过 L3 独立盲审，主创自检时仍必须对照 [`critic-rubric.md`](critic-rubric.md) 跑完「反 PPT 双猎」（排查字面照镜子与碎片化拼贴）。
- **新鲜上下文隔离铁律**：
  - `critic pack spec.json --brief brief.txt --out packet.json`。核对用户原话，另开无起草记忆的独立上下文，**只传 packet.json**。包中已含审片所需的终版字段、原稿行和裁剪后的标尺。临时材料可放在项目目录外。
  - 取回 Markdown 后运行 `critic check packet.json critic-report.md`。失败时按错误重交。换稿重新打包，不沿用旧回执。工具核结构与引用，导演核同预算可拍性、锁稿主权与是否真正独立。
  - **严禁喂给盲审员**：主创的解释自辩、前序多轮讨论记录、以及去 AI 味坏词黑名单。
- **审片输出与回流修订**：
  - 盲审员按固定四段回执：`Read:` / `Flat:`（每条必须附 1–2 个不推翻原核、沿用现有资产预算、可直接替换的具体改法 + 复核办法）/ `Protected:` / `Deferred:`；**严禁给出主观数字打分**。
  - 主创保留导演裁量权：采纳真正刺痛平庸的建议修订 `spec.json`，并在修订后**重新跑完 Step 5**（`validate` → `stamp` → `render` → `render --check`），确保交付物零漂移。可选将终审意见保存为 `critic-report.md`。

---

## 七、诚实核验边界（Honest Verification Boundary）

确定性工具只对它真正能看见的事实负责。任何交付汇报、CLI 结论或 `spec.md` 都必须明确区分以下两栏：

| 本系统已确定性核验（Verified） | 本系统未核验（Did NOT Check — 严禁虚报） |
| --- | --- |
| 封闭 Schema、必填项与枚举合法性 | 真实成片的审美质感、情绪张力与商业转化效果 |
| 全树隐形 Unicode（含 Tag 块）与占位符拦截 | 文案中产品主张、数据或事实陈述的客观真伪 |
| 资产/镜号唯一性、退役镜号隔离、DAG 无环与口型逻辑 | 下游生图/生视频模型生成后的实际运动物理与跨镜一致性 |
| 时长守恒、连续时间轴、按需单镜上限（`capabilities.max_shot_sec`）与 L2 节拍密度 | 实际成片字幕的真实字号、行高换行、视觉裁切及生成画面是否残留幽灵字幕 |
| 中英双语语速算术、译文完整性与 `from_script` 逐字硬锁 | 真实配音或原生音画同出的人声抑扬顿挫、口型相位贴合度及续写接缝微顿挫 |
| 图文分层防泄露、安全区坐标、L2 风险项、模板钩子与 `spec.md` 零漂移 | 最终剪辑成片的音画混音平衡与实拍素材可用性 |

> 交付前最后一眼：确认 `render --check` 返回退出码 `0`，且 `spec.md` 末尾完整保留「本脚本未检查的内容 / What this script did NOT check」页脚，绝不向用户做出超出纯文本 Spec 边界的虚假保证。
