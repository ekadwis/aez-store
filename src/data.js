const fs = require("fs");
const path = require("path");
const https = require("https");
const { CONFIG } = require("./config");

const DATA_PATH = path.join(__dirname, "..", "data.json");

const GIST_TOKEN = process.env.GIST_TOKEN || CONFIG.gistToken || "";
const GIST_ID = process.env.GIST_ID || CONFIG.gistId || "";
const GIST_FILE = "data.json";

const PRIMARY_OWNER = (Array.isArray(CONFIG.ownerNumbers) && CONFIG.ownerNumbers[0]) || "082246703900";

const DEFAULT_DATA = {
  storeName: "AEZ STORE",
  maintenance: {
    active: false,
    reason: "",
  },
  licenses: {},
  groups: {},
  commands: {},
  transactions: [],
  headerText: "",
  welcomeText: "",
  leaveText: "",
  prosesText: "",
  doneText: "",
  openText: "",
  closeText: "",
  dmReplyText: `Saya hanya bot, jika ingin melakukan order silahkan chat ke grup / dm owner ${PRIMARY_OWNER}`,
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
};

const data = { ...DEFAULT_DATA };

function applyData(source) {
  if (!source || typeof source !== "object") return;
  for (const k of Object.keys(data)) {
    if (!DEFAULT_DATA.hasOwnProperty(k) && !source.hasOwnProperty(k)) {
      delete data[k];
    }
  }
  Object.assign(data, DEFAULT_DATA, source, {
    maintenance: { ...DEFAULT_DATA.maintenance, ...(source.maintenance || {}) },
    licenses: source.licenses || {},
    groups: source.groups || {},
    commands: source.commands || {},
    transactions: source.transactions || [],
    toggles: { ...DEFAULT_DATA.toggles, ...(source.toggles || {}) },
    schedule: { ...DEFAULT_DATA.schedule, ...(source.schedule || {}) },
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

let gistBackupTimer = null;

function writeDataAtomic() {
  const tmpPath = `${DATA_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
  fs.renameSync(tmpPath, DATA_PATH);
}

function saveData() {
  writeDataAtomic();
  if (gistBackupTimer) clearTimeout(gistBackupTimer);
  gistBackupTimer = setTimeout(() => {
    backupToGist().catch((e) => console.log("⚠️  Gist backup gagal:", e.message));
  }, 2000);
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
    applyData(remote);
    writeDataAtomic();
    console.log(`☁️  Data di-restore dari Gist! (${Object.keys(data.groups || {}).length} grup, ${Object.keys(data.licenses || {}).length} lisensi)`);
    return true;
  } catch (e) {
    console.log("⚠️  Gagal restore dari Gist:", e.message);
    return false;
  }
}

// ─── Group Data Management (Multi-Tenant) ─────────────────────────────────────
function ensureGroupData(jid) {
  if (!data.groups) data.groups = {};
  if (!data.groups[jid]) {
    data.groups[jid] = {
      storeName: data.storeName || "AVEZ STORE",
      headerText: data.headerText || "",
      license: null,
      commands: (data.commands && Object.keys(data.commands).length > 0) ? { ...data.commands } : {},
      transactions: [],
      toggles: { ...data.toggles },
      schedule: { ...data.schedule },
      welcomeText: data.welcomeText || "",
      leaveText: data.leaveText || "",
      openText: data.openText || "",
      closeText: data.closeText || "",
      prosesText: data.prosesText || "",
      doneText: data.doneText || "",
      sheetUrl: "",
    };
  }

  const g = data.groups[jid];
  if (!g.commands || Object.keys(g.commands).length === 0) {
    if (data.commands && Object.keys(data.commands).length > 0) {
      g.commands = { ...data.commands };
    } else {
      g.commands = {};
    }
  }
  if (!g.transactions) g.transactions = [];
  if (!g.toggles) g.toggles = { ...data.toggles };
  if (!g.schedule) g.schedule = { ...data.schedule };
  if (!g.storeName) g.storeName = data.storeName || "AVEZ STORE";

  return g;
}

// ─── Status Lisensi & Masa Aktif Grup ─────────────────────────────────────────
function isGroupActive(jid) {
  if (!jid || !jid.endsWith("@g.us")) {
    return { active: true, plan: "PREM", status: "DM" };
  }

  const g = data.groups?.[jid];
  if (!g || !g.license || !g.license.plan) {
    return { active: false, plan: null, status: "UNACTIVATED" };
  }

  if (g.license.isLifetime) {
    return { active: true, plan: g.license.plan, isLifetime: true, status: "ACTIVE" };
  }

  if (g.license.expiredAt && Date.now() > g.license.expiredAt) {
    return { active: false, plan: g.license.plan, expiredAt: g.license.expiredAt, status: "EXPIRED" };
  }

  return { active: true, plan: g.license.plan, expiredAt: g.license.expiredAt, status: "ACTIVE" };
}

function getGroupPlan(jid) {
  const status = isGroupActive(jid);
  return status.plan || "FREE";
}

// ─── Generator & Redeem Lisensi ───────────────────────────────────────────────
function generateLicenseCode(planType = "FREE", daysInput = 7) {
  if (!data.licenses) data.licenses = {};

  const plan = planType.toUpperCase().includes("PREM") ? "PREM" : "FREE";
  const isLifetime = daysInput.toString().toLowerCase() === "lifetime";
  let days = isLifetime ? "lifetime" : parseInt(daysInput, 10);
  if (!isLifetime && (isNaN(days) || days < 1)) days = 7;
  if (!isLifetime && days > 365) days = 365; // Maksimal 1 tahun

  // Format random 4 karakter unik
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  const daysTag = isLifetime ? "LIFETIME" : `${days}D`;
  const code = `AEZ-${plan}-${daysTag}-${rand}`;

  data.licenses[code] = {
    code,
    plan,
    days,
    isLifetime,
    isUsed: false,
    usedByGroup: null,
    usedAt: null,
    createdAt: Date.now(),
  };

  saveData();
  return data.licenses[code];
}

function redeemLicense(jid, inputCode, groupSubject = "", isSuper = false) {
  if (!data.licenses) data.licenses = {};
  const code = (inputCode || "").trim().toUpperCase();

  // Kode lifetime otomatis khusus Owner
  if (code === "AEZSTORE") {
    if (!isSuper) {
      return { success: false, message: "Kode lisensi ini khusus untuk Owner Bot." };
    }
    const now = Date.now();
    ensureGroupData(jid);
    data.groups[jid].license = {
      plan: "PREM",
      code: "AEZSTORE",
      activatedAt: now,
      expiredAt: null,
      isLifetime: true,
      groupName: groupSubject || "Grup",
    };
    delete data.groups[jid].lastLicenseNoticeDate;
    saveData();
    return {
      success: true,
      plan: "PREM",
      days: "lifetime",
      isLifetime: true,
      expiredAt: null,
    };
  }

  const lic = data.licenses[code];
  if (!lic) {
    return { success: false, message: "Kode lisensi tidak valid atau tidak ditemukan." };
  }

  if (lic.isUsed) {
    return { success: false, message: `Kode lisensi ini sudah pernah digunakan di grup lain pada ${new Date(lic.usedAt).toLocaleString("id-ID")}.` };
  }

  const now = Date.now();
  ensureGroupData(jid);
  const currentG = data.groups[jid];

  // Perhitungan expired: jika sudah aktif, perpanjang dari expired lama
  let baseTime = (currentG.license?.expiredAt && currentG.license.expiredAt > now)
    ? currentG.license.expiredAt
    : now;

  const expiredAt = lic.isLifetime ? null : baseTime + (Number(lic.days) * 24 * 60 * 60 * 1000);

  lic.isUsed = true;
  lic.usedByGroup = jid;
  lic.usedAt = now;

  currentG.license = {
    plan: lic.plan,
    code: lic.code,
    activatedAt: now,
    expiredAt,
    isLifetime: lic.isLifetime,
    groupName: groupSubject || "Grup",
  };
  delete currentG.lastLicenseNoticeDate;

  saveData();

  return {
    success: true,
    plan: lic.plan,
    days: lic.days,
    isLifetime: lic.isLifetime,
    expiredAt,
  };
}

// ─── Group Commands & Transactions (Per-Grup) ─────────────────────────────────
function getGroupCommands(jid) {
  ensureGroupData(jid);
  const groupCmds = data.groups?.[jid]?.commands;
  if (groupCmds && Object.keys(groupCmds).length > 0) {
    return groupCmds;
  }
  // Fallback ke master catalogue jika grup masih kosong
  if (data.commands && Object.keys(data.commands).length > 0) {
    data.groups[jid].commands = { ...data.commands };
    saveData();
    return data.groups[jid].commands;
  }
  return groupCmds || {};
}

function copyMasterCatalogToGroup(jid) {
  ensureGroupData(jid);
  if (data.commands && Object.keys(data.commands).length > 0) {
    data.groups[jid].commands = { ...data.commands };
    if (data.storeName && data.groups[jid].storeName === "AVEZ STORE") {
      data.groups[jid].storeName = data.storeName;
    }
    if (data.headerText && !data.groups[jid].headerText) {
      data.groups[jid].headerText = data.headerText;
    }
    saveData();
    return { success: true, count: Object.keys(data.commands).length };
  }
  return { success: false, message: "Katalog master kosong." };
}

function getGroupTransactions(jid) {
  ensureGroupData(jid);
  return data.groups[jid].transactions || [];
}

function addGroupTransaction(jid, trx) {
  ensureGroupData(jid);
  data.groups[jid].transactions.push(trx);
  if (data.groups[jid].transactions.length > 500) {
    data.groups[jid].transactions = data.groups[jid].transactions.slice(-500);
  }

  // Juga simpan ke log global
  if (!data.transactions) data.transactions = [];
  data.transactions.push({ ...trx, groupJid: jid });
  if (data.transactions.length > 1000) {
    data.transactions = data.transactions.slice(-1000);
  }

  saveData();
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
  saveData();
}

function getGroupSchedule(jid) {
  if (data.groups && data.groups[jid] && data.groups[jid].schedule) {
    return data.groups[jid].schedule;
  }
  return data.schedule || { open: "06:00", close: "22:00" };
}

function setGroupSchedule(jid, type, timeStr) {
  ensureGroupData(jid);
  data.groups[jid].schedule[type] = timeStr;
  saveData();
}

module.exports = {
  data,
  saveData,
  restoreFromGist,
  backupToGist,
  ensureGroupData,
  isGroupActive,
  getGroupPlan,
  generateLicenseCode,
  redeemLicense,
  getGroupCommands,
  getGroupTransactions,
  addGroupTransaction,
  getGroupToggle,
  setGroupToggle,
  getGroupSchedule,
  setGroupSchedule,
  copyMasterCatalogToGroup,
};
