# ⚡ AVEZ STORE — WhatsApp Catalog & Management Bot

Bot katalog produk WhatsApp berbasis Baileys dengan manajemen grup, switch fitur ON/OFF, buka/tutup grup otomatis, dan custom template pesan.

---

## 📱 CARA INSTALL DI TERMUX (HP Android)

### Langkah 1 — Install Termux
Download **Termux** dari F-Droid (bukan Play Store, versi Play Store sudah outdated):
👉 https://f-droid.org/packages/com.termux/

---

### Langkah 2 — Update & Install dependencies Termux

Buka Termux, ketik satu per satu:

```bash
pkg update -y && pkg upgrade -y
```

```bash
pkg install nodejs-lts git -y
```

Cek Node.js sudah terpasang:
```bash
node -v
```
Harus muncul versi 18 ke atas, misal: `v20.x.x`

---

### Langkah 3 — Salin file bot ke HP

**Opsi A — Upload lewat Airdrop/sharing file:**
- Salin folder `aez-wabot` ke HP kamu
- Di Termux, akses folder tersebut

**Opsi B — Buat folder manual di Termux:**
```bash
mkdir -p ~/aez-wabot
cd ~/aez-wabot
```
Lalu copy semua file (`bot.js`, `package.json`, `settings.json`, `data.json`) ke folder ini.

---

### Langkah 4 — Install library Node.js

```bash
cd ~/aez-wabot
npm install
```

Tunggu sampai selesai.

---

### Langkah 5 — Edit settings.json

```bash
nano settings.json
```

Ganti bagian ini:
```json
"botNumber": "0877XXXXXXXX",
"ownerNumbers": ["0822XXXXXXXX"]
```
Isi dengan **nomor HP yang akan dipakai sebagai bot** (yang akan scan QR) dan **nomor owner**.

Simpan: tekan `Ctrl+X` → `Y` → `Enter`

---

### Langkah 6 — Jalankan bot!

```bash
node bot.js
```

Akan muncul QR code di terminal. **Scan QR ini menggunakan WhatsApp nomor bot**.

Caranya:
1. Buka WA nomor bot
2. Ketuk ⋮ (titik tiga) → Perangkat Tertaut → Tautkan Perangkat
3. Scan QR di Termux

Kalau berhasil muncul: `✅ AVEZ STORE BOT TERHUBUNG!`

---

## 🔁 Biar Bot Tetap Jalan (Background)

Install `screen` supaya bot tetap jalan walau Termux ditutup:

```bash
pkg install screen -y
```

Jalankan bot dalam screen:
```bash
screen -S avezbot
cd ~/aez-wabot
node bot.js
```

Untuk minimize screen (bot tetap jalan): tekan `Ctrl+A` lalu `D`

Untuk kembali ke bot:
```bash
screen -r avezbot
```

---

## 📋 Daftar Perintah Lengkap

### 🛍️ Untuk Member
| Ketik | Fungsi |
|-------|--------|
| `list` | Melihat katalog produk lengkap |
| `<nama produk>` | Melihat detail/isi produk (contoh: `netflix`, `capcut`) |
| `halo` / `hai` / `p` | Sapaan otomatis dari bot |

---

### ⚙️ Setting Status & Switch Toggle (Admin Only)
| Perintah | Fungsi |
|----------|--------|
| `.status` / `.settings` | Menampilkan dashboard status ON/OFF semua fitur & jadwal |
| `.welcome on / off` | Mengaktifkan / mematikan sambutan member baru masuk |
| `.out on / off` | Mengaktifkan / mematikan pesan perpisahan saat member keluar |
| `.autogreet on / off` | Mengaktifkan / mematikan respon sapaan otomatis (halo/hai) |
| `.autoschedule on / off` | Mengaktifkan / mematikan jadwal buka/tutup grup otomatis |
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

### 💬 Welcome & Out/Leave Message
| Perintah | Fungsi |
|----------|--------|
| `.setwelcome <pesan>` | Kustomisasi template sambutan member baru |
| `.resetwelcome` / `.welcometest` | Reset sambutan ke default / uji coba preview |
| `.setout <pesan>` | Kustomisasi template ucapan member keluar grup |
| `.resetout` / `.outtest` | Reset pesan keluar ke default / uji coba preview |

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

## 📂 Struktur File

```
aez-wabot/
├── bot.js          ← kode utama bot & scheduler
├── settings.json   ← konfigurasi (nomor HP, prefix, token Gist)
├── package.json    ← daftar library
├── data.json       ← database lokal (produk, template teks, setting toggle & jadwal)
└── auth/           ← sesi login WhatsApp (dibuat otomatis)
```

---

⚡ _AVEZ STORE — Fast, Safe & Trusted_
