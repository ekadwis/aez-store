const fs    = require("fs");
const path  = require("path");
const https = require("https");
const { CONFIG } = require("./config");

const DATA_PATH = path.join(__dirname, "..", "data.json");

const GIST_TOKEN = process.env.GIST_TOKEN || CONFIG.gistToken || "";
const GIST_ID    = process.env.GIST_ID    || CONFIG.gistId    || "";
const GIST_FILE  = "data.json";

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
  dmReplyText: "Saya hanya bot, jika ingin melakukan order silahkan chat ke grup / dm owner 082246703900",
  toggles: {
    welcome: true,
    leave: true,
    autoGreet: true,
    autoSchedule: true,
    dmReply: true,
  },
  schedule: {
    open: "06:00",
    close: "22:00",
  },
  groups: {},
  transactions: [],
};

// Singleton object referensinya tidak boleh diganti agar semua modul tetap sync
const data = { ...DEFAULT_DATA };

function applyData(source) {
  if (!source || typeof source !== "object") return;
  // Hapus key yang tidak ada di data baru/default
  for (const k of Object.keys(data)) {
    if (!DEFAULT_DATA.hasOwnProperty(k) && !source.hasOwnProperty(k)) {
      delete data[k];
    }
  }
  // Assign ke object data in-place
  Object.assign(data, DEFAULT_DATA, source, {
    commands:     source.commands || {},
    toggles:      { ...DEFAULT_DATA.toggles,      ...(source.toggles || {}) },
    schedule:     { ...DEFAULT_DATA.schedule,     ...(source.schedule || {}) },
    groups:       source.groups || {},
    transactions: source.transactions || [],
  });
}

if (fs.existsSync(DATA_PATH)) {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
    applyData(raw);
  } catch (e) {
    console.log("⚠️  data.json rusak, pakai default kosong.");
  }
}

function saveData() {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
  backupToGist().catch((e) => console.log("⚠️  Gist backup gagal:", e.message));
}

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
  if (!GIST_TOKEN || !GIST_ID) return;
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
      applyData(remote);
      fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
      console.log(`☁️  Data di-restore dari Gist! (${Object.keys(data.commands || {}).length} produk)`);
      return true;
    }
    console.log("ℹ️  Data di Gist kosong, pakai data lokal.");
    return false;
  } catch (e) {
    console.log("⚠️  Gagal restore dari Gist:", e.message);
    return false;
  }
}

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

// ─── Manajemen Transaksi ──────────────────────────────────────────────────────
function addTransaction(trx) {
  if (!data.transactions) data.transactions = [];
  data.transactions.push(trx);
  if (data.transactions.length > 500) {
    data.transactions = data.transactions.slice(-500);
  }
  saveData();
}

module.exports = {
  data,
  saveData,
  restoreFromGist,
  backupToGist,
  ensureGroupData,
  getGroupToggle,
  setGroupToggle,
  getGroupSchedule,
  setGroupSchedule,
  addTransaction,
};
