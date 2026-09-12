const { CONFIG } = require("./config");
const { data, getGroupToggle, getGroupSchedule, isGroupActive } = require("./data");
const { buildOpen, buildClose } = require("./utils/templates");

let lastTriggerMinute = "";

function startScheduler(sock) {
  setInterval(async () => {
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

      const groupJids = Object.keys(data.groups || {});
      for (const groupJid of groupJids) {
        if (!groupJid.endsWith("@g.us")) continue;

        // Cek status lisensi grup
        const lic = isGroupActive(groupJid);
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
            await sock.sendMessage(groupJid, { text: buildClose(groupJid, "Jadwal Tutup Otomatis") });
          } catch (err) {
            console.log(`⚠️ Gagal auto-close grup ${groupJid}:`, err.message);
          }
        }

        // Auto Open Check
        if (sched.open && sched.open !== "off" && sched.open === currentHM) {
          console.log(`⏰ [Auto-Open] Membuka grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "not_announcement");
            await sock.sendMessage(groupJid, { text: buildOpen(groupJid, "Jadwal Buka Otomatis") });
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
