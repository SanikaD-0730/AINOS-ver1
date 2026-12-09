
import os
import platform
import shutil
import socket
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend import system_controls, weather

try:
    import psutil
except ImportError:
    psutil = None

app = FastAPI(
    title="AINOS Backend API",
    description="Backend API for the AINOS desktop dashboard.",
    version="0.3.0",
)

_DEFAULT_CORS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
_ENV_CORS = [
    origin.strip()
    for origin in os.environ.get("AINOS_CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ENV_CORS or _DEFAULT_CORS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# In-memory demo state. This resets when the backend restarts.
AGENTS = {
    "demo-research-agent": {
        "id": "demo-research-agent",
        "name": "Demo Research Agent",
        "status": "Idle",
    }
}

MCP_CONNECTIONS = {
    "demo-mcp": {
        "id": "demo-mcp",
        "name": "Demo MCP Server",
        "status": "Disconnected",
        "mode": "demo",
    }
}

LAST_NETWORK_SAMPLE = {
    "time": None,
    "sent": 0,
    "received": 0,
}


def find_agent(agent_id: str):
    agent = AGENTS.get(agent_id)

    if agent is None:
        raise HTTPException(
            status_code=404,
            detail=f"Agent '{agent_id}' was not found.",
        )

    return agent


def find_mcp_connection(connection_id: str):
    connection = MCP_CONNECTIONS.get(connection_id)

    if connection is None:
        raise HTTPException(
            status_code=404,
            detail=f"MCP connection '{connection_id}' was not found.",
        )

    return connection


@app.get("/")
def read_root():
    return {
        "application": "AINOS Backend",
        "status": "running",
        "version": "0.3.0",
    }


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "ainos-backend",
        "version": "0.3.0",
    }


@app.get("/system/overview")
def get_system_overview():
    """Return read-only device metrics for the local dashboard."""
    system_drive = os.environ.get("SystemDrive")
    disk_root = (system_drive + os.sep) if system_drive else (Path.home().anchor or os.path.sep)
    disk_usage = shutil.disk_usage(disk_root)

    cpu_usage = None
    logical_cores = os.cpu_count()
    physical_cores = None
    frequency_mhz = None
    memory = {
        "percent": None,
        "used_bytes": None,
        "total_bytes": None,
    }
    uptime_seconds = None
    processes = []
    receive_rate = None
    send_rate = None

    if psutil is not None:
        cpu_usage = psutil.cpu_percent(interval=0.1)
        logical_cores = psutil.cpu_count(logical=True) or logical_cores
        physical_cores = psutil.cpu_count(logical=False)
        cpu_frequency = psutil.cpu_freq()
        frequency_mhz = cpu_frequency.current if cpu_frequency else None

        virtual_memory = psutil.virtual_memory()
        memory = {
            "percent": virtual_memory.percent,
            "used_bytes": virtual_memory.used,
            "total_bytes": virtual_memory.total,
        }
        uptime_seconds = max(0, int(time.time() - psutil.boot_time()))

        counters = psutil.net_io_counters()
        sample_time = time.monotonic()
        if counters is not None:
            previous_time = LAST_NETWORK_SAMPLE["time"]
            elapsed = sample_time - previous_time if previous_time else 0
            if elapsed > 0:
                receive_rate = max(0, counters.bytes_recv - LAST_NETWORK_SAMPLE["received"]) / elapsed
                send_rate = max(0, counters.bytes_sent - LAST_NETWORK_SAMPLE["sent"]) / elapsed
            else:
                receive_rate = 0
                send_rate = 0
            LAST_NETWORK_SAMPLE.update({
                "time": sample_time,
                "sent": counters.bytes_sent,
                "received": counters.bytes_recv,
            })

        for process in psutil.process_iter(["name", "memory_percent"]):
            try:
                details = process.info
                processes.append({
                    "name": details.get("name") or "Unknown process",
                    "memory_percent": details.get("memory_percent"),
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                continue
        processes.sort(key=lambda item: item["memory_percent"] or 0, reverse=True)

    return {
        "metrics_available": psutil is not None,
        "hostname": socket.gethostname(),
        "os_name": platform.system() + " " + platform.release(),
        "architecture": platform.machine(),
        "processor": platform.processor() or platform.machine(),
        "uptime_seconds": uptime_seconds,
        "cpu": {
            "usage_percent": cpu_usage,
            "logical_cores": logical_cores,
            "physical_cores": physical_cores,
            "frequency_mhz": frequency_mhz,
        },
        "memory": memory,
        "disk": {
            "path": disk_root,
            "percent": disk_usage.used / disk_usage.total * 100 if disk_usage.total else None,
            "used_bytes": disk_usage.used,
            "total_bytes": disk_usage.total,
        },
        "network": {
            "receive_bytes_per_sec": receive_rate,
            "send_bytes_per_sec": send_rate,
        },
        "processes": processes[:8],
    }


@app.get("/agents")
def get_agents():
    return {
        "agents": list(AGENTS.values()),
        "count": len(AGENTS),
    }


@app.post("/agents/{agent_id}/run")
def run_agent(agent_id: str, payload: dict | None = None):
    agent = find_agent(agent_id)
    agent["status"] = "Running"

    return {
        "message": f"{agent['name']} started.",
        "agent": agent,
        "task": (payload or {}).get("task"),
        "mode": "demo",
    }


@app.post("/agents/{agent_id}/pause")
def pause_agent(agent_id: str):
    agent = find_agent(agent_id)

    if agent["status"] != "Running":
        raise HTTPException(
            status_code=409,
            detail=f"Cannot pause an agent with status '{agent['status']}'.",
        )

    agent["status"] = "Paused"

    return {
        "message": f"{agent['name']} paused.",
        "agent": agent,
        "mode": "demo",
    }


@app.post("/agents/{agent_id}/stop")
def stop_agent(agent_id: str):
    agent = find_agent(agent_id)
    agent["status"] = "Stopped"

    return {
        "message": f"{agent['name']} stopped.",
        "agent": agent,
        "mode": "demo",
    }


@app.get("/mcp/connections")
def get_mcp_connections():
    return {
        "connections": list(MCP_CONNECTIONS.values()),
        "count": len(MCP_CONNECTIONS),
    }


@app.post("/mcp/connections/{connection_id}/connect")
def connect_mcp(connection_id: str):
    connection = find_mcp_connection(connection_id)
    connection["status"] = "Connected"

    return {
        "message": f"{connection['name']} connected.",
        "connection": connection,
        "mode": "demo",
    }


@app.post("/mcp/connections/{connection_id}/disconnect")
def disconnect_mcp(connection_id: str):
    connection = find_mcp_connection(connection_id)
    connection["status"] = "Disconnected"

    return {
        "message": f"{connection['name']} disconnected.",
        "connection": connection,
        "mode": "demo",
    }


# ---------------------------------------------------------------------------
# Live Weather (Pune, Maharashtra, India)
# ---------------------------------------------------------------------------

@app.get("/weather/current")
@app.get("/weather/pune")
def read_pune_weather(refresh: bool = False):
    return weather.get_pune_weather(force_refresh=refresh)


# ---------------------------------------------------------------------------
# Native System Control Center
# ---------------------------------------------------------------------------

class WifiConnectRequest(BaseModel):
    ssid: str = Field(..., min_length=1, max_length=32)
    password: str | None = Field(default=None, max_length=128)


class BluetoothToggleRequest(BaseModel):
    enabled: bool


class BluetoothConnectRequest(BaseModel):
    device_id: str = Field(..., min_length=4, max_length=240)


class BrightnessRequest(BaseModel):
    level: int = Field(..., ge=0, le=100)


class VolumeRequest(BaseModel):
    level: int | None = Field(default=None, ge=0, le=100)
    muted: bool | None = None


@app.get("/system/control-center")
def read_control_center():
    return system_controls.get_control_center_snapshot()


@app.get("/system/wifi")
def read_wifi_status():
    return system_controls.get_wifi_status()


@app.get("/system/wifi/networks")
def read_wifi_networks():
    return system_controls.scan_wifi_networks()


@app.post("/system/wifi/connect")
def post_wifi_connect(body: WifiConnectRequest):
    try:
        return system_controls.connect_wifi(body.ssid, body.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/system/wifi/disconnect")
def post_wifi_disconnect():
    return system_controls.disconnect_wifi()


@app.get("/system/bluetooth")
def read_bluetooth_status():
    return system_controls.get_bluetooth_status()


@app.post("/system/bluetooth/toggle")
def post_bluetooth_toggle(body: BluetoothToggleRequest):
    return system_controls.toggle_bluetooth(body.enabled)


@app.post("/system/bluetooth/scan")
def post_bluetooth_scan():
    return system_controls.scan_bluetooth_devices()


@app.post("/system/bluetooth/connect")
def post_bluetooth_connect(body: BluetoothConnectRequest):
    try:
        return system_controls.connect_bluetooth_device(body.device_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/system/brightness")
def read_brightness():
    return system_controls.get_brightness()


@app.post("/system/brightness")
def post_brightness(body: BrightnessRequest):
    try:
        return system_controls.set_brightness(body.level)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/system/volume")
def read_volume():
    return system_controls.get_volume()


@app.post("/system/volume")
def post_volume(body: VolumeRequest):
    if body.level is None and body.muted is None:
        raise HTTPException(status_code=400, detail="Provide 'level' and/or 'muted'.")
    try:
        return system_controls.set_volume(level=body.level, muted=body.muted)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
