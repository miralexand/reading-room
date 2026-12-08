========================================
 网页 PPT 存放目录（宿主机 D:\ppthtml）
========================================

这个目录已挂载进 Docker 容器，路径为 /data。
容器启动后会自动扫描本目录，**新增或修改文件后刷新浏览器即可生效，不需要重启容器、不需要重建镜像**。


零、目录里都有什么
----------------------------------------
  overview\  budget\  risk\  publicist\   四份材料，各一个文件夹
  _uploads\                    后台上传的 PDF 存放在这里（自动生成，可写）
  _app\                        容器本身的程序文件（Dockerfile、server.js 等）
  README.txt                   本文件

_app 与 _uploads 都是下划线开头的，扫描文稿时会自动跳过，不会出现在书架上。
_app 是容器运行所必需的，**不要删除，也不要往里放材料**。
要改程序（比如换配色、改端口），才进这个目录。

（_app\public\decks 里还有一份同名材料，那是镜像内置的备用副本：
外面的 overview\ 之类改了、坏了、删了，才会用到它。日常编辑改外面的就行。）


零之一、直接放 PDF 就能上书架
----------------------------------------
最简单的办法：把 xxx.pdf 直接拷到本目录（D:\ppthtml）下，
刷新浏览器，书架上就多出一本，点开就能在浏览器里翻页看。

也可以放进某个子文件夹（该文件夹里没有 index.html 时），
书脊上会显示文件夹名。放进去就生效，不用重启容器。

不想碰服务器文件的话，用网页上传：
  首页右上角「管理」→ 账号 admin / 密码 xck123 → 拖入 PDF → 上传
上传的文件会存进 _uploads\，同样立刻可读，还能顺手设访问密码、填书脊短名。


一、新增一份材料
----------------------------------------
1. 在本目录下新建一个文件夹，文件夹名就是访问地址里的 ID（建议用英文，如 products）；
2. 文件夹里放一个 index.html，就是这份 PPT 的内容；
3. 可选：放一个 deck.json 描述标题、排序、是否需要密码（见下）。

完成后访问 http://<服务器IP>:8680 ，书架和列表会自动多出一条。


二、deck.json 可填字段
----------------------------------------
{
  "order": 4,                          // 排序，数字小的排前面；不填默认 90
  "title": "材料标题",                  // 目录页显示的大标题
  "spine": "书脊短名",                  // 书架上竖排的书名，建议 4-8 字；不填则用 title
  "subtitle": "副标题",                 // 密码页显示在标题下方
  "tag": "内部资料",                    // 标题旁的角标
  "chapter": "分类",                    // 列表右侧的分类文字
  "desc": "一句话说明",                 // 列表里的描述
  "meta": "12 页 · 含图表",             // 列表右侧的补充信息
  "accent": "teal",                    // 配色：teal / amber / plum
  "password": "abc123"                 // 填了就需要密码，不填则公开
}

【密码在哪里看、在哪里改】
  1. 预算测算与采购路径：_app\docker-compose.yml 的 environment 里
       PASSWORD_BUDGET: "budget2026"
     合规红线同理是 PASSWORD_RISK。改完在 _app 目录执行
       docker compose up -d
     重建容器才生效（只改文件不重建，运行中的容器还是旧密码）。
  2. 首页「管理」的登录密码：同文件 ADMIN_USER / ADMIN_PASS，默认 admin / xck123。
  3. 新建的网页材料：在该材料 deck.json 里填 "password"，或用环境变量
     PASSWORD_<目录名大写>（如 products 对应 PASSWORD_PRODUCTS）；两者都填时环境变量优先。
  4. 后台上传的 PDF：上传弹窗里填「访问密码」，存为
     _uploads\<id>\deck.json 的 passwordHash（SHA-256，看不到明文）。
  5. 网页上查不到任何密码，这是故意的：前端只知道材料是否受保护。

  注意：deck.json 里的 accent（teal / amber / plum / clay）是书脊配色，不是密码。

【在网页上管理加密】
  首页右上角「管理」→ 登录 → 切到「加密管理」标签，可以看到全部材料：
    · 修改密码 / 开启加密：先填新密码，再点按钮
    · 关闭加密：把材料设为公开，会先弹窗确认
    · 恢复默认：删掉网页设置，回到配置文件里的密码
  设置保存在 _settings\protection.json，只有密码哈希、没有明文；
  它的优先级高于环境变量和 deck.json。改密后该材料之前发出的访问令牌立即失效。

关于 spine：书脊上竖排的字，越短越好看。留空的话会用 title 全名，
字号会自动缩小以适应书脊高度，但太长会显得挤。

注意：password 写在这里是明文，且会随文件夹一起被复制。
更稳妥的做法是删掉 password 字段，改用容器的环境变量：
  PASSWORD_<文件夹名大写> = 密码
例如文件夹叫 products，就在 docker-compose.yml 里加：
  PASSWORD_PRODUCTS: "你的密码"


三、如何做一份新的 PPT
----------------------------------------
最省事的办法：复制 overview 文件夹，改个名字，然后编辑里面的 index.html。

页面结构（每一页是一个 <section class="slide">）：

  <section class="slide" data-nav="这一页的目录标题">
    <div class="s-head">
      <div class="kicker">章节名</div>
      <h2 class="s-title">大标题，可用 <em>高亮</em> 片段</h2>
      <p class="s-sub">副标题说明</p>
    </div>
    <div class="s-body">
      ... 正文，用 card / tbl / flow / steps / gantt / note 等现成组件 ...
    </div>
  </section>

封面页用 <section class="slide cover">，结束页用 <section class="slide end">。
样式文件引用的是容器内的 /assets/deck.css 与 /assets/deck.js，不用自己准备。


四、可用的版式组件（直接抄 overview 里的写法）
----------------------------------------
  grid g2 / g3 / g4     两栏、三栏、四栏栅格
  card                  卡片，加 tint / tint-gold / tint-red 变底色
  tbl / tbl compact     表格
  flow / flow-item      横向阶段流程
  steps / step          纵向编号步骤
  gantt-row / gantt-bar 甘特图
  note / note gold      提示条，note red 为警示
  stat                  大数字统计块
  pill                  小标签，加 gold / grey / red


五、演示操作
----------------------------------------
  ← →  空格        翻页
  点画面右侧        下一页
  O                缩略目录
  F                全屏
  地址加 #7         直接跳到第 7 页
  手机左右滑动      翻页


六、说明
----------------------------------------
- 本目录与镜像内置的三份材料同名（overview / budget / risk），
  此处优先。改这里的文件，页面立刻变化；删掉整个文件夹，则回退到镜像内置版本。
- 子文件夹名以 _ 或 . 开头的会被跳过，可用于放图片、草稿等附属文件。
- 单份材料内部的相对路径（./图片.png、./style.css）可以正常使用。
- PDF 材料没有 deck.json 时，书名取文件名，书脊自动取前几个字
  （会先去掉「XX 发〔2025〕27号_」这类文号和末尾的「(1)」）。
  想指定，就在 _uploads\<id>\deck.json 里填 title 和 spine。
- 书架上的编号是显示顺序（01、02……），PDF 的书脊底部标「PDF」。
