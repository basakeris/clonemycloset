# Clone My Closet

Kıyafetlerini dijital dolabında düzenle, kendi kombinlerini oluştur ve hava durumuna uygun giyim önerileri al. Clone My Closet; HTML, CSS ve JavaScript arayüzünü Python tabanlı bir API ile birleştiren bir web uygulamasıdır.

## Özellikler

- Kıyafet fotoğraflarını dolaba ekleme, kategorilere göre görüntüleme ve silme
- Kıyafetlerden kombin oluşturma, düzenleme ve kaydetme
- Kombinleri takvimde geçmiş veya gelecek günlere planlama
- Şehir seçerek güncel hava durumunu görüntüleme ve hava koşullarına uygun kombin önerileri alma
- **Find It in My Closet** ile ilham fotoğrafını dolaptaki kıyafetlerle karşılaştırma
- Kıyafet fotoğraflarının arka planını `rembg` ile kaldırma

## Teknolojiler

- **Arayüz:** HTML, CSS ve JavaScript (framework kullanılmıyor)
- **Sunucu:** Python, FastAPI ve Uvicorn
- **Fotoğraf işleme:** `rembg` (CPU), Pillow
- **Hava durumu:** Open-Meteo Forecast ve Geocoding servisleri
- **Yerel veri:** Kıyafetler ve kombinler tarayıcının `localStorage` alanında saklanır

## Gereksinimler

- Windows için Python 3.11–3.13
- Node.js (JavaScript testleri için)
- İlk kurulum ve arka plan kaldırma modelini indirmek için internet bağlantısı

## Kurulum ve çalıştırma

PowerShell'i depo kök klasöründe açın ve komutları sırayla çalıştırın:

```powershell
cd clone-my-closet
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Tarayıcıda <http://127.0.0.1:8000/> adresini açın. Uygulamayı `index.html` dosyasına çift tıklayarak (`file://`) başlatmayın; bazı özellikler yerel API sunucusuna ihtiyaç duyar. Sunucuyu durdurmak için PowerShell penceresinde `Ctrl+C` tuşlarına basın.

İlk arka plan kaldırma işleminde `rembg`, `u2net` modelini indirir. Model indirme ve ilk işlem daha uzun sürebilir. Sanal ortamı daha önce oluşturduysanız yeniden oluşturmanız gerekmez; etkinleştirip sunucuyu başlatabilirsiniz.

## API uç noktaları

| Uç nokta | İşlev |
| --- | --- |
| `GET /api/health` | Yerel API servisinin durumunu kontrol eder |
| `POST /api/remove-background` | Fotoğrafı işler ve şeffaf PNG döndürür |
| `GET /api/weather/locations` | Şehir araması yapar |
| `GET /api/weather` | Güncel hava durumu verisi sağlar |

Fotoğraf yüklemeleri en fazla 15 MB olabilir. Arka plan kaldırma sonucu PNG olarak uygulamanın mevcut kıyafet görseli alanında saklanır.

## Find It in My Closet

Bu özellik ilham fotoğrafını tarayıcıda analiz eder ve aynı tarayıcı profilindeki dolap öğeleriyle karşılaştırır. Fotoğrafın tamamı veya seçilen bir bölümü aranabilir; tam kombin görselindeki parçalar ayrı ayrı eşleştirilebilir.

Mevcut eşleştirme CLIP/FashionCLIP modeli kullanmaz. Renk histogramı ve en-boy oranına dayalı yaklaşık bir görsel benzerlik yöntemidir; sonuç grupları kesin doğruluk yüzdesi değildir. Arama görselleri bu işlem için sunucuya veya üçüncü taraf bir servise gönderilmez.

## Veri saklama ve gizlilik

Kıyafet fotoğrafları, kıyafet bilgileri ve kaydedilen kombinler tarayıcının `localStorage` alanında tutulur. Projede kullanıcı hesabı veya sunucu tarafında kullanıcı izolasyonu bulunmaz; veriler cihaz ve tarayıcı profili kapsamındadır. Arka plan kaldırma için seçilen fotoğraf yerel FastAPI servisine gönderilir. Hava durumu için şehir sorgusu Open-Meteo servislerine iletilir.

Open-Meteo'nun herkese açık servis koşulları ticari olmayan kullanım içindir. Uygulama ticari kullanıma açılacaksa lisans ve atıf koşullarını ayrıca değerlendirin. Ayrıntılar: [Open-Meteo](https://open-meteo.com/).

## Testler

Test komutlarını `clone-my-closet` klasöründe çalıştırın:

```powershell
node --test tests/find-it.test.mjs
node --test tests/weather-outfits.test.mjs tests/weather-client.test.mjs
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_weather_api.py'
```

## Proje yapısı

```text
.
├── README.md                 # Proje tanıtımı ve kullanım kılavuzu
└── clone-my-closet/
    ├── backend/              # FastAPI uygulaması ve API uç noktaları
    ├── assets/               # Görseller ve fontlar
    ├── css/                  # Arayüz stilleri
    ├── js/                   # Dolap, kombin, hava durumu ve eşleştirme kodu
    ├── pages/                # Arayüz sayfaları
    ├── tests/                # JavaScript ve Python testleri
    ├── index.html            # Uygulama giriş sayfası
    └── requirements.txt      # Python bağımlılıkları
```
