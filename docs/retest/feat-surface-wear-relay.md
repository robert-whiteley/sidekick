# Retest on the phone: the watch relay (no watch app yet)

Branch `feat/surface-wear-relay`. There is no Sidekick watch app, so the relay cannot be driven from
a watch. What can be checked on the phone is that adding it changed nothing. It needs a new store
build (native change).

| #   | Do                                                             | Pass                                                                      |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Install the build, open Sidekick, ask a typed question         | Answered as before; no `SidekickWear` or `[wear]` line in the log         |
| 2   | Phone with a Wear OS watch paired (any): use Sidekick as usual | Nothing new happens; no prompt, no new permission, no battery change seen |
| 3   | Settings → Apps → Sidekick → Permissions                       | No new permission compared with the build before                          |

When a watch app exists (`docs/decisions/0012-wear-os.md`): ask "what is 2 + 2" from the watch with
Sidekick open on the phone. Pass: the question appears in the phone's chat, the watch shows "4", and
the log has `[wear] question from the watch` then `[wear] answer sent back`.
