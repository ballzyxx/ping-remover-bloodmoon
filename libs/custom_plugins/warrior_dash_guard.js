'use strict';
// Warrior Charging Slash: re-send the dash the server refused, and hold the slash until the server took the dash
// (1.1.8). Plain JavaScript, loaded by the mod's own plugin loader from libs/custom_plugins. Warrior only.
//
// Charging Slash is two skills: the dash (161000) and the slash at its end (161001). The mod shows the dash at once,
// the game then presses the slash about 5 ms later, and the mod shows that too. If the server refuses the dash (in
// the 2026-12-17 Warrior trace it was pressed 66 ms before the server ended Combative Strike), the mod's own
// re-sends of the dash stop as soon as the screen moved on to the slash. It then sent only the slash, five times.
// The server can't start the slash without the dash, so it refused all five, wrote five "Contents Cheat ...
// CR_NOT_CONNECTED_DASHSHOT_SKILL" lines to the World log, and the screen showed a Charging Slash that never
// happened (0.45 s).
//
// Now, once the server refused the dash:
// - the dash is sent again 20 ms after each refusal, up to 4 times (the mod's own retry count and delay), unless
//   the mod itself is still re-sending it;
// - the mod's sends of the slash are held, the newest one is kept;
// - when the server starts the dash, the held slash is sent at once;
// - if the server never takes the dash, the slash is not sent (no cheat lines); the Warrior ghost guard then ends
//   the animation on screen.
// After the server started the slash, the mod's re-sent copies of it are dropped (the server would refuse them).
// Re-sends go through the mod's emulation (bmRawSend, 1.1.8) so the mod does not show the dash a second time.
// "pr wdash" turns it off and on and shows what it did.

const WARRIOR = 0;
const GROUP = 16;            // Charging Slash
const WINDOW = 400;          // ms after the dash was sent in which a refusal counts
const KEEP_CONNECT = 200;    // ms after the server started the slash in which re-sent copies are dropped
const PRESSES = ['C_START_SKILL', 'C_START_TARGETED_SKILL', 'C_START_COMBO_INSTANT_SKILL', 'C_START_INSTANCE_SKILL', 'C_START_INSTANCE_SKILL_EX'];

module.exports = function WarriorDashGuard(mod, mods) {
	let enabled = true;
	let dash = null;          // { name, event, sentAt, lastCopy, refused, started, tries, timer, held, gaveUp }
	let connectStarted = 0;   // time the server started the slash
	let connectSent = 0;      // time this add-on sent the held slash
	let sending = false;      // our own re-send is going through the hooks
	const stats = { refused: 0, resent: 0, taken: 0, slashHeld: 0, slashSent: 0, slashDropped: 0, copiesDropped: 0 };

	const active = () => enabled && mods.player && mods.player.job === WARRIOR && mods.utils.isEnabled();
	const info = id => mods.utils.getSkillInfo(id);
	const inGroup = id => info(id).skill === GROUP;
	const isDash = id => inGroup(id) && mods.skills.getType(id) === 'dash';
	const retries = id => {
		let n = 4, d = 20;
		try {
			n = mods.skills.getRetryCount(id);
			d = mods.hardcoded.getRetryDelay(id);
		} catch (e) { /* keep the mod's defaults */ }
		if (!(n >= 0)) n = 4;
		if (!(d >= 0)) d = 20;
		return { n: Math.max(n, 1), d: Math.max(d, 5) };
	};
	const copy = e => ({ ...e, skill: { ...e.skill }, targets: Array.isArray(e.targets) ? e.targets.map(t => ({ ...t })) : e.targets });
	const rawSend = (name, event) => {
		const emu = mods.plugin && mods.plugin.emulation;
		if (!emu || typeof emu.bmRawSend !== 'function') return false;
		sending = true;
		try {
			emu.bmRawSend(name, copy(event));
		} finally {
			sending = false;
		}
		return true;
	};
	const clear = () => {
		if (dash && dash.timer) mod.clearTimeout(dash.timer);
		dash = null;
	};
	const live = () => dash && !dash.gaveUp && Date.now() - dash.sentAt <= WINDOW + 200;

	const resend = () => {
		if (!dash) return;
		dash.timer = null;
		if (!active() || dash.started || dash.gaveUp) return;
		if (dash.lastCopy > dash.refusedAt) return;       // the mod re-sent it itself after the refusal
		const st = mods.action && mods.action.inAction && mods.action.stage;
		if (st && st.skill && isDash(st.skill.id)) {        // the screen still shows the dash: the mod re-sends it itself
			if (Date.now() - dash.sentAt <= WINDOW) dash.timer = mod.setTimeout(resend, retries(dash.event.skill.id).d);
			return;
		}
		if (!rawSend(dash.name, dash.event)) { dash.gaveUp = true; return; }
		dash.tries++;
		dash.lastCopy = Date.now();
		stats.resent++;
		mods.log.debug('WDASH', 'server refused the dash ' + dash.event.skill.id + '; sent it again (' + dash.tries + ')');
	};

	for (const name of PRESSES) {
		// the mod's sends to the server (fake), after everything else (a later hook could send a dropped copy again)
		mod.hook(...mods.packet.get_all(name), { order: 900, filter: { fake: true, silenced: false } }, e => {
			if (sending || !e.skill || !active() || !inGroup(e.skill.id)) return;
			const now = Date.now();
			if (isDash(e.skill.id)) {
				if (dash && now - dash.sentAt <= WINDOW) {        // the mod's own re-send (also after the server took it)
					dash.lastCopy = now;
					if (!dash.started) dash.event = copy(e);
					return;
				}
				clear();
				dash = { name, event: copy(e), sentAt: now, lastCopy: now, refusedAt: 0, refused: false, started: false, tries: 0, timer: null, held: null, gaveUp: false };
				return;
			}
			// the slash
			if ((connectStarted && now - connectStarted <= KEEP_CONNECT && (!dash || dash.started))
				|| (connectSent && now - connectSent <= KEEP_CONNECT)) {
				stats.copiesDropped++;
				return false;                                  // the server started it, or this add-on sent it
			}
			if (live() && dash.refused && !dash.started) {
				if (!dash.held) stats.slashHeld++;
				dash.held = { name, event: copy(e) };
				mods.log.debug('WDASH', 'holding the slash ' + e.skill.id + ' until the server takes the dash');
				return false;
			}
		});
	}

	// the server refused a skill
	mod.hook(...mods.packet.get_all('S_CANNOT_START_SKILL'), { order: -200, filter: { fake: false, silenced: null, modified: null } }, e => {
		if (!e.skill || !active() || !dash || dash.started || dash.gaveUp) return;
		if (e.skill.id !== dash.event.skill.id || Date.now() - dash.sentAt > WINDOW) return;
		dash.refused = true;
		dash.refusedAt = Date.now();
		stats.refused++;
		const r = retries(dash.event.skill.id);
		if (dash.tries >= r.n) {
			dash.gaveUp = true;
			if (dash.held) { stats.slashDropped++; dash.held = null; }
			mods.log.debug('WDASH', 'server refused the dash ' + dash.tries + ' times; giving up');
			return;
		}
		if (dash.timer) mod.clearTimeout(dash.timer);
		dash.timer = mod.setTimeout(resend, r.d);
	});

	// the server started a skill (after the mod's own handling, order -5)
	mod.hook(...mods.packet.get_all('S_ACTION_STAGE'), { order: -3, filter: { fake: false, silenced: null, modified: null } }, e => {
		if (!mods.player || !mods.player.isMe(e.gameId) || e.stage !== 0 || !active()) return;
		const id = e.skill.id;
		if (!inGroup(id)) {
			if (dash && dash.started) clear();
			return;
		}
		if (isDash(id)) {
			if (!dash) return;
			if (dash.timer) mod.clearTimeout(dash.timer);
			dash.timer = null;
			dash.started = true;
			if (dash.refused) stats.taken++;
			const h = dash.held;
			dash.held = null;
			if (h) {
				mods.log.debug('WDASH', 'server took the dash ' + id + '; sending the held slash ' + h.event.skill.id);
				if (rawSend(h.name, h.event)) { stats.slashSent++; connectSent = Date.now(); }
			}
			return;
		}
		connectStarted = Date.now();
	});

	// a held slash whose dash the server never took is dropped (checked on every server end of a skill)
	mod.hook(...mods.packet.get_all('S_ACTION_END'), { order: -3, filter: { fake: false, silenced: null, modified: null } }, e => {
		if (!mods.player || !mods.player.isMe(e.gameId) || !dash || dash.started) return;
		if (Date.now() - dash.sentAt > WINDOW && dash.held) { stats.slashDropped++; dash.held = null; dash.gaveUp = true; }
	});

	if (mods.command) mods.command.add('wdash', () => {
		enabled = !enabled;
		if (!enabled) clear();
		mods.command.message('Warrior Charging Slash guard ' + (enabled ? 'on' : 'off') + '. Since load: dash refused ' + stats.refused
			+ ', sent again ' + stats.resent + ', then taken ' + stats.taken + '; slash held ' + stats.slashHeld + ', sent after the dash '
			+ stats.slashSent + ', dropped ' + stats.slashDropped + '; re-sent slash copies dropped ' + stats.copiesDropped + '.');
	});

	this.destructor = () => {
		clear();
		if (mods.command) mods.command.remove('wdash');
	};
};
