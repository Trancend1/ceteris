"""ceteris.cli: titik masuk perintah `ceteris`.

Perintah `scan` (F-S13, F-S14) tetap dari `ceteris.scan`; perintah `deret-waktu` (F-L16) dari
`ceteris.terusan`; perintah `gate` (F-L06) memakai klien HTTP `ceteris.gate_client`. Semuanya
dirakit di sini supaya modul dampak tidak mengimpor modul platform dan sebaliknya (AC-13).

    ceteris scan data.csv --target y --artifact artefak/
    ceteris deret-waktu periksa observations-page-1.csv observations-page-2.csv
    CETERIS_TOKEN=ctr_… ceteris gate periksa data.csv --dataset ds_… --api https://ceteris.contoh
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Annotated, Literal

import typer

from ceteris import gate_client
from ceteris.scan import scan_command
from ceteris.terusan import ExportRejected, apply_uploader_frequency, read_export_paths, summarize

app = typer.Typer(add_completion=False, help="Ceteris: penilaian kondisi data.")
app.command("scan")(scan_command)

series_app = typer.Typer(add_completion=False, help="Berkas ekspor deret waktu (F-L16).")
app.add_typer(series_app, name="deret-waktu")

gate_app = typer.Typer(add_completion=False, help="Gate CI (F-L06).")
app.add_typer(gate_app, name="gate")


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


@gate_app.command("periksa")
def gate_check(
    file: Annotated[
        Path,
        typer.Argument(help="Data latih (CSV atau Parquet).", dir_okay=False),
    ],
    dataset: Annotated[str, typer.Option("--dataset", help="ID dataset di Ceteris.")],
    api: Annotated[str, typer.Option("--api", help="Alamat API Ceteris, mis. https://host.")],
    fail_mode: Annotated[
        Literal["warn", "block"],
        typer.Option(
            "--fail-mode", help="Hasil bila gate tidak memberi keputusan (BR-55); bawaan warn."
        ),
    ] = "warn",
    timeout: Annotated[
        float, typer.Option("--timeout", min=10, help="Batas tunggu keputusan (detik).")
    ] = 900,
    as_json: Annotated[bool, typer.Option("--json", help="Cetak respons gate apa adanya.")] = False,
) -> None:
    """Minta keputusan gate untuk data latih dan keluar dengan kode sesuai keputusan.

    Token dibaca dari `CETERIS_TOKEN`. Kode keluar: 0 allow atau warn; 1 block; 2 pemakaian atau
    konfigurasi salah; 3 gate tanpa keputusan dengan `--fail-mode block` (BR-55).
    """
    token = os.environ.get("CETERIS_TOKEN", "").strip()
    if not token:
        typer.echo("CETERIS_TOKEN kosong: isi dengan token API dari layar Token API.", err=True)
        raise typer.Exit(gate_client.EXIT_USAGE)
    if not file.is_file():
        typer.echo(f"Berkas tidak ada: {file}", err=True)
        raise typer.Exit(gate_client.EXIT_USAGE)
    try:
        run = gate_client.check(api, token, dataset, file, timeout=timeout)
        result = gate_client.outcome(run, fail_mode)
    except gate_client.GateUsageError as err:
        typer.echo(f"Permintaan gate ditolak: {err}", err=True)
        raise typer.Exit(gate_client.EXIT_USAGE) from err
    except gate_client.GateUnavailable as err:
        result = gate_client.outcome(None, fail_mode, str(err))
    if as_json and result.body is not None:
        typer.echo(json.dumps(result.body, ensure_ascii=False, indent=2))
    else:
        for line in result.lines:
            typer.echo(line, err=result.code != gate_client.EXIT_PASS)
    raise typer.Exit(result.code)
