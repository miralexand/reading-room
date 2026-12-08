# 组件速查

所有组件的样式都在 `assets/theme.css` 里，页面只写 HTML 结构，不需要写 CSS。

## 一、页面骨架

```html
<section class="slide" data-nav="这一页在缩略目录里的名字">
  <div class="s-head">
    <div class="kicker">章节 · 小节</div>
    <h2 class="s-title">主标题，可用 <em>高亮</em></h2>
    <p class="s-sub">副标题，可省略</p>
  </div>
  <div class="s-body">
    <!-- 正文 -->
  </div>
</section>
```

- `.slide` 是 1280×720 的绝对定位页面，页脚由 `theme.js` 自动注入
- `data-nav` 必填，是缩略目录（按 `O`）里显示的标题
- `.s-title` 里的 `<em>` 会变成橙色，**只高亮关键词，不要整句高亮**
- 特殊页：`.slide.cover`（封面）、`.slide.end`（结束页）

## 二、栅格

| class | 效果 |
|---|---|
| `grid g2` | 两等分 |
| `grid g3` | 三等分 |
| `grid g4` | 四等分 |
| `grid g-23` | 左宽右窄（约 2:1.15） |
| `grid g-32` | 左窄右宽（约 1.55:1） |
| `align-start` | 两栏顶部对齐，不拉伸 |

## 三、卡片

```html
<div class="card">
  <span class="card-num">编号 01</span>
  <h4>卡片标题</h4>
  <p>正文</p>
</div>
```

变体：`card soft`（浅灰无阴影）、`card tint`（极淡橙底）、`card tint-gold`（淡黄底）。

标题里的编号圆点：`<h4><span class="dot">1</span>标题</h4>`。

## 四、表格

```html
<table class="tbl">
  <thead>
    <tr><th style="width:120px">列名</th><th>列名</th></tr>
  </thead>
  <tbody>
    <tr><td class="strong">重点</td><td>正文</td></tr>
    <tr><td class="num">1,800</td><td>右对齐数字</td></tr>
  </tbody>
  <tfoot>
    <tr><td>合计</td><td class="num">54,340</td></tr>
  </tfoot>
</table>
```

- `tbl compact`：行距更小，**行数超过 6 行时必须用**，否则会溢出到页脚
- `td.strong`：深色加粗，用于首列的关键词
- `td.num`：右对齐并使用等宽数字，用于金额、数量
- `tbl compact` 的 `.strong` 列不会换行，首列文字要短

## 五、胶囊标签

```html
<span class="pill">必选</span>        <!-- 橙色 -->
<span class="pill grey">可选</span>    <!-- 灰色 -->
<span class="pill gold">中</span>      <!-- 黄色 -->
<span class="pill red">高</span>       <!-- 红色 -->
```

## 六、提示条

```html
<div class="note"><b>结论：</b>正文</div>
<div class="note gold"><b>提示：</b>正文</div>
<div class="note red"><b>红线：</b>正文</div>
```

左侧有 4px 色条，`gold` 用于提醒，`red` 用于风险与禁止事项。

## 七、横向流程

```html
<div class="flow">
  <div class="flow-item">
    <div class="flow-bar"><i></i></div>
    <div class="idx">阶段 01</div>
    <h5>阶段名</h5>
    <p>说明</p>
  </div>
  <!-- 固定 6 列，少于 6 个也占 6 列宽 -->
</div>
```

**固定 6 列**。阶段超过 6 个时拆页，或改用纵向 `.steps`。

## 八、累计周期条

```html
<div class="total-bar">
  <div class="seg-a" style="width:14%">准备期 12 周</div>
  <div class="seg-b" style="width:66%">审查期 9–12 个月</div>
  <div class="seg-c" style="width:20%">落地 8–12 周</div>
</div>
<div class="total-legend">
  <span><i class="la"></i>说明</span>
  <span><i class="lb"></i>说明</span>
  <span><i class="lc"></i>说明</span>
</div>
```

三段宽度之和应为 100%。

## 九、纵向步骤

```html
<div class="steps">
  <div class="step">
    <div class="sn">1</div>
    <div>
      <h5>步骤标题</h5>
      <p>步骤说明</p>
    </div>
  </div>
</div>
```

单页最多 5 个步骤，超过会溢出。

## 十、大数字

```html
<div class="stat">
  <div class="n">5.4<small>万元</small></div>
  <div class="l">指标说明</div>
</div>
```

- `.n` 的第一个文本节点如果是数字，进入页面时会自动从 0 滚动到目标值
- `<small>` 是单位，不会参与滚动
- `9–12` 这类区间只滚动前半段

## 十一、目录

```html
<div class="toc">
  <div class="toc-item"><span class="n">01</span><span class="t">条目名</span><span class="d">补充说明</span></div>
</div>
```

两列布局，适合 6–12 条的要点清单。

## 十二、甘特图

```html
<div class="gantt">
  <div class="gantt-row">
    <div class="gantt-label">任务名</div>
    <div class="gantt-track"><div class="gantt-bar" style="left:0%;width:20%">4 周</div></div>
  </div>
  <div class="gantt-axis">
    <div></div>
    <div class="gantt-ticks"><span>M0</span><span>M4</span><span>M8</span></div>
  </div>
</div>
```

条形变体：`gantt-bar`（深色，串行）、`gantt-bar grey`（灰色，外部流程）、`gantt-bar gold`（橙色，可并行）。
`left` 与 `width` 是百分比，`gantt-ticks` 的刻度数量要与总月数对应。单页最多 11 行。

## 十三、封面

```html
<section class="slide cover" data-nav="封面">
  <div class="cover-inner">
    <div class="cover-brand">
      <div class="cover-mark">医</div>
      <span>单位名称 · 单位性质</span>
    </div>
    <div class="cover-main">
      <div class="cover-line"></div>
      <h1>第一行<br><span>关键词</span> 后半句</h1>
      <p class="cover-sub">一到两句话说明。</p>
    </div>
    <div class="cover-meta">
      <div><b>栏目标题</b>内容</div>
      <!-- 固定 4 栏 -->
    </div>
  </div>
</section>
```

`<h1>` 里的 `<span>` 是橙色，**只包一个关键词**。

## 十四、结束页

```html
<section class="slide end" data-nav="下一步">
  <div style="margin:auto 0">
    <div class="cover-line"></div>
    <h2>下一步：三件事</h2>
    <p>一、…<br>二、…<br>三、…</p>
    <p class="end-note">附：补充说明。</p>
  </div>
</section>
```

## 十五、分栏小标题

```html
<h4 class="col-title">栏目标题</h4>
```

用于左右两栏各自的小标题。

## 十六、配色变量

改 `theme.css` 顶部的 `:root` 即可整体换色。

| 变量 | 用途 | 默认值 |
|---|---|---|
| `--bg` | 舞台底色 | `#F5F5F7` |
| `--surface` | 卡片、表格底色 | `#FFFFFF` |
| `--ink` / `--ink-2` / `--ink-3` | 三级文字 | `#1D1D1F` / `#6E6E73` / `#A1A1A6` |
| `--accent` | 唯一强调色 | `#FF6900` |
| `--danger` / `--warn` | 警示与提醒 | `#E5484D` / `#F5A524` |

强调色原则：**一页里橙色只出现在 1–3 处**，用于标题关键词、必选标签、关键数字。

## 十七、动画

不需要写任何动画代码，`theme.js` 自动处理：

- **翻页**：前进时旧页向左退、新页从右进；后退相反。带位移与轻微缩放。
- **入场**：页头三段依次出现，正文块按视觉顺序错峰上浮，表格行逐行出现。
- **数字**：`.stat .n` 从 0 滚动到目标值。
- **条形**：流程条与甘特条从左向右展开。
- 元素通过 `.an` 类与 `--d` 变量控制延迟，由脚本自动分配，新增内容无需干预。

## 十八、容量预算

页面内容区高度约 480px（720 减去页头、页脚与内边距）。常见组合的安全上限：

| 组合 | 上限 |
|---|---|
| 表格（`tbl`）+ 一个提示条 | 6 行 |
| 表格（`tbl compact`）+ 一个提示条 | 8 行 |
| 表格（`tbl`）+ 三栏提示条 | 7 行 |
| 卡片（2×2）+ 一个提示条 | 4 张 |
| 纵向步骤 | 5 个 |
| 甘特图 + 一个提示条 | 11 行 |
| 横向流程 + 三个统计卡 | 6 阶段 |

超出上限时优先：表格改 `compact`、提示条减到一行、拆成两页。
