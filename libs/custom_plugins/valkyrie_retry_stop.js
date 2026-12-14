'use strict';
// Valkyrie: no more re-sent presses once the server has started the skill (1.1.3). Plain
// JavaScript, loaded by the mod's own plugin loader from libs/custom_plugins. Valkyrie only.
//
// After it sends a press, the mod re-sends it every 20 ms, up to 4 times, in case the server
// refused it for being early. It only stops when the server started a skill at least "ping" ms
// after the press. This server answers in about 10 ms, less than the ping the ping mod measures,
// so the mod re-sent nearly every press after the server had already started it, and the server
// refused the copies (2026-12-14 trace: Backstab 24, Spinning Death 16, Charge 8 refusals in one
// rotation; Spinning Death's refusals reached the game).
//
// Now a re-sent copy of a press is dropped once the server has started, after that press was
// sent, the skill the mod showed for it or another version of the same skill. Copies before that
// still go out, so a press the server refused for being early is still retried.
// "pr retries" turns it off and on.

const VALKYRIE = 12;
const PRESSES = ['C_START_SKILL', 'C_START_TARGETED_SKILL', 'C_START_COMBO_INSTANT_SKILL', 'C_START_INSTANCE_SKILL', 'C_START_INSTANCE_SKILL_EX'];
const WINDOW = 150;   // ms after the first send in which copies count as the mod's retries (4 x 20 ms)
const KEEP = 2000;    // ms a press is remembered

module.exports = function ValkyrieRetryStop(mod, mods) {
    let enabled = true;
    let presses = [];    // { name, skill, time, firstSent, shown, taken }
    const stats = { dropped: 0 };

    const active = () => enabled && mods.player && mods.player.job === VALKYRIE && mods.utils.isEnabled();
    const group = id => mods.utils.getSkillInfo(id).skill;
    const prune = () => { const t = Date.now() - KEEP; presses = presses.filter(p => p.time >= t); };
    const latest = (name, skill) => {
        for (let i = presses.length - 1; i >= 0; i--) if (presses[i].name === name && presses[i].skill === skill) return presses[i];
        return null;
    };

    for (const name of PRESSES) {
        // your own press (before the mod blocks it and sends its copy)
        mod.hook(...mods.packet.get_all(name), { order: -20, filter: { fake: false, silenced: null } }, e => {
            if (!active() || !e.skill || !mods.utils.isEnabled(e.skill.id)) return;
            prune();
            presses.push({ name, skill: e.skill.id, time: Date.now(), firstSent: 0, shown: 0, taken: false });
        });
        // the mod's sends of it: the first one goes, copies are dropped once the server took it
        // (late order: a hook that runs after a drop and returns true would send the copy again)
        mod.hook(...mods.packet.get_all(name), { order: 900, filter: { fake: true, silenced: false } }, e => {
            if (!active() || !e.skill) return;
            const p = latest(name, e.skill.id);
            if (!p) return;
            const now = Date.now();
            if (!p.firstSent) { p.firstSent = now; return; }
            if (now - p.firstSent > WINDOW || !p.taken) return;
            stats.dropped++;
            return false;
        });
    }

    // the skill the mod showed for the press
    mod.hook(...mods.packet.get_all('S_ACTION_STAGE'), { order: 100, filter: { fake: true, silenced: false } }, e => {
        if (!mods.player || !mods.player.isMe(e.gameId) || e.stage !== 0 || !active()) return;
        const now = Date.now();
        for (let i = presses.length - 1; i >= 0; i--) {
            const p = presses[i];
            if (p.firstSent && !p.shown && now - p.firstSent <= WINDOW) { p.shown = e.skill.id; break; }
        }
    });

    // the server started a skill: the presses sent before it for that skill are taken
    mod.hook(...mods.packet.get_all('S_ACTION_STAGE'), { order: -3, filter: { fake: false, silenced: null, modified: null } }, e => {
        if (!mods.player || !mods.player.isMe(e.gameId) || e.stage !== 0 || !active()) return;
        const now = Date.now(), id = e.skill.id, g = group(id);
        for (const p of presses) {
            if (p.taken || !p.firstSent || now < p.firstSent || now - p.firstSent > WINDOW) continue;
            if (id === p.shown || g === group(p.skill) || (p.shown && g === group(p.shown))) p.taken = true;
        }
    });

    if (mods.command) mods.command.add('retries', () => {
        enabled = !enabled;
        mods.command.message('Valkyrie retry stop ' + (enabled ? 'on' : 'off') + '. Since load: ' + stats.dropped + ' re-sent presses dropped.');
    });

    this.destructor = () => {
        presses = [];
        if (mods.command) mods.command.remove('retries');
    };
};
