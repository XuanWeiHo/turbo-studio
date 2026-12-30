# 2026 中英去 AI 味实证与修订手册（`de-ai-slop-zh-en.md`）

> **[!CAUTION] 白熊隔离硬禁令（White-Bear Isolation Protocol）**
> **严禁在 Gate 1–3 构思或 Step 4 起草 `spec.json` 初稿期间加载本文件！**
> 心理学“白熊效应（Ironic Process Theory）”在语言模型剧本生成中已被反复验证：在起草上下文提前注入大段“禁用 AI 腔坏例子黑名单”，反而会激活这些套话的语义邻域，并把创作注意力从「物理动作、冲突阻力与具体画面」劫持成「机械躲词」，产出拧巴干瘪的稿件。
> **唯一合规加载时机**：**Step 4 初稿落盘后、进入 Step 5 成稿去味精修**，或 CLI 报出 `REVERSAL` / `BUZZWORD` / `HEDGING` L2 软门禁需要逐条裁决时。
>
> **锁稿豁免声明**：在 `from_script` 入口下，CLI 默认**不对已锁定的原始旁白（`locked_source`）触发去 AI 味骚扰**（仅当 `locked_source.check_locked_copy: true` 时审查）。严禁以“去 AI 味”为名擅改用户锁稿原文；若确实卡气口或套话过重，须先征得用户明示同意后再同步改稿并执行 `stamp --refresh-lock --reason "..."`。
>
> **相关入口**：双入口总流程见 [workflow-shift-left.md](./workflow-shift-left.md)，L3 独立盲审（同样严禁注入本文件）见 [critic-rubric.md](./critic-rubric.md)，视听物理排雷见 [craft-and-aigc-pitfalls.md](./craft-and-aigc-pitfalls.md)，规则代码见 [spec-schema.md](./spec-schema.md)，总路由见 [SKILL.md](../SKILL.md)。

---

## 一、2026 中英实证纠偏：为什么不把伪科学统计指标设为硬阻断

市面上大量“去 AI 味提示词”热衷用表面统计量当一刀切硬门槛。依据 2026 中英文开源与实证评测结果，`turbo-studio` 明确将以下 4 类高误报指标**彻底踢出硬阻断门**：

| 被证伪的硬阻断指标 | 2026 实证失效原因 | 强行当硬门禁的恶果 | `turbo-studio` 的替代做法 |
| --- | --- | --- | --- |
| **Burstiness（突发度）与句长方差** | 英文实证表明，用句长方差/Burstiness 判别 AI 文案对真实人类作者（尤其是非母语专业写作者、新闻简讯、15–30s 短视频快节奏口播）的**误报率 > 30%**。 | 逼模型把本来干脆的短句刻意搓成“一长一短交替”，读起来像故意绊脚的怪腔。 | 彻底放弃句长统计门槛；用中文 `4.5 字/秒`、英文 `140 词/分` 语速算术守真实气口。 |
| **破折号（Em-dash / `——`）频率上限** | 影视对白本、配音气口打断、英文口语插叙天然高频使用破折号；单凭出现次数无法区分 AI 套话与真实人类停顿。 | 误杀正常情绪打断与气口标注，逼出僵硬逗号连写。 | 不限破折号计数；只看破折号前后是不是套话翻案结构。 |
| **句内排比计数** | 15–30 秒商业证言、人物情绪递进与节奏收束中，二至三项短促排比本就是高频有效修辞。 | 把有力短句剁碎成干瘪流水账。 | 不禁排比；由 L3 盲审结合画面判断是“推进节奏”还是“车轱辘空话”。 |
| **纯文本钩子打分器（Hook Scorer）** | 2026 公开实证显示，纯文本启发式钩子打分器在区分“合格好脚本”与“高留存爆款”上的 **AUC 仅 ~0.56**（接近抛硬币）。 | 讨好打分器只会自动批量生产“震惊！99%的人都不知道……”类廉价标题党。 | 禁用钩子分数；靠 [creative-elevation.md](./creative-elevation.md) 的反常识物理破冰与 [critic-rubric.md](./critic-rubric.md) 静音看画检验开头。 |

**核心原则**：CLI L2 只拦截**高置信、低误报的套话与空词模式**（`REVERSAL`、`BUZZWORD`、`HEDGING`），且默认前置剥离**技术术语反黑名单**；保留人工逐条 `ack` 裁决权——宁可放过一句边界语境给 L3 盲审看，绝不误杀一句有力的人话。

---

## 二、中文高置信 AI 腔清单（改前 / 改后 / 保留例三元组）

以下 5 类中文高频 AI 腔（前 3 类对应 CLI L2 规则，后 2 类供 Step 5 人工精修），每条均锚定 **「柜台交钥匙」** 与 **「单手开包扣」** 给出完整三元组。

### 2.1 翻案腔「不是…而是… / 并非…而是…」（映射 L2 `REVERSAL`）

AI 写独白和商业口播最爱用廉价二元对立充当“深刻洞察”，十句里有八句只是把本来一句能说清的物理事实硬拧成哲学鸡汤。

- **改前（AI 味翻案）**
  - 「柜台交钥匙」旁白：“他交出去的**不是**一把钥匙，**而是**三年回不去的青春。”
  - 「单手开包扣」口播：“这枚扣件解决的**并非**一次开包动作，**而是**都市人手忙脚乱的焦虑。”
- **改后（落地物理动作或直说事实）**
  - 「柜台交钥匙」：整句删掉，直接留白给画面——陈默摘下蓝橡皮筋套回食指，裸钥匙落盘发出“嚓——”一声；若需台词，老周只问：“402 押金退微信还是现金？”
  - 「单手开包扣」：“右手端着热美式不用放下，左手大拇指往侧边一拨，包扣咔哒弹开。”
- **保留例（Keep｜正当用法，可写明理由 `ack`）**
  - 「单手开包扣」工程纠偏：“它**不是**靠强磁硬掰，**而是**大拇指侧推 15° 解除机械卡位，垂直拉扯 8 公斤也不会误开。”（用于澄清真实机械防误开原理，去掉了对比就会产生结构误解。）

### 2.2 商业空词与塑料吹捧（映射 L2 `BUZZWORD`，含技术术语反黑名单）

典型高危词：`赋能`、`抓手`、`闭环`、`高级感拉满`、`颠覆性革新`。它们不指向任何可拍摄物体，只暴露稿件没想清楚真实卖点。

- **改前（商业空词堆砌）**
  - 「单手开包扣」口播：“用**颠覆性革新**的磁吸设计**赋能**极简通勤，把单手开合做成你的效率**抓手**，实现顺畅体验**闭环**，**高级感拉满**。”
- **改后（换成可拍实体 + 可核验细节）**
  - 「单手开包扣」：“哑光黑喷砂铝扣配 3 条侧推防滑槽，单手盲拨 0.5 秒弹开，刷完卡顺手一贴自动咬死，手里的热美式一滴不洒。”
- **保留例（Keep｜技术术语反黑名单，CLI 前置剥离或正当 `ack`）**
  - **工控/机械真术语**：`闭环控制`、`反馈闭环`、`伺服闭环`、`机械抓手`、`末端气动抓手`（例如自动化产线测试短片：“测试台用气动**机械抓手**连续模拟 5000 次侧推，配合力度传感器形成**闭环控制**，记录每次脱扣阻尼。”——CLI 内置反黑名单自动剥离此类真技术复合词，不误报）。

### 2.3 辩证对冲与骑墙语（映射 L2 `HEDGING`，全片累计 `>= 2` 次触发）

典型高危词：`换言之`、`某种程度上`、`不可否认的是`、`与其说…不如说…`。AI 为了显得“客观全面”，总爱在句子开头先垫一层免责海绵，瞬间泄掉脚本锐度。

- **改前（骑墙注水）**
  - 「柜台交钥匙」解说：“**不可否认的是**，退租只是一件小事；**换言之**，**某种程度上**陈默留下的只是一点习惯。”
  - 「单手开包扣」口播：“**不可否认的是**，传统插扣也很牢固，但**与其说**它在防盗，**不如说**它在早高峰故意为难单手提咖啡的人。”
- **改后（砍掉垫话，直接给结论或动作）**
  - 「柜台交钥匙」：“退租手续只要两分钟，但他把缠在钥匙上的旧蓝橡皮筋摘了下来，套回自己手指。”
  - 「单手开包扣」：“传统双按插扣牢是牢，可早高峰你一手端着热美式，根本腾不出第二只手去掰它。”
- **保留例（Keep｜单次性格化对白，且全片不泛滥）**
  - 「柜台交钥匙」人物对白（仅出现 1 次）：“周叔，那把备用钥匙……**某种程度上**算我弄丢了，押金里扣吧。”（刻意塑造角色撒谎掩饰时的犹豫吞吐；且全片累计 `< 2` 次不触发 `HEDGING`。）

### 2.4 宏观升华尾句与空洞说教（人工软查重点）

AI 极其害怕在“一个具体小动作”处干脆结束，总忍不住在最后一镜补一句人生格言或品牌升华，瞬间把前 25 秒攒出的锋芒稀释成廉价鸡汤。

- **改前（画蛇添足升华尾）**
  - 「柜台交钥匙」终镜旁白：“有些告别，注定让人成长；走出这扇门，每一段旅程都将迎来新的可能。”
  - 「单手开包扣」终镜字卡与旁白：“重新定义你的都市出行哲学，让每一个清晨从容启程。”
- **改后（用具体物理余波收尾）**
  - 「柜台交钥匙」：零旁白。老周蓝圆珠笔在台账「402」上利落划一道横线，玻璃窗倒映出陈默走远后空下来的街角。
  - 「单手开包扣」：闸机“滴”一声翻绿，包盖顺手一贴“咔哒”回吸，林夏步伐不停汇入出口人流；屏幕安全区角标只留产品名与实测参数“单手侧推 15° 快拆”。
- **保留例（Keep｜有真实人物反讽语境）**
  - 剧情片里刻意借电台广播或墙面褪色标语制造反讽：物业值班台旧收音机里远远飘出一句俗套电台广告“迎接崭新每一天”，画内陈默正低头猛抠那圈勒进旧钥匙缝里的发白橡皮筋（声音是俗套背景噪音，画面用物理动作反讽它，且不作为作者自己的总结陈词）。

### 2.5 情绪直译与伪精准感官堆砌（人工软查重点）

典型表现：`空气仿佛凝固了`、`眼中闪过一丝不易察觉的复杂情绪`、`极致的丝滑体验`、`满满的治愈感`。这些词摄影机拍不出来，演员也演不出来。

- **改前（拍不出的情绪直译）**
  - 「柜台交钥匙」视觉/对白说明：“**空气仿佛凝固了**，陈默**眼中闪过一丝不易察觉的失落与释然**，将钥匙缓缓交出。”
  - 「单手开包扣」口播：“为你带来**极致丝滑的顺手体验**，一秒解锁**满满的通勤松弛感**。”
- **改后（翻译成摄影机拍得出的物理状态）**
  - 「柜台交钥匙」：“柜台冷茶杯口不再冒热气。陈默捏着红牌「402」的手在托盘上方悬停半秒，拇指松开，钥匙砸进不锈钢盘弹跳半下。”
  - 「单手开包扣」：“大拇指往侧边轻拨 1.5 厘米，包扣脆响弹开，右手九分满的热美式杯沿那滴咖啡珠纹丝不动。”
- **保留例（Keep｜角色戏仿或反差台词）**
  - 商业吐槽短片开场故意念一句竞品广告牌上的空话：“包装盒上写着‘极致丝滑’，可我手里端着美式掰了三秒还是纹丝不动。”（把空洞套话作为被拆穿的对象引出，紧跟真实打脸实证。）

---

## 三、英文高置信 AI 腔清单（Before / After / Keep 三元组）

面向 `language: "en"` 与 `"bilingual"` 项目，以下 5 类英文高频 AI 腔同样采取三元组校准（前 3 类直接对应 CLI L2 规则，后 2 类用于 Step 5 人工清剿）。

### 3.1 Reversal Formula: `Not X, but Y` / `It's not just X — it's Y`（映射 L2 `REVERSAL`）

- **Before（改前）**
  - *Handing Over the Key*: `"He's not just returning a brass key — he's closing a chapter of his life."`
  - *One-Handed Bag Buckle*: `"This isn't merely a buckle; it's a smarter way to move through the city."`
- **After（改后）**
  - *Handing Over the Key*: Cut the VO completely. Hold on his thumb slipping the faded blue rubber band off the `402` brass key before letting the bare metal drop onto the steel tray.
  - *One-Handed Bag Buckle*: `"Hold your hot Americano. Nudge the side latch with one thumb—click, open."`
- **Keep（保留例｜物理边界澄清，可正当 `ack`）**
  - *One-Handed Bag Buckle (engineering callout)*: `"It does not pull straight open; it releases only when your thumb slides the side channel 15 degrees, holding 8 kg under vertical load."`（明确区分“直拉不开”与“侧滑才开”的安全防盗物理机制。）

### 3.2 Corporate Buzzwords: `game-changing`, `seamless`, `synergy`, `revolutionary`, `empower`（映射 L2 `BUZZWORD`，含英文技术反黑名单）

- **Before（改前）**
  - *One-Handed Bag Buckle*: `"A **game-changing**, **revolutionary** magnetic latch that creates **seamless** **synergy** and **empowers** your morning commute."`
- **After（改后）**
  - *One-Handed Bag Buckle*: `"Bead-blasted aluminum latch with three side ridges. Thumb-slide open in half a second, snap-shut on contact, zero coffee spilled."`
- **Keep（保留例｜英文技术术语反黑名单，CLI 前置剥离或正当 `ack`）**
  - **工程与材料真术语**：`seamless steel pipe`、`seamless stainless tube`、`seamless welding`、`seamless knit shell`、`closed-loop feedback`（例如五金或服装工艺片：`"The luggage frame uses **seamless steel** tubing bent from a single wall section."`——CLI 自动剥离 `seamless + steel/pipe/tube/loop` 等工业复合词，严禁误杀真实材质名词）。

### 3.3 Hedging & Throat-Clearing: `in other words`, `to some extent`, `arguably`, `in a sense`（映射 L2 `HEDGING`，全片累计 `>= 2` 次触发）

- **Before（改前）**
  - *Handing Over the Key*: `"**To some extent**, leaving Room 402 was overdue. **In other words**, he was **arguably** already gone months ago."`
  - *One-Handed Bag Buckle*: `"**In a sense**, two-handed clips work fine—**to some extent**, until rush hour hits."`
- **After（改后）**
  - *Handing Over the Key*: `"His bags were packed by Tuesday. The rubber band on the key was the last thing left."`
  - *One-Handed Bag Buckle*: `"Two-handed pinch clips work great—right up until one hand is locked on scalding coffee at the turnstile."`
- **Keep（保留例｜单次符合角色身份的克制表达）**
  - *Courtroom / Documentary interview (single hit across script)*: `"We tested 40 clips; **arguably** only two survived cold rain with wet gloves."`（单次合规限定词，且全片 `< 2` 次不触发 `HEDGING`。）

### 3.4 AI Poetic Clichés: `testament`, `tapestry`, `elevate`, `redefine`, `quietly whispers`（人工软查重点）

- **Before（改前）**
  - *Handing Over the Key*: `"The worn brass key stands as a **testament** to three winters **woven into the tapestry** of Room 402."`
  - *One-Handed Bag Buckle*: `"**Elevate** every subway run and **redefine** effortless carry."`
- **After（改后）**
  - *Handing Over the Key*: `"Three winters wore the brass teeth bright white. Only the blue rubber band still grips."`
  - *One-Handed Bag Buckle*: `"One thumb opens it; gravity snaps it back shut before the turnstile bar clears."`
- **Keep（保留例｜字面本义实物用法）**
  - 博物馆织物修复片里指真实挂毯：`"Dust clings to the 17th-century wool **tapestry**."`；或货梯工程片指真实抬升：`"Hydraulic pistons **elevate** the loading deck 1.2 meters."`（回归具体字面物理含义时绝不误伤）。

### 3.5 Unfilmable Micro-Emotion Directions（人工软查重点）

- **Before（改前）**
  - *Handing Over the Key* (`keyframe_spec` / `motion_spec`): `"**A flicker of quiet resolve crosses his face** as **the unspoken weight of three years hangs in the air**."`
- **After（改后）**
  - *Handing Over the Key* (`keyframe_spec` / `motion_spec`): `"Chen Mo keeps his eyes on the steel tray, pulls the blue rubber band onto his left index finger, and slides the bare `402` key 10 cm toward the ledger."`
- **Keep（保留例｜仅放 `dialogue[].delivery_cues` 给配音演员听）**
  - 仅在声轨提示位 `delivery_cues: "flat, restrained, slight pause before the room number"` 指导配音员语气，**绝不混入纯视觉字段**。

---

## 四、成稿后去味四步手术流与双语译文防回流

进入 Step 5 去味精修时，按下面 4 步快刀处理（不回头推翻骨架）：

1. **先判锁稿归属**：命中规则的句子如果在 `from_script` 的 `locked_source` 内，默认**不动原文**；只有未锁定文本（新写对白、`from_scratch` 旁白、字卡 `overlays`、商业 `hook_variants`）才直接动刀。
2. **再核反黑名单与保留例**：CLI 报出 `REVERSAL` / `BUZZWORD`（命中具体字段路径）或 `HEDGING`（命中 `project`）时，先对照本文“保留例（Keep）”判断它是不是真实工程术语或刻意性格台词——是则按 `{ rule_id, target, reason }` 逐条写明具体理由填入 `acks[]`（严禁通配符或泛词），绝不盲目乱改把真技术词改歪；不是则立刻删掉空词，替换成具体实物动作或实测数字。
3. **试删结尾说教与垫话**：把每段旁白的最后半句和开头前 4 个字盖住再读一遍——如果盖住之后意思不仅没丢反而更干脆（例如砍掉“某种程度上”“重新定义你的通勤”），直接删。
4. **双语项目专查 `translation` 回流**：`language: "bilingual"` 项目极容易出现“中文主轨写得很利落，英文 `translation` 却顺手滑出 `seamless / elevate / not just... but...`”的翻译腔回流。修完主轨后务必单拎出 `spec.md` 第 4 视图「旁白与对白顺读稿」的英文栏通读一遍，保证中英双栏同等锋利且双语取 `max(主轨, 译文轨)` 后不超镜长。
