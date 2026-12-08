# 材料阅览室 · 部署与运维手册

> 仓库门面见 [根目录 README.md](../README.md)，本文件是面向部署和维护的完整手册。

面向院领导汇报用的网页版 PPT，打包为 Docker 容器，局域网内任何设备用浏览器即可打开；
支持按路径选择材料，部分材料需密码访问。

**PDF 可直接上书架**：把 PDF 放进 `D:\ppthtml`（或其任意子目录）即自动出现；
管理员也可在首页右上角登录后直接上传，上传后立刻可读，无需重建镜像。

项目标识：镜像 / 容器 / 服务名均为 `reading-room`。

---

## 1. 内容清单

| 序号 | 材料 | 页数 | 访问方式 |
|---|---|---|---|
| 01 | 商标设计与 OEM 产品落地（全流程汇报） | 18 | 公开 |
| 02 | 预算测算与采购路径 | 9 | 密码 |
| 03 | 合规红线与风险应对 | 8 | 密码 |
| 04 | 如何成为合格宣传员（脚本 · 拍摄 · 剪辑 · AI 素材） | 18 | 公开 |
| — | PDF 材料（放入目录或后台上传） | 按文件 | 公开或密码 |

默认密码（**部署前务必修改**）：

- 预算材料：`budget2026`
- 合规材料：`risk2026`
- 管理员（上传 / 删除）：账号 `admin`，密码 `xck123`

---

## 2. 目录结构

构建文件全部在 `D:\ppthtml\_app`，文稿在 `D:\ppthtml` 的各个子目录里：

```
D:\ppthtml\
├── _app\                    ← 容器文件（本目录，下划线开头，不会被当成文稿）
│   ├── server.js            # 零依赖 HTTP 服务：文稿扫描、鉴权、静态分发
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── package.json
│   └── public/
│       ├── index.html       # 门户目录页（书架大厅 + 管理 / 上传）
│       ├── gate.html        # 密码验证页
│       ├── pdfview.html     # PDF 阅读页（浏览器内置阅读器，支持分段加载）
│       ├── assets/
│       │   ├── site.css     # 门户与密码页样式
│       │   ├── deck.css     # 幻灯片版式系统（1280×720 舞台）
│       │   └── deck.js      # 翻页、缩放、缩略目录
│       └── decks/           # 内置文稿（可被宿主目录同名文稿覆盖）
│           ├── overview/index.html
│           ├── budget/index.html
│           └── risk/index.html
├── _uploads\                ← 后台上传的 PDF（可写，按 id 分目录存放）
├── _settings\               ← 网页端加密设置（可写，protection.json）
├── overview\                ← 文稿（书架上的第 1 本）
├── budget\                  ← 文稿（需密码）
├── risk\                    ← 文稿（需密码）
├── publicist\               ← 文稿（宣传员手册，自带 theme.css / theme.js）
└── README.txt               ← 给编辑者看的说明
```

`_app` 与 `_uploads` 都是下划线开头，扫描文稿时会跳过，不会出现在书架上。

宿主机侧另有文稿目录 `D:\ppthtml`，挂载进容器为 `/data`，用于存放和修改 HTML 文件（见第五节）。

---

## 3. 大厅（门户页）设计说明

门户页是一间「材料阅览室」：明亮米白底、鼠尾草绿主色、北欧极简版式。
每份材料在顶部书架上表现为一册竖立的书，**点书脊即进入材料**。

- 书脊上的书名取 `deck.json` 的 `spine` 字段（建议 4–8 字），未填则用 `title`；
  PDF 材料会自动去掉文号、「(1)」这类尾巴再截到 8 个字宽。
  字号会按字数反算，保证竖排一列排完，不会出现单字换列。
- PDF 材料的书脊底部标 `PDF`，书脊顶部多一道细线，和网页材料一眼可分。
- 书脊高度按序号错落（236 / 222 / 208px），颜色按序号从一组低饱和色里循环取，
  依次是鼠尾草绿、燕麦、灰绿、浅鼠尾草、陶土、深灰绿。
- 需要密码的材料，书脊顶部有一把小锁；密码页验证通过后回到材料正文。
- 材料不超过 5 份时，书架右端会自动补一摞横躺的书；不超过 7 份时再补一株盆栽，
  避免书架显得空荡。材料多了会自动隐藏。
- 书架下方是等价的列表视图，含编号、描述、分类、页数。

样式全部在 `public/assets/site.css`，配色集中在文件顶部的 CSS 变量里，
改 `--sage-600` 一类变量即可整体换色。

---

## 4. 启动

### 方式 A：Docker Compose（推荐）

```bash
cd /d/ppthtml/_app        # Windows 资源管理器里就是 D:\ppthtml\_app
docker compose up -d --build
```

访问 `http://localhost:8680`。

停止：`docker compose down`
查看日志：`docker compose logs -f`

### 方式 B：Docker 命令行

```bash
cd /d/ppthtml/_app
docker build -t reading-room:1.2 .
docker run -d --name reading-room \
  -p 8680:8080 \
  -v "D:/ppthtml:/data:ro" \
  -v "D:/ppthtml/_uploads:/data/_uploads" \
  -e DECK_DIR=/data \
  -e UPLOAD_DIR=/data/_uploads \
  -e ADMIN_USER=admin \
  -e ADMIN_PASS=xck123 \
  -e SESSION_SECRET="换成一段随机字符串" \
  -e PASSWORD_BUDGET="你的预算材料密码" \
  -e PASSWORD_RISK="你的合规材料密码" \
  --restart unless-stopped \
  reading-room:1.2
```

> 两个挂载：`/data` 只读（防误删材料），只有 `_uploads` 可写——后台上传的 PDF 落在这里。

> 左侧 `8680` 是宿主机端口（浏览器里访问这个），右侧 `8080` 是容器内端口，不要改。

> Windows 下用 Git Bash 执行时，`/data` 会被 MSYS 当成路径转换，导致挂载失败。
> 在命令前加 `MSYS_NO_PATHCONV=1` 即可，或改用 PowerShell / CMD。
> 用 `docker compose` 启动没有这个问题。

### 方式 C：本机直接跑（无需 Docker）

需要 Node.js 18 以上，无任何 npm 依赖：

```bash
cd /d/ppthtml/_app
SESSION_SECRET=dev-secret PORT=8080 node server.js
```

---

## 5. 局域网访问

服务监听 `0.0.0.0`，启动后控制台会打印可用地址，例如：

```
本机访问   http://localhost:8680
局域网访问 http://192.168.1.23:8680
```

把局域网地址发给同事或投到会议室大屏即可。

**打不开时按顺序排查：**

1. 确认手机/电脑与服务器在同一网段（同一 Wi-Fi 或有线网络）；
2. 在服务器上执行 `ipconfig`（Windows）或 `ip addr`（Linux）确认 IP；
3. 服务器防火墙放行 8680 端口：
   - Windows：`netsh advfirewall firewall add rule name="deck" dir=in action=allow protocol=TCP localport=8680`
   - Linux：`sudo ufw allow 8680/tcp`
4. 若服务器在虚拟机或容器里，确认端口已映射到宿主机。

---

## 6. 修改密码与端口

编辑 `docker-compose.yml`：

```yaml
ports:
  - "8680:8080"        # 左侧是宿主机端口，改成 9090 就用 9090 访问
environment:
  SESSION_SECRET: "改成随机长字符串"
  ADMIN_USER: "admin"        # 管理员账号
  ADMIN_PASS: "新密码"        # 管理员密码，默认 xck123
  PASSWORD_BUDGET: "新密码"
  PASSWORD_RISK: "新密码"
```

改完 `docker compose up -d` 重建容器生效。注意改端口后要重新 `docker compose up -d`，
Docker 不会自动把已有容器换到新端口。

`SESSION_SECRET` 用于给登录 Cookie 签名。**更换后所有已登录会话立即失效**，需重新输入密码——这本身也是强制下线的手段。

---

## 7. 演示操作

| 操作 | 说明 |
|---|---|
| `←` `→` / 空格 | 上一页 / 下一页 |
| 点击画面右侧 | 下一页；左侧 8% 区域为上一页 |
| `O` | 缩略目录，点任意页跳转 |
| `F` | 全屏 |
| `Home` / `End` | 首页 / 末页 |
| 手机左右滑动 | 翻页 |
| 地址栏 `#7` | 直接定位到第 7 页，便于会议中跳转 |

门户页点任意条目进入；材料内部左下角有「返回目录」。

---

## 8. 鉴权机制说明

**材料密码**

- 密码只保存在服务端（环境变量或 `deck.json`），**不会下发到浏览器**；前端仅知道"该材料是否受保护"。
- 验证通过后下发 `HttpOnly` Cookie，内容为 `材料ID + 过期时间 + HMAC 签名`，有效期 8 小时。
- 每份材料的令牌相互隔离，拿到 A 材料的 Cookie 无法访问 B 材料。
- 同一 IP 连续输错 8 次，锁定 10 分钟。
- 静态资源做了路径穿越防护，`../` 无法读取项目外的文件。
- PDF 材料只放行「阅读页」和「那一份 PDF」两个地址，同目录其它文件一律 404；
  直接复制 PDF 地址绕过前端也打不开（无令牌会跳密码页）。

**管理员**

- 账号密码来自环境变量 `ADMIN_USER` / `ADMIN_PASS`（默认 `admin` / `xck123`），
  比对用定长哈希，不泄露长度差异。
- 登录后下发独立的 `rr_admin` Cookie（同样 HttpOnly + 签名，8 小时），与材料令牌互不影响。
- 上传、删除、加密管理接口都会校验这个 Cookie；未登录返回 401。
- 删除只接受 `up-*` 形式的 id，且必须落在 `_uploads` 内，宿主目录里的材料删不到。

**网页端加密管理**

- 管理员首页弹窗的「加密管理」标签对应两个接口：
  `GET /api/admin/protection` 列出全部材料的加密状态与来源，
  `POST /api/admin/protection` 接受 `{ id, mode: on|off|reset, password }`。
- 设置写入 `$SETTINGS_DIR/protection.json`（默认 `/data/_settings`），
  结构为 `{ version: 1, items: { <id>: { enabled, hash } } }`，只存 SHA-256。
- 优先级：网页设置 > 环境变量 > `deck.json` > 内置默认。`enabled:false` 表示显式公开，
  `reset` 删除条目、回落到下层配置。
- 访问令牌的签名载荷里带了当前密码指纹，所以改密后旧令牌立即失效；换的是别的材料则不受影响。
- 删除后台上传材料时，会顺带清掉它在 `protection.json` 里的条目。

> 说明：这是"内部资料分级查阅"级别的防护，足以应对会议室场景与普通同事误入，
> 但不适合作为对外公开发布的安全边界。如需更强控制，可加 Nginx Basic Auth 或接入院内统一身份认证。

---

## 9. 宿主机文稿目录 `D:\ppthtml`

`D:\ppthtml` 挂载为容器内 `/data`，服务启动时扫描该目录，**每个含 `index.html` 的子目录就是一份材料**。

当前目录内容：

```
D:\ppthtml\
├── README.txt           # 面向编辑者的操作说明
├── overview\            # 主报告
│   ├── index.html
│   └── deck.json
├── budget\              # 预算材料
├── risk\                # 合规材料
└── publicist\           # 宣传员手册（launch-deck 模板）
    ├── index.html
    ├── theme.css
    ├── theme.js
    └── deck.json
```

**改文件即生效**：编辑 `D:\ppthtml\overview\index.html` 保存后，浏览器刷新就能看到，不用重启容器、不用重建镜像。

**同名覆盖**：宿主目录里的 `overview` / `budget` / `risk` 会覆盖镜像内置的同名材料。删掉整个文件夹，则自动回退到镜像内置版本——所以改坏了可以直接删掉重来。

### 新增一份材料

1. 在 `D:\ppthtml` 下新建文件夹，名字就是访问地址里的 ID，例如 `products`；
2. 放入 `index.html`（可以从 `overview` 复制一份再改）；
3. 可选放 `deck.json` 描述元信息：

```json
{
  "order": 4,
  "title": "材料标题",
  "subtitle": "副标题",
  "tag": "内部资料",
  "chapter": "分类",
  "desc": "目录页卡片上的一句话说明",
  "meta": "12 页 · 含图表",
  "accent": "teal",
  "password": "abc123"
}
```

- `order` 控制排序，不填默认 90（排在最后）；
- `accent` 可选 `teal` / `amber` / `plum`；
- 填了 `password` 就需要密码，不填则公开。

**密码的两种给法**：写进 `deck.json` 是明文、且会随文件夹复制；更稳妥的是用环境变量 `PASSWORD_<文件夹名大写>`，例如 `PASSWORD_PRODUCTS`。环境变量优先级高于 `deck.json`。

4. 刷新门户页，新条目自动出现。

### 写新页面

每页是一个 `<section class="slide">`，封面用 `slide cover`，结束页用 `slide end`：

```html
<section class="slide" data-nav="目录里显示的标题">
  <div class="s-head">
    <div class="kicker">章节名</div>
    <h2 class="s-title">大标题，可用 <em>高亮</em> 片段</h2>
    <p class="s-sub">副标题说明</p>
  </div>
  <div class="s-body">
    <!-- 正文 -->
  </div>
</section>
```

样式与脚本直接引用容器内的 `/assets/deck.css`、`/assets/deck.js`，无需自备。可复用的组件类：
`grid g2/g3/g4`、`card`、`tbl`、`flow`、`steps`、`gantt-row`、`note`、`stat`、`pill`。

材料文件夹内的相对路径（`./图片.png`、`./style.css`）可正常访问；以 `_` 或 `.` 开头的子目录会被跳过，适合放素材。

---

## 10. PDF 材料与后台上传

### 三种上书架的方式

| 方式 | 操作 | 适合谁 |
|---|---|---|
| 放进根目录 | 把 `xxx.pdf` 直接拷到 `D:\ppthtml\` | 任何人（有服务器文件权限） |
| 放进子目录 | 拷到 `D:\ppthtml\某个文件夹\`（该文件夹内没有 `index.html`） | 想按文件夹归类 |
| 后台上传 | 首页右上角「管理」→ 登录 → 拖入 PDF | 院办日常使用，不用碰服务器 |

前两种是「**放进去就上架**」：拷完刷新浏览器即出现，不用重启容器。
第三种会写进 `D:\ppthtml\_uploads\<id>\`，一份材料一个目录，内含 `deck.json` + 原始 PDF。

### 后台上传

1. 首页右上角点「管理」，输入 `admin` / `xck123`（登录后按钮变成「上传材料」）；
2. 拖入 PDF 或点击选择，可填书名、书脊短名（建议 6 字以内）、分类、访问密码、摘要；
3. 点「上传并上书架」——进度条走完，书架和清单立刻多出一本；
4. 同一个弹窗底部列出「已上传材料」，可逐条删除（删除会连磁盘文件一起删掉）。

限制与校验：

- 单份上限 512 MB；服务端会校验文件头 `%PDF-`，不是真 PDF 会被拒绝；
- 上传时留空「访问密码」即公开；填了就需要密码，密码只以 SHA-256 哈希存盘；
- 只能删除后台上传的材料，宿主目录里的材料不会被误删。

### PDF 阅读页

点 PDF 书脊进入 `/deck/<id>/`，页面是一个阅读器外壳：顶栏有标题、分类、大小，
右侧「新窗口打开」「下载」；正文用浏览器自带的 PDF 阅读器渲染，**支持分段加载**，
大文件也能秒开、可跳页、可搜索。

PDF 走的是和网页材料同一套鉴权：受保护的 PDF，直接复制文件地址也打不开（会跳密码页），
服务端只放行「阅读页」和「那一份 PDF」两个地址，同一目录里的其它文件一律 404。

### 想给 PDF 配副标题 / 指定排序

编辑 `D:\ppthtml\_uploads\<id>\deck.json` 即可，字段与网页材料的 `deck.json` 相同，
另有 `file`（PDF 文件名，勿改）、`size`、`uploadedAt`。改完刷新页面生效。

---

## 11. 导出为 PDF

浏览器打开材料 → `Ctrl + P` → 目标打印机选「另存为 PDF」→ 纸张选横向、边距选「无」、勾选「背景图形」。
样式表已内置打印规则，每页幻灯片会独立分页。

---

## 12. 技术说明

- 服务端零第三方依赖，镜像基于 `node:20-alpine`，约 140 MB，冷启动 1 秒内。
- 前端无构建步骤、无外部 CDN、无网络字体，断网环境可正常演示。
- 幻灯片为固定 1280×720 舞台，按窗口等比缩放，投影仪与笔记本均不变形。
- PDF 用浏览器自带阅读器渲染，服务端实现了 `Range` 分段响应，大文件可边下边看、能直接跳页。
- PDF 默认缩放按纸张尺寸算：先读 `/MediaBox` 与 `/Rotate` 得到实际显示尺寸，
  手机按宽度铺满、电脑按阅读栏宽度定档（上限 120%），不会一打开就撑满屏幕。
  顶栏「适宽 / 整页」可随时切换。
- 上传走 `application/pdf` 原始字节流（不用 multipart），边收边写盘，
  先落 `.incoming` 临时文件、校验 `%PDF-` 后再改名，失败自动清理。
