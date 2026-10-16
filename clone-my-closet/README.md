<!-- Bu dosya, projeyi tanıtan kısa kullanım ve yapı bilgilerini içerir. -->
# CLONE MY CLOSET

Mobil boyutlu sanal dolap uygulaması. Arayüz statik HTML/CSS/JavaScript, fotoğraf arka planını kaldırma servisi Python/FastAPI ile çalışır. Kıyafet görselleri ve kombinler tarayıcının `localStorage` alanında kalır.

## Başlatma

Python 3.11–3.13 kurulu olmalıdır. Uygulamayı `file://` üzerinden açmayın; arayüzün Python API'sine erişebilmesi için FastAPI sunucusunu başlatın:

```powershell
cd clone-my-closet
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8000
```

Sonra `http://127.0.0.1:8000` adresini açın. `rembg` ilk fotoğraf işlendiğinde `u2net` modelini indirir; ilk işlem modelin boyutuna ve bağlantıya bağlı olarak daha uzun sürebilir. Kurulum ve model indirme için internet bağlantısı gerekir.

## Fotoğraf akışı

Kıyafet fotoğrafı `/api/remove-background` servisine gönderilir. Servis şeffaf arka planlı PNG döndürür; arayüz PNG'yi data URL olarak mevcut `image` alanına kaydeder. `GET /api/health` servis durumunu kontrol eder.

## Find It in My Closet

Dolap ekranındaki **Find It in My Closet** düğmesi, yüklenen fotoğrafı tarayıcıda açar. Kullanıcı fotoğrafın tamamını arayabilir veya sürükleyerek bir kıyafet alanı seçebilir; kategori seçimi aramayı o kategorideki dolap öğeleriyle sınırlar. Tam kombin modunda kıyafet alanları ayrı ayrı aranır; bulunan ve dolapta bulunmayan parçalar, ayrıca sadece dolaptaki öğelerden kurulan alternatif bir kombin gösterilir. Dosya tipi ve 15 MB boyut kontrolü yapılır.

Bu sürüm CLIP/FashionCLIP kullanmaz. Eşleştirme tarayıcıda hesaplanan renk histogramı ve en-boy oranına dayanır; güçlü/kısmi/eşleşme yok grupları kaba görsel benzerlik ipucudur, doğruluk oranı değildir. Fotoğraflar bu arama için backend'e veya üçüncü taraf servislere gönderilmez; uygulamanın mevcut dolap öğeleri (`localStorage`) dışında aday aranmaz. Uygulamada hesap/oturum ve sunucu tarafı kullanıcı izolasyonu bulunmadığından kapsam mevcut tarayıcı profilidir.

FashionCLIP, genel amaçlı CLIP'e göre moda ürünleri için daha uygun bir sonraki aşama seçeneğidir. Marqo model kartı Apache-2.0 lisansını, moda özelliklerine göre eğitimi ve Transformers.js uyumluluğunu bildirir ([model kartı](https://huggingface.co/Marqo/marqo-fashionCLIP)). Ancak bu projede Torch/Transformers çalıştırma zamanı ve model ağırlıkları bulunmadığından, büyük model indirmesi ve ek CPU/GPU bağımlılıkları bu aşamada eklenmemiştir. Gerçek embedding araması eklenirken modelin yerel çalıştırılması, indirme boyutu/ilk açılış süresi, CPU gecikmesi ve kullanıcı fotoğraflarının üçüncü tarafa gitmemesi ayrıca doğrulanmalıdır.

Find It mantık testleri:

```powershell
node --test tests/find-it.test.mjs
```

## Hava durumu ve kombin önerileri

`/api/weather/locations` şehir araması, `/api/weather` güncel hava verisi sağlar. Bu uçlar Open-Meteo Forecast ve Geocoding servislerini kullanır; API anahtarı frontend'e veya depoya konmaz. Hava verisi sunucu belleğinde 15 dakika, şehir araması 6 saat önbelleklenir. Ekran sağlayıcı atfını gösterir.

Hava durumu serbest API'si Open-Meteo koşulları uyarınca kişisel/ticari olmayan kullanım içindir; uygulama abonelik/reklam içeren ticari bir ürüne dönüşürse ticari API lisansı kullanılmalıdır. Yanıt verileri CC BY 4.0 lisansına tabidir. Dolap fotoğrafları ve kombin önerisi için kullanılan öğe bilgileri tarayıcıda kalır; kombin motoru `js/weather-outfits.mjs` dosyasındadır.

Kontrolleri çalıştırmak için:

```powershell
node --test tests/weather-outfits.test.mjs tests/weather-client.test.mjs
.\.venv\Scripts\python.exe -m unittest discover -s tests -p 'test_weather_api.py'
```

## Klasör yapısı

- `index.html` : Ana uygulama arayüzü
- `backend/` : FastAPI ve `rembg` entegrasyonu
- `requirements.txt` : Python bağımlılıkları
- `pages/` : ekran planları
- `css/` : stiller
- `js/` : veri ve uygulama mantığı
- `assets/` : görseller ve fontlar
