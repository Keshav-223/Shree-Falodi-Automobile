import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  Bike,
  Plus,
  Search,
  Bell,
  Menu,
  ArrowUpRight,
  CalendarCheck,
  ShieldCheck,
  ShoppingBag,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroLogo } from "./hero-logo";
import { useInventory } from "./inventory-provider";
import { LOW_STOCK } from "@/lib/inventory";
const nav = [
  { to: "/", label: "Home", icon: LayoutDashboard },
  { to: "/parts", label: "Parts Inventory", icon: Package },
  { to: "/bikes", label: "Bikes Inventory", icon: Bike },
  { to: "/sales", label: "Sales", icon: ShoppingBag },
  { to: "/bookings", label: "Bookings", icon: CalendarCheck },
  { to: "/add-inventory", label: "Add Inventory", icon: Plus },
] as const;
export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const path = useLocation({ select: (l) => l.pathname });
  const navigate = useNavigate();
  const { items } = useInventory();
  const count = items.filter((i) => i.kind === "part" && i.quantity <= LOW_STOCK).length;
  return (
    <>
      <aside className={`app-sidebar ${open ? "open" : ""}`}>
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <HeroLogo className="h-12 w-12 shrink-0" />
          <div>
            <div className="text-lg font-semibold leading-tight">Shree Falodi Automobiles</div>
            <div className="mt-1 text-sm text-muted-foreground">Inventory</div>
          </div>
        </Link>
        <div className="nav-caption">WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              onClick={() => setOpen(false)}
              className={`nav-item ${path === n.to ? "active" : ""}`}
            >
              <n.icon size={17} />
              {n.label}
              {path === n.to && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
            </Link>
          ))}
        </nav>
        <div className="mx-6 mt-10 border-t border-border pt-5">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <ShieldCheck size={14} className="text-success" />
            Hero Genuine Parts
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            Quality in every part.
            <br />
            Confidence in every ride.
          </p>
        </div>
      </aside>
      {open && <div className="sidebar-shade" onClick={() => setOpen(false)} />}
      <div className="workspace">
        <header className="topbar">
          <Button
            variant="ghost"
            size="icon"
            className="mobile-menu"
            aria-label="Open navigation"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </Button>
          <form
            className="global-search"
            onSubmit={(e) => {
              e.preventDefault();
              void navigate({ to: "/parts", search: { q: search } });
            }}
          >
            <Search size={16} />
            <input
              aria-label="Search all inventory"
              placeholder="Search parts, models or part numbers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>
          <div className="flex items-center gap-4">
            <span className="topbar-date text-[11px] text-muted-foreground">
              Hero Showroom <span className="mx-2">/</span> Inventory
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="View stock alerts"
              title="Stock alerts"
              asChild
            >
              <Link to="/parts" search={{ availability: "attention" }}>
                <span className="relative">
                  <Bell size={18} />
                  {count > 0 && (
                    <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-primary" />
                  )}
                </span>
              </Link>
            </Button>
          </div>
        </header>
        <main className="main animate-enter">{children}</main>
        <footer className="footer">
          <span className="footer-credit">
            Made by <span className="text-foreground">Keshav</span>{" "}
            <span className="text-primary">♥</span>
          </span>
          <span className="footer-meta">
            Hero Showroom Inventory <span className="mx-2">•</span> Showroom workspace{" "}
            <ArrowUpRight className="ml-1 inline" size={11} />
          </span>
        </footer>
      </div>
    </>
  );
}
