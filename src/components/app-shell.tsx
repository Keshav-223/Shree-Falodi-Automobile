import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Package,
  Bike,
  Plus,
  Search,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowUpRight,
  CalendarCheck,
  ShieldCheck,
  ShoppingBag,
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

export interface SidebarToggleButtonProps {
  expanded: boolean;
  onToggle: () => void;
}

/** Animated button for collapsing or expanding the navigation sidebar across viewports. */
export function SidebarToggleButton({ expanded, onToggle }: SidebarToggleButtonProps) {
  const label = expanded ? "Hide sidebar" : "Show sidebar";
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className={`sidebar-toggle shrink-0 ${expanded ? "is-open" : "is-collapsed"}`}
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      onClick={onToggle}
    >
      <span className="sidebar-toggle-icons" aria-hidden="true">
        <PanelLeftClose size={17} className="sidebar-toggle-icon-close" />
        <PanelLeftOpen size={17} className="sidebar-toggle-icon-open" />
      </span>
    </Button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [search, setSearch] = useState("");
  const path = useLocation({ select: (l) => l.pathname });
  const navigate = useNavigate();
  const { items } = useInventory();
  const count = items.filter((i) => i.kind === "part" && i.quantity <= LOW_STOCK).length;

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mediaQuery = window.matchMedia("(max-width: 850px)");
    const syncViewport = () => {
      setIsMobile(mediaQuery.matches);
      if (!mediaQuery.matches) {
        setMobileOpen(false);
      }
    };
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const sidebarExpanded = isMobile ? mobileOpen : !desktopCollapsed;

  function handleSidebarToggle() {
    if (isMobile) {
      setMobileOpen((prev) => !prev);
    } else {
      setDesktopCollapsed((prev) => !prev);
    }
  }

  return (
    <>
      <aside
        aria-label="Showroom navigation"
        aria-hidden={isMobile ? !mobileOpen : desktopCollapsed}
        className={`app-sidebar ${mobileOpen ? "open" : ""} ${desktopCollapsed ? "collapsed" : ""}`.trim()}
      >
        <Link to="/" className="brand" onClick={() => setMobileOpen(false)}>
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
              onClick={() => setMobileOpen(false)}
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
      <div
        aria-hidden="true"
        className={`sidebar-shade ${mobileOpen ? "open" : ""}`.trim()}
        onClick={() => setMobileOpen(false)}
      />
      <div className={`workspace ${desktopCollapsed ? "sidebar-collapsed" : ""}`.trim()}>
        <header className="topbar">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <SidebarToggleButton expanded={sidebarExpanded} onToggle={handleSidebarToggle} />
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
          </div>
          <div className="flex shrink-0 items-center gap-4">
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
