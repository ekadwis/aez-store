/**
 * AVEZ STORE - WhatsApp Catalog & Management Bot
 * =====================================
 * Bot katalog produk, manajemen grup, dan customer service untuk grup WhatsApp.
 *
 * FITUR UTAMA:
 *  - Member ketik "list"            -> muncul katalog produk (otomatis dari semua produk)
 *  - Member ketik nama produk       -> muncul isi/harga produk itu
 *  - Auto Sapaan & Welcome/Out Msg  -> sambutan member masuk & ucapan perpisahan saat keluar
 *  - Buka / Tutup Grup              -> manual (.open / .close) dan terjadwal otomatis (.autoopen / .autoclose)
 *  - Toggle ON/OFF                  -> saklar aktivasi fitur per grup (.welcome, .out, .autogreet, .autoschedule)
 *  - Status Pesanan (.proses/.done) -> notifikasi status pesanan pelanggan
 *  - Manajemen Produk (CRUD)        -> tambah, edit, hapus, rename katalog oleh admin
 */

const fs    = require("fs");
const path  = require("path");
const https = require("https");

// ─── Load settings.json ───────────────────────────────────────────────────────
const SETTINGS_PATH = path.join(__dirname, "settings.json");
let CONFIG;
try {
  CONFIG = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8"));
} catch (e) {
  console.error("❌ settings.json tidak ditemukan atau rusak!\n   Isi settings.json dengan nomor HP kamu.");
  process.exit(1);
}

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");
const qrcode = require("qrcode-terminal");
const pino   = require("pino");

// Anti-crash: error kecil jangan matiin bot
process.on("uncaughtException",  (e) => console.log("⚠️  uncaughtException:", e.message));
process.on("unhandledRejection", (e) => console.log("⚠️  unhandledRejection:", e?.message || e));

// ─── File paths ───────────────────────────────────────────────────────────────
const DATA_PATH = path.join(__dirname, "data.json");
const AUTH_DIR  = path.join(__dirname, "auth");

// ─── Gist Backup Config ──────────────────────────────────────────────────────
const GIST_TOKEN = process.env.GIST_TOKEN || CONFIG.gistToken || "";
const GIST_ID    = process.env.GIST_ID    || CONFIG.gistId    || "";
const GIST_FILE  = "data.json"; // nama file di dalam Gist

// ─── Default Structure & Load Data ────────────────────────────────────────────
const DEFAULT_DATA = {
  commands: {},
  storeName: "AVEZ STORE",
  headerText: "",
  welcomeText: "",
  leaveText: "",
  prosesText: "",
  doneText: "",
  openText: "",
  closeText: "",
  toggles: {
    welcome: true,
    leave: true,
    autoGreet: true,
    autoSchedule: true,
  },
  schedule: {
    open: "06:00",
    close: "22:00",
  },
  groups: {},
};

let data = { ...DEFAULT_DATA };
if (fs.existsSync(DATA_PATH)) {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
    data = {
      ...DEFAULT_DATA,
      ...raw,
      toggles:  { ...DEFAULT_DATA.toggles,  ...(raw.toggles || {}) },
      schedule: { ...DEFAULT_DATA.schedule, ...(raw.schedule || {}) },
      groups:   raw.groups || {},
    };
  } catch (e) {
    console.log("⚠️  data.json rusak, pakai default kosong.");
  }
}

function saveData() {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
  // Auto-backup ke Gist (non-blocking)
  backupToGist().catch((e) => console.log("⚠️  Gist backup gagal:", e.message));
}

// ─── Gist Backup & Restore ───────────────────────────────────────────────────
function gistRequest(method, body) {
  return new Promise((resolve, reject) => {
    if (!GIST_TOKEN || !GIST_ID) return reject(new Error("GIST_TOKEN / GIST_ID belum diset"));
    const payload = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: "api.github.com",
      path: `/gists/${GIST_ID}`,
      method,
      headers: {
        "Authorization": `token ${GIST_TOKEN}`,
        "User-Agent": "avez-store-bot",
        "Accept": "application/vnd.github.v3+json",
        ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
      },
    };
    const req = https.request(opts, (res) => {
      let chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString();
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(JSON.parse(raw)); } catch { resolve(raw); }
        } else {
          reject(new Error(`Gist API ${res.statusCode}: ${raw.slice(0, 200)}`));
        }
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function backupToGist() {
  if (!GIST_TOKEN || !GIST_ID) return; // skip kalau belum diset
  const content = JSON.stringify(data, null, 2);
  await gistRequest("PATCH", {
    files: { [GIST_FILE]: { content } },
  });
  console.log("☁️  Data berhasil di-backup ke Gist.");
}

async function restoreFromGist() {
  if (!GIST_TOKEN || !GIST_ID) {
    console.log("ℹ️  Gist belum dikonfigurasi, skip restore. (Set GIST_TOKEN & GIST_ID)");
    return false;
  }
  try {
    const gist = await gistRequest("GET");
    const file = gist.files && gist.files[GIST_FILE];
    if (!file || !file.content) {
      console.log("ℹ️  Gist ada tapi file data.json kosong, skip restore.");
      return false;
    }
    const remote = JSON.parse(file.content);
    data = {
      ...DEFAULT_DATA,
      ...remote,
      toggles:  { ...DEFAULT_DATA.toggles,  ...(remote.toggles || {}) },
      schedule: { ...DEFAULT_DATA.schedule, ...(remote.schedule || {}) },
      groups:   remote.groups || {},
    };
    fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
    console.log(`☁️  Data di-restore dari Gist! (${Object.keys(data.commands || {}).length} produk)`);
    return true;
  } catch (e) {
    console.log("⚠️  Gagal restore dari Gist:", e.message);
    return false;
  }
}

// ─── Group Settings & Toggles Helpers ─────────────────────────────────────────
function ensureGroupData(jid) {
  if (!data.groups) data.groups = {};
  if (!data.groups[jid]) {
    data.groups[jid] = {
      toggles: { ...data.toggles },
      schedule: { ...data.schedule },
    };
  }
  if (!data.groups[jid].toggles) data.groups[jid].toggles = { ...data.toggles };
  if (!data.groups[jid].schedule) data.groups[jid].schedule = { ...data.schedule };
  return data.groups[jid];
}

function getGroupToggle(jid, key, defaultVal = true) {
  if (data.groups && data.groups[jid] && data.groups[jid].toggles && data.groups[jid].toggles[key] !== undefined) {
    return data.groups[jid].toggles[key];
  }
  if (data.toggles && data.toggles[key] !== undefined) {
    return data.toggles[key];
  }
  return defaultVal;
}

function setGroupToggle(jid, key, val) {
  ensureGroupData(jid);
  data.groups[jid].toggles[key] = val;
  // Juga sinkronkan ke global default
  if (!data.toggles) data.toggles = {};
  data.toggles[key] = val;
  saveData();
}

function getGroupSchedule(jid) {
  if (data.groups && data.groups[jid] && data.groups[jid].schedule) {
    return { ...data.schedule, ...data.groups[jid].schedule };
  }
  return data.schedule || { open: "06:00", close: "22:00" };
}

function setGroupSchedule(jid, type, timeStr) {
  ensureGroupData(jid);
  data.groups[jid].schedule[type] = timeStr;
  if (!data.schedule) data.schedule = {};
  data.schedule[type] = timeStr;
  saveData();
}

/* =====================================================================
 *  DEFAULT TEMPLATES & BUILDERS
 * ===================================================================== */

// ─── Welcome Message ──────────────────────────────────────────────────────────
const DEFAULT_WELCOME =
  `𐙚 𝗪𝗘𝗟𝗖𝗢𝗠𝗘 𝗧𝗢 𝗢𝗨𝗥 𝗚𝗥𝗢𝗨𝗣 𐙚\n` +
  `\n` +
  `˚₊‧꒰ა ♡ ໒꒱ ‧₊˚\n` +
  `𝗛𝗮𝗶𝗶 𝗯𝗲𝘀𝘁𝗶𝗲 {member}, 𝘄𝗲𝗹𝗰𝗼𝗺𝗲 𝘆𝗮𝗮! 🦢💌\n` +
  `Makasih sudah join ke grup ini ‹𝟹\n` +
  `\n` +
  `Di sini tersedia premium apps & berbagai layanan dengan harga ramah di kantong, mulai dari 1K aja! 🎀✨\n` +
  `\n` +
  `╭────────── 𐙚 𝗖𝗔𝗥𝗔 𝗢𝗥𝗗𝗘𝗥 𐙚 ──────────╮\n` +
  `│ ♡ Mau lihat & beli produk? Ketik LIST\n` +
  `│ ♡ Mau melakukan pembayaran? Ketik PAY AMI\n` +
  `│ ♡ Jangan lupa cek catalogue & pricelist\n` +
  `│ ♡ Wajib tanya stok sebelum order\n` +
  `╰────────────────────────────────╯\n` +
  `\n` +
  `𐚁 Wajib baca rules / ketentuan grup sebelum order\n` +
  `𐚁 Order dengan format yang jelas yaa 💬\n` +
  `\n` +
  `₊˚⊹♡ Semoga betah dan happy shopping di sini! ♡⊹˚₊\n` +
  `˚˖𓍢ִ໋🦢 𝗺𝘂𝗿𝗮𝗵 • 𝗮𝗺𝗮𝗻 • 𝗽𝗿𝗼𝘀𝗲𝘀 𝗻𝘆𝗮𝗺𝗮𝗻`;

function buildWelcome(memberJid) {
  const sNum = digits(memberJid);
  const storeName = data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (data.welcomeText && data.welcomeText.trim()) ? data.welcomeText : DEFAULT_WELCOME;
  return template
    .replace(/\{member\}/g, `@${sNum}`)
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
}

// ─── Leave / Out Message ──────────────────────────────────────────────────────
const DEFAULT_LEAVE =
  `╭────────────୨ৎ────────────╮\n` +
  `𐙚 𝗚𝗢𝗢𝗗𝗕𝗬𝗘 𐙚\n` +
  `╰────────────୨ৎ────────────╯\n` +
  `\n` +
  `˚₊‧꒰ა ♡ ໒꒱ ‧₊˚\n` +
  `Selamat tinggal {member} 🦢💌\n` +
  `Terima kasih sudah pernah bergabung dan berbelanja di *{store}*!\n` +
  `\n` +
  `Semoga harimu menyenangkan dan sampai jumpa lagi di lain waktu yaa ‹𝟹\n` +
  `\n` +
  `_— Admin {store}_`;

function buildLeave(memberJid) {
  const sNum = digits(memberJid);
  const storeName = data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (data.leaveText && data.leaveText.trim()) ? data.leaveText : DEFAULT_LEAVE;
  return template
    .replace(/\{member\}/g, `@${sNum}`)
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
}

// ─── Buka & Tutup Grup Message ────────────────────────────────────────────────
const DEFAULT_OPEN =
  `╭────────────୨ৎ────────────╮\n` +
  `𐙚 𝗚𝗥𝗨𝗣 𝗗𝗜𝗕𝗨𝗞𝗔 𐙚\n` +
  `╰────────────୨ৎ────────────╯\n` +
  `\n` +
  `🔓 *Halo semuanya! Grup telah DIBUKA kembali.*\n` +
  `Sekarang semua member sudah bisa mengirim pesan dan melakukan order 🛍️✨\n` +
  `\n` +
  `📅 Tanggal : {date}\n` +
  `⏰ Pukul   : {time}\n` +
  `\n` +
  `Ketik *list* untuk melihat daftar produk & pricelist kami.\n` +
  `Selamat berbelanja di *{store}*! 🩰\n` +
  `\n` +
  `_— Admin {store}_`;

const DEFAULT_CLOSE =
  `╭────────────୨ৎ────────────╮\n` +
  `𐙚 𝗚𝗥𝗨𝗣 𝗗𝗜𝗧𝗨𝗧𝗨𝗣 𐙚\n` +
  `╰────────────୨ৎ────────────╯\n` +
  `\n` +
  `🔒 *Pemberitahuan: Grup DITUTUP sementara.*\n` +
  `Hanya admin yang dapat mengirim pesan. Pesanan yang masuk akan segera kami selesaikan 🌙💤\n` +
  `\n` +
  `📅 Tanggal : {date}\n` +
  `⏰ Pukul   : {time}\n` +
  `\n` +
  `Grup akan dibuka kembali sesuai jadwal operasional.\n` +
  `Terima kasih atas pengertiannya bestie! 🎀\n` +
  `\n` +
  `_— Admin {store}_`;

function buildOpen(customReason = "") {
  const storeName = data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (data.openText && data.openText.trim()) ? data.openText : DEFAULT_OPEN;
  let text = template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
  if (customReason && customReason.trim()) {
    text += `\n\n📌 *Catatan:* ${customReason.trim()}`;
  }
  return text;
}

function buildClose(customReason = "") {
  const storeName = data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (data.closeText && data.closeText.trim()) ? data.closeText : DEFAULT_CLOSE;
  let text = template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
  if (customReason && customReason.trim()) {
    text += `\n\n📌 *Catatan:* ${customReason.trim()}`;
  }
  return text;
}

// ─── Proses & Done Message ────────────────────────────────────────────────────
const DEFAULT_PROSES =
  `╭────────────୨ৎ────────────╮\n` +
  `𐙚 𝗦𝗧𝗔𝗧𝗨𝗦 𝗣𝗘𝗦𝗔𝗡𝗔𝗡 𐙚\n` +
  `╰────────────୨ৎ────────────╯\n` +
  `\n` +
  `🔄 Pesanan kamu sedang *DIPROSES* ya!\n` +
  `Mohon tunggu sebentar, kami segera handle ordermu 🩰\n` +
  `\n` +
  `_— Admin {store}_`;

const DEFAULT_DONE =
  `╭────────────୨ৎ────────────╮\n` +
  `𐙚 𝗦𝗧𝗔𝗧𝗨𝗦 𝗣𝗘𝗦𝗔𝗡𝗔𝗡 𐙚\n` +
  `╰────────────୨ৎ────────────╯\n` +
  `\n` +
  `✅ Pesanan kamu sudah *SELESAI*!\n` +
  `Terima kasih sudah order di sini 🎀\n` +
  `Jangan lupa kasih feedback ya!\n` +
  `\n` +
  `_— Admin {store}_`;

function buildProses() {
  const storeName = data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (data.prosesText && data.prosesText.trim()) ? data.prosesText : DEFAULT_PROSES;
  return template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
}

function buildDone() {
  const storeName = data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (data.doneText && data.doneText.trim()) ? data.doneText : DEFAULT_DONE;
  return template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
}

// ─── List Katalog ─────────────────────────────────────────────────────────────
function buildList(date, time, senderJid) {
  const sNum = digits(senderJid);
  const storeName = data.storeName || "AVEZ STORE";
  const headerText = data.headerText && data.headerText.trim()
    ? data.headerText
    : storeName;

  // Build item list dari semua produk
  const keys = Object.keys(data.commands || {}).sort();
  let itemList = "";
  if (keys.length > 0) {
    keys.forEach((k) => {
      itemList += `┊ 𐙚 *${data.commands[k].name}*\n`;
    });
  } else {
    itemList = `┊ _(Belum ada produk. Admin ketik .add command <nama>)_\n`;
  }

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 ${headerText} 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `♡ 𝙃𝙚𝙡𝙡𝙤 @${sNum}\n` +
    `♡ 𝙒𝙚𝙡𝙘𝙤𝙢𝙚 𝙩𝙤 ${storeName} 𓂃 ࣪˖ ִֶָ𐀔\n` +
    `\n` +
    `✦ 𝘿𝙖𝙩𝙚 : ${date} ⊹˚.\n` +
    `✦ 𝙏𝙞𝙢𝙚 : ${time} ⊹˚.\n` +
    `\n` +
    `╭────────── 𐙚 LIST 𐙚 ──────────╮\n` +
    itemList +
    `╰────────────────────────────────╯\n` +
    `\n` +
    `\`\`\`    𐙚 𝗛𝗔𝗣𝗣𝗬 𝗦𝗛𝗢𝗣𝗣𝗜𝗡𝗚 & 𝗢𝗥𝗗𝗘𝗥𝗜𝗡𝗚 𐙚\`\`\``
  );
}

// ─── Tampilan Detail Produk ───────────────────────────────────────────────────
function buildProduct(productName, content) {
  return (
    `╭──────────────୨ৎ──────────────╮\n` +
    `𐙚 ${productName} 𐙚\n` +
    `╰──────────────୨ৎ──────────────╯\n` +
    `\n` +
    content +
    `\n\n` +
    `\`\`\`    𐙚 𝗧𝗛𝗔𝗡𝗞 𝗬𝗢𝗨 𝗙𝗢𝗥 𝗢𝗥𝗗𝗘𝗥𝗜𝗡𝗚 𐙚\`\`\``
  );
}

// ─── Status Dashboard ─────────────────────────────────────────────────────────
function buildStatus(jid, groupName = "Grup Ini") {
  const storeName = data.storeName || "AVEZ STORE";
  const welcomeOn   = getGroupToggle(jid, "welcome", true);
  const leaveOn     = getGroupToggle(jid, "leave", true);
  const autoGreetOn = getGroupToggle(jid, "autoGreet", true);
  const schedOn     = getGroupToggle(jid, "autoSchedule", true);
  const sched       = getGroupSchedule(jid);

  const badge = (b) => (b ? "✅ ON" : "❌ OFF");

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗦𝗧𝗔𝗧𝗨𝗦 & 𝗦𝗘𝗧𝗧𝗜𝗡𝗚 𝗕𝗢𝗧 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `🏪 *Store*   : ${storeName}\n` +
    `📍 *Grup*    : ${groupName}\n` +
    `📦 *Produk*  : ${Object.keys(data.commands || {}).length} item\n` +
    `\n` +
    `━━━ ⚙️ *STATUS FITUR (ON/OFF)* ━━━\n` +
    `• Welcome Message  : ${badge(welcomeOn)}\n` +
    `• Out/Leave Msg    : ${badge(leaveOn)}\n` +
    `• Auto Sapaan      : ${badge(autoGreetOn)}\n` +
    `• Auto Schedule    : ${badge(schedOn)}\n` +
    `\n` +
    `━━━ ⏰ *JADWAL BUKA/TUTUP* ━━━\n` +
    `• Auto Buka  : *${sched.open || "Nonaktif"}*\n` +
    `• Auto Tutup : *${sched.close || "Nonaktif"}*\n` +
    `\n` +
    `_Ketik .help untuk daftar perintah mengubah setelan di atas._`
  );
}

/* ===================================================================== */

// ─── Helpers ──────────────────────────────────────────────────────────────────
function digits(s) {
  return (s || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function normNum(s) {
  let d = (s || "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0"))  d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return d;
}

const OWNER_SET = new Set((CONFIG.ownerNumbers || []).map(normNum).filter(Boolean));
function isOwner(jid) {
  return OWNER_SET.has(normNum(digits(jid)));
}

function getText(msg) {
  const m = msg.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  );
}

const MONTHS = ["January","February","March","April","May","June","July",
  "August","September","October","November","December"];

function nowParts() {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: CONFIG.timezone || "Asia/Jakarta", hour12: false,
    year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date());
  const get = (t) => f.find((p) => p.type === t)?.value || "";
  const pad = (n) => String(n).padStart(2, "0");
  const date = `${pad(get("day"))}/${MONTHS[parseInt(get("month"), 10) - 1]}/${get("year")}`;
  const time = `${get("hour")}:${get("minute")}:${get("second")}`;
  return { date, time };
}

async function canEdit(sock, jid, sender) {
  if (isOwner(sender)) return true;
  if (!jid.endsWith("@g.us")) return false;
  try {
    const md   = await sock.groupMetadata(jid);
    const sNum = digits(sender);
    for (const p of md.participants) {
      const isAdmin = p.admin === "admin" || p.admin === "superadmin";
      if (!isAdmin) continue;
      if (p.id === sender || (sNum && digits(p.id) === sNum)) return true;
    }
  } catch (e) {
    console.log("Gagal ambil admin grup:", e.message);
  }
  return false;
}

function matchCodePrefix(text) {
  const low = text.trim().toLowerCase();
  let best = null;
  for (const key of Object.keys(data.commands || {})) {
    if (low === key || low.startsWith(key + " ") || low.startsWith(key + "\n")) {
      if (!best || key.length > best.length) best = key;
    }
  }
  return best;
}

// ─── Auto Scheduler (Buka & Tutup Grup Terjadwal) ─────────────────────────────
let lastTriggerMinute = "";
function startScheduler(sock) {
  setInterval(async () => {
    try {
      if (!sock || !sock.user) return;

      const f = new Intl.DateTimeFormat("en-GB", {
        timeZone: CONFIG.timezone || "Asia/Jakarta", hour12: false,
        hour: "2-digit", minute: "2-digit",
      }).formatToParts(new Date());
      const get = (t) => f.find((p) => p.type === t)?.value || "00";
      const currentHM = `${get("hour")}:${get("minute")}`;

      if (currentHM === lastTriggerMinute) return;
      lastTriggerMinute = currentHM;

      const groupJids = Object.keys(data.groups || {});
      for (const groupJid of groupJids) {
        if (!groupJid.endsWith("@g.us")) continue;

        const scheduleOn = getGroupToggle(groupJid, "autoSchedule", true);
        if (!scheduleOn) continue;

        const sched = getGroupSchedule(groupJid);
        if (!sched) continue;

        // Auto Close Check
        if (sched.close && sched.close !== "off" && sched.close === currentHM) {
          console.log(`⏰ [Auto-Close] Menutup grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "announcement");
            await sock.sendMessage(groupJid, { text: buildClose("Jadwal Tutup Otomatis") });
          } catch (err) {
            console.log(`⚠️ Gagal auto-close grup ${groupJid}:`, err.message);
          }
        }

        // Auto Open Check
        if (sched.open && sched.open !== "off" && sched.open === currentHM) {
          console.log(`⏰ [Auto-Open] Membuka grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "not_announcement");
            await sock.sendMessage(groupJid, { text: buildOpen("Jadwal Buka Otomatis") });
          } catch (err) {
            console.log(`⚠️ Gagal auto-open grup ${groupJid}:`, err.message);
          }
        }
      }
    } catch (e) {
      console.log("⚠️ Scheduler error:", e.message);
    }
  }, 25000);
}

// ─── Bot Start ────────────────────────────────────────────────────────────────
async function start() {
  // Auto-restore data dari Gist saat pertama kali start jika lokal kosong
  const localHasData = data.commands && Object.keys(data.commands).length > 0;
  if (!localHasData) {
    console.log("📂 Data lokal kosong, mencoba restore dari Gist...");
    await restoreFromGist();
  } else {
    console.log(`📂 Data lokal ditemukan (${Object.keys(data.commands).length} produk).`);
  }

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version }          = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth:   state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: false,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.log("\n=== SCAN QR INI PAKAI WA BOT (" + CONFIG.botNumber + ") ===\n");
      qrcode.generate(qr, { small: true });
    }
    if (connection === "open") {
      console.log("\n✅ AVEZ STORE BOT TERHUBUNG!\n");
      console.log("👉 Member ketik 'list' untuk lihat produk.");
      console.log("👉 Admin ketik '.help' untuk bantuan.\n");
      // Mulai scheduler setelah terhubung
      startScheduler(sock);
    }
    if (connection === "close") {
      const code      = lastDisconnect?.error?.output?.statusCode;
      const reconnect = code !== DisconnectReason.loggedOut;
      console.log("Koneksi putus. Reconnect:", reconnect);
      if (reconnect) setTimeout(start, 3000);
      else console.log("Logout. Hapus folder 'auth' lalu jalankan ulang untuk scan QR baru.");
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try {
        await handleMessage(sock, msg);
      } catch (e) {
        console.log("Error handle pesan:", e.message);
      }
    }
  });

  // ─── Welcome & Leave/Out Message Handler ──────────────────────────────────────
  sock.ev.on("group-participants.update", async (ev) => {
    try {
      const groupJid = ev.id;
      ensureGroupData(groupJid);

      // 1. Member Masuk (Welcome)
      if (ev.action === "add") {
        const isWelcomeOn = getGroupToggle(groupJid, "welcome", true);
        if (isWelcomeOn) {
          for (const memberJid of ev.participants) {
            const welcomeMsg = buildWelcome(memberJid);
            await sock.sendMessage(groupJid, {
              text: welcomeMsg,
              mentions: [memberJid],
            });
            console.log(`👋 Welcome message sent to ${digits(memberJid)} in ${groupJid}`);
          }
        }
      }

      // 2. Member Keluar / Dikeluarkan (Leave/Out)
      if (ev.action === "remove") {
        const isLeaveOn = getGroupToggle(groupJid, "leave", true);
        if (isLeaveOn) {
          for (const memberJid of ev.participants) {
            const leaveMsg = buildLeave(memberJid);
            await sock.sendMessage(groupJid, {
              text: leaveMsg,
              mentions: [memberJid],
            });
            console.log(`👋 Out/Leave message sent for ${digits(memberJid)} in ${groupJid}`);
          }
        }
      }
    } catch (e) {
      console.log("⚠️  Error update partisipan grup:", e.message);
    }
  });
}

// ─── Handle Pesan Masuk ───────────────────────────────────────────────────────
async function handleMessage(sock, msg) {
  if (msg.key.fromMe) return;
  const jid = msg.key.remoteJid;
  if (!jid) return;
  if (!jid.endsWith("@g.us")) return; // hanya respon di grup
  const sender = msg.key.participant || msg.participant || jid;
  const raw    = getText(msg);
  const text   = raw.trim();
  if (!text) return;

  // Catat grup ke data jika belum ada
  ensureGroupData(jid);

  const reply  = (t, extra = {}) => sock.sendMessage(jid, { text: t, ...extra });
  const lower  = text.toLowerCase();
  const prefix = CONFIG.prefix || ".";

  // ─── Auto-reply sapaan ────────────────────────────────────────────────────
  const autoGreetOn = getGroupToggle(jid, "autoGreet", CONFIG.autoGreet ?? true);
  if (autoGreetOn) {
    const greets = ["halo", "hai", "hi", "hello", "hei", "p", "permisi", "ping"];
    if (greets.includes(lower)) {
      const sNum = digits(sender);
      const storeName = data.storeName || "Avez Store";
      return reply(
        `Halo @${sNum}! 👋\nWelcome to *${storeName}* 🩰\nKetik *list* untuk lihat katalog produk kami ya!`,
        { mentions: [sender] }
      );
    }
  }

  // ===== PERINTAH ADMIN / PREFIX =====
  if (text.startsWith(prefix)) {
    const cmd     = lower.slice(prefix.length).split(" ")[0];
    const cmdFull = lower.slice(prefix.length);
    const rest    = text.slice(prefix.length + cmd.length + 1);

    // .help / .menu
    if (cmd === "help" || cmd === "menu") {
      return reply(adminHelp(prefix));
    }

    // .ping
    if (cmd === "ping") {
      const t0 = Date.now();
      await reply("🏓 Pong!");
      const t1 = Date.now();
      const storeName = data.storeName || "Avez Store";
      return reply(`🩰 *${storeName} Bot*\n✅ Aktif\n📦 Total produk: ${Object.keys(data.commands || {}).length}\n⏱️ Ping: ${t1 - t0}ms`);
    }

    // .status / .botstatus / .settings
    if (cmd === "status" || cmd === "botstatus" || cmd === "settings") {
      let groupName = "Grup";
      try {
        const md = await sock.groupMetadata(jid);
        if (md && md.subject) groupName = md.subject;
      } catch (e) {}
      return reply(buildStatus(jid, groupName));
    }

    // ==========================================
    // VALIDASI ADMIN / OWNER UNTUK SEMUA CRUD & PENGATURAN
    // ==========================================
    const allowed = await canEdit(sock, jid, sender);
    if (!allowed) {
      return reply(`🚫 Maaf, hanya *admin grup* yang bisa mengubah setelan/data bot.\nKetik *${prefix}help* untuk info.`);
    }

    // ─── TOGGLE ON / OFF COMMANDS ──────────────────────────────────────────
    // .welcome on / off
    if (cmd === "welcome") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "welcome", true);
        return reply(`✅ Fitur *Welcome Message* diaktifkan! (ON)\nMember baru yang masuk akan disambut bot.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "welcome", false);
        return reply(`❌ Fitur *Welcome Message* dinonaktifkan! (OFF)\nBot tidak akan mengirim sambutan saat ada member baru.`);
      }
      const st = getGroupToggle(jid, "welcome", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}welcome on* atau *${prefix}welcome off*\nStatus saat ini: *${st}*`);
    }

    // .out on / off | .leave on / off
    if (cmd === "out" || cmd === "leave") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "leave", true);
        return reply(`✅ Fitur *Out / Leave Message* diaktifkan! (ON)\nMember yang keluar grup akan diberi ucapan perpisahan.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "leave", false);
        return reply(`❌ Fitur *Out / Leave Message* dinonaktifkan! (OFF)\nBot tidak akan mengirim pesan saat ada member keluar.`);
      }
      const st = getGroupToggle(jid, "leave", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}${cmd} on* atau *${prefix}${cmd} off*\nStatus saat ini: *${st}*`);
    }

    // .autogreet on / off | .greet on / off
    if (cmd === "autogreet" || cmd === "greet") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "autoGreet", true);
        return reply(`✅ Fitur *Auto Sapaan* diaktifkan! (ON)\nBot akan membalas sapaan halo/hai secara otomatis.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "autoGreet", false);
        return reply(`❌ Fitur *Auto Sapaan* dinonaktifkan! (OFF)\nBot tidak akan membalas sapaan.`);
      }
      const st = getGroupToggle(jid, "autoGreet", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}${cmd} on* atau *${prefix}${cmd} off*\nStatus saat ini: *${st}*`);
    }

    // .autoschedule on / off
    if (cmd === "autoschedule") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "autoSchedule", true);
        return reply(`✅ Fitur *Auto Schedule Buka/Tutup* diaktifkan! (ON)\nGrup akan buka/tutup otomatis sesuai jadwal.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "autoSchedule", false);
        return reply(`❌ Fitur *Auto Schedule Buka/Tutup* dinonaktifkan! (OFF)`);
      }
      const st = getGroupToggle(jid, "autoSchedule", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}autoschedule on* atau *${prefix}autoschedule off*\nStatus saat ini: *${st}*`);
    }

    // ─── OUT / LEAVE MESSAGE CUSTOMIZATION ─────────────────────────────────
    // .setout <pesan> / .setleave <pesan>
    if (cmd === "setout" || cmd === "setleave") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}${cmd} <isi pesan>*\n\n` +
          `Placeholder yang bisa dipakai:\n` +
          `• *{member}* — mention member yang keluar\n` +
          `• *{store}* — nama store\n` +
          `• *{date}* — tanggal\n` +
          `• *{time}* — jam\n\n` +
          `Contoh:\n${prefix}${cmd} Selamat tinggal {member} di {store}! Makasih yaa 🦢\n\n` +
          `_Gunakan *${prefix}resetout* untuk kembali ke default._`
        );
      }
      data.leaveText = rest.trimEnd();
      saveData();
      return reply(`✅ Out/Leave message berhasil diubah!\n\nPreview:\n\n${buildLeave(sender)}`, { mentions: [sender] });
    }

    // .resetout / .resetleave
    if (cmd === "resetout" || cmd === "resetleave") {
      data.leaveText = "";
      saveData();
      return reply(`✅ Out/Leave message dikembalikan ke default.\n\nPreview:\n\n${buildLeave(sender)}`, { mentions: [sender] });
    }

    // .outtest / .leavetest
    if (cmd === "outtest" || cmd === "leavetest") {
      const msgText = buildLeave(sender);
      return reply(msgText, { mentions: [sender] });
    }

    // ─── BUKA & TUTUP GRUP (MANUAL) ─────────────────────────────────────────
    // .close / .tutup [alasan/catatan]
    if (cmd === "close" || cmd === "tutup") {
      try {
        await sock.groupSettingUpdate(jid, "announcement");
        const closeMsg = buildClose(rest);
        return reply(closeMsg);
      } catch (e) {
        return reply(`❌ Gagal menutup grup:\n_${e.message}_\n\n👉 *Pastikan bot sudah dijadikan admin di grup ini!*`);
      }
    }

    // .open / .buka [catatan]
    if (cmd === "open" || cmd === "buka") {
      try {
        await sock.groupSettingUpdate(jid, "not_announcement");
        const openMsg = buildOpen(rest);
        return reply(openMsg);
      } catch (e) {
        return reply(`❌ Gagal membuka grup:\n_${e.message}_\n\n👉 *Pastikan bot sudah dijadikan admin di grup ini!*`);
      }
    }

    // .setclose <pesan>
    if (cmd === "setclose") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setclose <isi pesan>*\n\n` +
          `Placeholder:\n• *{store}*, *{date}*, *{time}*\n\n` +
          `Contoh:\n${prefix}setclose 🔒 Grup {store} ditutup sementara ya bestie! Buka besok pagi ✨\n\n` +
          `_Gunakan *${prefix}resetclose* untuk kembali ke default._`
        );
      }
      data.closeText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan grup ditutup berhasil diubah!\n\nPreview:\n\n${buildClose()}`);
    }

    // .resetclose
    if (cmd === "resetclose") {
      data.closeText = "";
      saveData();
      return reply(`✅ Pesan grup ditutup dikembalikan ke default.\n\nPreview:\n\n${buildClose()}`);
    }

    // .closetest
    if (cmd === "closetest") {
      return reply(buildClose("Testing Preview Pesan Tutup"));
    }

    // .setopen <pesan>
    if (cmd === "setopen") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setopen <isi pesan>*\n\n` +
          `Placeholder:\n• *{store}*, *{date}*, *{time}*\n\n` +
          `Contoh:\n${prefix}setopen 🔓 Grup {store} dibuka kembali! Selamat belanja 🎀\n\n` +
          `_Gunakan *${prefix}resetopen* untuk kembali ke default._`
        );
      }
      data.openText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan grup dibuka berhasil diubah!\n\nPreview:\n\n${buildOpen()}`);
    }

    // .resetopen
    if (cmd === "resetopen") {
      data.openText = "";
      saveData();
      return reply(`✅ Pesan grup dibuka dikembalikan ke default.\n\nPreview:\n\n${buildOpen()}`);
    }

    // .opentest
    if (cmd === "opentest") {
      return reply(buildOpen("Testing Preview Pesan Buka"));
    }

    // ─── PENGATURAN JADWAL (AUTO-SCHEDULE) ───────────────────────────────────
    // .autoclose <HH:MM | off>
    if (cmd === "autoclose") {
      const val = rest.trim();
      if (!val) {
        const cur = getGroupSchedule(jid).close || "Nonaktif";
        return reply(
          `Format: *${prefix}autoclose <HH:MM>* atau *${prefix}autoclose off*\n\n` +
          `Contoh:\n• *${prefix}autoclose 22:00* (tutup otomatis jam 10 malam)\n` +
          `• *${prefix}autoclose off* (matikan auto-close)\n\n` +
          `Jadwal saat ini: *${cur}*`
        );
      }
      if (val.toLowerCase() === "off") {
        setGroupSchedule(jid, "close", "off");
        return reply(`✅ Auto-close otomatis dimatikan.`);
      }
      if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) {
        return reply(`⚠️ Format jam salah! Gunakan format 24 jam *HH:MM* (contoh: 22:00 atau 23:30).`);
      }
      setGroupSchedule(jid, "close", val);
      return reply(`✅ Jadwal *Auto-Close* diset ke jam *${val}* WIB.\nGrup akan ditutup otomatis setiap jam tersebut.`);
    }

    // .autoopen <HH:MM | off>
    if (cmd === "autoopen") {
      const val = rest.trim();
      if (!val) {
        const cur = getGroupSchedule(jid).open || "Nonaktif";
        return reply(
          `Format: *${prefix}autoopen <HH:MM>* atau *${prefix}autoopen off*\n\n` +
          `Contoh:\n• *${prefix}autoopen 06:00* (buka otomatis jam 6 pagi)\n` +
          `• *${prefix}autoopen off* (matikan auto-open)\n\n` +
          `Jadwal saat ini: *${cur}*`
        );
      }
      if (val.toLowerCase() === "off") {
        setGroupSchedule(jid, "open", "off");
        return reply(`✅ Auto-open otomatis dimatikan.`);
      }
      if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) {
        return reply(`⚠️ Format jam salah! Gunakan format 24 jam *HH:MM* (contoh: 06:00 atau 07:30).`);
      }
      setGroupSchedule(jid, "open", val);
      return reply(`✅ Jadwal *Auto-Open* diset ke jam *${val}* WIB.\nGrup akan dibuka otomatis setiap jam tersebut.`);
    }

    // .schedule / .cekschedule
    if (cmd === "schedule" || cmd === "cekschedule") {
      const sched   = getGroupSchedule(jid);
      const isSchedOn = getGroupToggle(jid, "autoSchedule", true);
      return reply(
        `╭────────────୨ৎ────────────╮\n` +
        `𐙚 𝗝𝗔𝗗𝗪𝗔𝗟 𝗕𝗨𝗞𝗔 & 𝗧𝗨𝗧𝗨𝗣 𐙚\n` +
        `╰────────────୨ৎ────────────╯\n` +
        `\n` +
        `Status Auto-Schedule: *${isSchedOn ? "✅ AKTIF" : "❌ NONAKTIF"}*\n` +
        `🔓 *Auto-Open*  : ${sched.open || "Nonaktif"}\n` +
        `🔒 *Auto-Close* : ${sched.close || "Nonaktif"}\n\n` +
        `Ubah jadwal:\n` +
        `• *${prefix}autoopen 06:00*\n` +
        `• *${prefix}autoclose 22:00*\n` +
        `• *${prefix}autoschedule on/off*`
      );
    }

    // ─── HEADER & PRODUK CRUD ───────────────────────────────────────────────
    // .setheader <teks>
    if (cmd === "setheader") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setheader <teks header>*\n\n` +
          `Contoh:\n${prefix}setheader ✨ PREMIUM STORE ✨\n\n` +
          `_Teks ini akan muncul di bagian atas tampilan list_`
        );
      }
      data.headerText = rest.trim();
      saveData();
      return reply(`✅ Header berhasil diubah menjadi:\n𐙚 ${data.headerText} 𐙚\n\nKetik *list* untuk cek hasilnya.`);
    }

    // .editlist <kode> <isi konten>
    if (cmd === "editlist") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}editlist <kode produk> <isi konten>*\n\n` +
          `Contoh:\n${prefix}editlist capcut ╭──────────────୨ৎ──────────────╮\n𐙚 𝗖𝗔𝗣𝗖𝗨𝗧 𝗣𝗥𝗢 𐙚\n╰──────────────୨ৎ──────────────╯\n\n` +
          `_Kalau produk belum ada isinya → ditambahkan_\n` +
          `_Kalau sudah ada → diedit/diganti_`
        );
      }
      let key = matchCodePrefix(rest);
      let content;
      if (key) {
        content = rest.slice(key.length).replace(/^[\s]*/, "");
      } else {
        const m = rest.match(/^(\S+)[\s]+([\s\S]*)$/);
        if (!m) return reply(`Format: *${prefix}editlist <kode produk> <isi konten>*`);
        key     = m[1].toLowerCase();
        content = m[2];
      }
      if (!content || !content.trim()) return reply(`Isi konten kosong. Format: *${prefix}editlist <kode> <isi konten>*`);
      if (!data.commands[key]) {
        data.commands[key] = { name: key.toUpperCase(), content: content.replace(/\s+$/, "") };
        saveData();
        return reply(`✅ Produk *${key.toUpperCase()}* dibuat dan isinya diset.\nCek: ketik *${key}*`);
      }
      data.commands[key].content = content.replace(/\s+$/, "");
      saveData();
      return reply(`✅ Isi produk *${data.commands[key].name}* diperbarui.\nCek: ketik *${key}*`);
    }

    // .add command <nama> / .add namastore <nama>
    if (cmd === "add") {
      const restLow = rest.toLowerCase();

      // .add namastore <nama>
      if (restLow.startsWith("namastore ")) {
        const name = rest.slice(10).trim();
        if (!name) return reply(`Format: *${prefix}add namastore <nama store>*\nContoh: ${prefix}add namastore AVEZ STORE`);
        data.storeName = name;
        saveData();
        return reply(`✅ Nama store diubah menjadi: *${name}*`);
      }

      // .add command <nama>
      if (restLow.startsWith("command ")) {
        const name = rest.slice(8).trim();
        if (!name) return reply(`Format: *${prefix}add command <nama>*\nContoh: ${prefix}add command netflix`);
        const key = name.toLowerCase();
        if (data.commands[key]) return reply(`⚠️ Produk *${name.toUpperCase()}* sudah ada.\nIsi pakai *${prefix}editlist ${key} <isinya>*`);
        data.commands[key] = { name: name.toUpperCase(), content: "" };
        saveData();
        return reply(`✅ Produk *${name.toUpperCase()}* dibuat (masih kosong).\nIsi sekarang:\n*${prefix}editlist ${key} <isinya>*`);
      }

      return reply(`Format:\n*${prefix}add command <nama>* — buat produk baru\n*${prefix}add namastore <nama>* — set nama store`);
    }

    // .del / .hapus
    if (cmd === "del" || cmd === "hapus") {
      const key = matchCodePrefix(rest) || rest.trim().toLowerCase();
      if (data.commands[key]) {
        const nm = data.commands[key].name;
        delete data.commands[key];
        saveData();
        return reply(`🗑️ Produk *${nm}* dihapus.`);
      }
      return reply(`Produk *${rest.trim()}* tidak ditemukan. Lihat *${prefix}cmds*`);
    }

    // .rename <kode> <nama baru>
    if (cmd === "rename") {
      const key = matchCodePrefix(rest);
      if (!key) return reply(`Format: *${prefix}rename <kode> <nama baru>*\n(kode harus produk yang sudah ada)`);
      const newName = rest.slice(key.length).trim();
      if (!newName) return reply(`Nama baru kosong. Format: *${prefix}rename <kode> <nama baru>*`);
      const newKey  = newName.toLowerCase();
      if (data.commands[newKey] && newKey !== key) {
        return reply(`⚠️ Kode *${newKey}* sudah dipakai produk lain.`);
      }
      const obj = data.commands[key];
      delete data.commands[key];
      data.commands[newKey] = { name: newName.toUpperCase(), content: obj.content };
      saveData();
      return reply(`✅ *${key}* diganti jadi *${newName.toUpperCase()}*.\nKode baru: *${newKey}*`);
    }

    // .cmds / .list admin
    if (cmd === "cmds" || cmdFull === "list admin") {
      const keys = Object.keys(data.commands || {}).sort();
      const storeName = data.storeName || "Avez Store";
      if (!keys.length) return reply(`Belum ada produk. Tambah dengan *${prefix}add command <nama>*`);
      let out = `📦 *SEMUA PRODUK — ${storeName}*\n\n`;
      keys.forEach((k) => {
        const c = data.commands[k];
        out += `• ${c.name}  ${c.content ? "✅" : "⚠️ kosong"}\n   kode: \`${k}\`\n`;
      });
      out += `\nTotal: ${keys.length} produk`;
      return reply(out);
    }

    // ─── WELCOME MESSAGE SETTINGS ───────────────────────────────────────────
    // .setwelcome <isi pesan>
    if (cmd === "setwelcome") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setwelcome <isi pesan>*\n\n` +
          `Gunakan *{member}* sebagai placeholder untuk mention member baru.\n\n` +
          `Contoh:\n${prefix}setwelcome Hai {member}! Welcome ya! 🎀\nCek produk kami ketik LIST\n\n` +
          `_Gunakan *${prefix}resetwelcome* untuk kembali ke default._`
        );
      }
      data.welcomeText = rest.trimEnd();
      saveData();
      return reply(`✅ Welcome message berhasil diubah!\n\nPreview:\n\n${buildWelcome(sender)}`, { mentions: [sender] });
    }

    // .resetwelcome
    if (cmd === "resetwelcome") {
      data.welcomeText = "";
      saveData();
      return reply(`✅ Welcome message dikembalikan ke default.\n\nPreview:\n\n${buildWelcome(sender)}`, { mentions: [sender] });
    }

    // .welcometest
    if (cmd === "welcometest") {
      const welcomeMsg = buildWelcome(sender);
      return reply(welcomeMsg, { mentions: [sender] });
    }

    // ─── STATUS PESANAN (.PROSES & .DONE) ───────────────────────────────────
    // .proses
    if (cmd === "proses") {
      return reply(buildProses());
    }

    // .done
    if (cmd === "done") {
      return reply(buildDone());
    }

    // .setproses <isi pesan>
    if (cmd === "setproses") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setproses <isi pesan>*\n\n` +
          `Placeholder:\n• *{store}*, *{date}*, *{time}*\n\n` +
          `_Gunakan *${prefix}resetproses* untuk kembali ke default._`
        );
      }
      data.prosesText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan proses berhasil diubah!\n\nPreview:\n\n${buildProses()}`);
    }

    // .setdone <isi pesan>
    if (cmd === "setdone") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setdone <isi pesan>*\n\n` +
          `Placeholder:\n• *{store}*, *{date}*, *{time}*\n\n` +
          `_Gunakan *${prefix}resetdone* untuk kembali ke default._`
        );
      }
      data.doneText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan done berhasil diubah!\n\nPreview:\n\n${buildDone()}`);
    }

    // .resetproses
    if (cmd === "resetproses") {
      data.prosesText = "";
      saveData();
      return reply(`✅ Pesan proses dikembalikan ke default.\n\nPreview:\n\n${buildProses()}`);
    }

    // .resetdone
    if (cmd === "resetdone") {
      data.doneText = "";
      saveData();
      return reply(`✅ Pesan done dikembalikan ke default.\n\nPreview:\n\n${buildDone()}`);
    }

    // ─── BROADCAST (OWNER ONLY) ─────────────────────────────────────────────
    if (cmd === "broadcast" || cmd === "bc") {
      if (!isOwner(sender)) return reply("🚫 Fitur broadcast hanya untuk owner.");
      if (!jid.endsWith("@g.us")) return reply("Broadcast hanya bisa dari dalam grup.");
      if (!rest.trim()) return reply(`Format: *${prefix}broadcast <pesan>*`);
      try {
        const md      = await sock.groupMetadata(jid);
        const members = md.participants.map((p) => p.id);
        const storeName = data.storeName || "Avez Store";
        const pesan   = `📢 *Broadcast ${storeName}*\n\n${rest}\n\n_— Admin ${storeName}_`;
        await sock.sendMessage(jid, { text: pesan, mentions: members });
        return reply(`✅ Broadcast terkirim ke ${members.length} member.`);
      } catch (e) {
        return reply("❌ Gagal broadcast: " + e.message);
      }
    }

    return reply(`Perintah tidak dikenal. Ketik *${prefix}help*`);
  }

  // ===== "list" : tampilkan katalog =====
  if (lower === "list") {
    const { date, time } = nowParts();
    const listText = buildList(date, time, sender);
    return reply(listText, { mentions: [sender] });
  }

  // ===== nama produk : tampilkan isinya =====
  const key = matchCodePrefix(text);
  if (key && lower === key) {
    const c = data.commands[key];
    if (c.content && c.content.trim()) {
      return reply(buildProduct(c.name, c.content));
    }
    return reply(`📦 *${c.name}* belum ada isinya. Coming soon ya! 🩰`);
  }
}

// ─── Admin Help Menu ──────────────────────────────────────────────────────────
function adminHelp(prefix = ".") {
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗕𝗔𝗡𝗧𝗨𝗔𝗡 & 𝗖𝗢𝗠𝗠𝗔𝗡𝗗 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n\n` +
    `━━━ 🛍️ *UNTUK MEMBER* ━━━\n` +
    `• Ketik *list* — lihat katalog produk\n` +
    `• Ketik *<nama produk>* (mis: capcut) — lihat isi produk\n\n` +
    `━━━ ⚙️ *SETTING & STATUS BOT* ━━━\n` +
    `• *${prefix}status* / *${prefix}settings* — status ON/OFF fitur bot\n` +
    `• *${prefix}ping* — cek respon bot\n\n` +
    `━━━ 🔘 *SWITCH TOGGLE (ON / OFF)* ━━━\n` +
    `• *${prefix}welcome on / off* — saklar sambutan member baru\n` +
    `• *${prefix}out on / off* — saklar ucapan member keluar\n` +
    `• *${prefix}autogreet on / off* — saklar auto sapaan halo/hai\n` +
    `• *${prefix}autoschedule on / off* — saklar auto buka/tutup\n\n` +
    `━━━ 🚪 *BUKA & TUTUP GRUP* ━━━\n` +
    `• *${prefix}open* / *${prefix}buka* [catatan] — buka grup sekarang\n` +
    `• *${prefix}close* / *${prefix}tutup* [alasan] — tutup grup sekarang\n` +
    `• *${prefix}autoopen <HH:MM / off>* — set jam buka otomatis (cth: 06:00)\n` +
    `• *${prefix}autoclose <HH:MM / off>* — set jam tutup otomatis (cth: 22:00)\n` +
    `• *${prefix}schedule* — cek status jadwal buka & tutup\n` +
    `• *${prefix}setopen <pesan>* / *${prefix}resetopen* — atur teks buka\n` +
    `• *${prefix}setclose <pesan>* / *${prefix}resetclose* — atur teks tutup\n` +
    `• *${prefix}opentest* / *${prefix}closetest* — preview notifikasi\n\n` +
    `━━━ 💬 *WELCOME & OUT MESSAGE* ━━━\n` +
    `• *${prefix}setwelcome <pesan>* — ubah pesan sambutan\n` +
    `• *${prefix}resetwelcome* / *${prefix}welcometest*\n` +
    `• *${prefix}setout <pesan>* — ubah pesan member keluar\n` +
    `• *${prefix}resetout* / *${prefix}outtest*\n\n` +
    `━━━ 📦 *MANAJEMEN PRODUK* ━━━\n` +
    `• *${prefix}add command <nama>* — buat produk baru\n` +
    `• *${prefix}editlist <kode> <isi>* — isi/edit konten produk\n` +
    `• *${prefix}del <kode>* — hapus produk\n` +
    `• *${prefix}rename <kode> <nama baru>* — ganti nama/kode\n` +
    `• *${prefix}cmds* — lihat seluruh kode produk\n` +
    `• *${prefix}setheader <teks>* — set judul header list\n` +
    `• *${prefix}add namastore <nama>* — ubah nama store\n\n` +
    `━━━ 📑 *STATUS PESANAN* ━━━\n` +
    `• *${prefix}proses* & *${prefix}done* — kirim notifikasi order\n` +
    `• *${prefix}setproses <pesan>* & *${prefix}setdone <pesan>*\n` +
    `• *${prefix}resetproses* & *${prefix}resetdone*\n\n` +
    `━━━ 📢 *BROADCAST (OWNER)* ━━━\n` +
    `• *${prefix}broadcast <pesan>* — tag seluruh member grup\n\n` +
    `\`\`\`    𐙚 𝗔𝗩𝗘𝗭 𝗦𝗧𝗢𝗥𝗘 𝗕𝗢𝗧 𐙚\`\`\``
  );
}

start();