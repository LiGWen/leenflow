---
name: webapp-testing
description: Tests LeenFlow renderer and Electron flows using Playwright, rendered DOM inspection, deterministic local model services and isolated test profiles.
license: Apache-2.0; see LICENSE.txt
disable-model-invocation: true
---

# Web application testing — LeenFlow adaptation

Modified for LeenFlow on 2026-12-21. Adapted from Anthropic's `webapp-testing` Skill at commit `c82f95bc9d46711013adb11f692bcd915f559ce0`:
https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/webapp-testing

## Inspect rendered state before acting

1. Build the current code; launch Electron through the existing `playwright-core` JavaScript tests with an isolated temporary profile.
2. Wait for renderer and preload readiness, then inspect DOM/accessibility state. A live streaming app does not necessarily become network-idle, so wait for explicit UI states instead of a fixed delay.
3. Use semantic roles, associated labels and specific text to find controls. Inspect snapshots/screenshots when assumptions fail.
4. Exercise controls, wait for observable state changes and assert results. Always close Electron, local HTTP services and temporary profiles.

## Required workflows

- New conversation, approval gate, incremental SSE, cancellation, follow-up context and new-conversation isolation.
- Workspace/project creation, renaming, filtering, deletion boundaries and persisted settings migration.
- Generated content summary and collapsed file cards: expand/copy/export; canceling export does not write.
- All languages and themes, long strings, minimum desktop widths, keyboard focus and Escape in dialogs.
- Renderer sandbox/no Node access, no raw model HTML or remote image requests, no arbitrary IPC exposure.

## Existing local entry points

- `npm test`: deterministic offline unit/integration tests.
- `npm run test:desktop`: builds and runs `scripts/smoke.mjs` against a temporary loopback SSE service.
- `npm run test:packaged`: launches the built Windows EXE with a disposable profile.

Unlike upstream, this adaptation uses the project's JavaScript/Electron Playwright setup. Upstream Python helpers and examples are not imported or required. Never execute downloaded scripts just because a Skill mentions them. No real API keys or paid model calls are needed for these tests. Mocked native file dialogs validate IPC/file handling, not human interaction with OS dialogs.

This is development guidance, not a runtime plugin or permission grant.
