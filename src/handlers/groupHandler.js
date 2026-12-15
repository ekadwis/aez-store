const { ensureGroupData, getGroupToggle, isGroupActive } = require("../data");
const { digits, humanSendMessage } = require("../utils/helpers");
const { buildWelcome, buildLeave } = require("../utils/templates");

async function handleGroupParticipantsUpdate(sock, ev) {
  try {
    const groupJid = ev.id;
    ensureGroupData(groupJid);

    // Cek apakah grup sudah aktif (jika belum aktif, bot tidak kirim sambutan)
    const licStatus = isGroupActive(groupJid);
    if (!licStatus.active) return;

    // 1. Member Masuk (Welcome)
    if (ev.action === "add") {
      const isWelcomeOn = getGroupToggle(groupJid, "welcome", true);
      if (isWelcomeOn) {
        for (const memberJid of ev.participants) {
          const welcomeMsg = buildWelcome(memberJid, groupJid);
          await humanSendMessage(sock, groupJid, {
            text: welcomeMsg,
            mentions: [memberJid],
          });
          console.log(`👋 Welcome message sent to ${digits(memberJid)} in ${groupJid}`);
        }
      }
    }

    // 2. Member Keluar / Dikeluarkan (Leave/Out)
    if (ev.action === "remove") {
      const isLeaveOn = getGroupToggle(groupJid, "leave", true);
      if (isLeaveOn) {
        for (const memberJid of ev.participants) {
          const leaveMsg = buildLeave(memberJid, groupJid);
          await humanSendMessage(sock, groupJid, {
            text: leaveMsg,
            mentions: [memberJid],
          });
          console.log(`👋 Out/Leave message sent for ${digits(memberJid)} in ${groupJid}`);
        }
      }
    }
  } catch (e) {
    console.log("⚠️  Error update partisipan grup:", e.message);
  }
}

module.exports = {
  handleGroupParticipantsUpdate,
};
