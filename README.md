# ⚡ AVEZ STORE — WhatsApp Multi-Tenant Store Bot (SaaS)

Bot WhatsApp katalog & manajemen toko online multi-tenant berbasis Baileys. Dirancang agar 1 nomor bot dapat disewakan ke berbagai grup WhatsApp toko klien dengan sistem lisensi voucher, proteksi masa aktif, watermark, maintenance global, dan scraper kontak member ke Google Spreadsheet.

---

## 📱 CARA INSTALL DI TERMUX / SERVER

### 1. Update & Install Dependencies
```bash
pkg update -y && pkg upgrade -y
pkg install nodejs-lts git -y
```

### 2. Install Library
```bash
cd aez-wabot
npm install
```

### 3. Konfigurasi `settings.json`
```json
{
  "botNumber": "087758142082",
  "ownerNumbers": ["082246703900"],
  "timezone": "Asia/Jakarta",
  "prefix": ".",
  "autoGreet": true,
  "sheetUrl": "https://script.google.com/macros/s/AKfycbzqLCXTkmnvJcNHrj1Q01XJtktzf3JkSu1Xr8jJUluJC0BJ_ptVfIMa-n6PVHE02_zYqA/exec",
  "gistToken": "",
  "gistId": "37d11e3c1ebea79a42908b8fd14717c8"
}
```

### 4. Jalankan Bot
```bash
node bot.js
```
Scan QR code yang muncul di terminal menggunakan WhatsApp nomor bot.

---

## 📊 Integrasi Google Spreadsheet (Apps Script)

Bot ini otomatis mencatat setiap orderan transaksi dan ekspor kontak member promosi ke Google Spreadsheet via Webhook Google Apps Script.

### Skrip Google Apps Script Multi-Fungsi (Transaksi & Scraper Kontak):
Buka Google Spreadsheet Anda -> klik menu **Ekstensi (Extensions)** -> **Apps Script**, lalu paste kode berikut:

```javascript
function doPost(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var data = JSON.parse(e.postData.contents);
    
    // 1. Database Scrape Kontak Promosi
    if (data.type === "contacts" && data.contacts) {
      var sheetContacts = ss.getSheetByName("Kontak Promosi");
      if (!sheetContacts) {
        sheetContacts = ss.insertSheet("Kontak Promosi");
        sheetContacts.appendRow(["No", "Nomor WhatsApp", "Role", "Nama Grup", "ID Grup", "Tanggal Diambil"]);
      }
      var rows = [];
      for (var i = 0; i < data.contacts.length; i++) {
        var c = data.contacts[i];
        rows.push([sheetContacts.getLastRow() + i, "'" + c.phone, c.role, c.groupName, c.groupJid, c.date]);
      }
      if (rows.length > 0) {
        sheetContacts.getRange(sheetContacts.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      }
      return ContentService.createTextOutput(JSON.stringify({ status: "success", count: rows.length }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 2. Pencatatan Transaksi Reseller
    var sheetTrx = ss.getSheetByName("Transaksi");
    if (!sheetTrx) {
      sheetTrx = ss.getActiveSheet();
    }
    sheetTrx.appendRow([
      data.date,
      data.time,
      data.item,
      data.modal,
      data.jual,
      data.profit,
      data.admin,
      data.storeName || ""
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

*Klik **Deploy** -> **New Deployment** -> Pilih type **Web App** -> Execute as: **Me** -> Who has access: **Anyone** -> Copy URL.*

---

## 📋 Daftar Perintah Lengkap (3 Tier)

### 👑 1. SuperAdmin (Owner Bot Only)
| Perintah | Fungsi | Contoh |
|----------|--------|--------|
| `.gencode free <1-365 \| lifetime>` | Buat kode aktivasi Free (dengan watermark) | `.gencode free 7` atau `.gencode free lifetime` |
| `.gencode prem <1-365 \| lifetime>` | Buat kode aktivasi Premium (tanpa watermark) | `.gencode prem 30` atau `.gencode prem lifetime` |
| `.listcode` | Melihat daftar semua kode voucher lisensi | `.listcode` |
| `.maintenance on <pesan>` | Aktifkan mode maintenance & broadcast ke semua grup | `.maintenance on Update server 10 menit` |
| `.maintenance off` | Matikan maintenance & siarkan bahwa bot kembali online | `.maintenance off` |
| `.bcall <pesan>` | Broadcast pesan pengumuman owner ke seluruh grup | `.bcall Ada promo bot sewa diskon 50%!` |
| `.scrapecontacts` | Ambil semua nomor WA member di semua grup ke Spreadsheet | `.scrapecontacts` |
| `.listgrup` | Melihat seluruh grup yang dimasuki bot & status lisensinya | `.listgrup` |

---

### 🛡️ 2. Admin Grup (Pemilik Toko Klien)
*Semua perintah di bawah berlaku khusus untuk grup toko yang bersangkutan.*

| Perintah | Fungsi |
|----------|--------|
| `.redeem <kode>` | Mengaktifkan sewa bot di grup menggunakan kode voucher |
| `.status` / `.settings` | Menampilkan dashboard status sewa, sisa hari, dan switch fitur |
| `.add namastore <nama>` | Mengubah nama toko grup ini |
| `.setheader <teks>` | Mengubah judul header pada menu `list` grup ini |
| `.add command <nama>` | Membuat produk baru di grup ini |
| `.editlist <kode> <isi>` | Mengisi / mengedit pricelist produk |
| `.setimg <kode>` | Pasang gambar/QRIS (reply foto atau direct link URL) |
| `.delimg <kode>` | Hapus gambar dari produk |
| `.del <kode>` / `.rename <kode> <nama baru>` | Hapus / ganti nama kode produk |
| `.cmds` | Melihat seluruh produk toko grup ini |
| `.catat <modal> <jual> <produk>` | Catat orderan & laba (misal: `.catat 8k 10k netflix 1b`) |
| `.rekap` / `.rekap mingguan` | Rekap omset & laba toko hari ini / 7 hari |
| `.open` / `.close` | Buka / tutup izin kirim pesan grup secara manual |
| `.autoopen 06:00` / `.autoclose 22:00` | Set jam buka/tutup grup otomatis |
| `.schedule` | Cek status jadwal buka/tutup grup |
| `.welcome on/off` • `.out on/off` | Saklar sambutan member masuk & ucapan keluar |
| `.autogreet on/off` • `.autoschedule on/off` | Saklar auto sapaan & jadwal |
| `.proses` & `.done` | Notifikasi status pesanan pelanggan |
| `.broadcast <pesan>` | Broadcast tag all member di dalam grup sendiri |

---

### 🛍️ 3. Member (Customer Toko)
| Ketik | Fungsi |
|-------|--------|
| `list` | Melihat katalog produk toko |
| `<nama produk>` | Melihat detail produk (contoh: `netflix`, `pay zippy`) beserta gambar |
| `halo` / `hai` / `p` | Sapaan otomatis dari bot |

---

## 🏷️ Aturan Watermark
* **Paket FREE**: Menampilkan watermark di footer katalog & produk:
  ```
  ⚡ Powered by AEZ Store Bot • Sewa bot hubungi 082246703900
  ```
* **Paket PREMIUM**: Bersih tanpa watermark promosi bot.

---

## 📂 Struktur Modular

```
aez-wabot/
├── src/
│   ├── config.js              ← Loader settings & environment
│   ├── data.js                ← Multi-tenant data, lisensi, aktivasi & Gist sync
│   ├── scheduler.js           ← Background timer auto open/close & maintenance check
│   ├── utils/
│   │   ├── helpers.js         ← Scraper kontak, currency parser, spreadsheet & cloud upload
│   │   └── templates.js       ← Template pesan, struk lisensi, watermark & rekap
│   └── handlers/
│       ├── messageHandler.js  ← Router 3 Tier (SuperAdmin, Admin Toko, Member)
│       └── groupHandler.js    ← Event member join/leave dengan lisensi filter
├── bot.js                     ← Main entry point bot
├── settings.json              ← Konfigurasi nomor bot, owner, & sheetUrl
├── package.json
└── README.md
```

---

⚡ _AVEZ STORE — Fast, Safe & Trusted_
