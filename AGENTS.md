<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Inventory architecture

- Keep inventory and stock history in Lovable Cloud with owner-scoped RLS; visitors see read-only sample rows so private stock never becomes public.
- Read inventory through a paginated server function and share one TanStack Query cache; database triggers record all stock changes atomically.
- Keep the showroom shell in the root route and inventory screens in separate leaf routes; centralize visual tokens in styles.css.
- Record last-updater identity from authenticated claims in a database trigger for every inventory write; never accept caller-supplied attribution or invent historical names.
- Capture each stock activity's modifier from authenticated claims in its insert trigger; immutable event attribution must not be inferred from the inventory's latest updater.
- Derive bike chart totals from the shared inventory cache with a tested model aggregation helper; combine colour entries without additional database reads.
- Animate inventory counters through a cancellable client-side hook that honors reduced motion; keep final quantities available to assistive technology throughout.
- Store motorcycle category dropdown selections in the existing category field through a shared encoding helper so add and edit restore the same choices without changing the schema.
