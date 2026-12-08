# Skills

本目录收录项目中沉淀出来、可复用的 WorkBuddy 技能。

## launch-deck

发布会风格的网页版演示文稿生成器：浅灰白底、黑色大字、单一橙色点缀，1280×720 固定舞台等比缩放，翻页有方向感、页内元素错峰入场。产出纯静态 HTML，无构建工具、无 CDN、断网可演示。

源起：本项目第一份材料《商标设计与 OEM 产品落地》定稿后，把这套版式抽成模板技能，后续材料（如《如何成为合格宣传员》）直接复用。

### 安装

把整个 `launch-deck` 目录复制到 WorkBuddy 的用户级技能目录：

```bash
# macOS / Linux
cp -r skills/launch-deck ~/.workbuddy/skills/

# Windows PowerShell
Copy-Item -Recurse skills\launch-deck "$env:USERPROFILE\.workbuddy\skills\"
```

重启会话后，在对话里说「用 launch-deck 做一份关于 XX 的汇报」即可调用。

### 内容

| 文件 | 作用 |
|---|---|
| `SKILL.md` | 触发条件、工作流程、验证步骤、交互与部署注意 |
| `assets/template.html` | 六页骨架：封面 / 内容 / 流程 / 步骤 / 甘特 / 结束 |
| `assets/theme.css` | 版式与动效，改顶部 `:root` 变量即可换配色 |
| `assets/theme.js` | 翻页、缩放、缩略目录、数字滚动 |
| `references/components.md` | 18 类组件写法与容量上限（表格行数、流程列数等） |

技能产出的目录只需三个文件：`index.html`、`theme.css`、`theme.js`。放进本项目的材料目录后，刷新门户页即可上书架。
