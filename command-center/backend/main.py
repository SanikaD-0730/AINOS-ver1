
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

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