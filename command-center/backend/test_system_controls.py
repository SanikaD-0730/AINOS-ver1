"""Automated tests for AINOS weather and native system-control backend."""

from __future__ import annotations

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import system_controls, weather
from backend.main import app


class SystemControlsBackendTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_health_and_overview_preserved(self) -> None:
        r_health = self.client.get("/health")
        self.assertEqual(r_health.status_code, 200)
        self.assertEqual(r_health.json()["status"], "ok")

        r_overview = self.client.get("/system/overview")
        self.assertEqual(r_overview.status_code, 200)
        self.assertIn("cpu", r_overview.json())

    def test_pune_weather_live_and_cache(self) -> None:
        weather.clear_weather_cache()
        sample_api_payload = {
            "current": {
                "time": "2026-12-09T13:15",
                "temperature_2m": 31.5,
                "apparent_temperature": 32.0,
                "relative_humidity_2m": 30,
                "wind_speed_10m": 6.4,
                "weather_code": 0,
                "is_day": 1,
            }
        }

        with patch("backend.weather._fetch_open_meteo", return_value=sample_api_payload) as mock_fetch:
            first = self.client.get("/weather/current")
            self.assertEqual(first.status_code, 200)
            body1 = first.json()
            self.assertTrue(body1["available"])
            self.assertEqual(body1["location"], "Pune")
            self.assertEqual(body1["state"], "Maharashtra")
            self.assertEqual(body1["country"], "India")
            self.assertEqual(body1["temperature_c"], 31.5)
            self.assertEqual(body1["condition"], "Clear sky")
            self.assertFalse(body1["cached"])
            self.assertEqual(mock_fetch.call_count, 1)

            second = self.client.get("/weather/pune")
            self.assertEqual(second.status_code, 200)
            body2 = second.json()
            self.assertTrue(body2["cached"])
            self.assertEqual(mock_fetch.call_count, 1)

    def test_pune_weather_offline_no_fake_data(self) -> None:
        weather.clear_weather_cache()
        with patch("backend.weather._fetch_open_meteo", side_effect=OSError("Network unreachable")):
            resp = self.client.get("/weather/pune")
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertFalse(body["available"])
            self.assertIsNone(body["temperature_c"])
            self.assertIn("Unable to reach weather service", body["error"])

    def test_netsh_parsers_and_validation(self) -> None:
        iface_text = """
        There is 1 interface on the system:
            Name                   : Wi-Fi
            State                  : connected
            SSID                   : CampusNet
            Authentication         : WPA2-Personal
            Signal                 : 84%
            Band                   : 5 GHz
        """
        parsed = system_controls._parse_netsh_interfaces(iface_text)
        self.assertTrue(parsed["supported"])
        self.assertTrue(parsed["enabled"])
        self.assertEqual(parsed["ssid"], "CampusNet")
        self.assertEqual(parsed["signal_percent"], 84)

        nets_text = """
        SSID 1 : CampusNet
            Authentication          : WPA2-Personal
            Encryption              : CCMP
            Signal                  : 84%
        SSID 2 : LabGuest
            Authentication          : Open
            Encryption              : None
            Signal                  : 42%
        """
        nets = system_controls._parse_netsh_networks(nets_text, "CampusNet", {"CampusNet"})
        self.assertEqual(len(nets), 2)
        self.assertEqual(nets[0]["ssid"], "CampusNet")
        self.assertTrue(nets[0]["is_connected"])
        self.assertTrue(nets[0]["is_saved"])
        self.assertEqual(nets[1]["ssid"], "LabGuest")
        self.assertFalse(nets[1]["is_saved"])

    def test_validation_rejects_bad_inputs(self) -> None:
        self.assertEqual(self.client.post("/system/brightness", json={"level": 150}).status_code, 422)
        self.assertEqual(self.client.post("/system/brightness", json={"level": -1}).status_code, 422)
        self.assertEqual(self.client.post("/system/volume", json={"level": 120}).status_code, 422)
        self.assertEqual(self.client.post("/system/volume", json={}).status_code, 400)
        self.assertEqual(self.client.post("/system/wifi/connect", json={"ssid": "bad\nssid"}).status_code, 400)
        self.assertEqual(self.client.post("/system/bluetooth/connect", json={"device_id": "bad;rm -rf /"}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
