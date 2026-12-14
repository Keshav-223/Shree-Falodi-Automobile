export const bikeCategoryOptions = ["None", "DRS", "DSS"] as const;
export const bikeAbsOptions = ["None", "Dual Channel ABS", "Single Channel ABS"] as const;

const legacyAbsAliases: Record<string, (typeof bikeAbsOptions)[number]> = {
  "Dual Chanel ABS": "Dual Channel ABS",
  "Single Chanel ABS": "Single Channel ABS",
};

/** Decode stored motorcycle category string into DRS/DSS and ABS choices. */
export function readBikeCategory(category: string) {
  const choices = category.split(" · ").map((part) => legacyAbsAliases[part] ?? part);
  return {
    system: bikeCategoryOptions.find((option) => choices.includes(option)) ?? "None",
    abs: bikeAbsOptions.find((option) => option !== "None" && choices.includes(option)) ?? "None",
  };
}

/** Encode DRS/DSS and ABS dropdown selections into the inventory category column. */
export function writeBikeCategory(system: string, abs: string) {
  if (
    !bikeCategoryOptions.some((option) => option === system) ||
    !bikeAbsOptions.some((option) => option === abs)
  ) {
    throw new Error("Choose a valid motorcycle category");
  }
  return [system, abs].filter((option) => option !== "None").join(" · ") || "None";
}

/** Format a stored motorcycle category for display, omitting "None" and fixing legacy spellings. */
export function formatBikeCategory(category: string) {
  const { system, abs } = readBikeCategory(category);
  const formatted = [system, abs].filter((option) => option !== "None").join(" · ");
  if (formatted) return formatted;
  const trimmed = category.trim();
  return trimmed === "None" ? "" : trimmed;
}
