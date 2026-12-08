# 材料阅览室 · Reading Room

> 把网页演示文稿和 PDF 放上同一个书架：局域网内打开浏览器，点书脊就能看。

一个零依赖、可一键 Docker 部署的内部材料阅览服务。它把**网页 PPT**、**PDF 文件**和**密码分级访问**收进同一个「北欧极简书架」大厅里，面向会议室大屏、笔记本和手机，无需构建步骤、无需外部 CDN，断网也能演示。

镜像 / 容器 / 服务名统一为 `reading-room`。

## 功能一览

| 能力 | 说明 |
|---|---|
| 书架式大厅 | 明亮米白底 + 鼠尾草绿，每份材料是一册竖立的书；点书脊即进入 |
| 目录即文稿 | 往目录里放一个带 `index.html` 的文件夹，书架上就多一本，刷新即生效 |
| PDF 直接上书架 | 散放 PDF、放进普通子目录、或网页上传，三条路都能自动上架 |
| 分级访问 | 逐份材料设密码；验证通过后下发 HttpOnly 签名 Cookie，按材料隔离 |
| 网页端加密管理 | 管理员登录后逐份改密码、关闭 / 开启加密、恢复默认，立即生效 |
| 后台上传 | 管理员登录后拖入 PDF，可设书名、书脊短名、分类、密码，带进度条 |
| 舒适阅读 | PDF 按纸张尺寸自动选默认缩放；服务端支持 Range，大文件秒开可跳页 |
| 演示友好 | 固定 1280×720 舞台等比缩放；方向键 / 空格翻页、`O` 缩略目录、`F` 全屏 |

## 快速开始

```bash
cd <项目根目录>/_app
docker compose up -d --build
```

浏览器打开 `http://localhost:8680`，局域网内用 `http://<服务器IP>:8680`。

> ⚠️ **部署前请先改掉默认凭据**：管理员 `admin` / `xck123`，以及 `docker-compose.yml` 里的 `SESSION_SECRET` 和各材料密码。默认值写在公开仓库里，局域网内任何人都能试出来。

不想用 Docker，只要有 Node.js 18+ 也能直接跑（同样零 npm 依赖）：

```bash
cd <项目根目录>/_app
PORT=8080 SESSION_SECRET="一段随机字符串" node server.js
```

## 怎么把材料放上书架

| 方式 | 操作 | 生效方式 |
|---|---|---|
| 网页 PPT | 新建文件夹，放入 `index.html`（可选 `deck.json`） | 刷新浏览器 |
| PDF 散放 | 把 `xxx.pdf` 拷到项目根目录 | 刷新浏览器 |
| PDF 归类 | 拷进一个**没有** `index.html` 的子目录，书脊显示目录名 | 刷新浏览器 |
| 后台上传 | 首页右上角「管理」→ 登录 → 拖入 PDF | 上传完成即出现 |

前三种由服务启动时扫描目录得到；后台上传的文件落在 `_uploads/<id>/`，每份材料一个目录，包含 `deck.json` 和原始 PDF。以下划线 `_` 或点 `.` 开头的目录会被跳过，适合放素材和草稿。

### `deck.json` 字段

```json
{
  "order": 4,
  "title": "材料标题",
  "spine": "书脊短名",
  "subtitle": "副标题",
  "tag": "内部资料",
  "chapter": "分类",
  "desc": "目录页卡片上的一句话说明",
  "meta": "12 页 · 含图表",
  "accent": "teal",
  "password": "abc123"
}
```

- `order` 越小排得越靠前，不填默认 90；
- `spine` 是书脊上竖排的短名，建议 4–8 字，不填则回退到 `title`；
- `accent` 可选 `teal` / `amber` / `plum`（PDF 材料用 `clay`）；
- `password` 不填即公开；更稳妥的做法是删掉它，改用环境变量 `PASSWORD_<文件夹名大写>`，例如目录 `products` 对应 `PASSWORD_PRODUCTS`，环境变量优先级更高。

### 写一页幻灯片

每页是一个 `<section class="slide">`，封面用 `slide cover`，结束页用 `slide end`：

```html
<section class="slide" data-nav="目录里显示的标题">
  <div class="s-head">
    <div class="kicker">章节名</div>
    <h2 class="s-title">大标题，可用 <em>高亮</em> 片段</h2>
    <p class="s-sub">副标题说明</p>
  </div>
  <div class="s-body">
    <!-- card / tbl / flow / steps / gantt-row / note / stat / pill 等现成组件 -->
  </div>
</section>
```

样式和脚本直接引用 `/assets/deck.css`、`/assets/deck.js`，无需自备。材料目录内的相对路径（`./图片.png`、`./style.css`）可正常使用。

## 网页端加密管理

首页右上角「管理」→ 管理员账号登录 → 切到「加密管理」标签，可以看到全部材料及其状态：

- **已加密 / 公开**，以及密码来源（配置密码 / 材料配置 / 网页设置等）；
- **修改密码 / 开启加密**：在输入框填新密码后点按钮；
- **关闭加密**：把该材料设为公开，需二次确认；
- **恢复默认**：删掉网页设置，回到环境变量或 `deck.json` 的密码。

设置保存在宿主机 `_settings/protection.json`，只存 SHA-256 哈希、不存明文，优先级高于环境变量和 `deck.json`。**改密后该材料此前已发出的访问令牌立即失效**，需要重新输入新密码；对其它材料没有影响。

## 演示操作

| 操作 | 效果 |
|---|---|
| `←` / `→` / 空格 | 上一页 / 下一页 |
| 点击画面右侧 / 左侧 8% 区域 | 下一页 / 上一页 |
| `O` | 缩略目录，点任意页跳转 |
| `F` | 全屏 |
| `Home` / `End` | 首页 / 末页 |
| 手机左右滑动 | 翻页 |
| 地址栏 `#7` | 直接定位到第 7 页 |

## 配置项

在 `_app/docker-compose.yml` 的 `environment` 中设置：

| 变量 | 默认值 | 用途 |
|---|---|---|
| `PORT` | `8080` | 容器内端口（对外映射固定为宿主机 `8680`） |
| `DECK_DIR` | `/data` | 材料扫描目录 |
| `UPLOAD_DIR` | `/data/_uploads` | 后台上传目录，必须可写 |
| `SETTINGS_DIR` | `/data/_settings` | 网页端加密设置的存放目录，必须可写 |
| `SESSION_SECRET` | 随机值 | Cookie 签名密钥；更换后所有会话立即失效 |
| `ADMIN_USER` | `admin` | 管理员账号 |
| `ADMIN_PASS` | `xck123` | 管理员密码 |
| `PASSWORD_BUDGET` | `budget2026` | 预算材料密码 |
| `PASSWORD_RISK` | `risk2026` | 合规材料密码 |
| `PASSWORD_<ID>` | — | 其他材料的密码，ID 大写 |

改完执行 `docker compose up -d` 重建容器生效。注意改端口要重建，Docker 不会自动把已有容器换到新端口。

## 安全边界

- 密码只保存在服务端，**不会下发到浏览器**，前端只知道材料是否受保护；
- 校验通过后下发 HttpOnly + HMAC 签名 Cookie，有效期 8 小时，每份材料令牌互相隔离；
- 同一 IP 连续输错 8 次锁定 10 分钟；静态资源做了路径穿越防护；
- PDF 材料只放行「阅读页」和「那一份 PDF」两个地址，同目录其它文件一律 404，直接复制文件地址也绕不过密码页；
- 上传仅接受真 PDF（校验 `%PDF-` 文件头），单份上限 512 MB；删除只接受后台上传的 `up-*` 材料；
- 网页端加密设置的读写需要管理员 Cookie，接口不会返回任何密码或密码哈希；改密后旧令牌立即失效。

这属于「内部资料分级查阅」级别的防护，适合会议室和内网同事，不适合作为对外公开的安全边界。如需更强控制，可在前面加 Nginx Basic Auth 或接入统一身份认证。

## 目录结构

```
<项目根目录>/
├── _app/                      # 容器程序（下划线开头，不会被当成材料）
│   ├── server.js              # 零依赖 HTTP 服务：扫描、鉴权、静态分发、Range
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── public/
│       ├── index.html         # 书架大厅 + 管理 / 上传弹窗
│       ├── gate.html          # 密码验证页
│       ├── pdfview.html       # PDF 阅读页
│       └── assets/            # site.css / deck.css / deck.js
├── _uploads/                  # 后台上传的 PDF（可写，已加入 .gitignore）
├── _settings/                 # 网页端改的加密设置（可写，已加入 .gitignore）
├── overview/  budget/  risk/  publicist/   # 四份内置网页材料
├── skills/                    # 可复用技能（launch-deck 网页 PPT 生成器）
├── .gitignore
├── README.md                  # 本文件
└── README.txt                 # 给内容编辑者的速查说明
```

`/data` 以只读方式挂载，只有 `_uploads` 可写。修改宿主目录里的材料**只需刷新浏览器**，不需要重启容器或重建镜像；改 `_app` 里的服务端或大厅才需要重建。

## 文档

- [`_app/README.md`](_app/README.md) — 完整部署运维手册：局域网排查、鉴权细节、PDF 缩放策略、打印导出等。
- [`README.txt`](README.txt) — 给日常编辑者的简短速查：怎么加材料、组件清单、快捷键。
- [`skills/README.md`](skills/README.md) — 随项目沉淀的 `launch-deck` 技能，安装后可快速生成同风格的新材料。

## 技术说明

- 服务端零第三方依赖，`node:20-alpine` 基础镜像约 140 MB，冷启动 1 秒内；
- 前端无构建、无 CDN、无网络字体；幻灯片为固定 1280×720 舞台，等比缩放不变形；
- PDF 默认缩放：读取 `/MediaBox` 与 `/Rotate` 得到真实显示尺寸，手机按宽度铺满、电脑按阅读栏宽度定档（上限 120%），顶栏可切「适宽 / 整页」；
- 上传走原始字节流边收边写盘，先落 `.incoming` 临时文件，校验通过后再改名，失败自动清理。
