const { CONFIG } = require("../config");
const {
  data,
  ensureGroupData,
  isGroupActive,
  getGroupPlan,
  getGroupToggle,
  getGroupSchedule,
} = require("../data");
const { digits, normNum, nowParts, formatRupiah } = require("./helpers");

const OWNER_DISPLAY = (Array.isArray(CONFIG.ownerNumbers) && CONFIG.ownerNumbers[0]) || "082246703900";
const OWNER_WA = normNum(OWNER_DISPLAY) || "6282246703900";
const BOT_WATERMARK = `\n\n⚡ _Powered by AEZ Store Bot • Sewa bot hubungi ${OWNER_DISPLAY}_`;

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
  `│ ♡ Mau melakukan pembayaran? Ketik QRIS / PAY\n` +
  `│ ♡ Jangan lupa cek catalogue & pricelist\n` +
  `│ ♡ Wajib tanya stok sebelum order\n` +
  `╰────────────────────────────────╯\n` +
  `\n` +
  `𐚁 Wajib baca rules / ketentuan grup sebelum order\n` +
  `𐚁 Order dengan format yang jelas yaa 💬\n` +
  `\n` +
  `₊˚⊹♡ Semoga betah dan happy shopping di sini! ♡⊹˚₊\n` +
  `˚˖𓍢ִ໋🦢 𝗺𝘂𝗿𝗮𝗵 • 𝗮𝗺𝗮𝗻 • 𝗽𝗿𝗼𝘀𝗲𝘀 𝗻𝘆𝗮𝗺𝗮𝗻`;

function buildWelcome(memberJid, groupJid) {
  const sNum = digits(memberJid);
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (g.welcomeText && g.welcomeText.trim())
    ? g.welcomeText
    : ((data.welcomeText && data.welcomeText.trim()) ? data.welcomeText : DEFAULT_WELCOME);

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

function buildLeave(memberJid, groupJid) {
  const sNum = digits(memberJid);
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (g.leaveText && g.leaveText.trim())
    ? g.leaveText
    : ((data.leaveText && data.leaveText.trim()) ? data.leaveText : DEFAULT_LEAVE);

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

function buildOpen(groupJid, customReason = "") {
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (g.openText && g.openText.trim())
    ? g.openText
    : ((data.openText && data.openText.trim()) ? data.openText : DEFAULT_OPEN);

  let text = template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
  if (customReason && customReason.trim()) {
    text += `\n\n📌 *Catatan:* ${customReason.trim()}`;
  }
  return text;
}

function buildClose(groupJid, customReason = "") {
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (g.closeText && g.closeText.trim())
    ? g.closeText
    : ((data.closeText && data.closeText.trim()) ? data.closeText : DEFAULT_CLOSE);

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

function buildProses(groupJid) {
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (g.prosesText && g.prosesText.trim())
    ? g.prosesText
    : ((data.prosesText && data.prosesText.trim()) ? data.prosesText : DEFAULT_PROSES);

  return template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
}

function buildDone(groupJid) {
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "Avez Store";
  const { date, time } = nowParts();
  const template = (g.doneText && g.doneText.trim())
    ? g.doneText
    : ((data.doneText && data.doneText.trim()) ? data.doneText : DEFAULT_DONE);

  return template
    .replace(/\{store\}/g, storeName)
    .replace(/\{date\}/g, date)
    .replace(/\{time\}/g, time);
}

// ─── List Katalog (Per-Grup + Watermark Check) ────────────────────────────────
function buildList(date, time, senderJid, groupJid) {
  const sNum = digits(senderJid);
  ensureGroupData(groupJid);
  const g = data.groups?.[groupJid] || {};
  const storeName = g.storeName || data.storeName || "AVEZ STORE";
  const headerText = g.headerText && g.headerText.trim()
    ? g.headerText
    : (data.headerText && data.headerText.trim() ? data.headerText : storeName);

  const groupCmds = g.commands || {};
  const keys = Object.keys(groupCmds).sort();
  let itemList = "";
  if (keys.length > 0) {
    keys.forEach((k) => {
      const hasImg = groupCmds[k].imageUrl ? " 🖼️" : "";
      itemList += `┊ 𐙚 *${groupCmds[k].name}*${hasImg}\n`;
    });
  } else {
    itemList = `┊ _(Belum ada produk. Admin ketik .add command <nama>)_\n`;
  }

  const plan = getGroupPlan(groupJid);
  const watermark = plan === "FREE" ? BOT_WATERMARK : "";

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
    `\`\`\`    𐙚 𝗛𝗔𝗣𝗣𝗬 𝗦𝗛𝗢𝗣𝗣𝗜𝗡𝗚 & 𝗢𝗥𝗗𝗘𝗥𝗜𝗡𝗚 𐙚\`\`\`` +
    watermark
  );
}

// ─── Tampilan Detail Produk (Per-Grup + Watermark Check) ───────────────────────
function buildProduct(productName, content, groupJid) {
  const plan = getGroupPlan(groupJid);
  const watermark = plan === "FREE" ? BOT_WATERMARK : "";

  return (
    `╭──────────────୨ৎ──────────────╮\n` +
    `𐙚 ${productName} 𐙚\n` +
    `╰──────────────୨ৎ──────────────╯\n` +
    `\n` +
    content +
    `\n\n` +
    `\`\`\`    𐙚 𝗧𝗛𝗔𝗡𝗞 𝗬𝗢𝗨 𝗙𝗢𝗥 𝗢𝗥𝗗𝗘𝗥𝗜𝗡𝗚 𐙚\`\`\`` +
    watermark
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

// ─── Rekap Transaksi (Per-Grup) ──────────────────────────────────────────────
function buildRekap(transactions = [], title = "HARI INI", storeName = "AVEZ STORE") {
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
    `\`\`\`    𐙚 𝗟𝗔𝗣𝗢𝗥𝗔𝗡 ${storeName.toUpperCase()} 𐙚\`\`\``
  );
}

// ─── Status Dashboard (Per-Grup + Lisensi) ───────────────────────────────────
function buildStatus(jid, groupName = "Grup Ini") {
  ensureGroupData(jid);
  const g = data.groups?.[jid] || {};
  const storeName = g.storeName || data.storeName || "AVEZ STORE";

  const welcomeOn   = getGroupToggle(jid, "welcome", true);
  const leaveOn     = getGroupToggle(jid, "leave", true);
  const autoGreetOn = getGroupToggle(jid, "autoGreet", true);
  const schedOn     = getGroupToggle(jid, "autoSchedule", true);
  const dmReplyOn   = data.toggles?.dmReply ?? true;
  const sched       = getGroupSchedule(jid);
  const hasSheet    = Boolean(g.sheetUrl && g.sheetUrl.trim());

  const badge = (b) => (b ? "✅ ON" : "❌ OFF");

  const licStatus = isGroupActive(jid);
  let lisensiText = "❌ *Belum Aktif* (Ketik .redeem <kode>)";
  if (licStatus.active) {
    const planBadge = licStatus.plan === "PREM" ? "💎 PREMIUM" : "🎀 FREE TIER";
    if (licStatus.isLifetime) {
      lisensiText = `✅ *Aktif Selamanya* (${planBadge})`;
    } else {
      const expDate = new Date(licStatus.expiredAt).toLocaleDateString("id-ID", {
        day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit"
      });
      const sisaHari = Math.max(0, Math.ceil((licStatus.expiredAt - Date.now()) / (1000 * 60 * 60 * 24)));
      lisensiText = `✅ *Aktif* (${planBadge})\n• Sisa Waktu : *${sisaHari} Hari*\n• Berakhir   : *${expDate}*`;
    }
  } else if (licStatus.status === "EXPIRED") {
    lisensiText = "⚠️ *Masa Sewa Telah Habis / Expired*";
  }

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗦𝗧𝗔𝗧𝗨𝗦 & 𝗦𝗘𝗧𝗧𝗜𝗡𝗚 𝗕𝗢𝗧 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `🏪 *Store*       : ${storeName}\n` +
    `📍 *Grup*        : ${groupName}\n` +
    `📦 *Katalog*     : ${Object.keys(g.commands || {}).length} item\n` +
    `🛒 *Transaksi*   : ${(g.transactions || []).length} orderan\n` +
    `\n` +
    `━━━ 🎟️ *STATUS SEWA BOT* ━━━\n` +
    `${lisensiText}\n` +
    `\n` +
    `━━━ ⚙️ *STATUS FITUR (ON/OFF)* ━━━\n` +
    `• Welcome Message  : ${badge(welcomeOn)}\n` +
    `• Out/Leave Msg    : ${badge(leaveOn)}\n` +
    `• Auto Sapaan      : ${badge(autoGreetOn)}\n` +
    `• Auto Schedule    : ${badge(schedOn)}\n` +
    `• Auto-Reply DM    : ${badge(dmReplyOn)}\n` +
    `• Google Sheet     : ${hasSheet ? "✅ Custom Grup" : "➖ Default / Lokal"}\n` +
    `\n` +
    `━━━ ⏰ *JADWAL BUKA/TUTUP* ━━━\n` +
    `• Auto Buka  : *${sched.open || "Nonaktif"}*\n` +
    `• Auto Tutup : *${sched.close || "Nonaktif"}*\n` +
    `\n` +
    `_Ketik .help untuk panduan lengkap bot._`
  );
}

// ─── Template Notifikasi Aktivasi / Lisensi ───────────────────────────────────
function buildUnactivatedNotice() {
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗕𝗢𝗧 𝗕𝗘𝗟𝗨𝗠 𝗔𝗞𝗧𝗜𝗙 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `⚠️ Bot WhatsApp belum diaktifkan di grup ini.\n\n` +
    `👉 *Untuk Admin Toko:*\n` +
    `Silakan hubungi *SuperAdmin* (wa.me/${OWNER_WA}) untuk mendapatkan kode aktivasi, lalu aktifkan dengan mengetik:\n` +
    `*.redeem <kode_lisensi>*\n\n` +
    `_Contoh: .redeem AEZ-FREE-7D-8K91_`
  );
}

function buildExpiredNotice(expiredAt) {
  const expStr = expiredAt ? new Date(expiredAt).toLocaleDateString("id-ID") : "-";
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗠𝗔𝗦𝗔 𝗦𝗘𝗪𝗔 𝗘𝗫𝗣𝗜𝗥𝗘𝗗 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `⚠️ Masa aktif sewa bot di grup ini telah *KEDALUWARSA / EXPIRED* (berakhir pada ${expStr}).\n\n` +
    `Perintah bot di grup dinonaktifkan sementara.\n` +
    `👉 Silakan hubungi *SuperAdmin* (wa.me/${OWNER_WA}) untuk perpanjang sewa bot, lalu masukkan kode baru:\n` +
    `*.redeem <kode_lisensi>*`
  );
}

function buildLicenseReminder(type, expiredAt) {
  const expStr = expiredAt
    ? new Date(expiredAt).toLocaleDateString("id-ID", {
        day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
      })
    : "-";

  if (type === "EXPIRED") {
    return (
      `╭────────────୨ৎ────────────╮\n` +
      `𐙚 𝗕𝗢𝗧 𝗦𝗘𝗗𝗔𝗡𝗚 𝗠𝗔𝗧𝗜 (𝗘𝗫𝗣𝗜𝗥𝗘𝗗) 𐙚\n` +
      `╰────────────୨ৎ────────────╯\n` +
      `\n` +
      `⚠️ Halo Admin & Member, masa sewa bot di grup ini telah *HABIS* sejak *${expStr}*.\n` +
      `Saat ini bot dalam kondisi *MATI / NONAKTIF* dan tidak bisa merespons perintah katalog maupun transaksi.\n\n` +
      `👉 Untuk mengaktifkan kembali, Admin toko silakan perpanjang sewa ke *SuperAdmin* (wa.me/${OWNER_WA}) lalu ketik:\n` +
      `*.redeem <kode_lisensi>*`
    );
  }

  const sisaText = type === "H1" ? "*BESOK (1 Hari Lagi)*" : "*3 Hari Lagi*";
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗣𝗘𝗡𝗚𝗜𝗡𝗚𝗔𝗧 𝗠𝗔𝗦𝗔 𝗦𝗘𝗪𝗔 𝗕𝗢𝗧 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `⏳ Pemberitahuan: Masa aktif sewa bot di grup ini akan berakhir ${sisaText} (pada *${expStr}*).\n\n` +
    `Agar bot tidak otomatis mati saat jualan, silakan lakukan perpanjangan sebelum masa aktif habis ke *SuperAdmin* (wa.me/${OWNER_WA}), lalu aktifkan dengan:\n` +
    `*.redeem <kode_lisensi>*`
  );
}

function buildMaintenanceNotice(reason = "") {
  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗦𝗜𝗦𝗧𝗘𝗠 𝗠𝗔𝗜𝗡𝗧𝗘𝗡𝗔𝗡𝗖𝗘 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `⚠️ *Pemberitahuan Pemeliharaan Server*\n` +
    `Bot saat ini sedang dalam proses maintenance / update sistem.\n` +
    (reason ? `📌 *Alasan:* ${reason}\n\n` : `\n`) +
    `Semua perintah dinonaktifkan sementara. Kami akan segera kembali online!\n\n` +
    `_— SuperAdmin AEZ Store Bot_`
  );
}

function buildRedeemSuccess(result) {
  const planBadge = result.plan === "PREM" ? "💎 PREMIUM (Tanpa Watermark)" : "🎀 FREE TIER (Dengan Watermark)";
  const durasiText = result.isLifetime
    ? "Aktif Selamanya (Lifetime)"
    : `${result.days} Hari (Berakhir: ${new Date(result.expiredAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })})`;

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗔𝗞𝗧𝗜𝗩𝗔𝗦𝗜 𝗕𝗘𝗥𝗛𝗔𝗦𝗜𝗟 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `🎉 Selamat! Bot telah aktif di grup ini.\n` +
    `\n` +
    `📦 *Tipe Paket* : ${planBadge}\n` +
    `⏳ *Masa Aktif* : *${durasiText}*\n` +
    `\n` +
    `Sekarang Anda dapat mengatur toko:\n` +
    `• *.add namastore <nama>* — set nama toko Anda\n` +
    `• *.add command <nama>* — buat produk baru\n` +
    `• *.editlist <kode> <isi>* — isi pricelist produk\n` +
    `• *list* — melihat katalog toko Anda\n\n` +
    `\`\`\`    𐙚 𝗦𝗘𝗟𝗔𝗠𝗔𝗧 𝗕𝗘𝗥𝗝𝗨𝗔𝗟𝗔𝗡 𐙚\`\`\``
  );
}

function buildListCode(licenses = {}) {
  const keys = Object.keys(licenses);
  if (!keys.length) {
    return (
      `╭────────────୨ৎ────────────╮\n` +
      `𐙚 𝗗𝗔𝗙𝗧𝗔𝗥 𝗞𝗢𝗗𝗘 𝗟𝗜𝗦𝗘𝗡𝗦𝗜 𐙚\n` +
      `╰────────────୨ৎ────────────╯\n\n` +
      `Belum ada kode lisensi yang dibuat.\n` +
      `Buat kode baru dengan:\n` +
      `*.gencode free 7* atau *.gencode prem 30*`
    );
  }

  let unusedText = "";
  let usedText   = "";
  let unusedCount = 0;
  let usedCount   = 0;

  keys.sort((a, b) => licenses[b].createdAt - licenses[a].createdAt).forEach((k) => {
    const lic = licenses[k];
    const planIcon = lic.plan === "PREM" ? "💎" : "🎀";
    const durasi = lic.isLifetime ? "Lifetime" : `${lic.days} Hari`;
    if (!lic.isUsed) {
      unusedCount++;
      unusedText += `• \`${lic.code}\` — ${planIcon} ${lic.plan} (${durasi})\n`;
    } else {
      usedCount++;
      const usedDate = new Date(lic.usedAt).toLocaleDateString("id-ID");
      usedText += `• \`${lic.code}\` — Digunakan (${usedDate})\n`;
    }
  });

  return (
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗗𝗔𝗙𝗧𝗔𝗥 𝗞𝗢𝗗𝗘 𝗟𝗜𝗦𝗘𝗡𝗦𝗜 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n` +
    `\n` +
    `🎟️ *KODE AKTIF / BELUM TERPAKAI (${unusedCount}):*\n` +
    (unusedText || `_(Tidak ada kode aktif)_\n`) +
    `\n` +
    `🔒 *KODE TERPAKAI (${usedCount}):*\n` +
    (usedText ? usedText.slice(0, 500) : `_(Belum ada yang terpakai)_\n`) +
    `\n` +
    `_Generate kode baru: .gencode <free|prem> <1-365|lifetime>_`
  );
}

// ─── Admin Help Menu ──────────────────────────────────────────────────────────
function adminHelp(prefix = ".", isSuperAdmin = false) {
  let text =
    `╭────────────୨ৎ────────────╮\n` +
    `𐙚 𝗕𝗔𝗡𝗧𝗨𝗔𝗡 & 𝗖𝗢𝗠𝗠𝗔𝗡𝗗 𐙚\n` +
    `╰────────────୨ৎ────────────╯\n\n` +
    `━━━ 🛍️ *UNTUK MEMBER* ━━━\n` +
    `• Ketik *list* — lihat katalog produk toko\n` +
    `• Ketik *<nama produk>* (mis: capcut, pay) — lihat detail\n\n` +
    `━━━ 🛡️ *UNTUK ADMIN TOKO* ━━━\n` +
    `• *${prefix}redeem <kode>* — aktivasi sewa bot di grup\n` +
    `• *${prefix}status* / *${prefix}settings* — cek status sewa & fitur\n` +
    `• *${prefix}add namastore <nama>* — ubah nama toko Anda\n` +
    `• *${prefix}setheader <teks>* — ubah header katalog list\n` +
    `• *${prefix}add command <nama>* — tambah produk baru\n` +
    `• *${prefix}editlist <kode> <isi>* — edit pricelist produk\n` +
    `• *${prefix}setimg <kode>* (reply foto/link) — pasang gambar/QRIS\n` +
    `• *${prefix}delimg <kode>* — hapus gambar produk\n` +
    `• *${prefix}del <kode>* / *${prefix}rename <kode> <nama baru>*\n` +
    `• *${prefix}cmds* — daftar seluruh produk toko\n\n` +
    `━━━ 📊 *TRANSAKSI RESELLER* ━━━\n` +
    `• *${prefix}catat <modal> <jual> <produk>* — catat orderan\n` +
    `• *${prefix}rekap* — rekap omset & laba toko hari ini\n` +
    `• *${prefix}rekap mingguan* / *${prefix}rekap bulanan*\n` +
    `• *${prefix}setsheet <url | off>* — atur Google Sheet grup ini\n\n` +
    `━━━ 🚪 *OPERASIONAL GRUP* ━━━\n` +
    `• *${prefix}open* & *${prefix}close* — buka/tutup grup manual\n` +
    `• *${prefix}autoopen 06:00* & *${prefix}autoclose 22:00*\n` +
    `• *${prefix}schedule* — cek jadwal buka/tutup\n` +
    `• *${prefix}proses* & *${prefix}done* — notifikasi orderan\n\n` +
    `━━━ 🔘 *TOGGLE ON/OFF* ━━━\n` +
    `• *${prefix}welcome on/off* • *${prefix}out on/off*\n` +
    `• *${prefix}autogreet on/off* • *${prefix}autoschedule on/off*\n`;

  if (isSuperAdmin) {
    text +=
      `\n━━━ 👑 *SUPERADMIN OWNER ONLY* ━━━\n` +
      `• *${prefix}gencode <free|prem> <1-365|lifetime>* — buat voucher\n` +
      `• *${prefix}listcode* — lihat seluruh kode lisensi\n` +
      `• *${prefix}maintenance on [pesan]* / *off* — maintenance global\n` +
      `• *${prefix}bcall <pesan>* — broadcast ke SELURUH grup bot\n` +
      `• *${prefix}scrapecontacts* — ambil semua nomor WA ke Spreadsheet\n` +
      `• *${prefix}listgrup* — pantau semua grup yang diikuti bot\n`;
  }

  text += `\n\`\`\`    𐙚 𝗔𝗩𝗘𝗭 𝗦𝗧𝗢𝗥𝗘 𝗕𝗢𝗧 𐙚\`\`\``;
  return text;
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
  buildUnactivatedNotice,
  buildExpiredNotice,
  buildLicenseReminder,
  buildMaintenanceNotice,
  buildRedeemSuccess,
  buildListCode,
  adminHelp,
};
