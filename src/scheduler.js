const { CONFIG } = require("./config");
const { data, getGroupToggle, getGroupSchedule } = require("./data");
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

      const groupJids = Object.keys(data.groups || {});
      for (const groupJid of groupJids) {
        if (!groupJid.endsWith("@g.us")) continue;

        const scheduleOn = getGroupToggle(groupJid, "autoSchedule", true);
        if (!scheduleOn) continue;

        const sched = getGroupSchedule(groupJid);
        if (!sched) continue;

        // Auto Close Check
        if (sched.close && sched.close !== "off" && sched.close === currentHM) {
          console.log(`⏰ [Auto-Close] Menutup grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "announcement");
            await sock.sendMessage(groupJid, { text: buildClose("Jadwal Tutup Otomatis") });
          } catch (err) {
            console.log(`⚠️ Gagal auto-close grup ${groupJid}:`, err.message);
          }
        }

        // Auto Open Check
        if (sched.open && sched.open !== "off" && sched.open === currentHM) {
          console.log(`⏰ [Auto-Open] Membuka grup ${groupJid} pada jam ${currentHM}`);
          try {
            await sock.groupSettingUpdate(groupJid, "not_announcement");
            await sock.sendMessage(groupJid, { text: buildOpen("Jadwal Buka Otomatis") });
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
