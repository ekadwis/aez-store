const fs = require("fs");
const path = require("path");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const { CONFIG } = require("../config");
const { data, ensureGroupData }   = require("../data");

const ASSETS_DIR = path.join(__dirname, "..", "..", "assets");

// Antrean pengiriman berurutan khusus broadcast/scheduler agar tidak menembak banyak grup sekaligus
let broadcastQueue = Promise.resolve();

function delayMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay(minMs, maxMs) {
  return minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
}

/**
 * Mengirim pesan dengan simulasi mengetik dan jeda acak:
 * - Balasan langsung (default): 0.5–1.2 detik tanpa antrean panjang agar tetap responsif
 * - Broadcast massal / scheduler (isBroadcast: true): 6–12 detik lewat antrean berurutan
 */
function humanSendMessage(sock, jid, content, options = {}) {
  const { isBroadcast = false, minDelayMs, maxDelayMs, ...sendOpts } = options;

  const task = async () => {
    if (!sock || !jid) return null;
    const min = minDelayMs ?? (isBroadcast ? 6000 : 500);
    const max = maxDelayMs ?? (isBroadcast ? 12000 : 1200);

    try {
      await sock.sendPresenceUpdate("composing", jid);
    } catch {}
    await delayMs(randomDelay(min, max));
    try {
      await sock.sendPresenceUpdate("paused", jid);
    } catch {}

    return sock.sendMessage(jid, content, sendOpts);
  };

  if (!isBroadcast) {
    return task();
  }

  // Jaga agar antrean broadcast tetap lanjut walau satu pengiriman gagal
  const next = broadcastQueue.then(task, task);
  broadcastQueue = next.catch(() => {});
  return next;
}

function digits(s) {
  return (s || "").toString().split("@")[0].split(":")[0].replace(/\D/g, "");
}

function normNum(s) {
  let d = (s || "").toString().replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0"))  d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return d;
}

function getOwnerList() {
  const owners = [];

  // 1. Dari settings.json / CONFIG
  if (CONFIG.ownerNumbers) {
    if (Array.isArray(CONFIG.ownerNumbers)) {
      owners.push(...CONFIG.ownerNumbers);
    } else if (typeof CONFIG.ownerNumbers === "string") {
      owners.push(...CONFIG.ownerNumbers.split(/[\s,]+/));
    }
  }
  if (CONFIG.botNumber) {
    owners.push(CONFIG.botNumber);
  }

  // 2. Dari Environment Variables (Railway / Hosting)
  const envOwners = process.env.OWNER_NUMBERS || process.env.OWNER_NUMBER || process.env.OWNERS || "";
  if (envOwners) {
    owners.push(...envOwners.split(/[\s,]+/));
  }
  const envBot = process.env.BOT_NUMBER || "";
  if (envBot) {
    owners.push(envBot);
  }

  // Normalisasi seluruh nomor
  const normalized = [];
  for (const o of owners) {
    if (!o) continue;
    const clean = o.toString().replace(/\D/g, "");
    if (!clean) continue;
    normalized.push(clean);
    if (clean.startsWith("0")) {
      normalized.push("62" + clean.slice(1));
    } else if (clean.startsWith("8")) {
      normalized.push("62" + clean);
    } else if (clean.startsWith("628")) {
      normalized.push("0" + clean.slice(2));
    }
  }
  return Array.from(new Set(normalized));
}

function isOwner(jidOrMsg) {
  if (!jidOrMsg) return false;

  const candidates = [];
  if (typeof jidOrMsg === "string") {
    candidates.push(jidOrMsg);
  } else if (typeof jidOrMsg === "object") {
    if (jidOrMsg.key?.participantPn) candidates.push(jidOrMsg.key.participantPn);
    if (jidOrMsg.participantPn) candidates.push(jidOrMsg.participantPn);
    if (jidOrMsg.key?.participant) candidates.push(jidOrMsg.key.participant);
    if (jidOrMsg.key?.remoteJid) candidates.push(jidOrMsg.key.remoteJid);
    if (jidOrMsg.participant) candidates.push(jidOrMsg.participant);
    if (jidOrMsg.sender) candidates.push(jidOrMsg.sender);
  }

  const ownerList = getOwnerList();

  for (const candidate of candidates) {
    if (!candidate) continue;
    const num = digits(candidate);
    if (!num) continue;

    for (const owner of ownerList) {
      if (num === owner || num.endsWith(owner) || owner.endsWith(num)) {
        return true;
      }
    }
  }

  return false;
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

const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"
];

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
  const dateIso = `${get("year")}-${pad(get("month"))}-${pad(get("day"))}`;
  return { date, time, dateIso };
}

async function canEdit(sock, jid, sender, msg) {
  if (isOwner(msg) || isOwner(sender) || isOwner(jid)) return true;
  if (!jid.endsWith("@g.us")) return false;
  try {
    const md = await sock.groupMetadata(jid);
    const senderCandidates = [
      sender,
      msg?.key?.participantPn,
      msg?.participantPn,
      msg?.key?.participant,
      msg?.participant,
    ].filter(Boolean);
    const senderNums = senderCandidates.map((c) => digits(c)).filter(Boolean);

    for (const p of md.participants) {
      const isAdmin = p.admin === "admin" || p.admin === "superadmin";
      if (!isAdmin) continue;
      if (senderCandidates.includes(p.id) || (p.phoneNumber && senderCandidates.includes(p.phoneNumber))) {
        return true;
      }
      const pNum = digits(p.phoneNumber || p.id);
      if (pNum && senderNums.includes(pNum)) return true;
    }
  } catch (e) {
    console.log("Gagal ambil admin grup:", e.message);
  }
  return false;
}

/**
 * Mencari kode produk yang terdaftar khusus pada grup tertentu
 */
function matchGroupCodePrefix(text, jid) {
  const low = text.trim().toLowerCase();
  ensureGroupData(jid);
  const groupCmds = data.groups?.[jid]?.commands || {};

  let best = null;
  for (const key of Object.keys(groupCmds)) {
    if (low === key || low.startsWith(key + " ") || low.startsWith(key + "\n")) {
      if (!best || key.length > best.length) best = key;
    }
  }
  return best;
}

function parseCurrency(str) {
  if (!str) return 0;
  let s = str.toString().trim().toLowerCase().replace(/\s+/g, "");
  s = s.replace(/^(rp|idr)\.?/, "");

  if (s.endsWith("k") || s.endsWith("rb") || s.endsWith("ribu")) {
    const numPart = s.replace(/(k|rb|ribu)$/, "").replace(",", ".");
    const num = parseFloat(numPart);
    return isNaN(num) ? 0 : Math.round(num * 1000);
  }

  if (s.endsWith("jt") || s.endsWith("juta") || s.endsWith("m")) {
    const numPart = s.replace(/(jt|juta|m)$/, "").replace(",", ".");
    const num = parseFloat(numPart);
    return isNaN(num) ? 0 : Math.round(num * 1000000);
  }

  s = s.replace(/\./g, "").replace(/,/g, "");
  const num = parseInt(s, 10);
  return isNaN(num) ? 0 : num;
}

function formatRupiah(num) {
  if (num === null || num === undefined || isNaN(num)) return "Rp 0";
  return "Rp " + Math.round(num).toLocaleString("id-ID");
}

/**
 * Mengirim transaksi atau data kontak ke Webhook Google Apps Script
 */
async function sendToGoogleSheet(payload, customSheetUrl = null) {
  const sheetUrl = customSheetUrl !== null
    ? customSheetUrl
    : (process.env.SHEET_URL || CONFIG.sheetUrl || "");
  if (!sheetUrl) return { success: false, message: "sheetUrl belum dikonfigurasi" };

  try {
    const res = await fetch(sheetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      return { success: true, status: res.status };
    } else {
      return { success: false, status: res.status };
    }
  } catch (err) {
    console.log("⚠️ Gagal kirim data ke Google Sheet:", err.message);
    return { success: false, message: err.message };
  }
}

/**
 * Mengambil seluruh nomor telepon member dari semua grup yang dimasuki bot
 */
async function scrapeAllGroupContacts(sock) {
  try {
    const groupList = await sock.groupFetchAllParticipating();
    const groupJids = Object.keys(groupList);
    const { date, time } = nowParts();

    const uniqueMap = new Map();
    let totalParticipantsScanned = 0;

    for (const jid of groupJids) {
      const g = groupList[jid];
      if (!g || !g.participants) continue;

      const groupName = g.subject || "Grup";
      for (const p of g.participants) {
        totalParticipantsScanned++;
        const phone = digits(p.id);
        if (!phone || phone.length < 8) continue;

        if (!uniqueMap.has(phone)) {
          uniqueMap.set(phone, {
            phone,
            role: p.admin ? "Admin" : "Member",
            groupName,
            groupJid: jid,
            date: `${date} ${time}`,
          });
        }
      }
    }

    const contacts = Array.from(uniqueMap.values());

    const sheetRes = await sendToGoogleSheet({
      type: "contacts",
      totalContacts: contacts.length,
      totalGroups: groupJids.length,
      contacts,
    });

    return {
      success: true,
      totalGroups: groupJids.length,
      totalUniqueContacts: contacts.length,
      totalParticipantsScanned,
      sheetSynced: sheetRes.success,
    };
  } catch (e) {
    console.log("⚠️ Error scraping contacts:", e.message);
    return {
      success: false,
      message: e.message,
    };
  }
}

/**
 * Download image buffer dari pesan WhatsApp
 */
async function downloadImageBuffer(msg) {
  try {
    const directImg = msg.message?.imageMessage;
    const quotedImg = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage;
    const targetImg = directImg || quotedImg;

    if (!targetImg) return null;

    const stream = await downloadContentFromMessage(targetImg, "image");
    let buffer = Buffer.from([]);
    for await (const chunk of stream) {
      buffer = Buffer.concat([buffer, chunk]);
    }
    return buffer;
  } catch (e) {
    console.log("⚠️ Gagal mengunduh gambar dari pesan:", e.message);
    return null;
  }
}

/**
 * Upload buffer gambar ke cloud hosting gratis
 */
async function uploadImageBuffer(buffer, filename = "image.jpg") {
  try {
    const formData = new FormData();
    formData.append("reqtype", "fileupload");
    const blob = new Blob([buffer], { type: "image/jpeg" });
    formData.append("fileToUpload", blob, filename);

    const res = await fetch("https://catbox.moe/user/api.php", {
      method: "POST",
      body: formData,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      },
    });

    if (res.ok) {
      const url = (await res.text()).trim();
      if (url.startsWith("http")) return url;
    }
  } catch (e) {
    console.log("⚠️ Catbox upload gagal, mencoba fallback:", e.message);
  }

  try {
    const formData = new FormData();
    const blob = new Blob([buffer], { type: "image/jpeg" });
    formData.append("files[]", blob, filename);

    const res = await fetch("https://uguu.se/upload.php", {
      method: "POST",
      body: formData,
    });

    if (res.ok) {
      const json = await res.json();
      if (json.success && json.files && json.files[0]?.url) {
        return json.files[0].url;
      }
    }
  } catch (e) {
    console.log("⚠️ Uguu upload gagal:", e.message);
  }

  throw new Error("Gagal mengupload gambar ke cloud hosting. Silakan coba lagi atau masukkan direct URL (.setimg <kode> <url>)");
}

/**
 * Simpan buffer gambar secara lokal di folder assets/ (aman untuk QRIS & katalog)
 */
function saveLocalImage(buffer, jid, key) {
  if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
  }
  const safeJid = digits(jid) || "dm";
  const safeKey = (key || "img").toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 40);
  const filename = `${safeJid}_${safeKey}_${Date.now()}.jpg`;
  const fullPath = path.join(ASSETS_DIR, filename);
  fs.writeFileSync(fullPath, buffer);
  return `assets/${filename}`;
}

function resolveLocalImage(imagePath) {
  if (!imagePath || imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return null;
  }
  const fullPath = path.resolve(__dirname, "..", "..", imagePath);
  if (!fullPath.startsWith(ASSETS_DIR + path.sep) && fullPath !== ASSETS_DIR) {
    return null;
  }
  return fs.existsSync(fullPath) ? fullPath : null;
}

function deleteLocalImage(imagePath) {
  const fullPath = resolveLocalImage(imagePath);
  if (fullPath) {
    try {
      fs.unlinkSync(fullPath);
    } catch (e) {
      console.log("⚠️ Gagal hapus file gambar lokal:", e.message);
    }
  }
}

module.exports = {
  digits,
  normNum,
  getOwnerList,
  isOwner,
  getText,
  nowParts,
  canEdit,
  matchGroupCodePrefix,
  parseCurrency,
  formatRupiah,
  sendToGoogleSheet,
  scrapeAllGroupContacts,
  downloadImageBuffer,
  uploadImageBuffer,
  saveLocalImage,
  resolveLocalImage,
  deleteLocalImage,
  humanSendMessage,
};
