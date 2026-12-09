"""Native OS system controls for Wi-Fi, Bluetooth, brightness, volume, and power."""

from __future__ import annotations

import json
import os
import platform
import re
import socket
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape as xml_escape

import psutil

IS_WINDOWS = platform.system() == "Windows"
IS_LINUX = platform.system() == "Linux"
WIN_HELPER_PATH = Path(__file__).with_name("win_helpers.ps1")

VALID_BT_ID_RE = re.compile(r"^[A-Za-z0-9#:{}._\\/\-]{4,240}$")


def _classify_status_type(supported: bool, error: str | None) -> str:
    if not error:
        return "ok" if supported else "unsupported"
    low = error.lower()
    if any(tok in low for tok in ("permission", "access is denied", "denied", "not authorized", "elevation", "polkit", "privilege")):
        return "permission_required"
    if not supported or any(tok in low for tok in ("unsupported", "not supported", "no wireless", "no bluetooth", "no linux backlight", "unavailable")):
        return "unsupported"
    return "error"


def _with_status_type(payload: dict[str, Any]) -> dict[str, Any]:
    if "status_type" not in payload:
        payload["status_type"] = _classify_status_type(bool(payload.get("supported", True)), payload.get("error"))
    return payload


def _run_cmd(args: list[str], timeout: float = 10.0) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        shell=False,
    )


def _run_win_helper(action: str, **params: str | int) -> dict[str, Any]:
    cmd = [
        "powershell",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        str(WIN_HELPER_PATH),
        "-Action",
        action,
    ]
    for key, value in params.items():
        if value is not None and value != "":
            cmd.extend([f"-{key}", str(value)])

    proc = _run_cmd(cmd, timeout=20.0)
    raw = (proc.stdout or "").strip()
    if proc.returncode != 0 or not raw:
        err = (proc.stderr or proc.stdout or f"Helper failed with exit code {proc.returncode}").strip()
        raise RuntimeError(err)
    return json.loads(raw.splitlines()[-1])


# ---------------------------------------------------------------------------
# Wi-Fi
# ---------------------------------------------------------------------------

def _parse_netsh_interfaces(output: str) -> dict[str, Any]:
    data: dict[str, str] = {}
    for line in output.splitlines():
        if ":" not in line:
            continue
        key, val = line.split(":", 1)
        data[key.strip().lower()] = val.strip()

    if "there is no wireless interface" in output.lower() or not data:
        return {
            "supported": False,
            "enabled": False,
            "state": "Unavailable",
            "interface_name": None,
            "ssid": None,
            "signal_percent": None,
            "authentication": None,
            "band": None,
        }

    state_raw = data.get("state", "disconnected").lower()
    connected = state_raw == "connected"
    signal_raw = data.get("signal", "").rstrip("%").strip()
    signal_pct = int(signal_raw) if signal_raw.isdigit() else None
    ssid = data.get("ssid") if connected and data.get("ssid") else None

    return {
        "supported": True,
        "enabled": state_raw != "software off" and "powered off" not in state_raw,
        "state": data.get("state", "disconnected").capitalize(),
        "interface_name": data.get("name"),
        "ssid": ssid,
        "signal_percent": signal_pct,
        "authentication": data.get("authentication") if connected else None,
        "band": data.get("band") if connected else None,
    }


def _get_saved_wifi_profiles_windows() -> set[str]:
    proc = _run_cmd(["netsh", "wlan", "show", "profiles"])
    profiles: set[str] = set()
    for line in proc.stdout.splitlines():
        if "All User Profile" in line and ":" in line:
            _, name = line.split(":", 1)
            cleaned = name.strip()
            if cleaned:
                profiles.add(cleaned)
    return profiles


def _parse_netsh_networks(output: str, connected_ssid: str | None, saved_profiles: set[str]) -> list[dict[str, Any]]:
    by_ssid: dict[str, dict[str, Any]] = {}
    current_ssid: str | None = None
    current_auth = ""
    current_enc = ""

    for raw_line in output.splitlines():
        line = raw_line.strip()
        ssid_match = re.match(r"^SSID\s+\d+\s*:\s*(.*)$", line)
        if ssid_match:
            name = ssid_match.group(1).strip()
            current_ssid = name if name else None
            current_auth = ""
            current_enc = ""
            if current_ssid and current_ssid not in by_ssid:
                by_ssid[current_ssid] = {
                    "ssid": current_ssid,
                    "signal_percent": 0,
                    "authentication": "",
                    "encryption": "",
                    "is_saved": current_ssid in saved_profiles,
                    "is_connected": current_ssid == connected_ssid,
                }
            continue

        if not current_ssid or ":" not in line:
            continue

        key, val = [part.strip() for part in line.split(":", 1)]
        low_key = key.lower()
        if low_key == "authentication":
            current_auth = val
            by_ssid[current_ssid]["authentication"] = val
        elif low_key == "encryption":
            current_enc = val
            by_ssid[current_ssid]["encryption"] = val
        elif low_key == "signal":
            sig_digits = val.rstrip("%").strip()
            if sig_digits.isdigit():
                sig = int(sig_digits)
                if sig > by_ssid[current_ssid]["signal_percent"]:
                    by_ssid[current_ssid]["signal_percent"] = sig
            if current_auth and not by_ssid[current_ssid]["authentication"]:
                by_ssid[current_ssid]["authentication"] = current_auth
            if current_enc and not by_ssid[current_ssid]["encryption"]:
                by_ssid[current_ssid]["encryption"] = current_enc

    networks = list(by_ssid.values())
    networks.sort(
        key=lambda item: (item["is_connected"], item["signal_percent"], item["ssid"].lower()),
        reverse=True,
    )
    return networks


def _build_windows_wlan_profile_xml(ssid: str, password: str | None, auth: str) -> str:
    safe_ssid = xml_escape(ssid)
    auth_lower = (auth or "").lower()

    if not password or "open" in auth_lower:
        auth_xml = """<authentication>open</authentication>
        <encryption>none</encryption>
        <useOneX>false</useOneX>"""
        key_xml = ""
    else:
        auth_mode = "WPA3SAE" if "wpa3" in auth_lower else "WPA2PSK"
        safe_pw = xml_escape(password)
        auth_xml = f"""<authentication>{auth_mode}</authentication>
        <encryption>AES</encryption>
        <useOneX>false</useOneX>"""
        key_xml = f"""
      <sharedKey>
        <keyType>passPhrase</keyType>
        <protected>false</protected>
        <keyMaterial>{safe_pw}</keyMaterial>
      </sharedKey>"""

    return f"""<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>{safe_ssid}</name>
  <SSIDConfig>
    <SSID>
      <name>{safe_ssid}</name>
    </SSID>
  </SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>manual</connectionMode>
  <MSM>
    <security>
      <authEncryption>
        {auth_xml}
      </authEncryption>{key_xml}
    </security>
  </MSM>
</WLANProfile>
"""


def get_wifi_status() -> dict[str, Any]:
    if IS_WINDOWS:
        try:
            proc = _run_cmd(["netsh", "wlan", "show", "interfaces"])
            if proc.returncode != 0 and "there is no wireless interface" not in (proc.stdout + proc.stderr).lower():
                return {"supported": False, "enabled": False, "state": "Unavailable", "error": (proc.stderr or proc.stdout).strip()}
            status = _parse_netsh_interfaces(proc.stdout)
            status["error"] = None
            return status
        except Exception as exc:
            return {"supported": False, "enabled": False, "state": "Error", "error": str(exc)}

    if IS_LINUX:
        try:
            radio = _run_cmd(["nmcli", "radio", "wifi"])
            enabled = radio.stdout.strip().lower() == "enabled"
            active = _run_cmd(["nmcli", "-t", "-f", "ACTIVE,SSID,SIGNAL,SECURITY", "dev", "wifi"])
            ssid = None
            signal = None
            auth = None
            for line in active.stdout.splitlines():
                parts = line.split(":")
                if len(parts) >= 4 and parts[0] == "yes":
                    ssid = parts[1] or None
                    signal = int(parts[2]) if parts[2].isdigit() else None
                    auth = parts[3] or None
                    break
            return {
                "supported": radio.returncode == 0,
                "enabled": enabled,
                "state": "Connected" if ssid else ("Disconnected" if enabled else "Disabled"),
                "interface_name": "wlan",
                "ssid": ssid,
                "signal_percent": signal,
                "authentication": auth,
                "band": None,
                "error": None if radio.returncode == 0 else (radio.stderr or "nmcli unavailable").strip(),
            }
        except FileNotFoundError:
            return {"supported": False, "enabled": False, "state": "Unavailable", "error": "NetworkManager (nmcli) is not installed."}

    return {"supported": False, "enabled": False, "state": "Unsupported", "error": f"Unsupported OS: {platform.system()}"}


def scan_wifi_networks() -> dict[str, Any]:
    status = get_wifi_status()
    if not status.get("supported"):
        return {"supported": False, "networks": [], "status": status, "error": status.get("error")}

    if IS_WINDOWS:
        try:
            saved = _get_saved_wifi_profiles_windows()
            proc = _run_cmd(["netsh", "wlan", "show", "networks", "mode=bssid"])
            if proc.returncode != 0:
                return {"supported": True, "networks": [], "status": status, "error": (proc.stderr or proc.stdout).strip()}
            networks = _parse_netsh_networks(proc.stdout, status.get("ssid"), saved)
            return {"supported": True, "networks": networks, "status": status, "error": None}
        except Exception as exc:
            return {"supported": True, "networks": [], "status": status, "error": str(exc)}

    if IS_LINUX:
        try:
            proc = _run_cmd(["nmcli", "-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "dev", "wifi", "list", "--rescan", "yes"], timeout=12.0)
            by_ssid: dict[str, dict[str, Any]] = {}
            for line in proc.stdout.splitlines():
                parts = line.split(":")
                if len(parts) < 4 or not parts[1]:
                    continue
                ssid = parts[1]
                sig = int(parts[2]) if parts[2].isdigit() else 0
                if ssid not in by_ssid or sig > by_ssid[ssid]["signal_percent"]:
                    by_ssid[ssid] = {
                        "ssid": ssid,
                        "signal_percent": sig,
                        "authentication": parts[3] or "Open",
                        "encryption": "",
                        "is_saved": False,
                        "is_connected": parts[0] == "*",
                    }
            networks = sorted(by_ssid.values(), key=lambda x: (x["is_connected"], x["signal_percent"]), reverse=True)
            return {"supported": True, "networks": networks, "status": status, "error": None}
        except Exception as exc:
            return {"supported": True, "networks": [], "status": status, "error": str(exc)}

    return {"supported": False, "networks": [], "status": status, "error": "Unsupported OS"}


def _validate_ssid(ssid: str) -> str:
    cleaned = ssid.strip()
    if not cleaned or len(cleaned.encode("utf-8")) > 32:
        raise ValueError("SSID must be between 1 and 32 bytes.")
    if any(ord(ch) < 32 for ch in cleaned):
        raise ValueError("SSID contains invalid control characters.")
    return cleaned


def connect_wifi(ssid: str, password: str | None = None) -> dict[str, Any]:
    clean_ssid = _validate_ssid(ssid)

    if IS_WINDOWS:
        scan = scan_wifi_networks()
        saved = _get_saved_wifi_profiles_windows()
        target_net = next((n for n in scan.get("networks", []) if n["ssid"] == clean_ssid), None)
        auth = target_net.get("authentication", "") if target_net else ""
        is_open = "open" in auth.lower()

        if password is not None and password != "":
            xml_body = _build_windows_wlan_profile_xml(clean_ssid, password, auth or "WPA2-Personal")
            temp_path: str | None = None
            try:
                with tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False, encoding="utf-8") as tmp:
                    tmp.write(xml_body)
                    temp_path = tmp.name
                add_proc = _run_cmd(["netsh", "wlan", "add", "profile", f"filename={temp_path}", "user=current"])
                if add_proc.returncode != 0:
                    return {
                        "connected": False,
                        "ssid": clean_ssid,
                        "message": (add_proc.stderr or add_proc.stdout or "Failed to register WLAN profile.").strip(),
                        "status": get_wifi_status(),
                    }
            finally:
                if temp_path and os.path.exists(temp_path):
                    os.remove(temp_path)
        elif clean_ssid not in saved and not is_open:
            return {
                "connected": False,
                "ssid": clean_ssid,
                "requires_password": True,
                "message": f"Password required to connect to '{clean_ssid}'.",
                "status": get_wifi_status(),
            }
        elif clean_ssid not in saved and is_open:
            xml_body = _build_windows_wlan_profile_xml(clean_ssid, None, "Open")
            temp_path = None
            try:
                with tempfile.NamedTemporaryFile("w", suffix=".xml", delete=False, encoding="utf-8") as tmp:
                    tmp.write(xml_body)
                    temp_path = tmp.name
                _run_cmd(["netsh", "wlan", "add", "profile", f"filename={temp_path}", "user=current"])
            finally:
                if temp_path and os.path.exists(temp_path):
                    os.remove(temp_path)

        conn_proc = _run_cmd(["netsh", "wlan", "connect", f"name={clean_ssid}", f"ssid={clean_ssid}"])
        if conn_proc.returncode != 0:
            return {
                "connected": False,
                "ssid": clean_ssid,
                "message": (conn_proc.stderr or conn_proc.stdout or "Windows rejected Wi-Fi connection request.").strip(),
                "status": get_wifi_status(),
            }

        # Verify OS confirms connection to requested SSID before claiming success.
        deadline = time.monotonic() + 8.0
        latest = get_wifi_status()
        while time.monotonic() < deadline:
            latest = get_wifi_status()
            if latest.get("state", "").lower() == "connected" and latest.get("ssid") == clean_ssid:
                return {
                    "connected": True,
                    "ssid": clean_ssid,
                    "message": f"Connected to {clean_ssid}.",
                    "status": latest,
                }
            time.sleep(0.75)

        return {
            "connected": False,
            "ssid": clean_ssid,
            "message": f"OS did not confirm connection to '{clean_ssid}' (check passphrase or signal).",
            "status": latest,
        }

    if IS_LINUX:
        args = ["nmcli", "dev", "wifi", "connect", clean_ssid]
        if password:
            args.extend(["password", password])
        proc = _run_cmd(args, timeout=15.0)
        latest = get_wifi_status()
        ok = proc.returncode == 0 and latest.get("ssid") == clean_ssid
        return {
            "connected": ok,
            "ssid": clean_ssid,
            "message": f"Connected to {clean_ssid}." if ok else (proc.stderr or proc.stdout or "Connection failed.").strip(),
            "status": latest,
        }

    return {"connected": False, "ssid": clean_ssid, "message": "Wi-Fi control unsupported on this OS.", "status": get_wifi_status()}


def disconnect_wifi() -> dict[str, Any]:
    if IS_WINDOWS:
        proc = _run_cmd(["netsh", "wlan", "disconnect"])
        time.sleep(0.5)
        latest = get_wifi_status()
        ok = proc.returncode == 0 and latest.get("state", "").lower() != "connected"
        return {
            "disconnected": ok,
            "message": "Wi-Fi disconnected." if ok else (proc.stderr or proc.stdout or "Failed to disconnect.").strip(),
            "status": latest,
        }
    if IS_LINUX:
        proc = _run_cmd(["nmcli", "radio", "wifi", "off"])
        latest = get_wifi_status()
        return {"disconnected": proc.returncode == 0, "message": "Wi-Fi turned off." if proc.returncode == 0 else proc.stderr.strip(), "status": latest}
    return {"disconnected": False, "message": "Unsupported OS", "status": get_wifi_status()}


# ---------------------------------------------------------------------------
# Bluetooth
# ---------------------------------------------------------------------------

def get_bluetooth_status() -> dict[str, Any]:
    if IS_WINDOWS:
        try:
            return _run_win_helper("bt-status")
        except Exception as exc:
            return {"supported": False, "enabled": False, "state": "Error", "devices": [], "error": str(exc)}
    if IS_LINUX:
        try:
            proc = _run_cmd(["bluetoothctl", "show"])
            if proc.returncode != 0:
                return {"supported": False, "enabled": False, "state": "Unavailable", "devices": [], "error": "No Bluetooth controller found."}
            powered = "Powered: yes" in proc.stdout
            devs_proc = _run_cmd(["bluetoothctl", "devices"])
            devices = []
            for line in devs_proc.stdout.splitlines():
                m = re.match(r"^Device\s+([0-9A-Fa-f:]{17})\s+(.*)$", line.strip())
                if m:
                    mac, name = m.group(1), m.group(2)
                    info = _run_cmd(["bluetoothctl", "info", mac]).stdout
                    devices.append({
                        "id": mac,
                        "name": name,
                        "paired": "Paired: yes" in info,
                        "connected": "Connected: yes" in info,
                        "can_pair": "Paired: no" in info,
                        "kind": "classic",
                    })
            return {"supported": True, "enabled": powered, "state": "On" if powered else "Off", "devices": devices, "error": None}
        except FileNotFoundError:
            return {"supported": False, "enabled": False, "state": "Unavailable", "devices": [], "error": "bluetoothctl is not installed."}
    return {"supported": False, "enabled": False, "state": "Unsupported", "devices": [], "error": "Unsupported OS"}


def toggle_bluetooth(enabled: bool) -> dict[str, Any]:
    if IS_WINDOWS:
        try:
            return _run_win_helper("bt-toggle", Enabled="true" if enabled else "false")
        except Exception as exc:
            return {"supported": False, "enabled": False, "state": "Error", "devices": [], "error": str(exc)}
    if IS_LINUX:
        proc = _run_cmd(["bluetoothctl", "power", "on" if enabled else "off"])
        status = get_bluetooth_status()
        if proc.returncode != 0:
            status["error"] = (proc.stderr or proc.stdout or "Failed to toggle Bluetooth.").strip()
        return status
    return {"supported": False, "enabled": False, "state": "Unsupported", "devices": [], "error": "Unsupported OS"}


def scan_bluetooth_devices() -> dict[str, Any]:
    if IS_WINDOWS:
        try:
            return _run_win_helper("bt-scan")
        except Exception as exc:
            return {"supported": False, "enabled": False, "devices": [], "error": str(exc)}
    if IS_LINUX:
        try:
            _run_cmd(["bluetoothctl", "--timeout", "4", "scan", "on"], timeout=7.0)
            return get_bluetooth_status()
        except Exception as exc:
            status = get_bluetooth_status()
            status["error"] = str(exc)
            return status
    return {"supported": False, "enabled": False, "devices": [], "error": "Unsupported OS"}


def connect_bluetooth_device(device_id: str) -> dict[str, Any]:
    cleaned = device_id.strip()
    if not VALID_BT_ID_RE.match(cleaned):
        raise ValueError("Invalid Bluetooth device identifier.")

    if IS_WINDOWS:
        try:
            return _run_win_helper("bt-connect", DeviceId=cleaned)
        except Exception as exc:
            return {"success": False, "connected": False, "paired": False, "message": str(exc)}
    if IS_LINUX:
        info = _run_cmd(["bluetoothctl", "info", cleaned]).stdout
        if "Paired: yes" not in info:
            pair_proc = _run_cmd(["bluetoothctl", "pair", cleaned], timeout=12.0)
            if pair_proc.returncode != 0:
                return {"success": False, "connected": False, "paired": False, "message": (pair_proc.stderr or pair_proc.stdout).strip()}
        conn_proc = _run_cmd(["bluetoothctl", "connect", cleaned], timeout=12.0)
        info_after = _run_cmd(["bluetoothctl", "info", cleaned]).stdout
        connected = "Connected: yes" in info_after
        return {
            "success": connected,
            "connected": connected,
            "paired": "Paired: yes" in info_after,
            "message": "Connected." if connected else (conn_proc.stderr or conn_proc.stdout or "Connection not confirmed.").strip(),
        }
    return {"success": False, "connected": False, "paired": False, "message": "Unsupported OS"}


# ---------------------------------------------------------------------------
# Brightness
# ---------------------------------------------------------------------------

def get_brightness() -> dict[str, Any]:
    if IS_WINDOWS:
        try:
            proc = _run_cmd([
                "powershell", "-NoProfile", "-Command",
                "(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1 -ExpandProperty CurrentBrightness)",
            ])
            val = proc.stdout.strip()
            if proc.returncode == 0 and val.isdigit():
                return {"supported": True, "level": int(val), "min": 0, "max": 100, "error": None}
            return {"supported": False, "level": None, "min": 0, "max": 100, "error": "Display does not support WMI brightness control."}
        except Exception as exc:
            return {"supported": False, "level": None, "min": 0, "max": 100, "error": str(exc)}

    if IS_LINUX:
        backlight_root = Path("/sys/class/backlight")
        if backlight_root.exists():
            for entry in sorted(backlight_root.iterdir()):
                cur_file = entry / "brightness"
                max_file = entry / "max_brightness"
                if cur_file.exists() and max_file.exists():
                    try:
                        cur_val = int(cur_file.read_text().strip())
                        max_val = max(1, int(max_file.read_text().strip()))
                        return {"supported": True, "level": round(cur_val / max_val * 100), "min": 0, "max": 100, "error": None}
                    except Exception as exc:
                        return {"supported": False, "level": None, "min": 0, "max": 100, "error": str(exc)}
        return {"supported": False, "level": None, "min": 0, "max": 100, "error": "No Linux backlight device exposed."}

    return {"supported": False, "level": None, "min": 0, "max": 100, "error": "Unsupported OS"}


def set_brightness(level: int) -> dict[str, Any]:
    if not 0 <= level <= 100:
        raise ValueError("Brightness level must be between 0 and 100.")

    if IS_WINDOWS:
        proc = _run_cmd([
            "powershell", "-NoProfile", "-Command",
            f"(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop) | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{{ Timeout = 1; Brightness = [byte]{level} }} | Out-Null",
        ])
        if proc.returncode != 0:
            return {"supported": False, "level": None, "min": 0, "max": 100, "error": (proc.stderr or "Display brightness change failed.").strip()}
        return get_brightness()

    if IS_LINUX:
        try:
            proc = _run_cmd(["brightnessctl", "set", f"{level}%"])
            if proc.returncode == 0:
                return get_brightness()
            return {"supported": False, "level": None, "min": 0, "max": 100, "error": (proc.stderr or "brightnessctl failed.").strip()}
        except FileNotFoundError:
            return {"supported": False, "level": None, "min": 0, "max": 100, "error": "brightnessctl is not installed."}

    return {"supported": False, "level": None, "min": 0, "max": 100, "error": "Unsupported OS"}


# ---------------------------------------------------------------------------
# Sound / Master Volume
# ---------------------------------------------------------------------------

def get_volume() -> dict[str, Any]:
    if IS_WINDOWS:
        try:
            return _run_win_helper("vol-get")
        except Exception as exc:
            return {"supported": False, "level": None, "muted": None, "error": str(exc)}

    if IS_LINUX:
        try:
            vol_p = _run_cmd(["pactl", "get-sink-volume", "@DEFAULT_SINK@"])
            mute_p = _run_cmd(["pactl", "get-sink-mute", "@DEFAULT_SINK@"])
            m = re.search(r"(\d+)%", vol_p.stdout)
            if vol_p.returncode == 0 and m:
                return {"supported": True, "level": int(m.group(1)), "muted": "yes" in mute_p.stdout.lower(), "error": None}
            return {"supported": False, "level": None, "muted": None, "error": "PulseAudio/PipeWire sink unavailable."}
        except FileNotFoundError:
            return {"supported": False, "level": None, "muted": None, "error": "pactl is not installed."}

    return {"supported": False, "level": None, "muted": None, "error": "Unsupported OS"}


def set_volume(level: int | None = None, muted: bool | None = None) -> dict[str, Any]:
    if level is not None and not 0 <= level <= 100:
        raise ValueError("Volume level must be between 0 and 100.")

    if IS_WINDOWS:
        try:
            return _run_win_helper(
                "vol-set",
                Level=level if level is not None else -1,
                Muted="" if muted is None else ("true" if muted else "false"),
            )
        except Exception as exc:
            return {"supported": False, "level": None, "muted": None, "error": str(exc)}

    if IS_LINUX:
        try:
            if level is not None:
                _run_cmd(["pactl", "set-sink-volume", "@DEFAULT_SINK@", f"{level}%"])
            if muted is not None:
                _run_cmd(["pactl", "set-sink-mute", "@DEFAULT_SINK@", "1" if muted else "0"])
            return get_volume()
        except FileNotFoundError:
            return {"supported": False, "level": None, "muted": None, "error": "pactl is not installed."}

    return {"supported": False, "level": None, "muted": None, "error": "Unsupported OS"}


# ---------------------------------------------------------------------------
# Battery & Internet Connectivity
# ---------------------------------------------------------------------------

def get_battery_status() -> dict[str, Any]:
    bat = psutil.sensors_battery()
    if bat is None:
        return {"supported": False, "percent": None, "power_plugged": None, "secs_left": None, "status": "No battery"}
    secs = bat.secsleft if bat.secsleft not in (-1, -2, psutil.POWER_TIME_UNLIMITED, psutil.POWER_TIME_UNKNOWN) else None
    state = "Charging" if bat.power_plugged and bat.percent < 100 else ("Plugged in" if bat.power_plugged else "On battery")
    return {
        "supported": True,
        "percent": round(bat.percent),
        "power_plugged": bool(bat.power_plugged),
        "secs_left": secs,
        "status": state,
    }


def get_internet_status() -> dict[str, Any]:
    active_ifs = [
        name for name, stats in psutil.net_if_stats().items()
        if stats.isup and "loopback" not in name.lower()
    ]
    internet_ok = False
    for host, port in (("8.8.8.8", 443), ("1.1.1.1", 443)):
        try:
            with socket.create_connection((host, port), timeout=1.2):
                internet_ok = True
                break
        except OSError:
            continue
    return {
        "online": internet_ok,
        "active_interfaces": active_ifs,
        "status": "Internet connected" if internet_ok else ("Local network only" if active_ifs else "Offline"),
    }


def get_control_center_snapshot() -> dict[str, Any]:
    with ThreadPoolExecutor(max_workers=6) as pool:
        f_wifi = pool.submit(get_wifi_status)
        f_bt = pool.submit(get_bluetooth_status)
        f_bri = pool.submit(get_brightness)
        f_vol = pool.submit(get_volume)
        f_bat = pool.submit(get_battery_status)
        f_net = pool.submit(get_internet_status)
        return {
            "os": f"{platform.system()} {platform.release()}",
            "wifi": _with_status_type(f_wifi.result()),
            "bluetooth": _with_status_type(f_bt.result()),
            "brightness": _with_status_type(f_bri.result()),
            "volume": _with_status_type(f_vol.result()),
            "battery": f_bat.result(),
            "internet": f_net.result(),
        }
