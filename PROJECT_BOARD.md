# Project Board

This is a living working-memory document for this repository.
It is intentionally lightweight. Humans and coding agents should update it when useful discoveries, ideas, plans, optimizations, problems, or follow-up work arise during normal development.
Do not turn this into a duplicate issue tracker or a dump of temporary thoughts.

## Inbox

Quick captures that still need classification.

## Ideas & Opportunities

Potential improvements, features, optimizations, or architectural ideas.

## Discoveries & Tips

Useful technical discoveries, undocumented behavior, shortcuts, implementation tricks, platform behavior, or reusable knowledge discovered while working.

## Experiments / Investigations

Things worth testing or researching before deciding whether to implement them.

## Open Questions

Important unresolved questions or uncertainties.

## Planned / Todo

Concrete work that is worth doing but is not part of the current task.

Use Markdown checkboxes where useful:

- [ ] Example item

## Done

Completed items that are still useful to retain because they document an important decision, discovery, or implementation.

Example:

- [x] Example improvement
  - Implemented: YYYY-MM-DD
  - Commit/PR: ...
  - Notes: ...

## Archive

Older completed/superseded items that still have historical value.

## SOURCE-04 — realtime result integrity

- [x] Keep successful empty-arrival responses distinct from HTTP, network and decoding failures. Partial results identify unavailable stops; a total outage retains the previous displayed snapshot when one exists.
- [x] Preserve visible errors after loading finishes and continue the established thirty-second refresh cadence after transient failure.
- [x] Use reported provider timestamps when available; otherwise label the time as a check rather than a provider observation. Failed refreshes do not advance the last successful label.
- [x] Add focused offline checks against the actual HTTP, extraction, rendering and refresh functions. No live provider or device acceptance is implied.
- Discovery: this repository contains the browser widget and stop catalog. Proxy, location-service and map-provider deployments and their authorization policies are external dependencies; the current repair does not change those configurations.
- [ ] Keep live browser/device acceptance and provider configuration review with their integration and security owners.
