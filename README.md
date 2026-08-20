# ⚡ Zippy Store — WhatsApp Bot

Bot katalog produk WhatsApp berbasis Baileys.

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
- Salin folder `zippy-bot` ke HP kamu
- Di Termux, akses folder tersebut

**Opsi B — Buat folder manual di Termux:**
```bash
mkdir -p ~/zippy-bot
cd ~/zippy-bot
```
Lalu copy semua file (`bot.js`, `package.json`, `settings.json`) ke folder ini.

Kalau pakai file manager HP, folder Termux ada di:
`/data/data/com.termux/files/home/zippy-bot/`

Atau aktifkan akses storage dulu:
```bash
termux-setup-storage
```
Nanti bisa akses dari `/sdcard/`

---

### Langkah 4 — Install library Node.js

```bash
cd ~/zippy-bot
npm install
```

Tunggu sampai selesai (butuh beberapa menit pertama kali).

---

### Langkah 5 — Edit settings.json

```bash
nano settings.json
```

Ganti bagian ini:
```json
"botNumber": "0877XXXXXXXX",
"ownerNumbers": ["0877XXXXXXXX"]
```
Isi dengan **nomor HP yang akan dipakai sebagai bot** (yang akan scan QR).

Simpan: tekan `Ctrl+X` → `Y` → `Enter`

---

### Langkah 6 — Jalankan bot!

```bash
node bot.js
```

Akan muncul QR code di terminal. **Scan QR ini menggunakan WhatsApp nomor bot** (bukan nomor kamu sendiri, tapi nomor yang kamu set di `botNumber`).

Caranya:
1. Buka WA nomor bot
2. Ketuk ⋮ (titik tiga) → Perangkat Tertaut → Tautkan Perangkat
3. Scan QR di Termux

Kalau berhasil muncul: `✅ ZIPPY STORE BOT TERHUBUNG!`

---

## 🔁 Biar Bot Tetap Jalan (Background)

Install `screen` supaya bot tetap jalan walau Termux ditutup:

```bash
pkg install screen -y
```

Jalankan bot dalam screen:
```bash
screen -S zippy
cd ~/zippy-bot
node bot.js
```

Untuk minimize screen (bot tetap jalan): tekan `Ctrl+A` lalu `D`

Untuk balik lagi ke bot:
```bash
screen -r zippy
```

---

## 📋 Perintah Bot

### Untuk Member
| Ketik | Fungsi |
|-------|--------|
| `list` | Lihat semua produk |
| `netflix` | Lihat isi produk "netflix" |
| `halo` / `hai` | Bot balas sapaan |

### Untuk Admin Grup
| Perintah | Fungsi |
|----------|--------|
| `.add command netflix` | Buat produk baru |
| `.add isi netflix NETFLIX\n7 hari: 18rb` | Isi/update produk |
| `.edit netflix isi baru...` | Edit isi produk |
| `.del netflix` | Hapus produk |
| `.rename netflix nflx` | Ganti nama/kode |
| `.cmds` | Lihat semua produk (incl. kosong) |
| `.broadcast pesan` | Broadcast ke member (owner only) |
| `.ping` | Cek status bot |
| `.help` | Bantuan |

---

## 🔧 Troubleshooting

**Error: `settings.json tidak ditemukan`**
→ Pastikan file `settings.json` ada di folder yang sama dengan `bot.js`

**QR tidak muncul / bot tidak konek**
→ Hapus folder `auth` lalu jalankan ulang:
```bash
rm -rf auth
node bot.js
```

**Bot tiba-tiba mati**
→ Jalankan ulang dengan `node bot.js`
→ Gunakan `screen` agar tidak mati saat Termux di-minimize

**`pkg install` gagal**
→ Coba:
```bash
pkg update -y
termux-change-repo
```
Pilih mirror yang paling dekat (misal Cloudflare atau Indonesia)

**npm install sangat lambat**
→ Normal di HP. Tunggu saja, biasanya 5-10 menit pertama kali.

---

## 📂 Struktur File

```
zippy-bot/
├── bot.js          ← kode utama bot
├── settings.json   ← konfigurasi (nomor HP, prefix, dll)
├── package.json    ← daftar library
├── data.json       ← data produk (dibuat otomatis)
└── auth/           ← session WhatsApp (dibuat otomatis)
```

---

⚡ _Zippy Store — Fast & Trusted_
