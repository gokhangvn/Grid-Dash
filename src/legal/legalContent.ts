export interface LegalSection {
  heading: string;
  body: string;
}

export interface ConsentCheckboxItem {
  id: 'kvkk' | 'telemetry' | 'personalization';
  required: boolean;
  label: string;
  description: string;
}

export const LEGAL_VERSION = '1.0.0';

export const KVKK_AYDINLATMA_METNI: {
  title: string;
  updatedAt: string;
  sections: Array<{ heading: string; body: string }>;
} = {
  title: '6698 Sayılı KVKK Kapsamında Aydınlatma Metni',
  updatedAt: '2026-11-18',
  sections: [
    {
      heading: '1. Veri Sorumlusu ve Uygulama Kapsamı',
      body: 'Bu aydınlatma metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") Madde 10 uyarınca "Grid Dash — Blok Bulmaca" ("Uygulama") kullanıcılarını bilgilendirmek amacıyla hazırlanmıştır. Uygulama şu anda %100 ücretsiz olup yalnızca Google AdMob reklamları ile desteklenmektedir; aktif hiçbir ücretli abonelik veya üyelik planı bulunmamaktadır (ileride isteğe bağlı reklamsız/premium seçenek sunulması halinde ayrıca bilgilendirme yapılacaktır). Veri Sorumlusu: Grid Dash Interactive Studio | İletişim E-postası: privacy@griddash.app.'
    },
    {
      heading: '2. İşlenen Kişisel Veriler ve Toplanmayan Bilgiler',
      body: 'Grid Dash iki katmanda veri işler: (A) Cihaz İçi Yerel SQLite Kayıtları: Oyun skorları, en yüksek skorlar, kombo istatistikleri, Macera Modu seviye ilerlemesi, ses/titreşim tercihleri, isteğe bağlı oyun içi performans telemetrisi ve açık rıza kayıtlarınız (zaman damgası ve sürüm bilgisi) yalnızca cihazınızdaki yerel SQLite veritabanında tutulur. (B) Google AdMob Reklam Verileri: Ücretsiz oyun deneyimini sunabilmek amacıyla entegre edilen Google AdMob SDK tarafından Android Reklam Kimliği (AD_ID), cihaz modeli/işletim sistemi gibi cihaz tanı ve çökme verileri, IP adresinden türetilen yaklaşık konum ve reklam görüntüleme/tıklama (reklam etkileşimi) verileri işlenebilir. Uygulama KESİNLİKLE ad-soyad, T.C. kimlik numarası, e-posta, telefon numarası, hassas GPS konumu, rehber, kamera, mikrofon veya kredi kartı/abonelik bilgisi toplamaz.'
    },
    {
      heading: '3. Verilerin İşlenme Amaçları',
      body: 'Yerel veriler; Klasik Sonsuz ve Macera Modu oyun ilerlemesini kaydetmek, cihaz içi liderlik tablosunu göstermek, güçlendirici ve ses/titreşim tercihlerini hatırlamak ve açık rıza kayıtlarınızı saklamak amacıyla işlenir. Google AdMob verileri ise uygulama içi reklamların sunulması, açık rıza tercihinize göre kişiselleştirilmiş veya kişiselleştirilmemiş (bağlamsal) reklam gösterimi, reklam sıklığının sınırlandırılması, ölçümleme ve reklam sahteciliğinin önlenmesi amaçlarıyla işlenir.'
    },
    {
      heading: '4. İşlemenin Hukuki Sebepleri ve Reklam Kişiselleştirme Seçimi',
      body: 'Temel oyun kayıtları ve zorunlu reklam güvenliği/sunumu KVKK Madde 5/2-(c) (sözleşmenin/hizmetin ifası) ve Madde 5/2-(f) (meşru menfaat) ile Madde 5/2-(ç) (hukuki yükümlülük) kapsamındadır. İsteğe bağlı cihaz içi performans telemetrisi ve Google AdMob üzerinden Kişiselleştirilmiş Reklam Sunumu (explicitConsentPersonalization) ise yalnızca KVKK Madde 5/1 uyarınca önceden vereceğiniz Açık Rızanıza dayanır. Kişiselleştirme rızası vermemeniz halinde uygulama AdMob reklamlarını zorunlu olarak "kişiselleştirilmemiş reklam" (non-personalized ads) modunda ister ve reklam profillemesi yapılmaz.'
    },
    {
      heading: '5. Verilerin Saklanması ve Yurt İçi / Yurt Dışı Aktarım',
      body: 'Oyun skorlarınız, liderlik tablosu kayıtlarınız ve yerel SQLite verileriniz (web sürümünde tarayıcı yerel deposu, Android sürümünde expo-sqlite griddash.db dosyası) hiçbir geliştirici sunucusuna aktarılmaz ve yalnızca kendi cihazınızda saklanır. Ancak Google AdMob reklam SDK’sı kapsamında işlenen Reklam Kimliği (AD_ID), cihaz tanı bilgileri ve reklam etkileşim verileri, reklam hizmeti sağlayıcısı Google LLC (ve AdMob reklam ortakları) sunucularına yurt dışına aktarılabilir. Google’ın veri işleme politikalarına https://policies.google.com/privacy adresinden ulaşabilirsiniz.'
    },
    {
      heading: '6. KVKK Madde 11 Haklarınız ve Veri Silme Yöntemi',
      body: 'KVKK Madde 11 uyarınca verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, işlenme amacını öğrenme, yurt içi/yurt dışı aktarılan üçüncü kişileri bilme, düzeltilmesini veya silinmesini isteme haklarına sahipsiniz. (1) Uygulama içi Ayarlar / KVKK menüsündeki "Tüm Verilerimi Sil" (mobil sürümde "Tüm Yerel Verileri Sil") butonuna dokunarak cihazınızdaki tüm SQLite oyun, telemetri ve rıza kayıtlarını anında kalıcı olarak silebilirsiniz. (2) Reklam Kimliği (AD_ID) sıfırlama veya kişiselleştirilmiş reklamları cihaz genelinde kapatmak için Android Ayarlar > Google > Reklamlar > "Reklam kimliğini sil" veya "Reklam kimliğini sıfırla" adımlarını izleyebilirsiniz. (3) Her türlü talebiniz için privacy@griddash.app adresinden bize ulaşabilirsiniz.'
    }
  ]
};

export const ACIK_RIZA_METNI: {
  title: string;
  summary: string;
  checkboxes: Array<{
    id: 'kvkk' | 'telemetry' | 'personalization';
    required: boolean;
    label: string;
    description: string;
  }>;
  withdrawalNotice: string;
} = {
  title: 'Açık Rıza, Google AdMob ve Veri Tercihleri',
  summary:
    '6698 sayılı KVKK uyarınca cihaz içi yerel kayıtlar, performans telemetrisi ve Google AdMob reklam kişiselleştirme tercihlerinizi ayrı ayrı yönetebilirsiniz. Kişiselleştirilmiş reklam izni vermeseniz dahi Grid Dash ücretsiz olarak tüm oyun modlarıyla çalışır; yalnızca kişiselleştirilmemiş reklamlar gösterilir.',
  checkboxes: [
    {
      id: 'kvkk',
      required: true,
      label: 'KVKK Aydınlatma Metni, Gizlilik Politikası ve Temel Oyun/Reklam Bildirimi (Zorunlu)',
      description:
        '6698 sayılı KVKK Aydınlatma Metnini ve Gizlilik Politikasını okudum. Oyun skorlarımın ve rıza kayıtlarımın cihazımdaki yerel SQLite veritabanında tutulmasını; ücretsiz uygulamanın Google AdMob reklamları ile desteklendiğini (kişiselleştirme izni vermezsem yalnızca kişiselleştirilmemiş reklam gösterileceğini) anlıyorum ve onaylıyorum.'
    },
    {
      id: 'telemetry',
      required: false,
      label: 'Cihaz İçi Oyun Telemetrisi ve Performans Analizi (İsteğe Bağlı)',
      description:
        'Hamle sayısı, satır/sütun temizleme verimliliği, doluluk oranı ve kombo metriklerimin yalnızca cihaz içindeki canlı istatistik paneli ve yerel SQLite telemetri tablosunda işlenmesine açık rıza veriyorum.'
    },
    {
      id: 'personalization',
      required: false,
      label: 'Kişiselleştirilmiş Google AdMob Reklamları ve Tercih Hatırlama (İsteğe Bağlı)',
      description:
        'Google AdMob SDK tarafından Reklam Kimliği (AD_ID) ve reklam etkileşim verileri kullanılarak ilgi alanlarıma uygun kişiselleştirilmiş reklamlar gösterilmesine (ve yurt dışındaki Google sunucularına aktarımına) ve ses/titreşim tercihlerimin hatırlanmasına açık rıza veriyorum. İşaretlenmezse AdMob yalnızca kişiselleştirilmemiş reklamlar (requestNonPersonalizedAdsOnly: true) sunar.'
    }
  ],
  withdrawalNotice:
    'Rızanızı Geri Çekme Hakkı: Açık rıza tercihlerinizi istediğiniz zaman Ayarlar > KVKK ve Gizlilik Tercihleri ekranından değiştirebilir veya geri çekebilirsiniz. Kişiselleştirme iznini kapattığınız anda Google AdMob istekleri otomatik olarak kişiselleştirilmemiş reklam moduna geçer. "Tüm Verilerimi Sil" butonu ile tüm yerel SQLite kayıtlarını tek dokunuşla temizleyebilirsiniz.'
};

export const GIZLILIK_POLITIKASI: {
  title: string;
  updatedAt: string;
  trSections: Array<{ heading: string; body: string }>;
  enSections: Array<{ heading: string; body: string }>;
} = {
  title: 'Gizlilik Politikası / Privacy Policy — Grid Dash',
  updatedAt: '2026-11-18',
  trSections: [
    {
      heading: '1. Genel Bakış ve Ücretsiz / Aboneliksiz Model',
      body: 'Grid Dash ("Uygulama"), kullanıcı hesabı gerektirmeyen blok bulmaca oyunudur. Uygulama şu anda %100 ücretsizdir ve yalnızca Google AdMob reklamları ile gelir elde eder. Uygulamada aktif hiçbir ücretli abonelik veya yinelenen üyelik planı yoktur (gelecek sürümlerde isteğe bağlı reklamsız/premium seçenek sunulabilir; sunulması halinde satın alma öncesinde şeffaf biçimde bildirilecektir).'
    },
    {
      heading: '2. Çevrimdışı Yerel SQLite Depolama',
      body: 'Oyun skorlarınız, en yüksek puanlarınız, kombo rekorlarınız, Macera Modu seviye ilerlemeniz ve KVKK açık rıza tercihleriniz yalnızca kendi cihazınızda (Android sürümünde expo-sqlite tabanlı griddash.db dosyasında; web sürümünde tarayıcı yerel depolaması üzerindeki SQLite motorunda) saklanır. Hiçbir oyun verisi geliştiriciye ait harici sunuculara gönderilmez.'
    },
    {
      heading: '3. Google AdMob Entegrasyonu, AD_ID ve Reklam Tercihleri',
      body: 'Ücretsiz hizmetin sürdürülebilirliği için Uygulamada Google AdMob SDK kullanılmaktadır. Google AdMob; Android Reklam Kimliği (com.google.android.gms.permission.AD_ID), cihaz/uygulama tanı bilgileri, IP tabanlı yaklaşık konum ve reklam gösterim/tıklama etkileşim verilerini işleyebilir. İlk açılışta ve Ayarlar menüsünde sunulan Açık Rıza ekranında "Kişiselleştirilmiş Reklam" seçeneğini onaylamazsanız, Uygulama Google AdMob’a yalnızca kişiselleştirilmemiş reklam isteği (requestNonPersonalizedAdsOnly: true) gönderir.'
    },
    {
      heading: '4. Cihaz İzinleri',
      body: 'Uygulama kamera, mikrofon, hassas konum (GPS), rehber, SMS, telefon durumu veya dosya/medya depolama izni talep etmez. Android sürümünde yalnızca reklam yükleme için ağ erişimi (INTERNET, ACCESS_NETWORK_STATE), AdMob için AD_ID ve isteğe bağlı dokunsal geri bildirim için titreşim (VIBRATE) izinleri kullanılır.'
    },
    {
      heading: '5. Çocukların Gizliliği (COPPA & Google Play Aile Politikası)',
      body: 'Grid Dash doğrudan kişisel kimlik bilgisi (ad, e-posta, telefon) toplamaz. Reşit olmayan kullanıcılar veya çocukların cihazlarında ilgili yerel mevzuat uyarınca kişiselleştirilmiş reklamlar etkinleştirilmemeli ve gerekmesi halinde ebeveyn/vasi denetiminde Google Play aile/çocuk ayarları veya uygulama içi kişiselleştirme kapatma seçeneği kullanılmalıdır.'
    },
    {
      heading: '6. Veri Silme ve Reklam Kimliği Kontrolü',
      body: 'Uygulama içerisindeki KVKK / Gizlilik penceresinden veya Ayarlar menüsünden "Tüm Verilerimi Sil" butonunu kullanarak tüm yerel SQLite skor, telemetri ve rıza kayıtlarını anında silebilirsiniz. Reklam Kimliğini (AD_ID) sıfırlamak veya silmek için Android Cihaz Ayarları > Google > Reklamlar menüsünü kullanabilirsiniz. Uygulamayı kaldırmak da tüm yerel SQLite dosyalarını kalıcı olarak siler.'
    },
    {
      heading: '7. İletişim Bilgileri',
      body: 'Gizlilik Politikası veya KVKK başvurularınız için iletişim adresi: privacy@griddash.app (Veri Sorumlusu: Grid Dash Interactive Studio).'
    }
  ],
  enSections: [
    {
      heading: '1. Overview & Ad-Supported Free Model (No Active Subscriptions)',
      body: 'Grid Dash ("the App") is a block puzzle game that requires no user account or login. The App is currently 100% free to play and is monetized exclusively through Google AdMob advertisements. There are currently NO paid subscriptions or recurring memberships active (the architecture may be extended to offer an optional ad-free/premium tier in future updates, which would be clearly disclosed prior to purchase).'
    },
    {
      heading: '2. Local SQLite Storage for Gameplay Data',
      body: 'Your game scores, high scores, combo records, Adventure Mode level progress, and consent preferences are stored locally on your device (using expo-sqlite in griddash.db on Android, or a local browser-backed SQLite store on Web). Gameplay progress and local SQLite records are never uploaded to developer-owned servers.'
    },
    {
      heading: '3. Google AdMob Disclosure, AD_ID & Personalized vs. Non-Personalized Ads',
      body: 'To keep Grid Dash free, the App integrates the Google AdMob SDK. Google AdMob may collect and process the Android Advertising ID (AD_ID), device diagnostics and performance telemetry, approximate location inferred from IP address, and ad interaction events (impressions, clicks) to serve and measure ads and prevent fraud. During onboarding and anytime in Settings, you can choose whether to grant consent for personalized ads (explicitConsentPersonalization). If you decline or withdraw consent, the App strictly enforces non-personalized ads (requestNonPersonalizedAdsOnly: true).'
    },
    {
      heading: '4. App Permissions',
      body: 'The App never requests sensitive permissions such as camera, microphone, fine GPS location, contacts, SMS, call logs, or external file storage. The Android manifest declares only network access (INTERNET, ACCESS_NETWORK_STATE) and com.google.android.gms.permission.AD_ID for Google AdMob, plus VIBRATE for optional tactile feedback.'
    },
    {
      heading: "5. Children's Privacy",
      body: 'Grid Dash does not ask for or collect personally identifiable information (name, email, phone) from any user, including children. Personalized advertising must remain disabled where prohibited by applicable children’s privacy laws (such as COPPA or GDPR-K), and users/guardians can disable personalized ads via our in-app consent controls or device settings.'
    },
    {
      heading: '6. Data Deletion & Advertising ID Reset',
      body: 'You can instantaneously wipe all locally stored SQLite scores, telemetry logs, and consent records anytime using the "Delete All My Data" ("Tüm Verilerimi Sil") button inside the in-app Privacy & KVKK Settings dialog. To delete or reset your Advertising ID, go to Android Settings > Google > Ads. Uninstalling the App also removes all local SQLite data.'
    },
    {
      heading: '7. Contact Information',
      body: 'For privacy questions or data requests, please contact Grid Dash Interactive Studio at privacy@griddash.app.'
    }
  ]
};
