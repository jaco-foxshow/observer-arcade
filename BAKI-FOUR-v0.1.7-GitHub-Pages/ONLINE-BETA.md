# BAKI × FOUR v0.1.8 — online beta
2026-12-23

- Private 12-character invitation code; two authorized guild members, no friends or public lobby.
- Firebase RTDB is used only for non-trickle offer/answer and a small per-member room lease. One host room per minute, 2-minute expiry, one answer, no listing of rooms. On connection the room is deleted and answer listener removed; rematches reuse the peer channel. There is no Firebase game-state synchronization, result leaderboard, or new image asset.
- Requires matching additive Firebase rules for guildBakiRoomsV01 (based on Guild v0.14.7) to be published separately by the owner. Do not deploy the private complete rules to this public repository.
- Single-player and local-duel modes unchanged. Online matches do not submit leaderboard results or unlock dogs.
- Host-authoritative RTCDataChannel play, with guest-view mirroring and touch/keyboard. A brief connection outage pauses play, but permanent loss requires a new room code. No paid relay/TURN; some networks cannot connect.
- Checks: syntax and two independent VM clients, real browser desktop/mobile viewport with mock RTC channel and local RTDB emulator, Firebase rules emulator negative/positive tests. No production database writes. Actual cross-network WebRTC and iOS/5G require real device testing; sandbox ICE gathering produced no candidates and was fail-safe.
- Background handling: hidden tabs pause online play; after 30 seconds the local client or visible peer closes the room, including while pairing or between rounds. Page navigation attempts immediate cleanup. Both suspended clients may defer execution until resumed; waiting rooms retain the existing 2-minute Firebase expiry. No extra Firebase polling. VM tests cover 29-second resume, 30-second foreground-peer expiry, pending room expiry on return, and pagehide. Physical iOS/Android background behavior remains to be confirmed.
- Test: node tests/baki-online-v018.cjs
- Rollback: revert the v0.1.8 release commit. Existing game URL and art are unchanged.
