import { Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROLE_META } from "@/lib/rbac";
import { useInventory } from "./inventory-provider";

export function AccessDenied({
  moduleName,
  message,
}: {
  moduleName: string;
  message?: string | undefined;
}) {
  const { user } = useInventory();
  const roleLabel = user ? ROLE_META[user.role].label : "Guest";

  return (
    <section
      role="alert"
      className="panel mx-auto my-8 max-w-xl border-primary/35 p-6 text-center sm:p-8"
    >
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
        <ShieldAlert size={24} />
      </div>
      <div className="eyebrow">ACCESS CONTROL</div>
      <h1 className="text-2xl font-bold text-foreground">Access Denied</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {message ??
          `Your current role (${roleLabel}) does not have permission to open ${moduleName}.`}
      </p>
      <div className="mt-6 flex justify-center">
        <Button asChild>
          <Link to="/">
            <ArrowLeft size={15} />
            Back to Dashboard
          </Link>
        </Button>
      </div>
    </section>
  );
}
