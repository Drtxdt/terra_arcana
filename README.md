# 泰拉秘仪 / Arcana of Terra

**非官方同人占卜网站用卡面企划 · 78 张 Rider–Waite–Smith 塔罗牌 · 初版设计与生产资料**

## 本地启动

在仓库根目录运行 `python -m http.server 8765 --bind 127.0.0.1 --directory web/public`，打开 <http://127.0.0.1:8765/sandbox/>。

## 代码审查入口

| 范围 | 路径 |
| --- | --- |
| 洗牌、牌阵、解读和交互 | [web/public/sandbox/src](web/public/sandbox/src/) |
| 浏览器发布用数据 | [web/public/sandbox/data](web/public/sandbox/data/) |
| 正逆位原稿与生产牌库 | [catalog](catalog/) |
| 导出与美术生产工具 | [tools](tools/) |
| 网站单测、浏览器回归与美术数据测试 | [web/tests](web/tests/) · [tests](tests/) |
| 离线缓存与早期六牌原型 | [offline.js](web/public/sandbox/offline.js) · [legacy](web/public/legacy/) |

## 已交付内容

- `docs/art_bible.md`：全部 78 张的独立美术提案，每张均包含角色身份锁定、原始韦特象征、泰拉化改造、镜头与色彩、PRTS 链接。
- `catalog/cards.json`：78 条结构化数据，含角色与塔罗的配对、正/逆位关键词等，可用于网站牌库。
- `prompts/*.txt`：**78 份已导出的**完整双语图像生成提示词；可直接复制使用，也可批量使用。
- `catalog/prompt_index.csv`：提示词索引。
- `tools/produce.py`：纯 Python 标准库的图像生产 CLI，**默认只导出文本，不会联网或产生 API 费用**。只有增加 `--execute` 才会发起付费图像 API 请求。
- `catalog/qa_template.csv`：为 78 张卡设定的人物、韦特象征、创新程度、构图、缩略图效果、数字正确性的人工审查表。
- `tools/build_catalog.py`、`tools/enrich_cards.py`：设定生成与数据增强的源脚本。现有 `catalog/cards.json`、设定集和 prompt 均已生成，无需先运行这些脚本。

所有 78 个主角互不重复。大阿尔卡那 Strength=VIII，Justice=XI。大阿尔卡那 22 张，权杖/圣杯/宝剑/星币各 14 张。

## 美术生产总原则

1. **身份不变**：角、兽耳、尾巴、发型、配色、服饰结构、惯用器械优先对应核对后的立绘。不要靠模型记忆赌角色长相。
2. **塔罗可读**：保留 Rider–Waite–Smith 的叙事结构，但不逐像素复刻历史画面。数字牌要有**可数的准确花色物件数量**。
3. **故事在泰拉发生**：人物与道具必须有社会、职业和地点上的动机；不能把牌义转译为无意义源石爆炸。
4. **图文分离**：图像模型只画没有边框和文字的主场景；统一编号、牌名、画框、背面用浏览器 SVG/CSS 或后期设计软件添加。
5. **正/逆位不重新作图**：网站旋转一张成品卡并在解读中切换关键词；78 张画面足够。
6. **梗概不等于游戏正史**：人物的寓言化场景是创作演绎，避免声称官方剧情已经发生该事件。

画风建议：细铜版蚀刻线 × 控制饱和度的矿物水彩 × 精准的日系奇幻角色造型；调色倾向为权杖赤金、圣杯银蓝、宝剑冷钢、星币古铜绿，大阿尔卡那独立配色。

## 生产工作流：先小样，再铺开

**第0步·合法角色参考**：建立 `references/characters/MA02.png` 等文件，每张提供1张有权用于当前用途的人物身份参考。可选：`references/style/major.png`、`wands.png`、`cups.png`、`swords.png`、`pentacles.png`；风格参考应当没有角色人物或复杂场景。原游戏立绘、PRTS 的游戏素材版权属于原权利方；不要将其放入公开仓库或随本资料包传播。

**第1步·风格校准**：先做 6 张测试：`MA02` 初雪、`MA13` 归溟幽灵鲨、`WA06` 耀骑士临光、`CU07` 塑心、`SW10` 黑键、`PE08` 森蚺。每张先用 GPT Image 2.6 Flare 生成低/中档 2–3 个候选。选出能坚持使用的线条、纸张、人物比例和背景叙事规则。

**第2步·角色逐张试作**：优先所有22张大阿尔卡那（视觉差异最大），再做四组各14张。维持一张牌一组独立的身份参考和故事锚点。避免一次无审查地提交78张正式高质量渲染。

**第3步·正式成品**：审核候选构图后，使用 GPT Image 2.6 Sunburst 与身份参考进行高质量生成或定向编辑。不要把已有精二卡面整幅重绘当成终稿；卡图必须具有原创叙事。

**第4步·半自动审查与人工终审**：审查 `catalog/qa_template.csv`。注意**视觉模型数物件不一定可靠**，尤其「7根杖、9只杯、10把剑、十枚星币」建议在矢量覆层或分区遮罩中补齐正确数量。对每张图片记录版本、模型、输入参考、费用与错误类型，单张最多尝试固定次数后转人工修图。

**第5步·统一装帧**：利用单独的 SVG 模板后期叠加英文/中文名、罗马数字、花色图案与框线。网页端用 webp/avif 缩略图+高质量原图；如有实体卡需求，再按印厂出血、安全区、CMYK、300dpi 的实际规格输出。

## Python CLI（只导出 prompt，不产生 API 费用）

```bash
cd terra_arcana
python tools/produce.py --all
python tools/produce.py --ids MA02,MA13,CU07
```

默认只写入 `prompts/*.txt` 和索引。生成 API 调用只在明确加入 `--execute` 后进行。

### 用户亲自批准 API 花费后再运行

Linux / macOS / WSL:

```bash
export OPENAI_API_KEY="YOUR_API_KEY"   # 不要提交至 git，不要放进前端
python tools/produce.py --ids MA02,MA13,CU07 --stage draft --model gpt-image-2.6-flare --jobs 2 --execute
python tools/produce.py --ids MA02 --stage final --model gpt-image-2.6-sunburst --jobs 1 --execute
```

Windows PowerShell:

```powershell
$env:OPENAI_API_KEY = "YOUR_API_KEY"
python tools/produce.py --all                         # 不收费
python tools/produce.py --ids MA02,MA13,CU07 --stage draft --model gpt-image-2.6-flare --jobs 2 --execute
```

**注意**：`--stage final` 默认**必须**有 `references/characters/<卡牌ID>.png` 的授权人物身份参考，避免角色走形。无参考的草稿也会调用 `/v1/images/generations`，但通常只能用来试构图。带参考的生成会使用 `/v1/images/edits`。脚本只作生产初版示范，第一次小额调用必须核对你的组织模型权限、API 请求格式、返回 usage、实际费用和官方最新文档。部分组织还需完成 Organization Verification。

**参数**：`--stage draft|final`、`--quality low|medium|high|xhigh|max`、`--complexity low|medium|high`、`--size 1152x1984`、`--variant v2`、`--limit 6`、`--jobs 2`；重跑已有图片需明确 `--force`。图片和成本记录按 `output/<stage>/<model>/` 保存。不要关闭和重新提交网络超时后无法确认状态的请求，先检查生成与账单，避免重复花费。

## Batch API 与赠送额度

- 2026-11-21 官方 Batch 文档明确列出 GPT Image 2.5 Flare/Sunburst 的批量生图/编辑支持，标准 Batch 价格可享约50%折扣，处理窗口最长24h。**不能由此推断 GPT Image 2.6 Batch 已被明确支持**。本 CLI 对 2.6 采用较低客户端并发，而不是假装启动了 Batch API。等官方文档明确 2.6 才考虑切换。
- Pro 100 符合福利条件并领取后，**完整月度周期** API 赠送额度为 `$100`，首次按剩余计费时间折算；需该付费订阅已满7天、双端账户/组织持有者要求满足且正确领取。不表示当前账号自动到账、不无限使用，也不与 ChatGPT 订阅额度合并。
- 优先试作6张，记录单张的实际 input/output tokens 后再推算78张。当前标准费率示例是文本输入 $5/百万 token、图像输入 $8/百万、图像输出 $30/百万；**不是每张固定价格**，高分辨率与质量、参考图输入都会影响费用。以实际模型账单为准。
- 预算分配建议：6张风格测试占约10%；22张构图审核25%；正式牌面50%；局部修复10%；预留5%。这是工作量预算，不是预计实际美元费用。

## 质量验收

每张用0–5分评审 5 个维度：
- `identity` 人物身份准确：必须 ≥4，否则直接不收。
- `rws_symbol` 核心韦特牌义是否可读：必须 ≥4。
- `terra_originality` 是否为泰拉世界的独立场景：必须 ≥4。
- `composition` 镜头、动作与空间关系：≥3。
- `print_readability` 缩到手机卡片后能否读懂：≥4。

另有硬性检查：数字牌花色道具的**确切数量**、人物手/脚/角/耳/尾是否正确、衣服与武器是否归属对、画面无文字/Logo、主要人物没有被卡名安全区遮挡、是否误导为已发生的正史。任一硬性失败则先修复，不用平均分抵消。

## 编辑牌桌文案

[统一文案原稿](catalog/meanings.json) 管理主牌桌的界面文字、牌阵标签、跨牌段落、78 张牌的双向解释和来源记录。改文案后在仓库根目录运行 `python tools/export_readings.py`，一并提交生成的静态数据和页面标签。浏览器读取本地文件；用户的问题不参与资料下载。

| 修改内容 | 原稿位置 |
| --- | --- |
| 标题、表单、状态提示、牌阵名称 | `copy.ui`、`copy.controls`、`copy.states`、`copy.roles`、`copy.spreadNames` |
| 阅读标题、牌位职责、按牌阵组织的概览 | `copy.reader`、`copy.roleNotes`、`copy.relations` |
| 单牌稿、符号、干员构图 | `cards.<ID>` 下的 `symbol`、`terra`、正逆位各自的 `essay`、`limit`、`hinge` |
| 学业、职业、关系、选择、成长的逐牌情境 | `cards.<ID>.upright.applications` 与 `reversed.applications` |
| 参考资料与署名 | `sources` 和各牌的 `sourceIds`、`modern`、`historical` |

两份开放数据固定到具体提交。维护者可以运行 `python tools/import_reading_sources.py --check` 联网核对；去掉参数会重新导入参考字段。原典英文与本作的现代解读分别展示。早期六牌原型保留历史界面。

运行 `node tools/render_reading_samples.mjs` 可重放六组已记录的抽牌，并更新[深度解读校样](docs/reading-samples.md)。

[牌桌视觉验收](docs/visual-review/README.md)收录六种视口的实测牌宽，以及抽牌、完整牌阵、阅读和图鉴的浏览器截图。

## 离线解读

网站源码与测试由本仓库统一管理，位于 `web`。入口是 `public/sandbox/index.html`。在该目录运行 `python -m http.server --directory public` 后，可以在本地浏览器打开 `/sandbox/`。

牌桌以浏览器安全随机源洗牌，每张牌独立掷一次正逆位。选中的牌从剩余牌堆移除。九种牌阵共用配置、桌面和移动端布局。用户主动保存离线资源后，可在该浏览器离线打开牌桌。问题和本局结果仅保留在页面内存中。

`catalog/meanings.json` 保存 78 张牌的双向解读。修改内容后，在美术仓库执行 `python tools/export_readings.py web/public/sandbox/data/meanings.json`，将牌义、关键词与花色导出至站点。根仓库检查运行 `python -m unittest discover -s tests`，站点单测运行 `npm test`，浏览器回归运行 `python tests/browser.py`（需 Playwright 和 Chromium）。

## 权利与公开发布的现实问题

经典 Rider–Waite–Smith 牌面是1909年 Pamela Colman Smith 所创，原始早期画面在美国等多地已进入公有领域；**不能直接推断所有现代重绘/重新上色版本都可用**。

但《明日方舟》人物设计、美术资产和商标仍受原权利方保护。即使由图像模型重新绘制，包含可识别的现成角色也可能构成衍生创作；**拿到 API 额度并不等于拿到 IP 授权**。PRTS 的文字、资料授权和其引用的游戏美术素材不要混为一谈。先做明确标注的非官方、非商业、非侵权宣传的私人试验；公开上线尤其是广告、订阅、卡牌售卖、实体打印和营销用途前，核查权利方政策并在必要时获得许可。不能保证非商业就一定允许。

## 官方文档和参考

- OpenAI API credits benefit: https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions
- GPT Image API: https://developers.openai.com/api/docs/guides/image-generation
- Batch API: https://developers.openai.com/api/docs/guides/batch
- Models and pricing: https://platform.openai.com/pricing/
- PRTS: https://prts.wiki/w/干员一览
- 韦特公有领域原始牌面（核查特定图片的授权）：https://commons.wikimedia.org/wiki/Category:Rider-Waite-Smith_tarot_deck
