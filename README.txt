Discord Theme Toggle 1.0.2 — stability update

Install / upgrade in Brave (native Wayland)
1. Unzip the archive. If already installed unpacked, back up the old folder
   and replace its files in the SAME directory to preserve extension ID/settings.
2. Open brave://extensions, enable Developer mode, and click Reload on the
   existing extension (or Load unpacked and select the extracted folder).
3. Disable/remove any duplicate copy, then refresh every Discord tab.
4. Enable Theme in the popup. Leave Solid colors (diagnostic) unchecked for gradients.

Features retained
- Eight presets: Blue, Purple, Emerald, Sunset, Rose, Gold, Ocean, Midnight.
- Discord dark and light palettes, including original preset gradient stops and
  spoiler colors. Custom gradient uses the same user-selected colors in both modes.
- Custom angle, three colors, three opacity values (including 0), Randomize.
- Green profile/avatar highlight when an editable input is focused or has text.
- Existing local-storage keys and values retained; no new permissions.

Changes
- Discord surface tokens contain CSS colors, never gradient images.
- A shared stylesheet applies gradient images only to the application mount and
  named main chat/sidebar containers. Other panels use palette-derived colors.
  Exact visual appearance may differ from 1.0.1; Discord's private CSS selectors
  can change over time. Original gradient stops and spoiler colors are preserved.
- No MutationObserver. Focus/input/change/reset events are coalesced to one
  scan per 100 ms at most, with a visible-tab 1 s fallback for programmatic edits.
  Tracking stops while disabled or hidden. Programmatic changes can take ~1.1 s.
- Theme updates coalesced to 100 ms; popup preview writes to 120 ms, with final
  save on change and best-effort save on popup close. Stale async loads are ignored.
- One active stylesheet; bounded cache (8 palettes + common stylesheet).
- Solid colors (diagnostic): suppresses only this extension's gradient images,
  retaining colors, spoiler styling, and input highlighting. Off by default.

Troubleshooting
If Discord goes black, try the diagnostic setting with native Wayland and keep
Brave's other settings unchanged. Compare normal gradient, solid colors, and
extension disabled, then compare a clean profile. Check Brave Task Manager
(Shift+Esc), brave://gpu, and DevTools Console/Performance for renderer errors.
Do not assume an extension or GPU driver is the sole cause until isolated.

Validation
JavaScript syntax and JSON manifest checked. Chromium 144 headless mock-DOM
and mocked extension API tests passed: 8 presets x 2 modes, computed CSS colors,
gradient images, custom angle/opacity zero, solid toggle, draft tracking,
10,000 DOM mutation pairs (no extra input scans in a 250 ms sample), disable
cleanup, popup controls and randomize. Actual Brave/Wayland and signed-in
Discord sessions have not been tested; browser policy blocked live extension
navigation in the test environment. No GPU/CPU or memory benchmark claimed.
