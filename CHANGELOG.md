# Ping-Remover Bloodmoon — Changelog

## 1.1.8 (2026-12-17)

### Fixed (Warrior)
- **Charging Slash that never happened**: when the server refused the dash (pressed just before the server ended the running skill, here 66 ms before the end of Combative Strike), the mod's own re-sends of the dash stopped as soon as the screen moved on to the slash. It then sent only the slash, five times; the server can't start the slash without the dash, so it refused all five, wrote five "CR_NOT_CONNECTED_DASHSHOT_SKILL" cheat lines to its log, and the screen showed a Charging Slash that did nothing (0.45 s). Now the dash is sent again 20 ms after each refusal (up to 4 times, the mod's own retry count), the slash is held until the server took the dash and then sent at once, and if the server never takes the dash the slash is not sent. After the server started the slash, the mod's re-sent copies of it are dropped. In a replay of a 4½-minute Warrior log (24 Charging Slashes), the one that failed would have started on the server 48 ms after the screen with no refused slash; the other 23 were not touched. New plain-JS plugin `libs/custom_plugins/warrior_dash_guard.js`; `pr wdash` turns it off and on.
- **Ghost skills (Warrior ghost guard)**: the ghost guard the Valkyrie has since 1.1.2 now also runs for the Warrior: a skill the screen shows but the server never starts is ended on screen (and the character put back if the fake animation moved it), another version started by the server is shown instead, and a late server start is shown then. The wait counts at most 200 ms of the mod's re-sends (Blade Waltz has 20 re-sends, 400 ms, longer than its ghost lasted; the server took all 101 real Blade Waltzes of the log within 200 ms). In the replay it acted once, on the only ghost (Blade Waltz shown after the chained Blade Draw while the server refused it), ending it after 280 ms instead of 410 ms; nothing else was touched. New plain-JS plugin `libs/custom_plugins/warrior_ghost_guard.js`; `pr wghost` turns it off and on. The Valkyrie plugins are unchanged.

### Changed
- `libs/plugins/emulation.js` offers `bmRawSend(name, event)`: sends a skill press to the server without the mod handling it as a new press (used by the Charging Slash fix so the dash is not shown a second time).

## 1.1.7 (2026-12-17)

### Changed
- **The ping mod now comes from [ballzyxx/ping](https://github.com/ballzyxx/ping)** (before: git.teragame.su/tera/ping). Ping-Remover reads your ping and jitter from it. That copy has these fixes:
  - The ping measuring no longer stops when another mod blocks a ping answer (the ping froze until the next loading screen).
  - `maxPingCacheSize` keeps exactly that many measurements; 1 or a bad value no longer makes the ping Infinity.
  - Loaded or reloaded while in the game, it measures at once (it did not measure until the next loading screen, so the ping stayed 0).
  - `toolbox load ping` works again after an unload, and `ping` no longer shows NaN before the first measurement.
  - With `usingVPN: false`: the output of ConnectionStats.exe is read line by line (split lines gave a ping of 0 or NaN), and if the program cannot start or stops, it measures through the game server instead of a Toolbox error or a frozen ping.
- Toolbox installs a dependency only when it is missing: a ping you already have keeps updating from where it came from. To switch, close Toolbox, delete the `mods\ping` folder and start Toolbox again.

## 1.1.6 (2026-12-15)

### Fixed
- **Gunner Command: Recall after a relog**: each login as a Gunner added the Recall hooks again without removing the old ones. After going back to a Gunner from character select, a press during Recall showed "can't use that skill" once per login, and a press held for after Recall was sent once per login. The old hooks are now removed before hooking again.
- **Never-ending buffs**: the server marks a buff that does not run out with the duration 0x7FFFFFFF. The mod took your ping off that value too, so the client got a 24.8-day buff, and the mod set a 24.8-day end timer. Such buffs are now passed on unchanged, with no end timer. Buffs with a real duration work as before.
- **Mod files changed while Toolbox runs**: the mod reloads a file under `libs/` when it changes.
  - A file caught half-written (or broken) threw an error out of the file watcher; it is now logged and the running version stays.
  - A file caught empty unloaded that part of the mod until the next change; it now keeps the running version.
  - `libs/classes/skills.js` and `libs/classes/cooldown.js` are no longer reloaded while Toolbox runs: the custom plugins (server skill sync, Valkyrie dodges) add to them, and a reload silently dropped those changes. The Toolbox log says to restart Toolbox to use the new file.
- **Small**:
  - `pr tracker` before any skill: shows 0, not NaN.
  - The check that undoes a predicted buff the server did not confirm now uses the mod's own timer, so it stops when the mod unloads.
  - No Toolbox error when a block succeeds before your first skill press, or when the mod is loaded in the middle of a skill.
  - The stun list read from the client data is filled again (it stayed empty; nothing uses it yet).

## 1.1.5 (2026-12-14)

### Fixed
- **Did nothing when installed from Toolbox's Get more mods list**: the skill data (`skills/<gender>/<race>/<class>.json`, 99 files) was left out of `manifest.json` since September, so Toolbox never downloaded it. Without it the mod says "No support for the class" (debug log only) and does nothing. The files are in the manifest again (hashed by their exact bytes); a Toolbox that has the mod without them downloads them (about 51 MB) on its next start. Copies that already have them download nothing.

## 1.1.4 (2026-12-14)

### Fixed
- **Valkyrie Backstab pressed too early**: Super Valkyrie presses Backstab while the running skill can't be cancelled by it yet (after Glaive Strike, Bloodflower, the Shining Crescent 2nd hit, Ground Bash). The mod takes a press early only within about 80 ms + jitter of the moment it may cancel. A press before that was sent anyway with "skill failed" on screen, the server refused it, and Super Valkyrie pressed again up to about 200 ms later (13 Backstabs in two rotations; after Glaive Strike, Bloodflower and the Shining Crescent 2nd hit, Backstab started up to 160 ms later than the server allowed). Now such a press is held and handed to the mod at the first moment the mod itself would take it, checked every 5 ms; from there the mod handles it as usual. In a replay of both rotations, every held Backstab went out after the copies the server had refused and no later than the copy it took: up to 115-135 ms sooner after Glaive Strike and the Shining Crescent 2nd hit (the logs don't show the server's exact cut-off; if the first copy is still early, the mod's own retries send it again within 80 ms). A wait over 400 ms is not held. Repeat Backstab presses during a hold are merged into it, and pressing any other skill drops the held Backstab. New plain-JS plugin `libs/custom_plugins/valkyrie_backstab_hold.js`; `pr bshold` turns it off and on.

## 1.1.3 (2026-12-14)

### Fixed
- **Valkyrie Backstab snap**: the mod puts you behind the target at its full radius, but this server puts you 20 units closer. The server's own move then pulled you those 20 units every time (seen on every Backstab in two rotations, on three different targets). Now the mod's move uses the distance the server used for that kind of target, read from the server's move after each Backstab; until it has seen one, it uses 20 units closer. Players are only changed after a Backstab on a player was seen. New plain-JS plugin `libs/custom_plugins/valkyrie_backstab_spot.js`; `pr backstab` turns it off and on.
- **Valkyrie re-sent presses**: after a press, the mod re-sends it up to 4 times, 20 ms apart, in case the server refused it for being early. It only stopped when the server started a skill later than your measured ping after the press. This server answers in about 10 ms, so the mod re-sent nearly every press after the server had already started it, and the server refused or ignored the copies (one rotation: 623 copies, 40 refusals; Spinning Death's refusals reached the game). Now a copy is dropped once the server has started that skill, or another version of it, after the press. Copies before that still go out, so a press that was too early is still retried (17 such presses in two rotations, all kept). New plain-JS plugin `libs/custom_plugins/valkyrie_retry_stop.js`; `pr retries` turns it off and on.

## 1.1.2 (2026-12-14)

### Fixed
- **Valkyrie ghost skills**: the mod shows a skill as soon as you press it. When the server then ignored or refused the press, the animation stayed on screen until your next press, but nothing happened on the server. Seen with the Shining Crescent 2nd hit pressed just after the server allows it, and Gungnir's Bite or Ground Bash pressed during Maelstrom. Now, if the server has not started the skill in time (ping + 2 × jitter + the mod's retries + 60 ms), the animation is ended, and you are put back where you were if it moved you. If the server starts it later after all, it is shown then.
- **Valkyrie wrong skill version**: the screen sometimes showed another version of a skill than the server ran, for example the chained Leaping Slash (stays in place) while the server did the normal one (leaps forward), so you jumped about 126 units. It also happened when Dream Slash or Twilight Waltz ended on screen a little before the server. Now, when the server starts another version of the same skill, the animation restarts as the server's version. Before, the mod only did this after a server chain end.
- New plain-JS plugin `libs/custom_plugins/valkyrie_ghost_guard.js`. `libs/plugins/emulation.js` gets one line so the plugin can restart an animation the way the mod itself does. Only for Valkyrie. `pr ghost` turns it off and on and says how often it stepped in.

## 1.1.1 (2026-12-13)

### Changed
- Renamed from ping-remover-legacy to **ping-remover-bloodmoon** ("Ping-Remover (Bloodmoon)" in Toolbox), because it is made for the Bloodmoon TERA server. The GitHub repo is now `ballzyxx/ping-remover-bloodmoon`, and the update addresses in `module.json` point there. Nothing changed in how the mod plays.
- `module.json` conflicts now also list `ping-remover-asura` and `ping-remover-legacy`. Those mods only know the old name, so Toolbox still never runs two ping removers together.

## 1.1.0 (2026-12-13)

Every skill of all 99 race/class types was compared with this server's skill files (`UserSkillData`, buffs, animations). Everything below now matches the server. The skill data fixes are in a new plain-JS plugin, `libs/custom_plugins/server_audit_sync.js`. It changes the loaded skill data and never edits the skill files.

### Fixed
- **Skills while knocked up, pushed or staggered** (all classes): the mod refused every skill during a reaction, even ones the server allows (Backstep, dodges, jaunts, Shadow Jump, Rolling Reload, Retaliate, Stone Skin...). The press still reached the server, so the skill ran there unseen and you snapped. The mod now reads the server's flags: in the air → `useSkillWhileAirReaction`, pushed → `useSkillWhileBulldozer`, other reactions → `useSkillWhileReaction`.
- **Chains** (which skill a press turns into during another skill), now the same as the server in every case checked:
  - Lancer Super Leap after Shield Bash / Shield Barrage: the normal leap, not the short chained one.
  - Warrior Blade Waltz → Blade Draw / Rain of Blows / Traverse Cut: the normal versions.
  - Warrior Blade Waltz buff redirect: not used while a skill of category 2042/561 runs.
  - Sorcerer Arcane Pulse after Mana Siphon: the instant overcharged shot.
  - Berserker Flatten after Axe Block / Thunder Strike / Lethal Strike, Unbreakable after Unleashed, Raze after Punishing Strike.
  - Brawler Punch from Flying Kick and other skills (low levels no longer turn into the chained version), Rhythmic Blows, Flying Kick after Infuriate.
  - Gunner Scattershot and others after Remote Trigger / Modular Weapon System, Rocket Jump.
  - Reaper Grim Strike, Sundering Strike, Double Shear, Death Spiral chained versions.
  - Ninja Quick Attack, Valkyrie Godsfall.
- **Skill lengths** (when the mod ends a skill on its own): Archer Wind Walk, Mystic Thrall of Protection / Wrath / Life / Vengeance, Valkyrie Shining Crescent 2nd swing, Sorcerer Implosion / Ice Lances, Priest Divine Prayer, Ninja Burning Heart VII and others (40 fixes).
- **Hit times** the mod lines up with: Mystic curses and thralls, Priest Plague of Exhaustion, Ninja Bladestorm / Chakra Thrust / Boomerang Shuriken, Lancer Shield Counter, Gunner Remote Trigger, Valkyrie Shining Crescent.
- **Buffs** (128 fixes; differences 13,713 → 5,601. The rest are buffs the server gives from passives, glyphs or a sub-skill id, and timings within about 30 ms):
  - Valkyrie Ragnarok Shining Crescent gets 10155053, so a fast 2nd press shows the Ragnarok 2nd hit.
  - Lancer glyph 22060 (Onslaught +25 % speed) is kept until Onslaught.
  - Gunner 10152010 only on Time Bomb, Arcane Barrage and Rolling Reload.
  - Slayer Full Charge 301600: Unsheathe charges +0.4, not +0.6.
  - Berserker Bloodlust II no fake +40 % speed; Fiery Rage VI speed buff predicted.
  - Archer Windsong buffs, trap speed perks kept until the next trap; Sorcerer Mana Boost II; Priest Healing Circle chain buff; Brawler Growing Fury / Mounting Rage; Lancer Leash III / Guardian Barrier, mount and event buffs no longer removed; Mystic Thrall Augmentation; icon-only buffs.
- **Gunner Command: Recall**: next skill from 100 ms like the server, not 1950 ms.
- **Sorcerer Fusion with no marks**: the short cast (360120) is no longer refused.
- **Jaunt distance**: 350 like the server (was 334).
- **Brawler Meat Grinder**: the server doesn't put you behind the target, so the mod no longer moves you there; you land where the server says.
- **Reaper Grim Strike I**: no lunge while standing still.

### Checked, unchanged
- Mystic / Priest Resurrect, Summon: Group, Berserker Fiery Rage, Warrior Binding Sword, Brawler Meat Grinder lengths already match the server (a timed looping animation lasts its set time at skill speed).
- Smoke Bomb, Corruption Ring and Binding Scythes hit every 50-100 ms for as long as they last; their hit times stay as they were.

## 1.0.9 (2026-12-13)

### Fixed
- **Berserker freeze during Unleash**: skill 120330 points back to itself while Unleash is up, so the skill check looped forever, froze Toolbox and disconnected you. The redirect is now applied once, and the loop is capped.
- **HP/MP bars jumping back**: attack-speed buffs (Lancer Adrenaline Rush, Berserker skills 8/21/34/35/37, Priest 35) resent the last full stat update, with old HP, MP and resource. They now send the current values.
- **Buff icon vanishing early**: when a skill re-applies a buff the server keeps as it is (e.g. Brawler 10153006), the mod removed the icon. It now restores the server's remaining time instead.
- **Stun with no buffs tracked**: no more Toolbox error; the stun's own start sets the early-end timer.
- **Gunner skill 43 fired quickly**: each server projectile now goes to its own shot, and held hits go out under their own projectile id. Shots the server never confirms are dropped after 5 s.
- **Campfire cooldowns**: only your own campfire status counts, each cooldown is counted once per tick (it ran about 5x too fast), and the party-in-combat check now reads `inCombat`.
- **Login timer**: each login no longer adds another 0.5 s position timer.
- **First skill after Toolbox start**: no error for Gunner Mana Missiles and Berserker Evasive Smash.
- **"Can't use that skill now"**: only hidden during a skill or right after one ends (it was always hidden).
- **PvP jaunt check**: the "player in your path" angle is now the real angle; a player behind you no longer blocks the jaunt prediction.
- **Retaliate**: only your own type-9 action end is blocked, not everyone's.

## 1.0.8 (2026-12-06)

### Fixed
- **Valkyrie Evasion (dodge) movement timing**: `valkyrie_evasion.js` set the dodge to speed 1.5 in 1.0.4 and moved its next-skill, cancel and end times to match. It missed the 4 animation pieces the mod sends to the game, which time the dodge's movement, so those were still at speed 1.2. They now match the server, for both dodges and both races:
  - start: 138 → 110 ms;
  - shot: 444 → 355 ms;
  - end: 360 → 288 ms;
  - return: 444 → 355 ms.
  - Before, a dodge cancelled at the earliest point could end before the mod had finished moving you.

### Checked
- Valkyrie, both races, compared with the server's `UserSkillData` at the skill levels you can learn: speed, next-skill and cancel times, walk-out, cooldown, MP, combo steps, Ragnarok versions, the 2nd dodge and every redirect all match. The full audit of all 99 race/class types changed only in these 16 dodge entries.

## 1.0.7 (2026-12-06)

### Fixed
- **Slayer matches the server**: new plain-JS plugin `libs/custom_plugins/slayer_server_sync.js`, for all races:
  - **Unsheathe**: this server fires the full hit (28-01-03) at every charge stage. The mod showed the early-release hits (28-01-01 / 28-01-02) instead. Same timing, but not the skill the server used.
  - **Chained Savage Strike** (27-01-30): Overhand Strike, Measured Slice and Eviscerate pressed during or right after it now use their fast chained version, like the server. Before, the mod played the slow version while the server played the fast one.
  - **High Elf male**: the mod no longer chains Savage Strike into Whirlwind. That chain came from two broken links in the game data, pointing to a Whirlwind version that doesn't exist. The server file no longer has them, and no other race has this chain.

### Checked
- Slayer chains compared with the server's `UserSkillData` for all 11 races at the skill levels a Slayer can learn. Only Distant Blade → Knockdown Strike looks different in the data. In play it matches: the server's chain needs the 2-second buff that Distant Blade always gives.

## 1.0.6 (2026-12-06)

(1.0.5 was published and then reverted, so it is skipped.)

### Fixed
- **Skill data synced with the server for every class**: new plain-JS plugin `libs/custom_plugins/server_skill_sync.js`. All 99 race/class types were compared with the server's `UserSkillData`, and the plugin sets three things to the server's values:
  - **Attack speed**: some skill versions don't use attack speed on the server (`ignoreAttackSpeed="true"`), but the mod sped them up with attack speed, so the mod showed the next skill before the server took it. This now applies to:
    - Valkyrie: Runeburst's sub-20 versions and Dark Herald 21-01-20 / 21-51-20.
    - Sorcerer: Ice Lances 35-01-16 / 35-01-20.
    - Brawler: Flying Kick, Jackhammer, Piledriver.
    - Gunner: Replenishment, Rolling Reload, Modular Weapon System.
    - Ninja: Bladestorm, Boomerang Shuriken, Death Blossom, Smoke Bomb.
    - Berserker: Axe Block.
    - 247 entries over all races.
  - **Walk-out time**: on skills slower than speed 1, the mod's data kept the raw walk-out time instead of dividing it by the skill's speed like every other time value. So you could walk out before the server allowed it, for example Blade Draw at 1.8 s instead of 3.0 s, and Stunning Backhand at 1.6 s instead of 2.13 s. This affected:
    - Warrior: Blade Draw.
    - Lancer: Wallop, Super Leap.
    - Slayer: Stunning Backhand, Punishing Blow, Savage Strike.
    - Berserker: Lethal Strike.
    - Priest: Divine Radiance.
    - Gunner: Balder's Vengeance, Rolling Reload.
    - Brawler: Rhythmic Blows, Quick Dash.
    - Reaper: Shadow Step.
    - Ninja: Shadow Jump.
    - 803 entries.
  - **MP cost**: Mystic Contagion, Boomerang Pulse, Arunic Release and two others had different MP costs from the server (265 entries).

### Checked
- With all plugins, every one of the 99 race/class types (46,858 skills) matches the server in:
  - speed;
  - next-skill, rear-cancel and walk-out times;
  - movement distances;
  - MP cost;
  - the attack-speed setting for every skill the server plays without attack speed.
- Cooldowns differ for some skills, but the mod already waits for the server's real cooldown packet, so they can't cause ghosts.

## 1.0.4 (2026-12-06)

### Changed
- **Valkyrie Evasion (dodge) speed 1.5** — this server now plays both dodges (14-0 and 14-1) at speed 1.5 instead of 1.2, for Castanic and Elin. `libs/custom_plugins/valkyrie_evasion.js` scales every time value of the two dodges by 1.2 / 1.5 and sets their speed to 1.5:
  - next skill or next dodge at 467 ms (was 583 ms);
  - walk-out and animation end at 667 ms (was 833 ms).
  - The other dodge rules from 1.0.1 stay: a dodge pressed during a dodge waits for that point, and the 1st dodge counts the 4 s cooldown of the base skill (14-99).

### Fixed
- **Valkyrie cooldowns** — new plain-JS plugin `libs/custom_plugins/valkyrie_cooldowns.js`. The skill data had longer cooldowns than this server for two skills, for Castanic and Elin:
  - Titansbane: 380 s → 360 s;
  - Godsfall: 262 s → 240 s.
  - Only data that still has the old value is changed.

### Checked
- With the three Valkyrie plugins, every Castanic and Elin Valkyrie skill (907 entries each) matches the server's `UserSkillData` in speed, next-skill and cancel times, walk-out time and cooldown.

## 1.0.3 (2026-12-03)

### Changed
- **Update servers** — GitHub raw is now first and jsDelivr is the backup. jsDelivr's `@main` copy kept serving the 1.0.1 `manifest.json` next to the 1.0.2 files, even after cache purges, so Toolbox refused `module.json` and `CHANGELOG.md` ("Downloaded file doesn't match hash"). Toolbox only moves to the next server when the manifest itself can't be downloaded, so the first server has to be the one that is always current.

## 1.0.2 (2026-12-03)

### Fixed
- **Valkyrie Runeburst** — the skill data played it at speed 1.4, but this server runs it at 1.0, so the next skill showed up to ~340 ms before the server would take it. New plain-JS plugin `libs/custom_plugins/valkyrie_runeburst.js` stretches Runeburst's time values (cancel times, length, hit times, cooldown and buff delays) by 1.4 and sets its speed to 1.0, only for data that still has 1.4. All 84 Runeburst entries now match the server for Castanic and Elin.

### Checked
- Every class and race's cancel times compared with the server's `UserSkillData`. Apart from Evasion (1.0.1) and Runeburst, they match. The server file has older copies of Cyclone XI and Savage Strike inside XML comments; the live ones match the mod.

## 1.0.1 (2026-12-03)

### Fixed
- **Valkyrie Evasion (dodge)** — no more 3rd dodge on screen. New plain-JS plugin `libs/custom_plugins/valkyrie_evasion.js`, Valkyrie skill 14 only:
  - Uses this server's dodge timing: the next skill can start 700 ms in (583 ms at the dodge's 1.2 speed). The skill data said 375 ms.
  - A dodge pressed during a dodge now waits for that point too. Before, the 2nd dodge went through at any moment while its buff was up, so the server refused it and the next press showed as a 3rd dodge.
  - The 1st dodge (14-0) also counts the 4 s cooldown of the base skill (14-99), which is where the cooldown lives.

## 1.0.0 (2026-09-05)

### Fixed
- **Arcane Pulse** — skip charge-stage timers when the current action is already gone, and cancel the leftover timer on a new Pulse. Stops `Cannot read properties of null (reading 'stage')` when Pulse spam and PR run together.
- **Timer queue** — return instead of throwing when a leftover tick reads `.id` on an empty list.
