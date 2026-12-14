import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Item } from "@/lib/inventory";
import {
  evaluateBikeMovement,
  validateAddedBy,
  type MovementDirection,
  type MovementMeta,
} from "@/lib/bike-movement";

function BikeMovementForm({
  item,
  initialDirection,
  busy,
  onCancel,
  onSubmit,
}: {
  item: Item;
  initialDirection: MovementDirection;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (delta: number, meta: MovementMeta) => Promise<void>;
}) {
  const [direction, setDirection] = useState<MovementDirection>(initialDirection);
  const [quantityText, setQuantityText] = useState("1");
  const [addedBy, setAddedBy] = useState("");
  const [actorError, setActorError] = useState<string | null>(null);

  const evaluation = evaluateBikeMovement(item.quantity, direction, quantityText);

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!evaluation.valid || busy) return;
        try {
          const actor = validateAddedBy(addedBy);
          setActorError(null);
          await onSubmit(evaluation.delta, { addedBy: actor });
        } catch (err) {
          setActorError(
            err instanceof Error ? err.message : "Please enter who added this movement.",
          );
        }
      }}
    >
      <div
        role="group"
        aria-label="Movement direction"
        className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1"
      >
        {(
          [
            ["in", "Incoming", ArrowDown],
            ["out", "Outgoing", ArrowUp],
          ] as const
        ).map(([value, label, Icon]) => {
          const active = direction === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => setDirection(value)}
              className={`flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          Quantity
          <input
            name="quantity"
            type="number"
            min={1}
            step={1}
            value={quantityText}
            onChange={(e) => setQuantityText(e.target.value)}
            required
          />
        </label>
        <label>
          Added by
          <input
            name="added_by"
            type="text"
            className="capitalize"
            value={addedBy}
            onChange={(e) => {
              setAddedBy(e.target.value);
              if (actorError) setActorError(null);
            }}
            placeholder="Enter name"
            required
          />
        </label>
      </div>

      {actorError ? (
        <p className="text-sm text-primary">{actorError}</p>
      ) : (
        <p className={`text-sm ${evaluation.valid ? "text-muted-foreground" : "text-primary"}`}>
          {evaluation.valid
            ? `Stock will change from ${item.quantity} to ${evaluation.nextStock}.`
            : evaluation.error}
        </p>
      )}

      <div className="mt-1 flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !evaluation.valid}>
          {busy ? "Recording…" : "Record movement"}
        </Button>
      </div>
    </form>
  );
}

export function BikeMovementDialog({
  target,
  busy,
  onOpenChange,
  onRecord,
}: {
  target: { item: Item; direction: MovementDirection } | null;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onRecord: (item: Item, delta: number, meta: MovementMeta) => Promise<void>;
}) {
  return (
    <Dialog open={!!target} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card sm:max-w-[490px]">
        <DialogTitle className="text-xl font-bold">Record bike movement</DialogTitle>
        <DialogDescription>
          {target && (
            <>
              <span className="font-medium text-foreground">
                {target.item.name}
                {target.item.colour ? ` (${target.item.colour})` : ""}
              </span>{" "}
              · {target.item.quantity} in stock now
            </>
          )}
        </DialogDescription>
        {target && (
          <BikeMovementForm
            key={`${target.item.id}-${target.direction}`}
            item={target.item}
            initialDirection={target.direction}
            busy={busy}
            onCancel={() => onOpenChange(false)}
            onSubmit={(delta, meta) => onRecord(target.item, delta, meta)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
