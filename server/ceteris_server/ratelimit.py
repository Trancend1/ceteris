"""Pembatas percobaan login gagal (S-01, ADR 0029 KP-3).

Jendela tetap per kunci (`email:<alamat>` dan `ip:<alamat>`): setelah `max_attempts` kegagalan
dalam `window` detik, login untuk kunci itu ditolak 429 sampai jendela habis. Login berhasil
menghapus hitungan email. Redis dipakai bila `CETERIS_REDIS_URL` diisi, sehingga batas berlaku
lintas proses API; tanpa Redis, hitungan disimpan di memori proses (pengembangan dan uji).
"""

from __future__ import annotations

import threading
import time
from typing import Any, Protocol


class LoginLimiter(Protocol):
    def blocked(self, keys: list[str]) -> int:
        """Sisa detik blokir terlama di antara `keys`; 0 bila tidak diblokir."""
        ...

    def failed(self, keys: list[str]) -> None: ...

    def reset(self, key: str) -> None: ...


class MemoryLimiter:
    def __init__(self, max_attempts: int, window: int) -> None:
        self.max_attempts, self.window = max_attempts, window
        self._hits: dict[str, tuple[int, float]] = {}
        self._lock = threading.Lock()

    def _current(self, key: str, moment: float) -> tuple[int, float]:
        count, start = self._hits.get(key, (0, moment))
        return (0, moment) if moment - start >= self.window else (count, start)

    def blocked(self, keys: list[str]) -> int:
        if self.max_attempts <= 0:
            return 0
        moment = time.monotonic()
        with self._lock:
            waits = [
                int(start + self.window - moment) + 1
                for count, start in (self._current(k, moment) for k in keys)
                if count >= self.max_attempts
            ]
        return max(waits, default=0)

    def failed(self, keys: list[str]) -> None:
        moment = time.monotonic()
        with self._lock:
            for key in keys:
                count, start = self._current(key, moment)
                self._hits[key] = (count + 1, start)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


class RedisLimiter:
    PREFIX = "ceteris:login:"

    def __init__(self, max_attempts: int, window: int, connection: Any) -> None:
        self.max_attempts, self.window, self.redis = max_attempts, window, connection

    def blocked(self, keys: list[str]) -> int:
        if self.max_attempts <= 0:
            return 0
        waits = []
        for key in keys:
            count = self.redis.get(self.PREFIX + key)
            if count is not None and int(count) >= self.max_attempts:
                waits.append(max(int(self.redis.ttl(self.PREFIX + key)), 1))
        return max(waits, default=0)

    def failed(self, keys: list[str]) -> None:
        pipe = self.redis.pipeline()
        for key in keys:
            pipe.incr(self.PREFIX + key)
            pipe.expire(self.PREFIX + key, self.window, nx=True)
        pipe.execute()

    def reset(self, key: str) -> None:
        self.redis.delete(self.PREFIX + key)


def login_limiter(redis_url: str, max_attempts: int, window: int) -> LoginLimiter:
    if redis_url:
        from redis import Redis

        return RedisLimiter(max_attempts, window, Redis.from_url(redis_url))
    return MemoryLimiter(max_attempts, window)
