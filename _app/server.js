'use strict';

/**
 * 材料阅览室 · 网页演示文稿与 PDF 阅览服务
 * 零第三方依赖，仅使用 Node 内置模块，便于离线构建与局域网部署。
 *
 * 材料来源：
 *   1) 镜像内置：public/decks/<id>/index.html
 *   2) 宿主目录：$DECK_DIR（默认 /data）
 *      - 含 index.html 的子目录 → 网页演示文稿
 *      - 任意位置散放的 *.pdf   → PDF 材料，自动上书架
 *   3) 上传目录：$UPLOAD_DIR（默认 /data/_uploads）
 *      - 管理员在首页上传的 PDF，含 deck.json 描述元信息
 * 同名时宿主/上传优先，便于直接改宿主机上的文件而无需重建镜像。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT || '8080', 10);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const BUILTIN_DIR = path.join(PUBLIC_DIR, 'decks');
const EXTERNAL_DIR = path.resolve(process.env.DECK_DIR || '/data');
const UPLOAD_DIR = path.resolve(
  process.env.UPLOAD_DIR || path.join(EXTERNAL_DIR, '_uploads')
);
/* 管理员在网页上改的加密设置：单独可写挂载，不碰只读的 /data 材料目录 */
const SETTINGS_DIR = path.resolve(
  process.env.SETTINGS_DIR || path.join(EXTERNAL_DIR, '_settings')
);
const PROTECTION_FILE = path.join(SETTINGS_DIR, 'protection.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const AUTH_TTL_MS = 8 * 60 * 60 * 1000; // 材料访问令牌 8 小时

/* 管理员账户：可用环境变量覆盖，默认 admin / xck123 */
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'xck123';
const ADMIN_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_COOKIE = 'rr_admin';

const MAX_UPLOAD = 512 * 1024 * 1024; // 单份 PDF 上限 512 MB

/* ------------------------------------------------------------------ */
/* 内置文稿清单（宿主目录中的同名文稿会覆盖此处定义）                   */
/* ------------------------------------------------------------------ */

const BUILTIN_DECKS = [
  {
    id: 'overview',
    order: 1,
    title: '商标设计与 OEM 产品落地',
    spine: '商标与 OEM',
    subtitle: '全流程汇报 · 提请院领导审议',
    tag: '主报告',
    chapter: '决策汇报',
    desc: '从立项动因、注册类别、六阶段流程到时间表、预算与待决策事项的完整汇报。',
    meta: '18 页 · 约 12 分钟',
    accent: 'teal',
  },
  {
    id: 'budget',
    order: 2,
    title: '预算测算与采购路径',
    spine: '预算与采购',
    subtitle: '费用构成 · 政府采购比选 · 合同要点',
    tag: '内部资料',
    chapter: '财务与采购',
    desc: '设计费、官费、代理费逐项测算，限额标准判定与三种采购方式比选，合同关键条款。',
    meta: '9 页 · 含测算表',
    accent: 'amber',
    password: process.env.PASSWORD_BUDGET || 'budget2026',
  },
  {
    id: 'risk',
    order: 3,
    title: '合规红线与风险应对',
    spine: '合规与风险',
    subtitle: '商标近似 · 无形资产 · 委托生产责任',
    tag: '内部资料',
    chapter: '法务与合规',
    desc: '抢注与近似驳回、字号与商标冲突、无形资产入账与授权审批、OEM 质量责任边界。',
    meta: '8 页 · 含风险清单',
    accent: 'plum',
    password: process.env.PASSWORD_RISK || 'risk2026',
  },
];

/* ------------------------------------------------------------------ */
/* 工具函数                                                            */
/* ------------------------------------------------------------------ */

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();

function safeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function sign(payload) {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
}

/** 当前密码的指纹：管理员改密后，旧令牌自动失效 */
function deckKey(deckId) {
  const deck = findDeck(deckId);
  const secret = deck ? String(deck.passwordHash || deck.password || 'open') : 'missing';
  return crypto.createHash('sha256').update(secret).digest('hex').slice(0, 12);
}

function issueToken(deckId) {
  const exp = Date.now() + AUTH_TTL_MS;
  const payload = `${deckId}.${exp}.${deckKey(deckId)}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token, deckId) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const [deck, exp, key, sig] = parts;
  if (deck !== deckId || key !== deckKey(deckId)) return false;
  const expected = sign(`${deck}.${exp}.${key}`);
  if (!safeEqual(sig, expected)) return false;
  return Number(exp) > Date.now();
}

/* 管理员会话令牌：payload = admin.<exp> */
function issueAdminToken() {
  const exp = Date.now() + ADMIN_TTL_MS;
  const payload = `admin.${exp}`;
  return `${payload}.${sign(payload)}`;
}

function verifyAdminToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [who, exp, sig] = parts;
  if (who !== 'admin') return false;
  if (!safeEqual(sig, sign(`admin.${exp}`))) return false;
  return Number(exp) > Date.now();
}

/* Cookie 名只能是 ASCII，用 id 的哈希保证中文目录名也能用 */
function cookieName(deckId) {
  return 'deck_auth_' + crypto.createHash('sha1').update(deckId).digest('hex').slice(0, 10);
}

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx < 0) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  });
  return out;
}

function envKeyFor(id) {
  return 'PASSWORD_' + id.toUpperCase().replace(/[^A-Z0-9]/g, '_');
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* 网页端加密设置                                                      */
/* 结构：{ version: 1, items: { <deckId>: { enabled, hash } } }        */
/* enabled:false 表示管理员显式设为公开；没有条目则沿用原配置。        */
/* ------------------------------------------------------------------ */

function readProtection() {
  const cfg = readJson(PROTECTION_FILE);
  if (!cfg || typeof cfg !== 'object' || !cfg.items || typeof cfg.items !== 'object') {
    return { version: 1, items: {} };
  }
  return cfg;
}

function writeProtection(cfg) {
  fs.mkdirSync(SETTINGS_DIR, { recursive: true });
  const tmp = PROTECTION_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, PROTECTION_FILE);
}

/** 网页设置优先级最高：覆盖环境变量、deck.json 与继承的密码 */
function applyProtectionOverrides(list) {
  const cfg = readProtection();
  for (const d of list) {
    const o = cfg.items[d.id];
    if (!o || typeof o !== 'object') continue;
    if (o.enabled && o.hash) {
      d.password = '';
      d.passwordHash = String(o.hash);
      d.passwordExplicit = true;
      d.pwdFrom = 'admin';
    } else if (o.enabled === false) {
      d.password = '';
      d.passwordHash = '';
      d.passwordExplicit = true;
      d.pwdFrom = 'admin-off';
    }
  }
  return list;
}

/** 中文与字母保留，其余字符压成连字符，用作稳定 id */
function slug(s) {
  return String(s || '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[\s\u3000]+/g, '-')
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'doc';
}

/** 保留原始文件名（去掉危险字符），供浏览器下载时显示 */
function safeFileName(name, fallback = 'document.pdf') {
  let n = String(name || '')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  if (!/\.pdf$/i.test(n)) n += '.pdf';
  if (n.length > 90) n = n.slice(0, 86) + '.pdf';
  return n || fallback;
}

function humanSize(bytes) {
  if (!bytes) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return mb.toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

/** 读取 PDF 字节（大文件抽样：头 / 中 / 尾各 1 MB） */
function readPdfSample(file, size) {
  const fd = fs.openSync(file, 'r');
  try {
    if (size <= 24 * 1024 * 1024) {
      const buf = Buffer.alloc(size);
      fs.readSync(fd, buf, 0, size, 0);
      return buf.toString('latin1');
    }
    const chunk = 1024 * 1024;
    const offsets = [0, Math.floor(size / 2) - chunk / 2, size - chunk];
    return offsets
      .map((off) => {
        const o = Math.max(0, off);
        const buf = Buffer.alloc(Math.min(chunk, size - o));
        fs.readSync(fd, buf, 0, buf.length, o);
        return buf.toString('latin1');
      })
      .join('\n');
  } finally {
    fs.closeSync(fd);
  }
}

const pageSizeCache = new Map();

/** 从 PDF 里读「显示尺寸」：MediaBox 加 Rotate，用于前端计算默认缩放 */
function pdfPageSize(file) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return { w: 595, h: 842 };
  }
  const key = `${file}:${st.size}:${st.mtimeMs}`;
  const hit = pageSizeCache.get(key);
  if (hit) return hit;

  let out = { w: 595, h: 842 }; // 兜底按 A4 纵向
  try {
    const s = readPdfSample(file, st.size);
    const m = /\/MediaBox\s*\[\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*\]/.exec(s);
    if (m) {
      let w = Math.abs(parseFloat(m[3]) - parseFloat(m[1]));
      let h = Math.abs(parseFloat(m[4]) - parseFloat(m[2]));
      // 页面带旋转时，显示尺寸要跟着换过来
      const r = /\/Rotate\s+(-?\d+)/.exec(s);
      const deg = r ? ((parseInt(r[1], 10) % 360) + 360) % 360 : 0;
      if (deg === 90 || deg === 270) {
        const t = w;
        w = h;
        h = t;
      }
      if (w > 50 && h > 50 && w < 20000 && h < 20000) {
        out = { w: Math.round(w), h: Math.round(h) };
      }
    }
  } catch {}

  if (pageSizeCache.size > 500) pageSizeCache.clear();
  pageSizeCache.set(key, out);
  return out;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

function sendJson(res, status, obj, headers = {}) {
  send(res, status, JSON.stringify(obj), {
    'Content-Type': 'application/json; charset=utf-8',
    ...headers,
  });
}

/* ------------------------------------------------------------------ */
/* 材料发现                                                            */
/* ------------------------------------------------------------------ */

const isPdf = (name) => /\.pdf$/i.test(name);

function readPdfNames(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && isPdf(e.name))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

function pdfDeck({ id, dir, file, order, title, chapter, tag, desc }) {
  let size = 0;
  try {
    size = fs.statSync(path.join(dir, file)).size;
  } catch {
    size = 0;
  }
  return {
    id,
    kind: 'pdf',
    dir,
    file,
    external: true,
    order,
    title: title || file.replace(/\.pdf$/i, ''),
    spine: '',
    subtitle: '',
    tag: tag || 'PDF 文档',
    chapter: chapter || 'PDF 材料',
    desc: desc || '直接放入目录的 PDF 文件，可在浏览器内翻页阅读。',
    meta: humanSize(size),
    accent: 'clay',
    size,
    password: '',
  };
}

/** 扫描宿主目录：子目录含 index.html 即网页文稿；散放的 PDF 也算一份材料 */
function scanExternalDecks() {
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(EXTERNAL_DIR, { withFileTypes: true });
  } catch {
    return out;
  }

  /* 根目录直接放置的 PDF */
  for (const name of readPdfNames(EXTERNAL_DIR)) {
    out.push(
      pdfDeck({
        id: 'pdf-' + slug(name),
        dir: EXTERNAL_DIR,
        file: name,
        order: 90,
        chapter: 'PDF 材料',
      })
    );
  }

  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const id = e.name;
    if (id.startsWith('.') || id.startsWith('_') || id.startsWith('$')) continue;
    const dir = path.join(EXTERNAL_DIR, id);
    const hasIndex = fs.existsSync(path.join(dir, 'index.html'));

    if (hasIndex) {
      const meta = readJson(path.join(dir, 'deck.json')) || {};
      const pwdEnv = process.env[envKeyFor(id)];
      const hasPwdKey = Object.prototype.hasOwnProperty.call(meta, 'password');

      out.push({
        id,
        kind: 'html',
        external: true,
        dir,
        order: Number.isFinite(meta.order) ? meta.order : 90,
        title: meta.title || id,
        spine: meta.spine || '',
        subtitle: meta.subtitle || '',
        tag: meta.tag || '自定义材料',
        chapter: meta.chapter || '宿主目录',
        desc: meta.desc || '来自宿主机目录的自定义材料。',
        meta: meta.meta || '',
        accent: meta.accent || 'teal',
        password: pwdEnv || (hasPwdKey ? String(meta.password || '') : ''),
        passwordHash: meta.passwordHash ? String(meta.passwordHash) : '',
        passwordExplicit: hasPwdKey || Boolean(pwdEnv) || Boolean(meta.passwordHash),
        pwdFrom: pwdEnv ? 'env' : hasPwdKey || meta.passwordHash ? 'deck' : '',
      });
      continue;
    }

    /* 没有 index.html 的子目录：其中的 PDF 各算一份材料 */
    for (const name of readPdfNames(dir)) {
      out.push(
        pdfDeck({
          id: 'pdf-' + slug(id) + '-' + slug(name),
          dir,
          file: name,
          order: 90,
          chapter: id,
          desc: '「' + id + '」目录中的 PDF 文件。',
        })
      );
    }
  }
  return out;
}

/** 扫描管理员上传目录：每个子目录一份 deck.json + 一个 PDF */
function scanUploadedDecks() {
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(UPLOAD_DIR, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (e.name.startsWith('.')) continue;
    const dir = path.join(UPLOAD_DIR, e.name);
    const meta = readJson(path.join(dir, 'deck.json'));
    if (!meta || !meta.file) continue;
    const file = String(meta.file);
    if (!isPdf(file) || !fs.existsSync(path.join(dir, file))) continue;

    const size = Number(meta.size) || (() => {
      try {
        return fs.statSync(path.join(dir, file)).size;
      } catch {
        return 0;
      }
    })();

    out.push({
      id: e.name,
      kind: 'pdf',
      uploaded: true,
      external: true,
      dir,
      file,
      order: Number.isFinite(meta.order) ? meta.order : 10,
      title: meta.title || file.replace(/\.pdf$/i, ''),
      spine: meta.spine || '',
      subtitle: meta.subtitle || '',
      tag: meta.tag || 'PDF 文档',
      chapter: meta.chapter || '上传材料',
      desc: meta.desc || '',
      meta: humanSize(size),
      accent: meta.accent || 'clay',
      size,
      original: meta.original || file,
      uploadedAt: meta.uploadedAt || '',
      password: meta.password ? String(meta.password) : '',
      passwordHash: meta.passwordHash ? String(meta.passwordHash) : '',
      passwordExplicit: Boolean(meta.password || meta.passwordHash),
      pwdFrom: meta.password || meta.passwordHash ? 'upload' : '',
    });
  }
  return out;
}

/** 合并内置、宿主、上传三类材料；id 冲突时后者覆盖前者 */
function allDecks() {
  const map = new Map();
  for (const d of BUILTIN_DECKS) {
    map.set(d.id, {
      ...d,
      kind: 'html',
      external: false,
      dir: path.join(BUILTIN_DIR, d.id),
      password: process.env[envKeyFor(d.id)] || d.password || '',
      passwordHash: '',
      pwdFrom: process.env[envKeyFor(d.id)] ? 'env' : d.password ? 'builtin' : '',
    });
  }
  for (const d of scanExternalDecks()) {
    const prev = map.get(d.id);
    // 宿主目录覆盖内置文稿时，若未显式配置密码，则继承内置的密码，避免误开放
    if (prev && !d.passwordExplicit && !d.passwordHash) {
      d.password = prev.password || '';
      d.passwordHash = prev.passwordHash || '';
      if (prev.password || prev.passwordHash) {
        d.pwdFrom = prev.pwdFrom || 'inherited';
      }
    }
    map.set(d.id, d);
  }
  for (const d of scanUploadedDecks()) map.set(d.id, d);
  const list = [...map.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return applyProtectionOverrides(list);
}

function findDeck(id) {
  return allDecks().find((d) => d.id === id) || null;
}

const isProtected = (deck) => Boolean(deck.password || deck.passwordHash);

function passwordMatches(deck, pwd) {
  if (deck.passwordHash) {
    return safeEqual(sha256(pwd).toString('hex'), String(deck.passwordHash));
  }
  return safeEqual(sha256(pwd), sha256(deck.password));
}

function publicView(deck, cookies) {
  const prot = isProtected(deck);
  return {
    id: deck.id,
    kind: deck.kind || 'html',
    order: deck.order,
    title: deck.title,
    spine: deck.spine || '',
    subtitle: deck.subtitle,
    tag: deck.tag,
    chapter: deck.chapter,
    desc: deck.desc,
    meta: deck.meta,
    accent: deck.accent,
    size: deck.size || 0,
    external: !!deck.external,
    uploaded: !!deck.uploaded,
    protected: prot,
    unlocked: prot ? verifyToken(cookies[cookieName(deck.id)], deck.id) : true,
  };
}

/* ------------------------------------------------------------------ */
/* 登录失败限速                                                        */
/* ------------------------------------------------------------------ */

const attempts = new Map();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;

function rateLimited(key) {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now - rec.start > WINDOW_MS) {
    attempts.set(key, { start: now, count: 0 });
    return false;
  }
  return rec.count >= MAX_ATTEMPTS;
}

function bumpAttempt(key) {
  const now = Date.now();
  const rec = attempts.get(key);
  if (!rec || now - rec.start > WINDOW_MS) {
    attempts.set(key, { start: now, count: 1 });
  } else {
    rec.count += 1;
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [k, rec] of attempts) {
    if (now - rec.start > WINDOW_MS) attempts.delete(k);
  }
}, 5 * 60 * 1000).unref();

/* ------------------------------------------------------------------ */
/* 静态文件（支持 Range，PDF 阅读器需要分段请求）                       */
/* ------------------------------------------------------------------ */

function serveFile(req, res, absPath, opts = {}) {
  fs.stat(absPath, (err, stat) => {
    if (err || !stat.isFile()) {
      return send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    const ext = path.extname(absPath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const total = stat.size;
    const cache = opts.noCache
      ? 'no-store'
      : ext === '.html'
        ? 'no-store'
        : 'public, max-age=120';

    const range = req && req.headers.range;
    if (range && /^bytes=/.test(range) && total > 0) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      let start;
      let end;
      if (!m) {
        return send(res, 416, '', { 'Content-Range': `bytes */${total}` });
      }
      if (m[1] === '') {
        const len = parseInt(m[2], 10) || 0;
        start = Math.max(0, total - len);
        end = total - 1;
      } else {
        start = parseInt(m[1], 10);
        end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
      }
      if (Number.isNaN(start) || start >= total || start > end) {
        return send(res, 416, '', { 'Content-Range': `bytes */${total}` });
      }
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': cache,
        'X-Content-Type-Options': 'nosniff',
      });
      return fs.createReadStream(absPath, { start, end }).pipe(res);
    }

    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
    });
    if (req && req.method === 'HEAD') return res.end();
    fs.createReadStream(absPath).pipe(res);
  });
}

/** 在 root 目录内安全地发送文件 */
function serveWithin(req, res, absPath, rootDir) {
  const root = path.normalize(rootDir);
  const target = path.normalize(absPath);
  if (target !== root && !target.startsWith(root + path.sep)) {
    return send(res, 403, 'Forbidden');
  }
  return serveFile(req, res, target);
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  serveWithin(req, res, path.join(PUBLIC_DIR, rel), PUBLIC_DIR);
}

function readBody(req, limit, cb) {
  let body = '';
  let done = false;
  req.on('data', (chunk) => {
    if (done) return;
    body += chunk;
    if (body.length > limit) {
      done = true;
      req.destroy();
      cb(new Error('too-large'));
    }
  });
  req.on('end', () => {
    if (done) return;
    done = true;
    cb(null, body);
  });
  req.on('error', () => {
    if (done) return;
    done = true;
    cb(new Error('aborted'));
  });
}

/* ------------------------------------------------------------------ */
/* 上传                                                               */
/* ------------------------------------------------------------------ */

function cleanStr(v, max) {
  return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
}

/** 收流落盘，边写边计数；超过上限或客户端中断时清理临时文件 */
function receivePdf(req, destFile, cb) {
  const tmp = destFile + '.incoming';
  const ws = fs.createWriteStream(tmp);
  let bytes = 0;
  let failed = false;

  const cleanup = (err) => {
    if (failed) return;
    failed = true;
    try {
      ws.destroy();
    } catch {}
    fs.unlink(tmp, () => {});
    cb(err);
  };

  req.on('data', (chunk) => {
    bytes += chunk.length;
    if (bytes > MAX_UPLOAD) {
      cleanup(new Error('文件超过 512 MB 上限'));
      req.destroy();
    }
  });
  req.on('aborted', () => cleanup(new Error('上传中断')));
  req.on('error', () => cleanup(new Error('上传中断')));
  ws.on('error', () => cleanup(new Error('写入失败')));
  ws.on('finish', () => {
    if (failed) return;
    if (bytes === 0) return cleanup(new Error('没有收到文件内容'));
    // 校验 PDF 魔数，避免把任意文件塞进书架
    let head = Buffer.alloc(5);
    try {
      const fd = fs.openSync(tmp, 'r');
      fs.readSync(fd, head, 0, 5, 0);
      fs.closeSync(fd);
    } catch {
      return cleanup(new Error('读取上传文件失败'));
    }
    if (head.toString('latin1') !== '%PDF-') {
      return cleanup(new Error('不是有效的 PDF 文件'));
    }
    fs.rename(tmp, destFile, (err) => {
      if (err) return cleanup(new Error('保存失败'));
      failed = true;
      cb(null, bytes);
    });
  });

  req.pipe(ws);
}

function handleUpload(req, res, parsed, isAdmin) {
  if (!isAdmin) {
    req.resume(); // 丢弃请求体，避免连接挂住
    return sendJson(res, 401, { ok: false, message: '请先登录管理员账户' });
  }

  const q = parsed.searchParams;
  const id = 'up-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
  const dir = path.join(UPLOAD_DIR, id);
  const fileName = safeFileName(q.get('filename'));

  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    return sendJson(res, 500, { ok: false, message: '无法创建存储目录，请检查挂载权限' });
  }

  receivePdf(req, path.join(dir, fileName), (err, bytes) => {
    if (err) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
      return sendJson(res, 400, { ok: false, message: err.message || '上传失败' });
    }

    const title = cleanStr(q.get('title'), 60) || fileName.replace(/\.pdf$/i, '');
    const pwd = cleanStr(q.get('password'), 64);
    const orderRaw = q.get('order');
    const orderNum = orderRaw === null ? NaN : Number(orderRaw);
    const meta = {
      order: Number.isFinite(orderNum) ? orderNum : 10,
      title,
      spine: cleanStr(q.get('spine'), 12),
      subtitle: cleanStr(q.get('subtitle'), 60),
      tag: cleanStr(q.get('tag'), 12) || 'PDF 文档',
      chapter: cleanStr(q.get('chapter'), 12) || '上传材料',
      desc: cleanStr(q.get('desc'), 160),
      accent: 'clay',
      file: fileName,
      original: fileName,
      size: bytes,
      uploadedAt: new Date().toISOString(),
      passwordHash: pwd ? sha256(pwd).toString('hex') : '',
    };

    try {
      fs.writeFileSync(path.join(dir, 'deck.json'), JSON.stringify(meta, null, 2), 'utf8');
    } catch {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
      return sendJson(res, 500, { ok: false, message: '写入描述文件失败' });
    }

    return sendJson(res, 200, {
      ok: true,
      deck: { id, title, protected: Boolean(meta.passwordHash), size: bytes },
    });
  });
}

/* ------------------------------------------------------------------ */
/* 请求处理                                                            */
/* ------------------------------------------------------------------ */

function handle(req, res) {
  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsed.pathname;
  const cookies = parseCookies(req.headers.cookie);
  const isAdmin = verifyAdminToken(cookies[ADMIN_COOKIE]);
  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  /* 健康检查 */
  if (pathname === '/healthz') {
    const decks = allDecks();
    return sendJson(res, 200, {
      ok: true,
      decks: decks.length,
      pdf: decks.filter((d) => d.kind === 'pdf').length,
    });
  }

  /* 清单接口：只暴露是否受保护，不下发密码 */
  if (pathname === '/api/decks' && req.method === 'GET') {
    return sendJson(res, 200, allDecks().map((d) => publicView(d, cookies)));
  }

  /* 单份材料元信息，供密码页与 PDF 阅读页显示标题 */
  const one = pathname.match(/^\/api\/deck\/([^/]+)\/?$/);
  if (one && req.method === 'GET') {
    const deck = findDeck(decodeURIComponent(one[1]));
    if (!deck) return sendJson(res, 404, { ok: false, message: '材料不存在' });
    const payload = {
      ...publicView(deck, cookies),
      file: deck.kind === 'pdf' ? deck.file : '',
    };
    if (deck.kind === 'pdf') {
      payload.page = pdfPageSize(path.join(deck.dir, deck.file));
    }
    return sendJson(res, 200, payload);
  }

  /* ---------------- 管理员 ---------------- */

  if (pathname === '/api/admin/state' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, admin: isAdmin, user: isAdmin ? ADMIN_USER : '' });
  }

  if (pathname === '/api/admin/login' && req.method === 'POST') {
    if (rateLimited('admin:' + ip)) {
      return sendJson(res, 429, { ok: false, message: '尝试次数过多，请 10 分钟后再试' });
    }
    return readBody(req, 4096, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch {
        return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      }
      const user = String(payload.user || '').trim();
      const pwd = String(payload.password || '');
      const okUser = safeEqual(sha256(user), sha256(ADMIN_USER));
      const okPwd = safeEqual(sha256(pwd), sha256(ADMIN_PASS));
      if (!okUser || !okPwd) {
        bumpAttempt('admin:' + ip);
        return sendJson(res, 401, { ok: false, message: '账号或密码不正确' });
      }
      const token = issueAdminToken();
      const maxAge = Math.floor(ADMIN_TTL_MS / 1000);
      return sendJson(
        res,
        200,
        { ok: true, user: ADMIN_USER },
        {
          'Set-Cookie': `${ADMIN_COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`,
        }
      );
    });
  }

  if (pathname === '/api/admin/logout' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': `${ADMIN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    });
  }

  if (pathname === '/api/admin/upload' && req.method === 'POST') {
    return handleUpload(req, res, parsed, isAdmin);
  }

  if (pathname === '/api/admin/delete' && req.method === 'POST') {
    if (!isAdmin) return sendJson(res, 401, { ok: false, message: '请先登录管理员账户' });
    return readBody(req, 4096, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch {
        return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      }
      const id = String(payload.id || '');
      // 只允许删除上传目录内的材料，且 id 必须是上传时生成的格式
      if (!/^up-[a-z0-9-]+$/.test(id)) {
        return sendJson(res, 400, { ok: false, message: '只能删除后台上传的材料' });
      }
      const dir = path.join(UPLOAD_DIR, id);
      const root = path.normalize(UPLOAD_DIR);
      if (!path.normalize(dir).startsWith(root + path.sep)) {
        return sendJson(res, 403, { ok: false, message: '非法路径' });
      }
      try {
        fs.rmSync(dir, { recursive: true, force: true });
        // 顺带清掉这份材料在网页上设置的加密覆盖，避免留下孤儿配置
        const cfg = readProtection();
        if (cfg.items[id]) {
          delete cfg.items[id];
          writeProtection(cfg);
        }
      } catch {
        return sendJson(res, 500, { ok: false, message: '删除失败，请检查文件占用' });
      }
      return sendJson(res, 200, { ok: true });
    });
  }

  /* ---------------- 网页端加密管理（管理员） ---------------- */

  if (pathname === '/api/admin/protection' && req.method === 'GET') {
    if (!isAdmin) {
      return sendJson(res, 401, { ok: false, message: '请先登录管理员账户' });
    }
    const items = allDecks().map((d) => ({
      id: d.id,
      title: d.title,
      kind: d.kind || 'html',
      protected: isProtected(d),
      source: d.pwdFrom || '',
      custom: d.pwdFrom === 'admin' || d.pwdFrom === 'admin-off',
    }));
    return sendJson(res, 200, { ok: true, items });
  }

  if (pathname === '/api/admin/protection' && req.method === 'POST') {
    if (!isAdmin) {
      return sendJson(res, 401, { ok: false, message: '请先登录管理员账户' });
    }
    return readBody(req, 4096, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch {
        return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      }
      const id = String(payload.id || '').trim();
      const mode = String(payload.mode || '');
      if (!findDeck(id)) {
        return sendJson(res, 400, { ok: false, message: '材料不存在' });
      }
      if (!['on', 'off', 'reset'].includes(mode)) {
        return sendJson(res, 400, { ok: false, message: '操作不支持' });
      }
      const pwd = String(payload.password || '');
      if (mode === 'on' && !pwd) {
        return sendJson(res, 400, { ok: false, message: '请先填写访问密码' });
      }
      if (pwd.length > 64) {
        return sendJson(res, 400, { ok: false, message: '密码不能超过 64 个字符' });
      }

      const cfg = readProtection();
      cfg.version = 1;
      cfg.items = cfg.items || {};
      if (mode === 'reset') {
        delete cfg.items[id];
      } else if (mode === 'on') {
        cfg.items[id] = { enabled: true, hash: sha256(pwd).toString('hex') };
      } else {
        cfg.items[id] = { enabled: false, hash: '' };
      }
      try {
        writeProtection(cfg);
      } catch {
        return sendJson(res, 500, { ok: false, message: '保存失败，请检查 _settings 目录权限' });
      }
      const deck = findDeck(id);
      return sendJson(res, 200, {
        ok: true,
        id,
        protected: deck ? isProtected(deck) : mode === 'on',
      });
    });
  }

  /* ---------------- 材料访问密码 ---------------- */

  if (pathname === '/api/auth' && req.method === 'POST') {
    return readBody(req, 4096, (err, body) => {
      if (err) return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      if (rateLimited(ip)) {
        return sendJson(res, 429, { ok: false, message: '尝试次数过多，请 10 分钟后再试' });
      }
      let payload = {};
      try {
        payload = JSON.parse(body || '{}');
      } catch {
        return sendJson(res, 400, { ok: false, message: '请求格式错误' });
      }
      const deckId = String(payload.deck || '');
      const pwd = String(payload.password || '');
      const deck = findDeck(deckId);
      if (!deck) {
        return sendJson(res, 400, { ok: false, message: '材料不存在' });
      }
      if (!isProtected(deck)) {
        return sendJson(res, 200, {
          ok: true,
          redirect: `/deck/${encodeURIComponent(deckId)}/`,
        });
      }
      if (!passwordMatches(deck, pwd)) {
        bumpAttempt(ip);
        return sendJson(res, 401, { ok: false, message: '访问密码不正确' });
      }
      const token = issueToken(deckId);
      const maxAge = Math.floor(AUTH_TTL_MS / 1000);
      return sendJson(
        res,
        200,
        { ok: true, redirect: `/deck/${encodeURIComponent(deckId)}/` },
        {
          'Set-Cookie': `${cookieName(deckId)}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`,
        }
      );
    });
  }

  /* 退出访问 */
  if (pathname === '/api/logout') {
    const deckId = parsed.searchParams.get('deck') || '';
    return send(res, 302, '', {
      Location: '/',
      'Set-Cookie': `${cookieName(deckId)}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    });
  }

  /* ---------------- 材料入口及其相对资源 ---------------- */

  const m = pathname.match(/^\/deck\/([^/]+)(\/.*)?$/);
  if (m) {
    let deckId;
    let tail = m[2] || '';
    try {
      deckId = decodeURIComponent(m[1]);
      if (tail) tail = decodeURIComponent(tail);
    } catch {
      return send(res, 400, 'Bad Request', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (deckId.includes('..') || deckId.includes('/') || deckId.includes('\\')) {
      return send(res, 403, 'Forbidden');
    }
    const deck = findDeck(deckId);
    if (!deck) {
      return send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (isProtected(deck) && !verifyToken(cookies[cookieName(deckId)], deckId)) {
      return send(res, 302, '', {
        Location: `/gate.html?deck=${encodeURIComponent(deckId)}`,
      });
    }
    // 目录型资源必须带尾部斜杠，否则文稿内的相对路径（./theme.css）会被解析到上一级
    if (!m[2]) {
      const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      return send(res, 302, '', {
        Location: `/deck/${encodeURIComponent(deckId)}/${qs}`,
      });
    }

    /* PDF 材料：只放行内置阅读页与那一份 PDF 本身，避免顺带暴露目录里其它文件 */
    if (deck.kind === 'pdf') {
      if (tail === '/' || tail === '/index.html') {
        return serveFile(req, res, path.join(PUBLIC_DIR, 'pdfview.html'), { noCache: true });
      }
      if (tail === '/' + deck.file) {
        return serveFile(req, res, path.join(deck.dir, deck.file), { noCache: true });
      }
      return send(res, 404, 'Not Found', { 'Content-Type': 'text/plain; charset=utf-8' });
    }

    const rest = tail !== '/' ? tail : '/index.html';
    return serveWithin(req, res, path.join(deck.dir, rest), deck.dir);
  }

  if (pathname === '/' || pathname === '/index.html') {
    return serveStatic(req, res, '/index.html');
  }

  return serveStatic(req, res, pathname);
}

const server = http.createServer((req, res) => {
  try {
    handle(req, res);
  } catch (err) {
    console.error('[error]', err);
    if (!res.headersSent) {
      send(res, 500, 'Internal Server Error', {
        'Content-Type': 'text/plain; charset=utf-8',
      });
    }
  }
});

server.listen(PORT, HOST, () => {
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  } catch (err) {
    console.warn('  [警告] 上传目录不可写：' + UPLOAD_DIR);
  }
  try {
    fs.mkdirSync(SETTINGS_DIR, { recursive: true });
  } catch (err) {
    console.warn('  [警告] 加密设置目录不可写：' + SETTINGS_DIR);
  }

  const nets = require('os').networkInterfaces();
  const addrs = [];
  Object.values(nets).forEach((list) =>
    (list || []).forEach((n) => {
      if (n.family === 'IPv4' && !n.internal) addrs.push(n.address);
    })
  );
  const inDocker = fs.existsSync('/.dockerenv');
  const decks = allDecks();
  const ext = decks.filter((d) => d.external).length;
  const pdfs = decks.filter((d) => d.kind === 'pdf').length;

  console.log('');
  console.log('  材料阅览室 · 演示文稿服务已启动');
  console.log('  ─────────────────────────────────────────────');
  console.log(`  本机访问   http://localhost:${PORT}`);
  if (inDocker) {
    console.log('  容器内网   ' + (addrs.length ? addrs.map((a) => `http://${a}:${PORT}`).join('  ') : '无'));
    console.log(`  局域网访问 请用宿主机 IP，例如 http://192.168.x.x:${PORT}`);
    console.log('             （在宿主机执行 ipconfig 查看 IPv4 地址）');
  } else {
    addrs.forEach((a) => console.log(`  局域网访问 http://${a}:${PORT}`));
  }
  console.log(`  宿主目录   ${EXTERNAL_DIR}` +
    (fs.existsSync(EXTERNAL_DIR) ? `（已发现 ${ext} 份）` : '（未挂载，仅使用内置文稿）'));
  console.log(`  上传目录   ${UPLOAD_DIR}`);
  console.log(`  已加载材料 ${decks.length} 份（PDF ${pdfs} 份，受保护 ${decks.filter(isProtected).length} 份）`);
  console.log(`  管理员     ${ADMIN_USER} / ${ADMIN_PASS === 'xck123' ? '默认密码，建议尽快修改' : '已自定义'}`);
  console.log('');
});
