import { useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { toast } from "sonner";
import { useInventory } from "./inventory-provider";
export function AuthDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user, refresh } = useInventory();
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [busy, setBusy] = useState(false);
  async function social(provider: "google" | "lovable") {
    const r = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (r.error) toast.error(r.error.message);
    else if (!r.redirected) {
      await refresh();
      onOpenChange(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>
          {user
            ? "Your showroom account"
            : mode === "signup"
              ? "Create your workspace"
              : mode === "reset"
                ? "Reset your password"
                : "Sign in to your showroom"}
        </DialogTitle>
        <DialogDescription>
          {user ? user.email : "Sign in to view and manage your showroom inventory."}
        </DialogDescription>
        {user ? (
          <Button
            onClick={async () => {
              await supabase.auth.signOut();
              await refresh();
              onOpenChange(false);
            }}
          >
            Sign out
          </Button>
        ) : (
          <>
            <form
              className="grid gap-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                const f = new FormData(e.currentTarget);
                const email = String(f.get("email"));
                const password = String(f.get("password"));
                try {
                  const r =
                    mode === "signup"
                      ? await supabase.auth.signUp({
                          email,
                          password,
                          options: { emailRedirectTo: window.location.origin },
                        })
                      : mode === "reset"
                        ? await supabase.auth.resetPasswordForEmail(email, {
                            redirectTo: window.location.origin + "/reset-password",
                          })
                        : await supabase.auth.signInWithPassword({ email, password });
                  if (r.error) throw r.error;
                  toast.success(
                    mode === "signup"
                      ? "Check your email to confirm your account."
                      : mode === "reset"
                        ? "Password reset email sent."
                        : "Signed in successfully",
                  );
                  if (mode === "login") {
                    await refresh();
                    onOpenChange(false);
                  }
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Sign-in failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Email address
                <input name="email" type="email" required autoComplete="email" />
              </label>
              {mode !== "reset" && (
                <label>
                  Password
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  />
                </label>
              )}
              <Button disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "signup"
                    ? "Create account"
                    : mode === "reset"
                      ? "Send reset link"
                      : "Sign in"}
              </Button>
            </form>
            <div className="flex justify-between">
              <Button
                variant="link"
                size="sm"
                onClick={() => setMode(mode === "signup" ? "login" : "signup")}
              >
                {mode === "signup" ? "Already have an account?" : "Create an account"}
              </Button>
              <Button
                variant="link"
                size="sm"
                onClick={() => setMode(mode === "reset" ? "login" : "reset")}
              >
                {mode === "reset" ? "Back to sign in" : "Forgot password?"}
              </Button>
            </div>
            <div className="border-t border-border pt-4 grid gap-2">
              <Button variant="outline" onClick={() => social("google")}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                Continue with Google
              </Button>
              <Button variant="outline" onClick={() => social("lovable")}>
                <LovableMark />
                Continue with Lovable
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
