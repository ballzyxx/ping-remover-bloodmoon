'use strict';
// Warrior ghost-cast guard for the Bloodmoon server (1.1.8). Plain JavaScript, loaded by the mod's
// own plugin loader from libs/custom_plugins. It only acts for Warrior. Same logic as
// valkyrie_ghost_guard.js (1.1.2), which only acts for Valkyrie.
//
// The mod shows a skill on screen as soon as it is pressed, before the server has started it.
// A Warrior trace of 2026-12-17 20:22 (zz-skill-trace, Super Warrior + Fast Script) had two
// skills the server never started while the screen showed them:
// - Blade Waltz pressed during the chained Blade Draw (370130): the screen showed its 3rd part
//   (400112), the server refused 400110 and let Blade Draw run to its end; the fake animation
//   stayed on screen for 0.4 s.
// - Charging Slash pressed while the server was still in Combative Strike (see
//   warrior_dash_guard.js): the screen showed the dash and the slash for 0.45 s.
//
// So this plugin waits for the server's own start of every skill the mod shows:
// - Not started in time (ping + 2 x jitter + the mod's retries, at most 200 ms, + 60 ms): the animation is ended
//   on screen, and the character is put back where it was if the fake animation moved it.
// - The server starts another version of the same skill (same skill number, other id): the
//   animation is restarted as the server's version, the same way the mod does after a type-4 end.
// - The server starts it late, after it was ended here: it is shown then.
// "pr wghost" turns it off and on and shows what it did.

const WARRIOR = 0;
const MARGIN = 60;          // ms on top of ping, jitter and the mod's own retries
const LATE_WINDOW = 1500;   // ms after an end here in which a late server start is still shown
const KEEP = 3000;          // ms a shown skill is remembered
const MOVE_BACK = 30;       // units: put the character back only if the fake animation moved it more
const MAX_RETRY_WAIT = 200; // ms: the most the mod's re-sends add to the wait. Blade Waltz has 20 re-sends
                            // (400 ms), longer than its ghost lasted; the server took all 101 real Blade
                            // Waltzes of the 2026-12-17 log within 200 ms of the screen.

module.exports = function WarriorGhostGuard(mod, mods) {
    let enabled = true;
    let shown = [];          // skills the mod showed: { skill, group, id, loc, time, state, timer, endTime }
    let lastReal = null;     // last server start nobody waited for: { skill, time, used }
    let restarting = false;
    const stats = { ended: 0, resynced: 0, late: 0 };

    const active = () => enabled && mods.player && mods.player.job === WARRIOR && mods.utils.isEnabled();
    const group = id => mods.utils.getSkillInfo(id).skill;
    const isShowing = f => {
        const a = mods.action;
        return !!(a && a.inAction && a.stage && a.stage.id === f.id && a.stage.skill && a.stage.skill.id === f.skill);
    };
    const prune = () => {
        const t = Date.now() - KEEP;
        shown = shown.filter(f => f.time >= t || f.state === 'wait');
    };
    const waitTime = skill => {
        const ping = mods.ping || {};
        let retries = 4, delay = 20;
        try {
            retries = mods.skills.getRetryCount(skill);
            delay = mods.hardcoded.getRetryDelay(skill);
        } catch (e) { /* keep the mod's defaults */ }
        if (!(retries >= 0)) retries = 4;
        if (!(delay >= 0)) delay = 20;
        return (ping.ping || 0) + 2 * (ping.jitter || 0) + Math.min(retries * delay, MAX_RETRY_WAIT) + MARGIN;
    };
    const settle = (f, state) => {
        f.state = state;
        if (f.timer) mod.clearTimeout(f.timer);
        f.timer = null;
    };

    // Restart the animation as the server's skill, through the mod's own emulation (patched in 1.1.2
    // to offer bmRestart), so its timers follow the new skill.
    const restart = (e, endFirst) => {
        const emu = mods.plugin && mods.plugin.emulation;
        if (!emu || typeof emu.bmRestart !== 'function') return false;
        if (endFirst && mods.action.inAction) mods.skills.sendActionEnd(mods.action.stage.skill.id, 4, e.loc);
        lastReal = { skill: e.skill.id, time: Date.now(), used: false };
        restarting = true;
        try {
            emu.bmRestart(e.skill.id);
        } finally {
            restarting = false;
        }
        return true;
    };

    const check = f => {
        f.timer = null;
        if (f.state !== 'wait') return;
        if (!active() || !isShowing(f)) {
            f.state = 'lost';
            return;
        }
        // The server never started it: end it on screen.
        const pos = mods.position && mods.position.loc;
        const moved = !!(pos && f.loc && pos.dist2D(f.loc) > MOVE_BACK);
        mods.log.debug('GHOST', 'server did not start ' + f.skill + ' in ' + (Date.now() - f.time) + ' ms; ending it' + (moved ? ' and moving back' : ''));
        mods.skills.sendActionEnd(f.skill, 0, f.loc, moved);
        f.state = 'ended';
        f.endTime = Date.now();
        stats.ended++;
    };

    // Every skill start the mod shows (fake, stage 0)
    mod.hook(...mods.packet.get_all('S_ACTION_STAGE'), { order: 100, filter: { fake: true, silenced: false } }, e => {
        if (!mods.player || !mods.player.isMe(e.gameId) || e.stage !== 0) return;
        if (!active() || !mods.utils.isEnabled(e.skill.id)) return;
        prune();
        const now = Date.now();
        const f = { skill: e.skill.id, group: group(e.skill.id), id: e.id, loc: e.loc, time: now, state: 'wait', timer: null };
        shown.push(f);
        // a restart to the server's skill, or the server started it just before the mod showed it
        if (restarting || (lastReal && !lastReal.used && lastReal.skill === f.skill && now - lastReal.time <= waitTime(f.skill))) {
            if (lastReal && lastReal.skill === f.skill) lastReal.used = true;
            f.state = 'ok';
            return;
        }
        f.timer = mod.setTimeout(check, waitTime(f.skill), f);
    });

    // Every skill start of the server (real, stage 0); after the mod's own handling (order -5)
    mod.hook(...mods.packet.get_all('S_ACTION_STAGE'), { order: -4, filter: { fake: false, silenced: null, modified: null } }, e => {
        if (!mods.player || !mods.player.isMe(e.gameId) || e.stage !== 0) return;
        if (!active() || !mods.utils.isEnabled(e.skill.id)) return;
        prune();
        const now = Date.now(), skill = e.skill.id, g = group(skill);
        const waiting = shown.filter(x => x.state === 'wait');

        // 1. The server started what the mod showed. Starts come in press order, so shown skills
        //    of the same number from before it were not taken by the server.
        let f = waiting.find(x => x.skill === skill && isShowing(x)) || waiting.find(x => x.skill === skill);
        if (f) {
            for (const x of waiting) if (x !== f && x.group === g && x.time < f.time) settle(x, 'lost');
            settle(f, 'ok');
            return;
        }
        // 2. The server started another version of the same skill than the mod showed.
        f = waiting.find(x => x.group === g);
        if (f) {
            settle(f, 'ok');
            if (isShowing(f)) {
                mods.log.debug('GHOST', 'server started ' + skill + ', screen shows ' + f.skill + '; restarting as the server skill');
                if (restart(e, true)) stats.resynced++;
            }
            return;
        }
        // 3. The server started a skill late that was ended here because it had not started.
        f = shown.find(x => x.state === 'ended' && x.group === g && now - x.endTime <= LATE_WINDOW);
        if (f) {
            f.state = 'late';
            if (!mods.action.inAction) {
                mods.log.debug('GHOST', 'server started ' + skill + ' late; showing it now');
                if (restart(e, false)) stats.late++;
            }
            return;
        }
        lastReal = { skill, time: now, used: false };
    });

    if (mods.command) mods.command.add('wghost', () => {
        enabled = !enabled;
        mods.command.message('Warrior ghost guard ' + (enabled ? 'on' : 'off') + '. Since load: ended ' + stats.ended
            + ', restarted as server skill ' + stats.resynced + ', shown late ' + stats.late + '.');
    });

    this.destructor = () => {
        for (const f of shown) if (f.timer) mod.clearTimeout(f.timer);
        shown = [];
        if (mods.command) mods.command.remove('wghost');
    };
};
