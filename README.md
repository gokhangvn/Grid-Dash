<div align="center">
  <img src="public/logos/logo-3.svg" alt="Grid Dash — İzometrik Kule 3D Logo" width="112" height="112" />
  <h1>Grid Dash — 8×8 Blok Bulmaca</h1>
  <p>
    <strong>Klasik</strong> ve <strong>15 Seviyeli Macera</strong> modlarına sahip, çevrimdışı SQLite kayıtlı,
    Google AdMob reklam entegrasyonlu ve KVKK uyumlu modern Web + Android (Expo React Native) blok bulmaca oyunu.
  </p>
</div>

---

## Temel Özellikler

- **8×8 Cosmic-Indigo Oyun Tahtası:** Sürükle-bırak ve dokunarak yerleştirme desteği, hayalet önizleme, satır/sütun temizleme parıltıları ve kombo çarpanı.
- **İki Oyun Modu:**
  - **Klasik Mod:** Sonsuz yüksek skor mücadelesi.
  - **Macera Modu:** Hedef puan ve hat sayısına göre ilerleyen 15 aşamalı seviye sistemi.
- **Üç Güçlendirme (Power-Up):**
  - **Bomba (3×3):** Seçilen hücre merkezli 3×3 alanı temizler.
  - **Döndür:** Tepsideki seçili parçayı 90° döndürür.
  - **Yenile:** 3 parçalık tepsiyi yeni şekillerle tazeler.
- **Oyuncu Profili & Rütbe/XP Sistemi:** Yerel düzenlenebilir oyuncu adı, rütbe/XP ilerlemesi, kariyer istatistikleri ve en yüksek 5 skor tablosu.
- **Vue 3 Canlı Telemetri Bileşeni:** Profil paneli içinde anlık hamle verimi, tahta doluluğu ve kombo metriklerini izleyen reaktif Vue 3 bileşeni (`src/vue-widget/LiveStatsWidget.js`).
- **Web Audio & Parçacık Motoru:** Harici ses dosyası gerektirmeyen sıfır-gecikmeli Web Audio sentezleyici ve Canvas parçacık patlamaları (`src/engine/audioAndParticles.js`).
- **Çevrimdışı SQLite & Canlı SQL Denetçisi:** `griddash_sqlite_v1` üzerinde yüksek skorlar, oyun oturumları ve KVKK/rıza kayıtları; tarayıcıda canlı sorgu denetçisi (`src/db/sqliteDb.ts`), Android'de `expo-sqlite` (`mobile/src/db/nativeSqlite.ts`).

---

## Mobil (Android) ve Gelir Modeli Mimarisi

- **React Native / Expo SDK 53 (`mobile/`):** Android paketi `com.griddash.blockpuzzle` ile `eas.json` üzerinden `.aab` (Play Store App Bundle) üretecek şekilde yapılandırılmıştır.
- **Google AdMob (`Banner`, `Interstitial`, `Rewarded`):**
  - Gelir modeli yalnızca reklam tabanlıdır (`subscriptionsEnabled: false`).
  - AdMob yapılandırması `VITE_ADMOB_*` (web) ve `ADMOB_ANDROID_APP_ID` / `EXPO_PUBLIC_ADMOB_*` (mobil) ortam değişkenlerinden okunur; yerel geliştirmede Google resmi test ID'lerine düşer (`.env.example` ve `mobile/.env.example` şablonlarına bakın).
- **KVKK, Açık Rıza ve Reklam Gizliliği:**
  - Kişiselleştirilmiş reklamlar açık rıza olmadan etkinleştirilmez; varsayılan ve ret durumunda Non-Personalized Ads (**NPA**) uygulanır.
  - Statik yasal sayfalar: `public/kvkk.html`, `public/privacy-policy.html`, `public/account-data-deletion.html` ve `public/app-ads.txt`.
- **Google Play Console Mağaza Görselleri (`mobile/assets/store-listing/`):**
  - `512×512` uygulama ikonu/logosu, `500×1024` 8 ekran görseli, `1024×500` 8 özellik grafiği, `1080×1920` 4 telefon ekran görüntüsü ve `STORE_LISTING_TR_EN.md`.

---

## Teknoloji Yığını

| Katman | Teknoloji |
| :--- | :--- |
| **Web Arayüzü** | React 19, TypeScript 7, Tailwind CSS v4, Lucide React |
| **Canlı Telemetri Widget** | Vue 3 (`createApp` + `reactive`) |
| **Ses & Görsel Efektler** | JavaScript Web Audio API + Canvas Particle & Confetti |
| **Kalıcı Veri** | Offline SQLite (`griddash_sqlite_v1`) + `expo-sqlite` |
| **Mobil Uygulama** | Expo SDK 53, React Native 0.79, `react-native-google-mobile-ads` |
| **Derleme & CI/CD** | Vite 8, Node.js test/release scriptleri, GitHub Actions |

---

## Dizin Yapısı

```text
Grid Dash/
├── .github/workflows/
│   └── ci-cd-playstore.yml       # Otomatik test, web build ve Play Store ön kontrolü
├── public/
│   ├── logos/logo-1..4.svg       # Marka logoları (aktif logo: #3 İzometrik Kule 3D)
│   ├── kvkk.html                 # KVKK Aydınlatma Metni
│   ├── privacy-policy.html       # Gizlilik Politikası
│   ├── account-data-deletion.html# Hesap ve Veri Silme Sayfası
│   └── app-ads.txt               # Google AdMob satıcı doğrulama kaydı
├── src/
│   ├── components/
│   │   ├── GameBoard.tsx         # 8×8 oyun tahtası, sürükle-bırak ve 3'lü parça tepsisi
│   │   ├── LegalAndMobileModal.tsx# KVKK, Gizlilik, SQLite & Play Console yerel <dialog> paneli
│   │   └── LogoMarks.tsx         # SVG logo bileşenleri
│   ├── db/sqliteDb.ts            # Tarayıcı içi SQLite veri katmanı
│   ├── engine/
│   │   ├── shapes.ts             # Blok şekilleri ve 8×8 tahta yerleşim/temizleme motoru
│   │   └── audioAndParticles.js  # Web Audio ses sentezleyici ve parçacık motoru
│   ├── legal/legalContent.ts     # KVKK, Açık Rıza ve Gizlilik metinleri
│   ├── services/adMobService.ts  # AdMob banner, geçiş ve ödüllü reklam yönetimi (NPA destekli)
│   ├── styles/game.css           # Mobil portre kasa ve cosmic-indigo tema stilleri
│   ├── vue-widget/LiveStatsWidget.js # Vue 3 canlı oyun analizi widget'ı
│   └── App.tsx                   # Ana oyun uygulaması ve Profil paneli
├── mobile/                       # Expo SDK 53 React Native Android projesi & mağaza görselleri
├── scripts/
│   ├── apply-logo.mjs            # SVG/PNG marka logosu uygulama aracı
│   ├── configure-release.mjs     # Üretim AdMob ID & paket yapılandırma aracı
│   ├── generate-store-assets.mjs # 512×512, 500×1024, 1024×500 ve 1080×1920 PNG üreticisi
│   └── release-check.mjs         # 129 maddelik web + mobil + yasal + Play Store doğrulaması
└── tests/
    └── verifyGame.mjs            # Oyun motoru, SQLite, AdMob NPA ve TypeScript/Vite doğrulama paketi
```

---

## Kurulum ve Geliştirme

### 1. Web Uygulaması

```bash
npm install
npm run dev
```

İsteğe bağlı olarak üretim AdMob kimlikleri için `.env.example` dosyasını `.env.local` olarak kopyalayıp doldurabilirsiniz:

```bash
cp .env.example .env.local
```

### 2. Testler ve Yayın Doğrulaması

```bash
# Oyun mantığı, SQLite, AdMob NPA ve derleme testleri
node tests/verifyGame.mjs

# Production Web Build (dist/)
npm run build

# 129 maddelik kapsamlı Play Store & Web ön kontrolü
node scripts/release-check.mjs
```

### 3. Android (Expo / EAS Build)

```bash
cd mobile
npm install
npm run typecheck
npm run android
```

Play Store `.aab` paketini üretmeden önce kök dizinden üretim kimliklerini yapılandırabilirsiniz:

```bash
npm run configure:release
cd mobile
eas build --platform android --profile production
```
