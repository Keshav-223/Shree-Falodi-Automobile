import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Reset Password", "Securely reset your Hero Inventory account password."),
  component: Reset,
});
function Reset() {
  const [busy, setBusy] = useState(false);
  return (
    <section className="panel form-section mx-auto">
      <h1 className="mb-6 text-2xl">Set a new password</h1>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const f = new FormData(e.currentTarget);
          const password = String(f.get("password"));
          if (password !== f.get("confirm")) {
            toast.error("Passwords do not match");
            setBusy(false);
            return;
          }
          const r = await supabase.auth.updateUser({ password });
          toast[r.error ? "error" : "success"](r.error?.message ?? "Password updated successfully");
          setBusy(false);
        }}
      >
        <label>
          New password
          <input name="password" type="password" minLength={8} required />
        </label>
        <label>
          Confirm password
          <input name="confirm" type="password" minLength={8} required />
        </label>
        <Button disabled={busy}>Update password</Button>
      </form>
    </section>
  );
}
