"""Serve the local Plunger Yard workspace. Run with Python 3."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class GameFiles(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Browser module caches can retain earlier physics while tuning locally.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    serve_file = partial(GameFiles, directory=str(root))
    try:
        with ThreadingHTTPServer(("127.0.0.1", 8765), serve_file) as server:
            print("Plunger Yard is ready at http://localhost:8765/  (Ctrl+C to stop)", flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except OSError as error:
        raise SystemExit(f"Could not start Plunger Yard on port 8765. {error}")
