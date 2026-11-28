"""Tiny static server for the local demo (no dependencies)."""
import http.server
import os
import socketserver

PORT = 8765
HERE = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HERE, **kwargs)


if __name__ == "__main__":
    with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
        print(f"RISA Growth Center demo: http://127.0.0.1:{PORT}/index.html")
        print("Press Ctrl+C to stop.")
        httpd.serve_forever()
