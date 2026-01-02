# WebRTC Word Guessing Game

Game tebak kata 2 pemain real-time menggunakan WebRTC dan Go (Pion tidak digunakan di sisi client karena WebRTC sudah native di browser).

## Fitur

- ✅ 2 Player real-time menggunakan WebRTC
- ✅ Room system dengan kode unik
- ✅ Setiap pemain memasukkan 5 kata yang saling berhubungan
- ✅ Kata 2-5 harus dimulai dengan huruf pertama dari kata 1
- ✅ Real-time typing detection
- ✅ Otomatis tercentang ketika kata benar
- ✅ Giliran bergantian jika salah tebak
- ✅ Countdown 3 detik sebelum mulai
- ✅ Tampilan terpisah untuk kata sendiri dan kata lawan

## Cara Install

### Prerequisites
- Go 1.21 atau lebih baru
- Browser modern (Chrome, Firefox, Safari, Edge)

### Instalasi

1. Clone atau download project ini

2. Install dependencies Go:
```bash
go mod download
```

3. Jalankan server:
```bash
go run main.go
```

4. Buka browser dan akses:
```
http://localhost:8080
```

## Cara Bermain

### Setup
1. **Player 1:**
   - Masukkan nama
   - Biarkan kode room kosong (akan dibuat otomatis)
   - Klik "Gabung / Buat Room"
   - Bagikan kode room yang muncul ke Player 2

2. **Player 2:**
   - Masukkan nama
   - Masukkan kode room dari Player 1
   - Klik "Gabung / Buat Room"

### Memasukkan Kata
Setiap player harus memasukkan 5 kata:
- **Kata 1:** Kata untuk lawan tebak (diberikan sebagai hint)
- **Kata 2-5:** Kata yang harus dimulai dengan huruf pertama kata 1

Contoh:
```
Kata 1: Apel
Kata 2: Anggur
Kata 3: Alpukat
Kata 4: Aprikot
Kata 5: Arbei
```

### Gameplay
1. Setelah kedua player memasukkan kata, countdown 3 detik dimulai
2. Salah satu player dipilih random untuk mulai
3. Player yang giliran mengetik tebakan secara real-time
4. Jika tebakan benar, otomatis tercentang dan lanjut ke kata berikutnya
5. Jika berhasil menebak semua 4 kata (kata 2-5), player menang
6. Jika gagal/salah menebak, giliran berpindah ke lawan
7. Player pertama yang menebak semua 4 kata lawan menang

## Teknologi

### Backend
- **Go** - Web server
- **Gorilla WebSocket** - WebSocket untuk signaling WebRTC

### Frontend
- **Vanilla JavaScript** - Logic game
- **WebRTC API** - Peer-to-peer communication
- **CSS3** - Styling modern

## Struktur Project

```
webrtc-word-game/
├── main.go              # Server Go dengan WebSocket signaling
├── go.mod               # Go dependencies
├── static/
│   ├── index.html       # HTML markup
│   ├── style.css        # Styling
│   └── app.js           # Game logic & WebRTC
└── README.md            # Dokumentasi
```

## WebRTC Flow

1. Player 1 dan Player 2 join room melalui WebSocket
2. Server WebSocket melakukan signaling (exchange SDP offers/answers)
3. WebRTC establishes direct peer-to-peer connection
4. Game data dikirim langsung antar player melalui RTCDataChannel
5. Tidak ada game data yang melewati server setelah connection established

## Catatan Pengembangan

### Mengubah Port
Edit di `main.go`:
```go
log.Fatal(http.ListenAndServe(":8080", nil))
```

### Deployment
Untuk production, gunakan HTTPS karena WebRTC memerlukan secure context:
```bash
# Contoh dengan Let's Encrypt
go run main.go -cert cert.pem -key key.pem
```

## Troubleshooting

**Connection Failed:**
- Pastikan firewall tidak memblokir port 8080
- Untuk koneksi antar jaringan berbeda, mungkin perlu TURN server

**WebRTC Not Working:**
- Pastikan menggunakan HTTPS untuk production
- Beberapa network/firewall memblokir WebRTC

**Room Full:**
- Room maksimal 2 player
- Buat room baru jika sudah penuh

## License

MIT License - Silakan digunakan dan dimodifikasi sesuai kebutuhan.

## Kontribusi

Pull requests welcome! Silakan buka issue untuk bug atau feature request.