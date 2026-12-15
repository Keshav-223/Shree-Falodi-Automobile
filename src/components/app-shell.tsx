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
  ClipboardList,
  LogOut,
  ShieldCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LOW_STOCK } from "@/lib/inventory";
import { ROLE_META, type ModuleKey } from "@/lib/rbac";
import { AuthScreen } from "./auth-screen";
import { HeroLogo } from "./hero-logo";
import { useInventory } from "./inventory-provider";

const navItems: ReadonlyArray<{
  to:
    | "/"
    | "/parts"
    | "/bikes"
    | "/sales"
    | "/bookings"
    | "/add-inventory"
    | "/users"
    | "/activity-logs";
  label: string;
  icon: typeof LayoutDashboard;
  requires?: ModuleKey;
  anyCreate?: boolean;
}> = [
  { to: "/", label: "Home", icon: LayoutDashboard, requires: "dashboard" },
  { to: "/parts", label: "Parts Inventory", icon: Package, requires: "parts" },
  { to: "/bikes", label: "Bikes Inventory", icon: Bike, requires: "bikes" },
  { to: "/sales", label: "Sales", icon: ShoppingBag, requires: "sales" },
  { to: "/bookings", label: "Bookings", icon: CalendarCheck, requires: "bookings" },
  { to: "/add-inventory", label: "Add Inventory", icon: Plus, anyCreate: true },
  { to: "/users", label: "User Management", icon: Users, requires: "user_management" },
  { to: "/activity-logs", label: "Activity Logs", icon: ClipboardList, requires: "activity_logs" },
];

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
  const { items, user, authLoading, can, logout } = useInventory();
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

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4">
        <div className="home-brand-emblem">
          <HeroLogo className="h-10 w-10 shrink-0" />
        </div>
        <p className="text-sm text-muted-foreground">Loading Shree Falodi Automobile workspace…</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const visibleNav = navItems.filter((item) => {
    if (item.anyCreate) {
      return can("parts", "create") || can("bikes", "create");
    }
    if (item.requires) {
      return can(item.requires, "view");
    }
    return true;
  });

  const roleInfo = ROLE_META[user.role];
  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const sidebarExpanded = isMobile ? mobileOpen : !desktopCollapsed;

  function handleSidebarToggle() {
    if (isMobile) {
      setMobileOpen((prev) => !prev);
    } else {
      setDesktopCollapsed((prev) => !prev);
    }
  }

  async function handleSignOut() {
    try {
      await logout();
      toast.success("Signed out");
    } catch {
      toast.error("Unable to sign out");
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
        <nav className="flex-1 overflow-y-auto">
          {visibleNav.map((n) => (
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

        <div className="sidebar-bottom grid gap-3">
          <div className="flex items-center gap-2.5">
            <span className="avatar">{initials || "U"}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-foreground">{user.name}</div>
              <div className="mt-0.5 truncate text-[10px] font-medium text-primary">
                {roleInfo.label}
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => void handleSignOut()}
          >
            <LogOut size={14} />
            Sign Out
          </Button>
          <div className="border-t border-border/70 pt-3">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck size={14} className="text-success" />
              Hero Genuine Parts
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
              Quality in every part. Confidence in every ride.
            </p>
          </div>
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
            {can("parts", "view") ? (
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
            ) : (
              <span className="truncate text-xs font-medium text-muted-foreground">
                Shree Falodi Automobile · {roleInfo.label}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="topbar-date inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              <span>{user.name}</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-primary">{roleInfo.shortLabel}</span>
            </span>
            {can("parts", "view") && (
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
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => void handleSignOut()}
            >
              <LogOut size={17} />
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
            Hero Showroom Inventory <span className="mx-2">•</span> {roleInfo.label} workspace{" "}
            <ArrowUpRight className="ml-1 inline" size={11} />
          </span>
        </footer>
      </div>
    </>
  );
}
