# 仓库联动规则

【用户决定】2026-11-14 确认启用；每次改动前读取本文件及命中的细则，改动后按触发表自查。本规则不授权提交、推送或部署。
顶栏保留“下滑隐藏、上滑显示”；标签先自动提取并提出建议，由用户修正／确认后落地。依据及后续建议见 [确认记录](docs/rules-review.md)。

## 项目概览

- 【已核实】Astro 7、TypeScript、Markdown 静态博客；依赖与渲染配置见 [package.json](package.json)、[astro.config.mjs](astro.config.mjs)。
- 【已核实】论文、算法／I/O、837 学习笔记为三个内容集合；加载范围与 schema 见 [src/content.config.ts](src/content.config.ts)。
- 【已核实】公开数据供目录、首页、搜索、RSS、sitemap 及首次发布活动复用，入口见 [src/lib/blog.ts](src/lib/blog.ts)、[src/lib/study.ts](src/lib/study.ts)。
- 【已核实】GitHub Pages 工作流构建 `dist/`；本地构建不发布。见 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)。

## 常用命令

【已核实】依据 [package.json](package.json)、[README.md](README.md)、[部署工作流](.github/workflows/deploy.yml)。CI 使用 Node.js 22；测试依赖构建产物，先 build 后 test。

```sh
npm ci                  # 需要安装依赖时执行
npm run dev             # 开发服务器
npm run build           # astro check && astro build
npm test                # Node 测试，包含 dist 检查
git diff --check        # Git 补丁空白检查
npm run preview         # 预览已构建的 dist
```

## 验证分级（节省 Token）

【用户决定（2026-12-05）】按改动范围选择校验深度（混合改动从高，被脚本／测试读取的文档或笔记按代码处理；跳过校验时用一句话说明即可）：

| 改动范围 | 校验命令 |
|---|---|
| 说明文档（`AGENTS.md`、`README.md`、`docs/` 等） | 不运行任何校验 |
| 文章／笔记的纯正文文字（未改前置字段、文件名、链接、图路径、公式、内嵌组件） | 不运行任何校验 |
| 文章 Front Matter、文件名、链接、图／SVG 路径、公式或内嵌组件 | 仅 `npm run build` |
| 代码（`src/` 脚本／页面／组件／数据）、样式、配置、依赖、测试及会被测试读取的资源 | `npm run build && npm test && git diff --check` |

## 联动触发表

【用户决定】改动前检查 Git 状态并保护已有修改；改动后逐行判断适用性。【已核实】代码事实与【用户决定】规则分开标注，未确认建议不当成已批准数据。

| 改动类型 | 必须同时做的事 | 验证方式 |
|---|---|---|
| 【用户决定】新增／修改目录知识点标签 | 先从正文自动提取标签及归类建议，交用户修正／确认后维护 [knowledge-entries.json](src/data/knowledge-entries.json) 与唯一 [tags.json](src/data/tags.json)；字符串逐字一致，按 [标签规则](docs/tag-taxonomy.md) 归类；不改原文章 tags，不自动替换已确认数据。 | 【已核实】[knowledge-tags.ts](src/lib/knowledge-tags.ts) 对缺项报错、未使用项警告；build + test，并看目录、文章与全局列表。 |
| 【用户决定】新增类别／修改类别颜色 | 类别扩展须先问用户；批准后同步 [类别定义](src/lib/knowledge-tags.ts)、CSS 浅深色变量、图例，以及 [标签规则](docs/tag-taxonomy.md) 和 [设计令牌](docs/design-tokens.md)。 | 【已核实】[KnowledgeDirectory](src/components/KnowledgeDirectory.astro) 从类别定义生成图例；build + test，浅／深色检查标签与图例同色。 |
| 【用户决定】正文最大宽度／顶栏高度或显隐变化 | 按 [设计令牌](docs/design-tokens.md) 重算图例断点；同步 [CSS](src/styles/knowledge-tags.css) 与 [matchMedia](src/scripts/knowledge-directory.ts)；复核 `--header-h` 实测与 `--header-offset`、锚点及 TOC。 | 【用户决定】1100 / 1208 / 1280 / 1440px 各验一次，并测实际断点两侧；顶栏、图例、浮钮互斥规则与正文宽度均正确。 |
| 【用户决定】新增／修改学习笔记 | 按 [笔记规则](docs/notes-rules.md) 校验 schema、稳定 studySlug、subject、章节和 order；核对目录条目与独立标签；新制／重构 SVG 遵循 [笔记设计规范](src/content/837考研/笔记设计规范.md) 第 5 节。按 [热力图规则](docs/heatmap.md) 区分首次发布、实质更新与不计数修改。 | 【已核实】[study.ts](src/lib/study.ts) 自动分组计数；build + test（含 [svg-style.test.mjs](tests/svg-style.test.mjs)），查看所属模块／章节、上下篇、全局标签展示、搜索与对应活动日期。 |
| 【用户决定】新增／修改技术笔记 | 按 [技术笔记规则](docs/notes-rules.md#技术笔记) 放入正确集合，保留原 ID／URL、完整 title、日期与原始 tags（**有意变更例外**：按用户要求彻底移除原考试来源标签，其余 tags 保留）；核对归档、搜索、RSS、sitemap；按热力图规则判断是否手工补记录。 | 【已核实】[blog.ts](src/lib/blog.ts) 统一公开过滤与日期排序；build + test，技术归档与文章可访问，首次发布没有重复手记。 |
| 【用户决定】任何会影响热力图的改动／提交 | 【用户决定（2026-11-18）】改为构建期共享自动构建（[activity-data.ts](src/lib/activity-data.ts) + [activity-git.ts](src/lib/activity-git.ts)）：`buildDate` 与 Git 提交统一按 `Asia/Shanghai` 归日；文章首发继续取 `pubDate`（`paper`/`tech`/`study`），Git 历史经 [heatmap-filter.ts](src/config/heatmap-filter.ts) 过滤后自动产生 `revision`（修改已有笔记）与 `site`（功能更新），每次提交每类最多计 1 次；首页仅展示内容 4 类（去掉“功能更新”图例与灰色格子），`/about/` 展示全 5 类且同日 `site` 计色封顶 1 次、明细全保留；CI/本地须完整历史（`fetch-depth: 0`，浅克隆报错中止）。步骤见 [热力图规则](docs/heatmap.md) 与 [过滤规则](docs/heatmap-filter.md)。 | 【已核实】[activity.test.mjs](tests/activity.test.mjs) 检查 `Asia/Shanghai` 窗口边界、过滤、浅克隆保护、同日 `site` 封顶、聚合及 `/about/` 完整热力图；build 后 test；核对首页（34/22 周）与 `/about/`（53 周+年份切换）格子、筛选、明细及计数。 |
| 【用户决定】首页或前端脚本／React 岛改动 | 遵守 [前端规范](docs/frontend-conventions.md)：React 只用于 `src/components/islands/*.island.tsx`，首页仅桌面端（`client:media="(min-width: 900px)"`）挂载 `GradientWaves`、`ActivityHeatmap` 与原版 ReactBits `CardSwap`（含经用户批准安装的 `@hugeicons/react` 与 `@hugeicons/core-free-icons`），手机端 `< 900px` 不加载舞台与上述 React 岛 JS；`/about/`、`/blog/`、`/study-notes/` 统计卡按用户第 3 轮批准挂载 `CountUp`（`client:visible`）；存储键统一维护在 [storage-keys.ts](src/lib/storage-keys.ts)；文章与目录页严禁引入 React；首页 JS gzip 提醒线 `100 KB`。 | 【已核实】[frontend-conventions.test.mjs](tests/frontend-conventions.test.mjs) 检查静态导入边界、非首页白名单隔离与存储键唯一性；build + test。 |
| 【用户决定】设计令牌（字号／圆角／颜色） | 同步 [设计令牌](docs/design-tokens.md)，复用 [global.css](src/styles/global.css) 与 [knowledge-tags.css](src/styles/knowledge-tags.css)；不要把目录标题 22px 误用于全站标题。 | 【用户决定】浅／深色及窄屏视觉检查；目录标题 22px、标签 12px／400 的层级保持，触屏标签不小于 32px 高。 |
| 【用户决定】知识点展示、文章模板或搜索变化 | 复核同一份标签在目录、文章、首页、全局列表／时间线、搜索候选中的联动；保留 SEO 描述与原始 tags，避免嵌套交互元素。见 [笔记规则](docs/notes-rules.md)。 | 【已核实】[knowledge-tags.test.mjs](tests/knowledge-tags.test.mjs)、[site-search.test.mjs](tests/site-search.test.mjs)；再看原生跳转、URL 筛选、键盘及无 JS 阅读。 |
| 【用户决定】仅格式／空白／Front Matter 元数据／规则文档维护 | 【已核实】[heatmap-filter.ts](src/config/heatmap-filter.ts) 已排除纯空白/极短 `.md` 勘误及 `docs/`、`AGENTS.md` 等元文档，不会触发 `revision` 或 `site` 计数；仍禁止改写 `pubDate` 制造更新。 | 【用户决定】确认无额外活动与意外正文修改；检查新增文档路径和补丁，按影响范围说明未运行的验证。 |

## 完成定义

【用户决定】每次改动：

1. 只实施已授权范围；保护已有修改、正文与资源，未经确认不改日期、URL、分类，不新增依赖或清理无关文件。
2. 按「验证分级」执行对应校验并报告结果，跳过校验时用一句话说明；检查新增未跟踪文件，不能把未跟踪文件遗漏当成检查通过。
3. （2026-12-05 更新）不主动启动预览服务器或调用浏览器子代理，仅在用户明确要求时做浏览器测试；若改动涉及布局、样式或交互且确需实测，先用一句话说明要测什么并等用户同意。界面视觉由用户自主验收，回复末尾列出**最多 3 个**需手动检查的点（触发表中未运行的界面验收项标明原因即可）。
4. 每次完成改动后，回复末尾必须附「联动清单结果」：对照触发表逐项标记 已做 / 不适用 / 未做（并说明原因）。有任何一项未做（且未按第 3 条豁免由用户验收），不得声称任务完成。

## 规则维护要求

【用户决定】工作流发生变化时，必须在同一次提交中更新 AGENTS.md 与对应 docs；这不构成自动执行 Git 提交的授权。
【用户决定】保持 AGENTS.md 精简；新增内容前先检查是否能合并到已有行。
【用户决定】规则之间出现冲突，或遇到本表未覆盖但可能需要联动的改动，先问我，不要自行决定。
【用户决定】新的候选标签或历史数据修正建议先交用户确认；未确认事项集中记录，不作为已生效的数据变更。

- [标签规则](docs/tag-taxonomy.md)：七类、决策顺序、词典及校验边界。
- [设计令牌](docs/design-tokens.md)：配色、尺寸、顶栏、图例与断点联动。
- [笔记规则](docs/notes-rules.md)：三个内容集合、schema、公开与路由／排序。
- [热力图规则](docs/heatmap.md)：构建期 Git + `pubDate` 共享数据源、时区口径、`/about/` 五分类与发布路径。
- [热力图过滤规则](docs/heatmap-filter.md)：琐碎提交过滤规则、阈值参数与命中统计。
- [前端规范](docs/frontend-conventions.md)：Astro／原生 TS 与 React 岛边界、通信协议、存储键与体积预算。
- [性能自测指南](docs/performance-benchmark.md)：真机 Chrome / macOS 活动监视器测试窗口与 CDP 采样脚本。
- [上线与合并方案](docs/launch-plan.md)：`redesign` 引入原站 `git fetch`、PR／CI、回滚及上线检查清单。
- [核实与确认记录](docs/rules-review.md)：证据清单、用户确认、后续建议与验证记录；不作为额外规则。
