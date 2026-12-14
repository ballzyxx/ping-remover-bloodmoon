'use strict';
// Valkyrie Backstab landing spot for the Bloodmoon server (1.1.3). Plain JavaScript, loaded by the
// mod's own plugin loader from libs/custom_plugins. It only acts for Valkyrie Backstab (skill 20).
//
// The mod moves you behind the target 185 ms into Backstab, at the target's radius from its
// centre. This server puts you 20 units closer than that: in both traces of 2026-12-14 the mod's
// spot and the server's spot were 20 units apart on the same line behind the target, every time.
// The server's own move then arrived and you snapped those 20 units.
//
// Now the mod's move is put at the distance the server uses:
// - after a Backstab, the server's real move tells the distance it used for that kind of target
//   (same hunting zone + template); that distance is used from then on for that kind;
// - for a kind not seen yet: the mod's distance + the last difference seen (start: -20, from
//   the traces). Players are only changed once a player Backstab has been seen.
// "pr backstab" turns it off and on.

const VALKYRIE = 12;
const BACKSTAB = 20;
const START_OFFSET = -20;    // server distance - mod distance, in the 2026-12-14 traces
const WINDOW = 1500;         // ms after the Backstab start in which its moves are taken
const MIN_DIST = 0;          // never past the target's centre
const MAX_OFFSET = 100;      // ignore a server move further off than this (target moved, other move)

module.exports = function ValkyrieBackstabSpot(mod, mods) {
    let enabled = true;
    let offset = START_OFFSET;
    let playerOffset = null;
    const learned = new Map();   // target kind -> distance from its centre the server used
    let cur = null;              // the Backstab running now: { time, target, kind, isPlayer, modDist }
    const stats = { moved: 0, learned: 0 };

    const active = () => enabled && mods.player && mods.player.job === VALKYRIE && mods.utils.isEnabled();
    const isBackstab = id => mods.utils.getSkillInfo(id).skill === BACKSTAB && mods.skills.getType(id) === 'catchBack';
    const targetPos = id => {
        try { return mods.entity.getLocationForThisEntity(id) || null; } catch (e) { return null; }
    };
    const kindOf = id => {
        try {
            if (mods.entity.players[id.toString()]) return { kind: 'player', isPlayer: true };
            const d = mods.entity.getEntityData(id);
            return d ? { kind: d.huntingZoneId + ':' + d.templateId, isPlayer: false } : null;
        } catch (e) { return null; }
    };
    const live = () => cur && Date.now() - cur.time <= WINDOW;

    // Backstab start the mod shows: remember the target
    mod.hook(...mods.packet.get_all('S_ACTION_STAGE'), { order: 100, filter: { fake: true, silenced: false } }, e => {
        if (!mods.player || !mods.player.isMe(e.gameId) || e.stage !== 0) return;
        if (!active() || !isBackstab(e.skill.id)) { cur = null; return; }
        const p = mods.last.packet('C_START_TARGETED_SKILL');
        const target = p && p.targets && p.targets[0] && p.targets[0].gameId;
        const k = target ? kindOf(target) : null;
        cur = k ? { time: Date.now(), target, kind: k.kind, isPlayer: k.isPlayer, modDist: null, serverSeen: false } : null;
    });

    // The mod's own move behind the target: put it at the server's distance
    mod.hook(...mods.packet.get_all('S_INSTANT_MOVE'), { order: -20, filter: { fake: true, silenced: false } }, e => {
        if (!active() || !live() || !mods.player.isMe(e.gameId) || cur.modDist !== null) return;
        const t = targetPos(cur.target);
        if (!t || !e.loc) return;
        const modDist = t.dist2D(e.loc);
        cur.modDist = modDist;
        if (modDist < 1) return;
        let want = learned.get(cur.kind);
        if (want === undefined) {
            if (cur.isPlayer && playerOffset === null) return;
            want = modDist + (cur.isPlayer ? playerOffset : offset);
        }
        want = Math.max(MIN_DIST, want);
        if (Math.abs(want - modDist) < 0.5) return;
        const k = want / modDist;
        e.loc.x = t.x + (e.loc.x - t.x) * k;
        e.loc.y = t.y + (e.loc.y - t.y) * k;
        stats.moved++;
        mods.log.debug('BACKSTAB', 'mod spot ' + modDist.toFixed(1) + ' from the target, server spot ' + want.toFixed(1));
        return true;
    });

    // The server's move: learn the distance it used for this kind of target
    mod.hook(...mods.packet.get_all('S_INSTANT_MOVE'), { order: 0, filter: { fake: false, silenced: null, modified: null } }, e => {
        if (!active() || !live() || !mods.player.isMe(e.gameId) || cur.serverSeen) return;
        const t = targetPos(cur.target);
        if (!t || !e.loc) return;
        const dist = t.dist2D(e.loc);
        let modDist = mods.utils.getBossRadius(cur.target);
        if (typeof modDist !== 'number') modDist = null;
        if (modDist !== null && Math.abs(dist - modDist) > MAX_OFFSET) return;
        learned.set(cur.kind, dist);
        if (modDist !== null) {
            if (cur.isPlayer) playerOffset = dist - modDist;
            else offset = dist - modDist;
        }
        stats.learned++;
        mods.log.debug('BACKSTAB', 'server spot ' + dist.toFixed(1) + ' from ' + cur.kind + (modDist !== null ? ' (mod ' + modDist + ')' : ''));
        cur.serverSeen = true;   // the mod's move may still come (it is sent 185 ms in) and gets this distance
    });

    if (mods.command) mods.command.add('backstab', () => {
        enabled = !enabled;
        mods.command.message('Valkyrie Backstab spot ' + (enabled ? 'on' : 'off') + '. Since load: moved ' + stats.moved
            + ', server spots read ' + stats.learned + ', difference now ' + offset.toFixed(1) + '.');
    });

    this.destructor = () => {
        if (mods.command) mods.command.remove('backstab');
    };
};
