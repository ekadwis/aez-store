# ⚡ AVEZ STORE — WhatsApp Catalog & Management Bot

Bot katalog produk WhatsApp berbasis Baileys dengan arsitektur modular, manajemen grup, switch fitur ON/OFF, buka/tutup grup otomatis, dukungan gambar produk & QRIS payment (Cloud Hosting / URL), auto-reply chat pribadi (DM), serta **pencatatan transaksi reseller & integrasi Google Spreadsheet**.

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

Bot ini otomatis mencatat setiap orderan ke Google Spreadsheet secara real-time via Google Apps Script Web App.

### Kode Google Apps Script (Untuk Spreadsheet):
Buka Google Spreadsheet Anda -> klik menu **Ekstensi (Extensions)** -> **Apps Script**, lalu paste kode berikut:

```javascript
function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var data = JSON.parse(e.postData.contents);
    
    // Format baris: Tanggal, Jam, Produk, Modal, Jual, Keuntungan (Profit), Admin
    sheet.appendRow([
      data.date,
      data.time,
      data.item,
      data.modal,
      data.jual,
      data.profit,
      data.admin
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

*Klik **Deploy** -> **New Deployment** -> Pilih type **Web App** -> Execute as: **Me** -> Who has access: **Anyone** -> Copy Web App URL dan masukkan ke `sheetUrl` di `settings.json`.*

---

## 📋 Daftar Perintah Lengkap

### 📊 Rekap & Transaksi Reseller
| Perintah | Fungsi | Contoh |
|----------|--------|--------|
| `.catat <modal> <jual> <produk>` | Mencatat orderan, menghitung laba, dan sync ke Spreadsheet | `.catat 8k 10k netflix 1b` |
| `.rekap` | Menampilkan rekapitulasi laba & orderan hari ini | `.rekap` |
| `.rekap mingguan` | Menampilkan rekapitulasi 7 hari terakhir | `.rekap mingguan` |
| `.rekap bulanan` | Menampilkan rekapitulasi bulan ini | `.rekap bulanan` |
| `.rekap all` | Menampilkan seluruh transaksi yang tercatat | `.rekap all` |

---

### 🛍️ Untuk Member
| Ketik | Fungsi |
|-------|--------|
| `list` | Melihat katalog produk lengkap (termasuk ikon 🖼️ jika ber-gambar) |
| `<nama produk>` | Melihat detail produk (contoh: `netflix`, `pay zippy`) beserta gambar jika ada |
| `halo` / `hai` / `p` | Sapaan otomatis dari bot |

---

### 🖼️ Gambar Produk & Payment (QRIS / Poster)
| Perintah | Fungsi |
|----------|--------|
| `.setimg <kode>` (reply foto) | Mengunggah foto ke cloud hosting gratis & memasangnya ke produk |
| `.setimg <kode> <url>` | Memasang gambar ke produk menggunakan direct link gambar |
| `.delimg <kode>` | Menghapus gambar dari produk |

---

### ⚙️ Setting Status & Switch Toggle (Admin Only)
| Perintah | Fungsi |
|----------|--------|
| `.status` / `.settings` | Menampilkan dashboard status ON/OFF semua fitur & jadwal |
| `.welcome on / off` | Mengaktifkan / mematikan sambutan member baru masuk |
| `.out on / off` | Mengaktifkan / mematikan pesan perpisahan saat member keluar |
| `.autogreet on / off` | Mengaktifkan / mematikan respon sapaan otomatis (halo/hai) |
| `.autoschedule on / off` | Mengaktifkan / mematikan jadwal buka/tutup grup otomatis |
| `.dmreply on / off` | Mengaktifkan / mematikan balasan otomatis saat ada yang chat pribadi (DM) |
| `.ping` | Cek status & latency bot |
| `.help` | Menampilkan panduan command admin |

---

### 🚪 Buka & Tutup Grup (Manual & Terjadwal)
| Perintah | Fungsi |
|----------|--------|
| `.open` / `.buka` [catatan] | Membuka grup secara manual (semua member bisa kirim pesan) |
| `.close` / `.tutup` [alasan] | Menutup grup secara manual (hanya admin yang bisa kirim pesan) |
| `.autoopen <HH:MM / off>` | Mengatur jam grup dibuka otomatis (contoh: `.autoopen 06:00`) |
| `.autoclose <HH:MM / off>` | Mengatur jam grup ditutup otomatis (contoh: `.autoclose 22:00`) |
| `.schedule` | Cek jam jadwal buka/tutup grup saat ini |
| `.setopen <pesan>` | Mengubah template notifikasi saat grup dibuka |
| `.resetopen` / `.opentest` | Reset ke default / uji coba preview pesan buka |
| `.setclose <pesan>` | Mengubah template notifikasi saat grup ditutup |
| `.resetclose` / `.closetest` | Reset ke default / uji coba preview pesan tutup |

---

### 💬 Custom Template Pesan
| Perintah | Fungsi |
|----------|--------|
| `.setwelcome <pesan>` | Kustomisasi template sambutan member baru |
| `.resetwelcome` / `.welcometest` | Reset sambutan ke default / uji coba preview |
| `.setout <pesan>` | Kustomisasi template ucapan member keluar grup |
| `.resetout` / `.outtest` | Reset pesan keluar ke default / uji coba preview |
| `.setdm <pesan>` | Kustomisasi pesan auto-reply chat pribadi (DM) |
| `.resetdm` | Mengembalikan auto-reply DM ke default |

*Placeholder yang didukung:* `{member}`, `{store}`, `{date}`, `{time}`.

---

### 📦 Manajemen Katalog Produk
| Perintah | Fungsi |
|----------|--------|
| `.add command <nama>` | Membuat produk baru |
| `.editlist <kode> <isi>` | Mengisi / mengedit pricelist produk |
| `.del <kode>` / `.hapus <kode>` | Menghapus produk |
| `.rename <kode> <nama baru>` | Mengganti nama / kode produk |
| `.cmds` | Melihat seluruh produk & status kelengkapan isinya |
| `.setheader <teks>` | Mengubah judul header pada menu `list` |
| `.add namastore <nama>` | Mengubah nama toko |

---

### 📑 Status Pesanan & Broadcast
| Perintah | Fungsi |
|----------|--------|
| `.proses` | Mengirim pesan status pesanan sedang diproses |
| `.done` | Mengirim pesan status pesanan selesai |
| `.setproses <pesan>` / `.resetproses` | Kustomisasi / reset pesan proses |
| `.setdone <pesan>` / `.resetdone` | Kustomisasi / reset pesan done |
| `.broadcast <pesan>` | Mengirim pesan pengumuman dengan tag all member (owner only) |

---

## 📂 Struktur Modular

```
aez-wabot/
├── src/
│   ├── config.js              ← Loader settings & environment
│   ├── data.js                ← State data.json, transaksi, & Gist backup
│   ├── scheduler.js           ← Scheduler background auto open/close
│   ├── utils/
│   │   ├── helpers.js         ← Currency parser, spreadsheet sender, cloud upload
│   │   └── templates.js       ← Template pesan, struk transaksi, & rekap
│   └── handlers/
│       ├── messageHandler.js  ← Router pesan, command .catat, .rekap, dll.
│       └── groupHandler.js    ← Event member join & leave
├── bot.js                     ← Main entry point bot
├── settings.json              ← Konfigurasi bot, owner, & sheetUrl
├── package.json
└── README.md
```

---

⚡ _AVEZ STORE — Fast, Safe & Trusted_
