import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ThemedSelect } from "@/components/ui/themed-select";
import {
  createUserApi,
  deleteUserApi,
  fetchUsersApi,
  resetUserPasswordApi,
  updatePermissionOverridesApi,
  updateUserApi,
} from "@/lib/api-client";
import type { EmployeeUser } from "@/lib/auth-types";
import {
  canManageTargetUser,
  getDefaultPermissionMatrix,
  MODULE_KEYS,
  resolvePermissionMatrix,
  ROLE_IDS,
  ROLE_META,
  type ConfigurableRoleId,
  type ModuleKey,
  type PermissionOverrides,
  type PermissionSet,
  type RoleId,
} from "@/lib/rbac";
import { AccessDenied } from "./access-denied";
import { AnimatedNumber } from "./animated-number";
import { useInventory } from "./inventory-provider";

const MODULE_LABELS: Record<
  ModuleKey,
  { title: string; flags: ReadonlyArray<{ key: string; label: string }> }
> = {
  dashboard: { title: "Dashboard", flags: [{ key: "view", label: "View" }] },
  sales: {
    title: "Sales",
    flags: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "edit", label: "Full Edit" },
      { key: "financial_write", label: "Financial Write" },
      { key: "delete", label: "Delete" },
    ],
  },
  bikes: {
    title: "Bike Inventory",
    flags: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "edit", label: "Edit" },
      { key: "delete", label: "Delete" },
    ],
  },
  parts: {
    title: "Parts Inventory",
    flags: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "edit", label: "Edit" },
      { key: "delete", label: "Delete" },
    ],
  },
  bookings: {
    title: "Bookings",
    flags: [
      { key: "view", label: "View" },
      { key: "create", label: "Create" },
      { key: "edit", label: "Edit" },
      { key: "delete", label: "Delete" },
    ],
  },
  reports: { title: "Export Reports", flags: [{ key: "view", label: "Export" }] },
  user_management: {
    title: "User Management",
    flags: [
      { key: "view", label: "View" },
      { key: "create", label: "Create Staff" },
      { key: "edit", label: "Edit / Reset" },
      { key: "delete", label: "Delete" },
      { key: "manage_permissions", label: "Manage Perms" },
    ],
  },
  activity_logs: {
    title: "Activity Logs",
    flags: [
      { key: "view", label: "View" },
      { key: "export", label: "Export" },
    ],
  },
};

function EmployeeFormDialog({
  open,
  editing,
  actorRole,
  actorId,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  editing: EmployeeUser | null;
  actorRole: RoleId;
  actorId: string;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(() => editing?.name ?? "");
  const [email, setEmail] = useState(() => editing?.email ?? "");
  const [role, setRole] = useState<RoleId>(() => editing?.role ?? "mechanic");
  const [password, setPassword] = useState("");
  const [active, setActive] = useState(() => editing?.active ?? true);
  const [busy, setBusy] = useState(false);

  const isSelf = Boolean(editing && editing.id === actorId);
  const selectableRoles = ROLE_IDS.filter((r) => actorRole === "owner" || r !== "owner");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card sm:max-w-[480px]">
        <DialogTitle>{editing ? `Edit ${editing.name}` : "Add Employee Account"}</DialogTitle>
        <DialogDescription>
          {editing
            ? "Update employee profile, assigned role, or active status."
            : "Create login credentials and assign a showroom role."}
        </DialogDescription>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              if (editing) {
                await updateUserApi(editing.id, {
                  name: name.trim(),
                  email: email.trim(),
                  ...(isSelf ? {} : { role, active }),
                });
                toast.success("Employee account updated");
              } else {
                await createUserApi({
                  name: name.trim(),
                  email: email.trim(),
                  password,
                  role,
                  active,
                });
                toast.success("Employee account created");
              }
              await onSaved();
              onOpenChange(false);
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Unable to save employee");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Employee Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              required
            />
          </label>
          <label>
            Email Address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rahul@shreefalodiauto.com"
              required
            />
          </label>
          <label>
            Assigned Role
            <ThemedSelect
              aria-label="Assigned Role"
              value={role}
              disabled={isSelf}
              options={selectableRoles.map((r) => ({
                value: r,
                label: ROLE_META[r].label,
              }))}
              onValueChange={(next) => setRole(next as RoleId)}
            />
            {isSelf && (
              <span className="text-[11px] text-muted-foreground">
                Employees cannot modify their own role.
              </span>
            )}
          </label>
          {!editing && (
            <label>
              Initial Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                placeholder="Minimum 8 characters"
                required
              />
            </label>
          )}
          {!isSelf && (
            <label className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-background px-3 py-2.5 text-sm">
              <span>Account Active</span>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </label>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Save size={15} />
              {busy ? "Saving…" : editing ? "Save changes" : "Create account"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UserManagementView() {
  const { user, permissions, can, refresh: refreshAuth } = useInventory();
  const qc = useQueryClient();
  const allowed = can("user_management", "view");

  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: fetchUsersApi,
    enabled: Boolean(user) && allowed,
  });

  const [tab, setTab] = useState<"employees" | "permissions">("employees");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [formTarget, setFormTarget] = useState<{ open: boolean; editing: EmployeeUser | null }>({
    open: false,
    editing: null,
  });
  const [resetTarget, setResetTarget] = useState<EmployeeUser | null>(null);
  const [resetPwd, setResetPwd] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<EmployeeUser | null>(null);
  const [busy, setBusy] = useState(false);

  const [draftOverrides, setDraftOverrides] = useState<PermissionOverrides | null>(null);

  const employees = useMemo(() => usersQuery.data?.users ?? [], [usersQuery.data?.users]);
  const activeOverrides = useMemo(
    () => draftOverrides ?? usersQuery.data?.permissionOverrides ?? {},
    [draftOverrides, usersQuery.data?.permissionOverrides],
  );
  const matrix = useMemo(() => resolvePermissionMatrix(activeOverrides), [activeOverrides]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((emp) => {
      if (roleFilter !== "all" && emp.role !== roleFilter) return false;
      if (statusFilter === "active" && !emp.active) return false;
      if (statusFilter === "inactive" && emp.active) return false;
      if (!q) return true;
      return `${emp.name} ${emp.email} ${ROLE_META[emp.role].label}`.toLowerCase().includes(q);
    });
  }, [employees, query, roleFilter, statusFilter]);

  if (!allowed || !user) {
    return (
      <AccessDenied
        moduleName="User Management"
        message="User Management is restricted to the Owner and authorized showroom administrators."
      />
    );
  }

  const canCreate = can("user_management", "create");
  const canEditPerms = user.role === "owner" || can("user_management", "manage_permissions");
  const activeCount = employees.filter((e) => e.active).length;
  const inactiveCount = employees.length - activeCount;
  const uniqueRoles = new Set(employees.map((e) => e.role)).size;

  function toggleMatrixFlag(role: ConfigurableRoleId, mod: ModuleKey, flag: string) {
    if (!canEditPerms) return;
    const baseSet = resolvePermissionMatrix(activeOverrides)[role];
    const modRecord = baseSet[mod] as Record<string, boolean>;
    const current = Boolean(modRecord[flag]);
    const nextOverrides: PermissionOverrides = {
      ...activeOverrides,
      [role]: {
        ...(activeOverrides[role] ?? {}),
        [mod]: {
          ...((activeOverrides[role]?.[mod] as Record<string, boolean> | undefined) ?? {}),
          [flag]: !current,
        },
      },
    };
    setDraftOverrides(nextOverrides);
  }

  async function savePermissionsMatrix() {
    if (!draftOverrides) return;
    setBusy(true);
    try {
      await updatePermissionOverridesApi(draftOverrides);
      setDraftOverrides(null);
      await qc.invalidateQueries({ queryKey: ["users"] });
      await refreshAuth();
      toast.success("Role permissions updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update permissions");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">ACCESS CONTROL &amp; STAFF</div>
          <h1>
            User Management<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">
            Manage employee accounts, credentials, roles, and module permissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {canCreate && (
            <Button onClick={() => setFormTarget({ open: true, editing: null })}>
              <Plus size={16} />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      <section className="stat-grid">
        <div className="panel stat">
          <div className="stat-label">Registered Employees</div>
          <div className="stat-icon text-info">
            <Users size={17} />
          </div>
          <div className="stat-value">
            {usersQuery.isPending ? "—" : <AnimatedNumber value={employees.length} />}
          </div>
          <div className="stat-note">Total staff profiles</div>
        </div>
        <div className="panel stat">
          <div className="stat-label">Active Accounts</div>
          <div className="stat-icon text-success">
            <UserCheck size={17} />
          </div>
          <div className="stat-value">
            {usersQuery.isPending ? "—" : <AnimatedNumber value={activeCount} />}
          </div>
          <div className="stat-note">Currently authorized to sign in</div>
        </div>
        <div className="panel stat">
          <div className="stat-label">Disabled Accounts</div>
          <div className="stat-icon text-primary">
            <UserX size={17} />
          </div>
          <div className="stat-value">
            {usersQuery.isPending ? "—" : <AnimatedNumber value={inactiveCount} />}
          </div>
          <div className="stat-note">Blocked from system access</div>
        </div>
        <div className="panel stat">
          <div className="stat-label">Roles Assigned</div>
          <div className="stat-icon text-warning">
            <Shield size={17} />
          </div>
          <div className="stat-value">
            {usersQuery.isPending ? "—" : <AnimatedNumber value={uniqueRoles} />}
          </div>
          <div className="stat-note">Across 7 RBAC role tiers</div>
        </div>
      </section>

      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant={tab === "employees" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("employees")}
        >
          <Users size={14} />
          Employees ({employees.length})
        </Button>
        <Button
          type="button"
          variant={tab === "permissions" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("permissions")}
        >
          <ShieldCheck size={14} />
          Role Permissions Matrix
        </Button>
      </div>

      {tab === "employees" ? (
        <section className="panel">
          <div className="filters">
            <input
              aria-label="Search employees"
              placeholder="Search name, email, or role…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <ThemedSelect
              aria-label="Filter by role"
              value={roleFilter}
              options={[
                { value: "all", label: "All roles" },
                ...ROLE_IDS.map((r) => ({ value: r, label: ROLE_META[r].label })),
              ]}
              onValueChange={setRoleFilter}
            />
            <ThemedSelect
              aria-label="Filter by status"
              value={statusFilter}
              options={[
                { value: "all", label: "All statuses" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Deactivated" },
              ]}
              onValueChange={(v) => setStatusFilter(v as "all" | "active" | "inactive")}
            />
          </div>

          <div className="grid gap-3 p-4 md:hidden">
            {filtered.map((emp) => {
              const canEditEmp = canManageTargetUser(user, permissions, emp, "edit").allowed;
              const canDeleteEmp =
                can("user_management", "delete") &&
                emp.id !== user.id &&
                (user.role === "owner" || emp.role !== "owner");

              return (
                <div key={emp.id} className="rounded-lg border border-border bg-background p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-foreground">{emp.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{emp.email}</div>
                    </div>
                    <span className={`status ${emp.active ? "" : "out"}`}>
                      {emp.active ? "Active" : "Deactivated"}
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between text-xs">
                    <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary">
                      {ROLE_META[emp.role].label}
                    </span>
                    <span className="text-muted-foreground">
                      {emp.lastLoginAt
                        ? `Last login ${new Date(emp.lastLoginAt).toLocaleDateString("en-IN")}`
                        : "Never signed in"}
                    </span>
                  </div>
                  {canEditEmp && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setFormTarget({ open: true, editing: emp })}
                      >
                        <Pencil size={13} />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setResetTarget(emp);
                          setResetPwd("");
                        }}
                      >
                        <KeyRound size={13} />
                        Reset Password
                      </Button>
                      {emp.id !== user.id && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await updateUserApi(emp.id, { active: !emp.active });
                              await qc.invalidateQueries({ queryKey: ["users"] });
                              toast.success(
                                emp.active ? "Account deactivated" : "Account activated",
                              );
                            } catch (err) {
                              toast.error(
                                err instanceof Error ? err.message : "Unable to update status",
                              );
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {emp.active ? "Deactivate" : "Activate"}
                        </Button>
                      )}
                      {canDeleteEmp && (
                        <Button size="sm" variant="outline" onClick={() => setDeleteTarget(emp)}>
                          <Trash2 size={13} />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="hidden table-scroll md:block">
            <table>
              <thead>
                <tr>
                  <th>EMPLOYEE</th>
                  <th>ROLE</th>
                  <th>STATUS</th>
                  <th>LAST SIGN IN</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => {
                  const isRestrictedOwnerRow = emp.role === "owner" && user.role !== "owner";
                  const canModifyRow = can("user_management", "edit") && !isRestrictedOwnerRow;
                  const canDeleteRow =
                    can("user_management", "delete") && !isRestrictedOwnerRow && emp.id !== user.id;

                  return (
                    <tr key={emp.id}>
                      <td>
                        <div className="font-semibold text-foreground">
                          {emp.name}
                          {emp.id === user.id && (
                            <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              You
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{emp.email}</div>
                      </td>
                      <td>
                        <span className="rounded-full border border-primary/35 bg-primary/12 px-2.5 py-0.5 text-xs font-medium text-primary">
                          {ROLE_META[emp.role].label}
                        </span>
                      </td>
                      <td>
                        <span className={`status ${emp.active ? "" : "out"}`}>
                          {emp.active ? "Active" : "Deactivated"}
                        </span>
                      </td>
                      <td className="text-xs text-muted-foreground">
                        {emp.lastLoginAt
                          ? new Date(emp.lastLoginAt).toLocaleString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "Never signed in"}
                      </td>
                      <td>
                        {canModifyRow ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit employee & role"
                              aria-label={`Edit ${emp.name}`}
                              onClick={() => setFormTarget({ open: true, editing: emp })}
                            >
                              <Pencil size={14} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reset password"
                              aria-label={`Reset password for ${emp.name}`}
                              onClick={() => {
                                setResetTarget(emp);
                                setResetPwd("");
                              }}
                            >
                              <KeyRound size={14} />
                            </Button>
                            {emp.id !== user.id && (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await updateUserApi(emp.id, { active: !emp.active });
                                    await qc.invalidateQueries({ queryKey: ["users"] });
                                    toast.success(
                                      emp.active ? "Account deactivated" : "Account activated",
                                    );
                                  } catch (err) {
                                    toast.error(
                                      err instanceof Error
                                        ? err.message
                                        : "Unable to update status",
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                              >
                                {emp.active ? "Deactivate" : "Activate"}
                              </Button>
                            )}
                            {canDeleteRow && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Delete employee"
                                aria-label={`Delete ${emp.name}`}
                                onClick={() => setDeleteTarget(emp)}
                              >
                                <Trash2 size={14} />
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Lock size={12} /> Owner protected
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!filtered.length && (
            <div className="empty">
              {usersQuery.isPending ? "Loading employees…" : "No matching employees found."}
            </div>
          )}
        </section>
      ) : (
        <section className="panel p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Centralized Role Permission Matrix</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {canEditPerms
                  ? "Configure module permissions for non-Owner roles. The Owner role is permanently unrestricted."
                  : "Read-only matrix view. Only the Owner can modify permission assignments."}
              </p>
            </div>
            {canEditPerms && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setDraftOverrides({})}
                >
                  Reset to Defaults
                </Button>
                <Button
                  size="sm"
                  disabled={busy || !draftOverrides}
                  onClick={() => void savePermissionsMatrix()}
                >
                  <Save size={14} />
                  Save Permissions
                </Button>
              </div>
            )}
          </div>

          <div className="grid gap-4">
            {ROLE_IDS.map((roleId) => {
              const roleMeta = ROLE_META[roleId];
              const perms: PermissionSet = matrix[roleId];
              const isOwnerRow = roleId === "owner";
              const isRoleEditable = canEditPerms && !isOwnerRow;
              return (
                <div key={roleId} className="rounded-lg border border-border bg-background p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{roleMeta.label}</span>
                        {isOwnerRow && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            <Lock size={10} /> Always Full &amp; Unrestricted
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{roleMeta.description}</p>
                    </div>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {MODULE_KEYS.map((mod) => {
                      const def = MODULE_LABELS[mod];
                      const modPerms = perms[mod] as Record<string, boolean>;
                      return (
                        <div key={mod} className="rounded-md border border-border/70 bg-card p-3">
                          <div className="mb-2 text-xs font-semibold text-foreground">
                            {def.title}
                          </div>
                          <div className="grid gap-1.5">
                            {def.flags.map((f) => {
                              const checked = Boolean(modPerms[f.key]);
                              return (
                                <label
                                  key={f.key}
                                  className="flex cursor-pointer items-center justify-between text-xs text-muted-foreground"
                                >
                                  <span>{f.label}</span>
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={!isRoleEditable}
                                    onChange={() =>
                                      toggleMatrixFlag(roleId as ConfigurableRoleId, mod, f.key)
                                    }
                                    className="h-3.5 w-3.5 accent-primary disabled:opacity-60"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {canEditPerms && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Default fallback rules preserved: {Object.keys(getDefaultPermissionMatrix()).length}{" "}
              predefined roles. Changes sync immediately to server authorization checks.
            </p>
          )}
        </section>
      )}

      {formTarget.open && (
        <EmployeeFormDialog
          key={formTarget.editing?.id ?? "new"}
          open={formTarget.open}
          editing={formTarget.editing}
          actorRole={user.role}
          actorId={user.id}
          onOpenChange={(open) => setFormTarget((prev) => ({ ...prev, open }))}
          onSaved={async () => {
            await qc.invalidateQueries({ queryKey: ["users"] });
          }}
        />
      )}

      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
      >
        <DialogContent className="bg-card sm:max-w-[420px]">
          <DialogTitle>Reset Password — {resetTarget?.name}</DialogTitle>
          <DialogDescription>
            Enter a new password (minimum 8 characters). Active sessions for this employee will be
            revoked immediately.
          </DialogDescription>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!resetTarget) return;
              setBusy(true);
              try {
                await resetUserPasswordApi(resetTarget.id, resetPwd);
                setResetTarget(null);
                toast.success("Password reset cleanly");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Unable to reset password");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              New Password
              <input
                type="password"
                value={resetPwd}
                onChange={(e) => setResetPwd(e.target.value)}
                minLength={8}
                required
                placeholder="Minimum 8 characters"
              />
            </label>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                <KeyRound size={14} />
                {busy ? "Resetting…" : "Reset Password"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="bg-card">
          <DialogTitle>Delete {deleteTarget?.name}?</DialogTitle>
          <DialogDescription>
            This permanently deletes this employee account and revokes access. Historical audit logs
            are preserved.
          </DialogDescription>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (!deleteTarget) return;
                setBusy(true);
                try {
                  await deleteUserApi(deleteTarget.id);
                  setDeleteTarget(null);
                  await qc.invalidateQueries({ queryKey: ["users"] });
                  toast.success("Employee deleted");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Unable to delete employee");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete Account
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
