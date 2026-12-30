# Cold-Proofing & Sourdough Crust — Artisanal Bakery Micro-Explainer — 制作规格书 (Production Spec)

## 1. 项目定调与节奏总览

| 项目维度 | 设定值 |
| --- | --- |
| Schema 版本 | 1.0 |
| 创作入口 (entry_mode) | from_script |
| 赛道视角 (mode) | commercial_info |
| 项目语种 (language) | en |
| 画幅比例 (aspect_ratio) | 16:9 |
| 编辑权限 (edit_permission) | faithful |
| 定调锚点 (tone_anchor) | Tactile, flour-dusted craft documentary; lets steam, dough skin, and crust sound prove food science without sterile lab animations. |
| 否决俗套 (rejected_stock_solution) | Rejects animated molecular sugar diagrams, generic smiling cafe customers, and disconnected stock montage of flour falling in slow motion. |
| 视觉母线 (visual_spine) | Track one crescent razor-scored ridge on a single country sourdough boule across four thermal phases—cold condensation under linen, razor score parting, cast-iron steam burst, and amber blisters crackling on a black wire rack. |
| 激活模板 (active_template) | 无（纯中性底线运行） |
| 锁稿来源 (locked_source) | 格式: md-table｜行数: 4｜基线: 5b0494353b62…｜审查锁稿文案: 豁免 |

### 节奏与语速指标

| 目标时长 | 实算总时长 | 镜数 | 单镜上限 | 估算旁白时长 | 估算对白时长 | 估算口播总时长 | 语速基准 | 镜长变异系数 CV |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 25.0s | 25.0s | 5 | 15.0s | 17.57s | 0.0s | 17.57s | 中文 4.5 字/秒 · 英文 140 词/分 | 0.3578 |

## 2. 资产圣经与单主参照

### 角色 (Characters)

| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |
| --- | --- | --- | --- | --- | --- |
| CHAR_ELENA | Elena Morris | • 38-year-old artisan baker, flour-dusted forearms, rolled oatmeal linen apron strap, small copper ring on left thumb | S01: Peeling cool damp linen cloth away from chilled rattan proofing basket<br>S03: Wearing charred canvas oven mitts lifting heavy matte-black Dutch oven lid | en_female_warm_narrator | hands_apron → CHAR_ELENA_bakery_v1.png |

### 场景 (Locations)

| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |
| --- | --- | --- | --- | --- | --- |
| LOC_BAKERY_BENCH | Pre-Dawn Stone-Flour Bakery Bench | • Worn beechwood butcher-block bench dusted with coarse rye flour, cool blue pre-dawn window light from left contrasting warm amber deck-oven glow on right | S01: Cool morning light reveals fine chill condensation across the floured bench<br>S04: Black steel cooling wire rack set beside warm oven glow as steam curls upward | — | bench_light → LOC_BAKERY_BENCH_v1.png |

### 道具 (Props)

| ID | 名称 | 不变量 (Invariants) | 状态时间线 (State Timeline) | 声线 (Voice ID) | 单主参照权 (Reference Authority) |
| --- | --- | --- | --- | --- | --- |
| PROP_BOULE | Country Sourdough Boule | • 900-gram round stone-milled wheat sourdough loaf, concentric rice-flour basket rings on skin, single deep crescent slash across upper shoulder | S01: Chilled raw dough resting in rattan banneton, taut pale skin dotted with tiny cold dew beads<br>S02: Turned onto parchment sheet; curved razor blade opens a crisp pale crescent ridge<br>S04: Baked deep mahogany-amber crust covered in glossy translucent micro-blisters and tall crispy ear | — | boule_stages → PROP_BOULE_stages_v1.png |
| PROP_DUTCH_OVEN | Matte-Black Cast-Iron Dutch Oven | • Seasoned matte-black heavy cast-iron round pot with brass lid knob and flour smudges along rim | S03: Piping hot pot lid lifted clear, releasing dense white steam plume around rising crust | — | dutch_oven → PROP_DUTCH_OVEN_v1.png |

## 3. 逐镜 AV 分镜表

| 镜号 / 区间 / 意图 / 来源 / 母题 | 静态起幅 / 画内资产 / 父帧 / 调度 | 运镜与动作增量 | 入镜 → 出镜与余量 | 声轨（旁白 / 对白 / 音效 / 音乐） | 后期图文叠加 |
| --- | --- | --- | --- | --- | --- |
| **S01** (00:00.0–00:04.0, 4.0s)<br>意图: Honor Row 1 visual note: reveal cold overnight dough skin with crisp morning condensation beads<br>原表行号: 1<br>原表备注: Baker lifts linen couche off a chilled proofing basket; condensation beads on dough skin<br>出处: source_fact | 起幅: Overhead angled close-up on the flour-dusted beechwood bench in cool pre-dawn window light; Elena's flour-speckled hands grip the corner of a coarse beige linen couche draped over a chilled rattan proofing basket.<br>画内资产: CHAR_ELENA, LOC_BAKERY_BENCH, PROP_BOULE<br>质检注记: Keep concentric rice-flour basket rings crisp on cold dough surface. | 运镜: Gentle downward settle 6 cm toward the chilled dough curve as the linen lifts away.<br>动作增量: Elena peels back the cool linen cloth smoothly, exposing the taut chilled sourdough skin ringed in white rice flour and glistening with microscopic cold condensation beads.<br>动作拍数: 1 beats | 入镜: Linen cloth covers the rattan basket on the beechwood bench.<br>出镜: Linen folded aside; chilled taut boule skin gleams in cool morning window light.<br>接法: cold_open<br>余量: +0.0s / +0.0s | VO [00:00.2–00:03.9]: Cold-proofing overnight [pause] transforms more than yeast speed.<br>SFX: Soft dry rustle of heavy linen cloth lifting off chilled wicker, quiet pre-dawn bakery hum.<br>Music: Minimal felt-piano pulse enters softly. | （无） |
| **S02** (00:04.0–00:10.0, 6.0s)<br>意图: First half of Row 2: carve the signature crescent ridge cleanly across firm cold-proofed dough<br>原表行号: 2<br>原表备注: Razor blade scores a clean crescent ridge; open Dutch oven releases a thick plume of white steam<br>出处: source_fact | 起幅: Low side close-up across the chilled round boule resting on crinkled parchment; Elena's right fingers hold a wooden-handle curved lame razor poised at a 30-degree angle against the pale floured dome.<br>画内资产: CHAR_ELENA, LOC_BAKERY_BENCH, PROP_BOULE<br>质检注记: Keep copper ring on Elena's left thumb steady while holding parchment edge. | 运镜: Smooth lateral glide following the steel blade arc across the dough surface.<br>动作增量: Elena draws the curved steel razor blade across the chilled dough shoulder in one decisive crescent arc; the firm cold skin holds razor-sharp edges as the pale inner crumb parts cleanly.<br>动作拍数: 2 beats | 入镜: Intact floured boule dome on parchment with curved blade touching the left shoulder.<br>出镜: Clean deep crescent score spans the dome with sharp beveled lip ready for oven spring.<br>接法: cut_on_action<br>余量: +0.0s / +0.0s | VO [00:04.2–00:09.8]: Twelve cold hours let flour enzymes break starch into simple sugars.<br>SFX: Clean whisper of stainless steel razor slicing taut chilled dough skin.<br>Music: Warm acoustic guitar arpeggio joins the felt piano. | 「12h @ 4°C Cold Retard」 @(0.78, 0.2) |
| **S03** (00:10.0–00:14.0, 4.0s)<br>意图: Second half of Row 2: cut on the crescent ridge straight into scorching cast iron and steam-fed blistering<br>原表行号: 2<br>原表备注: Razor blade scores a clean crescent ridge; open Dutch oven releases a thick plume of white steam<br>出处: source_fact | 起幅: Tight medium close-up on the seasoned matte-black cast-iron Dutch oven pulled onto a cork trivet under warm amber oven spill; Elena's charred canvas oven mitts grip the brass lid knob.<br>画内资产: CHAR_ELENA, LOC_BAKERY_BENCH, PROP_BOULE, PROP_DUTCH_OVEN<br>父帧: S02<br>质检注记: Align the crescent ear angle in S03 directly with the razor score arc in S02. | 运镜: Subtle push-in through the curling white steam onto the raised golden crescent ear.<br>动作增量: Elena lifts the heavy cast-iron lid smoothly away; a dense white steam plume billows upward, parting to reveal the expanded golden-amber crescent ear dotted with glossy heat blisters.<br>动作拍数: 1 beats | 入镜: Closed matte-black Dutch oven resting on trivet with mitts gripping brass knob.<br>出镜: Lid cleared; tall blistered golden crescent crust emerges sharply through rising steam.<br>接法: match_cut<br>余量: +0.0s / +0.0s | VO [00:10.0–00:14.0]: Those sugars blister fast once dough hits cast iron.<br>SFX: Heavy cast-iron clink followed by an immediate airy whoosh of trapped baking steam.<br>Music: Warm cello harmonic swells briefly with the steam plume. | （无） |
| **S04** (00:14.0–00:17.0, 3.0s)<br>意图: Row 3 silent sound-design beat: 3 seconds of pure crust-singing micro-crackles on the cooling wire rack<br>原表行号: 3<br>原表备注: [Silent sound-design beat] Fresh loaf rests on wire rack; amber blisters crackle audibly as steam escapes<br>出处: source_fact | 起幅: Macro side view of the deep mahogany-amber sourdough boule resting on a matte-black steel cooling wire rack; fine translucent steam ribbons drift off the blistered ear against a dark stone oven background.<br>画内资产: LOC_BAKERY_BENCH, PROP_BOULE<br>质检注记: Preserve Row 3 empty voiceover and 3-second silent acoustic highlight. | 运镜: Locked macro lens holding dead still on the glistening blisters as micro-cracks appear.<br>动作增量: Two thin hairline fissures spider quietly across the glossy amber blisters on the crust ridge as hot inner vapor escapes into cool morning air.<br>动作拍数: 1 beats | 入镜: Freshly baked mahogany boule steaming quietly on black steel wire rack.<br>出镜: Fine spiderweb hairline cracks trace across the blistered amber ear.<br>接法: audio_bridge<br>余量: +0.0s / +0.0s | SFX: Dry, delicate, unmistakable symphony of freshly baked sourdough crust singing and crackling loudly in crisp room silence.<br>Music: Music drops out completely for three full seconds so crust crackle commands full attention. | （无） |
| **S05** (00:17.0–00:25.0, 8.0s)<br>意图: Deliver Row 4 payoff: linger on the dark mahogany blistered ear and warm flour-dusted bench for a tactile closing hold<br>原表行号: 4<br>原表备注: Close macro of dark mahogany blistered ear cracking gently on the wire rack<br>出处: source_fact | 起幅: Close macro angled across the mahogany blistered crescent ear on the black wire rack; morning window light grazes translucent amber bubbles while Elena's flour-dusted knuckles rest calmly on the beechwood bench behind.<br>画内资产: CHAR_ELENA, LOC_BAKERY_BENCH, PROP_BOULE<br>质检注记: Keep lower wood area unobstructed for x=0.5, y=0.8 title card. | 运镜: Slow 12 cm pullback across the floured bench, opening dark negative space below the wire rack for end title.<br>动作增量: Elena taps the curved blistered ear lightly once with a bare knuckle, producing a hollow crisp knock, then pulls back gently as thin final steam wisps fade across dark beechwood.<br>动作拍数: 2 beats | 入镜: Macro focus locked on crackling mahogany blisters along the raised ear.<br>出镜: Whole glistening country boule centered cleanly above dark wood lower margin.<br>接法: slow_pullback<br>余量: +0.0s / +0.0s | VO [00:17.3–00:24.6]: That crisp crackle on the wire rack (sfx: oven crackle) is pure patience baked into the crust.<br>SFX: Hollow crisp knuckle tap on caramelized crust, fading delicate blister pops, soft morning street calm.<br>Music: Single warm felt-piano chord resolves cleanly and fades. | 「Stone-Milled Country Sourdough」 @(0.5, 0.8) |

## 4. 旁白与对白顺读稿

| 镜号 / 时段 | 轨别 / 说话人 | 文本内容 | 提示 / 来源 |
| --- | --- | --- | --- |
| S01 (00:00.2–00:03.9) | VO 旁白 | Cold-proofing overnight [pause] transforms more than yeast speed. | 行: 1 |
| S02 (00:04.2–00:09.8) | VO 旁白 | Twelve cold hours let flour enzymes break starch into simple sugars. | 行: 2 |
| S03 (00:10.0–00:14.0) | VO 旁白 | Those sugars blister fast once dough hits cast iron. | 行: 2 |
| S05 (00:17.3–00:24.6) | VO 旁白 | That crisp crackle on the wire rack (sfx: oven crackle) is pure patience baked into the crust. | 行: 4 |

## 5. 图文与字幕叠加清单

- **有效安全边距 (Safe Zones)**：上 8%｜右 6%｜下 14%｜左 6%（安全区坐标范围 x: [0.06, 0.94], y: [0.08, 0.86]）

| 镜号 | 镜头区间 | 叠加文字 | 译文 | 锚点 (x, y) |
| --- | --- | --- | --- | --- |
| S02 | 00:04.0–00:10.0 | 12h @ 4°C Cold Retard | — | (0.78, 0.2) |
| S05 | 00:17.0–00:25.0 | Stone-Milled Country Sourdough | — | (0.5, 0.8) |

## 6. 校验状态与 Ack 审计

| 总状态 | L1 硬阻断 | L2 待确认 | 已确认 Ack | 非阻塞建议 | 阶段指纹状态 | Stale 阶段 | 退役镜号 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **PASS** | 0 | 0 | 0 | 0 | concept:fresh / assets:fresh / shots:fresh | 无 | 无 |

### 决策日志 (Decision Log)

| 时间 | 阶段 | 决策 | 理由 |
| --- | --- | --- | --- |
| 2026-12-29T10:45:00Z | shots | Split 10-second Row 2 across S02 (scoring at cold table) and S03 (cast-iron steam burst) while keeping Row 3 strictly silent | Separates cold enzymatic prep from 250°C thermal reaction without altering a single locked word |

---

## 本脚本未检查的内容 / What this script did NOT check

- 审美高低、情绪感染力、叙事原创性与“是否真的好看”（须依赖人类判断与独立新鲜上下文 L3 盲审）。
- 商业主张、产品功能、数据指标与对比结论的事实真伪。
- 实际生成视频/静图的真实物理运动、人物五官一致性、材质真实感与跨镜视觉连续性。
- 实际成片字幕的字号、字体渲染、对比度、换行断句及各平台实机 UI 的真实裁切。
- 真实配音的语调情绪、气口听感、音画同步与人物口型对位。
