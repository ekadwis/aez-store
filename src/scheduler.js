const { CONFIG } = require("./config");
const { data, saveData, getGroupToggle, getGroupSchedule, isGroupActive } = require("./data");
const { nowParts, humanSendMessage } = require("./utils/helpers");
const { buildOpen, buildClose, buildLicenseReminder } = require("./utils/templates");

let lastTriggerMinute = "";
let schedulerTimer = null;

function startScheduler(sock) {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }

  schedulerTimer = setInterval(async () => {
    try {
      if (!sock || !sock.user) return;

      const f = new Intl.DateTimeFormat("en-GB", {
        timeZone: CONFIG.timezone || "Asia/Jakarta", hour12: false,
        hour: "2-digit", minute: "2-digit",
      }).formatToParts(new Date());
      const get = (t) => f.find((p) => p.type === t)?.value || "00";
      const currentHM = `${get("hour")}:${get("minute")}`;

      if (currentHM === lastTriggerMinute) return;
      lastTriggerMinute = currentHM;

      // Jangan jalankan scheduler jika sedang mode maintenance global
      if (data.maintenance?.active) return;

      const { dateIso } = nowParts();
      const groupJids = Object.keys(data.groups || {});
      for (const groupJid of groupJids) {
        if (!groupJid.endsWith("@g.us")) continue;

        const g = data.groups[groupJid];
        const lic = isGroupActive(groupJid);

        // Pengingat lisensi harian (H-3, H-1, dan harian saat EXPIRED) setelah jam 08:00
        if (currentHM >= "08:00" && g?.license && !g.license.isLifetime && g.lastLicenseNoticeDate !== dateIso) {
          let noticeType = null;
          if (!lic.active && lic.status === "EXPIRED") {
            noticeType = "EXPIRED";
          } else if (lic.active && lic.expiredAt) {
            const daysLeft = Math.ceil((lic.expiredAt - Date.now()) / (1000 * 60 * 60 * 24));
            if (daysLeft === 3) noticeType = "H3";
            else if (daysLeft === 1) noticeType = "H1";
          }

          if (noticeType) {
            try {
              await humanSendMessage(sock, groupJid, { text: buildLicenseReminder(noticeType, lic.expiredAt) }, { isBroadcast: true });
              g.lastLicenseNoticeDate = dateIso;
              saveData();
              console.log(`🔔 [License-${noticeType}] Pengingat dikirim ke ${groupJid}`);
            } catch (err) {
              console.log(`⚠️ Gagal kirim pengingat lisensi ke ${groupJid}:`, err.message);
            }
          }
        }

        // Cek status lisensi grup untuk auto open/close
        if (!lic.active) continue;

        const scheduleOn = getGroupToggle(groupJid, "autoSchedule", true);
        if (!scheduleOn) continue;

        const sched = getGroupSchedule(groupJid);
        if (!sched) continue;

        // Auto Close Check
        if (sched.close && sched.close !== "off" && sched.close === currentHM) {
          console.log(`⏰ [Auto-Close] Menutup grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "announcement");
            await humanSendMessage(sock, groupJid, { text: buildClose(groupJid, "Jadwal Tutup Otomatis") }, { isBroadcast: true });
          } catch (err) {
            console.log(`⚠️ Gagal auto-close grup ${groupJid}:`, err.message);
          }
        }

        // Auto Open Check
        if (sched.open && sched.open !== "off" && sched.open === currentHM) {
          console.log(`⏰ [Auto-Open] Membuka grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "not_announcement");
            await humanSendMessage(sock, groupJid, { text: buildOpen(groupJid, "Jadwal Buka Otomatis") }, { isBroadcast: true });
          } catch (err) {
            console.log(`⚠️ Gagal auto-open grup ${groupJid}:`, err.message);
          }
        }
      }
    } catch (e) {
      console.log("⚠️ Scheduler error:", e.message);
    }
  }, 25000);
}

module.exports = {
  startScheduler,
};
