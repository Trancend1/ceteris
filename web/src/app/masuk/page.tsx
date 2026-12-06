/**
 * 00 Masuk (ui-design.md 4.1), from the `login-03` block: `bg-muted` background, brand above a
 * centred `Card`. Local accounts only in R1 (no OIDC, sign-up or password reset).
 */
import type { Metadata } from "next";
import { ScanSearch } from "lucide-react";

import { safeNext } from "@/lib/session";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk · Ceteris" };

export default async function LoginPage({ searchParams }: PageProps<"/masuk">) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <main className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2 self-center font-medium">
          <div className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <ScanSearch className="size-4" aria-hidden />
          </div>
          Ceteris
        </div>
        <LoginForm next={safeNext(first(params.lanjut))} expired={first(params.sesi) === "habis"} />
      </main>
    </div>
  );
}
