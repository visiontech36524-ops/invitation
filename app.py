from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote
import json
import os
import uuid
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "db.json"
HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "4174"))
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "wedding-admin")


def read_db():
    with DB_PATH.open("r", encoding="utf-8") as file:
        return json.load(file)


def write_db(db):
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with DB_PATH.open("w", encoding="utf-8") as file:
        json.dump(db, file, indent=2, ensure_ascii=False)


def clean_text(value, max_length):
    return " ".join(str(value or "").strip().split())[:max_length]


class WeddingHandler(SimpleHTTPRequestHandler):
    server_version = "WeddingInvitation/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length == 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def is_admin(self):
        return self.headers.get("X-Admin-Token") == ADMIN_TOKEN

    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])
        if path == "/api/health":
            self.send_json(200, {"ok": True})
            return
        if path == "/api/config":
            self.send_json(200, read_db()["config"])
            return
        if path == "/api/blessings":
            blessings = list(reversed(read_db()["blessings"][-25:]))
            self.send_json(200, blessings)
            return
        super().do_GET()

    def do_POST(self):
        path = unquote(self.path.split("?", 1)[0])
        if path != "/api/blessings":
            self.send_json(404, {"error": "API route not found"})
            return

        try:
            body = self.read_json_body()
        except json.JSONDecodeError:
            self.send_json(400, {"error": "Invalid JSON body"})
            return

        name = clean_text(body.get("name") or "Guest", 60) or "Guest"
        message = clean_text(body.get("message"), 160)
        if not message:
            self.send_json(400, {"error": "Blessing message is required"})
            return

        db = read_db()
        blessing = {
            "id": str(uuid.uuid4()),
            "name": name,
            "message": message,
            "createdAt": datetime.now(timezone.utc).isoformat()
        }
        db["blessings"].append(blessing)
        write_db(db)
        self.send_json(201, blessing)

    def do_PUT(self):
        path = unquote(self.path.split("?", 1)[0])
        if path != "/api/config":
            self.send_json(404, {"error": "API route not found"})
            return
        if not self.is_admin():
            self.send_json(401, {"error": "Missing or invalid admin token"})
            return

        try:
            body = self.read_json_body()
        except json.JSONDecodeError:
            self.send_json(400, {"error": "Invalid JSON body"})
            return

        db = read_db()
        config = db["config"]
        fields = {
            "brideName": 60,
            "groomName": 60,
            "weddingDate": 80,
            "displayDate": 80,
            "displayTime": 80,
            "venue": 140,
            "mapQuery": 140,
            "upiId": 80,
            "liveUrl": 300,
            "story": 700,
        }
        for key, limit in fields.items():
            value = clean_text(body.get(key), limit)
            if value:
                config[key] = value
        write_db(db)
        self.send_json(200, config)

    def do_DELETE(self):
        path = unquote(self.path.split("?", 1)[0])
        prefix = "/api/blessings/"
        if not path.startswith(prefix):
            self.send_json(404, {"error": "API route not found"})
            return
        if not self.is_admin():
            self.send_json(401, {"error": "Missing or invalid admin token"})
            return

        blessing_id = path[len(prefix):]
        db = read_db()
        db["blessings"] = [item for item in db["blessings"] if item["id"] != blessing_id]
        write_db(db)
        self.send_json(200, {"ok": True})


if __name__ == "__main__":
    print(f"Wedding invitation full-stack app running at http://{HOST}:{PORT}")
    print(f"Admin page: http://{HOST}:{PORT}/admin.html")
    print(f"Admin token: {ADMIN_TOKEN}")
    ThreadingHTTPServer((HOST, PORT), WeddingHandler).serve_forever()
