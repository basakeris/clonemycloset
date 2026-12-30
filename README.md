# Clone My Closet

Dijital dolabını düzenle, kombinlerini oluştur ve hava durumuna göre öneriler al. HTML, CSS ve JavaScript arayüzü Python/FastAPI sunucusuyla çalışan yerel bir web uygulamasıdır.

## Ekran görüntüleri

390 × 844 mobil görünümde, kişisel fotoğraflar kullanılmadan ayrı bir tarayıcı ortamında alınmıştır.

| Başlangıç | Dolabım |
| --- | --- |
| ![Başlangıç](screenshots/baslangic.jpg) | ![Dolabım](screenshots/dolabim.jpg) |
| **Kombin Oluştur** | **Ara** |
| ![Kombin Oluştur](screenshots/kombin-olustur.jpg) | ![Ara](screenshots/ara.jpg) |

## Özellikler

- Kıyafetleri galeriden veya kameradan ekleme, kategoriye göre filtreleme ve detaydan silme
- Kombin oluşturma, parçaları yerleştirme, boyutlandırma, döndürme, karıştırma ve kaydetme
- Kaydedilen kombinleri yeniden adlandırma, silme ve takvimde planlama
- Şehir girerek hava durumunu görüntüleme ve dolaptaki parçalardan kombin önerileri alma
- Ara ekranında ilham fotoğrafının tamamını veya seçilen bölümünü dolaptaki parçalarla karşılaştırma
- rembg ve IS-Net ile arka plan kaldırma; önizlemede orijinal veya arka planı kaldırılmış fotoğrafı seçme

## Teknolojiler ve veri

- **Arayüz:** Framework olmadan HTML, CSS ve JavaScript
- **Sunucu:** Python, FastAPI, Uvicorn
- **Görsel işleme:** rembg, Pillow, NumPy ve SciPy
- **Hava durumu:** Open-Meteo Forecast ve Geocoding
- **Depolama:** Kıyafetler, kombinler ve takvim planları IndexedDB'de; görseller Blob olarak saklanır. Yeni fotoğrafların uzun kenarı en fazla 1000 piksele indirilir ve saydamlık korunur. Eski localStorage kayıtları doğrulanarak taşınır.

Veriler tarayıcı profiline ve uygulamanın açıldığı adrese bağlıdır. Sunucuda kullanıcı hesabı veya cihazlar arası eşitleme yoktur. Arka plan kaldırma sırasında fotoğraf yerel FastAPI sunucusuna gönderilir. Hava durumu sorguları Open-Meteo üzerinden yapılır; ticari kullanım için sağlayıcının lisans koşullarını kontrol edin.

Ara özelliği renk dağılımı ve görsel oranına dayalı yaklaşık benzerlik kullanır; CLIP/FashionCLIP çalıştırmaz. Arama fotoğrafı bu işlem için sunucuya gönderilmez.

## Kurulum

Windows PowerShell'i depo kökünde açın:

~~~powershell
cd clone-my-closet
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
~~~

Tarayıcıda <http://127.0.0.1:8000/> adresini açın. index.html dosyasını doğrudan açmak yerine sunucuyu kullanın. İlk arka plan kaldırma işleminde IS-Net modeli indirilir; kurulum ve model indirme için internet gerekir. Sunucuyu durdurmak için Ctrl+C kullanın.

## API

| Uç nokta | İşlev |
| --- | --- |
| GET /api/health | Sunucu ve model adı |
| POST /api/remove-background | En fazla 15 MB fotoğrafı işler, şeffaf PNG döndürür |
| GET /api/weather/locations | Şehir araması |
| GET /api/weather | Güncel hava durumu |

## Testler

Node.js kuruluysa, clone-my-closet klasöründe:

~~~powershell
node --test tests/*.test.mjs
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_*.py'
~~~

## Proje yapısı

~~~
.
├── README.md
├── screenshots/             # Mobil ekran görüntüleri
└── clone-my-closet/
    ├── backend/             # FastAPI, arka plan ve hava durumu
    ├── assets/              # Görsel dosyaları
    ├── css/                 # Arayüz stilleri
    ├── js/                  # Arayüz, IndexedDB ve kombin mantığı
    ├── pages/               # Ek HTML sayfaları
    ├── tests/               # Testler ve model karşılaştırma örnekleri
    ├── index.html           # Ana uygulama
    └── requirements.txt     # Python bağımlılıkları
~~~
