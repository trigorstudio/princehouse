"""Petit client du pont MCP-for-Blender (socket localhost:9876) pour l'instance ouverte.

Usage:
    python tools/blender_socket.py exec tools/build_ph_weapons.py
    python tools/blender_socket.py shot out.png [max_size]
"""
import json
import socket
import sys


def _send(payload, timeout=180):
    s = socket.create_connection(("127.0.0.1", 9876), timeout=timeout)
    s.settimeout(timeout)
    s.sendall(json.dumps(payload).encode("utf-8"))
    buf = b""
    while True:
        chunk = s.recv(65536)
        if not chunk:
            break
        buf += chunk
        try:
            json.loads(buf.decode("utf-8"))
            break
        except Exception:
            continue
    s.close()
    return json.loads(buf.decode("utf-8"))


def exec_code(code):
    return _send({"type": "execute_code", "params": {"code": code}})


def exec_file(path):
    code = "import runpy; runpy.run_path(r'%s', run_name='__main__')" % path
    return exec_code(code)


def screenshot(path, max_size=1400):
    return _send({"type": "get_viewport_screenshot", "params": {"max_size": max_size, "filepath": path, "format": "png"}})


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "exec":
        res = exec_file(sys.argv[2])
        txt = json.dumps(res)
        print(txt[-1500:])
    elif cmd == "shot":
        size = int(sys.argv[3]) if len(sys.argv) > 3 else 1400
        print(json.dumps(screenshot(sys.argv[2], size))[:400])
    else:
        print(__doc__)
