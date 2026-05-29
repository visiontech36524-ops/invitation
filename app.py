from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote
import cgi
import io
import json
import mimetypes
import os
import uuid
from datetime import datetime, timezone


ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "db.json"
IMAGES_DIR = ROOT / "data" / "images"
HOST = "0.0.0.0"
PORT = int(os.environ.get("PORT", "8080"))
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "wedding-admin")

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
MAX_IMAGE_SIZE = 10 * 1024 * 1024  # 10 MB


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
        if path.startswith("/api/images/"):
            filename = path[len("/api/images/"):]
            self._serve_image(filename)
            return
        super().do_GET()

    def _serve_image(self, filename):
        # Prevent path traversal
        if "/" in filename or "\\" in filename or filename.startswith("."):
            self.send_json(400, {"error": "Invalid filename"})
            return
        image_path = IMAGES_DIR / filename
        if not image_path.exists() or not image_path.is_file():
            self.send_json(404, {"error": "Image not found"})
            return
        mime_type, _ = mimetypes.guess_type(str(image_path))
        if not mime_type:
            mime_type = "application/octet-stream"
        data = image_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=31536000")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = unquote(self.path.split("?", 1)[0])
        if path == "/api/upload":
            self._handle_upload()
            return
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

    def _handle_upload(self):
        if not self.is_admin():
            self.send_json(401, {"error": "Missing or invalid admin token"})
            return

        content_type = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in content_type:
            self.send_json(400, {"error": "Expected multipart/form-data"})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        if content_length > MAX_IMAGE_SIZE:
            self.send_json(413, {"error": "File too large (max 10 MB)"})
            return

        # Parse multipart using cgi module
        environ = {
            "REQUEST_METHOD": "POST",
            "CONTENT_TYPE": content_type,
            "CONTENT_LENGTH": str(content_length),
        }
        raw_body = self.rfile.read(content_length)
        form = cgi.FieldStorage(
            fp=io.BytesIO(raw_body),
            environ=environ,
            keep_blank_values=True,
        )

        file_item = form.get("file")
        if file_item is None or not file_item.filename:
            self.send_json(400, {"error": "No file provided"})
            return

        # Validate MIME type
        file_mime = file_item.type or ""
        if file_mime not in ALLOWED_IMAGE_TYPES:
            self.send_json(400, {"error": f"Unsupported file type: {file_mime}"})
            return

        # Determine extension from original filename
        original_name = file_item.filename or ""
        ext = Path(original_name).suffix.lower()
        if ext not in ALLOWED_IMAGE_EXTENSIONS:
            # Fall back to mime-based extension
            ext_map = {
                "image/jpeg": ".jpg",
                "image/png": ".png",
                "image/webp": ".webp",
                "image/gif": ".gif",
            }
            ext = ext_map.get(file_mime, ".jpg")

        file_data = file_item.file.read()
        if len(file_data) > MAX_IMAGE_SIZE:
            self.send_json(413, {"error": "File too large (max 10 MB)"})
            return
        if len(file_data) == 0:
            self.send_json(400, {"error": "Empty file"})
            return

        IMAGES_DIR.mkdir(parents=True, exist_ok=True)
        filename = str(uuid.uuid4()) + ext
        (IMAGES_DIR / filename).write_bytes(file_data)

        url = f"/api/images/{filename}"
        self.send_json(201, {"filename": filename, "url": url})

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
        text_fields = {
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
        for key, limit in text_fields.items():
            if key in body:
                value = clean_text(body.get(key), limit)
                config[key] = value

        # Image URL fields — allow empty string to clear
        url_fields = ["bridePhotoUrl", "groomPhotoUrl", "bottomImageUrl"]
        for key in url_fields:
            if key in body:
                raw = str(body[key] or "").strip()[:500]
                config[key] = raw

        # Gallery images — full replacement when provided
        if "galleryImages" in body:
            raw_gallery = body["galleryImages"]
            if isinstance(raw_gallery, list):
                gallery = []
                for item in raw_gallery:
                    if not isinstance(item, dict):
                        continue
                    gid = str(item.get("id") or uuid.uuid4())
                    url = str(item.get("url") or "").strip()[:500]
                    caption = clean_text(item.get("caption"), 120)
                    if url:
                        gallery.append({"id": gid, "url": url, "caption": caption})
                config["galleryImages"] = gallery

        write_db(db)
        self.send_json(200, config)

    def do_DELETE(self):
        path = unquote(self.path.split("?", 1)[0])

        if path.startswith("/api/images/"):
            if not self.is_admin():
                self.send_json(401, {"error": "Missing or invalid admin token"})
                return
            filename = path[len("/api/images/"):]
            self._delete_image(filename)
            return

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

    def _delete_image(self, filename):
        if "/" in filename or "\\" in filename or filename.startswith("."):
            self.send_json(400, {"error": "Invalid filename"})
            return
        image_path = IMAGES_DIR / filename
        if not image_path.exists() or not image_path.is_file():
            self.send_json(404, {"error": "Image not found"})
            return
        image_path.unlink()
        self.send_json(200, {"ok": True})


if __name__ == "__main__":
    print(f"Wedding invitation full-stack app running at http://{HOST}:{PORT}")
    print(f"Admin page: http://{HOST}:{PORT}/admin.html")
    print(f"Admin token: {ADMIN_TOKEN}")
    ThreadingHTTPServer((HOST, PORT), WeddingHandler).serve_forever()
