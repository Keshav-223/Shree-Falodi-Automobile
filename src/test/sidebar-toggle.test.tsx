import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SidebarToggleButton } from "@/components/app-shell";

describe("SidebarToggleButton", () => {
  it("renders the expanded sidebar toggle state with animated icon classes", () => {
    const onToggle = vi.fn();
    const html = renderToStaticMarkup(<SidebarToggleButton expanded={true} onToggle={onToggle} />);

    expect(html).toContain('aria-label="Hide sidebar"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("sidebar-toggle");
    expect(html).toContain("is-open");
    expect(html).toContain("sidebar-toggle-icon-close");
    expect(html).toContain("sidebar-toggle-icon-open");
  });

  it("renders the collapsed sidebar toggle state", () => {
    const onToggle = vi.fn();
    const html = renderToStaticMarkup(<SidebarToggleButton expanded={false} onToggle={onToggle} />);

    expect(html).toContain('aria-label="Show sidebar"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("is-collapsed");
  });
});
