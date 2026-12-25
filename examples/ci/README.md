# Contoh pipeline gate CI (F-L06)

Contoh ini memanggil gate Ceteris dari pipeline mana pun lewat CLI `ceteris gate periksa`. Kontrak dan aturan keputusannya ada di [phase22-usulan.md](../../docs/design/reviews/phase22-usulan.md) dan `docs/business-rules.md` BR-50–BR-56. Repo ini tidak menjalankan contoh ini sebagai job CI.

## Lokal

1. Jalankan API lokal seperti di `docs/development.md`, lalu buat token API di layar Token API.
2. Buat dataset (`POST /v1/datasets`) dan, bila perlu, atur kebijakannya:

   ```sh
   curl -X PUT "$CETERIS_API/v1/datasets/ds_.../gate-policy" \
     -H "authorization: Bearer $CETERIS_TOKEN" -H "content-type: application/json" \
     -d '{"threshold": 0.02, "on_rejected": "block"}'
   ```

3. Jalankan `CETERIS_TOKEN=ctr_... ./gate.sh data/latih.parquet ds_...`.

## GitHub Actions (sketsa)

```yaml
- name: Gate Ceteris
  env:
    CETERIS_TOKEN: ${{ secrets.CETERIS_TOKEN }}
  run: |
    pip install ceteris
    ceteris gate periksa data/latih.parquet --dataset ds_... \
      --api https://ceteris.contoh --fail-mode warn
```

Selama klaim interval (KL-02) dan status (KL-04) belum dibuka, data `material` hanya memberi `warn` (BR-51). `block` hanya muncul dari scan yang ditolak dengan kebijakan `on_rejected: block` (BR-56), atau dari `--fail-mode block` saat gate tidak memberi keputusan (BR-55).
