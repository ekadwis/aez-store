const { CONFIG } = require("../config");
const {
  data,
  saveData,
  ensureGroupData,
  getGroupToggle,
  setGroupToggle,
  getGroupSchedule,
  setGroupSchedule,
  addTransaction,
} = require("../data");
const {
  digits,
  isOwner,
  getText,
  nowParts,
  canEdit,
  matchCodePrefix,
  parseCurrency,
  formatRupiah,
  sendToGoogleSheet,
  downloadImageBuffer,
  uploadImageBuffer,
} = require("../utils/helpers");
const {
  buildWelcome,
  buildLeave,
  buildOpen,
  buildClose,
  buildProses,
  buildDone,
  buildList,
  buildProduct,
  buildCatatReceipt,
  buildRekap,
  buildStatus,
  adminHelp,
} = require("../utils/templates");

// Cache cooldown DM auto-reply (1 menit per sender agar tidak spam loop)
const dmCooldowns = new Map();

async function handleMessage(sock, msg) {
  if (msg.key.fromMe) return;
  const jid = msg.key.remoteJid;
  if (!jid) return;

  const sender = msg.key.participant || msg.participant || jid;
  const raw    = getText(msg);
  const text   = raw.trim();
  const lower  = text.toLowerCase();
  const prefix = CONFIG.prefix || ".";

  const reply  = (t, extra = {}) => sock.sendMessage(jid, { text: t, ...extra });

  // =========================================================================
  // 1. AUTO-REPLY CHAT PRIBADI (DM / PM)
  // =========================================================================
  if (!jid.endsWith("@g.us")) {
    if (isOwner(sender) && text.startsWith(prefix)) {
      // Owner tetap bisa jalankan command di DM jika diinginkan
    } else {
      const dmReplyOn = data.toggles?.dmReply ?? true;
      if (dmReplyOn && text) {
        const now = Date.now();
        const lastSent = dmCooldowns.get(sender) || 0;
        if (now - lastSent > 60000) {
          dmCooldowns.set(sender, now);
          const defaultDmMsg = "Saya hanya bot, jika ingin melakukan order silahkan chat ke grup / dm owner 082246703900";
          const dmText = (data.dmReplyText && data.dmReplyText.trim()) ? data.dmReplyText : defaultDmMsg;
          await reply(dmText);
        }
      }
      return;
    }
  }

  if (!text) return;

  ensureGroupData(jid);

  // =========================================================================
  // 2. AUTO-REPLY SAPAAN (DI GRUP)
  // =========================================================================
  const autoGreetOn = getGroupToggle(jid, "autoGreet", CONFIG.autoGreet ?? true);
  if (autoGreetOn) {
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

  // =========================================================================
  // 3. COMMANDS (ADMIN & OWNER)
  // =========================================================================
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
      const t0 = Date.now();
      await reply("🏓 Pong!");
      const t1 = Date.now();
      const storeName = data.storeName || "Avez Store";
      return reply(`🩰 *${storeName} Bot*\n✅ Aktif\n📦 Total produk: ${Object.keys(data.commands || {}).length}\n⏱️ Ping: ${t1 - t0}ms`);
    }

    // .status / .botstatus / .settings
    if (cmd === "status" || cmd === "botstatus" || cmd === "settings") {
      let groupName = "Grup Ini";
      try {
        if (jid.endsWith("@g.us")) {
          const md = await sock.groupMetadata(jid);
          if (md && md.subject) groupName = md.subject;
        }
      } catch (e) {}
      return reply(buildStatus(jid, groupName));
    }

    // Validasi Admin / Owner
    const allowed = await canEdit(sock, jid, sender);
    if (!allowed) {
      return reply(`🚫 Maaf, hanya *admin grup* yang bisa mengubah setelan/data bot.\nKetik *${prefix}help* untuk info.`);
    }

    // ─── PENCATATAN TRANSAKSI & GOOGLE SHEET ────────────────────────────────
    // .catat <modal> <jual> <nama produk> | .tambah <modal> <jual> <nama produk>
    if (cmd === "catat" || cmd === "tambah") {
      const parts = rest.trim().split(/\s+/);
      if (parts.length < 3) {
        return reply(
          `Format: *${prefix}catat <modal> <jual> <nama produk>*\n\n` +
          `Contoh:\n` +
          `• *${prefix}catat 8k 10k netflix 1b*\n` +
          `• *${prefix}catat 15rb 20rb canva pro 1 tahun*\n` +
          `• *${prefix}catat 8000 10000 capcut pro*`
        );
      }

      const rawModal = parts[0];
      const rawJual  = parts[1];
      const itemName = parts.slice(2).join(" ");

      const modalVal  = parseCurrency(rawModal);
      const jualVal   = parseCurrency(rawJual);
      const profitVal = jualVal - modalVal;

      if (modalVal <= 0 && jualVal <= 0) {
        return reply(`⚠️ Nominal harga modal & jual tidak valid. Contoh: *${prefix}catat 8k 10k netflix*`);
      }

      const { date, time, dateIso } = nowParts();
      const sNum = digits(sender);

      const trxData = {
        id: Date.now().toString(),
        date,
        time,
        dateIso,
        item: itemName,
        modal: modalVal,
        jual: jualVal,
        profit: profitVal,
        admin: `@${sNum}`,
      };

      // 1. Simpan ke database lokal & Gist
      addTransaction(trxData);

      // 2. Kirim ke Google Apps Script (Spreadsheet) secara background/asinkron
      const sheetResult = await sendToGoogleSheet({
        date,
        time,
        item: itemName.toUpperCase(),
        modal: modalVal,
        jual: jualVal,
        profit: profitVal,
        admin: `@${sNum}`,
      });

      return reply(buildCatatReceipt(trxData, sheetResult.success));
    }

    // ─── REKAP TRANSAKSI ────────────────────────────────────────────────────
    // .rekap [hari ini | mingguan | bulanan | all]
    if (cmd === "rekap") {
      const mode = rest.trim().toLowerCase();
      const { date, dateIso } = nowParts();
      const allTrx = data.transactions || [];

      // Rekap Mingguan (7 hari terakhir)
      if (mode === "mingguan" || mode === "minggu" || mode === "7hari") {
        const nowTs = Date.now();
        const sevenDaysAgo = nowTs - 7 * 24 * 60 * 60 * 1000;
        const filtered = allTrx.filter((t) => Number(t.id || 0) >= sevenDaysAgo);
        return reply(buildRekap(filtered, "7 HARI TERAKHIR"));
      }

      // Rekap Bulanan (Bulan ini)
      if (mode === "bulanan" || mode === "bulan") {
        const currentYearMonth = dateIso.slice(0, 7); // e.g. "2026-09"
        const filtered = allTrx.filter((t) => (t.dateIso || "").startsWith(currentYearMonth));
        return reply(buildRekap(filtered, "BULAN INI"));
      }

      // Rekap Seluruh Transaksi
      if (mode === "all" || mode === "semua") {
        return reply(buildRekap(allTrx, "SEMUA TRANSAKSI"));
      }

      // Default: Rekap Hari Ini
      const filtered = allTrx.filter((t) => t.date === date || (t.dateIso && t.dateIso === dateIso));
      return reply(buildRekap(filtered, `HARI INI (${date})`));
    }

    // Alias command rekap
    if (cmd === "rekapmingguan") {
      const nowTs = Date.now();
      const sevenDaysAgo = nowTs - 7 * 24 * 60 * 60 * 1000;
      const filtered = (data.transactions || []).filter((t) => Number(t.id || 0) >= sevenDaysAgo);
      return reply(buildRekap(filtered, "7 HARI TERAKHIR"));
    }

    if (cmd === "rekapbulanan") {
      const { dateIso } = nowParts();
      const currentYearMonth = dateIso.slice(0, 7);
      const filtered = (data.transactions || []).filter((t) => (t.dateIso || "").startsWith(currentYearMonth));
      return reply(buildRekap(filtered, "BULAN INI"));
    }

    if (cmd === "rekapall" || cmd === "rekapalltransaksi") {
      return reply(buildRekap(data.transactions || [], "SEMUA TRANSAKSI"));
    }

    // ─── TOGGLE ON / OFF ───────────────────────────────────────────────────
    if (cmd === "welcome") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "welcome", true);
        return reply(`✅ Fitur *Welcome Message* diaktifkan! (ON)\nMember baru yang masuk akan disambut bot.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "welcome", false);
        return reply(`❌ Fitur *Welcome Message* dinonaktifkan! (OFF)\nBot tidak akan mengirim sambutan saat ada member baru.`);
      }
      const st = getGroupToggle(jid, "welcome", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}welcome on* atau *${prefix}welcome off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "out" || cmd === "leave") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "leave", true);
        return reply(`✅ Fitur *Out / Leave Message* diaktifkan! (ON)\nMember yang keluar grup akan diberi ucapan perpisahan.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "leave", false);
        return reply(`❌ Fitur *Out / Leave Message* dinonaktifkan! (OFF)\nBot tidak akan mengirim pesan saat ada member keluar.`);
      }
      const st = getGroupToggle(jid, "leave", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}${cmd} on* atau *${prefix}${cmd} off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "autogreet" || cmd === "greet") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "autoGreet", true);
        return reply(`✅ Fitur *Auto Sapaan* diaktifkan! (ON)\nBot akan membalas sapaan halo/hai secara otomatis.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "autoGreet", false);
        return reply(`❌ Fitur *Auto Sapaan* dinonaktifkan! (OFF)\nBot tidak akan membalas sapaan.`);
      }
      const st = getGroupToggle(jid, "autoGreet", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}${cmd} on* atau *${prefix}${cmd} off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "autoschedule") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "autoSchedule", true);
        return reply(`✅ Fitur *Auto Schedule Buka/Tutup* diaktifkan! (ON)\nGrup akan buka/tutup otomatis sesuai jadwal.`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "autoSchedule", false);
        return reply(`❌ Fitur *Auto Schedule Buka/Tutup* dinonaktifkan! (OFF)`);
      }
      const st = getGroupToggle(jid, "autoSchedule", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}autoschedule on* atau *${prefix}autoschedule off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "dmreply") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        if (!data.toggles) data.toggles = {};
        data.toggles.dmReply = true;
        saveData();
        return reply(`✅ Fitur *Auto-Reply DM* diaktifkan! (ON)`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        if (!data.toggles) data.toggles = {};
        data.toggles.dmReply = false;
        saveData();
        return reply(`❌ Fitur *Auto-Reply DM* dinonaktifkan! (OFF)`);
      }
      const st = (data.toggles?.dmReply ?? true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}dmreply on* atau *${prefix}dmreply off*\nStatus saat ini: *${st}*`);
    }

    // ─── PENGATURAN GAMBAR PRODUK / COMMAND ─────────────────────────────────
    if (cmd === "setimg" || cmd === "addimg") {
      const parts = rest.trim().split(/\s+/);
      const keyOrUrl = parts[0]?.toLowerCase();
      const maybeUrl = parts.slice(1).join(" ").trim();

      if (!keyOrUrl) {
        return reply(
          `Format Penggunaan *${prefix}setimg*:\n\n` +
          `1️⃣ *Pakai Link Langsung:*\n` +
          `${prefix}setimg <kode> <url gambar>\n` +
          `Contoh: ${prefix}setimg pay zippy https://i.postimg.cc/xxx.jpg\n\n` +
          `2️⃣ *Reply / Kirim Foto:*\n` +
          `Kirim/reply foto dengan caption *${prefix}setimg <kode>*\n` +
          `Bot akan otomatis upload ke cloud dan simpan linknya.`
        );
      }

      let targetKey = matchCodePrefix(rest);
      let directUrl = "";

      if (maybeUrl && (maybeUrl.startsWith("http://") || maybeUrl.startsWith("https://"))) {
        targetKey = keyOrUrl;
        directUrl = maybeUrl;
      } else if (parts.length >= 2 && (parts[parts.length - 1].startsWith("http://") || parts[parts.length - 1].startsWith("https://"))) {
        directUrl = parts[parts.length - 1];
        targetKey = parts.slice(0, -1).join(" ").toLowerCase();
      } else {
        targetKey = rest.trim().toLowerCase();
      }

      if (!data.commands[targetKey]) {
        data.commands[targetKey] = {
          name: targetKey.toUpperCase(),
          content: "",
        };
      }

      if (directUrl) {
        data.commands[targetKey].imageUrl = directUrl;
        saveData();
        return reply(`✅ Gambar untuk *${data.commands[targetKey].name}* berhasil diset via link!\n\n🔗 URL: ${directUrl}\nKetik *${targetKey}* untuk cek hasilnya.`);
      }

      const imgBuffer = await downloadImageBuffer(msg);
      if (!imgBuffer) {
        return reply(
          `⚠️ Gambar tidak ditemukan!\n\n` +
          `Silakan:\n` +
          `• *Reply foto* yang ada di chat dengan *${prefix}setimg ${targetKey}*, ATAU\n` +
          `• Kirim direct link: *${prefix}setimg ${targetKey} https://link-gambar.com/foto.jpg*`
        );
      }

      await reply("⏳ Sedang mengupload gambar ke cloud hosting, mohon tunggu sebentar...");
      try {
        const uploadedUrl = await uploadImageBuffer(imgBuffer, `${targetKey}.jpg`);
        data.commands[targetKey].imageUrl = uploadedUrl;
        saveData();
        return reply(
          `✅ Gambar untuk *${data.commands[targetKey].name}* berhasil diupload & disimpan!\n\n` +
          `🔗 Cloud URL: ${uploadedUrl}\n` +
          `Ketik *${targetKey}* untuk melihat produk beserta gambarnya.`
        );
      } catch (err) {
        return reply(`❌ Gagal upload gambar:\n_${err.message}_\n\n👉 *Tips:* Anda bisa upload mandiri ke https://postimages.org lalu ketik:\n*${prefix}setimg ${targetKey} <link_gambar>*`);
      }
    }

    if (cmd === "delimg" || cmd === "hapusimg") {
      const key = matchCodePrefix(rest) || rest.trim().toLowerCase();
      if (data.commands[key]) {
        if (!data.commands[key].imageUrl) {
          return reply(`Produk *${data.commands[key].name}* memang tidak memiliki gambar.`);
        }
        delete data.commands[key].imageUrl;
        saveData();
        return reply(`🗑️ Gambar pada produk *${data.commands[key].name}* berhasil dihapus.`);
      }
      return reply(`Produk *${rest.trim()}* tidak ditemukan. Cek daftar di *${prefix}cmds*`);
    }

    // ─── OUT / LEAVE MESSAGE SETTINGS ───────────────────────────────────────
    if (cmd === "setout" || cmd === "setleave") {
      if (!rest.trim()) {
        return reply(`Format: *${prefix}${cmd} <isi pesan>*\nPlaceholder: *{member}*, *{store}*, *{date}*, *{time}*`);
      }
      data.leaveText = rest.trimEnd();
      saveData();
      return reply(`✅ Out/Leave message berhasil diubah!\n\nPreview:\n\n${buildLeave(sender)}`, { mentions: [sender] });
    }

    if (cmd === "resetout" || cmd === "resetleave") {
      data.leaveText = "";
      saveData();
      return reply(`✅ Out/Leave message dikembalikan ke default.\n\nPreview:\n\n${buildLeave(sender)}`, { mentions: [sender] });
    }

    if (cmd === "outtest" || cmd === "leavetest") {
      return reply(buildLeave(sender), { mentions: [sender] });
    }

    // ─── DM AUTO-REPLY SETTINGS ─────────────────────────────────────────────
    if (cmd === "setdm") {
      if (!rest.trim()) return reply(`Format: *${prefix}setdm <isi pesan>*`);
      data.dmReplyText = rest.trim();
      saveData();
      return reply(`✅ Pesan auto-reply DM berhasil diubah!\n\nPreview:\n"${data.dmReplyText}"`);
    }

    if (cmd === "resetdm") {
      data.dmReplyText = "";
      saveData();
      const defaultDmMsg = "Saya hanya bot, jika ingin melakukan order silahkan chat ke grup / dm owner 082246703900";
      return reply(`✅ Pesan auto-reply DM dikembalikan ke default:\n"${defaultDmMsg}"`);
    }

    // ─── BUKA & TUTUP GRUP (MANUAL) ─────────────────────────────────────────
    if (cmd === "close" || cmd === "tutup") {
      try {
        await sock.groupSettingUpdate(jid, "announcement");
        return reply(buildClose(rest));
      } catch (e) {
        return reply(`❌ Gagal menutup grup:\n_${e.message}_\n\n👉 *Pastikan bot sudah dijadikan admin di grup ini!*`);
      }
    }

    if (cmd === "open" || cmd === "buka") {
      try {
        await sock.groupSettingUpdate(jid, "not_announcement");
        return reply(buildOpen(rest));
      } catch (e) {
        return reply(`❌ Gagal membuka grup:\n_${e.message}_\n\n👉 *Pastikan bot sudah dijadikan admin di grup ini!*`);
      }
    }

    if (cmd === "setclose") {
      if (!rest.trim()) return reply(`Format: *${prefix}setclose <isi pesan>*`);
      data.closeText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan grup ditutup berhasil diubah!\n\nPreview:\n\n${buildClose()}`);
    }

    if (cmd === "resetclose") {
      data.closeText = "";
      saveData();
      return reply(`✅ Pesan grup ditutup dikembalikan ke default.\n\nPreview:\n\n${buildClose()}`);
    }

    if (cmd === "closetest") {
      return reply(buildClose("Testing Preview Pesan Tutup"));
    }

    if (cmd === "setopen") {
      if (!rest.trim()) return reply(`Format: *${prefix}setopen <isi pesan>*`);
      data.openText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan grup dibuka berhasil diubah!\n\nPreview:\n\n${buildOpen()}`);
    }

    if (cmd === "resetopen") {
      data.openText = "";
      saveData();
      return reply(`✅ Pesan grup dibuka dikembalikan ke default.\n\nPreview:\n\n${buildOpen()}`);
    }

    if (cmd === "opentest") {
      return reply(buildOpen("Testing Preview Pesan Buka"));
    }

    // ─── PENGATURAN JADWAL (AUTO-SCHEDULE) ───────────────────────────────────
    if (cmd === "autoclose") {
      const val = rest.trim();
      if (!val) {
        const cur = getGroupSchedule(jid).close || "Nonaktif";
        return reply(`Format: *${prefix}autoclose <HH:MM>* atau *${prefix}autoclose off*\nJadwal saat ini: *${cur}*`);
      }
      if (val.toLowerCase() === "off") {
        setGroupSchedule(jid, "close", "off");
        return reply(`✅ Auto-close otomatis dimatikan.`);
      }
      if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) {
        return reply(`⚠️ Format jam salah! Gunakan format 24 jam *HH:MM* (contoh: 22:00).`);
      }
      setGroupSchedule(jid, "close", val);
      return reply(`✅ Jadwal *Auto-Close* diset ke jam *${val}* WIB.`);
    }

    if (cmd === "autoopen") {
      const val = rest.trim();
      if (!val) {
        const cur = getGroupSchedule(jid).open || "Nonaktif";
        return reply(`Format: *${prefix}autoopen <HH:MM>* atau *${prefix}autoopen off*\nJadwal saat ini: *${cur}*`);
      }
      if (val.toLowerCase() === "off") {
        setGroupSchedule(jid, "open", "off");
        return reply(`✅ Auto-open otomatis dimatikan.`);
      }
      if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) {
        return reply(`⚠️ Format jam salah! Gunakan format 24 jam *HH:MM* (contoh: 06:00).`);
      }
      setGroupSchedule(jid, "open", val);
      return reply(`✅ Jadwal *Auto-Open* diset ke jam *${val}* WIB.`);
    }

    if (cmd === "schedule" || cmd === "cekschedule") {
      const sched = getGroupSchedule(jid);
      const isSchedOn = getGroupToggle(jid, "autoSchedule", true);
      return reply(
        `╭────────────୨ৎ────────────╮\n` +
        `𐙚 𝗝𝗔𝗗𝗪𝗔𝗟 𝗕𝗨𝗞𝗔 & 𝗧𝗨𝗧𝗨𝗣 𐙚\n` +
        `╰────────────୨ৎ────────────╯\n` +
        `\n` +
        `Status Auto-Schedule: *${isSchedOn ? "✅ AKTIF" : "❌ NONAKTIF"}*\n` +
        `🔓 *Auto-Open*  : ${sched.open || "Nonaktif"}\n` +
        `🔒 *Auto-Close* : ${sched.close || "Nonaktif"}\n\n` +
        `Ubah jadwal:\n` +
        `• *${prefix}autoopen 06:00*\n` +
        `• *${prefix}autoclose 22:00*\n` +
        `• *${prefix}autoschedule on/off*`
      );
    }

    // ─── PRODUK & HEADER CRUD ───────────────────────────────────────────────
    if (cmd === "setheader") {
      if (!rest.trim()) return reply(`Format: *${prefix}setheader <teks header>*`);
      data.headerText = rest.trim();
      saveData();
      return reply(`✅ Header berhasil diubah menjadi:\n𐙚 ${data.headerText} 𐙚`);
    }

    if (cmd === "editlist") {
      if (!rest.trim()) return reply(`Format: *${prefix}editlist <kode produk> <isi konten>*`);
      let key = matchCodePrefix(rest);
      let content;
      if (key) {
        content = rest.slice(key.length).replace(/^[\s]*/, "");
      } else {
        const m = rest.match(/^(\S+)[\s]+([\s\S]*)$/);
        if (!m) return reply(`Format: *${prefix}editlist <kode produk> <isi konten>*`);
        key     = m[1].toLowerCase();
        content = m[2];
      }
      if (!content || !content.trim()) return reply(`Isi konten kosong. Format: *${prefix}editlist <kode> <isi konten>*`);
      if (!data.commands[key]) {
        data.commands[key] = { name: key.toUpperCase(), content: content.replace(/\s+$/, "") };
        saveData();
        return reply(`✅ Produk *${key.toUpperCase()}* dibuat dan isinya diset.\nCek: ketik *${key}*`);
      }
      data.commands[key].content = content.replace(/\s+$/, "");
      saveData();
      return reply(`✅ Isi produk *${data.commands[key].name}* diperbarui.\nCek: ketik *${key}*`);
    }

    if (cmd === "add") {
      const restLow = rest.toLowerCase();
      if (restLow.startsWith("namastore ")) {
        const name = rest.slice(10).trim();
        if (!name) return reply(`Format: *${prefix}add namastore <nama store>*`);
        data.storeName = name;
        saveData();
        return reply(`✅ Nama store diubah menjadi: *${name}*`);
      }

      if (restLow.startsWith("command ")) {
        const name = rest.slice(8).trim();
        if (!name) return reply(`Format: *${prefix}add command <nama>*`);
        const key = name.toLowerCase();
        if (data.commands[key]) return reply(`⚠️ Produk *${name.toUpperCase()}* sudah ada.\nIsi pakai *${prefix}editlist ${key} <isinya>*`);
        data.commands[key] = { name: name.toUpperCase(), content: "" };
        saveData();
        return reply(`✅ Produk *${name.toUpperCase()}* dibuat (masih kosong).\nIsi sekarang:\n*${prefix}editlist ${key} <isinya>*`);
      }

      return reply(`Format:\n*${prefix}add command <nama>* — buat produk baru\n*${prefix}add namastore <nama>* — set nama store`);
    }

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

    if (cmd === "rename") {
      const key = matchCodePrefix(rest);
      if (!key) return reply(`Format: *${prefix}rename <kode> <nama baru>*`);
      const newName = rest.slice(key.length).trim();
      if (!newName) return reply(`Nama baru kosong.`);
      const newKey  = newName.toLowerCase();
      if (data.commands[newKey] && newKey !== key) {
        return reply(`⚠️ Kode *${newKey}* sudah dipakai produk lain.`);
      }
      const obj = data.commands[key];
      delete data.commands[key];
      data.commands[newKey] = { name: newName.toUpperCase(), content: obj.content, ...(obj.imageUrl ? { imageUrl: obj.imageUrl } : {}) };
      saveData();
      return reply(`✅ *${key}* diganti jadi *${newName.toUpperCase()}*.\nKode baru: *${newKey}*`);
    }

    if (cmd === "cmds" || cmdFull === "list admin") {
      const keys = Object.keys(data.commands || {}).sort();
      const storeName = data.storeName || "Avez Store";
      if (!keys.length) return reply(`Belum ada produk. Tambah dengan *${prefix}add command <nama>*`);
      let out = `📦 *SEMUA PRODUK — ${storeName}*\n\n`;
      keys.forEach((k) => {
        const c = data.commands[k];
        const hasImg = c.imageUrl ? " 🖼️" : "";
        out += `• ${c.name}${hasImg}  ${c.content ? "✅" : "⚠️ kosong"}\n   kode: \`${k}\`\n`;
      });
      out += `\nTotal: ${keys.length} produk`;
      return reply(out);
    }

    // ─── WELCOME SETTINGS ───────────────────────────────────────────────────
    if (cmd === "setwelcome") {
      if (!rest.trim()) return reply(`Format: *${prefix}setwelcome <isi pesan>*\nPlaceholder: *{member}*`);
      data.welcomeText = rest.trimEnd();
      saveData();
      return reply(`✅ Welcome message berhasil diubah!\n\nPreview:\n\n${buildWelcome(sender)}`, { mentions: [sender] });
    }

    if (cmd === "resetwelcome") {
      data.welcomeText = "";
      saveData();
      return reply(`✅ Welcome message dikembalikan ke default.\n\nPreview:\n\n${buildWelcome(sender)}`, { mentions: [sender] });
    }

    if (cmd === "welcometest") {
      return reply(buildWelcome(sender), { mentions: [sender] });
    }

    // ─── STATUS PESANAN ─────────────────────────────────────────────────────
    if (cmd === "proses") return reply(buildProses());
    if (cmd === "done") return reply(buildDone());

    if (cmd === "setproses") {
      if (!rest.trim()) return reply(`Format: *${prefix}setproses <isi pesan>*`);
      data.prosesText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan proses berhasil diubah!\n\nPreview:\n\n${buildProses()}`);
    }

    if (cmd === "setdone") {
      if (!rest.trim()) return reply(`Format: *${prefix}setdone <isi pesan>*`);
      data.doneText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan done berhasil diubah!\n\nPreview:\n\n${buildDone()}`);
    }

    if (cmd === "resetproses") {
      data.prosesText = "";
      saveData();
      return reply(`✅ Pesan proses dikembalikan ke default.`);
    }

    if (cmd === "resetdone") {
      data.doneText = "";
      saveData();
      return reply(`✅ Pesan done dikembalikan ke default.`);
    }

    // ─── BROADCAST ──────────────────────────────────────────────────────────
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

  // =========================================================================
  // 4. "LIST" : KATALOG PRODUK
  // =========================================================================
  if (lower === "list") {
    const { date, time } = nowParts();
    const listText = buildList(date, time, sender);
    return reply(listText, { mentions: [sender] });
  }

  // =========================================================================
  // 5. NAMA PRODUK / PAYMENT (MISAL: NETFLIX, PAY ZIPPY)
  // =========================================================================
  const key = matchCodePrefix(text);
  if (key && lower === key) {
    const c = data.commands[key];
    const productText = c.content && c.content.trim()
      ? buildProduct(c.name, c.content)
      : `📦 *${c.name}* belum ada isinya. Coming soon ya! 🩰`;

    if (c.imageUrl && c.imageUrl.trim()) {
      try {
        return await sock.sendMessage(jid, {
          image: { url: c.imageUrl.trim() },
          caption: productText,
        });
      } catch (err) {
        console.log(`⚠️ Gagal kirim gambar untuk ${c.name}:`, err.message);
        return reply(productText + `\n\n_(Gambar: ${c.imageUrl})_`);
      }
    }

    return reply(productText);
  }
}

module.exports = {
  handleMessage,
};
