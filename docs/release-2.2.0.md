# Stanza HR 2.2.0 — Stability, Interface & User Experience

December 11, 2026 · [Live demo](https://stanza-hr.duckdns.org) · [Source](https://github.com/ShadyAwad/Stanza-HR-v2/commit/f891758692bea047f021824770345dec867bd6c8) · [CI](https://github.com/ShadyAwad/Stanza-HR-v2/actions/runs/48762432813)

The easiest way to see what changed is to open Full Demo, then try Employee Demo. Each starts with a different workspace. Existing layouts and direct links still take priority.

- **Workspace Composer** brings attendance, team summaries, approvals and hiring together where permissions allow. Offscreen panels defer work and attendance components share the initial status read.
- **Sign-in and sessions** align all four shortcuts with the synthetic accounts, show retry timing and return confirmed expired sessions to login without resetting appearance.
- **Navigation** puts mobile search results first and keeps floating controls clear of blocking dialogs. Workspace history replaces redundant module Back buttons. Audit Trail keeps route parameters out of its filters.
- **Weekly Roster** consolidates leave actions and auto-save status. Narrow tab lists keep the selected view visible, including in RTL.
- **Interface** updates standardize close and action controls, theme scrollbars and keep update history in Help after dismissal.

The release passed Ubuntu and Windows CI and native ARM64 smoke checks. The public demo uses synthetic data, restricted uploads and server-side permissions. Concurrent request limits are active. Additional request-rate rules remain in observation mode.

**Asset credits.** Topography by [Steve Schoger, Hero Patterns](https://heropatterns.com/), unmodified SVG displayed through a themed mask, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Identity card model adapted from [React Bits Lanyard](https://reactbits.dev/components/lanyard?cameraDistance=50). React Bits © 2026 David Haz. See [upstream terms](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md).

See the [full changelog](https://github.com/ShadyAwad/Stanza-HR-v2/blob/f891758692bea047f021824770345dec867bd6c8/CHANGELOG.md) for details.
