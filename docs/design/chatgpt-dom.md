# ChatGPT 页面 DOM 适配设计

> 修改 `src/dom/*`、`src/content/*` 前必须先读本文。观察结论均来自真实页面（见“观察记录”），不是假设。

## 观察记录（2026-10-17，Windows Chrome，已登录账号，中文界面）

观察方式：Claude in Chrome 打开真实 chatgpt.com（临时聊天 + 一个已有的化学动力学历史对话），用页面脚本统计 DOM。

1. **不存在** `data-message-author-role`（参考项目普遍依赖它）。消息单元是
   `div[data-content-search-unit-key="fallback-turn-N:M:assistant|user"]`，同一元素还带
   `data-chatgpt-search-unit-key`。助手消息里另有 `h4[data-conversation-role="assistant"]`（sr-only）。
2. 类名是带哈希的 CSS Modules 名，如 `Paragraph-kKnbIo`、`Math-C48SKy`、`DilRenderer-tB76Jj`，**不可依赖**。
   语义属性较稳定：`data-d-component="text|math|code|title"`、`data-d-block`、`data-markdown-text-style="assistant-message"`。
3. 公式由 KaTeX 渲染：
   - 行内：`span[data-d-component=math][data-d-stream-inline] > span.katex`
   - 块级：`div[data-d-component=math][data-d-block] > span.katex-display > span.katex`
   - 每个 `.katex` 内都有 `annotation[encoding="application/x-tex"]`，即原始 TeX（159/159 均有）。
   - 2026-11 补充（未亲自观察，来自开源项目 ophel 的记录）：新版改为 `span[role=math][data-math-source][data-client-katex-layout]`
     包着只有 HTML 输出的 KaTeX（无 MathML/annotation）。已按“源码属性包装元素”处理，见 [sites.md](sites.md)。
4. KaTeX 不认识的命令**不会**生成 `.katex-error`，而是把命令名渲染成红字并继续排版剩余部分：
   - MathML 侧：`mstyle[mathcolor="#cc0000"]`，文本为 `\ce`
   - HTML 侧：`span.mord[style="color: rgb(204, 0, 0)"]`
   历史对话中 `\ce` 85/85 全部失败，其余命令（`\frac`、`\boxed`、`\mathrm` 等）正常。
5. 流式输出：每 ~100ms 采样一次，**从未出现原始 LaTeX 文本**；公式完整后才一次性以 KaTeX 出现，
   普通文字被拆成逐词的 `span[data-d-stream-word]`（连 `\` 与 `(` 都可能在不同 span 中）。
   完成后的历史消息没有逐词 span。
6. 代码块是 CodeMirror：`div.cm-editor > div.cm-content[contenteditable=true][data-language]`，没有 `<pre>`。
   行内代码仍是 `<code>`。
7. 单美元 `$a+b=c$` 原生**不渲染**，保持为文本；`$5 到 $10` 作为文本保留。
8. 模型有时会故意输出字面量 `\(...\)`、`$$...$$`（在解释语法时），它们在 DOM 中作为普通文本存在。
9. 页面响应头中未见 CSP。
10. 题目卡片组件（`div[data-d-component=box]` 内的 `p` 与 `div[data-d-component=radio] > label[for] > 文本`）
    中的公式**原生完全不渲染**，以 `\(\ce{2A -> B}\)` 原文显示（该历史对话中 9 处）。

11. ```latex 代码块：`div[data-code-block="true"][data-markdown-copy-text="<源码>"]` 下有
    `[data-code-block-source]`（CodeMirror）与 `[data-code-block-preview]`。预览成功时里面是普通 KaTeX；
    **KaTeX 失败时（如 `\ce`）预览变成 `aside[role=alert]`“LaTeX 代码无效”**（无扩展时就存在），源码只剩
    `data-markdown-copy-text`。处理：隐藏 alert 所在的预览子元素，插入按空行切分的多行 MathJax（`src/tex/snippet.ts`）。
    较新的回答里模型常把化学式放进这种代码块，而非行内 `\(...\)`。
12. 消息滚动容器是 `div.thread-scroll-container`（不是 window）；块公式盒 `div.Math-*` 自身是
    `overflow:auto`（用于横向滚动）但不纵向滚动。懒渲染的 IntersectionObserver 必须以真实滚动容器为根，
    否则 `rootMargin` 被裁掉，公式要进入视野才替换（`src/content/lazy.ts`，只认 `scrollHeight > clientHeight` 的元素）。

## 真实页面提取层验证（只读探针，2026-10-17）
`tests/real/probe-entry.ts` 打包为 IIFE 注入上述历史对话：5 条助手 + 5 条用户消息；159 个 KaTeX 公式
全部恢复出源码；85 个失败、失败命令全为 `\ce`；0 个公式位于消息外；原文扫描找到 9 个未渲染公式，全部
位于题目卡片中，与人工检查一致。

## 设计决策

### 源码恢复优先级（`src/dom/katex.ts`）
1. `annotation[encoding="application/x-tex"|"application/x-latex"]`
2. `script[type^="math/tex"]`
3. 自身或最近 2 层祖先上的 `data-latex` / `data-tex` / `data-math`（MathJax 4 的 `data-latex` 也走这里）
4. 都没有 → 返回 `null`，**保留原渲染，不从可视字符反推**。

### 失败检测（兼容增强模式）
命中任一即交给 MathJax：`.katex-error`；`[mathcolor="#cc0000"]`（任意大小写）；HTML 侧 `color: rgb(204, 0, 0)`；
源码中出现“偏好 MathJax 的命令”（默认 `\ce`、`\pu` + 用户自定义宏名）。

### DOM 修改原则（React 安全）
- **绝不删除、移动或拆分页面自有节点**（Google 翻译类问题会让 React 在 `removeChild`/`insertBefore` 时崩溃）。
- KaTeX 升级：给原 `.katex`/`.katex-display` 加 `data-alr-hidden`（CSS 隐藏），在其后插入我们自己的
  `<alr-math>` 兄弟节点。React 重置该处 innerHTML 时两者一起消失，观察器会重新处理（有缓存）；
  只剩我们节点的情况由 `gc()` 清理。
- 原文公式（`$...$` 等）：**原位替换**（`src/dom/rawText.ts`）。只改页面文本节点的 `data`（记录原值与
  我们写入的值），在其后插入 `<alr-math>` / `<alr-text>`（后缀文字）。跨多个逐词 span 的公式：首节点
  保留前缀、中间节点置空、末节点保留后缀；公式内的 `<br>` 加 `data-alr-hidden`。
  - 还原：仅当节点当前值仍等于我们写入的值时才写回原值；React 期间改过的值保持 React 的。
  - 过期判断 `isUpToDate`：我们插入的节点仍在、被改节点仍在且值未被改、页面意图文本未变。
  - 文本收集 `collectText` 看到的是“页面意图文本”（跳过 `alr-*`，被改节点报告原值），因此重扫幂等。
- **失败方案（勿再采用）**：早期版本对原文块“隐藏原块 + 插入克隆块”。克隆节点没有 React 的事件绑定
  和后续属性更新：真实页面的题目卡片（`label[for] > 文本`）选中后无反馈，段落中的引用卡片等交互失效。
- 关闭/切换模式：`restoreAllBlocks()` + 删除所有 `alr-*` 节点 + 移除 `data-alr-*` 属性即可完全恢复
  （e2e 测试对比关闭后 DOM 与原始 DOM 完全一致）。

### 复制（`src/content/copy.ts`）

2026-12-03（v0.3.9）：展示公式悬停时显示两个紧凑按钮：“复制公式（带定界符）”输出 `\[...\]`，“复制纯 TeX 源码”只输出内部源码（若来源本来包含一对外层数学定界符则去除）。复制图标和 `</>` 图标并排，原生 KaTeX 与 MathJax 公式共用实现，点击时读取当前源码。行内公式仍无按钮；Alt+单击、选区及正文复制继续带定界符。两个按钮均沿用页面剪贴板拒绝时的原生回退，不扩展授权。

2026-12-03（v0.3.7）：全部公式复制入口（悬停复制按钮、Alt+单击、拖选复制及 `.alr-copy` 辅助源码层）统一使用标准 LaTeX 定界符：展示公式 `\[...\]`、行内公式 `\(...\)`（`wrapTex` 位于 `src/content/clipboard.ts`，若已带外层 `\[...\]` / `\(...\)` 则不重复包裹）。

2026-11-29：渲染宿主新增“复制公式”按钮，读取创建宿主时的完整原始 TeX，不读 SVG 的
`data-latex` 子表达式（0.3.7 起已改为包裹 `\[...\]`）。拖选沿用 `selectionFragment` 的带定界符输出。
`selectionchange` 只为选区相交的完整 `alr-math` 添加 `data-alr-selected`，用宿主轮廓和淡色背景
补足 SVG 无原生文本选中矩形的反馈；选区移开立即去除，不改变浏览器选区。按钮不进入复制输出。
原先裁成 1px 的辅助源码改为宿主内透明可选层（不参与布局，aria-hidden），让鼠标在 SVG
公式上真实拖选也产生原生选区；复制仍取宿主完整源码，不取局部透明文字。
与 ChatGPT Copy Fix 集成时，其消息/表格按钮必须识别 `alr-math[data-alr-tex]` 并排除
`data-alr-hidden` 原节点，否则会读取部分 MathJax 子表达式或复制重复层。
源码/模拟浏览器验证与脚本发布/日用安装是独立状态；本批等待 Shale 总协调统一发布与安装。
发布前扩展端回归发现行内按钮的绝对定位覆盖了题目选项公式，点击命中 button 会阻止 label 的原生激活。行内按钮改为位于公式上方，透明源码层仍接受真实拖选；扩展真实中心点击/页面原处理器与油猴复制专项共同验证。
- ChatGPT 的复制逻辑（与 KaTeX copy-tex 相同思路）会克隆选区 DOM 并把每个 `.katex` 换成其 TeX，**不看 CSS**。
  我们隐藏的原 KaTeX 仍在 DOM 中，加上我们节点里的不可见 `$…$` 辅助文字，导致同一公式被复制 2～3 次（用户在真实页面发现）。
- 处理：`window` 捕获阶段的 `copy` 监听（早于页面处理器）。选区触及任何 `<alr-math>` 时自行生成 text/plain 与 text/html：
  去掉 `[data-alr-hidden]`，`<alr-math>` → `$tex$`/`$$tex$$`，选区内其余原生 KaTeX 也转换为 TeX；然后 `preventDefault` +
  `stopImmediatePropagation`。选区不含我们的节点时完全交给页面。e2e 用页面内 copy-tex 式处理器 + 真实 Ctrl+C 验证（去掉修复后该测试确实失败）。

### 性能
- 渲染前读取 `clientWidth`/`getComputedStyle` 会在刚插入上一个公式后强制整页同步重排；633 个公式、4.3 万元素的真实对话中，
  Windows 上一屏需要约 3 s。字号/宽度现缓存 3 s（SVG 以 ex 为单位，影响很小），一屏降到约 0.6～1 s。
- 冷启动：大型对话刚打开时 ChatGPT 自己渲染 KaTeX 会冻结主线程十几秒，首批升级会因此推迟。

### 排除区域
`pre, code, kbd, samp, textarea, input, select, button, script, style, svg, .cm-editor, [contenteditable],
.katex, .katex-error, mjx-container, math, alr-math, alr-text`
这些节点在原文扫描中被视为“断点”（插入 `￼`），公式不能跨越它们。`label` 本身不排除（题目选项文本
就在 label 里），但其中的控件不会被触碰。

### 防循环
所有 DOM 写操作都在 `observer.mutate(fn)` 中进行：写之前先 `takeRecords()` 并入队（保留页面变化），
写完再 `takeRecords()` 丢弃（只丢自己的变化）。另外忽略只涉及 `alr-*` 节点或 `data-alr-*` 属性的记录。

### 原文扫描的保守规则（`src/tex/delimiters.ts`）
- 主体为空或仅 `...`/`…`/空白时不渲染（避免把“使用 \(...\)”这种讲解文字渲染掉）。
- 单美元遵循 pandoc 规则：开 `$` 右侧非空白，闭 `$` 左侧非空白且其后不是数字；不跨行；`\$` 为字面量。
- 括号深度：闭定界符必须位于未转义大括号深度 0；不闭合 = 未完成（流式中），保持原样等待下次。

2026-11-29用户明确：复制按钮只针对跨行/展示公式，行内公式不生成按钮。makeMath按真实display标记决定是否挂载控件，不以CSS隐藏代替。普通拖选复制仍保留行内公式的原生文本语义。

2026-11-30：兼容模式保留的原生展示公式也挂载复制图标，前提是能从页面恢复 TeX。原生节点只追加绝对定位按钮，不移动或重包裹公式。按钮点击时重新读取页面源码，适应流式更新。MathJax 替换时移除原生按钮，停用时移除全部自有控件。图标位于公式框右上角，悬停或键盘聚焦时可见，平时不接受指针事件。

新版 ChatGPT 的 `data-math-source` 宿主若有 `data-math-display`，以它明确标记的展示/行内模式为准；该变体的内部 `.katex` 不一定有 `.katex-display` 包装。

## 2026-12-04 透明角落图标

公式的带定界符/纯源码两按钮与整合图形复制/导出按钮保持现有位置与功能，外观仅使用随页面前景色的线条，移除底板、圆角外框和阴影。不改变身份、授权、GM值及固定更新URL。便携SVG/HTML修复消费tampermonkey-scripts已发布源提交；跨项目复用前已重新审查双方docs/design。
