const { data, getGroupToggle, getGroupSchedule } = require("../data");
const { digits, nowParts, formatRupiah } = require("./helpers");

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
  `│ ♡ Mau melakukan pembayaran? Ketik PAY AMI / PAY ZIPPY\n` +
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

  const keys = Object.keys(data.commands || {}).sort();
  let itemList = "";
  if (keys.length > 0) {
    keys.forEach((k) => {
      const hasImg = data.commands[k].imageUrl ? " 🖼️" : "";
      itemList += `┊ 𐙚 *${data.commands[k].name}*${hasImg}\n`;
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

// ─── Struk Catat Transaksi ───────────────────────────────────────────────────
function buildCatatReceipt(trx, sheetSuccess = true) {
  const statusSheet = sheetSuccess
    ? "✅ Tercatat di Bot & Google Sheet"
    : "💾 Tercatat di Bot (Lokal)";

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 𝗗𝗜𝗖𝗔𝗧𝗔𝗧 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `📦 *Produk*  : ${trx.item.toUpperCase()}\n` +
    `💸 *Modal*   : ${formatRupiah(trx.modal)}\n` +
    `💰 *Jual*    : ${formatRupiah(trx.jual)}\n` +
    `📈 *Profit*  : *+${formatRupiah(trx.profit)}*\n` +
    `\n` +
    `📅 ${trx.date} • ⏰ ${trx.time} WIB\n` +
    `_— ${statusSheet}_`
  );
}

// ─── Rekap Transaksi ─────────────────────────────────────────────────────────
function buildRekap(transactions = [], title = "HARI INI") {
  const storeName = data.storeName || "AVEZ STORE";

  if (!transactions.length) {
    return (
      `╭────────────୨ৎ────────────╮\n` +
      `𐙚 𝗥𝗘𝗞𝗔𝗣 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 — ${title.toUpperCase()} 𐙚\n` +
      `╰────────────୨ৎ────────────╯\n` +
      `\n` +
      `🏪 Store : *${storeName}*\n` +
      `📦 Belum ada transaksi yang dicatat untuk periode ini.\n\n` +
      `_Catat transaksi baru dengan ketik:_\n*.catat <modal> <jual> <nama produk>*\n_Contoh: .catat 8k 10k netflix 1b_`
    );
  }

  let totalModal  = 0;
  let totalJual   = 0;
  let totalProfit = 0;
  let orderList   = "";

  transactions.forEach((t, i) => {
    totalModal  += Number(t.modal || 0);
    totalJual   += Number(t.jual || 0);
    totalProfit += Number(t.profit || 0);
    const shortProfit = t.profit >= 1000 ? `${Math.round(t.profit / 1000)}k` : t.profit;
    const shortJual   = t.jual >= 1000 ? `${Math.round(t.jual / 1000)}k` : t.jual;
    orderList += `${i + 1}. [${t.time || ""}] *${t.item}*\n   ↳ Jual: ${shortJual} | Untung: *+${shortProfit}*\n`;
  });

  const marginPersen = totalJual > 0 ? ((totalProfit / totalJual) * 100).toFixed(1) : "0";

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗥𝗘𝗞𝗔𝗣 𝗧𝗥𝗔𝗡𝗦𝗔𝗞𝗦𝗜 — ${title.toUpperCase()} 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `🏪 *Store*   : ${storeName}\n` +
    `🛒 *Total*   : *${transactions.length} Orderan*\n` +
    `\n` +
    `━━━ 💵 *RINGKASAN KEUANGAN* ━━━\n` +
    `• Total Omset : *${formatRupiah(totalJual)}*\n` +
    `• Total Modal : *${formatRupiah(totalModal)}*\n` +
    `• Laba Bersih : *+${formatRupiah(totalProfit)}* (${marginPersen}%)\n` +
    `\n` +
    `━━━ 📋 *DAFTAR TRANSAKSI* ━━━\n` +
    orderList +
    `\n` +
    `\`\`\`    𐙚 𝗟𝗔𝗣𝗢𝗥𝗔𝗡 𝗔𝗩𝗘𝗭 𝗦𝗧𝗢𝗥𝗘 𐙚\`\`\``
  );
}

// ─── Status Dashboard ─────────────────────────────────────────────────────────
function buildStatus(jid, groupName = "Grup Ini") {
  const storeName = data.storeName || "AVEZ STORE";
  const welcomeOn   = getGroupToggle(jid, "welcome", true);
  const leaveOn     = getGroupToggle(jid, "leave", true);
  const autoGreetOn = getGroupToggle(jid, "autoGreet", true);
  const schedOn     = getGroupToggle(jid, "autoSchedule", true);
  const dmReplyOn   = data.toggles?.dmReply ?? true;
  const sched       = getGroupSchedule(jid);

  const badge = (b) => (b ? "✅ ON" : "❌ OFF");

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗦𝗧𝗔𝗧𝗨𝗦 & 𝗦𝗘𝗧𝗧𝗜𝗡𝗚 𝗕𝗢𝗧 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `🏪 *Store*       : ${storeName}\n` +
    `📍 *Grup*        : ${groupName}\n` +
    `📦 *Katalog*     : ${Object.keys(data.commands || {}).length} item\n` +
    `🛒 *Transaksi*   : ${(data.transactions || []).length} tercatat\n` +
    `\n` +
    `━━━ ⚙️ *STATUS FITUR (ON/OFF)* ━━━\n` +
    `• Welcome Message  : ${badge(welcomeOn)}\n` +
    `• Out/Leave Msg    : ${badge(leaveOn)}\n` +
    `• Auto Sapaan      : ${badge(autoGreetOn)}\n` +
    `• Auto Schedule    : ${badge(schedOn)}\n` +
    `• Auto-Reply DM    : ${badge(dmReplyOn)}\n` +
    `\n` +
    `━━━ ⏰ *JADWAL BUKA/TUTUP* ━━━\n` +
    `• Auto Buka  : *${sched.open || "Nonaktif"}*\n` +
    `• Auto Tutup : *${sched.close || "Nonaktif"}*\n` +
    `\n` +
    `_Ketik .help untuk panduan lengkap bot._`
  );
}

// ─── Admin Help Menu ──────────────────────────────────────────────────────────
function adminHelp(prefix = ".") {
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗕𝗔𝗡𝗧𝗨𝗔𝗡 & 𝗖𝗢𝗠𝗠𝗔𝗡𝗗 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n\n` +
    `━━━ 🛍️ *UNTUK MEMBER* ━━━\n` +
    `• Ketik *list* — lihat katalog produk\n` +
    `• Ketik *<nama produk>* (mis: capcut, pay zippy) — lihat detail\n\n` +
    `━━━ 📊 *REKAP & TRANSAKSI RESELLER* ━━━\n` +
    `• *${prefix}catat <modal> <jual> <produk>* — catat orderan\n` +
    `  _Contoh: ${prefix}catat 8k 10k netflix 1b_\n` +
    `• *${prefix}rekap* — lihat omset & laba hari ini\n` +
    `• *${prefix}rekapmingguan* — rekap 7 hari terakhir\n` +
    `• *${prefix}rekapbulanan* — rekap bulan ini\n` +
    `• *${prefix}rekapall* — rekap seluruh transaksi\n\n` +
    `━━━ ⚙️ *SETTING & STATUS BOT* ━━━\n` +
    `• *${prefix}status* / *${prefix}settings* — dashboard status bot\n` +
    `• *${prefix}ping* — cek respon bot\n\n` +
    `━━━ 🔘 *SWITCH TOGGLE (ON / OFF)* ━━━\n` +
    `• *${prefix}welcome on / off* — saklar sambutan member masuk\n` +
    `• *${prefix}out on / off* — saklar ucapan member keluar\n` +
    `• *${prefix}autogreet on / off* — saklar auto sapaan halo/hai\n` +
    `• *${prefix}autoschedule on / off* — saklar auto buka/tutup\n` +
    `• *${prefix}dmreply on / off* — saklar auto-reply chat pribadi (DM)\n\n` +
    `━━━ 🖼️ *GAMBAR PRODUK & PAYMENT* ━━━\n` +
    `• *${prefix}setimg <kode>* (reply foto) — pasang gambar via cloud upload\n` +
    `• *${prefix}setimg <kode> <url>* — pasang gambar via direct link\n` +
    `• *${prefix}delimg <kode>* — hapus gambar dari produk\n\n` +
    `━━━ 🚪 *BUKA & TUTUP GRUP* ━━━\n` +
    `• *${prefix}open* / *${prefix}buka* [catatan] — buka grup sekarang\n` +
    `• *${prefix}close* / *${prefix}tutup* [alasan] — tutup grup sekarang\n` +
    `• *${prefix}autoopen <HH:MM / off>* — set jam buka otomatis (cth: 06:00)\n` +
    `• *${prefix}autoclose <HH:MM / off>* — set jam tutup otomatis (cth: 22:00)\n` +
    `• *${prefix}schedule* — cek status jadwal buka & tutup\n` +
    `• *${prefix}setopen <pesan>* / *${prefix}resetopen*\n` +
    `• *${prefix}setclose <pesan>* / *${prefix}resetclose*\n\n` +
    `━━━ 💬 *CUSTOM PESAN* ━━━\n` +
    `• *${prefix}setwelcome <pesan>* / *${prefix}resetwelcome*\n` +
    `• *${prefix}setout <pesan>* / *${prefix}resetout*\n` +
    `• *${prefix}setdm <pesan>* / *${prefix}resetdm* — atur pesan balas DM\n\n` +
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
    `• *${prefix}setproses <pesan>* & *${prefix}setdone <pesan>*\n\n` +
    `━━━ 📢 *BROADCAST (OWNER)* ━━━\n` +
    `• *${prefix}broadcast <pesan>* — tag seluruh member grup\n\n` +
    `\`\`\`    𐙚 𝗔𝗩𝗘𝗭 𝗦𝗧𝗢𝗥𝗘 𝗕𝗢𝗧 𐙚\`\`\``
  );
}

module.exports = {
  DEFAULT_WELCOME,
  buildWelcome,
  DEFAULT_LEAVE,
  buildLeave,
  DEFAULT_OPEN,
  buildOpen,
  DEFAULT_CLOSE,
  buildClose,
  DEFAULT_PROSES,
  buildProses,
  DEFAULT_DONE,
  buildDone,
  buildList,
  buildProduct,
  buildCatatReceipt,
  buildRekap,
  buildStatus,
  adminHelp,
};
