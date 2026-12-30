# Clone My Closet

Clone My Closet, kıyafetleri dijital dolapta düzenlemek, kombin oluşturmak ve hava durumuna göre kombin önerileri almak için geliştirilmiş yerel bir web uygulamasıdır.

## Özellikler

- Kıyafetleri galeriden veya kameradan ekleme, kategoriye göre filtreleme ve detayından silme
- Fotoğrafların arka planını kaldırma; önizlemede orijinal fotoğrafı seçme
- Kombin oluşturma, parçaları taşıma, boyutlandırma, döndürme, karıştırma ve kaydetme
- Kaydedilen kombinleri adlandırma, silme ve takvimde günlere planlama
- Şehir girerek güncel hava durumunu görme ve dolaptaki parçalardan öneriler alma
- Ara ekranında bir ilham fotoğrafını veya seçilen bölümünü dolaptaki kıyafetlerle karşılaştırma

## Teknolojiler

- **Arayüz:** HTML, CSS ve JavaScript
- **Sunucu:** Python, FastAPI ve Uvicorn
- **Görsel işleme:** rembg, IS-Net (isnet-general-use), Pillow, NumPy ve SciPy
- **Hava durumu:** Open-Meteo Forecast ve Geocoding

Arama, renk histogramı ve görsel oranına dayalı yaklaşık benzerlik kullanır; CLIP/FashionCLIP modeli çalıştırmaz. Arama fotoğrafı tarayıcıda işlenir. Arka plan kaldırma için seçilen fotoğraf yerel API'ye gönderilir. Hava durumu sorguları Open-Meteo'ya iletilir; ticari kullanımda sağlayıcının koşullarını kontrol edin.

## Veri saklama

Kıyafetler, kombinler ve takvim planları tarayıcıdaki IndexedDB'de saklanır. Görseller Blob olarak tutulur; yeni fotoğraflar uzun kenarı en fazla 1000 piksel olacak şekilde küçültülür ve saydamlık korunur. Eski localStorage kayıtları doğrulandıktan sonra taşınır. Şehir tercihi localStorage'da tutulur.

Veriler tarayıcı profiline ve uygulamanın adresine bağlıdır. Kullanıcı hesabı veya cihazlar arası eşitleme bulunmaz. Tarayıcı verilerini temizlemek yerel kayıtları silebilir.

## Kurulum

Windows PowerShell'i depo kökünde açın:

~~~powershell
cd clone-my-closet
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
~~~

Tarayıcıda <http://127.0.0.1:8000/> adresini açın. index.html dosyasını doğrudan açmayın. İlk arka plan kaldırma işleminde IS-Net modeli indirilir; kurulum ve model indirme için internet gerekir. Sunucuyu durdurmak için Ctrl+C kullanın.

## API

| Uç nokta | İşlev |
| --- | --- |
| GET /api/health | Sunucu durumu ve model adı |
| POST /api/remove-background | En fazla 15 MB fotoğrafı işler, şeffaf PNG döndürür |
| GET /api/weather/locations | Şehir araması |
| GET /api/weather | Güncel hava durumu |

## Testler

Node.js ve Python bağımlılıkları kuruluysa clone-my-closet klasöründe çalıştırın:

~~~powershell
node --test tests/*.test.mjs
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_*.py'
~~~

## Proje yapısı

~~~
.
├── README.md
└── clone-my-closet/
    ├── backend/            # FastAPI, görsel işleme ve hava durumu
    ├── assets/             # Görsel dosyaları
    ├── css/                # Arayüz stilleri
    ├── js/                 # Dolap, IndexedDB, kombin ve arama mantığı
    ├── pages/              # Ek HTML sayfaları
    ├── tests/              # Testler ve model karşılaştırma örnekleri
    ├── index.html          # Ana uygulama
    └── requirements.txt    # Python bağımlılıkları
~~~
