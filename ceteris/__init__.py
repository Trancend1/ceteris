"""Ceteris: data quality intelligence."""

from importlib.metadata import PackageNotFoundError, version

try:  # Q-05: satu sumber versi, yaitu `pyproject.toml`
    __version__ = version("ceteris")
except PackageNotFoundError:  # pragma: no cover - kode dijalankan tanpa instalasi paket
    __version__ = "0.0.0+unknown"
