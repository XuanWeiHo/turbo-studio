# `turbo-studio` 品味与设计决策总账（`DECISIONS.md`）

> **文档用途**：集中归档 `turbo-studio` 演进过程中未在架构 SPEC 写死的细粒度设计与品味抉择（注：`D-01`–`D-43` 为 v1.0 早期归档，当时分发目录曾名 `skill/`，现已统一迁至 `skills/turbo-studio/`；后续被取代的条目均在标题显式标明）。

---

## 快速索引

| 分区 | 编号范围 | 归属领域 | 覆盖文件 |
| --- | --- | --- | --- |
| 一、核心引擎、数据契约与 CLI | `D-01` – `D-12` | Schema、指纹、锁稿、摄取、L1/L2、渲染与 CLI | `package.json`、`skill/scripts/turbo-studio.mjs`、`skill/scripts/lib/*.mjs` |
| 二、可编程模板与自证引擎 | `D-13` – `D-18` | 模板契约、`_example.mjs` 与确定性自证 | `skill/templates/CONTRACT.md`、`_example.mjs`、`skill/scripts/lib/selftest.mjs` |
| 三、创作与视听工艺文档 | `D-19` – `D-23` | 创意破局、视听排雷、去 AI 味与 L3 盲审 | `skill/references/{creative-elevation,craft-and-aigc-pitfalls,de-ai-slop-zh-en,critic-rubric}.md` |
| 四、系统路由、契约文档与仓库手册 | `D-24` – `D-27` | `SKILL.md` 路由、工作流、Schema 速查与 README | `skill/SKILL.md`、`skill/references/{workflow-shift-left,spec-schema}.md`、`README.md` |
| 五、静态包体检与原子镜像同步 | `D-28` – `D-34` | 包体检、W012 拦截、Windows 链接与原子同步 | `scripts/validate-package.mjs`、`scripts/sync-skill.mjs` |
| 六、测试矩阵、固件体系与黄金快照 | `D-35` – `D-40` | 固件组织、黄金快照与端到端隔离测试 | `tests/fixtures/**`、`tests/golden/*.md`、`tests/*.test.mjs` |
| 七、Phase 5 端到端实测与独立盲审 | `D-41` – `D-43` | 真实创作验收、新鲜上下文盲审标尺加固与 Windows 命令行实践 | `skill/references/critic-rubric.md`、Phase 5 三场景实测 |
| 八、生产试跑修订 | `D-44` – `D-47` | 下列新决策优先于早期记录 | 双入口引擎、盲审与创作手册 |
| 九、v1.1.0 去模型知识滞后架构升级 | `D-48` – `D-52` | 移除写死魔数、能力包络解耦（部分启发式规则已于 `D-53` 减法收敛） | `schema.mjs`、`hashes.mjs`、`validate.mjs`、`review.mjs`、`render.mjs`、`references/*.md` |
| 十、v1.1.1 确定性边界重划与减法收敛 | `D-53` | 剔除脆性语义正则与空壳配置、修复确定性漏洞并压缩热路径文档 | `review.mjs`、`validate.mjs`、`schema.mjs`、`hashes.mjs`、`render.mjs`、`workflow.mjs`、`turbo-studio.mjs`、`_example.mjs`、`references/*.md` |

---

## 一、核心引擎、数据契约与 CLI（`D-01` – `D-12`）

### `D-01`｜Merkle 链式阶段指纹（`concept` → `assets` → `shots`）
- **涉及模块**：`skill/scripts/lib/hashes.mjs`
- **最终方案**：`assets` 指纹将 `concept` 哈希嵌入输入负载，`shots` 指纹将 `assets` 哈希嵌入输入负载，形成单向 Merkle 链。
- **否决备选**：三阶段各自独立计算哈希，再由运行时临时推算级联过期。
- **取舍理由**：独立哈希下，上游修改后若仅重盖 `concept` 指纹，会过早抹掉下游 `assets`/`shots` 的过期痕迹；Merkle 链保证下游阶段在被逐一审阅并显式重盖章前始终保持 `stale` 警示。

### `D-02`｜全字段统一全局时间轴秒数
- **涉及模块**：`skill/scripts/lib/schema.mjs`、`validate.mjs`、`lock.mjs`
- **最终方案**：`shots[].start_sec/end_sec`、`voiceover.start_sec/end_sec` 与 `locked_source.rows[].start_sec/end_sec` 一律使用全局视频秒数 `[0, target_duration_sec]`；`VO_TIME` 校验旁白窗口完整落在所属镜头累计区间 `[cumStart, cumEnd]` 内。
- **否决备选**：`voiceover` 使用镜内局部相对时间 `[0, duration_sec]`。
- **取舍理由**：SRT 真实时码可直接无换算映射到全局时钟，消除易错的偏移量相减，也让跨镜 `SOURCE_TIME` 校验共享同一套时间坐标系。

### `D-03`｜`lock.mjs` 最小连通分量行组切分
- **涉及模块**：`skill/scripts/lib/lock.mjs`
- **最终方案**：校验 `VERBATIM` 与 `SOURCE_TIME` 前，先将共享任意 `source_row_id` 的相邻镜头归并为最小连通分量行组，再逐组拼合比对。
- **否决备选**：(a) 全片扁平拼接一次比对；(b) 禁止跨镜边界行承接（如 `[R1, R2] -> [R2]`）。
- **取舍理由**：同时优雅支持 1 对 1、单行跨多镜无损拆分、多行合一、无声行以及边界行承接；一旦出现一字篡改，能把 `VERBATIM` 报错精准定位到具体行组，并防止跨行文本相互串位掩盖错误。

### `D-04`｜`lockHash` 仅哈希规范化 `rows` 核心字段
- **涉及模块**：`skill/scripts/lib/hashes.mjs`
- **最终方案**：`lockHash(locked_source)` 仅对每行的 `{ row_id, text, start_sec, end_sec, duration_sec }` 规范化序列计算 SHA-256，刻意排除 `source_file`、`check_locked_copy` 与 `visual_note`。
- **否决备选**：对整个 `locked_source` 对象整体哈希。
- **取舍理由**：既牢牢锁死旁白正文与真实时码/时长约束，又允许用户自由切换 `check_locked_copy` 开关、补充画面备注或移动源文件路径而不误触 `BASELINE` 阻断。

### `D-05`｜汉拉累加语速估算与双语取大
- **涉及模块**：`skill/scripts/lib/hashes.mjs`、`validate.mjs`
- **最终方案**：剥离白名单中英舞台 cue 后，按 `hanCount / zh_cps + latinNumTokens * (60 / en_wpm)` 累加计算单条语速时长；双语台词/旁白取 `Math.max(主轨, 译文轨)`。
- **否决备选**：仅依据顶层 `spec.language` 切换单一中文或英文分词器。
- **取舍理由**：真实中文商业/科普脚本高频夹杂英文型号与数字（如 `iPhone 16 Pro 续航 28 小时`），单语分词会直接漏算英文与数字耗时；累加公式在中、英与中英混排下均保持稳定精度。

### `D-06`｜`safe_zones` 四边最严交集合并
- **涉及模块**：`skill/scripts/lib/validate.mjs`
- **最终方案**：当项目 `spec.safe_zones` 与激活模板 `thresholds.safe_zones` 同时存在时，对 `top`/`right`/`bottom`/`left` 四边分别取 `Math.max`，并验证合并后仍满足 `left + right < 1` 与 `top + bottom < 1`。
- **否决备选**：允许 `spec.safe_zones` 直接覆盖模板安全边距。
- **取舍理由**：严格落实 SPEC「落在全部有效安全区内」的要求，防止项目局部配置意外放宽平台 UI 避让底线。

### `D-07`｜`continuation_mode` 开放词汇与连续 3 镜 `TRANSITION` 单次报警
- **涉及模块**：`skill/scripts/lib/schema.mjs`、`review.mjs`
- **最终方案**：`continuation_mode` 接受任意非空字符串（连续比较时做 trim + 小写归一化）；每段长度 `>= 3` 的相同接法连串仅在 `shots[runStart+2].motion_spec.continuation_mode` 报警 1 次，连串内全镜带有效 `motif` 即豁免。
- **否决备选**：(a) 用封闭枚举锁死转场词表；(b) 从第 3 镜起连续 2 镜相同即逐镜重复报警。
- **取舍理由**：保留剪辑师表达精细接法（如匹配切、声音桥、遮挡切）的词汇空间，同时只对真正单调的 3+ 连串报一次清晰信号。

### `D-08`｜`OVERLAY_LEAK` 单字母豁免与 `ABSTRACT_RUN` 视听联合具象锚点
- **涉及模块**：`skill/scripts/lib/validate.mjs`、`review.mjs`
- **最终方案**：`OVERLAY_LEAK` 跳过长度 `< 2` 的非汉字单字符叠加（防止 `"A"` 误伤英文正文）；`ABSTRACT_RUN` 联合扫描每镜的 `shot_intent`、纯视觉与文案字段，只要出现数字、货币或具象物理实体即视为已落地。
- **否决备选**：(a) 对任意单字母做子串匹配；(b) 只扫旁白抽象词而忽略画面本身已给出的具象动作。
- **取舍理由**：大幅压低脆性误报，同时精准捕获真正泄露进纯视觉的字幕文字与连续 3 镜“空喊概念、画面无物”的虚浮段落。

### `D-09`｜结构化 `state_timeline` 与可选资产展示名 `AssetItem.name`
- **涉及模块**：`skill/scripts/lib/schema.mjs`、`render.mjs`
- **最终方案**：`asset_bible` 单项的 `state_timeline` 固定为 `Array<{ at: string, state: string }>`（静态资产允许 `[]`），`name` 设为可选非空展示名。
- **否决备选**：非结构化 `string[]` 状态数组，或强制每项必填 `name`。
- **取舍理由**：兼顾 View 2 资产圣经表格的可读性与机器可解析性，又避免迫使极简道具编造冗余展示名。

### `D-10`｜阻断态 `render` 仍落盘诊断、`--check` 纯漂移不 trim、`--json` 永写 `stdout` 与双语 `notChecked`
- **涉及模块**：`skill/scripts/turbo-studio.mjs`、`skill/scripts/lib/render.mjs`
- **最终方案**：`render` 在阻断态依然原子写入 `spec.md` 供导演直读 View 6 诊断，同时返回退出码 `1`；`--check` 仅折合 `\r\n -> \n`（绝不 trim 空白）做字节全等比对；`--json` 在全部退出码 `0/1/2` 下始终向 `stdout` 输出合法 JSON；`validate` / `render` / `render --check` 的文本与 JSON 输出均显式携带双语「本脚本未检查的内容 / What this script did NOT check」与 `notChecked` 数组。
- **否决备选**：阻断态拒绝生成 `spec.md`、将退出码 `2` 的 JSON 错误输出到 `stderr`、或仅在 `spec.md` 页脚声明未检查边界。
- **取舍理由**：让导演可直接翻阅带错误明细的 `spec.md`，保证自动化脚本 `JSON.parse(stdout)` 稳定无歧义，并在每一处 CLI 出口守住诚实核验边界。

### `D-11`｜模板缓存穿透导入与 ZIP/OOXML 魔数双防线
- **涉及模块**：`skill/scripts/lib/template-loader.mjs`、`ingest.mjs`
- **最终方案**：`template-loader.mjs` 以 `?v=${mtimeMs}-${size}` 穿透 Node ESM URL 模块缓存；`ingest.mjs` 除拦截 `.xlsx`/`.xls` 扩展名外，同步检测文件头 `PK\x03\x04` 魔数拒绝被改名伪装的二进制表格压缩包。
- **否决备选**：裸路径 `import()` 与仅按后缀名拒绝 Excel。
- **取舍理由**：确保同进程测试反复修改临时模板时即时生效，且彻底堵住把 `.xlsx` 改后缀成 `.csv` 导致 UTF-8 乱码入库的漏洞。

### `D-12`｜独立审计加固：列索引占用隔离、`DOOR_ZH_RE` 复合词防误伤与技术反黑名单全对齐
- **涉及模块**：`skill/scripts/lib/ingest.mjs`、`review.mjs`
- **最终方案**：表格摄取维护 `claimed` 已占用列索引集，显式 `--vo-col`/`--visual-col`/`--duration-col` 优先锁定后再自动探测其余可选列（解决 `id,en,zh` + `--vo-col en` 误将 `en` 重复映射为 `translation` 的冲突）；收紧 `DOOR_ZH_RE` 跨词距离至不含标点的 6 字内并对裸 `门` 增加负面断言 `(?!禁|牌|店|口|前|外|面|票|诊|把手|锁|铃|帘|卫|派|徒|类)`；扩充 `TECH_ANTI_BLACKLIST_RE` 纳入 `伺服闭环`、`末端气动抓手`、`气动机械抓手` 与 `seamless (stainless|carbon|alloy) steel/pipe/tube`。
- **否决备选**：允许可选列与主列共享索引、沿用宽松 `.{0,10}门` 正则，或让代码反黑名单窄于文档保留例。
- **取舍理由**：闭环独立审计（#17）检出的 4 类真实边界缺陷，确保「走过闸机刷门禁卡」「402门牌」「伺服闭环」「seamless stainless tube」全部零误报通过，同时真穿门与商业空话 100% 命中。

---

## 二、可编程模板与自证引擎（`D-13` – `D-18`）

### `D-13`｜`speaker_invariants` 与 `product_continuity_anchors` 采用 `{ asset_id, invariants }` 结构化锚点
- **涉及模块**：`skill/templates/_example.mjs`、`skill/templates/CONTRACT.md`
- **最终方案**：在 `template_data` 中要求封闭对象 `{ asset_id, invariants }`，与对应 `asset_bible` 资产的 `invariants` 精确 1:1 匹配并要求至少入镜 1 次；同时由 `EX_SOLO` 独立执行“全片不出现第二人物入镜/发声”校验。
- **否决备选**：(a) 用纯 `string[]` 默认绑定 `characters[0]`/`props[0]`；(b) 在 `EX_SPEAKER` 中强锁 `asset_bible.characters.length === 1`。
- **取舍理由**：实拍环境里水杯、桌面、笔记本等生活道具合理共存于 `asset_bible.props`，显式绑定 `asset_id` 才能无歧义锚定主推产品；把 `EX_SOLO` 与 `EX_SPEAKER` 解耦也让破坏性自测能独立验证单人出镜规则而不引发连环误报。

### `D-14`｜否定前置剥离与排除 `rejected_stock_solution` 防自触发
- **涉及模块**：`skill/templates/_example.mjs`、`skill/templates/CONTRACT.md`
- **最终方案**：在 `EX_OPERATOR` / `EX_SELFIE` / `EX_RIG` / `EX_LIGHTING` 正向正则扫描前，先剥离句内中英文否定锁（含“不见/无/没有/绝不映出/不入镜”及各类反光表面与拍摄者倒影复合短语），且仅扫描分镜视觉字段（`EX_LIGHTING` 同步扫 `practical_lighting_and_lived_in_details`），绝不扫描 `rejected_stock_solution`。
- **否决备选**：(a) 穷举固定反光材质名词表；(b) 对整个 `spec.json` 文本做全文正则扫描。
- **取舍理由**：穷举材质表会漏掉「不锈钢表面不见拍摄者倒影」类自然写法（#18 已实证修复），而扫描 `rejected_stock_solution` 会把作者明确封杀的反例当成违规项自咬。

### `D-15`｜`_example.mjs` 全量激活 4 项 `thresholds` 覆盖与 `EX_SAFE_ZONES` 下限守恒
- **涉及模块**：`skill/templates/_example.mjs`
- **最终方案**：`compile().thresholds` 完整输出全部 4 项允许覆盖的阈值（`zh_cps: 4`、`en_wpm: 130`、`max_shot_sec: 10` 及平台 9:16 `safe_zones`），并通过 `EX_SAFE_ZONES` 要求项目 `spec.safe_zones`（若填写）四边不得弱于所选平台安全边距。
- **否决备选**：仅将 `4 cps`/`130 wpm` 写在提示性 `budget` 里，放任校验沿用核心 `4.5 cps`/`140 wpm`。
- **取舍理由**：使单镜语速校验与口语实拍停顿节奏真正一致，同时完整演练模板 `thresholds` 契约的四项覆盖能力。

### `D-16`｜整数 `duration` 参数与双语分轨不相加预算对象
- **涉及模块**：`skill/templates/_example.mjs`
- **最终方案**：将 `duration` 类型定义为 `integer`（`15–900`，默认 `30`）；`bilingual` 模式下 `speech_budget` 拆列 `zh_max_chars` 与 `en_max_words` 并显式标注 `bilingual_rule: "separate_tracks_not_summed"`。
- **否决备选**：使用浮点 `number` 时长，或返回一个把中文字数与英文词数合并的单一上限。
- **取舍理由**：直接贯彻 SPEC 双语分列不相加预算要求，同时在契约层实测 `paramsSchema` 的 `integer` 校验分支。

### `D-17`｜容错不抛异常的 `validate` / `renderSection` 与三语自动本地化
- **涉及模块**：`skill/templates/_example.mjs`
- **最终方案**：`validate()` 与 `renderSection()` 对缺字段或阻断态 `spec` 保持防御性不抛 `TypeError`，并依据 `language`（`zh` / `en` / `bilingual`）自动切换「原生手机实拍机位、光学与去合成感执行规范」区块的标题、要点与表格表头。
- **否决备选**：假设传入 `renderSection()` 的 `spec` 必然已过 Schema，或仅输出中文区块。
- **取舍理由**：保障阻断态 `render` 依然能产出可读诊断手册，并让英文与双语项目交付物全篇语种统一。

### `D-18`｜`selftest.mjs` 三套洁净基线 + 隔离 `os.tmpdir()` 破坏性实证
- **涉及模块**：`skill/scripts/lib/selftest.mjs`
- **最终方案**：先实证 3 套干净基线（`from_scratch`、`from_script`、`_example`）全部 0 错通过，再在深拷贝上逐条做单一破坏变异验证 44 项规则；涉及磁盘的 `.xlsx`/ZIP/恶意模板用例全部在 `fs.mkdtempSync` 临时目录运行并在 `finally` 清理。
- **否决备选**：依赖仓库 `tests/fixtures/` 硬编码路径，或使用局部 mock 替代真实校验器。
- **取舍理由**：杜绝“基线本来就坏”的伪通过测试，并保证 `skill/` 整包同步到全局目录后可完全离线独立运行 `selftest`。

---

## 三、创作与视听工艺文档（`D-19` – `D-23`）

### `D-19`｜全套手册统一双基准物理样本（「柜台交钥匙」与「单手开包扣」）
- **涉及模块**：`skill/references/{creative-elevation,craft-and-aigc-pitfalls,de-ai-slop-zh-en,critic-rubric}.md`
- **最终方案**：将「柜台交钥匙」钉死在玻璃值班台、褪色红牌「402」黄铜钥匙+消音蓝橡皮筋与不锈钢托盘中转；将「单手开包扣」钉死在早高峰地铁闸机、右手九分满热美式杯沿咖啡珠与左手侧拨 15° 哑光黑磁吸扣，并复用同一套 4 行 `from_script` 锁定旁白贯穿全部 4 份手册。
- **否决备选**：每份手册另起零碎小例子，或使用空泛棚拍示例。
- **取舍理由**：让读者和模型能够顺着同一组具体物理赌注，一口气看清苏格拉底利问、反 PPT 视觉母线、拆镜避 `HANDOFF`、实拍诚实边界、去 AI 味改刀与 L3 `Flat:` 替换改法如何首尾咬合。

### `D-20`｜`de-ai-slop-zh-en.md` 采用“3 条 CLI 映射 + 2 条人工语义精修”中英五组三元组
- **涉及模块**：`skill/references/de-ai-slop-zh-en.md`
- **最终方案**：中英文各给 5 组「改前 / 改后 / 保留例（Keep）」三元组——前 3 组与 CLI L2 规则（`REVERSAL`、`BUZZWORD` 含技术反黑名单、`HEDGING`）1:1 对齐，后 2 组覆盖高信号人工语义精修（说教式升华尾句/空泛诗意套话、拍不出的微表情舞台腔）。
- **否决备选**：(a) 只写与 CLI 对应的 3 条；(b) 把全部 5 条都推进正则拦截。
- **取舍理由**：恪守 2026 实证低误报原则——绝不把强语境依赖的文风判断变成脆性正则硬门，同时仍给成稿精修轮提供可立即下刀的手术示例。

### `D-21`｜`craft-and-aigc-pitfalls.md` 明确逐条合法 `ack` 与必须改写边界
- **涉及模块**：`skill/references/craft-and-aigc-pitfalls.md`
- **最终方案**：针对 7 项视觉 L2 高危规则逐一区分“几乎必改项”（`NEGATIVE`、`PSEUDO_ACTION`、`BOOSTER`）与“语境成立时可合法 `ack` 项”（如已标明实拍验证镜的 `HANDOFF`、画廊画框实物的 `META`）。
- **否决备选**：一刀切要求“禁止任何 `ack`”，或不写 `ack` 判定标准。
- **取舍理由**：守住 L2“有摩擦软门禁”的初衷——既不放水橡皮图章式跳过，也不机械否决真实合理的创作意图。

### `D-22`｜`critic-rubric.md` 每条 `Flat:` 强制四要素回执
- **涉及模块**：`skill/references/critic-rubric.md`
- **最终方案**：硬性规定每条 `Flat:` 必须包含「`[shot_id / 字段]` 定位 + 具体平庸/PPT 病灶 + 1–2 个沿用既有 `asset_bible` 预算的可直接替换改法 + 复核办法」，并在 `from_script` 场景严禁建议私改 `locked_source` 原文。
- **否决备选**：开放式点评清单或只给方向性提示。
- **取舍理由**：根除“再高级一点 / 更有电影感”类空话，让导演拿到盲审回执即可直接落刀局部修订或将否决理由写入 `decision_log`。

### `D-23`｜跨文档链接洁癖（零隐式模板泄露 + 零白熊污染）
- **涉及模块**：`skill/references/*.md`
- **最终方案**：4 份创作手册内所有相对链接严格采用大小写敏感路径指向 `../SKILL.md` 与同级 `./*.md`；完全不出现 `templates/` 链接，且 Gate 1–3 起草期手册绝不内嵌去 AI 味黑名单。
- **否决备选**：在起草手册中穿插快捷避词表或顺手链接 `_example.mjs`。
- **取舍理由**：在文档拓扑层面彻底贯彻“零隐式模板猜测”与“白熊隔离”两条架构铁律。

---

## 四、系统路由、契约文档与仓库手册（`D-24` – `D-27`）

### `D-24`｜超薄 107 行 `SKILL.md` 路由与双引号单行触发式中文 `description`
- **涉及模块**：`skill/SKILL.md`
- **最终方案**：将 `SKILL.md` 控制在 107 行（远低于 300 行红线），frontmatter `description` 采用双引号单行中文，仅陈述适用视频长度、题材与三条入口触发条件，零 Gate/Step/CLI 链条剧透。
- **否决备选**：(a) 把 `SKILL.md` 写满 220–280 行并复制详细工作流步骤；(b) 无引号 `description` 中混入 Gate 1–3 或 CLI 管线顺序。
- **取舍理由**：为真实创作留出最大上下文窗口，避免与 `workflow-shift-left.md` 双份维护引发漂移，并让 YAML 解析和 W012 流程剧透检查具备充足安全余量。

### `D-25`｜`spec-schema.md` L2 规则表内嵌精确 `acks[].target` 路径列
- **涉及模块**：`skill/references/spec-schema.md`
- **最终方案**：在 L2 规则速查表旁专设一列写明每条规则的精确 `acks[].target` 路径模板（含 `.translation` 轨路径、`shots[runStart+2].motion_spec.continuation_mode` 与 `project`）。
- **否决备选**：只口头解释 L2 规则含义，靠写手踩错后再看 CLI 报错反推路径。
- **取舍理由**：直接省去因 `target` 路径不匹配白白消耗的自动修复轮次（3 轮上限），从源头消解模型尝试通配符或泛词 `ack` 的诱因。

### `D-26`｜契约文档以真实源码零漂移细则为准
- **涉及模块**：`skill/references/spec-schema.md`、`workflow-shift-left.md`、`README.md`
- **最终方案**：先等核心引擎源码落地后逐文件交叉核对，显式写清 `stamp --refresh-lock` 单独执行不覆盖阶段指纹、`TOTAL` 锚定 `target_duration_sec`、`render` 缺省 `--out` 落同目录 `spec.md`、`notChecked` 诚实字段与 `npm run sync:check` 等实现级契约。
- **否决备选**：仅根据高层架构 SPEC 概括转述文档。
- **取舍理由**：消除“文档说一套、CLI 判另一套”的隐形摩擦，保证自动化代理按文档构造的 JSON 与命令 100% 一次命中。

### `D-27`｜`workflow-shift-left.md` 与创作手册共用物理锚点与视觉母线
- **涉及模块**：`skill/references/workflow-shift-left.md`
- **最终方案**：将工作流手册中的 Gate 1/2 案例、`from_script` 视觉母线 A/B/C、`--refresh-lock --reason` 命令示范与 L2 消险示范全部对齐至 `creative-elevation.md` 的「402 铜钥匙+蓝橡皮筋+托盘」与「九分满热美式+咖啡珠+15° 侧拨磁扣」。
- **否决备选**：用抽象占位描述或另编第三套工作流专用小例子。
- **取舍理由**：让 6 份 `references/*.md` 读起来像出自同一位导演之手的连贯实操册。

---

## 五、静态包体检与原子镜像同步（`D-28` – `D-34`）

### `D-28`｜W012 流程剧透采用多信号结构化规则而非单词黑名单
- **涉及模块**：`scripts/validate-package.mjs`
- **最终方案**：在严格单行 `description` 检查之外，组合 11 组结构化剧透信号（Gate/Step/Phase 序数、箭头管线、`先…再…` 配合 `优先`/`再次`/`不再`/`AIGC-first` 反向断言保护、行内编号步骤、CLI 文件/旗标与 `>= 2` 子命令泄露、L1/L2/L3 层级泄露）。
- **否决备选**：(a) 封禁“校验/渲染/步骤”等单个中文词；(b) 只检查多行 YAML 标量而不查单行语义剧透。
- **取舍理由**：单词封禁极易误伤正常能力说明，而仅查多行又放过了单行写的 `Gate 1 -> Gate 2` 流程剧透；多信号结构规则兼顾精准与低误报。

### `D-29`｜同卷隐藏滚动备份容器（默认保留最近 1 份）
- **涉及模块**：`scripts/sync-skill.mjs`
- **最终方案**：将旧版切换备份存放在 `<destParent>/.<destBase>.backup/prev-<ts>-<hex>`，默认滚动保留最新 1 份（支持 `--no-backup` 关闭）。
- **否决备选**：(a) 在 `skills/` 同级直接建 `turbo-studio.bak-<ts>`；(b) 切换成功立即删备份；(c) 无限累积历史备份。
- **取舍理由**：留在 `destParent` 确保 Windows NTFS 同卷原子 `renameSync` 不触发 `EXDEV`；点号前缀且深藏一层可避免仅扫一层 `skills/*/SKILL.md` 的加载器把备份当成重复 Skill 加载；保留 1 份既满足可回滚又防磁盘膨胀。

### `D-30`｜纯 1:1 镜像同步，不向目标目录写入隐藏 manifest
- **涉及模块**：`scripts/sync-skill.mjs`
- **最终方案**：通过大小写精确匹配的 `SKILL.md`（含 `name: turbo-studio`）识别既有安装，也兼容既有 `.turbo-studio-managed` 标记，但同步过程本身不向目标目录额外注入新隐藏文件。
- **否决备选**：每次同步强制在目标目录写入 `.turbo-studio-managed.json`。
- **取舍理由**：使同步后的全局目录与 LF 归一化后的源仓 `skill/` 保持逐字节完全一致，`sync --check` 与 `validate-package --skill-dir <dest>` 无需任何特殊排除逻辑。

### `D-31`｜节点级精准重解析点检测（`lstat` + 相对父目录 `realpath`）
- **涉及模块**：`scripts/sync-skill.mjs`、`scripts/validate-package.mjs`
- **最终方案**：结合 `lstatSync(p).isSymbolicLink()` 与将 `realpathSync.native(p)` 同 `path.join(realpathSync.native(dirname(p)), basename(p))` 比对（Windows 上忽略盘符/路径大小写），隔离目标段自身的重定向。
- **否决备选**：(a) 仅用 `lstatSync`；(b) 要求整条绝对路径 `realpathSync(p) === path.resolve(p)`。
- **取舍理由**：整条路径全等会在 macOS `/var -> /private/var` 或 Windows 8.3 短路径下大面积误报；节点相对父目录比对能精准揪出符号链接与 Windows NTFS 联接点（Junction）而零误伤系统临时目录。

### `D-32`｜相对链接核验屏蔽代码块/行内代码且不强校中文 `#anchor`
- **涉及模块**：`scripts/validate-package.mjs`
- **最终方案**：先屏蔽围栏代码块与行内代码，剥离 `#fragment` / `?query` 后通过缓存的 `readdirSync` 真实文件名做大小写敏感核验，同时拦截反斜杠 `\`、`file://`/绝对路径及逃逸 `skill/` 的链接。
- **否决备选**：同时校验所有中文标题 `#anchor` slug。
- **取舍理由**：GitHub、VS Code、Obsidian 对中文及标点标题的 slug 规则互不兼容，强校 `#anchor` 会引入大量跨端误报；而文件路径存在性与精确大小写跨 Windows/macOS/Linux 100% 确定可移植。

### `D-33`｜`SKILL.md` 行数采用 POSIX 物理行数口径
- **涉及模块**：`scripts/validate-package.mjs`
- **最终方案**：先剥离文件末尾至多 1 个换行符 `\n` 再计行数（`"a\nb\n"` 计 2 行，与 POSIX `wc -l` 一致；末尾无 `\n` 的末行同样计入）。
- **否决备选**：直接使用 `text.split("\n").length`。
- **取舍理由**：不对符合 POSIX 规范保留末尾换行符的 300 行文件造成“多算 1 行”的冤枉越界。

### `D-34`｜`sync-skill.mjs --check` 严格检验目标盘原生 LF 字节
- **涉及模块**：`scripts/sync-skill.mjs`
- **最终方案**：将源仓白名单文本文件（`.md/.mjs/.json/.txt/.csv/.srt`）归一化为 LF 后，直接与目标目录磁盘原始字节逐字节比对（非文本二进制文件双边原样比对）。
- **否决备选**：`--check` 比对前把目标目录中的 `\r\n` 也折合为 `\n`。
- **取舍理由**：同步的职责之一就是保证全局 Skill 副本严格 LF-only；若目标副本后续被误存为 CRLF，`--check` 必须立刻报出漂移。

---

## 六、测试矩阵、固件体系与黄金快照（`D-35` – `D-40`）

### `D-35`｜编号配对 slug 与独立 `tests/fixtures/raw/` 子目录
- **涉及模块**：`tests/fixtures/**`、`tests/golden/*.md`
- **最终方案**：将 5 份原始输入稿集中置于 `tests/fixtures/raw/`，7 套故事固件与 7 份黄金快照采用 `01..07-<descriptive-slug>` 一一配对命名，阻断态固件独立编为 `08-blocking-state.json`。
- **否决备选**：所有原始输入与 JSON 固件混放在扁平目录，或使用 `fixture1..7` 抽象编号。
- **取舍理由**：一眼区分原始输入与编译后 Spec，且让单测与人工审阅能直观定位每一套故事对应的黄金快照。

### `D-36`｜7 套完全独立原创故事固件（禁互译、不复用文档基准案例）
- **涉及模块**：`tests/fixtures/01..07-*.json`、`tests/fixtures/raw/*`
- **最终方案**：7 套故事涵盖静音磁吸磨豆机与睡猫、深夜码头守夜人与大提琴手、景德镇青瓷窑红外测温仪、手工单车辐条张力校圈、冷发酵酸种面包脆壳、菲涅尔灯塔透镜夜间巡检、阳台钛金属折叠手冲滤杯（另为阻断态与 `.txt`/`.rows.json` 独立编题），绝不互译同一故事，也绝不照搬文档中的「柜台交钥匙」与「单手开包扣」。
- **否决备选**：把同一套剧本翻译成中/英/双语三份固件，或直接复制文档示例。
- **取舍理由**：验证多题材、多语种、多赛道下的真实泛化能力，防止文档案例与测试用例循环过拟合。

### `D-37`｜干净黄金快照直接覆盖高级特性与真实 `PACE` 轻建议
- **涉及模块**：`tests/fixtures/01..07-*.json`、`tests/golden/01..07-*.md`
- **最终方案**：在通过态黄金集合中主动嵌入 `retired_ids`、`hook_variants`、`parent` 关键帧链、手柄余量、画外音、双语转义管道符 `\|`、长行拆镜/短行合镜/无声行、真实非阻塞 `PACE` 建议（`04`）、真实 SRT 静默空档（`06`）与无人物产品空镜（`07`）。
- **否决备选**：仅构造最简骨架固件（0 建议、全 1:1 映射）。
- **取舍理由**：迫使人工逐行审阅黄金快照时真实检验 `render.mjs` 与 `_example.mjs` 的每一条排版、转义与统计分支（审阅期间已实战捕获并闭环 `#18` `EX_OPERATOR` 误报）。

### `D-38`｜磁盘提交纯净 LF 原始固件 + 测试代码动态注入 BOM/CRLF/二进制魔数
- **涉及模块**：`tests/fixtures/raw/*`、`tests/ingest.test.mjs`、`tests/package.test.mjs`
- **最终方案**：仓库内提交的原始文本固件全部保持纯净 UTF-8 LF，而在测试代码中按字节构造 `\uFEFF` BOM、`\r\n` CRLF 与 `PK\x03\x04` 缓冲区写入临时目录测试。
- **否决备选**：向仓库直接提交含 CRLF、BOM 或二进制 `.xlsx` 的测试文件。
- **取舍理由**：避免 Git `autocrlf` 或编辑器静默改写换行/BOM 导致测试失效，同时保持字节级边界覆盖 100% 确定可复现。

### `D-39`｜Windows 无特权真实 NTFS Junction 重解析点测试
- **涉及模块**：`tests/package.test.mjs`
- **最终方案**：在 Windows 环境下使用 `fs.symlinkSync(..., "junction")` 在 `os.tmpdir()` 中创建真实 NTFS 联接点（POSIX 回退为 `"dir"` 符号链接），实测 `validate-package.mjs` 与 `sync-skill.mjs` 的防护拦截。
- **否决备选**：mock `fs.lstatSync` 或在 Windows 上跳过符号链接测试。
- **取舍理由**：无需管理员权限即可在 Windows 实战验证真实操作系统重解析点检测逻辑。

### `D-40`｜零 Shell `execFileSync` 子进程测试与中文+空格路径全链路覆盖
- **涉及模块**：`tests/cli-render.test.mjs`、`tests/ingest.test.mjs`、`tests/package.test.mjs`
- **最终方案**：所有 CLI 与打包脚本子进程调用一律使用 `execFileSync(process.execPath, [...])`（禁用 Shell 拼接），并专门构建包含中文与空格的嵌套路径（如 `中文 项目目录/第二版 制作册`）跑通全链路。
- **否决备选**：`execSync` 字符串命令拼接，或仅在纯 ASCII 临时路径测试。
- **取舍理由**：从根本上杜绝 Shell 转义差异，并在 Windows 实际中文工作路径下验证全套 CLI、渲染与同步的编码及路径健壮性。

---

## 七、Phase 5 端到端实测与独立盲审决策（`D-41` – `D-43`）

### `D-41`｜新鲜上下文 L3 盲审不可替代性实证与三项标尺实战加固
- **涉及模块**：`skill/references/critic-rubric.md`、Phase 5 独立 L3 盲审实测
- **最终方案**：在 Phase 5 真实场景（《断跟上的旧胎皮》《多出那百分之九》）中，对已获 L1/L2 全绿的 `spec.json` 启用完全隔离的新鲜上下文盲审员，实战捕获了确定性规则无法识别的 6 类高阶缺陷（暗藏鸡汤金句、被遮挡的核心记忆动作、顶层承诺与资产材质漂移、跨镜物理状态时间线倒流/跳变、连续同构图俯拍、公关腔尾镜），且在不改一字 `locked_source` 的前提下靠重平衡长行多镜切分（`5s/5s → 4s/6s`）解开了 `PACE` 拥挤。随即把 `#30` 沉淀的 3 项高信号标尺精修全部落盘吸收进 `skill/references/critic-rubric.md`：
  1. 在 Step 3 `commercial_info`「可移植性测试」中补充面向无品牌科普/公共宣导片的「通用科普/宣传模板可移植性」括号说明；
  2. 在 Step 1 静音看画显式增补「跨镜物理状态时间线是否倒流或跳变」，在 Step 4 显式增补「顶层核心承诺（`hero_moment`/`tone_anchor`）与资产圣经及分镜材质口径是否一致」；
  3. 在 Step 4 `from_script` 原文红线下明确注明「严禁改动 `locked_source` 任何字词，但可建议在不改字的前提下重平衡共享同一长行的连续分镜时长分配（如 `5s/5s → 4s/6s`）以缓解 `PACE` 拥挤或连镜静帧」。
- **否决备选**：(a) 仅靠 L1/L2 绿灯即放行终稿、省去独立 L3 盲审；(b) 把跨镜时间线与隐性鸡汤做成脆性正则硬阻断；(c) 将 `#30` 验证有效的 3 项轻量标尺精修推迟到后续版本而不立刻吸收。
- **取舍理由**：Phase 5 实测证明三层软硬分离防线各司其职、L3 绝非冗余仪式；将 3 项零副作用、实测验证过的标尺精修同步落入 `critic-rubric.md` 后再做全局同步，让 v1.0.0 交付版直接享受盲审闭环红利。

### `D-42`｜Windows PowerShell 5.1 下推荐 `--params-file` 传递复杂模板参数
- **涉及模块**：`skill/scripts/turbo-studio.mjs`（`template compile` 使用规范）
- **最终方案**：保持 `template compile` 严格标准 JSON 解析不妥协，同时在 Windows PowerShell 5.1 实战验证并明确推荐优先使用原生支持的 `--params-file <file>`（而非行内单引号 `'{"duration":30}'`）传递参数对象。
- **否决备选**：为迁就 PowerShell 5.1 传参剥离内部双引号的历史怪癖而在 CLI 内引入宽松/非标准 JSON5 解析器。
- **取舍理由**：严格 JSON 解析避免歧义与隐性容错漏洞，而 `--params-file` 已由 CLI 原生提供，从根源上跨平台规避不同 Shell 的引号转义陷阱。

### `D-43`｜零污染隔离目录执行 Phase 5 真实端到端验收
- **涉及模块**：Phase 5 验收流程与源仓纯净度治理
- **最终方案**：全部 3 组真实创作场景（全新原创故事，既不复用 `tests/fixtures/` 也不复用文档基准样本「柜台交钥匙」「单手开包扣」）、破坏性探针与 `critic-report.md` 均严格在独立临时目录执行并在同步前彻底清除，同步前核验源仓仅存 48 个受控文件、零残留临时产物。
- **否决备选**：在仓库 `tests/` 或 `skill/` 内就地跑 Phase 5 试写并手工逐个删除。
- **取舍理由**：杜绝测试样本污染源仓或意外同步进全局 Skill 目录，确保验收真实独立且源仓与全局镜像 100% 干净。

## 八、生产试跑修订（覆盖早期对应决策）

### `D-44`｜分离来源、时钟和导演判断
保留原稿哈希，非空源译文加入基线，旧哈希只作带提示兼容。按词与数字核对跨镜拼接，仅放宽内部切口停顿。区间写在时长列取中点并提示，绝对时码独立硬验。参考值允许半秒气口，超出提示，可选严格对齐。锁稿混音估时降级，新增对白与项目总时长仍硬验。

### `D-45`｜位置用于找错，镜号用于确认
在核心与模板发现汇合后统一转换，视觉字段同镜同规则合并，保留全部路径，文案仍精确到字段。旧稿调序前显式迁移，避免从变更后的下标猜测原意。语义线索只进 L2 或建议，动作拍数算术给快切留一拍。短序列再看时长跨度，实体依据来自当片资产、动作和量值。

### `D-46`｜草稿与盲审均从单源派生
init 复用摄取与封闭 Schema，TODO 防空稿放行。盲审只投影所需字段并从手册提取赛道标尺，回执绑定材料摘要。机器检查格式和引用，独立上下文、同预算与审美留给人判断。

### `D-47`｜扩展叙事能力
用视线、知情顺序、反例和跨章问题组织对手戏与中片。沿用镜头意图和资产状态，不给所有短片增加必填章节结构。

---

## 九、v1.1.0 去模型知识滞后架构升级（`D-48` – `D-52`）

### `D-48`｜彻底删除默认 `15s` 硬编码单镜上限，解耦为可选 `capabilities` 能力包络（部分由 `D-53` 收敛）
- **涉及模块**：`skills/turbo-studio/scripts/lib/{hashes,schema,validate,template-loader,render}.mjs`
- **最终方案**：删除 `DEFAULT_MAX_SHOT_SEC = 15`；中性无配置态下 `max_shot_sec` 置为 `null`（不执行伪物理 L1 `SHOT_CAP` 硬阻断，View 1 显示 `未设限`）。在 `spec.json` 顶层新增可选封闭对象 `capabilities`（`D-53` 已删除空壳 `audio_mode`，收敛为纯 5 个确定性数值键：`max_shot_sec?`、`warn_shot_sec?`、`min_beat_sec?`、`zh_cps?`、`en_wpm?`），与激活模板 `thresholds` 按最严交集（上限 `Math.min`、最小拍距 `Math.max`）合并；仅当 `capabilities` 含有效非 `null` 键时纳入 `concept` 阶段哈希，保持 `schema_version: "1.0"` 全部存量稿件指纹与兼容性零破坏。
- **否决备选**：将 `DEFAULT_MAX_SHOT_SEC` 从 `15` 硬编码替换为 `30` 或 `45`。
- **取舍理由**：Q4-2026 多模态视频模型即便在同一季度、同一系列的高低档位之间也高度分化（20s / 30s / 45s 并存，且超长预览档常伴随关键帧/多参考/4K HDR 回退），任何写死的全局秒数魔数都会迅速再次过时或误放行低档管线；将时长上限与重抽预警（`warn_shot_sec` → `LONG_SHOT`）彻底退回按需可配置参数，才能实现真正的时间解耦。

### `D-49`｜`BEATS` 由不可豁免 L1 下调为可配置 L2 `Review-and-Ack`
- **涉及模块**：`skills/turbo-studio/scripts/lib/validate.mjs`
- **最终方案**：将 `BEATS` 移入 L2 `Review-and-Ack`（归组目标 `shot:ID`），并将单拍基准秒数参数化为 `min_beat_sec`（默认保持 `2.0s` 视听节拍基准，可由 `capabilities` 或模板 `thresholds` 调节）。
- **否决备选**：保留 L1 不可豁免硬阻断，或彻底删除节拍密度检查。
- **取舍理由**：新一代模型在高动态武打与快切动作上已可承载 `< 2s/拍` 调度，L1 硬锁会迫使写手虚报 `action_beats: 1`；转为 L2 软门后既能继续拦住常规文戏/口播的动作堆砌，又给高动态镜头留出光明正大的导演 `ack` 通道。

### `D-50`｜`NEGATIVE` 解除对防幽灵字幕与素面道具无标锁的误拦（`D-53` 清理多余剥离死代码）
- **涉及模块**：`skills/turbo-studio/scripts/lib/review.mjs`
- **最终方案**：直接从 `NEGATIVE_EN_RE` / `NEGATIVE_ZH_RE` 移除 `text/logo/文字/标志/水印` 等词元，使防幽灵字幕与素面无标声明（`no subtitles / no on-screen text / no watermarks / without logos / 无字幕 / 无水印 / 无外露标志`）天然不命中 `NEGATIVE`；`D-53` 同步删除交集为空的前置剥离死代码 `NEGATIVE_HYGIENE_STRIP_RE`。
- **否决备选**：继续一刀切拦截所有含 `no text / 无文字 / 无水印 / without logos` 的视觉描述，或保留与正则无交集的死代码清洗分支。
- **取舍理由**：重度多语训练的视频模型高频自发烧录幽灵字幕，显式禁字幕/禁水印锁及素面道具物理状态属于正当防污染实践，不应与“不要推拉”类负向运动指令混为一谈。

### `D-51`｜*[Superseded by `D-53`]* 原 L2 `INTERNAL_CUT` 与 `IN_SCENE_TEXT`
- **状态**：已于 `D-53` 彻底删除并退回工艺原则与 L3 独立盲审（原 `INTERNAL_CUT` 误杀长单镜标时与屏幕切换、漏判多类真实切镜；`IN_SCENE_TEXT` 叠 4 层正则仍自咬卫生锁且存在短路与绕过漏洞）。

### `D-52`｜同镜多人可见口型结构防线 `MULTI_SPEAKER_LIP`（其余启发式项已于 `D-53` 清除）
- **涉及模块**：`skills/turbo-studio/scripts/lib/{review,validate}.mjs`
- **最终方案**：保留纯数据结构拓扑规则 L2 `MULTI_SPEAKER_LIP`（`shot:ID/dialogue`），并于 `D-53` 收紧重叠分支仅针对画内可见口型（`is_off_frame: false && mouth_visible: true`），同步在 `validate.mjs` 补齐 `dialogue[].start_sec/end_sec` 单句 `SPEECH` 窗口核验。原同批加入的 `MULTI_SUBJECT_STAGING`、`AV_LOAD`、`NATIVE_AUDIO_MIX` 因高误报/漏判及隐含魔数，已于 `D-53` 一并删除。

---

## 十、v1.1.1 确定性边界重划与减法收敛（`D-53`）

### `D-53`｜剥离脆性自然语言启发式正则、清零确定性漏洞并瘦身热路径文档
- **涉及模块**：`skills/turbo-studio/scripts/lib/{review,validate,schema,hashes,render,workflow,selftest}.mjs`、`skills/turbo-studio/scripts/turbo-studio.mjs`、`skills/turbo-studio/templates/{_example.mjs,CONTRACT.md}`、`skills/turbo-studio/references/{craft-and-aigc-pitfalls,spec-schema,workflow-shift-left,critic-rubric}.md`、`skills/turbo-studio/SKILL.md`、`README.md`、`tests/production.test.mjs`
- **最终方案**：
  1. **删除脆性正则与空壳配置**：彻底删除 `IN_SCENE_TEXT`（连同 `NEGATIVE_HYGIENE_STRIP_RE` / `negCleaned` 死代码）、`MULTI_SUBJECT_STAGING`、`INTERNAL_CUT`、`ACTION_LOAD`、`AV_LOAD`、`NATIVE_AUDIO_MIX` 及无校验消费者的 `capabilities.audio_mode`（`capabilities` 收敛为 5 个全具算术消费者的数值键），并将空间站位、单镜硬切混写与画内排字合理性归还 L3 盲审 Step 1；同时停止向 L3 `criticPacket` 透传其不消费的 `capabilities`。
  2. **修复 6 项确定性缺陷**：① `dialogue[].start_sec/end_sec` 补单句 `SPEECH` 窗口核验防 `0.1s` 假窗绕过；② `MULTI_SPEAKER_LIP` 重叠判定限定于画内可见口型；③ 跨源合并 `warn_shot_sec > max_shot_sec` 自动置 `null` 消除倒挂；④ `hashes.mjs` 过滤空/全 `null` `capabilities` 统一哈希口径；⑤ `turbo-studio.mjs` 修正退出码 2 错误信封将 `critic` 错标为 `template`；⑥ `render.mjs` View 1 与 `_example.mjs` 统一遵循最严交集有效阈值。
  3. **热路径瘦身与真单源**：大幅压缩 `craft-and-aigc-pitfalls.md`（剔除 Q4-2026 特定厂商 API 计费/档位细节及与 `spec-schema.md` 重复的规则定义），全仓清理旧 `skill/` 路径与数量/时长口径漂移。
- **否决备选**：继续在 `review.mjs` 上叠加前置剥离正则与反黑名单补丁、为 `audio_mode: "hybrid"` 硬造差异逻辑，或在 5 份手册间继续手工同步多份规则表。
- **取舍理由**：确定性 CLI 的护城河在结构、算术、拓扑与逐字锁稿；用正则硬裁自由自然语言语义必然陷入“误报 → 补反黑名单 → 新漏判/膨胀”的死循环。按核心症结做减法收敛，既守住高信噪比护栏，又显著降低热路径上下文开销。
