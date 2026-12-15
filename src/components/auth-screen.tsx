import { useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { HeroLogo } from "./hero-logo";
import { useInventory } from "./inventory-provider";

export function AuthScreen() {
  const { needsOwnerSetup, setupOwner, login } = useInventory();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    if (needsOwnerSetup) {
      if (!name.trim()) {
        setFormError("Please enter the Owner name.");
        return;
      }
      if (password.length < 8) {
        setFormError("Password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setFormError("Passwords do not match.");
        return;
      }
    }
    setBusy(true);
    try {
      if (needsOwnerSetup) {
        await setupOwner(name.trim(), email.trim(), password);
        toast.success("Owner account created and signed in");
      } else {
        await login(email.trim(), password);
        toast.success("Signed in successfully");
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex justify-center">
          <div className="home-brand-lockup">
            <div className="home-brand-emblem">
              <HeroLogo className="h-10 w-10 shrink-0" />
            </div>
            <div className="flex min-w-0 flex-col items-start">
              <div className="eyebrow home-brand-eyebrow">SHOWROOM PORTAL</div>
              <h1 className="home-brand-title text-xl sm:text-2xl">Shree Falodi Automobile</h1>
            </div>
          </div>
        </div>

        <section className="panel p-6 sm:p-7">
          <div className="mb-5 flex items-start gap-3">
            <span className="rounded-lg border border-primary/35 bg-primary/12 p-2.5 text-primary">
              {needsOwnerSetup ? <ShieldCheck size={20} /> : <Lock size={20} />}
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                {needsOwnerSetup ? "First-Time Owner Setup" : "Employee Sign In"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {needsOwnerSetup
                  ? "Create the primary Owner account to enable role-based access control. All existing showroom inventory, sales, and bookings are preserved."
                  : "Sign in with your showroom employee email and password to access authorized modules."}
              </p>
            </div>
          </div>

          <form className="grid gap-4" onSubmit={handleSubmit}>
            {needsOwnerSetup && (
              <label>
                Owner Full Name
                <input
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="e.g. Keshav Gupta"
                  required
                  autoComplete="name"
                />
              </label>
            )}

            <label>
              Email Address
              <input
                name="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormError(null);
                }}
                placeholder="employee@shreefalodiauto.com"
                required
                autoComplete="email"
              />
            </label>

            <label>
              Password
              <div className="relative">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={needsOwnerSetup ? "Minimum 8 characters" : "Enter your password"}
                  minLength={needsOwnerSetup ? 8 : 1}
                  required
                  className="pr-10"
                  autoComplete={needsOwnerSetup ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-primary"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {needsOwnerSetup && (
              <label>
                Confirm Password
                <input
                  name="confirm_password"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Re-enter Owner password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
            )}

            {formError && (
              <p
                role="alert"
                className="rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-xs text-primary"
              >
                {formError}
              </p>
            )}

            <Button type="submit" disabled={busy} className="mt-1 w-full">
              <UserCheck size={16} />
              {busy
                ? needsOwnerSetup
                  ? "Creating Owner account…"
                  : "Signing in…"
                : needsOwnerSetup
                  ? "Create Owner Account & Enter"
                  : "Sign In"}
            </Button>
          </form>

          {!needsOwnerSetup && (
            <p className="mt-4 border-t border-border pt-3 text-center text-[11px] text-muted-foreground">
              Accounts and roles are managed by the showroom Owner in User Management.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
