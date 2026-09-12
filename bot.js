/**
 * AVEZ STORE - WhatsApp Catalog & Management Bot
 * =====================================
 * Main Entry Point
 */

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

// Anti-crash handlers
process.on("uncaughtException",  (e) => console.log("⚠️  uncaughtException:", e.message));
process.on("unhandledRejection", (e) => console.log("⚠️  unhandledRejection:", e?.message || e));

async function start() {
  // Auto-restore data dari Gist saat pertama kali start jika lokal kosong
  const localHasData = data.commands && Object.keys(data.commands).length > 0;
  if (!localHasData) {
    console.log("📂 Data lokal kosong, mencoba restore dari Gist...");
    await restoreFromGist();
  } else {
    console.log(`📂 Data lokal ditemukan (${Object.keys(data.commands || {}).length} produk).`);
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

  sock.ev.on("group-participants.update", async (ev) => {
    await handleGroupParticipantsUpdate(sock, ev);
  });
}

start();