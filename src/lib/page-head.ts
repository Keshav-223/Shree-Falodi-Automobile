export const pageHead = (name: string, description: string) => ({
  meta: [
    { title: `${name} | Hero Inventory` },
    { name: "description", content: description },
    { property: "og:title", content: `${name} | Hero Inventory` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
