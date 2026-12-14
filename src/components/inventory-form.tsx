import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ThemedSelect } from "@/components/ui/themed-select";
import { Save, Package, Bike } from "lucide-react";
import { toast } from "sonner";
import { capitalizeText, itemSchema, toTitleCase, type Item } from "@/lib/inventory";
import { useInventory } from "./inventory-provider";
import {
  bikeCategoryOptions,
  bikeAbsOptions,
  readBikeCategory,
  writeBikeCategory,
} from "@/lib/bike-category";
export function InventoryForm({
  kind,
  item,
  onSaved,
}: {
  kind: "part" | "bike";
  item?: Item;
  onSaved?: () => void;
}) {
  const { saveItem } = useInventory();
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const savedCategory = readBikeCategory(item?.category ?? "");
  const fields =
    kind === "part"
      ? [
          ["name", "Part name"],
          ["model", "Compatible bike model"],
        ]
      : [
          ["name", "Bike model name"],
          ["colour", "Colour"],
        ];
  return (
    <>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const f = new FormData(e.currentTarget);
          const str = (k: string) => String(f.get(k) ?? "").trim();
          const num = (k: string) => Number(f.get(k) ?? 0);
          try {
            const value = itemSchema.parse({
              kind,
              name: kind === "bike" ? capitalizeText(str("name")) : toTitleCase(str("name")),
              sku: kind === "part" ? (item?.sku ?? null) : null,
              category:
                kind === "bike"
                  ? writeBikeCategory(str("bike_category"), str("bike_abs"))
                  : (item?.category ?? ""),
              model: capitalizeText(kind === "bike" ? str("name") : str("model")),
              variant: item?.variant ?? "",
              colour: toTitleCase(str("colour")),
              engine_cc: item?.engine_cc ?? 0,
              vin: kind === "bike" ? (item?.vin ?? null) : null,
              engine_number: kind === "bike" ? (item?.engine_number ?? null) : null,
              quantity: num("quantity"),
              purchase_price: item?.purchase_price ?? 0,
              selling_price: kind === "bike" ? (item?.selling_price ?? 0) : num("selling_price"),
              supplier: item?.supplier ?? "",
              arrival_date: item?.arrival_date ?? new Date().toISOString().slice(0, 10),
            });
            await saveItem(value, item?.id);
            toast.success(item ? "Inventory updated" : "Inventory added successfully");
            if (onSaved) onSaved();
            else await navigate({ to: kind === "part" ? "/parts" : "/bikes" });
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Unable to save inventory");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          {fields.map(
            ([key, title]) =>
              key && (
                <label key={key}>
                  {title}
                  <input
                    name={key}
                    className={
                      key === "model" || (kind === "bike" && key === "name")
                        ? "uppercase"
                        : "capitalize"
                    }
                    defaultValue={item ? String(item[key as keyof Item] ?? "") : ""}
                    required
                    type={key === "engine_cc" ? "number" : "text"}
                    min={0}
                  />
                </label>
              ),
          )}
          {kind === "bike" && (
            <fieldset className="col-span-full">
              <legend className="mb-3 text-base font-semibold">Category</legend>
              <div className="form-grid">
                <label>
                  DRS / DSS
                  <ThemedSelect
                    name="bike_category"
                    aria-label="DRS / DSS"
                    defaultValue={savedCategory.system}
                    options={bikeCategoryOptions}
                  />
                </label>
                <label>
                  ABS
                  <ThemedSelect
                    name="bike_abs"
                    aria-label="ABS"
                    defaultValue={savedCategory.abs}
                    options={bikeAbsOptions}
                  />
                </label>
              </div>
            </fieldset>
          )}
          {(kind === "bike"
            ? [["quantity", "Available quantity"]]
            : [
                ["quantity", "Available quantity"],
                ["selling_price", "Selling price (₹)"],
              ]
          ).map(
            ([key, title]) =>
              key && (
                <label key={key}>
                  {title}
                  <input
                    name={key}
                    defaultValue={item ? Number(item[key as keyof Item]) : 0}
                    type="number"
                    min={0}
                    step={key === "quantity" ? "1" : "0.01"}
                    required
                  />
                </label>
              ),
          )}
        </div>
        <div className="mt-7 flex justify-end gap-3">
          <Button
            variant="outline"
            type="button"
            onClick={() =>
              onSaved ? onSaved() : navigate({ to: kind === "part" ? "/parts" : "/bikes" })
            }
          >
            Cancel
          </Button>
          <Button disabled={busy} type="submit">
            <Save size={16} />
            {busy ? "Saving…" : item ? "Save changes" : "Add inventory"}
          </Button>
        </div>
      </form>
    </>
  );
}
export function AddInventory({ initialKind }: { initialKind?: "part" | "bike" | undefined }) {
  const [selectedKind, setSelectedKind] = useState<"part" | "bike" | null>(initialKind ?? null);
  const kind = initialKind ?? selectedKind;
  const direct = Boolean(initialKind);

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {direct
              ? initialKind === "part"
                ? "PARTS INVENTORY"
                : "BIKES INVENTORY"
              : "INVENTORY MANAGEMENT"}
          </div>
          <h1>
            {direct
              ? initialKind === "part"
                ? "Add Spare Part"
                : "Add New Bike"
              : "Add Inventory"}
            <span className="text-primary">.</span>
          </h1>
          <p className="subtitle">
            {direct
              ? initialKind === "part"
                ? "Add genuine spare parts and accessories directly to your showroom."
                : "Add new motorcycles directly to your showroom stock."
              : "Bring new parts and motorcycles into your showroom."}
          </p>
        </div>
      </div>
      {!direct && (
        <div className="grid max-w-[900px] grid-cols-1 gap-4 sm:grid-cols-2">
          <Button
            variant={kind === "part" ? "default" : "outline"}
            className="type-option"
            onClick={() => setSelectedKind("part")}
          >
            <Package size={24} />
            <div className="text-left">
              Add Spare Part
              <div className="mt-1 text-xs opacity-70">Genuine parts & accessories</div>
            </div>
          </Button>
          <Button
            variant={kind === "bike" ? "default" : "outline"}
            className="type-option"
            onClick={() => setSelectedKind("bike")}
          >
            <Bike size={24} />
            <div className="text-left">
              Add New Bike
              <div className="mt-1 text-xs opacity-70">Motorcycles & showroom stock</div>
            </div>
          </Button>
        </div>
      )}
      {kind && (
        <section className={`panel form-section ${direct ? "" : "mt-6"}`}>
          <h2 className="mb-6 text-lg">
            {kind === "part" ? "Spare part details" : "Motorcycle details"}
          </h2>
          <InventoryForm key={kind} kind={kind} />
        </section>
      )}
    </>
  );
}
