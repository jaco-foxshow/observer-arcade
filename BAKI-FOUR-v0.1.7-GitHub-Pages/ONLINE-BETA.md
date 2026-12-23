# BAKI × FOUR v0.1.9 — public online duel
2026-12-23

- Anyone can host or join with a random four-character code (32 unambiguous letters/digits, case-insensitive). No registration or friend list. An existing Firebase authenticated session is reused; otherwise arcade visitor anonymous auth is initialized lazily when creating or joining.
- Signaling uses the separate `guildBakiRoomsV02` namespace and requires the additive public rules to be published before this release. Private full rules are not stored in this public repository. All original rules, including the v0.1.8 member room namespace, remain unchanged.
- One room per UID; at least 60 seconds between creates and 15 seconds between join attempts, including incorrect codes. Each room is valid for 2 minutes. A join lease authorizes one code, and an atomic claim admits only one guest. Offers are only readable by that guest; rooms cannot be listed. One bounded collision retry; old codes belonging to another host are never removed. SDP is capped at 16,000 characters per offer/answer.
- No game-state data, game frames, or online results are sent to Firebase. Room and listeners are removed after RTC handshake; rematches reuse the RTCDataChannel. No new image assets. Both-background browser suspension may delay local cleanup until resumed; waiting room expiry is the fallback.
- Local or remote hidden state pauses the match; 30 seconds in the background ends it. Page navigation attempts immediate cleanup. No paid TURN or relay. Certain networks cannot establish a direct connection; actual iOS/5G and cross-network use require real device testing.
- Public abuse limits are per authenticated UID, not a global quota ceiling; anonymous accounts can be regenerated and denied requests also consume some bandwidth. Administrators can disable new public room creation/join by setting `guildBakiRoomsV02/disabled` to true. Existing peer connections and original guild rules remain unaffected. This is a low-traffic design, not a guarantee against exhaustion.
- Tests: syntax, two independent simulated game clients with 4-character code, attack, rematch, 29-second resume, 30-second expiry, and pagehide. Real Firebase emulator exercised public/denied permissions, collision and stale lease behavior, cooldown, claims, disabled switch. Actual signaling module exercised against local Emulator via REST adapter, including collision retry and cleanup (realtime subscription/onDisconnect simulated, not production).
- Run `node tests/baki-online-v019.cjs` for game simulation. With a local RTDB emulator on port 19090 and private rules file, run `BAKI_RULES_PATH=/path/to/firebase-v0147-baki-public-rules.txt node tests/baki-signal-v019.cjs`.
- Rollback by reverting the v0.1.9 release commit. Existing published game URL and art remain unchanged.

## v0.1.10 — mobile input hotfix (2026-12-23)

- Mobile result action order: cloud ranking, return to menu, continue/retry, cloud save. Desktop unchanged. Save identity/input/privacy remain intact; no cloud changes.
- Suppress native touch gestures on gameplay targets; keep modal scrolling and editable form controls. Release online input if pointer capture is lost. No global zoom lock.
- Chromium iPhone-size/touch emulation passed: result action order, guest input, mock cloud save, continue, held down and release, viewport scale, desktop order; no external requests. Physical iPhone Safari behavior still needs device confirmation. Run `BAKI_CHROMIUM=/path/to/chromium node tests/baki-mobile-v0110.cjs` with Playwright available.
