# PIP & THE CLOCKWORK SWARM — 16 Named Waves, 10 Machines, 3 Bosses, 14 Draft Upgrades, 3 Tower Floors

[![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/emasinves0-commits/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/emasinves0-commits/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

An entry for the make.fun [Make the best arcade game](https://make.fun/bounty/best-arcade-game-20261201-2000) bounty.

Pip the brass fox climbs the clocktower against the clockwork swarm. Twin-stick shooting is only half
the game: the swarm's bolts are ammunition if you **parry them on the metronome beat** — a PERFECT parry
reflects homing bolts, pays big score and **forges an orbit gear** that circles Pip shredding machines on
contact (take a hit and a gear knocks loose), grazing bolts that miss by a whisker charges the OVERWIND
pulse, and every cleared wave ends in a **draft: pick 1 of 3 upgrades** and build your rig run by run.

## How to play

- **Move** WASD / arrow keys · **Aim** mouse · **Shoot** hold click
- **Parry** Space / right-click — reflect bolts back at the machines. Parry inside the gold zone of the
  beat bar (120 BPM, ticked in sound and shown as a ring around Pip) for a PERFECT: homing bolts, +combo.
- **Graze** — bolts that pass within a whisker without hitting pay score, build the chain multiplier
  (up to x16) and charge OVERWIND; parry at full charge to pulse-clear every bolt around you.
- **Draft** — clear a wave, pick 1 of 3 upgrades (click or 1/2/3): Rapid Crank, Twin Barrels, Heavy Bolts,
  Swift Boots, Plated Heart, Wide Parry, Beat Keeper, Magnet Coil, Overwind+, Piercing Bolts, Beat Aegis,
  Second Wind, Orbit Gears, Overwind Nova.
- **Pause** P · **Instant restart** R or Space on the game-over screen.

## The tower

- 3 tower floors, each re-skinning the arena: Floor 1 **GEARWORKS**, Floor 2 **BELL LOFT**,
  Floor 3 **MAINSPRING VAULT** — climb them every 16-wave cycle, harder each time round.
- 10 machine kinds: Cogling (chaser), Slink (weaver shooter), Boltspitter (turret), Clacker (splits in two),
  Lancer (telegraphed dash), Halo (orbiter), Pendulum (arcing sweeper with a bolt fan),
  Sentry Bell (tolls a ring of 6 bolts), Coil Serpent (four-coil slitherer — every coil can be shot),
  Furnace (iron brute lobbing shells at telegraphed landing rings) — the nearest threat carries a
  pulsing ring so your eye lands right.
- 16 named wave patterns (FIRST TICKS, CROSSFIRE, PINCER, SPLIT STORM, DOUBLE WEAVE, COIL & LANCE, HALO RING,
  PENDULUM SWING, CLACKER CHOIR, BELL TOLL, SERPENT COILS, FURNACE ROW, FINAL OVERWIND…) that escalate in readable mixes.
- 3 bosses with phase changes and HP bars, one closing each floor: King Cog (radial bursts),
  Baron Bolt (volleys + summons), Mother Mainspring (spiral fire).
- Every death names its cause on the game-over screen ("Last hit: PENDULUM FAN"), next to the final score,
  wave and floor reached, machines scrapped, grazes and perfect parries.

## Run it

Static files, no network, no build step:

```sh
node serve.ts   # then open http://localhost:8080
```

Hand in the entry exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Structure

- `game/src/config.js` — tuning, palette, tower floors, wave patterns, upgrade cards
- `game/src/world.js` — rules and state: Pip, machines, bosses, parry/graze scoring, draft
- `game/src/render.js` — drawing: volumetric sprites, per-floor arena, HUD (score top, lives corner, wave + floor + beat bar), panels
- `game/src/input.js` — keyboard + mouse, same-frame movement, queued one-shot presses
- `game/src/audio.js` — synthesised Web Audio SFX and the metronome tick
- `game/src/shots.js` — the `?shot=` screenshot scenes, staged by an autopilot playing the real rules
- `game/src/main.js` — boot, fixed-step loop, screens, instant restart
- `main.ts` — copies `game/` + `screenshots/` to the output and writes `dossier.json`

MIT licensed. All art, names and sounds are original and drawn/synthesised in code.
