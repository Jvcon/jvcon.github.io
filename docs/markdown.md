# Markdown 约定与渲染

本文档是博客 Markdown 行为的权威来源。通用语法与语义规则、unified/remark/rehype
实现指南在 Werkbank 共享的 AllAboutMD 技能包中；本站采用的插件、参数、框架
配置、样式和已接受的出口差异由本仓库维护。

## 入口与所有权

| 路径 | 职责 |
|---|---|
| `src/lib/markdown/config.mjs` | 唯一的能力注册入口：remark/rehype 插件、remark-rehype 选项、Shiki 配置和渲染选项工厂 |
| `src/lib/markdown/remark-callouts.mjs` | GitHub alert 语法到语义提示块的转换 |
| `src/lib/markdown/rehype-figure.mjs` | 独立图片的 figure 包装；`title` 作为图注，`alt` 始终保留 |
| `src/lib/markdown/rehype-table-scroll.mjs` | 页面表格的可聚焦横向滚动容器 |
| `src/lib/markdown/rehype-pagefind-ignore.mjs` | 标记页面中不进入搜索索引的渲染标记 |
| `src/lib/markdown/rss.mjs` | RSS 投影、相对 URL 绝对化、降级和 HTML 清理 |
| `src/components/static/ArticleBody.astro` | 博客与装备文章共享的页面呈现、目录、标题锚点、代码复制和 KaTeX 样式入口 |
| `src/components/static/ResumeBody.astro` | 简历内容的紧凑呈现；使用受限 Markdown 子集 |
| `astro.config.mjs` | 把共享配置接给 Astro，并启用站点集成 |
| `src/pages/rss.xml.ts` | 用 RSS 投影渲染文章正文 |
| `tests/markdown/fixtures/` | 覆盖基础能力、提示块、脚注和图片的公共样例 |
| `scripts/verify-markdown.mjs` | 检查核心页面处理结果、RSS 投影、清理和确定性 |

Astro 页面和 RSS 从同一组 remark/rehype 配置构建，但使用不同的 processor 实例：
`astro-mermaid` 会向页面处理器追加自己的插件，不能把这个已被修改的对象复用给
RSS。工厂每次返回新数组和新处理器；页面处理器额外附加页面呈现插件，RSS 只使用
公共阶段再追加 feed 投影。

## 管线

1. 公共入口解析 Markdown，启用 Astro 7 的 unified 处理器默认提供的 GFM 与
   smart punctuation，启用 `remark-math` 和 `remarkCallouts`。`remarkRehype`
   选项统一提供中文脚注标签和回链标签，并把脚注标签从 `h2` 改为普通段落，避免
   合成标题进入文档大纲。
2. 公共 rehype 阶段应用外链策略、KaTeX、图片 figure，并保留所有能力在页面和
   RSS 的共同语义。
3. 页面额外经过表格滚动容器、Search 标记、Astro 的 Shiki、标题 ID 收集和
   `astro-mermaid` 集成；博客与装备文章都通过 `ArticleBody` 渲染正文，因此目录、
   标题锚点、代码复制、KaTeX 样式和页面样式只维护一份。
4. RSS 在公共阶段后追加 feed 投影：公式还原为 TeX 代码，高亮代码和图表还原为
   普通代码块；随后按站点 URL 把相对链接和图片地址转为绝对 URL，最后用
   `sanitize-html` 清理会离开站点的 HTML。
5. 样式由 `src/styles/typography.css`、各页面的 `ArticleBody` 和简历自己的 CSS
   负责，不参与语义判断。

## 能力与出口

| 能力 | 页面 | RSS | 搜索 / 索引 | 说明 |
|---|---|---|---|---|
| CommonMark / GFM 基础语法 | 完整 | 完整 | 索引正文 | 共享解析器；表格、任务列表、删除线、自动链接等逐项来自同一核心 |
| 标题 ID | 完整 | 保留 ID | 通过正文文本索引 | 使用同一处理器生成；RSS 清理规则显式允许标题 `id` |
| 脚注 | 完整，本地化标签和回链 | 保留正文、引用目标和回链标签 | 索引正文，忽略回链符号 | 标签为“脚注”，回链为“返回引用 n”；标签不进入标题大纲；页面和 RSS 的 `fn`/`fnref` 锚点均可用 |
| 数学公式 | KaTeX + KaTeX CSS 排版 | TeX 代码降级 | 不索引公式渲染标记 | 行内为 `code.math.math-inline`，块级为 `pre > code.math.math-display`；RSS 不输出 KaTeX 标记和样式；页面不索引 KaTeX 双份 DOM |
| 代码块 | Shiki 双主题高亮、复制按钮、语言标签 | 普通 `pre > code.language-*` | 索引代码文本 | 复制按钮和语言标签是页面渐进增强，不是新语法；RSS 不携带 Shiki 类名、工具栏或内联样式 |
| 图片与 figure | 独立图片生成 figure；`title` 为可见图注；`alt` 始终保留 | 相同语义，保留 `alt` | 索引图片替代文本 | 无 `title` 不生成空 `figcaption`；与文字同段的图片保持内联；多个独立图片放入容器 |
| 外部链接 | `target="_blank"`、`rel="nofollow noopener noreferrer"` | 相同属性 | 按链接文本索引 | 同一 rehype 插件；RSS 显式允许 `target`、`rel` |
| 表格 | 完整，外层可聚焦横向滚动容器 | 完整，无页面容器 | 索引单元格文本 | 保持 `<table>` 语义，不把表格本身设为 block；页面容器为 `div.table-scroll[tabindex="0"]` |
| Mermaid | 由 `astro-mermaid` 做客户端增强 | 代码块降级 | 不索引图表源码 | RSS 保留图表源码，不依赖客户端脚本；页面搜索忽略 Mermaid 源码 |
| 提示块 Callout | 语义 `aside` + 可见中文标题 + 样式 | 语义 `aside` + 可见中文标题 | 索引标题和正文 | 支持 note、tip、important、warning、caution；不依赖脚本或样式即可读出类型 |
| 原始 HTML | 允许，内容视为可信作者输入 | 清理 | 随页面 HTML 索引 | 脚本和事件属性等不能进入 RSS；页面侧依赖可信作者边界 |
| 标题自动链接、目录 UI | 页面（博客、装备共享）启用 | 不适用 | 目录不进入索引 | 复用现有标题 ID；客户端脚本追加可聚焦锚点；目录由渲染元数据生成，保留层级缩进 |
| 阅读时间、摘要 | 尚未启用 | 尚未启用 | 尚未启用 | 当前不使用派生字段，不向作者 frontmatter 写回数据 |

## 提示块 Callout

使用 GitHub alert 语法。标记必须单独占引用块的第一行，类型保持大写：

```markdown
> [!TIP]
> 先运行最小示例，再扩展到真实数据。
```

支持的类型和默认可见标题：

| 类型 | 默认标题 |
|---|---|
| `NOTE` | 说明 |
| `TIP` | 提示 |
| `IMPORTANT` | 重要 |
| `WARNING` | 注意 |
| `CAUTION` | 警告 |

标题由渲染层按类型提供，不在源语法中写自定义标题。正文保留普通 Markdown 块，
可以有多个段落、列表、代码和链接。

边界：标记与正文同一行、未知类型、小写类型、标记不在第一行或被转义时，均保持
普通引用块和原始文本，不转换成提示块。其他不支持此扩展的实现可以按普通引用
显示 `[!TIP]` 标记，内容仍然可读。

页面输出：

```html
<aside class="callout callout--tip" data-callout="tip" role="note">
  <p class="callout-title">提示</p>
  <p>正文</p>
</aside>
```

RSS 保留 `aside`、可见标题和正文，允许 `aside` 的 `class` 与 `role`，不依赖
页面 CSS 或脚本。

## 脚注

使用 GFM 脚注语法，正文 `[^id]`，定义 `[^id]: 内容`。页面和 RSS 都由
`remarkRehype` 选项统一生成中文标签：

- 脚注区标题为普通段落“脚注”，不占用标题层级，也不进入标题大纲；
- 每个脚注有稳定 `id`，回链为“返回引用 n”，同一脚注多次引用时附加序号；
- RSS 清理显式保留脚注引用/脚注项的 `id` 和回链 `aria-label`，页面与 RSS 的
  片段链接都能解析；
- 页面用 `src/styles/typography.css` 排版脚注区；RSS 只保留语义结构，不携带
  页面样式；页面搜索忽略 `↩` 回链符号。

## 图片与 Figure

独立成段的图片由 `rehypeFigure` 包成 `<figure class="rehype-figure">`：

- `alt` 始终作为 `img` 的替代文本保留，figure 增强不能丢弃它；
- Markdown 图片的 `title` 非空时生成可见 `<figcaption>`；没有 `title` 时不生成
  空的 `figcaption`，也不把 `alt` 重复成图注；
- 与文字混排的图片保持内联，不改变所在段落结构；
- 同一段只有多张独立图片时，使用 `div.rehype-figure-container` 包裹多个 figure。

页面和 RSS 保持同一图片语义；样式只在页面层处理。

## 页面呈现与复用

- 博客文章和装备文章都使用 `src/components/static/ArticleBody.astro`，共享
  `.prose` 样式、KaTeX CSS、目录、标题锚点、代码块复制按钮和表格滚动容器；
  新增页面级 Markdown 呈现能力时优先放在这里，避免只改博客而遗漏装备文章。
- 目录来自 Astro `render()` 返回的 `headings`，只展示二至四级标题并按层级缩进；
  目录区域带 `data-pagefind-ignore`，不参与搜索索引。
- 标题锚点和代码块工具栏由页面共享脚本渐进增强，分别按 `astro:page-load`
  重新初始化；没有脚本时标题 ID、目录链接和代码正文仍可读、可复制。
- 简历条目由 `ResumeBody.astro` 使用独立的紧凑排版，只承诺段落、二级标题、
  列表和强调等基础元素；其他共享语法在简历中保持可读但不应作为简历排版能力
  依赖。简历布局同样引入 KaTeX CSS，避免公式能力缺少样式。
- 搜索由构建后的 Pagefind 索引生成页面，不是另一条 Markdown 渲染管线。页面级
  rehype 插件给 KaTeX、Mermaid 源码和脚注回链加 `data-pagefind-ignore`，目录在
  组件层排除；RSS 不携带这些页面属性。

## 已接受的差异

- RSS 不复制页面视觉样式，也不包含 KaTeX、Shiki、Mermaid 客户端增强、目录或
  代码复制工具栏。
- RSS 会把正文里的相对 `href`/`src` 解析为基于站点 URL 的绝对地址，页内
  `#fragment` 保持不变；页面正文仍保留作者写的相对地址。
- RSS 保留脚注结构、目标 ID 和中文回链标签，但不携带页面脚注样式。
- 任务列表复选框在 RSS 清理后变为普通列表文字；这是已接受的降级。
- 页面允许可信原始 HTML；RSS 会删除脚本及其内容。
- 页面级表格滚动容器和搜索忽略标记不会进入 RSS。
- 搜索不索引公式渲染标记和 Mermaid 源码，避免 KaTeX 双份 DOM 与图表源码造成
  重复和噪声索引结果。
- 页面级 Mermaid 客户端渲染由 Astro 集成负责，当前自动检查覆盖配置接线和 RSS
  源码降级，不执行浏览器交互。
- 简历是受限呈现出口，只保证当前简历模板使用的紧凑 Markdown 子集；其余语法
  按浏览器默认可读呈现，不承诺与文章页相同的视觉样式。

## 安全与确定性

- 渲染阶段不请求外部数据，不生成随机 ID，也不从文档内容拼接内联脚本。
- 原始 HTML 只对可信作者开放；离开站点控制的内容必须经过 RSS 投影和清理。
- 清理规则只放宽语义所需属性和标签，不整体允许 `style` 或脚本；脚注只额外
  放行必要的 `id` 和 `aria-label`。
- RSS 的绝对 URL 完全由站点配置推导，不改变源文档和页面输出。
- 相同输入重复渲染必须得到相同结果，`check:markdown` 包含确定性检查。

## 验证

```bash
npm run check:markdown
```

该命令已串入 `npm run build`。样例覆盖核心页面处理器、RSS 投影、提示块边界、
脚注本地化与双向锚点、图片图注与内联图片、RSS 相对 URL 解析、页面表格滚动
容器和搜索忽略标记；升级 Astro、`@astrojs/markdown-remark`、Shiki、KaTeX、
`astro-mermaid` 或清理依赖后必须重跑。验证以 2026-12-15 的 Astro 7.3.6、
`@astrojs/markdown-remark` 7.3.2 为基线。

## 变更流程

1. 先判断是使用已有语法、补一个出口、增加语法，还是纯样式调整。
2. 语法或语义变化先更新约定，再更新本文件和共享 skill（如果规则可跨项目复用）。
3. 在公共入口改一次，明确每个受影响出口的完整、降级或移除行为。
4. 更新样例和检查，运行 `npm run check:markdown` 和构建。
5. 不因为某个参考项目有某项能力就默认启用；按真实写作需要增加。

## 变更记录

- 2026-12-15：新增 GitHub alert 提示块（note、tip、important、warning、caution），
  页面与 RSS 保留语义 `aside` 和可见中文标题，边界写法保持普通引用；补充对应
  样例和检查。
- 2026-12-15：补全数学公式页面样式并把 KaTeX CSS 收进共享文章呈现；补充脚注
  本地化、双向锚点和 RSS 清理规则；RSS 增加相对 URL 绝对化和中文语言声明；
  博客与装备文章共享目录、标题锚点和代码复制；图片改为 `title` 作为图注、
  `alt` 保留且内联图片不被包裹；表格增加页面滚动容器；Pagefind 忽略公式、
  图表源码、脚注回链和目录；补充 footnotes/images 样例及检查。
