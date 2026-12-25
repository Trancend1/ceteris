"""Pengiriman HTTP webhook gate tanpa akses ke jaringan internal (F-L06; phase22-usulan.md I-9).

Pengguna memilih alamat webhook, sedangkan worker yang mengirim. Karena itu, kecuali
`CETERIS_WEBHOOK_ALLOW_PRIVATE` aktif:

- host yang salah satu alamatnya bukan alamat publik ditolak saat pengiriman;
- koneksi dibuka ke alamat yang sudah diperiksa, bukan ke hasil DNS kedua (DNS rebinding),
  sementara SNI, verifikasi sertifikat, dan header Host tetap memakai nama host.

Redirect tidak diikuti dan proxy dari variabel lingkungan tidak dipakai.
"""

from __future__ import annotations

import http.client
import ipaddress
import socket
import ssl
from urllib.parse import urlsplit

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
# Prefiks IPv6 yang membungkus alamat IPv4 (NAT64, 6to4); bisa menunjuk ke alamat privat.
EMBEDDED_IPV4 = (ipaddress.ip_network("64:ff9b::/96"), ipaddress.ip_network("2002::/16"))


class WebhookBlocked(ValueError):
    """Tujuan webhook tidak diizinkan; mencoba ulang tidak berguna."""


def is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address)
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            return is_public(str(ip.ipv4_mapped))
        if ip.is_site_local or any(ip in network for network in EMBEDDED_IPV4):
            return False
    return ip.is_global and not ip.is_multicast


def check_target(url: str, allow_private: bool) -> None:
    """Penolakan dini tanpa DNS saat kebijakan disimpan; `post` memeriksa lagi alamatnya."""
    if allow_private:
        return
    parts = urlsplit(url)
    host = (parts.hostname or "").rstrip(".")
    if parts.scheme != "https":
        raise WebhookBlocked("webhook harus https")
    try:
        public = is_public(host)
    except ValueError:  # nama host, bukan alamat IP
        public = host != "localhost" and not host.endswith(".localhost")
    if not public:
        raise WebhookBlocked("webhook tidak boleh mengarah ke alamat lokal atau privat")


def resolve(host: str, port: int, allow_private: bool) -> list[str]:
    """Alamat host tanpa duplikat, menurut urutan DNS. Satu alamat non-publik menolak semuanya."""
    found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    addresses = list(dict.fromkeys(str(info[4][0]) for info in found))
    if not allow_private and not all(is_public(address) for address in addresses):
        raise WebhookBlocked("host webhook mengarah ke alamat lokal atau privat")
    return addresses


def _connect(addresses: list[str], port: int, timeout: float) -> socket.socket:
    error: OSError = OSError("host webhook tanpa alamat")
    for address in addresses:
        try:
            return socket.create_connection((address, port), timeout=timeout)
        except OSError as err:
            error = err
    raise error


def post(
    url: str, body: bytes, headers: dict[str, str], *, allow_private: bool, timeout: float
) -> int:
    """Kirim `POST` dan kembalikan kode status; 3xx dikembalikan apa adanya."""
    check_target(url, allow_private)
    parts = urlsplit(url)
    secure = parts.scheme == "https"
    host = parts.hostname or ""
    port = parts.port or (443 if secure else 80)
    sock = _connect(resolve(host, port, allow_private), port, timeout)
    try:
        if secure:
            sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
        kind = http.client.HTTPSConnection if secure else http.client.HTTPConnection
        connection = kind(host, port, timeout=timeout)
        connection.sock = sock  # sudah tersambung: http.client tidak membuka koneksi sendiri
        path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
        connection.request("POST", path, body=body, headers=headers)
        return int(connection.getresponse().status)
    finally:
        sock.close()
