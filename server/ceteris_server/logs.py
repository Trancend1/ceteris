"""Log terstruktur (NFR-9, D-12): setiap baris JSON membawa `scan_id` dan `trace_id` bila ada.

Formatter dipasang pada logger `ceteris_server`, `rq`, dan `uvicorn`, sehingga API, worker, dan
server HTTP menulis format yang sama. Log akses uvicorn dimatikan (`--no-access-log`); log akses
ditulis middleware API tanpa path mentah, query, atau header (NFR-5).
"""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime

FIELDS = (
    "scan_id",
    "trace_id",
    "status",
    "code",
    "method",
    "route",
    "http_status",
    "duration_ms",
)
LOGGERS = ("ceteris_server", "rq", "uvicorn")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        payload.update({k: getattr(record, k) for k in FIELDS if hasattr(record, k)})
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(level: int = logging.INFO) -> None:
    """Pasang formatter JSON sekali untuk logger aplikasi, worker, dan server HTTP."""
    for name in LOGGERS:
        logger = logging.getLogger(name)
        if any(isinstance(h.formatter, JsonFormatter) for h in logger.handlers):
            continue
        for old in list(logger.handlers):
            logger.removeHandler(old)
        handler = logging.StreamHandler()
        handler.setFormatter(JsonFormatter())
        logger.addHandler(handler)
        logger.setLevel(level)
        logger.propagate = False
