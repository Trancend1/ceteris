"""ceteris.cli: titik masuk perintah `ceteris`.

Perintah `scan` (F-S13, F-S14) tetap dari `ceteris.scan`; perintah `deret-waktu` (F-L16) dari
`ceteris.terusan`. Keduanya dirakit di sini supaya modul dampak tidak mengimpor modul platform
dan sebaliknya (AC-13).

    ceteris scan data.csv --target y --artifact artefak/
    ceteris deret-waktu periksa observations-page-1.csv observations-page-2.csv
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Literal

import typer

from ceteris.scan import scan_command
from ceteris.terusan import ExportRejected, apply_uploader_frequency, read_export_paths, summarize

app = typer.Typer(add_completion=False, help="Ceteris: penilaian kondisi data.")
app.command("scan")(scan_command)

series_app = typer.Typer(add_completion=False, help="Berkas ekspor deret waktu (F-L16).")
app.add_typer(series_app, name="deret-waktu")


@app.callback()
def _main() -> None:
    """Ceteris CLI."""


@series_app.command("periksa")
def check_export(
    files: Annotated[
        list[Path],
        typer.Argument(
            help="Berkas halaman ekspor CSV dari satu dataset sumber.",
            exists=True,
            dir_okay=False,
            readable=True,
        ),
    ],
    frequency: Annotated[
        Literal["annual", "quarterly", "monthly", "daily"] | None,
        typer.Option(
            "--frekuensi",
            help="Frekuensi untuk seri yang frekuensinya tidak terbaca dari `period`.",
        ),
    ] = None,
) -> None:
    """Periksa berkas ekspor sebelum diunggah: tolak atau tampilkan ringkasan seri (tanpa nilai).

    Berkas hanya dibaca (BR-70). Keluar dengan kode 2 bila unggahan akan ditolak.
    """
    try:
        upload = read_export_paths(files)
    except ExportRejected as err:
        error = {"code": "input_contract", "message": str(err), "details": err.reasons}
        typer.echo(json.dumps({"error": error}, ensure_ascii=False), err=True)
        raise typer.Exit(code=2) from err
    if frequency is not None:
        upload = apply_uploader_frequency(upload, frequency)
    payload = {
        "files": [{"name": f.name, "sha256": f.sha256, "rows": f.rows} for f in upload.files],
        **summarize(upload),
    }
    typer.echo(json.dumps(payload, ensure_ascii=False, indent=2))
