# 工具与资源导航

## 当前入口

- 桌面顶栏与移动端首页入口统一指向 `/tools/`。
- 工具页沿用博客卡片、字体和明暗主题，图标通过 [tool-icons.ts](../src/lib/tool-icons.ts) 在构建期从 `lucide-static` 或 `src/assets/tool-icons/` 内联 SVG，不加载外站脚本、iframe 或远程图标资源。
- 点击卡片以 `target="_blank"`、`rel="noopener noreferrer"` 在新窗口打开外部网站，并提供对应的无障碍说明；内容来自作者提供的链接，不承诺外站长期免费、可用或无需账号。

## 自己添加或修改工具

只需要编辑 **[tools.json](../src/data/tools.json)**。每项必填 `name` 和 `url`：

```json
{
  "name": "我的工具",
  "url": "https://example.com/"
}
```

将该对象加入现有 JSON 数组，相邻对象之间使用逗号；不要在 JSON 中写注释或尾随逗号。可以在本地或 GitHub 网页编辑器中修改，随后按项目构建发布流程更新站点。

如需补充说明、分类或指定图标，可选填 `description`、`category` 与 `icon`：

```json
{
  "name": "我的工具",
  "url": "https://example.com/",
  "category": "开发工具",
  "description": "一句简短的用途说明。",
  "icon": "wrench"
}
```

- **分类规则**：所有工具均在 `/tools/` 单页内按大类分区渲染，不生成分类子页面。当前共 **8 个分类**：`壁纸、文档、下载、前端组件、AI 工具、学习与社区、开发工具、Google 组件`（顺序取各分类在 JSON 中首次出现的位置，组内保持条目顺序；未填写 `category` 时归入“其他”）。
- **图标与校验**：`icon` 可选填写 `lucide-static` 图标名或 `src/assets/tool-icons/` 下的自定义图标文件名，未填或缺失时由代码自动回退，不阻塞构建。`src/data/tools.ts` 负责构建期校验：名称和链接不接受 HTML，`url` 必须是完整且不含账号密码的 HTTP / HTTPS 地址，重复地址与无效链接会在构建时报错。
- **渲染边界**：由 `src/data/tools.ts`、`src/lib/tool-icons.ts` 与 `ToolCard.astro` 统一处理。这是静态站点源文件接口，GitHub Pages 部署下浏览器端不会直接写回仓库。

## 历史调整

2026-11-11 将 `/tools/` 重构为外链导航页并移除了旧版 `/tools/classrooms/` 查询页与 `public/vendor/hit-classroom/`；外链条目不写入全站搜索、RSS 或 sitemap，sitemap 仅收录本站 `/tools/`。

## 验证命令

```sh
npm run build
npm test
git diff --check
npm run preview -- --host 127.0.0.1 --port 4321
```

本地工具页：`http://127.0.0.1:4321/tools/`。第三方工具的登录、下载、计费及自身业务功能不属于本项目测试范围。
