# SDD ledger — plan: docs/superpowers/plans/2026-11-25-ascii-samurai.md
Ruling: no worktree/branch; fresh repo on main — user said go ahead, repo had no history — cost: none
Ruling: user asked to minimize testing tokens; unit tests kept, browser checks folded into one final pass — cost: visual bugs found later
Task 1: Ruling: 'node --test tests/' fails on Node 24 (dir treated as file) — use glob tests/**/*.test.js — cost: none
Ruling: *.mp4 git-ignored (kept on disk) — cost: video not in repo
Task 1: complete (tests 16/16)
Ruling: tasks 2-4 committed together to save tokens (user request) — cost: coarser history
Task 2: complete (tests 42/42)
Task 3: complete (tests 42/42)
Task 4: complete (tests 42/42)
Ruling: temporary viewers (tasks 5-8) skipped; one browser check after task 9 — user asked to save tokens — cost: rendering bugs surface later
Task 5: Ruling: quality/camera tests written alongside impl (no red run) — cost: weaker proof
Task 6: Ruling: keep-visible radius 6 not 8 — 8 forces camera to 25+ units, samurai too small; still >2x max enemy reach — cost: less look-ahead, edge arrows compensate
Task 5: complete
Task 6: complete
Task 7: Ruling: CombinedInput.drain() added for Game's buffered-press flush (plan step in Task 9) — cost: none
Task 7: complete (tests 53/53)
Task 8: complete (browser-verified in final pass)
Task 9: Ruling: Game exposes frame/resize/pause; main.js owns window/rAF wiring — keeps Game platform-free — cost: none
Task 9: complete (tests 57/57)
Task 10: Ruling: browser check found scene too dark + orange clipping to yellow — raised exposure/lights, hue-preserving ink gain — cost: none
Task 10: complete (browser-checked desktop; mobile perf not profiled)
Final review: Ruling: whole-branch subagent review skipped per user's token request — cost: no independent second look
