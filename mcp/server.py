#!/usr/bin/env python3
"""Dual-Mode Zero-Dependency MCP stdio Server + Dev HTTP Bridge for Pure-Code WebGPU Studio."""
import argparse
import http.server
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TIMELINE_PATH = ROOT / "script" / "timeline.json"

TOOLS = [
    {
        "name": "get_timeline",
        "description": "Read the current pure-code video timeline, beats, camera positions, and HUD state.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "update_beat",
        "description": "Update a beat's camera position, RGB accent color (0-1), or synth frequency.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "beat_id": {"type": "integer"},
                "cam_pos": {"type": "array", "items": {"type": "number"}},
                "accent": {"type": "array", "items": {"type": "number"}},
                "freq": {"type": "number"},
            },
            "required": ["beat_id"],
        },
    },
    {
        "name": "add_beat",
        "description": "Append a new beat to the timeline.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "start": {"type": "number"},
                "cam_pos": {"type": "array", "items": {"type": "number"}},
                "accent": {"type": "array", "items": {"type": "number"}},
                "freq": {"type": "number"},
            },
            "required": ["start", "cam_pos", "accent"],
        },
    },
    {
        "name": "toggle_hud",
        "description": "Enable or disable the procedural WGSL HUD overlay.",
        "inputSchema": {
            "type": "object",
            "properties": {"enabled": {"type": "boolean"}},
            "required": ["enabled"],
        },
    },
    {
        "name": "set_uniform",
        "description": "Update global timeline parameters such as duration_sec or hud_enabled.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "duration_sec": {"type": "number"},
                "hud_enabled": {"type": "boolean"},
            },
        },
    },
]


def load_timeline():
    return json.loads(TIMELINE_PATH.read_text(encoding="utf-8"))


def save_timeline(data):
    TIMELINE_PATH.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def execute_tool(name, args):
    tl = load_timeline()
    if name == "get_timeline":
        return tl
    if name == "update_beat":
        for b in tl["beats"]:
            if b["id"] == args["beat_id"]:
                for k in ("cam_pos", "accent", "freq"):
                    if k in args and args[k] is not None:
                        b[k] = args[k]
                save_timeline(tl)
                return b
        raise ValueError(f"Beat {args['beat_id']} not found")
    if name == "add_beat":
        next_id = max((b["id"] for b in tl["beats"]), default=-1) + 1
        beat = {
            "id": next_id,
            "start": float(args["start"]),
            "cam_pos": args["cam_pos"],
            "accent": args["accent"],
            "freq": float(args.get("freq", 130.81)),
        }
        tl["beats"].append(beat)
        tl["beats"].sort(key=lambda x: x["start"])
        save_timeline(tl)
        return beat
    if name == "toggle_hud":
        tl["hud_enabled"] = bool(args["enabled"])
        save_timeline(tl)
        return {"hud_enabled": tl["hud_enabled"]}
    if name == "set_uniform":
        if "duration_sec" in args and args["duration_sec"] is not None:
            tl["duration_sec"] = max(2.0, min(30.0, float(args["duration_sec"])))
        if "hud_enabled" in args and args["hud_enabled"] is not None:
            tl["hud_enabled"] = bool(args["hud_enabled"])
        save_timeline(tl)
        return tl
    raise ValueError(f"Unknown tool: {name}")


def run_mcp_stdio():
    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        req = json.loads(raw)
        req_id = req.get("id")
        method = req.get("method")
        params = req.get("params", {})
        if method == "initialize":
            res = {
                "protocolVersion": "2024-11-05",
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "pure-code-video-mcp", "version": "1.0.0"},
            }
        elif method == "tools/list":
            res = {"tools": TOOLS}
        elif method == "tools/call":
            try:
                out = execute_tool(params["name"], params.get("arguments", {}))
                res = {"content": [{"type": "text", "text": json.dumps(out)}]}
            except Exception as exc:
                res = {"isError": True, "content": [{"type": "text", "text": str(exc)}]}
        elif method == "notifications/initialized":
            continue
        else:
            res = {}
        if req_id is not None:
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": req_id, "result": res}) + "\n")
            sys.stdout.flush()


class StudioHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_POST(self):
        if self.path == "/api/mcp":
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length))
            try:
                result = execute_tool(body["name"], body.get("arguments", {}))
                payload = json.dumps({"ok": True, "result": result}).encode()
                self.send_response(200)
            except Exception as exc:
                payload = json.dumps({"ok": False, "error": str(exc)}).encode()
                self.send_response(400)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(payload)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--serve", action="store_true", help="Run HTTP studio + /api/mcp bridge")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    if args.serve:
        print(f"Studio running at http://localhost:{args.port}/")
        http.server.ThreadingHTTPServer(("127.0.0.1", args.port), StudioHandler).serve_forever()
    else:
        run_mcp_stdio()
