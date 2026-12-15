/**
 * Post-install patch untuk @whiskeysockets/baileys
 * Membungkus sendPeerDataOperationMessage dengan try/catch agar error 400 bad-request tidak bocor.
 */

const fs = require("fs");
const path = require("path");

const targetFile = path.join(
  __dirname,
  "node_modules",
  "@whiskeysockets",
  "baileys",
  "lib",
  "Socket",
  "messages-recv.js"
);

if (!fs.existsSync(targetFile)) {
  console.log("ℹ️  patch-baileys: messages-recv.js tidak ditemukan, skip.");
  process.exit(0);
}

const original = fs.readFileSync(targetFile, "utf8");
const marker = "/* patched-pdo-try-catch */";

if (original.includes(marker)) {
  console.log("✅ patch-baileys: sudah terpasang sebelumnya.");
  process.exit(0);
}

const pattern = /return sendPeerDataOperationMessage\(pdoMessage\);/g;
if (!pattern.test(original)) {
  console.log("⚠️  patch-baileys: pola sendPeerDataOperationMessage tidak ditemukan.");
  process.exit(0);
}

const patched = original.replace(
  pattern,
  `${marker} try { return await sendPeerDataOperationMessage(pdoMessage); } catch (err) { logger?.debug?.({ err }, "sendPeerDataOperationMessage error ignored"); return undefined; }`
);

fs.writeFileSync(targetFile, patched, "utf8");
console.log("✅ patch-baileys: berhasil membungkus sendPeerDataOperationMessage dengan try/catch.");
