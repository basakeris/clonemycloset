
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from backend import weather_api


class WeatherApiTests(unittest.TestCase):
    def setUp(self):
        with weather_api._cache_lock:
            weather_api._cache.clear()

    @patch('backend.weather_api._fetch_json')
    def test_weather_fields_are_normalized_and_cached(self, fetch):
        fetch.return_value = {
            'timezone': 'Europe/Istanbul',
            'current': {
                'temperature_2m': 12.5,
                'apparent_temperature': 10.0,
                'precipitation_probability': 60,
                'weather_code': 61,
                'wind_speed_10m': 24.0,
                'time': '2026-10-12T14:00'
            }
        }
        first = weather_api.get_weather(41.0082, 28.9784, 'İstanbul')
        second = weather_api.get_weather(41.0083, 28.9783, 'İstanbul, Türkiye')
        self.assertEqual(first['temperature'], 12.5)
        self.assertEqual(first['apparentTemperature'], 10.0)
        self.assertEqual(first['precipitationProbability'], 60)
        self.assertEqual(first['windSpeed'], 24.0)
        self.assertEqual(second['city'], 'İstanbul, Türkiye')
        fetch.assert_called_once()

    @patch('backend.weather_api._fetch_json')
    def test_city_search_maps_results(self, fetch):
        fetch.return_value = {'results': [{
            'name': 'İzmir', 'admin1': 'İzmir', 'country': 'Türkiye',
            'latitude': 38.42, 'longitude': 27.14, 'timezone': 'Europe/Istanbul'
        }]}
        results = weather_api.search_locations('İzmir')
        self.assertEqual(results[0]['name'], 'İzmir')
        self.assertEqual(results[0]['timezone'], 'Europe/Istanbul')

    def test_invalid_coordinates_are_rejected(self):
        with self.assertRaises(ValueError):
            weather_api.get_weather(91, 0)

    @patch('backend.weather_api._fetch_json', side_effect=weather_api.WeatherServiceError('offline'))
    def test_weather_provider_errors_become_friendly_api_errors(self, _fetch):
        with self.assertRaises(HTTPException) as caught:
            weather_api.current_weather(41.0, 29.0, 'İstanbul', 'auto')
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn('Güncel hava durumu alınamadı', caught.exception.detail)

    @patch('backend.weather_api._fetch_json', side_effect=weather_api.WeatherServiceError('offline'))
    def test_geocoding_error_is_reported_without_crashing_app(self, _fetch):
        with self.assertRaises(HTTPException) as caught:
            weather_api.locations('İstanbul')
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn('Şehir araması', caught.exception.detail)


if __name__ == '__main__':
    unittest.main()
