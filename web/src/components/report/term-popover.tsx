"use client";

/**
 * Term explanations (ui-design.md 4.4): `Popover` with a focusable icon `Button`, because
 * `Tooltip` does not open on touch at 390 px (W5-A3). Wording follows the glossary.
 */
import { CircleHelp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const TERMS = {
  delta: {
    name: "ΔAUC",
    text: "AUC model yang dilatih pada versi bersih dikurangi AUC model yang dilatih pada data ini, pada test set bersih yang sama. Positif berarti rugi. Di scan, versi bersih tidak dimiliki pengguna, sehingga ΔAUC diestimasi, bukan diukur.",
  },
  ood: {
    name: "OOD",
    text: "Out-of-distribution: profil data ini jauh dari korpus yang dipakai melatih meta-model. Skor di atas ambang p95 korpus memaksa status tidak yakin (BR-33).",
  },
  pemulihan: {
    name: "Potensi pemulihan ideal",
    text: "Selisih estimasi ΔAUC bila fitur profil jenis temuan ini dinormalkan. Angka eksploratif per temuan; tidak dijumlahkan dan bukan janji kenaikan setelah perbaikan (BR-40–BR-42).",
  },
} as const;

export function TermPopover({ term }: { term: keyof typeof TERMS }) {
  const { name, text } = TERMS[term];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="size-6 max-md:size-11" aria-label={`Penjelasan ${name}`}>
          <CircleHelp aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="text-sm">
        <p className="font-medium">{name}</p>
        <p className="mt-1 text-muted-foreground">{text}</p>
      </PopoverContent>
    </Popover>
  );
}

export function FullValuesPopover({ values }: { values: { label: string; value: string }[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="link" size="sm" className="h-auto p-0 max-md:min-h-11">
          Nilai penuh
        </Button>
      </PopoverTrigger>
      <PopoverContent className="text-sm">
        <p className="font-medium">Nilai tanpa pembulatan</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {values.map((v) => (
            <div key={v.label} className="contents">
              <dt className="text-muted-foreground">{v.label}</dt>
              <dd className="font-mono tabular-nums">{v.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-muted-foreground">Status tetap yang diberikan API.</p>
      </PopoverContent>
    </Popover>
  );
}
