# Clone My Closet

Clone My Closet, kıyafetlerini dijital dolabında düzenlemek, kombinlerini kaydetmek ve hava durumuna göre giyim önerileri almak için geliştirilmiş bir web uygulamasıdır. Arayüz vanilla HTML, CSS ve JavaScript ile hazırlanmıştır; fotoğraf işleme ve hava durumu istekleri Python tabanlı bir API üzerinden yürütülür.

## Özellikler

- Kıyafet fotoğraflarını dolaba ekleme, kategorilere göre görüntüleme ve silme
- Kıyafetlerden kombin oluşturma, düzenleme ve kaydetme
- Kombinleri takvimde geçmiş veya gelecek günlere planlama
- Şehir seçerek güncel hava durumunu görüntüleme ve hava koşullarına uygun kombin önerileri alma
- **Find It in My Closet** ile ilham fotoğrafını dolaptaki kıyafetlerle karşılaştırma
- Fotoğrafların arka planını `rembg` ile kaldırma

## Teknolojiler

- **Arayüz:** HTML, CSS ve JavaScript (framework kullanılmıyor)
- **Sunucu:** Python, FastAPI ve Uvicorn
- **Fotoğraf işleme:** `rembg` (CPU), Pillow
- **Hava durumu:** Open-Meteo Forecast ve Geocoding servisleri
- **Yerel veri:** Kıyafetler ve kombinler tarayıcının `localStorage` alanında saklanır

## Gereksinimler

- Windows için Python 3.11–3.13
- Node.js (JavaScript testlerini çalıştırmak için)
- İlk kurulum ve ilk arka plan kaldırma işlemi sırasında internet bağlantısı

## Kurulum ve çalıştırma

Komutları proje klasöründe PowerShell ile çalıştırın:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Ardından tarayıcıda <http://127.0.0.1:8000/> adresini açın. Uygulamayı `index.html` dosyasına çift tıklayarak (`file://`) açmayın; bazı özellikler yerel API sunucusuna ihtiyaç duyar. Sunucuyu durdurmak için PowerShell penceresinde `Ctrl+C` tuşlarına basın.

İlk arka plan kaldırma işleminde `rembg`, `u2net` modelini indirir. İndirme ve ilk işlem daha uzun sürebilir. Sanal ortamı daha önce oluşturduysanız yeniden oluşturmanız gerekmez; etkinleştirip sunucu komutunu çalıştırabilirsiniz.

## Fotoğraf işleme API'si

Kıyafet fotoğrafı `POST /api/remove-background` uç noktasına gönderilir. Servis, şeffaf arka planlı PNG döndürür; uygulama sonucu mevcut kıyafet görseli alanında saklar. Yükleme başına en fazla 15 MB kabul edilir.

```text
GET  /api/health
POST /api/remove-background
GET  /api/weather/locations
GET  /api/weather
```

`/api/health`, yerel API servisinin durumunu kontrol eder. Hava durumu uç noktaları şehir araması ve güncel hava verisi sağlar.

## Find It in My Closet

Bu özellik, seçilen ilham fotoğrafını tarayıcıda analiz eder ve yalnızca o tarayıcı profilindeki dolap öğeleriyle karşılaştırır. Fotoğrafın tamamı veya kullanıcının seçtiği bir bölümü aranabilir; tam kombin görselindeki parçalar ayrı ayrı eşleştirilebilir.

Mevcut eşleştirme CLIP/FashionCLIP modeli kullanmaz. Renk histogramı ve en-boy oranından yararlanan yaklaşık bir görsel benzerlik yöntemidir; sonuç grupları kesin doğruluk yüzdesi anlamına gelmez. Arama fotoğrafları bu işlem için sunucuya veya üçüncü taraf bir servise gönderilmez.

## Veri saklama ve gizlilik kapsamı

Kıyafet fotoğrafları, kıyafet bilgileri ve kaydedilen kombinler tarayıcının `localStorage` alanında tutulur; bu projede kullanıcı hesabı veya sunucu tarafında kullanıcı izolasyonu uygulanmamıştır. Bu nedenle veriler cihaz ve tarayıcı profili kapsamındadır. Arka plan kaldırma için seçilen fotoğraf yerel FastAPI servisine gönderilir. Hava durumu için şehir sorgusu Open-Meteo servislerine iletilir.

Open-Meteo'nun herkese açık servis koşulları ticari olmayan kullanım içindir; uygulama ticari kullanıma açılacaksa uygun lisans ve atıf koşulları ayrıca değerlendirilmelidir. Daha fazla bilgi: [Open-Meteo](https://open-meteo.com/).

## Testler

Proje kök klasöründe çalıştırın:

```powershell
node --test tests/find-it.test.mjs
node --test tests/weather-outfits.test.mjs tests/weather-client.test.mjs
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_weather_api.py'
```

## Proje yapısı

```text
.
├── backend/       # FastAPI uygulaması ve API uç noktaları
├── assets/        # Uygulama görselleri ve fontlar
├── css/           # Sayfa ve bileşen stilleri
├── js/            # Dolap, kombin, hava durumu ve görsel eşleştirme mantığı
├── pages/         # Arayüz sayfaları
├── tests/         # JavaScript ve Python testleri
├── index.html     # Uygulama giriş sayfası
└── requirements.txt
```
