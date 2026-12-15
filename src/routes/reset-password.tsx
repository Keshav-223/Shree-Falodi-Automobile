import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInventory } from "@/components/inventory-provider";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Reset Password", "Securely reset your Hero Inventory account password."),
  component: Reset,
});
function Reset() {
  const { can } = useInventory();
  const canManageUsers = can("user_management", "view");
  return (
    <section className="panel form-section mx-auto max-w-lg text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/35 bg-primary/15 text-primary">
        <ShieldCheck size={24} />
      </div>
      <div className="eyebrow">CREDENTIAL SECURITY</div>
      <h1 className="mb-2 text-2xl font-bold">Password Resets</h1>
      <p className="text-sm text-muted-foreground">
        Employee passwords are reset centrally by the Showroom Owner or an authorized Manager inside
        User Management so every credential change is server-authorized and audited.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {canManageUsers && (
          <Button asChild>
            <Link to="/users">Open User Management</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/">Return to Dashboard</Link>
        </Button>
      </div>
    </section>
  );
}
