import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnimatedNumber } from "@/components/animated-number";

describe("AnimatedNumber accessible rendering", () => {
  it("keeps formatted final integer, decimal, and currency values available to assistive technology", () => {
    const intHtml = renderToStaticMarkup(<AnimatedNumber value={356} />);
    expect(intHtml).toContain('aria-hidden="true"');
    expect(intHtml).toContain('class="sr-only">356</span>');

    const currencyHtml = renderToStaticMarkup(<AnimatedNumber value={92000} currency />);
    expect(currencyHtml).toContain('aria-hidden="true"');
    expect(currencyHtml).toContain('class="sr-only">₹92,000</span>');

    const decimalHtml = renderToStaticMarkup(<AnimatedNumber value={1.4} decimals={1} />);
    expect(decimalHtml).toContain('class="sr-only">1.4</span>');
  });
});
