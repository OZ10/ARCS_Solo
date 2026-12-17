// Blighted Reach campaign (#299): the Blight Speaker's Blight. Its bot's Moves to the Blight its
// objective counts (Act II) and to what feeds its Blight Hunger (Act III), and Spawn (Spore Ships)
// for whoever holds the card. Read through fateboard.js, steering.js and the hooks below.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const blightSpeakerFate = 13;
const sporeShipsNumber = 212;

const blightSpeakerWeights = {
    unsafe: 0.5,        // Blight that would destroy all its ships there in one Crisis counts for this much
    spawn: 0.5,         // a fresh Blight it controls: a Spawn later
    exposed: 0.25,      // less for going where a bigger Rival fleet could reach it
    leastGain: 0.4,     // a Move has to get it this much further
    hunger: 1.5         // each piece its Blight Hunger still needs, when choosing Crises or Edicts
};

// How many Moves ahead it looks for Blight
const blightMoveReach = 3;
// Act III: it doesn't give its last ships to the Blight
const blightHungerFleet = 4;

function hasSporeShips(player) {
    // The card stays with its holder in Act III, whatever Fate they then have
    return (player.guildCards || []).includes(sporeShipsNumber) || (campaign.act == 2 && hasFate(player, blightSpeakerFate));
}

function isBlightSpeakerDone(player) {
    // Act II: its objective complete, more Blight adds nothing
    const objective = getCampaignPlayer(player).objective;
    return campaign.act == 2 && objective != null && objective <= 0;
}

function getBlightHits(id) {
    // What a Blight Crisis there deals each player, after the Imperial ships take theirs
    if (isProtectedFromBlight(id)) { return 0; }
    const blight = getBlight(id), imperial = getImperial(id);
    return Math.max(blight.fresh * 3 + blight.damaged - imperial.fresh * 2 - imperial.damaged, 0);
}

function getHungerNeed() {
    // Pieces Blight Hunger still needs this chapter: more than the chapter's number
    return Math.max(roundNumber + 1 - (campaign.blightHunger || 0), 0);
}

function getBlightFeed() {
    // Pieces the Blight Crises would destroy now, anyone's
    const losses = getBlightLosses();
    return losses.imperial.destroyed + Object.values(losses.players).reduce((total, item) => total + item.destroyed, 0);
}

function getBlightWorth(player) {
    // How good the board is for it: Act II, the Blight with its ships and the Spawns to come; Act III, the
    // pieces the next Blight Crises would put on Blight Hunger, as far as it needs them
    if (campaign.act == 3) { return Math.min(getBlightFeed(), getHungerNeed()); }
    const w = blightSpeakerWeights, n = player.number;
    return getSystemIds().filter(hasBlight).reduce((total, id) => {
        const ships = getShips(id, n), blight = getBlight(id);
        const controls = blight.fresh > 0 && getControllerFor(id, n) == n;
        const counts = ships.fresh + ships.damaged == 0 ? 0 : (blight.fresh + blight.damaged) * (ships.fresh * 2 + ships.damaged > getBlightHits(id) ? 1 : w.unsafe);
        return total + counts + (controls ? blight.fresh * w.spawn : 0);
    }, 0);
}

function getBlightHold(player, id) {
    // Its fresh ships that stay with Blight: enough to live through a Crisis, and to control a fresh one for
    // a Spawn (Act II); those the next Crisis would destroy (Act III)
    if (!hasBlight(id) || isBlightSpeakerDone(player)) { return 0; }
    const ships = getShips(id, player.number), hits = getBlightHits(id);
    if (ships.fresh == 0) { return 0; }
    if (campaign.act == 3) { return getHungerNeed() > 0 ? Math.floor(hits / 2) : 0; }
    const survive = Math.max(Math.ceil((hits + 1 - ships.damaged) / 2), ships.damaged > 0 ? 0 : 1);
    const control = getBlight(id).fresh > 0 && !isEmpireControlled(id) && getController(id) == player.number ? getMostRivalFresh(player, id) + 1 : 0;
    return Math.min(Math.max(survive, control), 4);
}

function getBlightSpeakerTarget(player) {
    // Where its Fate wants its ships (fateboard.js getFateMoveTarget), or null
    if (isBlightSpeakerDone(player) || (campaign.act == 3 && getHungerNeed() == 0)) { return null; }
    // yields: the ships it holds there still go to defend a city, or hold a gate
    return { flagship: false, yields: true, test: hasBlight, hold: id => getBlightHold(player, id), why: "for its Fate: to a system with Blight",
        choose: (ok, canTake) => getBlightSpeakerMove(player, ok, canTake) };
}

function getBlightSpeakerMove(player, ok, canTake) {
    // The Move that gets it furthest for the Moves it takes, up to blightMoveReach of them: { from, to, count,
    // why, goal } or null. Never one that leaves it no better off, so it can't go back and forth
    const w = blightSpeakerWeights, n = player.number;
    if (campaign.act == 3 && getBoardShips(n) <= blightHungerFleet) { return null; }
    const now = getBlightWorth(player), reach = getRivalReach(player);
    const options = [];
    getFleetRoutes(player, blightMoveReach, canTake, hasBlight, ok).forEach(route => {
        const to = route.path[1];
        // Just enough to live through a Crisis there, or all it can spare. Act III: as few as it takes
        const enough = Math.max(Math.ceil((getBlightHits(route.to) + 1) / 2), 1);
        const counts = campaign.act == 3 ? [1, 2, 3].filter(count => count <= route.count) : [...new Set([Math.min(enough, route.count), route.count])];
        counts.forEach(count => {
            if (getUncoveredWorth(player, route.from, to, count, 0, "for its Fate") > 0 || isFleetReturn(player, route.from, to) || isJourneyMade(route.from, to)
                || !getMoveDestinationsWithImperial(route.from, n, count).includes(to)) { return; }
            const escort = getImperialEscort(player, { from: route.from, to: to, count: count, damaged: 0, why: "for its Fate" });
            const { worth, spawn } = withBoardCopy(() => {
                moveShips(route.from, route.to, n, count);
                if (escort != null) { moveImperial(route.from, route.to, escort.fresh, escort.damaged); }
                return { worth: getBlightWorth(player), spawn: campaign.act == 2 && getBlight(route.to).fresh > 0 && getControllerFor(route.to, n) == n };
            });
            const alone = campaign.act == 2 && (reach[route.to] || 0) > getShips(route.to, n).fresh + count && !hasImperialShips(route.to) && escort == null;
            const gain = worth - now - (alone ? w.exposed : 0);
            if (gain >= w.leastGain) { options.push({ route: route, to: to, count: count, gain: gain, spawn: spawn }); }
        });
    });
    const best = options.sort((a, b) => b.gain / b.route.moves - a.gain / a.route.moves || a.route.moves - b.route.moves || a.count - b.count)[0];
    if (best == null) { return null; }
    const { route, to, count } = best;
    const what = campaign.act == 3 ? "the Blight destroys pieces there in a Crisis, for its Blight Hunger"
        : best.spawn ? "the Blight there counts for its objective, and it can Spawn more" : "the Blight there counts for its objective";
    return { from: route.from, to: to, count: count, why: "for its Fate: " + (route.moves == 1 ? "" : "towards " + getSystemName(route.to) + ", ") + what,
        ...(route.moves == 1 ? {} : { goal: route.to }) };
}

// Spawn (Spore Ships), instead of a Build: damage 1 fresh Blight you control to place 1 damaged Blight there

function getSpawnSystems(player) {
    // Each fresh Blight it controls, as a list of systems: where most of its ships are first, as that Blight
    // counts again when it wins an ambition
    const n = player.number;
    const trophies = players.filter(other => getCampaignPlayer(other) != null).reduce((total, other) => total + getBlightTrophies(other), 0);
    return getSystemIds().filter(id => getBlight(id).fresh > 0 && getControllerFor(id, n) == n)
        .sort((a, b) => getShips(b, n).fresh + getShips(b, n).damaged - getShips(a, n).fresh - getShips(a, n).damaged)
        .flatMap(id => Array(getBlight(id).fresh).fill(id)).slice(0, getBlightSupply() + trophies);
}

function wantsToSpawn(player) {
    // A bot: while each Spawn advances its objective. Afterwards it would only weaken the Blight
    return !player.isHuman && campaign != null && campaign.act == 2 && hasFate(player, blightSpeakerFate) && !isBlightSpeakerDone(player);
}

function getSpawnOffers(player, can) {
    // Each Spawn it can make this turn (fateactions.js), as many as its objective still needs
    if (!wantsToSpawn(player) || !can("build")) { return []; }
    return getSpawnSystems(player).slice(0, getCampaignPlayer(player).objective ?? 99).map(system => ({ label: "Spawn instead of a Build", decided: true, where: { kind: "fate:spawn", system: system },
        text: "damage a fresh Blight at " + getSystemName(system) + " to place a damaged Blight there (Spawn)",
        why: "Spread the Spores: each Blight placed advances its objective 1" + (getShips(system, player.number).fresh + getShips(system, player.number).damaged > 0 ? ", and counts with its ships there when it wins an ambition." : ".") }));
}

function applySpawn(player, system) {
    const blight = getBlight(system);
    if (blight.fresh <= 0) { return; }
    setBlight(system, blight.fresh - 1, blight.damaged + 1);
    noteBlightHarmed(player);
    // Only its Act II objective counts them
    if (placeDamagedBlight(system) && campaign.act == 2 && hasFate(player, blightSpeakerFate)) { advanceObjective(player, 1, "placed Blight with Spore Ships (Spread the Spores)"); }
}

registerCampaignHook("extraActionUses", (player, action) => {
    // Spawns make a Build worth playing a card for, until its Guild actions are decided this turn
    if (action != "build" || campaign == null || player.guildActions != null || !wantsToSpawn(player)) { return undefined; }
    return getSpawnSystems(player).length;
});

function getHungerFactor(player) {
    // Choosing Crises or Edicts in Act III (endofround.js): what the Blight would put on its Blight Hunger. It
    // outweighs the ships it loses itself
    if (campaign.act != 3 || !hasFate(player, blightSpeakerFate)) { return null; }
    const fed = Math.min(getBlightFeed(), getHungerNeed());
    return fed == 0 ? null : { value: fed * blightSpeakerWeights.hunger + (fed == getHungerNeed() ? blightSpeakerWeights.hunger : 0),
        text: "the Blight would put " + fed + " piece" + (fed == 1 ? "" : "s") + " on its Blight Hunger" };
}
