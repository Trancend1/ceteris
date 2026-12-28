/**
 * `/deret-waktu`: the catalogue moved to `/katalog` in Phase 24 (ui-design.md 4.10). Old links keep
 * their search, filters and page; `/deret-waktu/{id}` and `/deret-waktu/unggah` stay where they are.
 */
import { redirect } from "next/navigation";

export default async function OldCatalogPage({ searchParams }: PageProps<"/deret-waktu">) {
  const params = await searchParams;
  const next = new URLSearchParams();
  const copy = (key: string) => {
    const value = params[key];
    if (typeof value === "string" && value) next.set(key, value);
  };
  copy("q");
  next.set("jenis", "deret-waktu");
  for (const key of ["tingkat", "kesegaran", "halaman"]) copy(key);
  redirect(`/katalog?${next}`);
}
