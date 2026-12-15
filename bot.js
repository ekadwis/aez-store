/**
 * AVEZ STORE - WhatsApp Catalog & Management Bot
 * ==============================================
 * Main Entry Point (Hardened for 24/7 PM2 & Anti-Ban)
 */

const fs   = require("fs");
const path = require("path");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");
const qrcode = require("qrcode-terminal");
const pino   = require("pino");

const { CONFIG }   = require("./src/config");
const { data, restoreFromGist } = require("./src/data");
const { startScheduler } = require("./src/scheduler");
const { handleMessage }  = require("./src/handlers/messageHandler");
const { handleGroupParticipantsUpdate } = require("./src/handlers/groupHandler");

const AUTH_DIR = path.join(__dirname, "auth");

let activeSock     = null;
let keepAliveTimer = null;
let reconnectTimer = null;
let isStarting     = false;

// Anti-crash global handlers: catat error ringan tanpa mematikan proses
process.on("uncaughtException", (e) => {
  console.log("⚠️  uncaughtException:", e?.message || e);
});
process.on("unhandledRejection", (e) => {
  console.log("⚠️  unhandledRejection:", e?.message || e);
});

// Bersihkan file session-* & sender-key-* satu kali saat startup agar terhindar dari Bad MAC / Over 2000 messages
function cleanSignalSessionFilesOnce(authDir) {
  if (!fs.existsSync(authDir)) return;
  try {
    let removed = 0;
    for (const file of fs.readdirSync(authDir)) {
      if (file.startsWith("session-") || file.startsWith("sender-key-")) {
        fs.unlinkSync(path.join(authDir, file));
        removed++;
      }
    }
    if (removed > 0) {
      console.log(`🧹 Startup cleanup: ${removed} file session/sender-key dibersihkan.`);
    }
  } catch (e) {
    console.log("⚠️  Gagal membersihkan file session startup:", e.message);
  }
}

// Tarik versi WA Web (cv=) terbaru langsung dari web.whatsapp.com dengan fallback aman
async function getLiveWaVersion() {
  try {
    const res = await fetch("https://web.whatsapp.com", {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/client_revision["']?\s*[:=]\s*(\d+)/) || html.match(/[?&]cv=(\d+)/);
      if (match && match[1]) {
        const rev = parseInt(match[1], 10);
        if (!isNaN(rev) && rev > 1000000000) {
          console.log(`🌐 Live WA Web version: [2, 3000, ${rev}]`);
          return [2, 3000, rev];
        }
      }
    }
  } catch (e) {
    console.log("ℹ️  Gagal fetch live WA version, pakai fallback:", e.message);
  }

  try {
    const { version } = await fetchLatestBaileysVersion();
    if (Array.isArray(version) && version.length === 3) return version;
  } catch {}
  return [2, 3000, 1015901307];
}

// Tutup socket & bersihkan seluruh listener lama sebelum membuat koneksi baru
function cleanupSocket(sock) {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
  if (!sock) return;
  try { sock.ev.removeAllListeners(); } catch {}
  try { sock.ws?.close(); } catch {}
}

// Keep-alive ringan tiap 2 menit saat WebSocket terbuka (tanpa watchdog process.exit)
function startKeepAlive(sock) {
  if (keepAliveTimer) clearInterval(keepAliveTimer);
  keepAliveTimer = setInterval(() => {
    if (sock?.ws?.readyState === 1) {
      sock.sendPresenceUpdate("available").catch(() => {});
    }
  }, 120000);
}

async function start() {
  if (isStarting) return;
  isStarting = true;

  try {
    cleanupSocket(activeSock);
    activeSock = null;

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const version = await getLiveWaVersion();

    const sock = makeWASocket({
      version,
      auth: state,
      browser: ["Windows", "Chrome", "131.0.0"],
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      getMessage: async () => ({ conversation: "" }),
    });
    activeSock = sock;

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
        startKeepAlive(sock);
        startScheduler(sock);
      }
      if (connection === "close") {
        const code      = lastDisconnect?.error?.output?.statusCode;
        const reconnect = code !== DisconnectReason.loggedOut;
        console.log(`Koneksi putus (Code: ${code || "unknown"}). Reconnect:`, reconnect);

        cleanupSocket(sock);
        if (activeSock === sock) activeSock = null;

        if (reconnect) {
          if (!reconnectTimer) {
            const backoffMs = 5000 + Math.floor(Math.random() * 5000);
            console.log(`⏳ Reconnect dalam ${(backoffMs / 1000).toFixed(1)} detik...`);
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              start();
            }, backoffMs);
          }
        } else {
          console.log("Logout. Hapus folder 'auth' lalu jalankan ulang untuk scan QR baru.");
        }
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

    sock.ev.on("group-participants.update", async (ev) => {
      await handleGroupParticipantsUpdate(sock, ev);
    });
  } catch (e) {
    console.log("⚠️  Gagal start socket:", e?.message || e);
    if (!reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        start();
      }, 7000);
    }
  } finally {
    isStarting = false;
  }
}

// Jalankan inisialisasi startup hanya satu kali (bukan di loop reconnect)
async function bootstrap() {
  cleanSignalSessionFilesOnce(AUTH_DIR);

  const localHasData = data.commands && Object.keys(data.commands).length > 0;
  if (!localHasData) {
    console.log("📂 Data lokal kosong, mencoba restore dari Gist...");
    await restoreFromGist();
  } else {
    console.log(`📂 Data lokal ditemukan (${Object.keys(data.commands || {}).length} produk).`);
  }

  await start();
}

bootstrap();
