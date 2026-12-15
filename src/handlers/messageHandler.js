const fs = require("fs");
const { CONFIG } = require("../config");
const {
  data,
  saveData,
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
} = require("../data");
const {
  digits,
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
  saveLocalImage,
  resolveLocalImage,
  deleteLocalImage,
  humanSendMessage,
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
  buildUnactivatedNotice,
  buildExpiredNotice,
  buildMaintenanceNotice,
  buildRedeemSuccess,
  buildListCode,
  adminHelp,
} = require("../utils/templates");

// Cache cooldown DM auto-reply (1 menit per sender)
const dmCooldowns = new Map();

async function handleMessage(sock, msg) {
  if (msg.key.fromMe) return;
  const jid = msg.key.remoteJid;
  if (!jid) return;

  // Dukung format JID @lid dengan memprioritaskan participantPn
  const sender = msg.key.participantPn || msg.participantPn || msg.key.participant || msg.participant || jid;
  const raw    = getText(msg);
  const text   = raw.trim();
  const lower  = text.toLowerCase();
  const prefix = CONFIG.prefix || ".";

  const reply  = (t, extra = {}) => humanSendMessage(sock, jid, { text: t, ...extra });
  const isSuper = isOwner(msg) || isOwner(sender) || isOwner(jid);

  // =========================================================================
  // 1. AUTO-REPLY CHAT PRIBADI (DM / PM)
  // =========================================================================
  if (!jid.endsWith("@g.us")) {
    if (isSuper && text.startsWith(prefix)) {
      // SuperAdmin tetap bisa jalankan perintah global di DM
    } else {
      const dmReplyOn = data.toggles?.dmReply ?? true;
      if (dmReplyOn && text) {
        const now = Date.now();
        for (const [k, ts] of dmCooldowns.entries()) {
          if (now - ts > 60000) dmCooldowns.delete(k);
        }
        const lastSent = dmCooldowns.get(sender) || 0;
        if (now - lastSent > 60000) {
          dmCooldowns.set(sender, now);
          const primaryOwner = (Array.isArray(CONFIG.ownerNumbers) && CONFIG.ownerNumbers[0]) || "082246703900";
          const defaultDmMsg = `Saya hanya bot, jika ingin melakukan order silahkan chat ke grup / dm owner ${primaryOwner}`;
          const dmText = (data.dmReplyText && data.dmReplyText.trim()) ? data.dmReplyText : defaultDmMsg;
          await reply(dmText);
        }
      }
      return;
    }
  }

  if (!text) return;

  // =========================================================================
  // 2. CEK MODE GLOBAL MAINTENANCE
  // =========================================================================
  if (data.maintenance?.active && !isSuper) {
    if (text.startsWith(prefix) || lower === "list") {
      return reply(buildMaintenanceNotice(data.maintenance.reason));
    }
    return;
  }

  // =========================================================================
  // 3. COMMANDS (SUPERADMIN, ADMIN TOKO & MEMBER)
  // =========================================================================
  if (text.startsWith(prefix)) {
    const rawAfterPrefix = text.slice(prefix.length);
    const cmdMatch = rawAfterPrefix.match(/^(\S+)([\s\S]*)$/);
    const cmd     = cmdMatch ? cmdMatch[1].toLowerCase() : "";
    const cmdFull = lower.slice(prefix.length);
    const rest    = cmdMatch ? cmdMatch[2].replace(/^[\s]+/, "") : "";

    // .help / .menu
    if (cmd === "help" || cmd === "menu") {
      return reply(adminHelp(prefix, isSuper));
    }

    // .ping
    if (cmd === "ping") {
      const t0 = Date.now();
      await reply("🏓 Pong!");
      const t1 = Date.now();
      ensureGroupData(jid);
      const storeName = data.groups?.[jid]?.storeName || data.storeName || "Avez Store";
      const groupCmds = getGroupCommands(jid);
      return reply(`🩰 *${storeName} Bot*\n✅ Aktif\n📦 Produk grup: ${Object.keys(groupCmds).length}\n⏱️ Ping: ${t1 - t0}ms`);
    }

    // ─── SUPERADMIN EXCLUSIVE COMMANDS ─────────────────────────────────────
    if (cmd === "gencode" || cmd === "buatkode") {
      if (!isSuper) return reply("🚫 Perintah ini khusus untuk *SuperAdmin* (Owner Bot).");
      const parts = rest.trim().split(/\s+/);
      const planInput = parts[0] || "FREE";
      const daysInput = parts[1] || "7";

      const lic = generateLicenseCode(planInput, daysInput);
      const durasiStr = lic.isLifetime ? "Aktif Selamanya (Lifetime)" : `${lic.days} Hari`;
      const planBadge = lic.plan === "PREM" ? "💎 PREMIUM (Tanpa Watermark)" : "🎀 FREE TIER (Dengan Watermark)";

      return reply(
        `╭────────────୨ৎ────────────╮\n` +
        `𐙚 𝗞𝗢𝗗𝗘 𝗟𝗜𝗦𝗘𝗡𝗦𝗜 𝗗𝗜𝗕𝗨𝗔𝗧 𐙚\n` +
        `╰────────────୨ৎ────────────╯\n` +
        `\n` +
        `🎟️ *Kode Lisensi* : \`${lic.code}\`\n` +
        `📦 *Paket*        : ${planBadge}\n` +
        `⏳ *Masa Aktif*   : *${durasiStr}*\n` +
        `\n` +
        `👉 *Cara Aktivasi di Grup Klien:*\n` +
        `Ketik: *.redeem ${lic.code}*\n` +
        `\n` +
        `_Simpan & kirimkan kode ini kepada penyewa bot._`
      );
    }

    if (cmd === "listcode" || cmd === "listkode") {
      if (!isSuper) return reply("🚫 Perintah ini khusus untuk *SuperAdmin*.");
      return reply(buildListCode(data.licenses || {}));
    }

    if (cmd === "maintenance") {
      if (!isSuper) return reply("🚫 Perintah ini khusus untuk *SuperAdmin*.");
      const opt = rest.trim().toLowerCase();
      if (opt.startsWith("on")) {
        const reason = rest.slice(2).trim();
        if (!data.maintenance) data.maintenance = {};
        data.maintenance.active = true;
        data.maintenance.reason = reason;
        saveData();

        // Broadcast ke semua grup yang diikuti bot
        try {
          const groupList = await sock.groupFetchAllParticipating();
          const jids = Object.keys(groupList);
          const notice = buildMaintenanceNotice(reason);
          for (const gjid of jids) {
            await humanSendMessage(sock, gjid, { text: notice }, { isBroadcast: true }).catch(() => {});
          }
          return reply(`✅ Mode Maintenance *DIAKTIFKAN*. Notifikasi disiarkan ke ${jids.length} grup.`);
        } catch (e) {
          return reply(`✅ Mode Maintenance *DIAKTIFKAN*. (Gagal broadcast otomatis: ${e.message})`);
        }
      }

      if (opt === "off") {
        if (!data.maintenance) data.maintenance = {};
        data.maintenance.active = false;
        data.maintenance.reason = "";
        saveData();

        try {
          const groupList = await sock.groupFetchAllParticipating();
          const jids = Object.keys(groupList);
          const notice =
            `╭────────────୨ৎ────────────╮\n` +
            `𐙚 𝗠𝗔𝗜𝗡𝗧𝗘𝗡𝗔𝗡𝗖𝗘 𝗦𝗘𝗟𝗘𝗦𝗔𝗜 𐙚\n` +
            `╰────────────୨ৎ────────────╯\n\n` +
            `✅ *Sistem Kembali Online*\n` +
            `Pemeliharaan sistem telah selesai. Bot sudah dapat digunakan kembali dengan normal. Selamat berbelanja & berjualan! 🛍️✨\n\n` +
            `_— SuperAdmin AEZ Store Bot_`;

          for (const gjid of jids) {
            await humanSendMessage(sock, gjid, { text: notice }, { isBroadcast: true }).catch(() => {});
          }
          return reply(`✅ Mode Maintenance *DINONAKTIFKAN*. Bot kembali online di ${jids.length} grup.`);
        } catch (e) {
          return reply(`✅ Mode Maintenance *DINONAKTIFKAN*. Bot kembali online.`);
        }
      }

      const cur = data.maintenance?.active ? "AKTIF" : "NONAKTIF";
      return reply(`Format: *${prefix}maintenance on <alasan>* atau *${prefix}maintenance off*\nStatus saat ini: *${cur}*`);
    }

    if (cmd === "bcall" || cmd === "broadcastall") {
      if (!isSuper) return reply("🚫 Perintah ini khusus untuk *SuperAdmin*.");
      if (!rest.trim()) return reply(`Format: *${prefix}bcall <pesan>*`);
      try {
        const groupList = await sock.groupFetchAllParticipating();
        const jids = Object.keys(groupList);
        const broadcastText =
          `📢 *PENGUMUMAN RESMI AEZ STORE BOT*\n\n` +
          `${rest.trim()}\n\n` +
          `_— Pesan Siaran Global dari SuperAdmin_`;

        let successCount = 0;
        for (const gjid of jids) {
          try {
            await humanSendMessage(sock, gjid, { text: broadcastText }, { isBroadcast: true });
            successCount++;
          } catch (e) {}
        }
        return reply(`✅ Broadcast global berhasil dikirim ke *${successCount}* dari *${jids.length}* grup.`);
      } catch (e) {
        return reply(`❌ Gagal broadcast global: ${e.message}`);
      }
    }

    if (cmd === "scrapecontacts" || cmd === "ambilkontak") {
      if (!isSuper) return reply("🚫 Perintah ini khusus untuk *SuperAdmin*.");
      await reply("⏳ Sedang memindai seluruh grup dan mengumpulkan kontak member, mohon tunggu...");

      const result = await scrapeAllGroupContacts(sock);
      if (!result.success) {
        return reply(`❌ Gagal mengambil kontak: ${result.message}`);
      }

      const syncStatus = result.sheetSynced
        ? "✅ Berhasil disinkronkan ke Google Spreadsheet!"
        : "⚠️ Kontak terkumpul, namun sheetUrl belum aktif/gagal sync.";

      return reply(
        `╭────────────୨ৎ────────────╮\n` +
        `𐙚 𝗦𝗖𝗥𝗔𝗣𝗘 𝗞𝗢𝗡𝗧𝗔𝗞 𝗦𝗘𝗟𝗘𝗦𝗔𝗜 𐙚\n` +
        `╰────────────୨ৎ────────────╯\n` +
        `\n` +
        `📊 *Statistik Data:*\n` +
        `• Total Grup Dipindai  : *${result.totalGroups} Grup*\n` +
        `• Total Member discan  : *${result.totalParticipantsScanned} Member*\n` +
        `• *Kontak Unik (No Dup)*: *${result.totalUniqueContacts} Nomor WA*\n` +
        `\n` +
        `${syncStatus}\n` +
        `_Data siap digunakan untuk kebutuhan promosi / marketing!_`
      );
    }

    if (cmd === "listgrup" || cmd === "pantaugrup") {
      if (!isSuper) return reply("🚫 Perintah ini khusus untuk *SuperAdmin*.");
      try {
        const groupList = await sock.groupFetchAllParticipating();
        const jids = Object.keys(groupList);
        let out = `🏢 *DAFTAR GRUP TERHUBUNG (${jids.length})*\n\n`;

        jids.forEach((gjid, i) => {
          const g = groupList[gjid];
          const lic = isGroupActive(gjid);
          let st = "❌ Belum Aktif";
          if (lic.active) {
            st = lic.isLifetime ? `✅ ${lic.plan} (Lifetime)` : `✅ ${lic.plan} (${Math.max(0, Math.ceil((lic.expiredAt - Date.now()) / (86400000)))} hari)`;
          } else if (lic.status === "EXPIRED") {
            st = `⚠️ Expired (${lic.plan})`;
          }
          out += `${i + 1}. *${g.subject || "Grup"}*\n   ID: \`${gjid}\`\n   Status: ${st}\n   Member: ${g.participants?.length || 0}\n\n`;
        });

        return reply(out);
      } catch (e) {
        return reply(`❌ Gagal mengambil daftar grup: ${e.message}`);
      }
    }

    // ─── PERINTAH AKTIVASI GRUP (ADMIN GRUP) ────────────────────────────────
    if (cmd === "redeem" || cmd === "aktivasi") {
      if (!jid.endsWith("@g.us")) return reply("Perintah redeem hanya bisa dijalankan di dalam grup WhatsApp.");
      if (!rest.trim()) {
        return reply(`Format: *${prefix}redeem <kode_lisensi>*\n\nContoh: *${prefix}redeem AEZ-FREE-7D-8K91*`);
      }

      let groupName = "Grup";
      try {
        const md = await sock.groupMetadata(jid);
        if (md && md.subject) groupName = md.subject;
      } catch (e) {}

      const res = redeemLicense(jid, rest.trim(), groupName, isSuper);
      if (!res.success) {
        return reply(`❌ *Aktivasi Gagal!*\n${res.message}`);
      }

      return reply(buildRedeemSuccess(res));
    }

    // =========================================================================
    // VALIDASI STATUS LISENSI GRUP
    // =========================================================================
    if (jid.endsWith("@g.us") && !isSuper) {
      const groupLic = isGroupActive(jid);
      if (!groupLic.active) {
        if (groupLic.status === "UNACTIVATED") {
          return reply(buildUnactivatedNotice());
        }
        if (groupLic.status === "EXPIRED") {
          return reply(buildExpiredNotice(groupLic.expiredAt));
        }
      }
    }

    // =========================================================================
    // VALIDASI ADMIN GRUP UNTUK SELURUH PERINTAH TOKO
    // =========================================================================
    const allowed = await canEdit(sock, jid, sender, msg);
    if (!allowed) {
      return reply(`🚫 Maaf, hanya *admin grup* yang bisa mengubah setelan/data bot.\nKetik *${prefix}help* untuk info.`);
    }

    // ─── STATUS DASHBOARD GRUP ──────────────────────────────────────────────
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

    ensureGroupData(jid);
    const g = data.groups[jid];

    // ─── PENCATATAN TRANSAKSI (PER-GRUP) ────────────────────────────────────
    if (cmd === "catat" || cmd === "tambah") {
      const parts = rest.trim().split(/\s+/);
      if (parts.length < 3) {
        return reply(
          `Format: *${prefix}catat <modal> <jual> <nama produk>*\n\n` +
          `Contoh:\n` +
          `• *${prefix}catat 8k 10k netflix 1b*\n` +
          `• *${prefix}catat 15rb 20rb canva pro 1 tahun*`
        );
      }

      const rawModal  = parts[0];
      const rawJual   = parts[1];
      const itemName  = parts.slice(2).join(" ");

      const modalVal  = parseCurrency(rawModal);
      const jualVal   = parseCurrency(rawJual);
      const profitVal = jualVal - modalVal;

      if (modalVal <= 0 && jualVal <= 0) {
        return reply(`⚠️ Nominal modal & jual tidak valid. Contoh: *${prefix}catat 8k 10k netflix*`);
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
        groupJid: jid,
      };

      addGroupTransaction(jid, trxData);

      const customSheet = g.sheetUrl && g.sheetUrl.trim() ? g.sheetUrl.trim() : null;
      const targetSheetUrl = customSheet || (isSuper ? null : "");

      const sheetResult = await sendToGoogleSheet({
        date,
        time,
        item: itemName.toUpperCase(),
        modal: modalVal,
        jual: jualVal,
        profit: profitVal,
        admin: `@${sNum}`,
        storeName: g.storeName || "Toko",
      }, targetSheetUrl);

      return reply(buildCatatReceipt(trxData, sheetResult.success));
    }

    if (cmd === "setsheet") {
      const val = rest.trim();
      if (!val) {
        const cur = g.sheetUrl && g.sheetUrl.trim() ? g.sheetUrl.trim() : "Belum diset";
        return reply(
          `📊 *Google Sheet Grup*\n` +
          `Status saat ini: ${cur === "Belum diset" ? "➖ Belum diset" : `✅ Aktif\n🔗 ${cur}`}\n\n` +
          `Cara atur:\n` +
          `• *${prefix}setsheet <url_apps_script>* — sambungkan ke Sheet toko Anda\n` +
          `• *${prefix}setsheet off* — hapus Sheet grup ini`
        );
      }
      if (val.toLowerCase() === "off" || val.toLowerCase() === "hapus") {
        g.sheetUrl = "";
        saveData();
        return reply(`✅ Custom Google Sheet grup ini dihapus. Pencatatan kembali ke lokal bot.`);
      }
      if (!val.startsWith("http://") && !val.startsWith("https://")) {
        return reply(`⚠️ URL tidak valid! Harus diawali *https://* (URL Web App Google Apps Script).`);
      }
      g.sheetUrl = val;
      saveData();
      return reply(`✅ Google Sheet khusus grup ini berhasil disimpan!\nSetiap *.catat* di grup ini sekarang otomatis masuk ke Sheet Anda.`);
    }

    // ─── REKAP TRANSAKSI (PER-GRUP) ─────────────────────────────────────────
    if (cmd === "rekap") {
      const mode = rest.trim().toLowerCase();
      const { date, dateIso } = nowParts();
      const groupTrx = getGroupTransactions(jid);
      const storeName = g.storeName || "AVEZ STORE";

      if (mode === "mingguan" || mode === "minggu" || mode === "7hari") {
        const nowTs = Date.now();
        const sevenDaysAgo = nowTs - 7 * 24 * 60 * 60 * 1000;
        const filtered = groupTrx.filter((t) => Number(t.id || 0) >= sevenDaysAgo);
        return reply(buildRekap(filtered, "7 HARI TERAKHIR", storeName));
      }

      if (mode === "bulanan" || mode === "bulan") {
        const currentYearMonth = dateIso.slice(0, 7);
        const filtered = groupTrx.filter((t) => (t.dateIso || "").startsWith(currentYearMonth));
        return reply(buildRekap(filtered, "BULAN INI", storeName));
      }

      if (mode === "all" || mode === "semua") {
        return reply(buildRekap(groupTrx, "SEMUA TRANSAKSI", storeName));
      }

      // Default: Hari ini
      const filtered = groupTrx.filter((t) => t.date === date || (t.dateIso && t.dateIso === dateIso));
      return reply(buildRekap(filtered, `HARI INI (${date})`, storeName));
    }

    if (cmd === "rekapmingguan") {
      const nowTs = Date.now();
      const sevenDaysAgo = nowTs - 7 * 24 * 60 * 60 * 1000;
      const filtered = getGroupTransactions(jid).filter((t) => Number(t.id || 0) >= sevenDaysAgo);
      return reply(buildRekap(filtered, "7 HARI TERAKHIR", g.storeName));
    }

    if (cmd === "rekapbulanan") {
      const { dateIso } = nowParts();
      const currentYearMonth = dateIso.slice(0, 7);
      const filtered = getGroupTransactions(jid).filter((t) => (t.dateIso || "").startsWith(currentYearMonth));
      return reply(buildRekap(filtered, "BULAN INI", g.storeName));
    }

    if (cmd === "rekapall") {
      return reply(buildRekap(getGroupTransactions(jid), "SEMUA TRANSAKSI", g.storeName));
    }

    // ─── PRODUK & KATALOG TOKO (PER-GRUP) ───────────────────────────────────
    if (cmd === "add") {
      const restLow = rest.toLowerCase();

      if (restLow.startsWith("namastore ")) {
        const name = rest.slice(10).trim();
        if (!name) return reply(`Format: *${prefix}add namastore <nama store>*`);
        g.storeName = name;
        saveData();
        return reply(`✅ Nama store grup ini diubah menjadi: *${name}*`);
      }

      if (restLow.startsWith("command ")) {
        const name = rest.slice(8).trim();
        if (!name) return reply(`Format: *${prefix}add command <nama>*`);
        const key = name.toLowerCase();
        if (g.commands[key]) return reply(`⚠️ Produk *${name.toUpperCase()}* sudah ada di grup ini.\nIsi pakai *${prefix}editlist ${key} <isinya>*`);
        g.commands[key] = { name: name.toUpperCase(), content: "" };
        saveData();
        return reply(`✅ Produk *${name.toUpperCase()}* dibuat (masih kosong).\nIsi sekarang:\n*${prefix}editlist ${key} <isinya>*`);
      }

      return reply(`Format:\n*${prefix}add command <nama>* — buat produk baru\n*${prefix}add namastore <nama>* — set nama toko grup ini`);
    }

    if (cmd === "editlist") {
      if (!rest.trim()) return reply(`Format: *${prefix}editlist <kode produk> <isi konten>*`);
      let key = matchGroupCodePrefix(rest, jid);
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

      if (!g.commands[key]) {
        g.commands[key] = { name: key.toUpperCase(), content: content.replace(/\s+$/, "") };
        saveData();
        return reply(`✅ Produk *${key.toUpperCase()}* dibuat dan isinya diset.\nCek: ketik *${key}*`);
      }
      g.commands[key].content = content.replace(/\s+$/, "");
      saveData();
      return reply(`✅ Isi produk *${g.commands[key].name}* diperbarui.\nCek: ketik *${key}*`);
    }

    if (cmd === "setheader") {
      if (!rest.trim()) return reply(`Format: *${prefix}setheader <teks header>*`);
      g.headerText = rest.trim();
      saveData();
      return reply(`✅ Header katalog grup ini diubah menjadi:\n𐙚 ${g.headerText} 𐙚`);
    }

    if (cmd === "del" || cmd === "hapus") {
      const key = matchGroupCodePrefix(rest, jid) || rest.trim().toLowerCase();
      if (g.commands[key]) {
        const nm = g.commands[key].name;
        deleteLocalImage(g.commands[key].imageUrl);
        delete g.commands[key];
        saveData();
        return reply(`🗑️ Produk *${nm}* dihapus dari grup ini.`);
      }
      return reply(`Produk *${rest.trim()}* tidak ditemukan. Lihat *${prefix}cmds*`);
    }

    if (cmd === "rename") {
      const key = matchGroupCodePrefix(rest, jid);
      if (!key) return reply(`Format: *${prefix}rename <kode> <nama baru>*`);
      const newName = rest.slice(key.length).trim();
      if (!newName) return reply(`Nama baru kosong.`);
      const newKey  = newName.toLowerCase();
      if (g.commands[newKey] && newKey !== key) {
        return reply(`⚠️ Kode *${newKey}* sudah dipakai produk lain.`);
      }
      const obj = g.commands[key];
      delete g.commands[key];
      g.commands[newKey] = { name: newName.toUpperCase(), content: obj.content, ...(obj.imageUrl ? { imageUrl: obj.imageUrl } : {}) };
      saveData();
      return reply(`✅ *${key}* diganti jadi *${newName.toUpperCase()}*.\nKode baru: *${newKey}*`);
    }

    if (cmd === "cmds" || cmdFull === "list admin") {
      const keys = Object.keys(g.commands || {}).sort();
      const storeName = g.storeName || "Toko Ini";
      if (!keys.length) return reply(`Belum ada produk. Tambah dengan *${prefix}add command <nama>*`);
      let out = `📦 *KATALOG PRODUK — ${storeName}*\n\n`;
      keys.forEach((k) => {
        const c = g.commands[k];
        const hasImg = c.imageUrl ? " 🖼️" : "";
        out += `• ${c.name}${hasImg}  ${c.content ? "✅" : "⚠️ kosong"}\n   kode: \`${k}\`\n`;
      });
      out += `\nTotal: ${keys.length} produk`;
      return reply(out);
    }

    if (cmd === "salinlist" || cmd === "importlist") {
      const res = copyMasterCatalogToGroup(jid);
      if (res.success) {
        return reply(`✅ Berhasil menyalin *${res.count}* produk dari katalog master ke grup ini!\n\nKetik *list* untuk melihat katalog.`);
      }
      return reply(`⚠️ Gagal menyalin: ${res.message}`);
    }

    // ─── GAMBAR PRODUK / PAYMENT (PER-GRUP) ─────────────────────────────────
    if (cmd === "setimg" || cmd === "addimg") {
      const trimmedRest = rest.trim();
      if (!trimmedRest) {
        return reply(
          `Format *${prefix}setimg*:\n\n` +
          `• Reply/kirim foto dengan caption: *${prefix}setimg <kode>*\n` +
          `• Atau direct link: *${prefix}setimg <kode> <url_gambar>*`
        );
      }

      const parts = trimmedRest.split(/\s+/);
      const lastPart = parts[parts.length - 1];
      let directUrl = "";
      let targetKey = "";

      if (parts.length >= 2 && (lastPart.startsWith("http://") || lastPart.startsWith("https://"))) {
        directUrl = lastPart;
        const keyCandidate = parts.slice(0, -1).join(" ");
        targetKey = matchGroupCodePrefix(keyCandidate, jid) || keyCandidate.toLowerCase();
      } else {
        targetKey = matchGroupCodePrefix(trimmedRest, jid) || trimmedRest.toLowerCase();
      }

      if (!g.commands[targetKey]) {
        g.commands[targetKey] = { name: targetKey.toUpperCase(), content: "" };
      }

      if (directUrl) {
        deleteLocalImage(g.commands[targetKey].imageUrl);
        g.commands[targetKey].imageUrl = directUrl;
        saveData();
        return reply(`✅ Gambar untuk *${g.commands[targetKey].name}* berhasil diset via link!\n\n🔗 URL: ${directUrl}\nKetik *${targetKey}* untuk cek hasilnya.`);
      }

      const imgBuffer = await downloadImageBuffer(msg);
      if (!imgBuffer) {
        return reply(`⚠️ Silakan reply foto dengan caption *${prefix}setimg ${targetKey}* atau kirim link gambar.`);
      }

      try {
        deleteLocalImage(g.commands[targetKey].imageUrl);
        const localPath = saveLocalImage(imgBuffer, jid, targetKey);
        g.commands[targetKey].imageUrl = localPath;
        saveData();
        return reply(
          `✅ Gambar untuk *${g.commands[targetKey].name}* berhasil disimpan secara lokal!\n\n` +
          `📁 File: \`${localPath}\`\n` +
          `Ketik *${targetKey}* untuk melihat produk beserta gambarnya.`
        );
      } catch (err) {
        return reply(`❌ Gagal menyimpan gambar:\n_${err.message}_`);
      }
    }

    if (cmd === "delimg" || cmd === "hapusimg") {
      const key = matchGroupCodePrefix(rest, jid) || rest.trim().toLowerCase();
      if (g.commands[key]) {
        if (!g.commands[key].imageUrl) return reply(`Produk *${g.commands[key].name}* memang tidak memiliki gambar.`);
        deleteLocalImage(g.commands[key].imageUrl);
        delete g.commands[key].imageUrl;
        saveData();
        return reply(`🗑️ Gambar pada produk *${g.commands[key].name}* berhasil dihapus.`);
      }
      return reply(`Produk *${rest.trim()}* tidak ditemukan.`);
    }

    // ─── OPERASIONAL BUKA/TUTUP & SCHEDULE (PER-GRUP) ───────────────────────
    if (cmd === "close" || cmd === "tutup") {
      try {
        await sock.groupSettingUpdate(jid, "announcement");
        return reply(buildClose(jid, rest));
      } catch (e) {
        return reply(`❌ Gagal menutup grup: Pastikan bot sudah dijadikan admin grup ini!`);
      }
    }

    if (cmd === "open" || cmd === "buka") {
      try {
        await sock.groupSettingUpdate(jid, "not_announcement");
        return reply(buildOpen(jid, rest));
      } catch (e) {
        return reply(`❌ Gagal membuka grup: Pastikan bot sudah dijadikan admin grup ini!`);
      }
    }

    if (cmd === "autoclose") {
      const val = rest.trim();
      if (!val) {
        const cur = getGroupSchedule(jid).close || "Nonaktif";
        return reply(`Format: *${prefix}autoclose <HH:MM>* atau *${prefix}autoclose off*\nJadwal saat ini: *${cur}*`);
      }
      if (val.toLowerCase() === "off") {
        setGroupSchedule(jid, "close", "off");
        return reply(`✅ Auto-close grup ini dimatikan.`);
      }
      if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) {
        return reply(`⚠️ Format jam salah! Gunakan format 24 jam *HH:MM* (contoh: 22:00).`);
      }
      setGroupSchedule(jid, "close", val);
      return reply(`✅ Jadwal *Auto-Close* grup ini diset ke jam *${val}* WIB.`);
    }

    if (cmd === "autoopen") {
      const val = rest.trim();
      if (!val) {
        const cur = getGroupSchedule(jid).open || "Nonaktif";
        return reply(`Format: *${prefix}autoopen <HH:MM>* atau *${prefix}autoopen off*\nJadwal saat ini: *${cur}*`);
      }
      if (val.toLowerCase() === "off") {
        setGroupSchedule(jid, "open", "off");
        return reply(`✅ Auto-open grup ini dimatikan.`);
      }
      if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(val)) {
        return reply(`⚠️ Format jam salah! Gunakan format 24 jam *HH:MM* (contoh: 06:00).`);
      }
      setGroupSchedule(jid, "open", val);
      return reply(`✅ Jadwal *Auto-Open* grup ini diset ke jam *${val}* WIB.`);
    }

    if (cmd === "schedule" || cmd === "cekschedule") {
      const sched = getGroupSchedule(jid);
      const isSchedOn = getGroupToggle(jid, "autoSchedule", true);
      return reply(
        `╭────────────୨ৎ────────────╮\n` +
        `𐙚 𝗝𝗔𝗗𝗪𝗔𝗟 𝗕𝗨𝗞𝗔 & 𝗧𝗨𝗧𝗨𝗣 𐙚\n` +
        `╰────────────୨ৎ────────────╯\n\n` +
        `Status Auto-Schedule : *${isSchedOn ? "✅ AKTIF" : "❌ NONAKTIF"}*\n` +
        `🔓 *Auto-Open*       : ${sched.open || "Nonaktif"}\n` +
        `🔒 *Auto-Close*      : ${sched.close || "Nonaktif"}\n\n` +
        `Ubah jadwal: *${prefix}autoopen 06:00* | *${prefix}autoclose 22:00*`
      );
    }

    // ─── TOGGLE FITUR (PER-GRUP) ────────────────────────────────────────────
    if (cmd === "welcome") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "welcome", true);
        return reply(`✅ Fitur *Welcome Message* grup ini diaktifkan! (ON)`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "welcome", false);
        return reply(`❌ Fitur *Welcome Message* grup ini dinonaktifkan! (OFF)`);
      }
      const st = getGroupToggle(jid, "welcome", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}welcome on* atau *${prefix}welcome off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "out" || cmd === "leave") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "leave", true);
        return reply(`✅ Fitur *Out / Leave Message* grup ini diaktifkan! (ON)`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "leave", false);
        return reply(`❌ Fitur *Out / Leave Message* grup ini dinonaktifkan! (OFF)`);
      }
      const st = getGroupToggle(jid, "leave", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}${cmd} on* atau *${prefix}${cmd} off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "autogreet" || cmd === "greet") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "autoGreet", true);
        return reply(`✅ Fitur *Auto Sapaan* grup ini diaktifkan! (ON)`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "autoGreet", false);
        return reply(`❌ Fitur *Auto Sapaan* grup ini dinonaktifkan! (OFF)`);
      }
      const st = getGroupToggle(jid, "autoGreet", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}${cmd} on* atau *${prefix}${cmd} off*\nStatus saat ini: *${st}*`);
    }

    if (cmd === "autoschedule") {
      const opt = rest.trim().toLowerCase();
      if (opt === "on" || opt === "enable" || opt === "1") {
        setGroupToggle(jid, "autoSchedule", true);
        return reply(`✅ Fitur *Auto Schedule Buka/Tutup* grup ini diaktifkan! (ON)`);
      }
      if (opt === "off" || opt === "disable" || opt === "0") {
        setGroupToggle(jid, "autoSchedule", false);
        return reply(`❌ Fitur *Auto Schedule Buka/Tutup* grup ini dinonaktifkan! (OFF)`);
      }
      const st = getGroupToggle(jid, "autoSchedule", true) ? "ON" : "OFF";
      return reply(`Format: *${prefix}autoschedule on* atau *${prefix}autoschedule off*\nStatus saat ini: *${st}*`);
    }

    // ─── STATUS PESANAN (.PROSES & .DONE) ───────────────────────────────────
    if (cmd === "proses") return reply(buildProses(jid));
    if (cmd === "done") return reply(buildDone(jid));

    if (cmd === "setproses") {
      if (!rest.trim()) return reply(`Format: *${prefix}setproses <isi pesan>*`);
      g.prosesText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan proses grup ini berhasil diubah!\n\nPreview:\n\n${buildProses(jid)}`);
    }

    if (cmd === "setdone") {
      if (!rest.trim()) return reply(`Format: *${prefix}setdone <isi pesan>*`);
      g.doneText = rest.trimEnd();
      saveData();
      return reply(`✅ Pesan done grup ini berhasil diubah!\n\nPreview:\n\n${buildDone(jid)}`);
    }

    // ─── BROADCAST DI DALAM GRUP SENDIRI (ADMIN GRUP) ───────────────────────
    if (cmd === "broadcast" || cmd === "bc") {
      if (!jid.endsWith("@g.us")) return reply("Broadcast hanya bisa dijalankan di dalam grup.");
      if (!rest.trim()) return reply(`Format: *${prefix}broadcast <pesan>*`);

      const BROADCAST_COOLDOWN_MS = 60 * 60 * 1000; // 1 jam cooldown anti-spam WA
      if (!isSuper && g.lastBroadcastAt) {
        const elapsed = Date.now() - g.lastBroadcastAt;
        if (elapsed < BROADCAST_COOLDOWN_MS) {
          const sisaMenit = Math.ceil((BROADCAST_COOLDOWN_MS - elapsed) / 60000);
          return reply(`⏳ Cooldown broadcast aktif! Untuk mencegah nomor bot terkena banned WhatsApp, tunggu *${sisaMenit} menit* lagi sebelum broadcast berikutnya.`);
        }
      }

      try {
        const md      = await sock.groupMetadata(jid);
        const members = md.participants.map((p) => p.id);
        const storeName = g.storeName || "Avez Store";
        const pesan   = `📢 *Broadcast ${storeName}*\n\n${rest.trim()}\n\n_— Admin ${storeName}_`;
        await humanSendMessage(sock, jid, { text: pesan, mentions: members });
        g.lastBroadcastAt = Date.now();
        saveData();
        return reply(`✅ Broadcast terkirim ke ${members.length} member grup.`);
      } catch (e) {
        return reply("❌ Gagal broadcast: " + e.message);
      }
    }

    return reply(`Perintah tidak dikenal. Ketik *${prefix}help*`);
  }

  // =========================================================================
  // 4. "LIST" : KATALOG PRODUK (MEMBER & ADMIN)
  // =========================================================================
  if (lower === "list") {
    if (jid.endsWith("@g.us") && !isSuper) {
      const groupLic = isGroupActive(jid);
      if (!groupLic.active) {
        if (groupLic.status === "UNACTIVATED") return reply(buildUnactivatedNotice());
        if (groupLic.status === "EXPIRED") return reply(buildExpiredNotice(groupLic.expiredAt));
      }
    }

    const { date, time } = nowParts();
    const listText = buildList(date, time, sender, jid);
    return reply(listText, { mentions: [sender] });
  }

  // =========================================================================
  // 5. NAMA PRODUK / PAYMENT (MISAL: NETFLIX, PAY)
  // =========================================================================
  const key = matchGroupCodePrefix(text, jid);
  if (key && lower === key) {
    if (jid.endsWith("@g.us") && !isSuper) {
      const groupLic = isGroupActive(jid);
      if (!groupLic.active) {
        if (groupLic.status === "UNACTIVATED") return reply(buildUnactivatedNotice());
        if (groupLic.status === "EXPIRED") return reply(buildExpiredNotice(groupLic.expiredAt));
      }
    }

    ensureGroupData(jid);
    const groupCmds = getGroupCommands(jid);
    const c = groupCmds[key];
    if (!c) return;

    const productText = c.content && c.content.trim()
      ? buildProduct(c.name, c.content, jid)
      : `📦 *${c.name}* belum ada isinya. Coming soon ya! 🩰`;

    if (c.imageUrl && c.imageUrl.trim()) {
      const imgRef = c.imageUrl.trim();
      const localImgPath = resolveLocalImage(imgRef);
      try {
        if (localImgPath) {
          return await humanSendMessage(sock, jid, {
            image: fs.readFileSync(localImgPath),
            caption: productText,
          });
        }
        if (imgRef.startsWith("http://") || imgRef.startsWith("https://")) {
          return await humanSendMessage(sock, jid, {
            image: { url: imgRef },
            caption: productText,
          });
        }
        return reply(productText + `\n\n_(File gambar tidak ditemukan: ${imgRef})_`);
      } catch (err) {
        console.log(`⚠️ Gagal kirim gambar untuk ${c.name}:`, err.message);
        return reply(productText + `\n\n_(Gambar: ${imgRef})_`);
      }
    }

    return reply(productText);
  }

  // =========================================================================
  // 6. AUTO-GREET SAPAAN MEMBER (JIKA AKTIF)
  // =========================================================================
  const GREET_WORDS = new Set(["halo", "hallo", "hai", "hi", "p", "pagi", "siang", "sore", "malam", "assalamualaikum", "assalamu'alaikum"]);
  if (GREET_WORDS.has(lower)) {
    if (jid.endsWith("@g.us")) {
      const groupLic = isGroupActive(jid);
      if (!groupLic.active) return;
      const autoGreetOn = getGroupToggle(jid, "autoGreet", CONFIG.autoGreet ?? true);
      if (!autoGreetOn) return;
    } else if (!(data.toggles?.autoGreet ?? CONFIG.autoGreet ?? true)) {
      return;
    }

    ensureGroupData(jid);
    const storeName = data.groups?.[jid]?.storeName || data.storeName || "AEZ STORE";
    const sNum = digits(sender);
    return reply(
      `Haiii @${sNum}! 👋✨\nSelamat datang di *${storeName}*.\nKetik *list* untuk melihat daftar produk & harga ya! 🛍️`,
      { mentions: [sender] }
    );
  }
}

module.exports = {
  handleMessage,
};
