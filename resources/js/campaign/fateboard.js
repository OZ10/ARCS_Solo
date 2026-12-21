// Blighted Reach campaign (#85 stage 7d part 2c): the Fates' card actions and tokens on the app's
// board. A bot decides them from the board, with a place and a reason, like its Lore actions; its
// turn window's Completed button puts them on the board (boardbot.js). The end-of-chapter
// objectives the board can answer are counted here too, rather than asked.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Who controls a system for ambitions, objectives and events: where the Empire controls it (a
// fresh Imperial ship), the First Regent, or "empire" with none (campaign rulebook p.10); otherwise
// the player with the most fresh ships (and Flagships)
function getChapterController(id) {
    // Martial Law (the Admiral, Act III): a First Regent it binds doesn't control them (acttwo.js)
    if (isEmpireControlled(id)) { return campaign != null && campaign.firstRegent != null && !isUnderMartialLawNumber(Number(campaign.firstRegent)) ? Number(campaign.firstRegent) : "empire"; }
    return getController(id);
}

function getSystemsControlledBy(playerNumber) {
    return getSystemIds().filter(id => getChapterController(id) == playerNumber);
}

function getSystemDistance(from, to) {
    // Steps between two systems through adjacent systems, ignoring who's there
    if (from == to) { return 0; }
    const seen = new Set([from]);
    let frontier = [from], steps = 0;
    while (frontier.length > 0 && steps < 20) {
        steps++;
        const next = [];
        for (const id of frontier) {
            for (const other of getAdjacent(id)) {
                if (other == to) { return steps; }
                if (!seen.has(other)) { seen.add(other); next.push(other); }
            }
        }
        frontier = next;
    }
    return 99;
}

function countTokens(kind, owner = undefined) {
    return getSystemIds().reduce((total, id) => total + getTokens(id).filter(token => token.kind == kind && (owner === undefined || token.owner == owner)).length, 0);
}

// The objectives the board can count (laterfates.js asks the rest)

const boardObjectiveCounts = {
    // The Steward: clusters where the Empire controls any system, as First Regent
    empireClusters: () => getClustersInPlay().filter(cluster => getSystemIds().some(id => getCluster(id) == cluster && isEmpireControlled(id))).length,
    // The Founder: Free cities the Empire doesn't control
    freeCitiesOutsideEmpire: () => getSystemIds().filter(id => !isEmpireControlled(id)).reduce((total, id) => total + getBuildings(id, freeOwner, "city").length, 0),
    // The Admiral: planets the Empire controls
    empirePlanets: () => getSystemIds().filter(id => isPlanet(id) && isEmpireControlled(id)).length,
    // The Hegemon: Banners on the map
    banners: () => countTokens("banner"),
    // The Blight Speaker: Blight in systems with its ships
    blightWithShips: player => getSystemIds().filter(id => getShips(id, player.number).fresh + getShips(id, player.number).damaged > 0)
        .reduce((total, id) => total + getBlight(id).fresh + getBlight(id).damaged, 0),
    // The Peacekeeper: Weapon planets it controls
    weaponPlanets: player => getSystemsControlledBy(player.number).filter(id => getPlanetResource(id) == "weapons").length,
    // The Warden: Seats it controls
    seats: player => getSystemIds().filter(id => getChapterController(id) == player.number).reduce((total, id) => total + getTokens(id).filter(token => token.kind == "seat").length, 0),
    // The Overlord: planet types it controls that match its Outrage
    outragePlanetTypes: player => new Set(getSystemsControlledBy(player.number).map(getPlanetResource).filter(resource => resource != null && (player.outraged || []).includes(resource))).size,
    // The Survivalist: the lower of its Captives and its Bunkers
    bunkersOrCaptives: player => Math.min(player.captivesValue || 0, countTokens("bunker")),
    // The Gate Wraith: Passages on the map
    // (their gates are out of play, so not among getSystemIds)
    passages: () => typeof getPassageGates == "function" ? getPassageGates().length : 0
};

function didRivalWin(player, ambition) {
    return players.some(other => other !== player && campaign.players[other.number] != null && (getCampaignPlayer(other).ambitionWins || []).includes(ambition));
}

// Act III grand ambitions the board can check: how many of the two are fulfilled
const boardGrandCounts = {
    // The Admiral: a Regent controlling 9+ planets; a Regent with more Loyal ships on the map than each Rival
    admiral: player => {
        if (!isRegent(player)) { return 0; }
        const planets = getSystemIds().filter(id => isPlanet(id) && getControllerFor(id, player.number) == player.number).length;
        const ships = getBoardShips(player.number);
        return (planets >= 9 ? 1 : 0) + (players.filter(other => other !== player).every(other => getBoardShips(other.number) < ships) ? 1 : 0);
    },
    // The Pathfinder: controls the Portal token; more Pilgrims delivered than the current chapter
    pathfinder: player => {
        const portal = getSystemIds().find(id => getTokens(id).some(token => token.kind == "portal"));
        return (portal != null && getControllerFor(portal, player.number) == player.number ? 1 : 0) + ((getCampaignPlayer(player).pilgrimsDelivered || 0) > roundNumber ? 1 : 0);
    },
    // The Peacekeeper: 2+ clusters at Peace, 5+ clusters at Peace
    peacekeeper: () => {
        const peace = getClustersInPlay().filter(isPeaceCluster).length;
        return (peace >= 2 ? 1 : 0) + (peace >= 5 ? 1 : 0);
    },
    // The Advocate: more Guild suits than the current chapter; Guild cards (attached ones too) more
    // than half the Court (the Imperial Council and attached cards count as Court cards)
    advocate: player => {
        const court = courtMarket.flatMap(entry => [entry.number].concat(entry.attached || []));
        const guild = court.filter(number => { const card = getCourtCard(number); return card != null && card.type == "guild"; }).length;
        return (countGuildSuits(player) > roundNumber ? 1 : 0) + (guild * 2 > court.length ? 1 : 0);
    },
    // The Steward: a Regent, and the Empire controls every Outlaw's city (or there are no Outlaws); First
    // Regent, with more resources in the Imperial Trust than the current chapter
    steward: player => {
        const outlaws = players.filter(isOutlawPlayer).map(other => other.number);
        const cities = getSystemIds().filter(id => getBuildings(id, null, "city").some(city => outlaws.includes(city.owner)));
        return (isRegent(player) && (outlaws.length == 0 || cities.every(isEmpireControlled)) ? 1 : 0) + (isFirstRegent(player) && getTrustTotal() > roundNumber ? 1 : 0);
    },
    // The Partisan: more Guild cards than each Rival; the initiative marker
    partisan: player => {
        const cards = other => getPlayerGuildCards(other).filter(card => card != null && card.type == "guild").length;
        return (players.filter(other => other !== player).every(other => cards(other) < cards(player)) ? 1 : 0) + (player.hasInitiative ? 1 : 0);
    },
    // The Pirate: 2 or more on the Hoard, and no Rival pieces in the Haven's system; and pieces of its own
    // there. Only for a bot, whose Haven the app knows: a human Pirate declares them (null, so it's asked)
    pirate: player => {
        if (campaign.rumors == null || campaign.rumors.mode != "app" || campaign.rumors.haven == null) { return null; }
        if (getHoardCount(player) < 2) { return 0; }
        const haven = campaign.rumors.haven;
        return (players.some(other => other !== player && hasLoyalPiece(haven, other.number)) ? 0 : 1) + (hasLoyalPiece(haven, player.number) ? 1 : 0);
    },
    // The Hegemon: no Rival won Tyrant; more Banners on the map than the current chapter
    hegemon: player => (didRivalWin(player, "tyrant") ? 0 : 1) + (countTokens("banner") > roundNumber ? 1 : 0),
    // The Planet Breaker: no Rival won Warlord, and every player has Outrage; and more buildings on
    // Breaking Worlds than the current chapter, or none on the map
    planetBreaker: player => didRivalWin(player, "warlord") ? 0 : (players.filter(other => typeof other.number == "number" && !other.isNeutral).every(other => (other.outraged || []).length > 0) ? 1 : 0)
        + ((campaign.brokenBuildings || 0) > roundNumber || getSystemIds().every(id => getBuildings(id).length == 0) ? 1 : 0),
    // The Warden: Lord of more Fiefs than each Rival; controls more Seats than the current chapter
    warden: player => {
        const lordOf = number => getFiefs().filter(fief => fief.lord == number).length;
        return (players.filter(other => other !== player).every(other => lordOf(other.number) < lordOf(player.number)) ? 1 : 0) + (boardObjectiveCounts.seats(player) > roundNumber ? 1 : 0);
    },
    // The Pacifist: no Trophies or Captives (as Warlord and Tyrant are scored, before they go back:
    // laterfates.js); its Rivals hold more Psionics together than it does
    pacifist: player => {
        const noted = getCampaignPlayer(player).nonviolent;
        const peaceful = noted != null ? noted : (player.trophiesValue || 0) + (player.captivesValue || 0) == 0;
        return (peaceful ? 1 : 0) + (players.filter(other => other !== player).reduce((total, other) => total + (other.psionicsValue || 0), 0) > (player.psionicsValue || 0) ? 1 : 0);
    },
    // The Blight Speaker: no Rival won Warlord; Blight Hunger holds more pieces than the current chapter
    blightSpeaker: player => {
        const rivalWon = players.some(other => other !== player && (getCampaignPlayer(other).ambitionWins || []).includes("warlord"));
        return (rivalWon ? 0 : 1) + ((campaign.blightHunger || 0) > roundNumber ? 1 : 0);
    }
};

// Where its Fate wants it to Move (steering.js's "move"), as a place on the board, so a Fate's Move
// isn't dropped for having no useful board Move (#197). { flagship, test(id), why } or null

function getFateMoveTarget(player) {
    if (typeof getSteer != "function") { return null; }
    // The Gate Wraith (Act III): collapse a gate, or hold the Twisted Passage (campaign/gatewraith.js)
    if (typeof getGateWraithMove == "function" && getGateWraith() === player) { return getGateWraithMove(player); }
    // The Pacifist (Act II): carry a Witness it controls to a Psionic planet, to flip and take it
    if (typeof campaign != "undefined" && campaign != null && campaign.act == 2 && hasFate(player, 14)) {
        const from = getWitnessSystems(player).find(id => getPlanetResource(id) != "psionics" && getShips(id, player.number).fresh > 0);
        // A Psionic planet, or a step nearer one (the Pacifist review, 2026-12-21: they seldom moved at all)
        const psionic = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == "psionics");
        const away = id => psionic.length == 0 ? 0 : Math.min(...psionic.map(other => getSystemDistance(id, other)));
        if (from != null) { return { flagship: false, from: from, test: id => getPlanetResource(id) == "psionics" || away(id) < away(from), why: "for its Fate: to carry its Witness to a Psionic planet, to take it" }; }
        // None where it has control: a planet with one of its Witnesses, to control it and carry the Witness on
        const n = player.number;
        const spot = id => getTokens(id).some(token => token.kind == "witness" && token.owner == n && (token.side || 0) == 0);
        if (getSystemIds().some(spot)) { return { flagship: false, control: true, place: spot, test: id => spot(id) && getControllerFor(id, n) != n, hold: () => 0, why: "for its Fate: to a planet with its Witness, to control it" }; }
    }
    // The Blight Speaker: the Blight its objective counts, or what feeds its Blight Hunger (campaign/blightspeaker.js)
    if (typeof getBlightSpeakerTarget == "function" && campaign != null && campaign.act > 1 && hasFate(player, 13)) { return getBlightSpeakerTarget(player); }
    // The Steward: Imperial ships to new clusters, or to Outlaws' cities (campaign/steward.js)
    if (typeof getStewardTarget == "function" && campaign != null && campaign.act > 1 && hasFate(player, 1)) { return getStewardTarget(player); }
    // The Pirate (Act III): a piece in its Haven (campaign/rumors.js)
    if (campaign != null && campaign.act == 3 && hasFate(player, 12)) { return getHavenMove(player); }
    // The Pathfinder (Act III): the Portal, and the way there for its Pilgrims (campaign/pathfinder.js)
    if (campaign != null && campaign.act == 3 && hasFate(player, 9)) { return getPilgrimTarget(player); }
    // The Planet Breaker with its Planet Hammer (campaign/planetbreaker.js)
    if (campaign != null && campaign.act > 1 && hasFate(player, 11) && hasPlanetHammer(player)) { return getHammerTarget(player); }
    const steer = getSteer(player);
    const text = steer == null ? null : getSteerField(steer, "move", player, null);
    if (text == null) { return null; }
    const n = player.number;
    const has = (id, kind) => getTokens(id).some(token => token.kind == kind);
    const blight = id => getBlight(id).fresh + getBlight(id).damaged > 0;
    // Rival ships or buildings, a Bunker included (it's a building), but not Witnesses or Pilgrims (Banners)
    const others = id => players.some(other => other !== player && (hasShipsOrBuildings(id, other.number) || getTokens(id).some(token => token.kind == "bunker" && token.owner == other.number))) || getBuildings(id, freeOwner).length > 0 || getImperial(id).fresh + getImperial(id).damaged > 0;
    const notMine = id => getChapterController(id) != n;
    // The Pathfinder: a planet with no Clue, in a cluster where it holds a resource to pay for one
    // (Uncovering Clues: different from every planet type there), when there is such a planet
    const noClue = id => isPlanet(id) && !has(id, "clue") && !has(id, "portal");
    const canPayClue = id => { const types = getSystemIds().filter(other => isPlanet(other) && getCluster(other) == getCluster(id)).map(getPlanetResource);
        return preludeResources.some(resource => player[resource + "Value"] > 0 && !types.includes(resource)); };
    const payable = /no Clue/.test(text) && getSystemIds().some(id => noClue(id) && canPayClue(id));
    // Nothing to pay with, or the Portal found: its Flagship has other things to do
    if (/no Clue/.test(text) && (!payable || !isSeekingPortal(player))) { return null; }
    const candidates = payable ? getPortalCandidates() : [];
    const targets = [
        // The best to learn from, or where the Portal may be (campaign/pathfinder.js)
        [/no Clue/, true, id => noClue(id) && canPayClue(id), id => getClueWorth(id, candidates)],
        [/no Banner/, true, id => isPlanet(id) && !has(id, "banner") && !others(id)],
        // One it controls, or could with its Flagship and the ships there
        [/Hammer Fragment/, true, id => has(id, "hammerFragment") && canTakeFragment(player, id)],
        [/with fresh Blight/, false, id => getBlight(id).fresh > 0],
        [/Weapon planet/, false, id => getPlanetResource(id) == "weapons"],
        // The Founder (Act I): every system it controls counts
        [/no Rival or Imperial ships/, false, id => !hasImperialShips(id) && !players.some(other => other !== player && getShips(id, other.number).fresh + getShips(id, other.number).damaged > 0)],
        [/cluster with no Seat/, false, id => getBuildings(id, n, "city").length > 0 && !getSystemIds().some(other => getCluster(other) == getCluster(id) && has(other, "seat"))],
        [/cluster with none of its ships/, false, id => !getSystemIds().some(other => getCluster(other) == getCluster(id) && getShips(other, n).fresh + getShips(other, n).damaged > 0)],
        [/Fuel or Material planet/, false, id => ["fuel", "materials"].includes(getPlanetResource(id))],
        [/gate with a Golem/, false, id => isGate(id) && has(id, "golem")],
        // The Overlord: planets of the types it's Outraged on
        [/ planet, to control it/, false, id => (player.outraged || []).includes(getPlanetResource(id))]
    ];
    const match = targets.find(([pattern]) => pattern.test(text));
    if (match == null) { return null; }
    const target = { flagship: match[1], test: match[2], why: "for its Fate: " + text.replace(/^(its Flagship|ships) to /, "to ") };
    if (match[3] != null) { target.score = match[3]; }
    if (/Hammer Fragment/.test(text)) { target.escort = id => getMostRivalFresh(player, id) - getShips(id, n).fresh; }
    if (match[1] || !/to control it/.test(text)) { return target; }
    // A place to take control of, and then hold: the fresh ships that keep it (hold)
    const place = match[2];
    const held = id => !isEmpireControlled(id) && getController(id) == n && (place(id) || /no Rival or Imperial ships/.test(text));
    return { ...target, control: true, place: place, test: id => place(id) && notMine(id), hold: id => held(id) ? Math.max(getMostRivalFresh(player, id) + 1 - (hasFlagshipAt(id, n) ? 1 : 0), 0) : 0 };
}

// The Peacekeeper (Act II): its Weapon planets before its other cities. They count at the end of each chapter
registerCampaignHook("controlFirst", player => campaign.act == 2 && hasFate(player, 15) ? true : undefined);

registerCampaignHook("leavesImperial", (player, where) => {
    // Its Flagship going to plant a Banner: Imperial ships there would stop it
    if (where.flagshipMove && /no Banner/.test(where.why || "")) { return true; }
    // On its way to control a place for its Fate: Imperial ships there would give it to the First Regent
    if (!/for its Fate/.test(where.why || "") || (campaign.firstRegent != null && Number(campaign.firstRegent) == player.number)) { return undefined; }
    const fate = getFateMoveTarget(player);
    return fate != null && fate.control ? true : undefined;
});

function canTakeFragment(player, id) {
    // Repair Hammer takes one it controls: now, or with its Flagship there, the fresh ships with it, and
    // for a Regent the Imperial ships (the Presence Law)
    const n = player.number, at = getFlagshipSystem(player);
    if (getControllerFor(id, n) == n) { return true; }
    if (isEmpireControlled(id) || (at != null && at != id && hasImperialShips(at))) { if (canCommandEmpire(n)) { return true; } }
    if (isEmpireControlled(id)) { return false; }
    const with_ = at == null ? 0 : at == id ? 1 : getShips(at, n).fresh + 1;
    return getShips(id, n).fresh + with_ > getMostRivalFresh(player, id);
}

function getMostRivalFresh(player, id) {
    // The most fresh ships any one Rival has there, a Flagship included
    return Math.max(0, ...players.filter(other => other !== player).map(other => getShips(id, other.number).fresh + (hasFlagshipAt(id, other.number) ? 1 : 0)));
}

function getShipsToControl(player, id) {
    // The fresh ships it has to bring to control this system. Infinity where the Empire controls it for
    // the First Regent
    if (getChapterController(id) == player.number) { return 0; }
    if (isEmpireControlled(id)) { return Infinity; }
    return Math.max(getMostRivalFresh(player, id) + 1 - getShips(id, player.number).fresh - (hasFlagshipAt(id, player.number) ? 1 : 0), 1);
}

// The most Moves ahead a Fate's Move looks for a place to take
const fateMoveReach = 4;

function getFateControlMove(player, fateMove, ok, canTake) {
    // Towards a place its Fate counts when it controls it: the nearest one a fleet can take, with enough
    // ships to control it. Or ships from two places together; or the Imperial ships away from one
    // where only they stop it. { from, to, count, why, goal } or null
    const n = player.number;
    const needs = {};
    getSystemIds().filter(id => ok(id) && fateMove.test(id)).forEach(id => {
        const need = getShipsToControl(player, id);
        // Fresh Blight hits them in a Crisis: enough to stand it
        if (Number.isFinite(need)) { needs[id] = getBlight(id).fresh > 0 ? Math.max(need, Math.min(need + getBlight(id).fresh, 4)) : need; }
    });
    const spare = from => Math.min(canTake(from), Math.max(getShips(from, n).fresh - getHeldFresh(player, from, "fate", null), 0));
    const leaves = (from, to, count) => getUncoveredWorth(player, from, to, count, 0, "for its Fate") > 0 || isFleetReturn(player, from, to) || isJourneyMade(from, to);
    const cost = route => route.moves + (getBlight(route.to).fresh > 0 ? 0.5 : 0) + needs[route.to] * 0.1;
    const routes = getFleetRoutes(player, fateMoveReach, spare, (id, count) => needs[id] != null && count >= needs[id], ok).sort((a, b) => cost(a) - cost(b));
    for (const route of routes) {
        // One more than it needs where a Rival is
        const count = Math.min(route.count, needs[route.to] + (getMostRivalFresh(player, route.to) > 0 ? 1 : 0)), to = route.path[1];
        // Fewer ships may not get as far through a gate (its control is checked as they pass)
        if (!getMoveDestinationsWithImperial(route.from, n, count).includes(to) || leaves(route.from, to, count)) { continue; }
        return { from: route.from, to: to, count: count, why: route.moves == 1 ? fateMove.why : fateMove.why.replace(/ to (a|an) .*?, to control it/, " to " + getSystemName(route.to) + ", to control it") + " (on its way there)", ...(route.moves == 1 ? {} : { goal: route.to }) };
    }
    // From more than one place, each one Move away
    for (const to of Object.keys(needs).sort((a, b) => needs[a] - needs[b])) {
        const sources = getMoveSources(player, to).filter(from => spare(from) > 0 && !isSettledSpot(player, from) && !leaves(from, to, spare(from)));
        if (sources.length > 1 && sources.reduce((total, from) => total + spare(from), 0) >= needs[to]) {
            const from = sources.sort((a, b) => spare(b) - spare(a))[0];
            return { from: from, to: to, count: spare(from), why: fateMove.why + " (more ships follow)" };
        }
    }
    return getImperialClearMove(player, fateMove, ok, leaves);
}

function getImperialClearMove(player, fateMove, ok, leaves) {
    // Where its ships are but the Imperial ships give control to the First Regent: it takes them away
    // with some of its own, as many as they are (the Movement Law), and the rest control it
    const n = player.number;
    if (!canCommandEmpire(n)) { return null; }
    // Its last card this chapter, when control counts: it needn't guard against next turn
    const last = getBotCards(player).length == 0 || (getBotPlay(player) == null && getBotCards(player).length <= 1);
    for (const from of getSystemIds().filter(id => fateMove.place(id) && isEmpireControlled(id) && getChapterController(id) != n)) {
        const imperial = getImperial(from).fresh, fresh = getShips(from, n).fresh;
        if (fresh - imperial <= getMostRivalFresh(player, from) || getMovableFresh(player, from) < imperial) { continue; }
        const to = getMoveDestinationsWithImperial(from, n, imperial).filter(id => ok(id) && (last || !leaves(from, id, imperial)) && fateMove.hold(id) == 0 && !(fateMove.place(id) && !isEmpireControlled(id)))
            .sort((a, b) => Number(getBlight(a).fresh > 0) - Number(getBlight(b).fresh > 0) || getBuildings(b, n).length - getBuildings(a, n).length)[0];
        if (to == null) { continue; }
        return { from: from, to: to, count: imperial, clearImperial: true, why: "for its Fate: to take the Imperial ships away, so it controls " + getSystemName(from) + " and not the First Regent" };
    }
    return null;
}

// The Pacifist's Witnesses: Loyal tokens that move with its ships

function getWitnessSystems(player) {
    // Where it has a Witness still on its spyglass side, in a system it controls
    return getSystemIds().filter(id => getTokens(id).some(token => token.kind == "witness" && token.owner == player.number && (token.side || 0) == 0)
        && getControllerFor(id, player.number) == player.number);
}

function controlsForTokens(player, from) {
    // Witnesses move only from a system it controls (Witnesses: "move Witnesses you control"). Checked
    // before its ships leave (the user, 2026-11-28)
    return getControllerFor(from, player.number) == player.number;
}

function carryFateTokens(player, from, to, controlled) {
    // Its Witnesses go with its ships, if it controlled where they left from. Returns how many moved
    const tokens = getTokens(from);
    const moving = tokens.filter(token => token.kind == "witness" && token.owner == player.number);
    if (!controlled || moving.length == 0 || getShips(to, player.number).fresh + getShips(to, player.number).damaged == 0) { return 0; }
    getSystem(from).tokens = tokens.filter(token => !moving.includes(token));
    moving.forEach(token => getTokens(to).push(token));
    return moving.length;
}

function returnFateTokens(player, from, to, count) {
    // A human player's Move undone: its Witnesses go back
    const tokens = getTokens(to);
    const back = tokens.filter(token => token.kind == "witness" && token.owner == player.number).slice(0, count);
    getSystem(to).tokens = tokens.filter(token => !back.includes(token));
    back.forEach(token => getTokens(from).push(token));
}

// The Fate card actions, decided from the board

function isFateBoardStep(where) {
    return where != null && typeof where.kind == "string" && where.kind.startsWith("fate:");
}

function getFateBoardOffer(player, kind, can) {
    // { where, text, why } for one of its Fate card actions, or null when the board has no place for it
    const n = player.number;
    const controls = id => getControllerFor(id, n) == n;
    const fresh = id => getShips(id, n).fresh;
    const rivalPieces = id => players.some(other => other !== player && (hasShipsOrBuildings(id, other.number) || getTokens(id).some(token => token.kind == "bunker" && token.owner == other.number))) || getBuildings(id, freeOwner).length > 0
        // Planting Banners: "no ships or buildings that are not Loyal". Blight is neither (v171226.03)
        || getImperial(id).fresh + getImperial(id).damaged > 0;
    const best = (ids, score) => ids.slice().sort((a, b) => score(b) - score(a))[0] || null;

    switch (kind) {
        case "seat": {
            // The Warden's Claim Fief: a Seat above a Loyal city it controls, in a cluster with no Seat
            // Then Claims of Nobility goes on a Court card (campaign/warden.js)
            const system = getBestClaimPlace(player), card = system == null ? null : getBotClaimCard(player);
            return system == null ? null : { where: { kind: "fate:seat", system: system, attach: card != null ? card.number : null }, text: "place a Seat above its city at " + getSystemName(system) + " (Claim Fief): it becomes Lord of cluster " + getCluster(system) + (card != null ? ". Attach Claims of Nobility to " + getCourtCard(card.number).name + " in the Court: whoever secures that card takes it" : ""),
                why: hasFate(player, 16) ? "Each Seat it controls advances its objective 2, and the cluster's cities count for it." : "As Lord it can Tax every city in the cluster, whoever controls them." };
        }
        case "levy": {
            // Warden's Levy: a Vassal's ship, to take the hits on its own (campaign/warden.js)
            const choice = getBotLevyChoice(player);
            return choice == null ? null : { where: { kind: "fate:levy", vassal: choice.vassal.number }, text: "place 1 ship of Player " + choice.vassal.number + "'s, its Vassal in cluster " + choice.fiefs.map(fief => fief.cluster).join(" and ") + ", from their supply onto Warden's Levy",
                why: "When it attacks, the ships on Warden's Levy take hits first." };
        }
        case "bunker": {
            // The Survivalist's Building Bunkers: a planet with no Bunker where it has a piece. Blight there
            // first: each round's Blight Crisis there advances Protect Against the Blight, and Blight never
            // harms a Bunker (the Survivalist review, 2026-12-21). Then its cities, then where Blight could spread
            if (!canBuildBunker(player)) { return null; }
            const planets = getSystemIds().filter(id => isPlanet(id) && hasLoyalPiece(id, n) && !getTokens(id).some(token => token.kind == "bunker"));
            const system = best(planets, id => (hasBlight(id) ? 5 : 0) + getBuildings(id, n, "city").length * 2
                + (getSystemIds().some(other => other != id && getCluster(other) == getCluster(id) && hasBlight(other)) ? 1 : 0));
            // The agent from the Rival with the least Power: Captive Release can't touch it (campaign/cfates.js)
            const rival = pickBunkerRival(player);
            return system == null ? null : { where: { kind: "fate:bunker", system: system, rival: rival }, text: "scrap 1 of its agents to place a Bunker at " + getSystemName(system) + ", then capture 1 agent from "
                + (rival != null ? "Player " + rival + "'s" : "a Rival's") + " supply (Building Bunkers). The app adds the Captive",
                why: hasBlight(system) ? "Each Blight Crisis at a planet with a Bunker advances its objective 1, and Blight is there." : "Each ambition it wins counts the lower of its Captives and its Bunkers: a Bunker adds one of each." };
        }
        case "fragment": {
            // The Planet Breaker's Repair Hammer: take a Hammer Fragment it controls, and place a fresh ship there
            const system = getSystemIds().find(id => controls(id) && getTokens(id).some(token => token.kind == "hammerFragment"));
            return system == null ? null : { where: { kind: "fate:fragment", system: system }, text: "take the Hammer Fragment at " + getSystemName(system) + " and place 1 fresh ship there (Repair Hammer)",
                why: "Each Fragment taken advances its objective 1; with all 6 it takes the Planet Hammer." };
        }
        case "prepare": {
            // With the Planet Hammer: a Hammer token at a planet it controls, the one with most Rival buildings
            if (!hasPlanetHammer(player)) { return null; }
            // Not while a Hammer token waits at a planet it controls
            const at = getHammerSystem();
            if (at != null && controls(at)) { return null; }
            const system = best(getSystemIds().filter(id => canBreakAt(id) && controls(id) && getBreakWorth(player, id) > 0 && canBreakAtPeace(player, id)), id => getBreakWorth(player, id));
            return system == null ? null : { where: { kind: "fate:prepare", system: system }, text: "place a Hammer token at " + getSystemName(system) + " (Prepare)",
                why: campaign.act == 3 ? "It holds the Planet Hammer: buildings it destroys there count for Break the Worlds of the Reach." : "It holds the Planet Hammer: Break World there later advances its objective 6." };
        }
        case "break": {
            // Break World: a Hammer token at a planet it controls, not placed this turn
            if (player.preparedThisTurn || !hasPlanetHammer(player)) { return null; }
            const system = getSystemIds().find(id => controls(id) && getTokens(id).some(token => token.kind == "hammer"));
            return system == null ? null : { where: { kind: "fate:break", system: system }, text: "flip the Hammer token at " + getSystemName(system) + " (Break World): everyone Provokes " + preludeResourceNames[getPlanetResource(system)] + " Outrage, and every building there is destroyed (no Trophies, no Ransack)",
                why: campaign.act == 3 ? "Everyone Outraged, and more buildings on Breaking Worlds (Break the Worlds of the Reach)." : "Crush a Planet into Dust: its objective advances 6." };
        }
        case "seed": {
            // The Naturalist's Seed: the app rolls the number die; a damaged Blight in a system with none in
            // that cluster, one it controls first. Agents it returns from the Court change the roll (campaign/blightcards.js)
            const roll = Math.floor(Math.random() * 6) + 1;
            const seed = canPlaceBlight() ? chooseSeed(player, roll, id => (controls(id) ? 2 : 0) + fresh(id) / 10) : null;
            return seed == null ? null : { where: { kind: "fate:seed", system: seed.system, roll: roll, agents: seed.agents },
                text: "rolled " + roll + (seed.agents.length > 0 ? ", changed to " + getCluster(seed.system) + " by returning " + getSeedAgentsText(seed.agents) + " to its supply" : "") + ": place a damaged Blight at " + getSystemName(seed.system) + " (Seed)",
                why: "Live in the Garden: systems it controls with Blight count for it." };
        }
        case "revolt": {
            // The Founder's Incite Revolt: a system with a fresh Free city and damaged Rival or Imperial ships
            // Not Members' ships while an Armistice is in the Court (commonwealth.js)
            const damagedThere = id => getImperial(id).damaged + players.filter(other => other !== player && !isArmisticeBlocked(player.number, other.number)).reduce((total, other) => total + getShips(id, other.number).damaged, 0);
            const systems = getSystemIds().filter(id => getBuildings(id, freeOwner, "city").some(city => !city.damaged) && damagedThere(id) > 0 && !isPeaceBlocked(id, player.number));
            const system = best(systems, damagedThere);
            return system == null ? null : { where: { kind: "fate:revolt", system: system }, text: "destroy the " + damagedThere(system) + " damaged Rival and Imperial ship" + (damagedThere(system) == 1 ? "" : "s") + " at " + getSystemName(system) + ", ignoring the Truce Law. No Trophies (Incite Revolt)",
                why: "The Free city there rises up for the Commonwealth." };
        }
        case "witness": {
            // The Pacifist's prelude: flip a Witness at a Psionic planet it controls, and take it
            const system = getWitnessSystems(player).find(id => getPlanetResource(id) == "psionics");
            // Its Psionic goes on Well of Empathy, which needs no slot (campaign/cardstores.js)
            return system == null || (getEmptySlots(player) == 0 && !hasWellOfEmpathy(player)) ? null : { where: { kind: "fate:witness", system: system }, text: "flip its Witness at " + getSystemName(system) + " to its Psionic side and take it (Witnesses)",
                why: "A Psionic for its Fate: Spread Empathy pays for Psionics spent while Empath is declared." };
        }
        case "pilgrims": {
            // The Pathfinder (Act III), once a turn: each Pilgrim one step into a system it controls or
            // with its Flagship, towards the Portal (or its Flagship while there's no Portal)
            const portal = getSystemIds().find(id => getTokens(id).some(token => token.kind == "portal"));
            const goal = portal || (typeof getFlagshipSystem == "function" ? getFlagshipSystem(player) : null);
            if (goal == null) { return null; }
            const flagshipAt = typeof getFlagshipSystem == "function" ? getFlagshipSystem(player) : null;
            const open = id => getControllerFor(id, n) == n || id == flagshipAt;
            const steps = [];
            getSystemIds().forEach(id => getTokens(id).filter(token => token.kind == "pilgrim" && token.owner == n).forEach(() => {
                const now = getSystemDistance(id, goal);
                const to = getAdjacent(id).filter(open).sort((a, b) => getSystemDistance(a, goal) - getSystemDistance(b, goal))[0];
                if (to != null && getSystemDistance(to, goal) < now) { steps.push({ from: id, to: to }); }
            }));
            if (steps.length == 0) { return null; }
            return { where: { kind: "fate:pilgrims", steps: steps }, text: "move " + steps.length + " Pilgrim" + (steps.length == 1 ? "" : "s") + " one step: " + steps.map(step => getSystemShortName(step.from) + " &rarr; " + getSystemShortName(step.to)).join(", ") + " (Pilgrims)",
                why: "Towards " + (portal != null ? "the Portal, to deliver them" : "its Flagship, ready for the Portal") + ": See the Pilgrims Delivered." };
        }
        case "portal": {
            // Use the Portal (instead of a Move): it controls the Portal, and Pilgrims are there
            const system = getSystemIds().find(id => getTokens(id).some(token => token.kind == "portal") && getControllerFor(id, n) == n
                && getTokens(id).some(token => token.kind == "pilgrim" && token.owner == n));
            if (system == null) { return null; }
            const count = getTokens(system).filter(token => token.kind == "pilgrim" && token.owner == n).length;
            return { where: { kind: "fate:portal", system: system }, text: "take the " + (count == 1 ? "Pilgrim" : count + " Pilgrims") + " at the Portal, " + getSystemName(system) + ", onto its objective card, and put a Seek the Portal on top of the Court deck (Use the Portal)",
                why: "See the Pilgrims Delivered: more Pilgrims on its card than the current chapter." };
        }
        case "banner": {
            // The Hegemon's Planting Banners: at its Flagship's planet, with no Banner and nothing that isn't Loyal
            const system = typeof getFlagshipSystem == "function" ? getFlagshipSystem(player) : null;
            if (system == null || !isPlanet(system) || getTokens(system).some(token => token.kind == "banner") || rivalPieces(system)) { return null; }
            return { where: { kind: "fate:banner", system: system }, text: "place a Banner at its Flagship's planet, " + getSystemName(system) + " (Planting Banners)",
                why: "Plant Banners of the New Order: each Banner on the map advances its objective at the end of a chapter." };
        }
        default:
            return null;
    }
}

function applyFateBoardStep(player, where) {
    // On the board, once ticked Completed or at the end of its turn
    const n = player.number;
    const system = where.system;
    switch (where.kind) {
        case "fate:seat": applyClaimFief(player, system, where.attach); break;
        case "fate:levy": applyLevy(player, where.vassal); break;
        case "fate:bunker": addToken(system, "bunker", n); captureForBunker(player, where.rival); break;
        case "fate:fragment": {
            removeToken(system, "hammerFragment");
            if (getShipSupply(player) > 0) { addShips(system, n, 1); }
            player.hammerFragments = (player.hammerFragments || 0) + 1;
            advanceObjective(player, 1, "took a Hammer Fragment (Repair the Planet Hammer)");
            if (player.hammerFragments >= 6) { showMessageToast("Player " + n, "All 6 Hammer Fragments: it takes the Planet Hammer. Warn everyone, and flip Hammer Fragments."); }
            break;
        }
        // "If one is already on the map, return it to your supply first"
        case "fate:prepare": getSystemIds().forEach(id => removeToken(id, "hammer")); addToken(system, "hammer", n); player.preparedThisTurn = true; break;
        // Rivals may battle first, then Breaking Worlds (campaign/planetbreaker.js)
        case "fate:break": startBreakWorld(player, system); break;
        case "fate:resettle": applyResettle(player, system); break;
        case "fate:spawn": applySpawn(player, system); break;
        // Blight Fury and Blight Reapers (campaign/blightcards.js)
        case "fate:anger": startBotAnger(player); break;
        case "fate:harvest": applyHarvest(player, system); break;
        case "fate:seed": returnSeedAgents(player, where.agents); placeDamagedBlight(system); break;
        case "fate:revolt": {
            players.filter(other => other !== player && !isArmisticeBlocked(player.number, other.number)).forEach(other => { const ships = getShips(system, other.number); if (ships.damaged > 0) { setShips(system, other.number, ships.fresh, 0); noteDestroyedShips(other.number, { before: ships, after: { fresh: ships.fresh, damaged: 0 } }); syncPanelFromBoard(other); } });
            const imperial = { ...getImperial(system) }; setImperial(system, imperial.fresh, 0);
            noteDestroyedShips("imperial", { before: imperial, after: { fresh: imperial.fresh, damaged: 0 } });
            applyCeasefireAfterBattle(system, player);
            break;
        }
        case "fate:banner": addToken(system, "banner", n); break;
        // Song of the Banner and Happy Hosts (campaign/hegemon.js). Call Spirits' resources are the offer's
        case "fate:spirits": break;
        case "fate:bodies": addShips(system, n, Math.min(where.count, getShipSupply(player))); break;
        case "fate:pacify": applyPacify(player); break;
        case "fate:pilgrims": {
            (where.steps || []).forEach(step => {
                const tokens = getTokens(step.from);
                const index = tokens.findIndex(token => token.kind == "pilgrim" && token.owner == n);
                if (index >= 0) { getTokens(step.to).push(tokens.splice(index, 1)[0]); }
            });
            break;
        }
        case "fate:portal": {
            const tokens = getTokens(system);
            const delivered = tokens.filter(token => token.kind == "pilgrim" && token.owner == n).length;
            getSystem(system).tokens = tokens.filter(token => !(token.kind == "pilgrim" && token.owner == n));
            const state = getCampaignPlayer(player);
            state.pilgrimsDelivered = (state.pilgrimsDelivered || 0) + delivered;
            // In the app's Court deck too, so it can be added to the Court (#291)
            addSeekThePortal();
            showMessageToast("Player " + n, delivered + " Pilgrim" + (delivered == 1 ? "" : "s") + " delivered through the Portal: " + state.pilgrimsDelivered + " on its card. Put a Seek the Portal on top of the Court deck.");
            break;
        }
        case "fate:clue":
            // The Pathfinder's Clue: placed by the app for a bot holder, or asked of a human one (campaign/fatehuman.js)
            applyBotClue(player, where);
            break;
        case "fate:awaken": {
            // The Caretaker's Golems leave the board for Golem Hearth, and are counted on its panel
            let taken = 0;
            (where.systems || []).forEach(id => { const tokens = getTokens(id); const left = tokens.filter(token => token.kind != "golem"); taken += tokens.length - left.length; getSystem(id).tokens = left; });
            // Golem Beacon: "Flip these Golems to Awake if you are winning a declared ambition"
            if (taken > 0) {
                const awake = typeof isWinningDeclaredAmbition == "function" && isWinningDeclaredAmbition(player);
                // Their types: told in the Awaken window (a human player) or on the panel (a bot)
                const types = (where.types || []).slice();
                for (let i = 0; i < taken; i++) { getGolems(player).push({ type: types.shift() || null, awake: awake, hearth: true }); }
                if (!player.isHuman) { showMessageToast("Player " + player.number + ": Awaken", "Which Golem" + (taken == 1 ? " is it" : "s are they") + "? Tap " + (taken == 1 ? "it" : "them") + " on its panel: their Awake side shows which."); }
                getCampaignPlayer(player).golems = getGolems(player).length;
                getCampaignPlayer(player).golemsSeen = getCampaignPlayer(player).golems;
                showCampaignPanel(player);
            }
            break;
        }
        case "fate:witness": {
            const tokens = getTokens(system);
            const index = tokens.findIndex(token => token.kind == "witness" && token.owner == n);
            if (index >= 0) { tokens.splice(index, 1); }
            break;
        }
        default: break;
    }
    syncPanelFromBoard(player);
}

function removeToken(id, kind) {
    const tokens = getTokens(id);
    const index = tokens.findIndex(token => token.kind == kind);
    if (index >= 0) { tokens.splice(index, 1); }
}

// A bot's ships in its Fate's setup (#85 stage 7d part 2b): making up its Loyal ships on the map,
// scrapping some, or the Pirate's ship on each gate. A human player does theirs on the table
// makeUp: Loyal ships on the map it makes up to (besides its Flagship); scrapBefore/After: ships scrapped;
// covers: the sentence of its setup this does (setup.js getPlayerSetupRows, #304)
// onePerSystem: at most 1 added to each system, Blight systems first (the Blight Speaker, confirmed by the user)
const fateShipSetups = {
    10: { act: 2, makeUp: 6, scrapAfter: 4, covers: "Make up 6" },
    13: { act: 2, scrapBefore: 2, makeUp: 8, onePerSystem: true, covers: "Scrap 2 Loyal ships" },
    14: { act: 2, makeUp: 8, covers: "Make up 8" },
    15: { act: 2, makeUp: 8, covers: "Make up 8" },
    16: { act: 2, makeUp: 8, covers: "Make up 8" },
    12: { act: 2, gateShips: true, covers: "Place 1 ship" }
};

function getMakeUpPlaces(player, setup) {
    // Where its ships go, the best first. Most Fates: systems with its Loyal pieces, its buildings first,
    // then where it has most ships. 1 per system: any system, Blight systems first, then systems with its
    // pieces, then the rest
    const n = player.number;
    const shipsOn = id => getShips(id, n).fresh + getShips(id, n).damaged;
    const byPieces = (a, b) => getBuildings(b, n).length - getBuildings(a, n).length || shipsOn(b) - shipsOn(a);
    if (!setup.onePerSystem) { return getSystemIds().filter(id => hasLoyalPiece(id, n)).sort(byPieces); }
    return getSystemIds()
        .sort((a, b) => hasBlight(b) - hasBlight(a) || hasLoyalPiece(b, n) - hasLoyalPiece(a, n) || byPieces(a, b));
}

function applyBotFateShips(player, act) {
    // Returns what to do on the table, or null if nothing
    const setup = fateShipSetups[getFateNumber(player)];
    if (setup == null || setup.act != act || player.isHuman) { return null; }
    const n = player.number;
    const lines = [];
    const shipsOn = id => getShips(id, n).fresh + getShips(id, n).damaged;
    const listPlaces = counts => Object.entries(counts).map(([id, count]) => count + " at " + getSystemChip(id)).join(", ");
    const scrap = count => {
        // Where they matter least: no buildings of its own, fewest ships, damaged ones first
        let scrapped = 0;
        const from = {};
        while (scrapped < count) {
            const id = getSystemIds().filter(other => shipsOn(other) > 0).sort((a, b) => getBuildings(a, n).length - getBuildings(b, n).length || shipsOn(a) - shipsOn(b))[0];
            if (id == null) { break; }
            removeShips(id, n, 1, getShips(id, n).damaged > 0);
            from[id] = (from[id] || 0) + 1;
            scrapped++;
        }
        player.scrappedShips = (player.scrappedShips || 0) + scrapped;
        if (scrapped > 0) { lines.push("scrap <b>" + scrapped + " ship" + (scrapped == 1 ? "" : "s") + "</b> (damaged first): " + listPlaces(from)); }
    };
    if (setup.scrapBefore) { scrap(setup.scrapBefore); }
    if (setup.makeUp) {
        const places = getMakeUpPlaces(player, setup);
        const added = {};
        let index = 0;
        // 1 per system: once round the places at most
        while (getBoardShips(n) < setup.makeUp && getShipSupply(player) > 0 && places.length > 0 && !(setup.onePerSystem && index >= places.length)) {
            const id = places[index % places.length];
            addShips(id, n, 1);
            added[id] = (added[id] || 0) + 1;
            index++;
        }
        if (Object.keys(added).length > 0) { lines.push("make up its ships to <b>" + setup.makeUp + "</b>: " + listPlaces(added)); }
    }
    if (setup.scrapAfter) { scrap(setup.scrapAfter); }
    if (setup.gateShips) {
        // The Pirate: 1 ship on the gate of each cluster with no Loyal ships
        const gates = getClustersInPlay().filter(cluster => !getSystemIds().some(id => getCluster(id) == cluster && getShips(id, n).fresh + getShips(id, n).damaged > 0)).map(cluster => cluster + "g").filter(id => getSystem(id) != null);
        gates.forEach(id => { if (getShipSupply(player) > 0) { addShips(id, n, 1); } });
        if (gates.length > 0) { lines.push("put <b>1 ship</b> at " + (gates.length > 1 ? "each of " : "") + gates.map(getSystemChip).join(" ")); }
    }
    syncPanelFromBoard(player);
    return lines.length > 0 ? capitalise(lines.join(", then ")) : null;
}

// The Peacekeeper's Ceasefires (Act III): to harm anything in a cluster at Peace, other than Loyal
// pieces and Blight, spend 1 Weapon and flip it to War

function isPeaceCluster(cluster) {
    return (board.clusterTokens[cluster] || []).some(token => token.kind == "ceasefire" && token.side == 1);
}

function isCeasefireBlocked(id, attackerNumber) {
    // At Peace, and no Weapon to spend
    const attacker = players.find(other => other.number == attackerNumber);
    // A bot weighing up having one, or none (peacekeeper.js)
    if (peaceView != null && peaceView.number == attackerNumber) { return isPeaceCluster(getCluster(id)) && !peaceView.armed; }
    return isPeaceCluster(getCluster(id)) && (attacker == null || getSpendable(attacker, "weapons") == 0);
}

function applyCeasefireAfterBattle(system, attacker) {
    // A battle in a cluster at Peace spent a Weapon and flipped it to War
    const cluster = getCluster(system);
    if (!isPeaceCluster(cluster)) { return; }
    board.clusterTokens[cluster].forEach(token => { if (token.kind == "ceasefire") { token.side = 0; } });
    if (getSpendable(attacker, "weapons") > 0) { setPlayerResource(attacker, "weapons", attacker.weaponsValue - 1); }
    showMessageToast("Ceasefire", "Cluster " + cluster + " flipped to War: Player " + attacker.number + " spent 1 Weapon to do harm there. Already on the app's board and panel.");
}

// The Planet Breaker's Hammer Fragments, at the start of Act II: one on each planet of a rolled symbol

function placeHammerFragments(player) {
    campaign.setupRolls = campaign.setupRolls || {};
    if (campaign.setupRolls.fragmentSymbol == null) { campaign.setupRolls.fragmentSymbol = rollPlanetSymbol(); }
    const symbol = campaign.setupRolls.fragmentSymbol;
    const planets = getSystemIds().filter(id => isPlanet(id) && id.endsWith(planetSymbolLetters[symbol]));
    planets.forEach(id => addToken(id, "hammerFragment", null, 0));
    return "rolled " + planetSymbols[symbol] + ": put a <b>Hammer Fragment</b> at " + planets.map(getSystemChip).join(" ");
}
