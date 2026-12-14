import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroLogo, HomeBrandLockup } from "@/components/hero-logo";

describe("HeroLogo and HomeBrandLockup", () => {
  it("renders the Hero SVG emblem with paired white and red hover paths", () => {
    const html = renderToStaticMarkup(<HeroLogo />);

    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Hero logo"');
    expect(html).toContain('viewBox="-8 0 41 41"');
    expect(html).toContain("hero-logo-white");
    expect(html).toContain("hero-logo-red");
    expect(html).toContain("M24.5705 7.06641L15.625 0.335938V19.5074L24.5705 13.1919V7.06641Z");
  });

  it("renders the Home header lockup with Hero logo and Shree Falodi Automobile title", () => {
    const html = renderToStaticMarkup(
      <HomeBrandLockup subtitle="Inventory Overview · Welcome back." />,
    );

    expect(html).toContain("home-brand-lockup");
    expect(html).toContain("home-brand-emblem");
    expect(html).toContain("flex-col");
    expect(html).toContain("home-brand-title");
    expect(html).toContain('aria-label="Hero logo"');
    expect(html).toContain("Shree Falodi Automobile");
    expect(html).toContain("Inventory Overview · Welcome back.");
  });
});
