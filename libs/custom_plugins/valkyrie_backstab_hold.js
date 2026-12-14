'use strict';
// Valkyrie: hold a Backstab press that comes too early, instead of letting it be turned down (1.1.4).
// Plain JavaScript, loaded by the mod's own plugin loader from libs/custom_plugins. Valkyrie Backstab only.
//
// Super Valkyrie presses Backstab while the running skill can't be cancelled by it yet (after Glaive Strike,
// Bloodflower, the Shining Crescent 2nd hit, Ground Bash). The mod takes a press early only within about 80 ms +
// jitter of the moment it may cancel; a press before that it sends anyway with "skill failed" on screen, the server
// refuses it, and Super Valkyrie presses again up to about 200 ms later. In the 2026-12-14 logs this happened to 13
// Backstabs; after Glaive Strike, Bloodflower and the Shining Crescent 2nd hit, Backstab started up to 160 ms later
// than the server allowed.
//
// Now, when the mod's own skill data says Backstab can't cancel the running skill yet, the press is held here and
// handed to the mod at the first moment the mod itself would take it (checked every 5 ms). From there the mod does
// what it always does with a press it accepts. Only if that moment is more than 400 ms away is nothing held (as
// before). Super Valkyrie's repeat presses while one is held are merged into it; a press of any other skill drops the
// held Backstab. "pr bshold" turns it off and on.

const VALKYRIE = 12;
const BACKSTAB = 20;
const NAMES = ['C_START_TARGETED_SKILL', 'C_START_SKILL'];
const STEP = 5;        // ms between checks
const MAX_HOLD = 400;  // ms; a longer wait is not held

module.exports = function ValkyrieBackstabHold(mod, mods) {
	let enabled = true;
	let held = null;    // { name, event, since, wait, timer }
	const stats = { held: 0, merged: 0, released: 0, dropped: 0, gaveUp: 0, notHeld: 0 };

	const active = () => enabled && mods.player && mods.player.job === VALKYRIE && mods.utils.isEnabled();
	const isBackstab = id => mods.utils.getSkillInfo(id).skill === BACKSTAB;
	const opts = e => ({ byGrant: e.continue, press: e.press });
	// the mod's own verdict: true while the running skill can't be cancelled by this press yet
	const tooEarly = (e, ahead = 0) => {
		const a = mods.action;
		if (!a || !a.inAction || !a.stage) return false;
		const st = a.stage, t0 = st._time, s0 = st._stageTime;
		try {
			if (ahead) { st._time = t0 - ahead; if (s0 !== undefined) st._stageTime = s0 - ahead; }
			const r = mods.skills.getNewSkillData(e.skill.id, opts(e));
			return !!(r && r.failed && !r.notFound);
		} catch (err) {
			return false;
		} finally {
			if (ahead) { st._time = t0; if (s0 !== undefined) st._stageTime = s0; }
		}
	};
	// ms until the mod would take the press (the running skill goes on as it is); null = not within MAX_HOLD
	const waitFor = e => {
		for (let d = STEP; d <= MAX_HOLD; d += STEP) if (!tooEarly(e, d)) return d;
		return null;
	};
	const stop = () => { if (held && held.timer) mod.clearTimeout(held.timer); held = null; };
	const release = () => {
		if (!held) return;
		const h = held;
		stop();
		stats.released++;
		mods.log.debug('BSHOLD', 'releasing Backstab after ' + (Date.now() - h.since) + ' ms (expected ' + h.wait + ')');
		mod.send(...mods.packet.get_all(h.name), h.event);   // a fake press: the mod takes it like any other
	};
	const check = () => {
		if (!held) return;
		held.timer = null;
		if (!active() || !tooEarly(held.event)) return release();
		if (Date.now() - held.since > MAX_HOLD + 100) {      // the running skill went on longer than expected
			stats.gaveUp++;
			return release();
		}
		held.timer = mod.setTimeout(check, STEP);
	};

	for (const name of NAMES) {
		mod.hook(...mods.packet.get_all(name), { order: -20, filter: { fake: false } }, e => {
			if (!e.skill || !active()) return;
			if (!isBackstab(e.skill.id)) {
				if (held) { stats.dropped++; stop(); }   // another skill was pressed: that one is wanted now
				return;
			}
			if (!mods.utils.isEnabled(e.skill.id)) return;
			if (held) {                                // a repeat press while one is held: keep the newest
				held.name = name;
				held.event = { ...e };
				stats.merged++;
				return false;
			}
			if (!tooEarly(e)) return;                  // the mod takes it now (or holds it itself)
			const wait = waitFor(e);
			if (wait === null) { stats.notHeld++; return; }
			held = { name, event: { ...e }, since: Date.now(), wait, timer: null };
			stats.held++;
			mods.log.debug('BSHOLD', 'holding Backstab, about ' + wait + ' ms until ' + mods.action.stage.skill.id + ' can be cancelled');
			held.timer = mod.setTimeout(check, STEP);   // every 5 ms: the running skill may also end early
			return false;
		});
	}

	if (mods.command) mods.command.add('bshold', () => {
		enabled = !enabled;
		if (!enabled) stop();
		mods.command.message('Valkyrie Backstab hold ' + (enabled ? 'on' : 'off') + '. Since load: held ' + stats.held
			+ ' (repeats merged ' + stats.merged + '), sent on ' + stats.released + ', dropped for another skill ' + stats.dropped
			+ ', too long to hold ' + stats.notHeld + '.');
	});

	this.destructor = () => {
		stop();
		if (mods.command) mods.command.remove('bshold');
	};
};
