export const MOBILE_LEGAL_VERSION = '1.0.0';
export const MOBILE_POLICY_UPDATED_AT = '2026-11-18';
export const DEVELOPER_CONTACT_PLACEHOLDER = 'privacy@griddash.app (Grid Dash Interactive Studio)';

export interface LegalSection {
  heading: string;
  body: string;
}

export interface ConsentOptionItem {
  id: 'kvkk' | 'personalization' | 'telemetry';
  required: boolean;
  titleTr: string;
  titleEn: string;
  descriptionTr: string;
  descriptionEn: string;
}

export const KVKK_AYDINLATMA_TR: {
  title: string;
  updatedAt: string;
  sections: LegalSection[];
} = {
  title: '6698 Sayılı KVKK Kapsamında Aydınlatma Metni',
  updatedAt: MOBILE_POLICY_UPDATED_AT,
  sections: [
    {
      heading: '1. Veri Sorumlusu ve Uygulama Kapsamı',
      body: `Bu Aydınlatma Metni, "Grid Dash" Android mobil uygulaması (Paket Adı: com.griddash.blockpuzzle) kullanıcılarının 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") Madde 10 uyarınca bilgilendirilmesi amacıyla hazırlanmıştır. İletişim: ${DEVELOPER_CONTACT_PLACEHOLDER}.`,
    },
    {
      heading: '2. İşlenen Veriler ve Kişisel Veri Toplanmaması İlkesi',
      body: 'Grid Dash uygulaması üyelik veya giriş gerektirmez; ad, soyad, e-posta, telefon numarası, T.C. kimlik numarası, kesin konum, kamera, mikrofon veya kişi rehberi gibi doğrudan kimlik belirleyici hiçbir kişisel veriyi (PII) toplamaz ve kendi sunucularına aktarmaz. Oyun skorları, Macera seviye durumu ve rıza tercihleri yalnızca cihazınızdaki çevrimdışı SQLite (griddash.db) veritabanında yerel olarak saklanır.',
    },
    {
      heading: '3. Reklam Gösterimi ve Cihaz Reklam Kimliği (Google AdMob)',
      body: 'Uygulamamız ücretsiz sunulmakta olup Google AdMob SDK (Banner, tur arası sıklık sınırlamalı Geçiş Reklamı ve isteğe bağlı Ödüllü Reklamlar) kullanır. Android Reklam Kimliği (AD_ID), IP adresinden türetilen yaklaşık konum ve temel reklam etkileşim verileri yalnızca Google AdMob tarafından reklam sunumu, sıklık sınırlandırması ve dolandırıcılık önleme amacıyla işlenebilir (kesin GPS konumu alınmaz). Açık rızanız yoksa reklamlar otomatik olarak "Kişiselleştirilmemiş Reklamlar (Non-Personalized Ads)" modunda gösterilir.',
    },
    {
      heading: '4. İzinler (Sadece Titreşim ve Reklam Kimliği)',
      body: 'Uygulama yalnızca blok yerleştirme dokunsal geri bildirimi için cihaz titreşimi (android.permission.VIBRATE — Ayarlar ekranından kapatılabilir) ve Google AdMob için sistem reklam kimliği (com.google.android.gms.permission.AD_ID) kullanır. Kamera, mikrofon ve harici depolama izinleri açıkça engellenmiştir.',
    },
    {
      heading: '5. Hukuki Sebep ve Veri Aktarımı',
      body: 'Yerel oyun kayıtları KVKK Madde 5/2-f (temel hak ve özgürlüklere zarar vermemek kaydıyla meşru menfaat) ve oyunun çalışması kapsamında yalnızca cihaz içinde tutulur. Kişiselleştirilmiş reklamlar ve isteğe bağlı yerel kullanım telemetrisi yalnızca KVKK Madde 5/1 uyarınca vereceğiniz açık rızaya dayanır; açık rıza vermemeniz oyuna erişiminizi engellemez.',
    },
    {
      heading: '6. KVKK Madde 11 & 17 Haklarınız ve Tek Tuşla Veri Silme',
      body: 'KVKK Madde 11 ve 17 kapsamında verilerinizin silinmesini, işlenip işlenmediğini öğrenmeyi ve rızanızı geri çekmeyi talep edebilirsiniz. Uygulama içi Ayarlar menüsündeki "Tüm Yerel Verileri Sil" butonu cihazınızdaki griddash.db içindeki tüm skorları, macera kayıtlarını ve rıza tercihlerini anında ve kalıcı olarak siler.',
    },
  ],
};

export const KVKK_AYDINLATMA_EN: {
  title: string;
  updatedAt: string;
  sections: LegalSection[];
} = {
  title: 'Privacy & KVKK Information Notice (Law No. 6698)',
  updatedAt: MOBILE_POLICY_UPDATED_AT,
  sections: [
    {
      heading: '1. Data Controller & App Scope',
      body: `This notice informs users of the "Grid Dash" Android application (Package: com.griddash.blockpuzzle) under Turkish Law No. 6698 (KVKK) Article 10 and Google Play User Data policies. Contact: ${DEVELOPER_CONTACT_PLACEHOLDER}.`,
    },
    {
      heading: '2. Zero PII Collection & Offline SQLite Storage',
      body: 'Grid Dash requires no account or sign-in and does NOT collect directly identifiable personal information (name, email, phone, precise GPS location, contacts, camera, or microphone). Game scores, Adventure mode progress, and consent records are stored exclusively offline on your device inside a local SQLite database (griddash.db).',
    },
    {
      heading: '3. Advertising (Google AdMob) & Consent Control',
      body: 'Grid Dash displays ads via Google AdMob (bottom banner safely separated from gameplay, frequency-capped interstitials between rounds, and opt-in rewarded ads for 1x revive or power-ups). Unless you grant explicit personalization consent, AdMob is configured with requestNonPersonalizedAdsOnly=true.',
    },
    {
      heading: '4. Instant On-Device Data Deletion',
      body: 'Under KVKK Articles 11 & 17 and Google Play Data Deletion requirements, tapping "Tüm Yerel Verileri Sil / Delete All Local Data" inside Settings permanently erases all local SQLite records (scores, adventure state, and consent logs).',
    },
  ],
};

export const ACIK_RIZA_OPTIONS: ConsentOptionItem[] = [
  {
    id: 'kvkk',
    required: true,
    titleTr: 'Aydınlatma Metni ve Yerel SQLite Kaydı (Zorunlu)',
    titleEn: 'Information Notice & Local SQLite Storage (Required)',
    descriptionTr:
      'KVKK Aydınlatma Metni ve Gizlilik Politikasını okudum; oyun skorlarımın, Macera seviye durumumun ve rıza tercihlerimin yalnızca cihazımdaki yerel SQLite veritabanında saklanmasını onaylıyorum.',
    descriptionEn:
      'I have read the Privacy Policy & KVKK Notice and acknowledge local on-device SQLite storage of scores, adventure progress, and consent settings.',
  },
  {
    id: 'personalization',
    required: false,
    titleTr: 'Kişiselleştirilmiş Google AdMob Reklamları (Opsiyonel)',
    titleEn: 'Personalized Google AdMob Ads (Optional)',
    descriptionTr:
      'Açık rızamla Google AdMob tarafından reklamların ilgi alanlarıma göre kişiselleştirilmesine izin veriyorum. İşaretlenmezse yalnızca kişiselleştirilmemiş reklamlar gösterilir.',
    descriptionEn:
      'I explicitly consent to personalized ads via Google AdMob. If unchecked, only non-personalized ads (NPA) will be requested.',
  },
  {
    id: 'telemetry',
    required: false,
    titleTr: 'Anonim Yerel Performans & Dengeleme Kaydı (Opsiyonel)',
    titleEn: 'Anonymous Local Gameplay Telemetry (Optional)',
    descriptionTr:
      'Oyun dengesi ve cihaz içi performans istatistiklerinin yalnızca cihaz içi SQLite üzerinde tutulmasına açık rıza veriyorum (sunucuya gönderilmez).',
    descriptionEn:
      'I explicitly consent to anonymous on-device gameplay statistics stored locally in SQLite (never transmitted off-device).',
  },
];

export const GIZLILIK_POLITIKASI_BILINGUAL: {
  tr: LegalSection[];
  en: LegalSection[];
} = {
  tr: [
    {
      heading: 'Veri Toplama ve Çevrimdışı Çalışma',
      body: 'Grid Dash hiçbir kişisel kimlik verisi (PII) toplamaz. Yüksek skorlar, Macera modu ilerlemesi ve rıza kayıtları yalnızca cihazdaki expo-sqlite (griddash.db) veritabanında saklanır. Uygulama kaldırıldığında veya Ayarlar > Tüm Yerel Verileri Sil seçildiğinde veriler tamamen silinir.',
    },
    {
      heading: 'Google AdMob ve Reklam Güvenliği',
      body: 'Uygulama gelir modeli yalnızca Google AdMob reklamlarına dayanır (aktif abonelik veya uygulama içi satın alma yoktur). Reklamlar yanlış tıklamaları önlemek için oyun tahtasından ve taş tepsisinden fiziksel olarak ayrılmıştır. Açık rıza verilmediğinde kişiselleştirilmemiş reklamlar (requestNonPersonalizedAdsOnly: true) talep edilir.',
    },
    {
      heading: 'Donanım İzinleri',
      body: 'Yalnızca titreşim geri bildirimi (VIBRATE — Ayarlardan kapatılabilir) ve Google AdMob reklam kimliği (AD_ID) kullanılır. Kamera, mikrofon ve dosya okuma/yazma izinleri kapalıdır.',
    },
  ],
  en: [
    {
      heading: 'Data Collection & Offline Architecture',
      body: 'Grid Dash collects zero PII. High scores, Adventure level progress, and consent records reside solely in on-device SQLite (griddash.db). Uninstalling the app or using Settings > Delete All Local Data immediately wipes all stored records.',
    },
    {
      heading: 'Google AdMob Monetization',
      body: 'Grid Dash is supported exclusively by Google AdMob (no active subscriptions). Ads are strictly separated from the 8x8 board and piece tray to prevent accidental taps. Non-personalized ads are enforced whenever explicit personalization consent is off.',
    },
    {
      heading: 'Permissions & Contact',
      body: `Only VIBRATE (optional tactile feedback) and AD_ID (Google Mobile Ads) are declared; CAMERA, RECORD_AUDIO, and EXTERNAL_STORAGE are blocked. Contact: ${DEVELOPER_CONTACT_PLACEHOLDER}.`,
    },
  ],
};
