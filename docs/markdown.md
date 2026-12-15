# Markdown 约定与渲染

本文档是博客 Markdown 行为的权威来源。通用语法与语义规则、unified/remark/rehype
实现指南在 Werkbank 共享的 AllAboutMD 技能包中；本站采用的插件、参数、框架
配置、样式和已接受的出口差异由本仓库维护。

## 入口与所有权

| 路径 | 职责 |
|---|---|
| `src/lib/markdown/config.mjs` | 唯一的能力注册入口：remark/rehype 插件、Shiki 配置和渲染选项工厂 |
| `src/lib/markdown/remark-callouts.mjs` | GitHub alert 语法到语义提示块的转换 |
| `src/lib/markdown/rss.mjs` | RSS 投影、降级和 HTML 清理 |
| `astro.config.mjs` | 把共享配置接给 Astro，并启用站点集成 |
| `src/pages/rss.xml.ts` | 用 RSS 投影渲染文章正文 |
| `tests/markdown/fixtures/baseline.md` | 覆盖现有能力的公共样例 |
| `tests/markdown/fixtures/callouts.md` | 提示块的正例、边界和降级样例 |
| `scripts/verify-markdown.mjs` | 检查核心页面处理结果、RSS 投影、清理和确定性 |

Astro 页面和 RSS 从同一组 remark/rehype 配置构建，但使用不同的 processor 实例：
`astro-mermaid` 会向页面处理器追加自己的插件，不能把这个已被修改的对象复用给
RSS。工厂每次返回新数组和新处理器。

## 管线

1. 公共入口解析 Markdown，启用 Astro 7 的 unified 处理器默认提供的 GFM 与
   smart punctuation，并启用 `remark-math` 和 `remarkCallouts`。
2. 公共 rehype 阶段应用外链策略、KaTeX 和图片 figure。
3. 页面额外经过 Astro 的 Shiki、标题 ID 收集和 `astro-mermaid` 集成。
4. RSS 在公共阶段后追加 feed 投影：公式还原为 TeX 代码，高亮代码和图表还原为
   普通代码块；最后用 `sanitize-html` 清理会离开站点的 HTML。
5. 样式由 `src/styles/typography.css` 和页面自己的 CSS 负责，不参与语义判断。

## 能力与出口

| 能力 | 页面 | RSS | 说明 |
|---|---|---|---|
| CommonMark / GFM 基础语法 | 完整 | 完整 | 共享解析器；标题、列表、引用、表格、删除线、任务列表等来自同一核心 |
| 标题 ID | 完整 | 保留 ID | 使用同一处理器生成；RSS 清理规则显式允许标题 `id` |
| 数学公式 | KaTeX 排版 | TeX 代码降级 | 行内为 `code.math.math-inline`，块级为 `pre > code.math.math-display`；不输出 KaTeX 标记和样式 |
| 代码块 | Shiki 双主题高亮 | 普通 `pre > code.language-*` | RSS 不携带 Shiki 类名或内联样式 |
| 图片与 figure | 完整，保留替代文本 | 完整，保留替代文本 | `rehype-figure` 生成 figure/figcaption；RSS 允许 `img`、`figure`、`figcaption` |
| 外部链接 | `target="_blank"`、`rel="nofollow noopener noreferrer"` | 相同属性 | 同一 rehype 插件，RSS 显式允许 `target`、`rel` |
| Mermaid | 由 `astro-mermaid` 做客户端增强 | 代码块降级 | RSS 保留图表源码，不依赖客户端脚本 |
| 提示块 Callout | 语义 `aside` + 可见中文标题 + 样式 | 语义 `aside` + 可见中文标题 | 支持 note、tip、important、warning、caution；不依赖脚本或样式即可读出类型 |
| 原始 HTML | 允许，内容视为可信作者输入 | 清理 | 脚本和事件属性等不能进入 RSS；页面侧依赖可信作者边界 |
| 标题自动链接、目录 UI | 尚未启用 | 不适用 | 只有标题 ID，没有自动锚点链接或目录交互 |
| 阅读时间、摘要 | 尚未启用 | 尚未启用 | 当前不使用派生字段，不向作者 frontmatter 写回数据 |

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

## 已接受的差异

- RSS 不复制页面视觉样式，也不包含 KaTeX、Shiki 或 Mermaid 客户端增强。
- 任务列表复选框在 RSS 清理后变为普通列表文字；这是已接受的降级。
- 页面允许可信原始 HTML；RSS 会删除脚本及其内容。
- 页面级 Mermaid 客户端渲染由 Astro 集成负责，当前自动检查覆盖配置接线和 RSS
  源码降级，不执行浏览器交互。

搜索由构建后的 Pagefind 索引生成页面，不是另一条 Markdown 渲染管线。

## 安全与确定性

- 渲染阶段不请求外部数据，不生成随机 ID，也不从文档内容拼接内联脚本。
- 原始 HTML 只对可信作者开放；离开站点控制的内容必须经过 RSS 投影和清理。
- 清理规则只放宽语义所需属性和标签，不整体允许 `style` 或脚本。
- 相同输入重复渲染必须得到相同结果，`check:markdown` 包含确定性检查。

## 验证

```bash
npm run check:markdown
```

该命令已串入 `npm run build`。样例覆盖核心页面处理器、RSS 投影和提示块边界；升级 Astro、
`@astrojs/markdown-remark`、Shiki、KaTeX、`astro-mermaid` 或清理依赖后必须重跑。
验证以 2026-12-15 的 Astro 7.3.6、`@astrojs/markdown-remark` 7.3.2 为基线。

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
