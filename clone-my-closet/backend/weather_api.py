"""Open-Meteo weather and geocoding endpoints with short-lived server caches."""

from __future__ import annotations

import json
import threading
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api/weather", tags=["weather"])
_CACHE_TTL_SECONDS = 15 * 60
_GEOCODE_CACHE_TTL_SECONDS = 6 * 60 * 60
_cache: dict[str, tuple[float, object]] = {}
_cache_lock = threading.Lock()


class WeatherServiceError(RuntimeError):
    pass


def _cached(key: str):
    now = time.monotonic()
    with _cache_lock:
        entry = _cache.get(key)
        if entry and entry[0] > now:
            return entry[1]
        if entry:
            _cache.pop(key, None)
    return None


def _cache_value(key: str, value: object, ttl: int) -> object:
    with _cache_lock:
        _cache[key] = (time.monotonic() + ttl, value)
    return value


def _fetch_json(base_url: str, params: dict[str, str]) -> dict:
    request = Request(
        f"{base_url}?{urlencode(params)}",
        headers={"User-Agent": "CloneMyCloset/1.0 (weather feature)"},
    )
    try:
        with urlopen(request, timeout=8) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, OSError, json.JSONDecodeError) as error:
        raise WeatherServiceError("Hava durumu servisine şu anda ulaşılamıyor.") from error
    if not isinstance(payload, dict) or payload.get("error"):
        reason = payload.get("reason") if isinstance(payload, dict) else None
        raise WeatherServiceError(reason or "Hava durumu verisi okunamadı.")
    return payload


def search_locations(city: str) -> list[dict]:
    cleaned = " ".join(city.strip().split())
    if len(cleaned) < 2:
        raise ValueError("Şehir adı en az iki harf olmalı.")
    cache_key = f"geocode:{cleaned.casefold()}"
    cached = _cached(cache_key)
    if cached is not None:
        return cached
    payload = _fetch_json(
        "https://geocoding-api.open-meteo.com/v1/search",
        {"name": cleaned, "count": "8", "language": "tr", "format": "json"},
    )
    results = payload.get("results") or []
    locations = [
        {
            "name": item.get("name", cleaned),
            "admin1": item.get("admin1"),
            "country": item.get("country"),
            "latitude": item["latitude"],
            "longitude": item["longitude"],
            "timezone": item.get("timezone", "auto"),
        }
        for item in results
        if isinstance(item, dict) and "latitude" in item and "longitude" in item
    ]
    return _cache_value(cache_key, locations, _GEOCODE_CACHE_TTL_SECONDS)


def get_weather(latitude: float, longitude: float, city: str = "Seçili konum", timezone: str = "auto") -> dict:
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError("Konum koordinatları geçerli değil.")
    cache_key = f"weather:{latitude:.2f}:{longitude:.2f}"
    cached = _cached(cache_key)
    if cached is not None:
        return {**cached, "city": city}

    payload = _fetch_json(
        "https://api.open-meteo.com/v1/forecast",
        {
            "latitude": f"{latitude:.5f}",
            "longitude": f"{longitude:.5f}",
            "current": "temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m",
            "timezone": timezone or "auto",
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "forecast_days": "1",
        },
    )
    current = payload.get("current")
    if not isinstance(current, dict):
        raise WeatherServiceError("Hava durumu servisi güncel koşulları döndürmedi.")
    required_fields = ("temperature_2m", "apparent_temperature", "weather_code", "wind_speed_10m")
    if any(current.get(field) is None for field in required_fields):
        raise WeatherServiceError("Hava durumu verisi eksik geldi. Lütfen tekrar deneyin.")
    result = {
        "city": city,
        "latitude": latitude,
        "longitude": longitude,
        "temperature": current["temperature_2m"],
        "apparentTemperature": current["apparent_temperature"],
        "precipitationProbability": current.get("precipitation_probability"),
        "weatherCode": current["weather_code"],
        "windSpeed": current["wind_speed_10m"],
        "time": current.get("time"),
        "timezone": payload.get("timezone", timezone or "auto"),
    }
    _cache_value(cache_key, result, _CACHE_TTL_SECONDS)
    return result


@router.get("/locations")
def locations(city: str = Query(min_length=2, max_length=80)) -> list[dict]:
    try:
        results = search_locations(city)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except WeatherServiceError as error:
        raise HTTPException(status_code=502, detail="Şehir araması şu anda başarısız. Biraz sonra tekrar deneyin.") from error
    if not results:
        raise HTTPException(status_code=404, detail="Bu şehir bulunamadı. Şehir adını kontrol edip tekrar deneyin.")
    return results


@router.get("")
def current_weather(
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    city: str = Query(default="Seçili konum", max_length=100),
    timezone: str = Query(default="auto", max_length=64),
) -> dict:
    if (latitude is None) != (longitude is None):
        raise HTTPException(status_code=422, detail="Enlem ve boylam birlikte gönderilmeli.")
    if latitude is None or longitude is None:
        raise HTTPException(status_code=422, detail="Konum izni verin veya bir şehir seçin.")
    try:
        return get_weather(latitude, longitude, city, timezone)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except WeatherServiceError as error:
        raise HTTPException(status_code=502, detail="Güncel hava durumu alınamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.") from error
