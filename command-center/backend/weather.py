"""Live weather service for Pune, Maharashtra, India via Open-Meteo."""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any

PUNE_LATITUDE = 18.5204
PUNE_LONGITUDE = 73.8567
PUNE_LOCATION = "Pune, Maharashtra, India"
WEATHER_PROVIDER = "Open-Meteo (open-meteo.com)"
DEFAULT_CACHE_TTL_SECONDS = 600

OPEN_METEO_URL = (
    os.environ.get("AINOS_WEATHER_URL")
    or "https://api.open-meteo.com/v1/forecast"
    f"?latitude={PUNE_LATITUDE}&longitude={PUNE_LONGITUDE}"
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day"
    "&timezone=Asia%2FKolkata"
)

WMO_WEATHER_MAP: dict[int, tuple[str, str, str]] = {
    0: ("Clear sky", "☀", "🌙"),
    1: ("Mainly clear", "🌤", "🌙"),
    2: ("Partly cloudy", "⛅", "☁"),
    3: ("Overcast", "☁", "☁"),
    45: ("Fog", "🌫", "🌫"),
    48: ("Depositing rime fog", "🌫", "🌫"),
    51: ("Light drizzle", "🌦", "🌧"),
    53: ("Moderate drizzle", "🌦", "🌧"),
    55: ("Dense drizzle", "🌧", "🌧"),
    56: ("Freezing drizzle", "🌧", "🌧"),
    57: ("Dense freezing drizzle", "🌧", "🌧"),
    61: ("Slight rain", "🌦", "🌧"),
    63: ("Moderate rain", "🌧", "🌧"),
    65: ("Heavy rain", "🌧", "🌧"),
    66: ("Freezing rain", "🌧", "🌧"),
    67: ("Heavy freezing rain", "🌧", "🌧"),
    71: ("Slight snow", "🌨", "🌨"),
    73: ("Moderate snow", "🌨", "🌨"),
    75: ("Heavy snow", "❄", "❄"),
    77: ("Snow grains", "❄", "❄"),
    80: ("Slight rain showers", "🌦", "🌧"),
    81: ("Moderate rain showers", "🌧", "🌧"),
    82: ("Violent rain showers", "⛈", "⛈"),
    85: ("Slight snow showers", "🌨", "🌨"),
    86: ("Heavy snow showers", "❄", "❄"),
    95: ("Thunderstorm", "⛈", "⛈"),
    96: ("Thunderstorm with hail", "⛈", "⛈"),
    99: ("Thunderstorm with heavy hail", "⛈", "⛈"),
}

_WEATHER_CACHE: dict[str, Any] = {
    "fetched_at": 0.0,
    "data": None,
}


def _get_cache_ttl() -> int:
    raw = os.environ.get("AINOS_WEATHER_CACHE_SECONDS", "")
    try:
        ttl = int(raw)
        return max(60, ttl)
    except ValueError:
        return DEFAULT_CACHE_TTL_SECONDS


def describe_wmo_code(code: int | None, is_day: int | None = 1) -> tuple[str, str]:
    """Map WMO weather code and day/night flag to label and icon."""
    if code is None:
        return ("Unknown conditions", "☁")
    entry = WMO_WEATHER_MAP.get(code)
    if not entry:
        return (f"Condition code {code}", "☁")
    label, day_icon, night_icon = entry
    return (label, day_icon if is_day != 0 else night_icon)


def _fetch_open_meteo(url: str = OPEN_METEO_URL, timeout: float = 6.0) -> dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "AINOS-CommandCenter/0.4",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return payload


def clear_weather_cache() -> None:
    """Clear cached weather reading (primarily for tests)."""
    _WEATHER_CACHE["fetched_at"] = 0.0
    _WEATHER_CACHE["data"] = None


def get_pune_weather(force_refresh: bool = False) -> dict[str, Any]:
    """Return live or cached Pune weather; never fabricates sample readings."""
    now = time.monotonic()
    ttl = _get_cache_ttl()
    cached = _WEATHER_CACHE.get("data")

    if not force_refresh and cached is not None and (now - _WEATHER_CACHE["fetched_at"]) < ttl:
        return {**cached, "cached": True, "stale": False}

    try:
        raw = _fetch_open_meteo()
        current = raw.get("current")
        if not isinstance(current, dict) or current.get("temperature_2m") is None:
            raise ValueError("Weather provider returned incomplete current conditions.")

        weather_code = current.get("weather_code")
        is_day = current.get("is_day", 1)
        condition, icon = describe_wmo_code(weather_code, is_day)
        updated_iso = datetime.now(timezone.utc).astimezone().isoformat()

        reading = {
            "available": True,
            "location": "Pune",
            "state": "Maharashtra",
            "country": "India",
            "region": "Maharashtra, India",
            "provider": WEATHER_PROVIDER,
            "attribution": "Weather data by Open-Meteo.com",
            "temperature_c": current.get("temperature_2m"),
            "feels_like_c": current.get("apparent_temperature"),
            "humidity_percent": current.get("relative_humidity_2m"),
            "wind_speed_kmh": current.get("wind_speed_10m"),
            "weather_code": weather_code,
            "condition": condition,
            "icon": icon,
            "observed_at": current.get("time"),
            "updated_at": updated_iso,
            "cached": False,
            "stale": False,
            "error": None,
        }
        _WEATHER_CACHE["fetched_at"] = now
        _WEATHER_CACHE["data"] = reading
        return reading
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        if cached is not None:
            return {
                **cached,
                "cached": True,
                "stale": True,
                "error": f"Live refresh failed ({exc}). Showing last cached reading.",
            }
        return {
            "available": False,
            "location": "Pune",
            "state": "Maharashtra",
            "country": "India",
            "region": "Maharashtra, India",
            "provider": WEATHER_PROVIDER,
            "attribution": "Weather data by Open-Meteo.com",
            "temperature_c": None,
            "feels_like_c": None,
            "humidity_percent": None,
            "wind_speed_kmh": None,
            "weather_code": None,
            "condition": None,
            "icon": None,
            "observed_at": None,
            "updated_at": None,
            "cached": False,
            "stale": False,
            "error": f"Unable to reach weather service: {exc}",
        }
