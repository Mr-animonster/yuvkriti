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

## App structure

- Keep screens in `src/routes`, reusable visual elements in `src/components`, and shared game contracts or server-only actions in `src/lib`; this keeps route discovery predictable and security boundaries clear.
- Keep wedding obstacle identities and reactions in a browser-safe shared catalog, with co-op timing owned by the display simulation; this keeps canvas art and collision outcomes consistent without controller changes.
- Keep couple questions hardcoded in `src/lib/couple-questions.ts` with quiz timing and scoring in the display simulation; controllers only send answers, so one source decides rewards.
- Track obstacle plate entry times per simulated lane in a weak map; wall-clock fades then work during countdowns and reset with new lanes without altering gameplay state.
- Own display music in WeddingAudioEngine, starting on a host gesture and disposing on exit/replay; this keeps uploaded music and the instrumental fallback under the same volume and finale lifecycle.
- Keep opening content and its input-gating clock in intro-story.ts, separate from the runner budget; the display alone advances the intro, countdown, and gameplay.
