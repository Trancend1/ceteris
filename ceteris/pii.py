"""ceteris.pii: tanda kolom yang mungkin berisi data pribadi (F-L25, BR-77).

Jalur: scan, dipanggil `ceteris.dqprofile.column_profile` dan tidak memengaruhi profil v1. Yang
keluar dari modul ini hanya jenis dan dasarnya; nilai, contoh, dan persen kecocokan tidak pernah
dikembalikan atau dicatat (AC-6, BR-71). Data tidak diubah (BR-70).

Deteksi adalah bantuan: tanpa tanda berarti tidak ada pola yang dikenali, bukan tidak ada PII.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Final, Literal

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field

from ceteris.seeding import derive_seed

PiiKind = Literal["nik", "npwp", "email", "phone", "person_name", "address", "birth_date"]
PiiBasis = Literal["content", "name"]

MIN_SHARE: Final = 0.2
MIN_MATCHES: Final = 5
MAX_VALUES: Final = 10_000
_SEED = derive_seed("pii", "v1")

# Nama kolom utuh setelah `_compact`. Nama yang hanya mirip (`nama_produk`, `ip_address`)
# sengaja tidak ada di sini.
NAME_HINTS: Final[dict[PiiKind, frozenset[str]]] = {
    "nik": frozenset(
        {
            "nik", "no_nik", "nomor_nik", "ktp", "no_ktp", "nomor_ktp",
            "nik_ktp", "nik_ibu", "nik_ayah",
        }
    ),
    "npwp": frozenset({"npwp", "no_npwp", "nomor_npwp"}),
    "email": frozenset({"email", "e_mail", "email_address", "alamat_email", "surel"}),
    "phone": frozenset(
        {
            "phone", "phone_number", "mobile", "mobile_number", "mobile_phone",
            "telephone", "phone_no",
            "telepon", "telp", "no_telepon", "nomor_telepon", "no_telp", "nomor_telp",
            "hp", "no_hp", "nomor_hp", "handphone", "no_handphone",
            "ponsel", "no_ponsel", "nomor_ponsel", "wa", "no_wa", "nomor_wa", "whatsapp",
        }
    ),
    "person_name": frozenset(
        {
            "nama", "name", "nama_lengkap", "nama_orang", "nama_depan", "nama_belakang",
            "nama_ibu", "nama_ibu_kandung", "nama_ayah", "nama_pasangan", "nama_pelanggan",
            "nama_nasabah", "nama_pasien", "nama_karyawan", "nama_pegawai", "nama_siswa",
            "nama_mahasiswa", "nama_responden", "nama_peserta",
            "full_name", "fullname", "first_name",
            "last_name", "surname", "customer_name", "employee_name", "patient_name",
        }
    ),
    "address": frozenset(
        {
            "alamat", "alamat_lengkap", "alamat_rumah", "alamat_domisili", "alamat_ktp",
            "alamat_tinggal", "address", "home_address", "street_address", "address_line_1",
            "address_line_2",
        }
    ),
    "birth_date": frozenset(
        {
            "tanggal_lahir", "tgl_lahir", "tgllahir", "birth_date", "birthdate", "birthday",
            "date_of_birth", "dob",
        }
    ),
}  # fmt: skip

_EMAIL = re.compile(r"[^@\s,;]+@[^@\s,;]+\.[A-Za-z]{2,}")
_NPWP = re.compile(r"\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}")
_PHONE = re.compile(r"(?:\+?62|0)8\d{7,11}")
# Nomor seluler di kolom angka: CSV membuang 0 di depan.
_PHONE_NUMBER = re.compile(r"8[1-9]\d{7,10}")
_NIK = re.compile(r"[1-9]\d{5}(\d{2})(\d{2})\d{2}(\d{4})", re.ASCII)
_PHONE_SEPARATORS = str.maketrans("", "", " -.()")


class PiiMark(BaseModel):
    """Satu jenis PII di sebuah kolom, tanpa contoh nilai."""

    model_config = ConfigDict(frozen=True)

    kind: PiiKind
    basis: PiiBasis = Field(description="`content`: pola isi; `name`: dugaan dari nama kolom")


def _is_nik(text: str) -> bool:
    match = _NIK.fullmatch(text)
    if match is None or int(text[:2]) < 11:
        return False
    day, month, serial = (int(part) for part in match.groups())
    return (1 <= day <= 31 or 41 <= day <= 71) and 1 <= month <= 12 and serial != 0


_CONTENT: Final[dict[PiiKind, Callable[[str], bool]]] = {
    "nik": _is_nik,
    "npwp": lambda text: _NPWP.fullmatch(text) is not None,
    "email": lambda text: _EMAIL.fullmatch(text) is not None,
    "phone": lambda text: _PHONE.fullmatch(text.translate(_PHONE_SEPARATORS)) is not None,
}


def detect(name: str, column: pd.Series) -> list[PiiMark]:
    """BR-77: jenis PII sebuah kolom, urut menurut `NAME_HINTS`; isi mengalahkan nama."""
    texts = _texts(column)
    compact = _compact(name)
    numeric = pd.api.types.is_numeric_dtype(column.dtype)
    marks: list[PiiMark] = []
    for kind in NAME_HINTS:
        matches = _CONTENT.get(kind)
        hits = sum(map(matches, texts)) if matches is not None else 0
        if kind == "phone" and numeric:
            hits += sum(_PHONE_NUMBER.fullmatch(text) is not None for text in texts)
        if hits >= MIN_MATCHES and hits >= MIN_SHARE * len(texts):
            marks.append(PiiMark(kind=kind, basis="content"))
        elif compact in _COMPACT_HINTS[kind]:
            marks.append(PiiMark(kind=kind, basis="name"))
    return marks


def _compact(name: str) -> str:
    """`Nama Lengkap`, `nama-lengkap`, dan `NAMALENGKAP2` menjadi `namalengkap`."""
    return re.sub(r"[^a-z0-9]+", "", name.lower()).rstrip("0123456789")


_COMPACT_HINTS: Final = {kind: {_compact(n) for n in names} for kind, names in NAME_HINTS.items()}


def _texts(column: pd.Series) -> list[str]:
    """Nilai terisi sebagai teks, paling banyak `MAX_VALUES`, dipilih dengan seed tetap (BR-84)."""
    if pd.api.types.is_bool_dtype(column.dtype) or pd.api.types.is_datetime64_any_dtype(
        column.dtype
    ):
        return []
    values = column.dropna()
    if len(values) > MAX_VALUES:
        chosen = np.random.default_rng(_SEED).choice(len(values), MAX_VALUES, replace=False)
        values = values.iloc[np.sort(chosen)]
    # Teks kosong bukan nilai: Parquet menyimpannya apa adanya, sedangkan CSV membacanya kosong.
    return [text for text in map(_text, values.tolist()) if text]


def _text(value: object) -> str:
    """NIK dan nomor telepon yang dibaca sebagai angka kembali menjadi deret digitnya."""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip().strip("'").strip()
