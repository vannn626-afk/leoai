---
name: animasi-stik
description: Bikin animasi orang stik (stickman) yang bisa diputar
---
Buat animasi stickman sesuai permintaan sebagai SATU file HTML mandiri (file=animasi-stik.html), tanpa library atau aset luar.
- Canvas yang mengisi layar, digerakkan requestAnimationFrame dengan delta time.
- Tiap karakter punya kerangka sendi (kepala, badan, lengan dan kaki dua segmen) dengan pose keyframe yang diinterpolasi halus.
- Susun adegan dengan awal, aksi, dan akhir, lalu ulang. Tambahkan tanah dan bayangan.
- Sediakan tombol Jeda/Putar dan penggeser kecepatan.
Jika permintaan kosong, buat adegan lari, lompat, lalu melambaikan tangan.
