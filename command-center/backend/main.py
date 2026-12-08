
import os
import platform
import shutil
import socket
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

try:
    import psutil
except ImportError:
    psutil = None

app = FastAPI(
    title="AINOS Backend API",
    description="Backend API for the AINOS desktop dashboard.",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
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
