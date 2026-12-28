"""Peran dan izin per endpoint (F-L09, BR-74; docs/design/reviews/phase23-usulan.md bagian 3).

Satu akun punya satu peran, dibaca dari `app_user.role` pada setiap permintaan; token API mengikuti
peran pemiliknya saat itu. `MIN_ROLE` adalah satu-satunya tempat izin dinyatakan. Endpoint yang
tidak ada di tabel ditolak untuk semua peran, sehingga rute baru tidak terbuka tanpa sengaja.
"""

from __future__ import annotations

from typing import Literal, get_args

Role = Literal["viewer", "editor", "admin"]
ROLES: tuple[Role, ...] = get_args(Role)  # urut dari izin paling sempit

MIN_ROLE: dict[tuple[str, str], Role] = {
    ("POST", "/v1/auth/logout"): "viewer",
    ("GET", "/v1/me"): "viewer",
    ("POST", "/v1/tokens"): "viewer",
    ("GET", "/v1/tokens"): "viewer",
    ("DELETE", "/v1/tokens/{token_id}"): "viewer",
    ("GET", "/v1/datasets"): "viewer",
    ("GET", "/v1/datasets/{dataset_id}"): "viewer",
    ("GET", "/v1/datasets/{dataset_id}/scans"): "viewer",
    ("POST", "/v1/datasets"): "editor",
    ("POST", "/v1/scans"): "editor",
    ("GET", "/v1/scans/{scan_id}"): "viewer",
    ("DELETE", "/v1/scans/{scan_id}"): "editor",
    ("GET", "/v1/scans/{scan_id}/report"): "viewer",
    ("POST", "/v1/scans/{scan_id}/feedback"): "viewer",
    ("GET", "/v1/scans/{scan_id}/feedback"): "viewer",
    ("GET", "/v1/scans/{scan_id}/priorities"): "viewer",
    ("POST", "/v1/scans/{scan_id}/simulate"): "viewer",
    ("GET", "/v1/scans/{scan_id}/columns"): "viewer",
    ("GET", "/v1/scans/{scan_id}/explanation"): "viewer",
    ("GET", "/v1/scans/{scan_id}/drift"): "viewer",
    ("GET", "/v1/catalog"): "viewer",
    ("GET", "/v1/datasets/{dataset_id}/gate-policy"): "viewer",
    ("PUT", "/v1/datasets/{dataset_id}/gate-policy"): "editor",
    ("POST", "/v1/gate/check"): "editor",
    ("GET", "/v1/gate/{gate_run_id}"): "viewer",
    ("POST", "/v1/assessments"): "editor",
    ("POST", "/v1/assessments/preview"): "editor",
    ("GET", "/v1/assessments/{assessment_id}"): "viewer",
    ("GET", "/v1/assessments/{assessment_id}/report"): "viewer",
    ("GET", "/v1/source-datasets"): "viewer",
    ("GET", "/v1/source-datasets/{dataset_id}"): "viewer",
    ("GET", "/v1/source-datasets/{dataset_id}/assessments"): "viewer",
    ("GET", "/v1/followups"): "viewer",
    ("GET", "/v1/followups/assignees"): "editor",
    ("GET", "/v1/followups/{followup_id}"): "viewer",
    ("PATCH", "/v1/followups/{followup_id}"): "editor",
    ("GET", "/v1/users"): "admin",
    ("PATCH", "/v1/users/{user_id}"): "admin",
    ("GET", "/v1/audit-events"): "admin",
}


def allowed(role: str, method: str, route: str) -> bool:
    minimum = MIN_ROLE.get((method, route))
    if minimum is None or role not in ROLES:
        return False
    return ROLES.index(role) >= ROLES.index(minimum)
