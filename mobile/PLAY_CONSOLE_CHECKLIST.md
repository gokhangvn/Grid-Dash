# Grid Dash — Google Play Console Submission & Review Checklist

Bu doküman, `mobile/` klasöründeki React Native (Expo SDK 53 + `expo-sqlite` + `react-native-google-mobile-ads`) Android uygulamasının Google Play Store incelemesinden **tek seferde eksiksiz geçmesi** için hazırlanmış teknik ve hukuki kontrol listesidir.

---

## 1. Paket Kimliği, SDK Hedefi ve İzin Denetimi (`mobile/app.json`)

| Alan | Değer | Açıklama |
| :--- | :--- | :--- |
| **Application ID / Package** | `com.griddash.blockpuzzle` | `mobile/app.json -> expo.android.package` |
| **App Name** | `Grid Dash` | Play Store görünen ad |
| **Version / VersionCode** | `1.0.0` / `versionCode: 1` | Her Play Console yüklemesinde `versionCode` artırılmalıdır |
| **Target API Level** | **API 35 (Android 15)** | Expo SDK 53 varsayılan `targetSdkVersion: 35` ile Play Console zorunluluğunu karşılar |
| **İzin Verilenler (`permissions`)** | `VIBRATE`, `com.google.android.gms.permission.AD_ID` | Yalnızca titreşim geri bildirimi ve Google AdMob reklam kimliği |
| **Engellenenler (`blockedPermissions`)** | `RECORD_AUDIO`, `CAMERA`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Gereksiz hassas izinlerin `AndroidManifest.xml` içine sızması engellenir |
| **Aktif Abonelik / IAP** | **YOK (`SUBSCRIPTIONS_ENABLED = false`)** | Yalnızca Google AdMob reklam modeli aktiftir; Play Billing izni gerektirmez |

---

## 2. Production `.aab` Build Alma (EAS Build)

Google Play Console yalnızca **Android App Bundle (`.aab`)** kabul eder (`mobile/eas.json` içinde `build.production.android.buildType = "app-bundle"` yapılandırılmıştır).

```bash
# 1. mobile klasörüne geçin
cd mobile

# 2. Bağımlılıkları kurun ve TypeScript kontrolünü çalıştırın
npm install
npx tsc --noEmit

# 3. EAS CLI ile giriş yapın (ilk kurulumda)
npm install -g eas-cli
eas login

# 4. Play Store için imzalı production .aab derlemesi başlatın
eas build --platform android --profile production

# 5. (Opsiyonel) Google Play Internal Track'e otomatik gönderim
eas submit --platform android --profile production
```

> **ÖNEMLİ — Release Öncesi AdMob Test ID Değişikliği:**
> Şu anda `mobile/app.json` içinde Google'ın resmi test App ID'si (`ca-app-pub-3940256099942544~3347511713`) ve `mobile/src/services/adMobService.ts` içinde resmi test Ad Unit ID'leri tanımlıdır.
> Play Console'da **Production** yayınına çıkmadan önce:
> 1. `mobile/app.json` -> `react-native-google-mobile-ads.android_app_id` değerini kendi AdMob Android App ID'nizle değiştirin.
> 2. `EXPO_PUBLIC_ADMOB_BANNER_ID`, `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID`, `EXPO_PUBLIC_ADMOB_REWARDED_ID` ortam değişkenlerini (EAS Secrets) veya `adMobService.ts` production ID'lerini güncelleyin.
> 3. Geliştirici testlerinde test cihazı kullanın; kendi canlı reklamlarınıza tıklamayın (AdMob politika ihlali riski).

---

## 3. Google AdMob, `app-ads.txt` ve UMP/KVKK Rıza Uyumu

1. **`app-ads.txt` Yayını:**
   - Kök web projesindeki `public/app-ads.txt` dosyasını kendi `pub-XXXXXXXXXXXXXXXX` yayıncı kimliğinizle güncelleyip geliştirici web sitenizin kök dizinine yükleyin (`https://siteniz.com/app-ads.txt`).
   - Play Console > **Store Listing (Mağaza Girişi)** bölümündeki **Website** alanına aynı alan adını girin.
2. **Reklam Yerleşimi Politikası (Accidental Click Prevention):**
   - `App.tsx` içinde Banner reklam oyun tahtası ve 3'lü taş tepsisinin **altında fiziksel olarak ayrılmış** bir alandadır.
   - Geçiş (Interstitial) reklamlar yalnızca **oyun sonu / tur arası geçişlerinde** gösterilir; hamle sırasında veya sürükle-bırak anında asla tetiklenmez (`INTERSTITIAL_COOLDOWN_MS = 90000`, minimum 2 tur).
   - Ödüllü (Rewarded) reklamlar yalnızca kullanıcının açık dokunuşuyla (**"1x Devam Et"** veya **"Güç Paketi Yenile"**) başlar.
3. **KVKK & Kişiselleştirilmemiş Reklamlar (NPA):**
   - İlk açılışta `mobile/App.tsx` KVKK Aydınlatma Metni ve Açık Rıza ekranı açılır.
   - Kullanıcı **"Kişiselleştirilmiş Google AdMob Reklamları"** rızasını vermezse `adMobService.ts` otomatik olarak `requestNonPersonalizedAdsOnly: true` gönderir (`mobile/src/db/nativeSqlite.ts` -> `consent_records` tablosuyla senkron).
   - **Avrupa Ekonomik Alanı (AEA / EEA) ve Birleşik Krallık Kullanıcıları İçin Not:** Türkiye dışında AEA/UK trafiği alacaksanız AdMob panelinden **Privacy & Messaging > European regulations (GDPR/UMP)** mesajını aktif edin.

---

## 4. Play Console > App Content (Uygulama İçeriği) Form Cevapları

### A. Advertising ID (Reklam Kimliği)
- **Does your app use advertising ID?** -> **Yes**
- **Why does your app use advertising ID?** -> **Advertising or marketing**, **Analytics**, **Fraud prevention, security, and compliance**
- Sebep: `react-native-google-mobile-ads` (Google Mobile Ads SDK) reklam sunumu ve geçersiz trafik koruması için `com.google.android.gms.permission.AD_ID` iznini kullanır.

### B. Data Safety (Veri Güvenliği) — Kodla %100 Tutarlı Beyan
> Uygulama kodumuz (`nativeSqlite.ts`) kullanıcıdan hiçbir kişisel veri (ad, e-posta, telefon, konum) toplamaz ve kendi sunucusuna aktarmaz; ancak **Google AdMob SDK** reklam sunumu için cihaz/reklam kimliği ve reklam etkileşimi işlediğinden Data Safety formunda SDK davranışı beyan edilmelidir.

- **Does your app collect or share any of the required user data types?** -> **Yes**
- **Is all of the user data collected by your app encrypted in transit?** -> **Yes** (AdMob SDK HTTPS/TLS üzerinden haberleşir; oyun verileri tamamen cihaz içi çevrimdışıdır).
- **Do you provide a way for users to request that their data be deleted?** -> **Yes**
  - Uygulama içi yol: **Ayarlar > Tüm Yerel Verileri Sil** (`wipeAllUserData()` ile `griddash.db` tabloları anında sıfırlanır).
  - Web URL (Play Console Delete Account URL): Yayınladığınız `/account-data-deletion.html` adresi.
- **Data Types (Google Mobile Ads SDK Kapsamı):**
  1. **Device or other IDs (Advertising ID)**: Collected & Shared | Encrypted in transit | Purpose: Advertising or marketing, Fraud prevention, security, and compliance.
  2. **Location -> Approximate location** (IP adresinden türetilen yaklaşık konum): Collected & Shared | Encrypted in transit | Purpose: Advertising or marketing, Analytics, Fraud prevention, security, and compliance.
  3. **App activity -> App interactions** (Reklam gösterimi/tıklama): Collected | Encrypted in transit | Purpose: Advertising or marketing, Analytics.
  4. **App info and performance -> Diagnostics** (Reklam SDK kararlılığı): Collected | Encrypted in transit | Purpose: Analytics, App functionality.
- **Toplanmayan Veriler:** Name, Email address, Phone number, Precise location (Kesin konum), Contacts, Photos/Videos, Audio files, Files and docs (**Hiçbiri işaretlenmez**).

### C. Privacy Policy URL (Gizlilik Politikası URL'si)
- Kök projedeki `public/privacy-policy.html` ve `public/kvkk.html` sayfalarını HTTPS destekli bir alana (ör. Vercel, Cloudflare Pages, Netlify veya GitHub Pages) yayınlayın ve URL'yi Play Console > **App content > Privacy policy** alanına girin.
- Uygulama içindeki **Ayarlar > Gizlilik Politikası & KVKK** bölümünden de aynı metnin tam Türkçe/İngilizce içeriği çevrimdışı olarak okunabilir.

### D. Content Rating (İçerik Derecelendirmesi - IARC)
- Şiddet, kumar, cinsellik, küfür veya kullanıcılar arası sohbet **yoktur**.
- Reklam içerdiği için anket sırasında reklam sorusunu **Evet** olarak işaretleyin.
- Beklenen derecelendirme: **Everyone / PEGI 3 / 3+**.

### E. Target Audience & Families Policy (KRİTİK İNCELEME NOTU)
- **Hedef Yaş Grubu:** **13-15, 16-17, 18+** (veya yalnızca **18+** / Genel Kitle; **13 yaş altı** kutucuklarını işaretlemeyin).
- **Neden Önemli?** Google Play Families Policy, 13 yaş altı işaretlenen uygulamalarda yalnızca Google tarafından "Families Self-Certified Ads SDK" kapsamında filtrelenmiş çocuk reklamı (`tagForChildDirectedTreatment: true`) ister. Genel bulmaca oyunu olarak **13+** seçilmesi standart AdMob yapılandırmasıyla reddedilme riskini önler.

---

## 5. Mağaza İnceleme Notları (App Access / Reviewer Instructions)

Play Console > **App Content > App Access** bölümünde **"All functionality is available without special access"** seçeneğini seçin ve şu notu ekleyin:
- Grid Dash does not require login or account creation.
- All game scores, adventure levels, and consent preferences are stored offline in local SQLite (`griddash.db`).
- On first launch, a KVKK / Privacy consent gate appears; users can play immediately with non-personalized ads without granting optional telemetry or personalized ad consent.
- Users can delete all local SQLite data anytime from **Settings (Ayarlar) -> Tüm Yerel Verileri Sil**.
