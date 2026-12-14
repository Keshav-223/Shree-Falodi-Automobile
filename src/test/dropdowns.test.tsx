import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComboInput } from "@/components/ui/combo-input";
import { ThemedSelect } from "@/components/ui/themed-select";

describe("Themed dropdown components", () => {
  it("renders ThemedSelect trigger with placeholder, hidden form value, and active option", () => {
    const emptyHtml = renderToStaticMarkup(
      <ThemedSelect
        name="sold_by"
        aria-label="Sold by"
        value=""
        placeholder="Select option"
        options={["Cash", "IDFC", "Hero", "Shriram"]}
      />,
    );
    expect(emptyHtml).toContain("Select option");
    expect(emptyHtml).toContain('name="sold_by"');
    expect(emptyHtml).toContain('role="combobox"');

    const selectedHtml = renderToStaticMarkup(
      <ThemedSelect
        name="sold_by"
        aria-label="Sold by"
        value="IDFC"
        options={["Cash", "IDFC", "Hero", "Shriram"]}
      />,
    );
    expect(selectedHtml).toContain('value="IDFC"');
  });

  it("renders ComboInput as an interactive themed combobox without native datalist", () => {
    const html = renderToStaticMarkup(
      <ComboInput
        name="booking_bike_model"
        aria-label="Bike Model"
        value="SPLENDOR PLUS"
        options={["SPLENDOR PLUS", "HF DELUXE", ""]}
        onChange={() => {}}
      />,
    );

    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-label="Toggle Bike Model dropdown"');
    expect(html).not.toContain("<datalist");
  });
});
