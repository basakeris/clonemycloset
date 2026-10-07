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

## Klasör yapısı

- `index.html` : Ana uygulama arayüzü
- `backend/` : FastAPI ve `rembg` entegrasyonu
- `requirements.txt` : Python bağımlılıkları
- `pages/` : ekran planları
- `css/` : stiller
- `js/` : veri ve uygulama mantığı
- `assets/` : görseller ve fontlar
