const fs   = require("fs");
const path = require("path");

const SETTINGS_PATH = path.join(__dirname, "..", "settings.json");

let CONFIG = {
  botNumber: "",
  ownerNumbers: [],
  timezone: "Asia/Jakarta",
  prefix: ".",
  autoGreet: true,
  sheetUrl: "",
  gistToken: "",
  gistId: "",
};

try {
  CONFIG = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf8"));
} catch (e) {
  console.error("❌ settings.json tidak ditemukan atau rusak!\n   Isi settings.json dengan nomor HP kamu.");
  process.exit(1);
}

module.exports = {
  CONFIG,
  SETTINGS_PATH,
};
