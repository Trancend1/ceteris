"use client";

/**
 * 10 Pengguna (ui-design.md 4.13, US8.4). Components (AGENTS.md rule 12): `Table` with `<ul>` cards
 * below 768 px (W5-A9), `Select` for the role, `AlertDialog` because a change hits someone else's
 * access at once, `Badge` for the account state, `Alert` for errors. The list always comes from the
 * server; after a change the page is refreshed, so losing the admin role also updates the menu.
 */
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { ApiAlert } from "@/components/api-alert";
import { SiteHeader } from "@/components/site-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ADMIN_ERROR_TITLES, ADMIN_TEXT, ROLE_LABEL, ROLES, type Role } from "@/lib/admin-catalog";
import { call, type ApiFailure } from "@/lib/api/call";
import { browserApi, type Schemas } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";

type User = Schemas["UserOut"];
/** A change waiting for confirmation: a new role, or disabling the account. */
type Change = { user: User; role: Role | null };
type Ask = (change: Change, opener: HTMLElement | null) => void;

function RoleSelect({ user, onAsk }: { user: User; onAsk: Ask }) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Select value={user.role} onValueChange={(role) => onAsk({ user, role: role as Role }, trigger.current)}>
      <SelectTrigger ref={trigger} aria-label={`Peran ${user.email}`} className="w-32 max-md:min-h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {ROLE_LABEL[role]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function StatusBadge({ user }: { user: User }) {
  return user.disabled_at ? <Badge variant="outline">Nonaktif</Badge> : <Badge variant="secondary">Aktif</Badge>;
}

function StatusButton({ user, onAsk, onEnable }: { user: User; onAsk: Ask; onEnable: (user: User) => void }) {
  const label = user.disabled_at ? "Aktifkan" : "Nonaktifkan";
  return (
    <Button
      variant="outline"
      size="sm"
      className="max-md:min-h-11"
      aria-label={`${label} ${user.email}`}
      onClick={(event) => (user.disabled_at ? onEnable(user) : onAsk({ user, role: null }, event.currentTarget))}
    >
      {label}
    </Button>
  );
}

export function UserManager({
  users,
  ownId,
  failure,
}: {
  users: User[] | null;
  ownId: string | null;
  failure: ApiFailure | null;
}) {
  const router = useRouter();
  // `change` stays set while the dialog closes, so its text does not blank out during the animation.
  const [change, setChange] = useState<Change | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changeFailure, setChangeFailure] = useState<ApiFailure | null>(null);
  const [enableFailure, setEnableFailure] = useState<ApiFailure | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Same focus and announcement order as screen 06 (G8 06-6, 06-8): focus returns to the control
  // that opened the dialog, and the status is announced once the page is no longer aria-hidden.
  const opener = useRef<HTMLElement | null>(null);
  const pendingMessage = useRef<string | null>(null);

  const ask: Ask = (next, element) => {
    opener.current = element;
    setChange(next);
    setChangeFailure(null);
    setEnableFailure(null);
    setOpen(true);
  };

  function restoreFocus(event: Event) {
    event.preventDefault();
    opener.current?.focus();
    const pending = pendingMessage.current;
    if (!pending) return;
    pendingMessage.current = null;
    setMessage(null);
    window.setTimeout(() => setMessage(pending), 150);
  }

  const patch = (user: User, body: Schemas["UserPatch"]) =>
    call(browserApi().PATCH("/v1/users/{user_id}", { params: { path: { user_id: user.id } }, body }));

  async function confirm(event: React.MouseEvent) {
    event.preventDefault(); // keep the dialog open until the API answers
    if (!change || busy) return;
    const { user, role } = change;
    setBusy(true);
    setChangeFailure(null);
    const result = await patch(user, role ? { role } : { disabled: true });
    setBusy(false);
    if (!result.ok) {
      setChangeFailure(result.failure);
      return;
    }
    pendingMessage.current = role
      ? `Peran ${user.email} diubah menjadi ${ROLE_LABEL[role]}.`
      : `Akun ${user.email} dinonaktifkan.`;
    setOpen(false);
    router.refresh();
  }

  async function enable(user: User) {
    if (busy) return;
    setBusy(true);
    setEnableFailure(null);
    const result = await patch(user, { disabled: false });
    setBusy(false);
    if (!result.ok) {
      setEnableFailure(result.failure);
      return;
    }
    setMessage(`Akun ${user.email} diaktifkan.`);
    router.refresh();
  }

  const own = (user: User) => (user.id === ownId ? <Badge variant="outline">Anda</Badge> : null);

  return (
    <>
      <SiteHeader title="Pengguna" />
      <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
        <p className="text-sm text-muted-foreground">{ADMIN_TEXT.usersIntro}</p>
        <p role="status" className="text-sm" data-testid="status-pengguna">
          {message}
        </p>
        {failure ? <ApiAlert failure={failure} onRetry={() => router.refresh()} /> : null}
        {enableFailure ? <ApiAlert failure={enableFailure} titles={ADMIN_ERROR_TITLES} /> : null}

        {users ? (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table data-testid="tabel-pengguna">
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead scope="col">Email</TableHead>
                    <TableHead scope="col">Peran</TableHead>
                    <TableHead scope="col">Status</TableHead>
                    <TableHead scope="col">Dibuat</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">Aksi</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <span className="flex items-center gap-2 font-medium">
                          {user.email} {own(user)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <RoleSelect user={user} onAsk={ask} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge user={user} />
                      </TableCell>
                      <TableCell className="tabular-nums">{formatDateTime(user.created_at)}</TableCell>
                      <TableCell className="text-right">
                        <StatusButton user={user} onAsk={ask} onEnable={(u) => void enable(u)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col gap-3 md:hidden" data-testid="kartu-pengguna">
              {users.map((user) => (
                <li key={user.id} className="flex flex-col gap-3 rounded-lg border p-4">
                  <h2 className="flex flex-wrap items-center gap-2 font-medium break-all">
                    {user.email} {own(user)}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <StatusBadge user={user} />
                    <span className="text-muted-foreground tabular-nums">Dibuat {formatDateTime(user.created_at)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RoleSelect user={user} onAsk={ask} />
                    <StatusButton user={user} onAsk={ask} onEnable={(u) => void enable(u)} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      <AlertDialog open={open} onOpenChange={(next) => (!next && !busy ? setOpen(false) : undefined)}>
        <AlertDialogContent onCloseAutoFocus={restoreFocus} data-testid="dialog-pengguna">
          <AlertDialogHeader>
            <AlertDialogTitle>{change?.role ? "Ubah peran akun?" : "Nonaktifkan akun?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {change?.role
                ? `Peran ${change.user.email} berubah dari ${ROLE_LABEL[change.user.role]} menjadi ${ROLE_LABEL[change.role]}, dan langsung berlaku juga untuk token API miliknya.`
                : `${change?.user.email}: ${ADMIN_TEXT.disableWarning}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {changeFailure ? <ApiAlert failure={changeFailure} titles={ADMIN_ERROR_TITLES} /> : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="max-md:min-h-11">Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => void confirm(event)}
              aria-busy={busy || undefined}
              className="max-md:min-h-11"
            >
              {change?.role ? "Ubah peran" : "Nonaktifkan akun"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
