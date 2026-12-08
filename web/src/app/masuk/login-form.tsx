"use client";

/**
 * Login form (ui-design.md 4.1, W5-A12). Posts to the Next.js login route, which keeps the token
 * in an httpOnly cookie (ADR 0028 K3), then returns to `lanjut`.
 */
import { CircleAlert, Info } from "lucide-react";
import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { fieldErrors as validationErrors } from "@/lib/api/call";
import { API_ERROR_TITLES, API_ERRORS, loginRetryHint, retryAfterSeconds } from "@/lib/catalog";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "unauthorized" }
  | { kind: "unavailable" }
  | { kind: "rate_limited"; retryAfter: number | null }
  | { kind: "validation"; fields: Partial<Record<"email" | "password", string>> }
  | { kind: "error"; message: string };

export function LoginForm({ next, expired }: { next: string; expired: boolean }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const loading = state.kind === "loading";
  const fieldErrors = state.kind === "validation" ? state.fields : {};

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const form = new FormData(event.currentTarget);
    setState({ kind: "loading" });
    let response: Response;
    try {
      response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
    } catch {
      setState({ kind: "unavailable" });
      return;
    }
    if (response.ok) {
      window.location.assign(next);
      return;
    }
    const body = await response.json().catch(() => null);
    if (response.status === 401) return setState({ kind: "unauthorized" });
    if (response.status === 503) return setState({ kind: "unavailable" });
    if (response.status === 429) {
      return setState({ kind: "rate_limited", retryAfter: retryAfterSeconds(body?.error?.details) });
    }
    if (response.status === 422) {
      const fields = validationErrors(body?.error?.details, ["email", "password"] as const);
      if (Object.keys(fields).length) return setState({ kind: "validation", fields });
    }
    setState({ kind: "error", message: body?.error?.message ?? `HTTP ${response.status}` });
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-xl" role="heading" aria-level={2}>Masuk ke Ceteris</CardTitle>
        <CardDescription>Gunakan akun lokal dari operator instans.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            {expired && state.kind === "idle" ? (
              <Alert role="status">
                <Info aria-hidden />
                <AlertTitle>{API_ERRORS.sessionExpired}</AlertTitle>
              </Alert>
            ) : null}
            {state.kind === "unauthorized" ? (
              <Alert variant="destructive" role="alert">
                <CircleAlert aria-hidden />
                <AlertTitle>{API_ERRORS.loginUnauthorized}</AlertTitle>
              </Alert>
            ) : null}
            {state.kind === "unavailable" ? (
              <Alert variant="destructive" role="alert">
                <CircleAlert aria-hidden />
                <AlertTitle>{API_ERRORS.network}</AlertTitle>
                <AlertDescription>{API_ERRORS.unavailableHint}</AlertDescription>
              </Alert>
            ) : null}
            {state.kind === "rate_limited" ? (
              <Alert variant="destructive" role="alert">
                <CircleAlert aria-hidden />
                <AlertTitle>{API_ERROR_TITLES.rate_limited}</AlertTitle>
                <AlertDescription>{loginRetryHint(state.retryAfter)}</AlertDescription>
              </Alert>
            ) : null}
            {state.kind === "error" ? (
              <Alert variant="destructive" role="alert">
                <CircleAlert aria-hidden />
                <AlertTitle>{state.message}</AlertTitle>
              </Alert>
            ) : null}
            <Field data-invalid={!!fieldErrors.email || undefined}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                autoFocus
                className="max-md:min-h-11"
                aria-invalid={!!fieldErrors.email || undefined}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
              />
              {fieldErrors.email ? <FieldError id="email-error">{fieldErrors.email}</FieldError> : null}
            </Field>
            <Field data-invalid={!!fieldErrors.password || undefined}>
              <FieldLabel htmlFor="password">Kata sandi</FieldLabel>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="max-md:min-h-11"
                aria-invalid={!!fieldErrors.password || undefined}
                aria-describedby={fieldErrors.password ? "password-error" : undefined}
              />
              {fieldErrors.password ? (
                <FieldError id="password-error">{fieldErrors.password}</FieldError>
              ) : null}
            </Field>
            <Field>
              <Button
                type="submit"
                className="max-md:min-h-11"
                aria-disabled={loading || undefined}
                aria-busy={loading || undefined}
              >
                {loading ? <Spinner aria-hidden /> : null}
                Masuk
              </Button>
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
