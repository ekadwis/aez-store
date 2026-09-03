/**
 * AVEZ STORE - WhatsApp Catalog Bot
 * =====================================
 * Bot katalog produk untuk store di grup WhatsApp.
 *
 * CARA KERJA:
 *  - Member ketik "list"            -> muncul katalog produk (otomatis dari semua produk)
 *  - Member ketik nama produk       -> muncul isi/harga produk itu
 *  - ADMIN grup (atau owner) bisa Create / Update / Delete produk:
 *        .add command <nama>            -> bikin produk baru (masih kosong)
 *        .add namastore <nama>          -> set nama store
 *        .editlist <kode> <isinya...>   -> isi / ganti isi produk
 *        .setheader <teks>              -> set header custom di tampilan list
 *        .del <kode>                    -> hapus produk
 *        .rename <kode> <nama baru>     -> ganti nama produk
 *        .cmds                          -> lihat semua kode produk (termasuk yg kosong)
 *        .help                          -> bantuan admin
 *        .broadcast <pesan>             -> kirim pesan ke semua member grup (owner only)
 *  - Member biasa HANYA bisa baca (list & lihat produk). Tidak bisa CRUD.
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

// ─── Data produk ──────────────────────────────────────────────────────────────
let data = { commands: {}, storeName: "AVEZ STORE", headerText: "", welcomeText: "", prosesText: "", doneText: "" };
if (fs.existsSync(DATA_PATH)) {
  try {
    data = { ...data, ...JSON.parse(fs.readFileSync(DATA_PATH, "utf8")) };
  } catch (e) {
    console.log("⚠️  data.json rusak, pakai default kosong.");
  }
}
if (!data.commands)   data.commands   = {};
if (!data.storeName)  data.storeName  = "AVEZ STORE";
if (!data.headerText) data.headerText = "";
if (data.welcomeText === undefined) data.welcomeText = "";
if (data.prosesText  === undefined) data.prosesText  = "";
if (data.doneText    === undefined) data.doneText    = "";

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
    if (remote.commands && Object.keys(remote.commands).length > 0) {
      data = { commands: {}, storeName: "AVEZ STORE", headerText: "", prosesText: "", doneText: "", ...remote };
      fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
      console.log(`☁️  Data di-restore dari Gist! (${Object.keys(data.commands).length} produk)`);
      return true;
    }
    console.log("ℹ️  Data di Gist kosong, pakai data lokal.");
    return false;
  } catch (e) {
    console.log("⚠️  Gagal restore dari Gist:", e.message);
    return false;
  }
}

/* =====================================================================
 *  DEFAULT WELCOME MESSAGE
 * ===================================================================== */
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
  const template = (data.welcomeText && data.welcomeText.trim()) ? data.welcomeText : DEFAULT_WELCOME;
  return template.replace(/\{member\}/g, `@${sNum}`);
}

/* =====================================================================
 *  DEFAULT PROSES & DONE MESSAGE
 * ===================================================================== */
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

/* =====================================================================
 *  TEMPLATE LIST — list otomatis dari semua produk yang sudah di-add
 * ===================================================================== */
function buildList(date, time, senderJid) {
  const sNum = digits(senderJid);
  const storeName = data.storeName || "AVEZ STORE";
  const headerText = data.headerText && data.headerText.trim()
    ? data.headerText
    : storeName;

  // Build item list dari semua produk
  const keys = Object.keys(data.commands).sort();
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

/* =====================================================================
 *  TEMPLATE PRODUK — tampilan saat member ketik nama produk
 * ===================================================================== */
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
    timeZone: CONFIG.timezone, hour12: false,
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
  for (const key of Object.keys(data.commands)) {
    if (low === key || low.startsWith(key + " ") || low.startsWith(key + "\n")) {
      if (!best || key.length > best.length) best = key;
    }
  }
  return best;
}

// ─── Bot Start ────────────────────────────────────────────────────────────────
async function start() {
  // Auto-restore data dari Gist saat pertama kali start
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

  // ─── Welcome Message saat member baru join ────────────────────────────────
  sock.ev.on("group-participants.update", async (ev) => {
    try {
      if (ev.action !== "add") return;
      const groupJid = ev.id;
      for (const memberJid of ev.participants) {
        const welcomeMsg = buildWelcome(memberJid);
        await sock.sendMessage(groupJid, {
          text: welcomeMsg,
          mentions: [memberJid],
        });
        console.log(`👋 Welcome message sent to ${digits(memberJid)} in ${groupJid}`);
      }
    } catch (e) {
      console.log("⚠️  Error welcome message:", e.message);
    }
  });
}

// ─── Handle Pesan Masuk ───────────────────────────────────────────────────────
async function handleMessage(sock, msg) {
  if (msg.key.fromMe) return;
  const jid    = msg.key.remoteJid;
  if (!jid) return;
  if (!jid.endsWith("@g.us")) return; // hanya respon di grup, ignore chat pribadi
  const sender = msg.key.participant || msg.participant || jid;
  const raw    = getText(msg);
  const text   = raw.trim();
  if (!text) return;

  const reply  = (t, extra = {}) => sock.sendMessage(jid, { text: t, ...extra });
  const lower  = text.toLowerCase();
  const prefix = CONFIG.prefix || ".";

  // ─── Auto-reply sapaan ────────────────────────────────────────────────────
  if (CONFIG.autoGreet) {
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

  // ===== PERINTAH ADMIN (diawali prefix) =====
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
      const t0  = Date.now();
      await reply("🏓 Pong!");
      const t1  = Date.now();
      const storeName = data.storeName || "Avez Store";
      return reply(`🩰 *${storeName} Bot*\n✅ Aktif\n📦 Total produk: ${Object.keys(data.commands).length}\n⏱️ Ping: ${t1 - t0}ms`);
    }

    // Sisanya butuh izin admin
    const allowed = await canEdit(sock, jid, sender);
    if (!allowed) {
      return reply(`🚫 Maaf, hanya *admin grup* yang bisa mengubah data.\nKetik *${prefix}help* untuk info.`);
    }

    // ---- .setheader <teks> ----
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

    // ---- .editlist <kode> <isi konten> ----
    if (cmd === "editlist") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}editlist <kode produk> <isi konten>*\n\n` +
          `Contoh:\n${prefix}editlist capcut ╭──────────────୨ৎ──────────────╮\n𐙚 𝗖𝗔𝗣𝗖𝗨𝗧 𝗣𝗥𝗢 𐙚\n╰──────────────୨ৎ──────────────╯\n\n` +
          `_Kalau produk belum ada isinya → ditambahkan_\n` +
          `_Kalau sudah ada → diedit/diganti_`
        );
      }
      // Cari kode produk dari awal teks
      let key = matchCodePrefix(rest);
      let content;
      if (key) {
        content = rest.slice(key.length).replace(/^[\s]*/, "");
      } else {
        // Coba ambil kata pertama sebagai kode
        const m = rest.match(/^(\S+)[\s]+([\s\S]*)$/);
        if (!m) return reply(`Format: *${prefix}editlist <kode produk> <isi konten>*`);
        key     = m[1].toLowerCase();
        content = m[2];
      }
      if (!content || !content.trim()) return reply(`Isi konten kosong. Format: *${prefix}editlist <kode> <isi konten>*`);
      if (!data.commands[key]) {
        // Produk belum ada, buat sekaligus
        data.commands[key] = { name: key.toUpperCase(), content: content.replace(/\s+$/, "") };
        saveData();
        return reply(`✅ Produk *${key.toUpperCase()}* dibuat dan isinya diset.\nCek: ketik *${key}*`);
      }
      // Produk sudah ada, update isinya
      data.commands[key].content = content.replace(/\s+$/, "");
      saveData();
      return reply(`✅ Isi produk *${data.commands[key].name}* diperbarui.\nCek: ketik *${key}*`);
    }

    // ---- .add command <nama> / .add namastore <nama> ----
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

    // ---- .del / .hapus ----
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

    // ---- .rename <kode> <nama baru> ----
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

    // ---- .cmds ----
    if (cmd === "cmds" || cmdFull === "list admin") {
      const keys = Object.keys(data.commands).sort();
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

    // ---- .setwelcome <isi pesan> ----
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

    // ---- .resetwelcome ----
    if (cmd === "resetwelcome") {
      data.welcomeText = "";
      saveData();
      return reply(`✅ Welcome message dikembalikan ke default.\n\nPreview:\n\n${buildWelcome(sender)}`, { mentions: [sender] });
    }

    // ---- .welcometest ----
    if (cmd === "welcometest") {
      const welcomeMsg = buildWelcome(sender);
      return reply(welcomeMsg, { mentions: [sender] });
    }

    // ---- .proses — kirim pesan proses ke grup ----
    if (cmd === "proses") {
      return reply(buildProses());
    }

    // ---- .done — kirim pesan done ke grup ----
    if (cmd === "done") {
      return reply(buildDone());
    }

    // ---- .setproses <isi pesan> — ubah isi pesan .proses ----
    if (cmd === "setproses") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setproses <isi pesan>*\n\n` +
          `Placeholder yang bisa dipakai:\n` +
          `• *{store}* — nama store\n` +
          `• *{date}* — tanggal sekarang\n` +
          `• *{time}* — jam sekarang\n\n` +
          `Contoh:\n${prefix}setproses 🔄 Order kamu lagi *DIPROSES* ya!\n📅 {date} • ⏰ {time}\nTunggu sebentar~ ✨\n\n_— {store}_\n\n` +
          `_Gunakan *${prefix}resetproses* untuk kembali ke default._`
        );
      }
      data.prosesText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan proses berhasil diubah!\n\nPreview:\n\n${buildProses()}`);
    }

    // ---- .setdone <isi pesan> — ubah isi pesan .done ----
    if (cmd === "setdone") {
      if (!rest.trim()) {
        return reply(
          `Format: *${prefix}setdone <isi pesan>*\n\n` +
          `Placeholder yang bisa dipakai:\n` +
          `• *{store}* — nama store\n` +
          `• *{date}* — tanggal sekarang\n` +
          `• *{time}* — jam sekarang\n\n` +
          `Contoh:\n${prefix}setdone ✅ Order kamu sudah *DONE*!\n📅 {date} • ⏰ {time}\nMakasih ya 🎀\n\n_— {store}_\n\n` +
          `_Gunakan *${prefix}resetdone* untuk kembali ke default._`
        );
      }
      data.doneText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan done berhasil diubah!\n\nPreview:\n\n${buildDone()}`);
    }

    // ---- .resetproses — reset pesan proses ke default ----
    if (cmd === "resetproses") {
      data.prosesText = "";
      saveData();
      return reply(`✅ Pesan proses dikembalikan ke default.\n\nPreview:\n\n${buildProses()}`);
    }

    // ---- .resetdone — reset pesan done ke default ----
    if (cmd === "resetdone") {
      data.doneText = "";
      saveData();
      return reply(`✅ Pesan done dikembalikan ke default.\n\nPreview:\n\n${buildDone()}`);
    }

    // ---- .broadcast <pesan> — owner only ----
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
  // kalau bukan list / produk / command -> diam
}

// ─── Admin Help ───────────────────────────────────────────────────────────────
function adminHelp(prefix = ".") {
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗕𝗔𝗡𝗧𝗨𝗔𝗡 𝗔𝗗𝗠𝗜𝗡 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n\n` +
    "━━━ *UNTUK MEMBER* ━━━\n" +
    `• Ketik *list* — lihat katalog produk\n` +
    `• Ketik *nama produk* (mis: capcut) — lihat harga/isi\n\n` +
    "━━━ *UNTUK ADMIN* ━━━\n" +
    `*${prefix}add command <nama>* — buat produk baru\n` +
    `*${prefix}editlist <kode> <isi>* — isi/edit konten produk\n` +
    `*${prefix}setheader <teks>* — set header tampilan list\n` +
    `*${prefix}add namastore <nama>* — set nama store\n` +
    `*${prefix}del <kode>* — hapus produk\n` +
    `*${prefix}rename <kode> <nama baru>* — ganti nama\n` +
    `*${prefix}cmds* — daftar semua produk\n` +
    `*${prefix}setwelcome <pesan>* — ubah welcome message\n` +
    `*${prefix}resetwelcome* — reset welcome ke default\n` +
    `*${prefix}welcometest* — preview welcome message\n` +
    `*${prefix}broadcast <pesan>* — broadcast (owner only)\n` +
    `*${prefix}ping* — cek status bot\n\n` +
    `━━━ *STATUS PESANAN* ━━━\n` +
    `*${prefix}proses* — kirim notif pesanan diproses\n` +
    `*${prefix}done* — kirim notif pesanan selesai\n` +
    `*${prefix}setproses <pesan>* — ubah isi pesan proses\n` +
    `*${prefix}setdone <pesan>* — ubah isi pesan done\n` +
    `*${prefix}resetproses* — reset pesan proses ke default\n` +
    `*${prefix}resetdone* — reset pesan done ke default\n\n` +
    "━━━ *CONTOH* ━━━\n" +
    `*1. Buat produk:*\n` +
    `${prefix}add command capcut\n\n` +
    `*2. Isi konten produk:*\n` +
    `${prefix}editlist capcut\n` +
    `୨୧ 𝗖𝗔𝗣𝗖𝗨𝗧 𝗣𝗥𝗢 — 𝗦𝗛𝗔𝗥𝗜𝗡𝗚\n` +
    `┊ 𐙚 𝟩 𝗗𝗔𝗬 ── 𝗥𝗽𝟨.𝟧𝟢𝟢\n` +
    `┊ 𐙚 𝟣 𝗕𝗨𝗟𝗔𝗡 ── 𝗥𝗽𝟤𝟢.𝟢𝟢𝟢\n\n` +
    `*3. Set header list:*\n` +
    `${prefix}setheader ✨ PREMIUM STORE ✨\n\n` +
    `*4. Set nama store:*\n` +
    `${prefix}add namastore AVEZ STORE\n\n` +
    "_Isi boleh banyak baris, langsung enter_\n\n" +
    `\`\`\`    𐙚 𝗔𝗩𝗘𝗭 𝗦𝗧𝗢𝗥𝗘 𝗕𝗢𝗧 𐙚\`\`\``
  );
}

start();