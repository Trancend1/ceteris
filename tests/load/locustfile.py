"""Uji beban HTTP stack penuh (Phase 19, NFR-2): p95 endpoint sinkron ≤ 300 ms di bawah beban.

Bukan bagian `pytest`; dijalankan manual terhadap staging atau stack lokal (grup dependensi
`load`, Locust MIT, ADR 0029 KP-7):

    uv sync --group load
    CETERIS_LOAD_EMAIL=... CETERIS_LOAD_PASSWORD=... \
      uv run --group load locust -f tests/load/locustfile.py --host https://staging.contoh.id \
      --headless -u 50 -r 5 -t 5m --csv runs/load/nfr2

Skenario mengikuti pemakaian web: daftar dataset, detail scan, laporan, dan histori. Unggahan
tidak disertakan, karena scan diukur terpisah oleh NFR-1 (`tests/test_load_nfr1.py`). Akun uji
dibuat dengan `python -m ceteris_server.auth create-user` dan sebaiknya punya beberapa scan
`done`. Batas login (S-01) berlaku: setiap pengguna Locust login sekali saja.
"""

from __future__ import annotations

import os
import random

from locust import HttpUser, between, task


class WebUser(HttpUser):
    wait_time = between(1, 3)

    def on_start(self) -> None:
        self.client.verify = os.environ.get("CETERIS_LOAD_VERIFY_TLS", "true") == "true"
        response = self.client.post(
            "/v1/auth/login",
            json={
                "email": os.environ["CETERIS_LOAD_EMAIL"],
                "password": os.environ["CETERIS_LOAD_PASSWORD"],
            },
            name="/v1/auth/login",
        )
        response.raise_for_status()
        self.client.headers["Authorization"] = f"Bearer {response.json()['token']}"
        self.scans: list[str] = []
        self.datasets = [d["id"] for d in self.client.get("/v1/datasets").json()]
        for dataset_id in self.datasets[:5]:
            history = self.client.get(
                f"/v1/datasets/{dataset_id}/scans", name="/v1/datasets/{id}/scans"
            ).json()
            self.scans += [s["id"] for s in history["scans"] if s["status"] == "done"]

    @task(4)
    def datasets(self) -> None:
        self.client.get("/v1/datasets", params={"limit": 50})

    @task(3)
    def scan(self) -> None:
        if self.scans:
            self.client.get(f"/v1/scans/{random.choice(self.scans)}", name="/v1/scans/{id}")

    @task(2)
    def report(self) -> None:
        if self.scans:
            self.client.get(
                f"/v1/scans/{random.choice(self.scans)}/report", name="/v1/scans/{id}/report"
            )

    @task(1)
    def history(self) -> None:
        if self.datasets:
            self.client.get(
                f"/v1/datasets/{random.choice(self.datasets)}/scans",
                name="/v1/datasets/{id}/scans",
            )
