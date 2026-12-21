---
name: frontend-design
description: Applies intentional typography, hierarchy, restrained visual design and accessibility when building or reviewing LeenFlow interfaces.
license: Apache-2.0; see LICENSE.txt
disable-model-invocation: true
---

# Frontend design — LeenFlow adaptation

Modified for LeenFlow on 2026-12-21. Adapted from Anthropic's `frontend-design` Skill at commit `c82f95bc9d46711013adb11f692bcd915f559ce0`:
https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design

## Design for the actual task

LeenFlow is a desktop conversation workbench, not a marketing landing page. Prioritize readable conversation content and clear model/data destinations. Keep input, current workspace/project and approval controls discoverable.

1. Plan a compact token system: background, panel, text, muted text, borders, accent, code block and focus colors. All eight themes must share this system.
2. Use deliberate type hierarchy, readable line lengths and comfortable line height. System fonts keep Chinese and other scripts legible without remote font requests.
3. Use borders, labels and spacing to communicate information, not as decoration. Avoid unnecessary all-caps eyebrows, artificial numbered sequences, excessive identical cards, and unrequested motion.
4. Distinguish user input, assistant summaries, generated file contents and execution approvals. Large code belongs in collapsed artifact cards, not duplicated in the conversation summary.
5. Preserve actual product boundaries: generated contents are proposals; workspaces classify conversations and do not authorize reading folders.
6. Use consistent action labels, helpful empty states and specific errors. Review long translations and filenames before declaring a layout complete.
7. Review the plan against the user brief; build; inspect rendered screenshots and interactions; remove distracting decoration.

## Quality floor

- Keyboard focus remains visible; icon buttons have labels; dialogs manage focus and Escape.
- Native form controls use the theme's color scheme. Color is not the only status signal.
- Respect reduced motion; keep scrolling under the user's control.
- Test 940/1024/1440 pixel widths and dark/light themes, long strings and large outputs.
- No remote images or fonts, raw model HTML, untrusted external navigation, arbitrary file APIs or command execution.

This is a Cursor development Skill, not a runtime plugin. It does not grant desktop permissions.
