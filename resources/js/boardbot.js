// The bots and the board (#160): what's in each system answers most of the questions a bot used to
// ask: its biggest fleet, whether there's an empty slot, and whether it can tax, raid or battle, now
// or after one Move. The rest (its agents, the Court) are still asked (board.js).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function getRivalNumbers(player) {
    return players.filter(other => other !== player).map(other => other.number);
}

function getRivalShipCount(id, playerNumber) {
    // Every ship of its Rivals there, fresh and damaged
    return Object.entries(getSystem(id).ships).filter(([number]) => Number(number) != playerNumber).reduce((total, [, ships]) => total + ships.fresh + ships.damaged, 0);
}

function hasRivalPieces(id, player) {
    // In a campaign, Blight, and the Empire's ships for an Outlaw, are something to battle too (#85)
    return hasRivalPlayerPieces(id, player) || hasBlight(id);
}

function hasRivalPlayerPieces(id, player) {
    // Other players' ships and buildings (Free ones too), and the Empire's ships for an Outlaw. Not
    // Blight: a planet with Blight is open space to build on (#259, the user)
    return getRivalShipCount(id, player.number) > 0 || getBuildings(id).some(building => building.owner != player.number)
        || (isOutlawNumber(player.number) && hasImperialShips(id))
        // A campaign's Flagship is a ship too
        || players.some(other => other !== player && hasFlagshipAt(id, other.number));
}

// A campaign's Flagships in battles (campaign rulebook pp.23-25). Without one, these change nothing

function getFlagshipDiceAt(player, id) {
    // The dice its Flagship adds attacking here: 1 for each fresh starport on its board
    return player != null && player.flagship != null && typeof getFlagshipFreshStarports == "function" && hasFlagshipAt(id, player.number) ? getFlagshipFreshStarports(player) : 0;
}

function getFlagshipInterceptsAt(player, id) {
    // The hits its Flagship deals on an intercept, defending here: only with a Defense Array
    return getFlagshipDiceAt(player, id) > 0 && player.flagship.slots.defense.upgrade != null ? getFlagshipDiceAt(player, id) : 0;
}

function getAttackSystems(player) {
    // Where it can attack from: systems with its ships, or its Flagship alone with dice to roll
    return getSystemIds().filter(id => { const ships = getShips(id, player.number); return ships.fresh + ships.damaged + getFlagshipDiceAt(player, id) > 0; });
}

function hasTargetsIn(id, rival) {
    // Something of this Rival's to battle here: ships, buildings, or their Flagship's Upgrades and Armor
    // Or a campaign's Banner or Bunker (campaign/hegemon.js)
    return hasShipsOrBuildings(id, rival.number) || isFlagshipTarget(id, rival) || runCampaignHook("tokenTargets", id, rival) === true;
}

// The campaign's own targets on the board (#85 stage 7b): the Free States, the Blight and the Empire

function isSpecialTargetIn(id, option) {
    if (option.kind == "free") { return getBuildings(id, freeOwner).some(building => option.resource == null || getPlanetResource(id) == option.resource); }
    if (option.kind == "blight") { return hasBlight(id); }
    if (option.reason == "freeCity" && typeof isHeldFreeCity == "function") { return isHeldFreeCity(id); }
    return hasImperialShips(id);
}

function getSpecialTargetNeeded(id, option, player) {
    // Fresh ships it wants there: enough for the Blight's toughness, more than the Imperial ships.
    // Only damaged Blight needs fewer (the user, 2026-11-27)
    if (option.kind == "blight") { const blight = getBlight(id), easier = runCampaignHook("blightFleetNeeded", player, blight); if (easier != null) { return easier; } return blight.fresh > 0 ? blightFleet : Math.min(blight.damaged + 1, blightFleet); }
    if (option.kind == "empire") { return getImperial(id).fresh + 1; }
    return 1;
}

function getFreeBuildingsInOrder(id) {
    // The Free buildings here in the order hits take them: damaged first, then a starport before a city,
    // as only the city Provokes Outrage
    return getBuildings(id, freeOwner).sort((a, b) => b.damaged - a.damaged || Number(a.kind == "city") - Number(b.kind == "city"));
}

function getFreeTargetValue(player, id) {
    // What destroying a Free building here is worth to it: a starport if there is one, as it Provokes no
    // Outrage; otherwise the city, less what its Outrage would cost (battle.js getBuildingValue)
    const defender = getSpecialDefender("free");
    if (getBuildings(id, freeOwner, "starport").length > 0) { return getBuildingValue(player, defender, "starport").value; }
    return Math.min(...getCityTypes(id).map(resource => getBuildingValue(player, defender, resource).value));
}

function isFreeTargetWorthIt(player, id, option) {
    // A raid's resource can be worth the Outrage; a Trophy alone often isn't. A fresh city takes 2 hits, so a
    // raid with 1 die can't destroy it
    if (option.resource != null && getBuildings(id, freeOwner).every(building => !building.damaged)) { return true; }
    const raid = option.resource != null ? defaultBotPersonality.raidWeight * raidNeedFactor[Math.max(getResourceNeed(player, option.resource), 1)] : 0;
    return getFreeTargetValue(player, id) + raid >= 0;
}

function findSpecialTargetSystem(player, option) {
    // Where its fresh ships already are with enough, or one Move away (with a card or a Fuel that
    // can Move), or null: the board answers "Is it in reach?"
    // Blight on its own buildings first: it hits the ships guarding them, and destroys them if none are left
    const own = id => option.kind == "blight" && getBuildings(id, player.number).length > 0 ? 1 : 0;
    // Clearing the Blight to build there: a planet, as no one builds in a gate (#256)
    // A planet with room to build (#259)
    // Blight threatening its buildings: only where its own buildings are, never a Rival's city (#295)
    const isTarget = id => isSpecialTargetIn(id, option) && !(option.kind == "blight" && option.reason == "clear" && (isGate(id) || getEmptySlotCount(id) == 0))
        && !(option.kind == "blight" && option.reason == "threat" && own(id) == 0)
        && !(option.kind == "free" && !isFreeTargetWorthIt(player, id, option))
        && !isPeaceBlocked(id, player.number, option.kind);
    // Imperial Officers: the Imperial ships there attack the Blight or the Free States with it, even
    // alone; never the Empire (#296)
    const fresh = id => getShips(id, player.number).fresh + (option.kind != "empire" ? getOfficersImperial(player, id, true) : 0);
    const here = getSystemIds().filter(id => isTarget(id) && fresh(id) >= getSpecialTargetNeeded(id, option, player))
        .sort((a, b) => own(b) - own(a) || (option.kind == "free" ? getFreeTargetValue(player, b) - getFreeTargetValue(player, a) : 0) || fresh(b) - fresh(a))[0];
    if (here != null) { return here; }
    const canMoveFirst = getBotPlay(player) != null ? canBotTakeAction(player, "move")
        : getFleetMove(player) != null || getBotCards(player).some(card => card.actions.includes("move"));
    return canMoveFirst ? (getReachableTargets(player, isTarget, id => getSpecialTargetNeeded(id, option, player))[0] || null) : null;
}

function getSpecialTargetSystem(player) {
    const target = player.campaignTarget;
    return target != null && target.system != null ? target.system : null;
}

// Ships that have already moved this turn's plan, for something other than a Battle: { system: count }.
// They stay where they went (#259, the user: "the bot probably shouldn't plan to move the same set
// of ships multiple times unless it's looking to move and battle and move and battle")
let movedThisPlan = {};

function getMovableFresh(player, id) {
    // Its fresh ships here that may still move this turn
    return Math.max(getShips(id, player.number).fresh - (movedThisPlan[id] || 0), 0);
}

function noteMovedThisPlan(where) {
    // Ships that went somewhere to battle may go on; any others stay. Each journey once: a second Move
    // the same way would only have needed the first to take more ships
    // Blight moved on its own (campaign/blightcards.js): no ships to keep where they are
    if (where == null || where.to == null || isBlightOnlyMove(where)) { return; }
    if (where.from != null) { movedThisPlan.journeys = (movedThisPlan.journeys || []).concat(where.from + ">" + where.to); }
    // On the way somewhere to battle: they don't settle where they stop (isSettledSpot)
    // Nor on the way to a place its Fate wants, further away
    if (/battle/i.test(where.why || "") || where.goal != null) { movedThisPlan.passing = (movedThisPlan.passing || []).concat(where.to); return; }
    movedThisPlan[where.to] = (movedThisPlan[where.to] || 0) + (where.count || 0);
}

function isBlightOnlyMove(where) {
    return where != null && where.blight != null && !(where.count > 0) && !(where.damaged > 0);
}

function isJourneyMade(from, to) {
    // Nor the other way: one ship there and another back changes nothing
    return (movedThisPlan.journeys || []).some(journey => journey == from + ">" + to || journey == to + ">" + from);
}

// Fleet intents (#287): why its ships went where they are, kept across turns, so a Move next turn
// doesn't undo one this turn for a different reason that's no better (the user's save: 1a → 1c to
// defend its city, 2c → 2 Gate for its Fate, then back again the next turn, three times). Ships stay
// while their reason holds, unless a stronger reason needs them; going back where they came from
// needs something on the board to have changed. Kept on the player, so in the save: [{ from, to,
// count, kind, gapFrom, round, act }]. Only for its last round or two, and only a bot's own Moves
const moveKindRanks = { battle: 5, defend: 5, gate: 4, shelter: 4, fate: 3, tax: 3, build: 3, hunt: 3, guard: 2, approach: 2, expand: 0, other: 0 };

function getMoveKind(why) {
    const text = why || "";
    if (/^on its way to battle/i.test(text)) { return "approach"; }
    if (/battle/i.test(text)) { return "battle"; }
    if (/defend/i.test(text)) { return "defend"; }
    if (/shelter/i.test(text)) { return "shelter"; }
    if (/^to hold/i.test(text)) { return "gate"; }
    if (/for its Fate/i.test(text)) { return "fate"; }
    if (/Rival's city/i.test(text)) { return "tax"; }
    if (/guard its city/i.test(text)) { return "guard"; }
    if (/heading out/i.test(text)) { return "expand"; }
    if (/build|out to open space/i.test(text)) { return "build"; }
    return "other";
}

function getCurrentActNumber() {
    return typeof campaign != "undefined" && campaign != null && campaignMode ? (campaign.act || 1) : 0;
}

function getCityThreat(player, id) {
    // The most fresh ships one Rival could bring to its city here this turn, if they could battle it
    // there (#259: the Truce Law, and Imperial ships defending a Regent against an Outlaw)
    return Math.max(0, ...getRivalNumbers(player).filter(number => canBattleIn(id, number, player.number)).flatMap(number => getSystemsWithShips(number)
        .filter(from => from == id || canMove(from, id, number)).map(from => getShips(from, number).fresh)));
}

function getCityAttacker(player, id) {
    // The Rival behind that threat: { number, count }, or null if none could battle it there
    const list = getRivalNumbers(player).filter(number => canBattleIn(id, number, player.number)).map(number => ({ number: number, count: Math.max(0, ...getSystemsWithShips(number)
        .filter(from => from == id || canMove(from, id, number)).map(from => getShips(from, number).fresh)) }));
    return list.filter(item => item.count > 0).sort((a, b) => b.count - a.count)[0] || null;
}

function getUnguardedCity(player, ok = () => true) {
    // A city of its own with no fresh ships, that a Rival could attack this turn (#307: not one no
    // Rival can reach, or that the Truce Law shields), and it could send a ship to: the one worth most
    return getBoardCities(player.number).map(city => city.system).filter(id => ok(id) && getShips(id, player.number).fresh == 0 && getCityThreat(player, id) > 0 && getMoveSources(player, id).length > 0)
        .sort((a, b) => getCityWorth(player, b) - getCityWorth(player, a))[0] || null;
}

function getGuardWhy(player, id) {
    // Who could attack it, and why the Truce Law doesn't stop them (#307, the user)
    const by = getCityAttacker(player, id);
    if (by == null) { return "to guard its city"; }
    const imperial = getSystem(id).imperial != null ? getImperial(id) : { fresh: 0, damaged: 0 };
    const truce = campaignMode && isRegentNumber(player.number) && isRegentNumber(by.number) && imperial.fresh + imperial.damaged == 0;
    return "to guard its city: Player " + by.number + " could attack it with " + by.count + " ship" + (by.count == 1 ? "" : "s") + (truce ? ", as no Imperial ships are there to keep the truce" : "");
}

function getCityThreatAlone(player, id) {
    // The same with no Imperial ships there
    if (!campaignMode || !hasImperialShips(id)) { return getCityThreat(player, id); }
    return withBoardCopy(() => { setImperial(id, 0, 0); return getCityThreat(player, id); });
}

function getCityDefence(player, id) {
    return getShips(id, player.number).fresh + (campaignMode && isRegentNumber(player.number) && getSystem(id).imperial != null ? getImperial(id).fresh : 0);
}

function getCityGap(player, id) {
    // How many fresh ships short it is of holding its city here (0 or less: it holds it)
    if (getBuildings(id, player.number, "city").length == 0) { return 0; }
    return getCityThreat(player, id) - getCityDefence(player, id);
}

function noteFleetIntent(player, where) {
    // A bot's Move carried out on the real board: why the ships went, and how exposed it left where
    // they came from (a reason to go back must be new: a bigger gap there than when they left)
    if (player.isHuman || where == null || where.from == null || where.to == null || isBlightOnlyMove(where)) { return; }
    const act = getCurrentActNumber();
    const kept = (player.fleetIntents || []).filter(intent => intent.act == act && intent.round >= roundNumber - 1)
        // Those that moved on no longer count there; any left behind still do
        .map(intent => intent.to != where.from ? intent : { ...intent, count: Math.min(intent.count, getShips(where.from, player.number).fresh) })
        .filter(intent => intent.to != where.from || intent.count > 0);
    kept.push({ from: where.from, to: where.to, count: where.count || 0, kind: where.hunt ? "hunt" : getMoveKind(where.why), gapFrom: getCityGap(player, where.from), round: roundNumber, act: act, ...(where.goal != null ? { goal: where.goal } : {}) });
    player.fleetIntents = kept;
}

function isFleetIntentLive(player, intent) {
    // Its reason still holds: not done, not gone, its ships still there
    if (intent.act != getCurrentActNumber() || intent.round < roundNumber - 1) { return false; }
    const id = intent.to;
    if (getShips(id, player.number).fresh == 0) { return false; }
    switch (intent.kind) {
        // Nothing left there to battle: it may move on
        case "battle": return hasRivalPieces(id, player);
        // While there's a Rival it's after: it carries on next turn
        case "approach": return getHuntedRivals(player).length > 0;
        case "hunt": return getPrey(player).length > 0;
        // The threat there without the Imperial ships it brought: they'd leave with it
        case "defend": return getBuildings(id, player.number, "city").length > 0 && getCityThreatAlone(player, id) > 0;
        case "guard": return getBuildings(id, player.number, "city").length > 0;
        case "gate": return getGateHoldValue(player, id).count > 0 || getHomeGate(player) == id;
        case "shelter": return hasImperialShips(id);
        case "fate": { const fate = typeof getFateMoveTarget == "function" ? getFateMoveTarget(player) : null; return fate != null && (fate.test(intent.goal || id) || (fate.hold != null && fate.hold(id) > 0)); }
        case "tax": return getBuildings(id, null, "city").some(city => city.owner != player.number);
        case "build": return getBuildings(id, player.number).length == 0 && getEmptySlotCount(id) > 0;
        default: return false;
    }
}

function getHeldFresh(player, from, kind, to) {
    // Its fresh ships here that stay for the reason they came, for a Move of this kind to to: a reason
    // at least as strong may take them, but never back where they came from unless it's a defence of
    // a city more exposed than when they left
    const held = (player.fleetIntents || []).filter(intent => intent.to == from && isFleetIntentLive(player, intent)).filter(intent => {
        if (to == intent.from) { return !(kind == "defend" && getCityGap(player, to) > (intent.gapFrom || 0)); }
        return (moveKindRanks[kind] || 0) < (moveKindRanks[intent.kind] || 0);
    }).reduce((total, intent) => total + intent.count, 0);
    return Math.min(held, getShips(from, player.number).fresh);
}

function getFateHoldCount(player, from, fate = undefined) {
    // Its fresh ships that stay to keep control of a place its campaign Fate counts (campaign/fateboard.js)
    if (!campaignMode || typeof getFateMoveTarget != "function") { return 0; }
    const target = fate !== undefined ? fate : getFateMoveTarget(player);
    return target == null || target.hold == null ? 0 : Math.min(target.hold(from), getShips(from, player.number).fresh);
}

function isFleetReturn(player, from, to) {
    // Ships here that came from to, for a reason that still holds: going straight back undoes it
    return (player.fleetIntents || []).some(intent => intent.to == from && intent.from == to && isFleetIntentLive(player, intent));
}

function getUncoveredWorth(player, from, to, count, damaged = 0, why = "") {
    // What leaving with these ships would expose: the worth of its best city (getCityWorth) that it
    // holds now and wouldn't after they've gone (#287: 2c → 2 Gate for its Fate left 2c to a Rival
    // fleet, and the next turn it came back to defend it). 0 if nothing
    if (count + damaged == 0) { return 0; }
    const cities = getBoardCities(player.number).map(city => city.system);
    if (cities.length == 0) { return 0; }
    const before = {};
    cities.forEach(id => { before[id] = getCityGap(player, id); });
    // The Imperial ships it takes with it leave the city too: their protection goes with them (1a and 1c,
    // back and forth every turn, #287)
    const escort = getImperialEscort(player, { from: from, to: to, count: count, damaged: damaged, why: why });
    return withBoardCopy(() => {
        moveShips(from, to, player.number, count, Math.min(damaged, getShips(from, player.number).damaged));
        if (escort != null) { moveImperial(from, to, escort.fresh, escort.damaged); }
        return Math.max(0, ...cities.filter(id => before[id] <= 0 && getCityGap(player, id) > 0).map(id => getCityWorth(player, id)));
    });
}

function getMoveSources(player, to) {
    // Systems with its fresh ships that can reach to with one Move, most ships first
    return getSystemsWithShips(player.number).filter(from => from != to && getMovableFresh(player, from) > 0 && canMove(from, to, player.number))
        .sort((a, b) => getMovableFresh(player, b) - getMovableFresh(player, a));
}

// A Rival its ships can't reach this turn is a poor battle target, and one with a building it can
// reach that no ships guard is a good one (turnplan.js getBattleTarget)
const unreachableTargetPenalty = -100;
const exposedBuildingBonus = 2;
// A battle system where raid dice work, when the Rival holds what it's chasing (#228)
const raidSystemBonus = 3;
// A Rival's city it can destroy for little Outrage, holding the Loyal card of that type (#208)
const loyalCityBonus = 1.5;

function getExposedBuildings(player, rival) {
    // The Rival's buildings with none of their ships, in systems its ships are in or can reach
    // In a campaign, not where it can't battle them (the Truce Law), nor a Regent's with Imperial ships
    // there against an Outlaw: they defend it (the user, 2026-11-27)
    const guarded = id => campaignMode && getSystem(id).imperial != null && hasImperialShips(id) && isOutlawNumber(player.number) && isRegentNumber(rival.number);
    // A Flagship on its own too, unless it intercepts (a Defense Array)
    return getSystemIds().filter(id => hasTargetsIn(id, rival) && getShips(id, rival.number).fresh + getShips(id, rival.number).damaged == 0 && getFlagshipInterceptsAt(rival, id) == 0
        && canBattleIn(id, player.number, rival.number) && !guarded(id)
        && (getShips(id, player.number).fresh > 0 || getFlagshipDiceAt(player, id) > 0 || getOfficersImperial(player, id, true) > 0 || getMoveSources(player, id).length > 0));
}

// Battles worth fighting (#198): one die per attacking ship, fresh or damaged (rulebook p.14)
const poorOddsPenalty = -6;

function getOfficersImperial(player, id, freshOnly = false) {
    // Imperial Officers (campaign/fatebots.js): its holder attacks with all the Imperial ships there,
    // with or without its own ships (the Presence and Movement Laws don't apply, #296). 0 otherwise
    if (!campaignMode || player == null || typeof player.number != "number" || !hasImperialOfficers(player.number) || getSystem(id).imperial == null) { return 0; }
    const imperial = getImperial(id);
    return imperial.fresh + (freshOnly ? 0 : imperial.damaged);
}

function getBattleOdds(player, rival, id, extra = 0) {
    // { mine, theirs, theirFresh }: its ships there (plus extra moving in) against the Rival's
    const ships = getShips(id, player.number), theirs = getShips(id, rival.number);
    // A Flagship of its own there adds dice, and one of theirs with a Defense Array hits back
    const intercepts = getFlagshipInterceptsAt(rival, id);
    const odds = { mine: ships.fresh + ships.damaged + getFlagshipDiceAt(player, id) + extra, theirs: theirs.fresh + theirs.damaged + intercepts, theirFresh: theirs.fresh + intercepts };
    // In a campaign, Imperial ships there take a side (the user, 2026-11-27): they defend a Regent
    // against an Outlaw, and join a Regent's attack on an Outlaw, 1 for each of its own ships. All
    // of them with Imperial Officers (#296)
    if (campaignMode && typeof rival.number == "number" && getSystem(id).imperial != null) {
        const imperial = getImperial(id);
        if (isOutlawNumber(player.number) && isRegentNumber(rival.number)) { odds.theirs += imperial.fresh + imperial.damaged; odds.theirFresh += imperial.fresh; }
        else if (canCommandEmpire(player.number) && isOutlawNumber(rival.number)) { odds.mine += hasImperialOfficers(player.number) ? getOfficersImperial(player, id) : Math.min(imperial.fresh, odds.mine); }
    }
    odds.player = player;
    odds.rival = rival;
    odds.system = id;
    return odds;
}

// (No "early in the campaign" rule any more, #259: bots spread out and clear Blight because the
// board leaves them nowhere else to build, battle or tax: getExpansionMove, hasBlightOnBuildSpot)

function getBlightOnBuildings(player) {
    // Systems with its buildings and Blight: the Blight hits the ships guarding them in each Crisis, and
    // destroys the buildings at the Intermission if no ships are left
    return getSystemIds().filter(id => hasBlight(id) && getBuildings(id, player.number).length > 0);
}

function getUsefulRivalBattle(player) {
    // In a campaign, a battle with a Rival needs a reason, not just a fleet to do it with (the user,
    // 2026-11-27): chasing Warlord or Tyrant, raiding what it's chasing, slowing the leader, a building
    // with no ships guarding it (nor Imperial ships, against an Outlaw), a city it can destroy cheaply
    // (a Loyal card), or its Fate. { rival, reason } or null. Only where it can win (#198)
    const chasing = ambition => declaredAmbitions.includes(ambition) && isChasingAmbition(player, ambition);
    const chased = preludeResources.filter(resource => getResourceNeed(player, resource) == 2);
    const leader = getLeader(player);
    const steer = runCampaignHook("planSteer", player, "battle");
    const prey = getPrey(player);
    for (const rival of players.filter(other => other !== player && hasFavourableBattle(player, other)).sort((a, b) => Number(prey.some(item => item.rival === b)) - Number(prey.some(item => item.rival === a)))) {
        if (chasing("warlord")) { return { rival: rival, reason: "chasing Warlord" }; }
        if (chasing("tyrant")) { return { rival: rival, reason: "chasing Tyrant" }; }
        // Only where raid dice work (#228)
        const held = canRaidSomewhere(player, rival) ? chased.find(resource => rival[resource + "Value"] + getStealableIconCount(rival, resource) > 0) : null;
        const special = runCampaignHook("battleReason", player, rival);
        if (special != null) { return { rival: rival, reason: special }; }
        if (held != null) { return { rival: rival, reason: "Player " + rival.number + " holds " + preludeResourceNames[held] + ", which it's chasing" }; }
        if (rival === leader) { return { rival: rival, reason: "to slow the leader, Player " + rival.number }; }
        const exposed = getExposedBuildings(player, rival);
        if (exposed.length > 0) { return { rival: rival, reason: "Player " + rival.number + "'s " + (exposed.some(id => getBuildings(id, rival.number).length > 0) ? "building" : "Flagship") + " in reach has no ships guarding it" }; }
        if (getLoyalCities(player, rival).length > 0) { return { rival: rival, reason: "Player " + rival.number + "'s city it can destroy for little Outrage" }; }
        // (plan: it's only about one battle, which battleReason gives)
        if (steer != null && (steer.add || 0) > 0 && !steer.plan) { return { rival: rival, reason: steer.reason || "for its Fate" }; }
        const hunted = prey.find(item => item.rival === rival);
        if (hunted != null) { return { rival: rival, reason: "Player " + rival.number + " is " + hunted.reason }; }
    }
    return null;
}

function canRaidIn(id, rival, attacker = null) {
    // Raid dice need a building of theirs in the battle system, unless they have none on the board
    // (rulebook p.14; #228)
    if (rival == null || typeof rival.number != "number") { return false; }
    // A Flagship's owner (campaign rulebook p.24): its buildings or its Flagship there, and none
    // where its Flagship has a Tractor Beam (p.25)
    if (typeof hasFlagship == "function" && hasFlagship(rival)) {
        const flagshipHere = hasFlagshipAt(id, rival.number);
        if (flagshipHere && rival.flagship.slots.tractor.upgrade != null) { return false; }
        return getBuildings(id, rival.number).length > 0 || flagshipHere || canRaidShipsIn(id, rival, attacker);
    }
    return getBuildings(id, rival.number).length > 0 || getBoardBuildings(rival.number).length == 0 || canRaidShipsIn(id, rival, attacker);
}

function canRaidShipsIn(id, rival, attacker) {
    // A campaign's Pirate Fleet: raid dice with no buildings there, from their ships (campaign/cardstores.js)
    const ships = getShips(id, rival.number);
    return attacker != null && ships.fresh + ships.damaged > 0 && runCampaignHook("raidsShips", attacker) === true
        && preludeResources.some(resource => rival[resource + "Value"] > 0) && !(rival.guildCards || []).includes(22);
}

function canRaidSomewhere(player, rival) {
    // A system it could battle them in this turn where raid dice work: its ships there, or able to move in
    if (rival == null || typeof rival.number != "number") { return false; }
    return getSystemIds().some(id => canRaidIn(id, rival, player)
        && hasTargetsIn(id, rival)
        && canBattleIn(id, player.number, rival.number)
        && (getShips(id, player.number).fresh > 0 || getFlagshipDiceAt(player, id) > 0 || getOfficersImperial(player, id, true) > 0 || getMoveSources(player, id).length > 0));
}

function getRaidSiteWorth(player, rival, id) {
    // How good a place this is for a Fate that raids (the Pirate): best at a starport or their Flagship, then
    // ships out in the open. A city on its own hardly: raid dice there risk destroying it
    if (runCampaignHook("raidFleet", player) == null || rival == null || !canRaidIn(id, rival, player)) { return 0; }
    const buildings = getBuildings(id, rival.number);
    if (buildings.some(building => building.kind == "starport") || (typeof hasFlagshipAt == "function" && hasFlagshipAt(id, rival.number))) { return raidSystemBonus; }
    return buildings.length == 0 ? raidSystemBonus / 2 : 0.5;
}

function getBestPrey(player, prey) {
    // For a Fate that raids, only the Rivals worth at least half as much to it as the best: a lone ship next
    // to a poor one doesn't keep its fleet from travelling to a rich one
    if (runCampaignHook("raidFleet", player) == null) { return prey; }
    const worth = item => runCampaignHook("huntWorth", player, item.rival) || 0, best = Math.max(0, ...prey.map(worth));
    return prey.filter(item => worth(item) * 2 >= best);
}

function wantsToRaid(player, rival) {
    // They hold what it's chasing
    return preludeResources.some(resource => getRaidNeed(player, rival, resource).need == 2 && rival[resource + "Value"] + getStealableIconCount(rival, resource) > 0);
}

function isFavourableBattle(odds) {
    // In a campaign, a bold or careful Fate sees the odds its own way (#299, campaignhooks.js)
    const own = runCampaignHook("goodOdds", odds);
    if (own !== undefined) { return own; }
    // As many ships as theirs, or all of theirs damaged: one hit each takes a Trophy
    return odds.mine > 0 && (odds.mine >= odds.theirs || odds.theirFresh == 0);
}

function isPeaceBlocked(id, attackerNumber, kind = null) {
    // A campaign's Ceasefires (campaign/fateboard.js): no harm at Peace without a Weapon to spend, but to the Blight
    return kind != "blight" && typeof isCeasefireBlocked == "function" && board.clusterTokens != null && isCeasefireBlocked(id, attackerNumber);
}

function canBattleIn(id, attackerNumber, defenderNumber) {
    // The campaign's Truce Law, and its Ceasefires (campaign/fateboard.js): at Peace only with a Weapon to spend
    if (typeof canHarmIn == "function" && !canHarmIn(id, attackerNumber, defenderNumber)) { return false; }
    return !isPeaceBlocked(id, attackerNumber);
}

function canFightNow(player, rival) {
    // It already shares a system with this Rival, and the odds there are good (#188)
    return getSystemIds().some(id => {
        const mine = getShips(id, player.number);
        // Imperial Officers: the Imperial ships there are enough (#296)
        if (mine.fresh + mine.damaged + getFlagshipDiceAt(player, id) + getOfficersImperial(player, id) == 0) { return false; }
        if (!hasTargetsIn(id, rival)) { return false; }
        if (!canBattleIn(id, player.number, rival.number)) { return false; }
        return isFavourableBattle(getBattleOdds(player, rival, id));
    });
}

// Battles more than one Move away (the user, 2026-12-16): Move, Move, Battle when it has the actions, or
// Moves that bring it closer, carrying on next turn. Ships can always Move into a system with Blight, but
// Blight or a Rival's gate ends a Catapult there, so the target beyond it is another Move away

// The most Moves ahead it looks for a Rival to go after with no battle this turn
const approachMoves = 5;
// A battle that takes more than one Move, against one it can have sooner
const farBattlePenalty = -1.5;

function getMovesBeforeBattle(player) {
    // The most Moves it could make this turn and still Battle: one action is the Battle
    const play = getBotPlay(player);
    if (play == null) {
        return Math.max(1, ...getBotCards(player).filter(card => card.actions.includes("move") && card.actions.includes("battle")).map(card => card.pips - 1));
    }
    const prelude = getBotPreludeSpent(player).filter(offer => offer.action == "move" && !offer.applied && (offer.where == null || /battle/.test(offer.where.why || ""))).length;
    return Math.max(1, (play.actions.includes("move") ? play.count - 1 : 0) + prelude);
}

function getFleetRoutes(player, most, countFrom, isGoal, ok = () => true) {
    // Where each of its fleets could be in up to this many Moves, where isGoal(id, count, from) holds:
    // [{ from, path, to, count, moves }], the fewest Moves and then the biggest fleet first
    const n = player.number, routes = [], reach = getRivalReach(player);
    getSystemsWithShips(n).filter(from => getMovableFresh(player, from) > 0 && !isSettledSpot(player, from)).forEach(from => {
        const count = countFrom(from);
        if (count <= 0) { return; }
        const seen = new Set([from]);
        let paths = [[from]];
        for (let moves = 1; moves <= most && paths.length > 0; moves++) {
            const next = [];
            paths.forEach(path => {
                // Stops where no bigger Rival fleet could reach it first
                getMoveDestinationsWithImperial(path[path.length - 1], n, count).filter(id => !seen.has(id) && ok(id))
                    .sort((a, b) => Number((reach[a] || 0) > count) - Number((reach[b] || 0) > count)).forEach(id => {
                        if (seen.has(id)) { return; }
                        seen.add(id);
                        next.push(path.concat(id));
                        if (isGoal(id, count, from)) { routes.push({ from: from, path: path.concat(id), to: id, count: count, moves: moves }); }
                    });
            });
            paths = next;
        }
    });
    return routes.sort((a, b) => a.moves - b.moves || b.count - a.count);
}

function getBattleRoute(player, rival, most, ok = () => true, countFrom = null) {
    // The quickest way to battle this Rival at good odds, not leaving a city to a Rival fleet it holds off
    // now: a route (getFleetRoutes), or null
    const count = countFrom || (from => Math.min(getMovableFresh(player, from), getShips(from, player.number).fresh - getHeldFresh(player, from, "battle", null)));
    const goal = (id, ships, from) => hasTargetsIn(id, rival) && canBattleIn(id, player.number, rival.number)
        && isFavourableBattle(getBattleOdds(player, rival, id, ships + getFlagshipDiceAt(player, from)));
    return getFleetRoutes(player, most, count, goal, ok).find(route => getUncoveredWorth(player, route.from, route.path[1], route.count) == 0) || null;
}

function getFirstRouteMove(player, rival, route, why = "") {
    // The first of its Moves there
    return { from: route.from, to: route.path[1], count: route.count,
        why: route.moves == 1 ? "to battle" : "on its way to battle Player " + rival.number + " at " + getSystemName(route.to) + why };
}

function getHuntedRivals(player) {
    // Rivals worth going after from further away: [{ rival, reason }]. An ambition it's chasing, a leader
    // close to winning, something to raid, or what its campaign Fate wants (the Admiral after Outlaws)
    const steer = runCampaignHook("planSteer", player, "battle");
    if (steer != null && steer.avoid) { return []; }
    const chasing = ambition => declaredAmbitions.includes(ambition) && isChasingAmbition(player, ambition);
    const leader = getLeader(player);
    return players.filter(other => other !== player).map(rival => {
        const held = preludeResources.find(resource => getRaidNeed(player, rival, resource).need == 2 && rival[resource + "Value"] + getStealableIconCount(rival, resource) > 0);
        const reason = runCampaignHook("hunts", player, rival) || (chasing("warlord") ? "chasing Warlord" : chasing("tyrant") ? "chasing Tyrant"
            : held != null && getSystemIds().some(id => hasTargetsIn(id, rival) && canRaidIn(id, rival, player)) ? "to raid their " + preludeResourceNames[held]
            : rival === leader && isLeaderNearTarget(leader) ? "to slow the leader" : steer != null && (steer.add || 0) > 0 && !steer.plan ? steer.reason || "for its Fate" : null);
        return { rival: rival, reason: reason };
    }).filter(item => item.reason != null);
}

function getPrey(player) {
    // Rivals its campaign Fate hunts before it builds or taxes (the Admiral and Outlaws; the user,
    // 2026-12-16): [{ rival, reason }], most often none
    if (runCampaignHook("huntsFirst", player) !== true) { return []; }
    return players.filter(other => other !== player).map(rival => ({ rival: rival, reason: runCampaignHook("hunts", player, rival) })).filter(item => item.reason != null);
}

function canBattlePrey(player) {
    // One of them it could battle this turn at good odds
    return getPrey(player).some(item => hasFavourableBattle(player, item.rival));
}

function getGatherMove(player, ok, canTake, prey) {
    // A Fate that raids in strength (the Pirate): its other groups of ships, up to 3 Moves away, to its
    // biggest, until that has enough to raid with. null once it has, or with nothing to bring
    const wanted = runCampaignHook("raidFleet", player);
    if (wanted == null || prey.length == 0) { return null; }
    const n = player.number;
    const strength = id => getShips(id, n).fresh + getFlagshipDiceAt(player, id);
    const places = getSystemIds().filter(id => prey.some(item => hasTargetsIn(id, item.rival) && canBattleIn(id, n, item.rival.number)));
    if (places.length == 0) { return null; }
    const far = id => Math.min(...places.map(place => getSystemDistance(id, place)));
    const main = getSystemsWithShips(n).filter(id => getShips(id, n).fresh > 0 && !isSettledSpot(player, id)).sort((a, b) => strength(b) - strength(a) || far(a) - far(b))[0];
    if (main == null || strength(main) >= wanted) { return null; }
    // Where they're already with a Rival they could rob, they do
    if (prey.some(item => canFightNow(player, item.rival))) { return null; }
    const count = from => from == main ? 0 : Math.min(canTake(from), getShips(from, n).fresh - getHeldFresh(player, from, "hunt", null));
    const route = getFleetRoutes(player, 3, count, id => id == main, ok)
        .filter(item => !isFleetReturn(player, item.from, item.path[1]) && !isJourneyMade(item.from, item.path[1]) && getUncoveredWorth(player, item.from, item.path[1], item.count) == 0)
        .sort((a, b) => a.moves - b.moves || b.count - a.count)[0];
    return route == null ? null : { from: route.from, to: route.path[1], count: route.count, hunt: true,
        why: "to gather its fleet at " + getSystemName(main) + ", to raid with more ships" };
}

function getJoinFleetMove(player, ok, canTake, prey) {
    // A Fate that hunts (getPrey): a ship on its own, with no building of its there, to a bigger group of
    // its ships one Move away, the one nearest the Rival worth most to it
    const n = player.number;
    const best = prey.slice().sort((a, b) => (runCampaignHook("huntWorth", player, b.rival) || 0) - (runCampaignHook("huntWorth", player, a.rival) || 0))[0];
    const places = getSystemIds().filter(id => hasTargetsIn(id, best.rival) && canBattleIn(id, n, best.rival.number));
    if (places.length == 0) { return null; }
    const far = id => Math.min(...places.map(place => getSystemDistance(id, place)));
    const options = getSystemsWithShips(n).filter(from => getShips(from, n).fresh == 1 && canTake(from) == 1 && getBuildings(from, n).length == 0 && !hasRivalPieces(from, player)
        && getHeldFresh(player, from, "hunt", null) == 0)
        .flatMap(from => getMoveDestinationsWithImperial(from, n).filter(to => ok(to) && getShips(to, n).fresh >= 2 && far(to) <= far(from) + 1 && !isFleetReturn(player, from, to) && !isJourneyMade(from, to))
            .map(to => ({ from: from, to: to })));
    const found = options.sort((a, b) => far(a.to) - far(b.to) || getShips(b.to, n).fresh - getShips(a.to, n).fresh)[0];
    return found == null ? null : { ...found, count: 1, hunt: true, why: "to join its fleet there, to go after Player " + best.rival.number + " together" };
}

function canMoveAndBattle(player, play) {
    // This turn's card, with its prelude, lets it Move in and then Battle
    const spent = getBotPreludeSpent(player);
    const battles = play.actions.includes("battle") || spent.some(offer => offer.converts || offer.action == "battle");
    return battles && play.count + spent.filter(offer => offer.action == "move" || offer.action == "battle").length >= 2;
}

function getApproachMove(player, ok, canTake, prey = null) {
    // Closer to a Rival it's after, for a battle next turn or later: until it's one Move away. null when
    // it already is, or with no fleet that could fight them. prey: only these (getPrey)
    const count = from => Math.min(canTake(from), getShips(from, player.number).fresh - getHeldFresh(player, from, prey != null ? "hunt" : "approach", null));
    const hunted = prey || getHuntedRivals(player);
    // In a campaign, a Rival worth more to its Fate may be further away (the Pirate)
    const worth = item => runCampaignHook("huntWorth", player, item.rival) || 0;
    if (hunted.length == 0 || hunted.some(item => canFightNow(player, item.rival))) { return null; }
    // One Move away, but this card can't Move and Battle too: a Fate that hunts Moves in now, when it can Battle later
    const play = getBotPlay(player);
    const moveIn = prey != null && play != null && !canMoveAndBattle(player, play) && (getBotCards(player).some(card => card.actions.includes("battle")) || getBotSpendable(player, "weapons") > 0);
    if (!moveIn && hunted.some(item => hasFavourableBattle(player, item.rival, true))) { return null; }
    const best = hunted.map(item => ({ ...item, route: getBattleRoute(player, item.rival, approachMoves, ok, count) })).filter(item => item.route != null && (moveIn || item.route.moves > 1)
        && !isFleetReturn(player, item.route.from, item.route.path[1]))
        .sort((a, b) => (a.route.moves - worth(a)) - (b.route.moves - worth(b)) || b.route.count - a.route.count)[0];
    if (best == null) { return null; }
    const first = getFirstRouteMove(player, best.rival, best.route, ", " + best.reason);
    if (best.route.moves == 1) { first.why = "into position to battle Player " + best.rival.number + " at " + getSystemName(best.route.to) + ", " + best.reason; }
    return prey != null ? { ...first, hunt: true } : first;
}

function getMovesToBattle(player, rival, most) {
    // How many Moves before it can battle this Rival at good odds, up to most, or null
    if (canFightNow(player, rival)) { return 0; }
    if (most >= 1 && hasFavourableBattle(player, rival, true)) { return 1; }
    const route = most >= 2 ? getBattleRoute(player, rival, most) : null;
    return route == null ? null : route.moves;
}

function hasFavourableBattle(player, rival, canMoveOverride = null) {
    // Somewhere it can battle this Rival at good odds: where its ships are, or with its biggest
    // fleet moved in first when it can Move (canMoveOverride: whether it can, if already known)
    const hasPieces = id => hasTargetsIn(id, rival)
        // The campaign's Truce Law, where that branch has it
        && canBattleIn(id, player.number, rival.number);
    const canMoveFirst = canMoveOverride != null ? canMoveOverride : getBotPlay(player) != null ? canBotTakeAction(player, "move")
        : getFleetMove(player) != null || getBotCards(player).some(card => card.actions.includes("move"));
    const near = getSystemIds().filter(hasPieces).some(id => {
        if (isFavourableBattle(getBattleOdds(player, rival, id))) { return getShips(id, player.number).fresh + getShips(id, player.number).damaged + getFlagshipDiceAt(player, id) + getOfficersImperial(player, id) > 0; }
        if (!canMoveFirst) { return false; }
        // A Regent's fleet brings Imperial ships against an Outlaw: 1 for each of its own (#259)
        const withImperial = from => { const own = getShips(from, player.number).fresh; const imperial = campaignMode && isRegentNumber(player.number) && isOutlawNumber(rival.number) && canTakeImperial(from, player.number) ? Math.min(getImperial(from).fresh, own) : 0; return own + imperial; };
        // Its Flagship goes with them, and its dice
        const fleet = Math.max(0, ...getMoveSources(player, id).map(from => withImperial(from) + getFlagshipDiceAt(player, from)));
        return fleet > 0 && isFavourableBattle(getBattleOdds(player, rival, id, fleet));
    });
    // Or with more Moves first, when it has the actions (canMoveOverride: one Move at most)
    if (near || canMoveOverride != null || !canMoveFirst) { return near; }
    const most = getMovesBeforeBattle(player);
    return most >= 2 && getBattleRoute(player, rival, most) != null;
}

function hasRepeatableBattle(player) {
    // A battle at good odds where the Rival has 2 or more pieces: attacking again can clear most or
    // all of them, so more than one Battle is worth planning (#200 phase 3, the user)
    return getSystemIds().some(id => players.some(rival => {
        if (rival === player) { return false; }
        if (!canBattleIn(id, player.number, rival.number)) { return false; }
        const odds = getBattleOdds(player, rival, id);
        return odds.mine > 0 && isFavourableBattle(odds) && odds.theirs + getBuildings(id, rival.number).length + (isFlagshipTarget(id, rival) ? getFlagshipPieces(rival).length : 0) >= 2;
    }));
}

function getBattleTargetBoardBonus(player, rival) {
    // Out of reach: the nearest, so it goes on towards the same one
    if (!canReachRival(player, rival)) { const route = getBattleRoute(player, rival, approachMoves); return unreachableTargetPenalty - (route != null ? route.moves : approachMoves + 1); }
    // Only at poor odds: much less worth it (#198)
    if (!hasFavourableBattle(player, rival)) { return poorOddsPenalty; }
    // More than one Move away: one it can battle sooner comes first
    if (!canFightNow(player, rival) && !hasFavourableBattle(player, rival, true)) { return farBattlePenalty; }
    return getExposedBuildings(player, rival).length > 0 ? exposedBuildingBonus : 0;
}

// Loyal Guild cards (#208): keeping the card and its Prelude action through Outrage makes
// destroying a Rival city of that type cheap

function getLoyalTypes(player) {
    return getPlayerGuildCards(player).filter(card => card.keepOnOutrage).map(card => card.resource);
}

function getLoyalCities(player, rival, fightNow = false) {
    // The Rival's cities of a type it holds a Loyal card for, where its fresh ships are (or can reach)
    const types = getLoyalTypes(player);
    if (types.length == 0 || !canRansackAgainst(rival)) { return []; }
    return getBoardCities(rival.number).filter(city => getCityTypes(city.system).some(resource => types.includes(resource))
        && (getShips(city.system, player.number).fresh > 0 || (!fightNow && getMoveSources(player, city.system).length > 0)));
}

function getLoyalCityBonus(player, rival) {
    return getLoyalCities(player, rival).length > 0 ? loyalCityBonus : 0;
}

function isOutrageComing(player, resource) {
    // It means to battle a Rival with a city of this type where its ships are, holding the Loyal card
    // for it: Outrage would discard what it holds of it, so it may as well spend it first (#208)
    const target = typeof player.battleTargetNumber == "number" ? getPlayer(player.battleTargetNumber) : null;
    return target != null && getLoyalTypes(player).includes(resource) && getLoyalCities(player, target, true).some(city => getCityTypes(city.system).includes(resource));
}

function getThreatenedCity(player) {
    // One of its cities that a Rival's fresh ships could reach this turn with more ships than it
    // has there: the most threatened first
    // Only Rivals who could battle it there (#259): in a campaign the Truce Law stops a Rival Regent
    // where there are Imperial ships, and against an Outlaw those Imperial ships defend a Regent
    return getThreatenedCities(player)[0] || null;
}

function getThreatenedCities(player) {
    // All of them, the most threatened first: [{ id, gap }]
    return [...new Set(getBoardCities(player.number).map(city => city.system))]
        .map(id => ({ id: id, gap: getCityGap(player, id) })).filter(item => item.gap > 0)
        .sort((a, b) => b.gap - a.gap);
}

function getCityWorth(player, id) {
    // What its city here is worth to it (#207): 1, plus how much it needs that type (2 for an ambition
    // it's chasing, so a Relic city with Keeper declared). 0 if it has no city here. A gate city
    // counts its best type
    if (getBuildings(id, player.number, "city").length == 0) { return 0; }
    return 1 + Math.max(0, ...getCityTypes(id).map(resource => getOutrageNeed(player, resource)));
}

function getRivalReach(player) {
    // Each system Rivals' fresh ships could move into this turn, and the most that could get there
    const reach = {};
    getRivalNumbers(player).forEach(number => getSystemsWithShips(number).forEach(from => {
        const fresh = getShips(from, number).fresh;
        if (fresh > 0) { getMoveDestinationsWithImperial(from, number).forEach(id => { reach[id] = Math.max(reach[id] || 0, fresh); }); }
    }));
    return reach;
}

function getGateHoldValue(player, gate) {
    // What holding this gate protects: its buildings a Rival fleet could reach with more fresh ships
    // than it has there, only by Catapulting through the gate. A Catapult stops in a gate someone
    // else controls (rulebook p.13). { count, cities, need }: need is the fresh ships it must add
    const number = player.number;
    const control = Math.max(0, ...getRivalNumbers(player).map(rival => getShips(gate, rival).fresh)) + 1;
    const exposed = ships => withBoardCopy(() => {
        setShips(gate, number, ships, getShips(gate, number).damaged);
        const reach = getRivalReach(player);
        return getBoardBuildings(number).filter(building => (reach[building.system] || 0) > getShips(building.system, number).fresh);
    });
    const held = exposed(control);
    const saved = exposed(0).filter(building => !held.some(other => other.system == building.system && other.kind == building.kind));
    return { count: saved.length, cities: [...new Set(saved.filter(building => building.kind == "city").map(building => building.system))], need: Math.max(control - getShips(gate, number).fresh, 0) };
}

function getGatesToHold(player) {
    // The gates it doesn't control whose control protects some of its buildings from Catapults, those
    // protecting most first, its cities first (the user): [{ id, need, count, cities }]
    return getSystemIds().filter(isGate).filter(id => getController(id) != player.number)
        .map(id => ({ id: id, ...getGateHoldValue(player, id) })).filter(item => item.count > 0 && item.need > 0)
        .sort((a, b) => b.cities.length - a.cities.length || b.count - a.count);
}

function getHomeGate(player) {
    // A cluster with 2 or more of its buildings whose gate it doesn't control: holding the gate
    // guards them (the user). The gate's id, or null
    const clusters = {};
    getBoardBuildings(player.number).forEach(building => { const cluster = getCluster(building.system); clusters[cluster] = (clusters[cluster] || 0) + 1; });
    const gate = Object.keys(clusters).filter(cluster => clusters[cluster] >= 2).map(cluster => cluster + "g")
        .filter(id => isSystemInPlay(id) && getSystem(id) != null && getController(id) != player.number)
        .sort((a, b) => clusters[getCluster(b)] - clusters[getCluster(a)])[0];
    return gate || null;
}

function canReachRival(player, rival) {
    // Its fresh ships already with the Rival's pieces, or one Move away (if it can Move)
    // Not where the Truce Law shields a Rival Regent (#85, #180)
    const hasPieces = id => hasTargetsIn(id, rival) && canBattleIn(id, player.number, rival.number);
    // Once its card is played, only that card (and its prelude) can Move it, not the rest of its hand (#188)
    const canMoveFirst = getBotPlay(player) != null ? canBotTakeAction(player, "move")
        : getFleetMove(player) != null || getBotCards(player).some(card => card.actions.includes("move"));
    if (getAttackSystems(player).some(id => getFlagshipDiceAt(player, id) > 0 && hasPieces(id))) { return true; }
    if (getSystemsWithShips(player.number).some(from => getShips(from, player.number).fresh > 0
        && (hasPieces(from) || (canMoveFirst && getMoveDestinationsWithImperial(from, player.number).some(hasPieces))))) { return true; }
    // Or with more Moves first, when it has the actions
    const most = canMoveFirst ? getMovesBeforeBattle(player) : 1;
    return most >= 2 && getBattleRoute(player, rival, most) != null;
}

// Fleets: the biggest group of fresh ships already with a Rival's pieces, or (when it can Move
// first) that one Move could bring to them

function getBoardFleet(player, canMoveFirst) {
    let best = { size: 0, from: null, to: null };
    const n = player.number;
    // In a campaign, a Regent's fleet counts the Imperial ships that would join its attack (the user,
    // #265): those there, and those moving in with it (1 for each of its own ships). They join one on
    // the Blight, the Free States or an Outlaw, not on a Rival Regent (the Truce Law) nor the Empire.
    // The base game has no Imperial ships, so nothing changes there
    const joins = id => hasBlight(id) || getBuildings(id, freeOwner).length > 0
        || getRivalNumbers(player).some(rival => isOutlawNumber(rival) && (getShips(id, rival).fresh + getShips(id, rival).damaged > 0 || getBuildings(id, rival).length > 0));
    const imperial = (from, to, fresh) => {
        if (!campaignMode || !canCommandEmpire(n) || !joins(to)) { return 0; }
        const there = hasImperialShips(to) ? getImperial(to).fresh : 0;
        const moving = from != to && canTakeImperial(from, n) ? Math.min(getImperial(from).fresh, fresh) : 0;
        return there + moving;
    };
    getAttackSystems(player).forEach(from => {
        // Its Flagship's dice count, there or going with them
        const fresh = getShips(from, n).fresh, dice = getFlagshipDiceAt(player, from);
        if (fresh + dice == 0) { return; }
        if (hasRivalPieces(from, player)) {
            const size = fresh + dice + imperial(from, from, fresh);
            if (size > best.size) { best = { size: size, from: from, to: from }; }
            return;
        }
        if (canMoveFirst && fresh > 0) {
            getMoveDestinationsWithImperial(from, n).filter(id => hasRivalPieces(id, player)).forEach(to => {
                const size = fresh + dice + imperial(from, to, fresh);
                if (size > best.size) { best = { size: size, from: from, to: to }; }
            });
        }
    });
    return best;
}

function setFleetFromBoard(player) {
    // In place of asking (turnplan.js): once a turn, as the answer would have been
    if (player.attackFleetSize != null) { return; }
    const move = getFleetMove(player);
    const fleet = getBoardFleet(player, move != null);
    player.attackFleetSize = fleet.size;
    player.attackFleetMove = (fleet.from != null && fleet.from != fleet.to) ? move : null;
    player.attackFleetFrom = fleet.from;
    player.attackFleetTo = fleet.to;
}

// Building: where there's an empty slot it can use

function getBoardSlotResources(player) {
    // The planet types with an empty slot in a system where it has a piece (rulebook p.12)
    // A gate it may build a city on (Gate Stations) offers each type of city in its cluster
    return [...new Set(getBuildableSystems(player.number).flatMap(id => isPlanet(id) ? [getPlanetResource(id)]
        : (getGateBuildKinds(id, player.number).includes("city") ? getGateCityTypes(id) : []))
        // Cloud Cities: planets it could build a city on outside the slots (leaderrules.js)
        .concat(getCloudCitySystems(player).map(getPlanetResource))
        // A city without a Loyal piece there (Prospectors)
        .concat(getExtraCitySystems(player.number).map(getPlanetResource)))];
}

function canBuildFromBoard(player, intent) {
    // Anything the board lets it build counts, not only what it wants most (#235)
    if (chooseBoardBuild(player) != null) { return true; }
    if (intent == null) { return false; }
    if (intent.build == "ship") { return getBoardBuildings(player.number, "starport").length > 0; }
    const slots = getBoardSlotResources(player);
    if (intent.build == "starport" || intent.resources == null) { return slots.length > 0 && hasBuildingLeft(player, intent.build); }
    return slots.some(resource => intent.resources.includes(resource));
}

// The ambition questions (rules.js ambitionQuestionActions): true, false, or null when the board
// can't say (the Court)

function getTaxableTargets(player, resources) {
    // Its cities, and Rival cities in systems it controls, of these types (any, for null), with
    // some left in the supply. A Rival's city only for capturing (Tyrant)
    return getTaxableCities(player.number).filter(city => (resources == null || resources.includes(city.resource)) && getResourceSupply(city.resource) > 0);
}

function getRaidTargets(player, resources) {
    // Systems where it has fresh ships and a Rival holding these resources has a building, or
    // their ships if they have no buildings on the board (rulebook p.16)
    const holders = getRaidHolders(player, resources).map(holder => holder.player.number);
    return getSystemIds().filter(id => getShips(id, player.number).fresh > 0 && holders.some(number =>
        getBuildings(id, number).length > 0 || (getBoardBuildings(number).length == 0 && getShips(id, number).fresh + getShips(id, number).damaged > 0)));
}

function getOutnumberedSystems(player) {
    // Systems where its fresh ships outnumber a Rival's ships there
    return getSystemIds().filter(id => {
        const own = getShips(id, player.number).fresh;
        return own > 0 && getRivalNumbers(player).some(number => { const theirs = getShips(id, number); return theirs.fresh + theirs.damaged > 0 && own > theirs.fresh + theirs.damaged; });
    });
}

function getReachableTargets(player, isTarget, needed = () => 1) {
    // Systems it could Move into this turn that pass isTarget, with enough fresh ships to bring
    return getSystemIds().filter(to => isTarget(to) && getMoveSources(player, to).some(from => getShips(from, player.number).fresh + getShips(to, player.number).fresh >= needed(to)));
}

function getBoardAnswer(ambition, action, player) {
    const resources = ambitionTaxResources[ambition] || null;
    const tyrant = ambition == "TYRANT";
    switch (action) {
        case "tax": {
            const targets = getTaxableTargets(player, resources);
            return (tyrant ? targets.some(city => city.owner != player.number) : targets.length > 0);
        }
        case "reachTax": {
            // A Rival's city of the type, where it could bring more fresh ships than they have
            const rivalCity = id => getBuildings(id, null, "city").some(city => city.owner != player.number && (resources == null || resources.includes(getPlanetResource(id))) && getResourceSupply(getPlanetResource(id)) > 0);
            const needed = id => Math.max(...getRivalNumbers(player).map(number => getShips(id, number).fresh), 0) + 1;
            return getReachableTargets(player, rivalCity, needed).length > 0;
        }
        case "battle":
            if (ambition == "WARLORD") { return getOutnumberedSystems(player).length > 0; }
            if (tyrant) { return getSystemIds().some(id => getShips(id, player.number).fresh > 0 && getBuildings(id, null, "city").some(city => city.owner != player.number)); }
            return getRaidTargets(player, resources).length > 0;
        case "reachBattle":
            return getReachableTargets(player, id => getRivalShipCount(id, player.number) > 0, id => getRivalShipCount(id, player.number) + 1).length > 0;
        case "reachRaid": {
            const holders = getRaidHolders(player, resources).map(holder => holder.player.number);
            return getReachableTargets(player, id => holders.some(number => getBuildings(id, number).length > 0)).length > 0;
        }
        default:
            return null;
    }
}

// Where each step of a bot's plan happens. Worked out on a copy of the board, so a Move is where
// the next step's ships are. Each step gets where: { from, to, count } for a Move, { system, kind }
// for a Build, { system } for the others

function getUsefulMoveCount(player, most = 3) {
    // How many Moves the board has a use for this turn, one after another, never back the way it
    // came (#197)
    let count = 0;
    const before = movedThisPlan;
    movedThisPlan = {};
    try {
        withBoardCopy(() => {
            // After its prelude's Moves and Builds, which come first (#203)
            const spent = getBotPreludeSpent(player).filter(offer => offer.where != null && !offer.applied);
            spent.forEach(offer => { applyBoardStep(player, offer.where); noteMovedThisPlan(offer.where); });
            const movedFrom = spent.filter(offer => offer.where.from != null).map(offer => offer.where.from);
            while (count < most) {
                const where = chooseBoardMove(player, null, getNewCityResource(player), movedFrom);
                if (where == null) { break; }
                if (!isBlightOnlyMove(where)) { movedFrom.push(where.from); }
                applyBoardStep(player, where);
                // The same ships aren't moved again (#259)
                noteMovedThisPlan(where);
                count++;
            }
        });
    } finally { movedThisPlan = before; }
    return count;
}

function getNextBoardMove(player) {
    // The board's best Move once its prelude's Moves and Builds are made, never back the way
    // they came. null if there's no other useful one (#203)
    return withBoardCopy(() => {
        const spent = getBotPreludeSpent(player).filter(offer => offer.where != null && !offer.applied);
        spent.forEach(offer => applyBoardStep(player, offer.where));
        const movedFrom = spent.filter(offer => offer.where.from != null).map(offer => offer.where.from);
        return chooseBoardMove(player, null, getNewCityResource(player), movedFrom);
    });
}

// How many board copies deep: 0 when it's the real board
let boardCopies = 0;

function withBoardCopy(work) {
    // Runs work on a copy of the board, then puts the real one back
    // Flagship boards (campaign/flagships.js) are on the players, so they're copied too
    const real = board;
    const flagships = players.map(player => player.flagship != null ? JSON.stringify(player.flagship) : null);
    board = JSON.parse(JSON.stringify(real));
    boardCopies++;
    try { return work(); } finally {
        boardCopies--;
        board = real;
        players.forEach((player, index) => { if (flagships[index] != null) { player.flagship = JSON.parse(flagships[index]); } });
    }
}

function getBattleSystem(player, targetNumber) {
    // Where its fresh ships meet the target's pieces: where it outnumbers them most, an unguarded
    // building of theirs first (raid dice there)
    // All its ships roll dice, damaged ones too (rulebook p.14); all of theirs damaged is a good edge (#198)
    // Raiding what it's chasing: where raid dice work, with a building of theirs (#228)
    const rival = getPlayer(targetNumber);
    const raid = rival != null && wantsToRaid(player, rival), raider = rival != null && runCampaignHook("raidFleet", player) != null;
    // Imperial Officers: with the Imperial ships there too, even alone (#296)
    const imperial = id => rival != null && isOutlawNumber(targetNumber) ? getOfficersImperial(player, id) : 0;
    const edge = id => getShips(id, player.number).fresh + getShips(id, player.number).damaged + getFlagshipDiceAt(player, id) - getFlagshipInterceptsAt(rival, id) + imperial(id) - getShips(id, targetNumber).fresh - getShips(id, targetNumber).damaged
        + (getShips(id, targetNumber).fresh == 0 && getShips(id, targetNumber).damaged > 0 ? 2 : 0)
        + ((getBuildings(id, targetNumber).length > 0 || isFlagshipTarget(id, rival)) && getShips(id, targetNumber).fresh + getShips(id, targetNumber).damaged == 0 ? exposedBuildingBonus : 0)
        + (raider ? getRaidSiteWorth(player, rival, id) : raid && canRaidIn(id, rival, player) ? raidSystemBonus : 0)
        + (runCampaignHook("battleSiteBonus", player, rival, id) || 0);
    if (rival == null) { return null; }
    return getSystemIds().filter(id => (getShips(id, player.number).fresh > 0 || getFlagshipDiceAt(player, id) > 0 || imperial(id) > 0) && hasTargetsIn(id, rival)
        && canBattleIn(id, player.number, targetNumber))
        .sort((a, b) => edge(b) - edge(a))[0] || null;
}

function chooseBoardMove(player, battleTarget, wantsCity, avoid = []) {
    // No more ships than its Leader lets it move at a time (Rebel, Disorganized: leaderrules.js)
    const where = chooseBoardMoveAny(player, battleTarget, wantsCity, avoid);
    if (where == null || isBlightOnlyMove(where)) { return where; }
    const full = keepFlagshipBack(player, addDamagedShips(player, { ...where, count: Math.min(where.count, getLeaderMoveLimit(player)) }));
    // Blight it controls goes with them, when that serves its Fate (campaign/blightcards.js)
    const blight = runCampaignHook("blightWithShips", player, full);
    return blight != null ? { ...full, blight: blight } : full;
}

function keepFlagshipBack(player, where) {
    // Its Flagship normally goes with its ships. It stays where it has something to build (or tax from a
    // gate), unless they go to battle or to shelter, or leave it alone where a Rival fleet could come
    if (where == null || where.from == null || where.flagshipMove || where.noFlagship || where.breakGate != null || typeof isFlagshipSettled != "function" || !hasFlagshipAt(where.from, player.number)) { return where; }
    // A Fate whose Flagship does its work (Banners, Clues, Hammer Fragments): it stays where it can do it
    // next turn, and doesn't go with a fleet somewhere it can't (v171226.03)
    const fateMove = campaignMode && typeof getFateMoveTarget == "function" ? getFateMoveTarget(player) : null;
    if (fateMove != null && ((fateMove.flagship && fateMove.test(where.from) && !fateMove.test(where.to)) || fateMove.flagshipStays == where.from)) { return { ...where, noFlagship: true }; }
    if (["battle", "approach", "shelter"].includes(getMoveKind(where.why)) || !isFlagshipSettled(player)) { return where; }
    const left = getShips(where.from, player.number).fresh - where.count;
    return left > 0 || !(getRivalReach(player)[where.from] > 0) ? { ...where, noFlagship: true } : where;
}

function addDamagedShips(player, where) {
    // Its damaged ships go too (the user, 2026-11-27, #214): with the fleet when all its fresh ships
    // leave, so they aren't left alone and easy to destroy; and into a battle, where they roll dice too.
    // Otherwise they stay with the fresh ships left behind. Not on a Sprinter Drives step (fresh only)
    if (where == null || where.from == null) { return where; }
    const ships = getShips(where.from, player.number);
    if (ships.damaged == 0 || !getMoveDestinationsWithImperial(where.from, player.number, where.count, true).includes(where.to)) { return { ...where, damaged: 0 }; }
    const leavingAll = where.count >= ships.fresh;
    const toBattle = /battle/.test(where.why || "");
    if (!leavingAll && !toBattle) { return { ...where, damaged: 0 }; }
    const damaged = Math.min(ships.damaged, Math.max(getLeaderMoveLimit(player) - where.count, 0));
    return { ...where, damaged: damaged };
}

// Imperial ships for a Regent bot (#259, the user: "when to use or move with the imperial ships is
// fundamental to how each Act plays out"). What they give a Regent (campaign rulebook pp.10-11):
// - they battle alongside it against Outlaws, the Blight and the Free States, and take hits;
// - they take a Blight Crisis's hits before its own ships;
// - where they are, Rival Regents can't harm or tax its pieces (the Truce Law), and they defend it
//   against Outlaws;
// - they get it through a Rival Regent's gate.
// What they cost: where they are, it can't harm or tax a Rival Regent either. So it takes them along
// (1 for each of its own ships, the Movement Law) unless it's going to battle or tax a Rival Regent
// where there are no Imperial ships yet, and it keeps one with its buildings when a Rival can reach them

function isGoingToHarmRegent(player, where, to) {
    // A Move to battle or tax a Rival Regent there: only possible while no Imperial ships are there
    const toHarm = /battle|Rival's city|tax|raid|control|unguarded/i.test(where.why || "");
    return toHarm && !hasImperialShips(to) && players.some(other => other !== player && isRegentNumber(other.number) && hasShipsOrBuildings(to, other.number));
}

function getOpenedGap(player, from, count, imperial = null) {
    // How far a Move of count fresh ships (and those Imperial ships) out of from would leave its city there
    // short of holding it, beyond what it's short now: 0 when it doesn't make it worse (#312). The Imperial
    // ships count too: with them gone, a Rival Regent may battle it there (the Truce Law)
    if (getBuildings(from, player.number, "city").length == 0) { return 0; }
    const before = Math.max(getCityGap(player, from), 0);
    const after = withBoardCopy(() => {
        const ships = getShips(from, player.number);
        setShips(from, player.number, Math.max(ships.fresh - count, 0), ships.damaged);
        if (imperial != null && getSystem(from).imperial != null) { const there = getImperial(from); setImperial(from, there.fresh - (imperial.fresh || 0), there.damaged - (imperial.damaged || 0)); }
        return getCityGap(player, from);
    });
    return Math.max(after - before, 0);
}

function isImperialNeededAt(player, to, ships, imperial) {
    // Its city where they're going is short of holding it, and these Imperial ships arriving would close the gap more
    if (to == null || getBuildings(to, player.number, "city").length == 0) { return false; }
    return withBoardCopy(() => {
        const mine = getShips(to, player.number); setShips(to, player.number, mine.fresh + ships, mine.damaged);
        const without = getCityGap(player, to);
        if (without <= 0) { return false; }
        const there = getSystem(to).imperial != null ? getImperial(to) : { fresh: 0, damaged: 0 };
        setImperial(to, there.fresh + imperial.fresh, there.damaged + imperial.damaged);
        return getCityGap(player, to) < without;
    });
}

function getImperialEscort(player, where, to = where.to) {
    // { fresh, damaged } Imperial ships to take with this Move, or null
    if (where == null || where.from == null || to == null || where.slipstream || !canTakeImperial(where.from, player.number)) { return null; }
    const own = (where.count || 0) + (where.damaged || 0);
    if (own == 0) { return null; }
    const throughGate = !canMove(where.from, to, player.number) && canMove(where.from, to, player.number, null, true);
    // A place its Fate counts only while it controls it: not with Imperial ships, which give it to the First Regent
    if (!throughGate && !where.clearImperial && runCampaignHook("leavesImperial", player, where) === true) { return null; }
    if (!throughGate && isGoingToHarmRegent(player, where, to)) { return null; }
    const there = getImperial(where.from);
    // Imperial Officers ignores the Movement Law: all of them
    const most = hasImperialOfficers(player.number) ? Infinity : own;
    // With its buildings there, one stays only when there are 2 or more: take one, leave one (the user).
    // Its own ship can guard them; the Imperial ships go where they help. Not when only Imperial ships
    // get it through the gate
    // Nor when it's taking them away so that it controls the place, not the First Regent
    // And one stays when taking them all would leave its city there open to a Rival Regent (the Truce Law, #312)
    const all = { fresh: Math.min(there.fresh, most), damaged: Math.min(there.damaged, Math.max(most - there.fresh, 0)) };
    // Unless they protect a city of its own where they're going: then they go, as before (#287)
    const shields = !where.clearImperial && !throughGate && there.fresh + there.damaged > 0 && getOpenedGap(player, where.from, where.count || 0, all) > getOpenedGap(player, where.from, where.count || 0, null)
        && !isImperialNeededAt(player, to, (where.count || 0) + (where.damaged || 0), all);
    const keep = !where.clearImperial && getBuildings(where.from, player.number).length > 0 && (there.fresh + there.damaged >= 2 || shields) && !throughGate ? 1 : 0;
    const fresh = Math.min(Math.max(there.fresh - keep, 0), most);
    const damaged = Math.min(Math.max(there.damaged - Math.max(keep - there.fresh, 0), 0), most - fresh);
    return fresh + damaged > 0 ? { fresh: fresh, damaged: damaged } : null;
}

function getImperialShelterMove(player, ok, stays = () => false) {
    // Its ships on their own, where a Rival fleet that could reach them outnumbers them and no Imperial
    // ships protect them: next door to Imperial ships, as the guide's "cower behind Imperial ships"
    if (!campaignMode || !isRegentNumber(player.number)) { return null; }
    const n = player.number;
    const reach = getRivalReach(player);
    const alone = getSystemsWithShips(n).filter(id => getMovableFresh(player, id) > 0 && !stays(id) && !hasImperialShips(id) && getBuildings(id, n).length == 0 && (reach[id] || 0) > getShips(id, n).fresh);
    for (const from of alone) {
        const to = getMoveDestinationsWithImperial(from, n).find(id => ok(id) && hasImperialShips(id) && !hasRivalPlayerPieces(id, player) && !isJourneyMade(from, id));
        if (to == null) { continue; }
        const count = getMovableFresh(player, from);
        return { from: from, to: to, count: count, why: "to shelter with the Imperial ships there: a Rival fleet in reach outnumbers it" };
    }
    return null;
}

function getBotMoveText(player, where, to = where.to) {
    // e.g. "Move its Flagship and 2 fresh ships 1 ☾ Fuel → 1 ▲ Weapon": fresh and damaged said apart (#214)
    const blight = where.blight == null ? "" : [[where.blight.fresh, "fresh"], [where.blight.damaged, "damaged"]].filter(([count]) => count > 0).map(([count, word]) => count + " " + word).join(" and ") + " Blight";
    if (isBlightOnlyMove(where)) { where.imperial = null; return "Move " + blight + " " + getSystemName(where.from) + " &rarr; " + getSystemName(to); }
    // Not a Slipstream Drive move: the Flagship stays (campaign/flagships.js), as the board step does
    const flagship = player.flagship != null && hasFlagshipAt(where.from, player.number) && !where.noFlagship;
    const damaged = where.damaged || 0;
    const ships = where.count == 0 && damaged == 0 ? "" : (where.count > 0 ? where.count + " fresh" : "") + (where.count > 0 && damaged > 0 ? " and " : "") + (damaged > 0 ? damaged + " damaged" : "")
        + " ship" + (where.count + damaged == 1 ? "" : "s");
    // Imperial ships with them (#238): noted on the Move, so its board step takes the same ones
    const escort = getImperialEscort(player, where, to);
    where.imperial = escort;
    const imperial = escort == null ? "" : " and " + (escort.fresh > 0 ? escort.fresh + " fresh" : "") + (escort.fresh > 0 && escort.damaged > 0 ? " and " : "") + (escort.damaged > 0 ? escort.damaged + " damaged" : "")
        + " Imperial ship" + (escort.fresh + escort.damaged == 1 ? "" : "s");
    return "Move " + (flagship ? "its Flagship" + (ships != "" ? " and " : "") : "") + ships + imperial + (blight != "" ? " and " + blight : "") + " " + getSystemName(where.from) + " &rarr; " + getSystemName(to);
}

function getFlagshipFateMove(player, fateMove, ok, choices = null, done = false) {
    // Its Flagship, with an escort, to where its Fate wants it (campaign/fateboard.js, #85), or null.
    // choices: where it can go, if not one normal Move. done: its Fate's prelude step is done where it is
    const from = typeof getFlagshipSystem == "function" ? getFlagshipSystem(player) : null;
    // Already where its Fate wants it: the Flagship stays, for its prelude next turn (a Clue, a
    // Banner), rather than going back and forth between two such planets (the Fate review, 2026-12-11)
    // Done here once its prelude has spent a Fate step at this planet this turn (a Banner planted, a
    // Clue uncovered), though the step is only on the board once Completed: then it moves on
    const doneHere = done || (from != null && getBotPreludeSpent(player).some(offer => offer.where != null && offer.where.system == from && typeof isFateBoardStep == "function" && isFateBoardStep(offer.where)));
    if (from == null || (!doneHere && fateMove.test(from))) { return null; }
    const options = (choices || getMoveDestinationsWithImperial(from, player.number)).filter(id => ok(id) && !isFleetReturn(player, from, id));
    // Of those, where it can also build its best Upgrade or Armor (campaign/flagships.js)
    const rank = id => { const at = typeof getFlagshipBuildRank == "function" ? getFlagshipBuildRank(player, id) : -1; return at < 0 ? 99 : at; };
    // The best for its Fate first, when it weighs them up (the Pathfinder's Clues): worth a longer way
    const worth = id => fateMove.score == null ? 0 : fateMove.score(id);
    let to = options.filter(id => fateMove.test(id)).sort((a, b) => worth(b) - worth(a) || rank(a) - rank(b))[0], why = fateMove.why;
    if (to != null && fateMove.score != null) {
        const far = getSystemIds().filter(id => id != from && fateMove.test(id) && !options.includes(id)).map(id => ({ id: id, value: worth(id) / Math.max(getSystemDistance(from, id), 2) })).sort((a, b) => b.value - a.value)[0];
        if (far != null && far.value > worth(to)) {
            const step = options.filter(id => getSystemDistance(id, far.id) < getSystemDistance(from, far.id)).sort((a, b) => getSystemDistance(a, far.id) - getSystemDistance(b, far.id))[0];
            if (step != null) { to = step; why = fateMove.why + " (on its way there)"; }
        }
    }
    if (to == null && typeof getSystemDistance == "function") {
        // None in reach: a step towards the nearest, so it isn't stuck where it is
        const goals = getSystemIds().filter(id => id != from && fateMove.test(id));
        const distance = id => Math.min(...goals.map(goal => getSystemDistance(id, goal)));
        const now = goals.length == 0 ? 0 : distance(from);
        to = options.filter(id => distance(id) < now).sort((a, b) => distance(a) - distance(b))[0] || null;
        why = fateMove.why + " (on its way there)";
    }
    if (to == null) { return null; }
    // 1 ship with it, or as many as it takes to control the place
    const escort = fateMove.escort != null ? Math.max(fateMove.escort(to), 1) : 1;
    return { from: from, to: to, count: Math.min(getShips(from, player.number).fresh, escort), why: why, flagshipMove: true };
}

function chooseBoardMoveAny(player, battleTarget, wantsCity, avoid = []) {
    // avoid: systems it moved ships out of this turn, never moved back into (#197)
    const ok = id => !avoid.includes(id);
    // { from, to, count }, or null: to the battle, else a Rival city to tax or raid, a planet to
    // build a city on, or one of its cities with no ships
    if (battleTarget != null) {
        // To the battle target's pieces, with its biggest fleet that can get there, unless it's
        // already with them
        const theirs = id => typeof battleTarget == "number" && hasTargetsIn(id, getPlayer(battleTarget));
        // Ships of its there already, but too few to battle well: a Fate that raids brings its fleet in first
        const raider = typeof battleTarget == "number" && runCampaignHook("raidFleet", player) != null ? getPlayer(battleTarget) : null;
        const there = getBattleSystem(player, battleTarget);
        // In a campaign, a Fate's battle may need one system, such as a Rival city the Overlord wants destroyed
        // (campaign/cfates.js): it Moves there when one Move does it with good odds
        const site = typeof battleTarget == "number" ? runCampaignHook("battleSite", player, getPlayer(battleTarget)) : null;
        if (site != null && site != there && ok(site)) {
            const owner = getPlayer(battleTarget);
            const toSite = getSystemsWithShips(player.number).filter(from => from != site && getMovableFresh(player, from) > 0 && !isSettledSpot(player, from) && getMoveDestinationsWithImperial(from, player.number).includes(site))
                .map(from => ({ from: from, to: site, count: Math.max(Math.min(getMovableFresh(player, from), getShips(from, player.number).fresh - getHeldFresh(player, from, "battle", site)), 0) }))
                .filter(option => option.count > 0 && isFavourableBattle(getBattleOdds(player, owner, site, option.count + getFlagshipDiceAt(player, option.from))))
                .sort((a, b) => b.count - a.count);
            if (toSite.length > 0) { return { ...toSite[0], why: "to battle" }; }
        }
        const tooFew = raider != null && there != null && !isFavourableBattle(getBattleOdds(player, raider, there));
        const goodFor = option => raider == null || (canBattleIn(option.to, player.number, raider.number) && isFavourableBattle(getBattleOdds(player, raider, option.to, option.count + getFlagshipDiceAt(player, option.from))));
        const loot = option => raider == null ? 0 : getRaidSiteWorth(player, raider, option.to) - getShips(option.to, raider.number).fresh;
        if (there == null || tooFew) {
            // Not ships held where they are for a reason (#287): a battle outranks most
            const options = getSystemsWithShips(player.number).filter(from => getMovableFresh(player, from) > 0 && !isSettledSpot(player, from))
                .flatMap(from => getMoveDestinationsWithImperial(from, player.number).filter(id => theirs(id) && ok(id))
                    .map(to => ({ from: from, to: to, count: Math.max(Math.min(getMovableFresh(player, from), getShips(from, player.number).fresh - getHeldFresh(player, from, "battle", to)), 0) })))
                .filter(option => option.count > 0 && goodFor(option))
                .sort((a, b) => (b.count + loot(b)) - (a.count + loot(a)));
            if (options.length > 0) { return { ...options[0], why: "to battle" }; }
            // Further away: the first of the Moves there
            const route = typeof battleTarget == "number" ? getBattleRoute(player, getPlayer(battleTarget), Math.max(getMovesBeforeBattle(player), 2), ok) : null;
            if (route != null) { return getFirstRouteMove(player, getPlayer(battleTarget), route); }
        }
    }
    // A guard stays on its buildings when it holds resources worth raiding (#200 phase 3)
    const holdsLoot = preludeResources.some(resource => player[resource + "Value"] > 0);
    // Guards stay on its cities (#207): enough to hold one a Rival fleet could reach, at least 1
    // otherwise; on other buildings 1 when it holds resources worth raiding
    const reach = getRivalReach(player);
    // Where its Fate wants it (campaign/fateboard.js)
    const fateMove = typeof getFateMoveTarget == "function" ? getFateMoveTarget(player) : null;
    const guards = (from, kind = "other") => {
        const fresh = getShips(from, player.number).fresh;
        // Some Fates' holds give way to defending a city or holding a gate (the Blight Speaker's)
        const fateHold = fateMove != null && fateMove.yields && moveKindRanks[kind] > moveKindRanks.fate ? 0 : getFateHoldCount(player, from, fateMove);
        // A campaign: more willing to leave buildings unguarded, to chase its Fate and ambitions while
        // its Rivals do the same (the user, #259). One of its own ships stays on a city when it has more
        // than one there; none on other buildings. A city a Rival fleet threatens is defended separately
        // Settlers on an open planet stay, as many as it sent there to build: only the extra ships go (#281)
        if (campaignMode) { return Math.max(getBuildings(from, player.number, "city").length > 0 && fresh > 1 ? 1 : 0, getSettlerCount(player, from), fateHold); }
        if (getBuildings(from, player.number, "city").length > 0) { return Math.min(fresh, Math.max(1, reach[from] > 0 ? reach[from] + 1 : 0)); }
        return holdsLoot && getBuildings(from, player.number).length > 0 && fresh > 1 ? 1 : 0;
    };
    // Not ships that already moved this turn (movedThisPlan)
    const canTake = from => Math.max(Math.min(getShips(from, player.number).fresh - guards(from), getMovableFresh(player, from)), 0);
    // to: where; count: how many it wants there; worth: what the city it's defending there is worth.
    // A city worth more keeps its guards, up to 2, rather than lose them to defend one worth less (#207)
    // kind: why (getMoveKind). Ships held where they are for a reason at least as strong stay, and
    // never go back where they came from without a new reason (#287). Nor does it leave one of its
    // cities to a Rival fleet it holds off now, unless defending a city worth more (#287)
    const move = (to, count, worth = null, kind = "other") => {
        if (!ok(to)) { return null; }
        const spare = from => {
            const fresh = getShips(from, player.number).fresh, held = getHeldFresh(player, from, kind, to);
            if (worth != null && getCityWorth(player, from) > worth) { return Math.min(Math.max(fresh - Math.max(guards(from, kind), 2, held), 0), getMovableFresh(player, from)); }
            return Math.max(Math.min(fresh - Math.max(guards(from, kind), held), getMovableFresh(player, from)), 0);
        };
        for (const from of getMoveSources(player, to).filter(source => !isSettledSpot(player, source) && spare(source) > 0 && !isJourneyMade(source, to))) {
            const taking = count == null ? spare(from) : Math.min(count, spare(from));
            const lost = getUncoveredWorth(player, from, to, taking, 0, kind == "fate" ? "for its Fate" : "");
            if (lost > 0 && !(kind == "defend" && worth != null && worth > lost)) { continue; }
            return { from: from, to: to, count: taking };
        }
        return null;
    };
    // Defending one of its cities a Rival's fleet could reach, with enough to hold it, or a real fight:
    // 2 ships or more, at least half what it's short (#287: 1 ship sent to face 2 left it no safer, and
    // its Fate's Move undone). 4 against 6 still defends
    const controlFirst = fateMove != null && fateMove.control && runCampaignHook("controlFirst", player) === true;
    const counts = id => fateMove.place(id);
    const cityThreats = !controlFirst ? getThreatenedCities(player) : getThreatenedCities(player).sort((a, b) => counts(b.id) - counts(a.id));
    const defend = item => {
        const found = move(item.id, item.gap + 1, getCityWorth(player, item.id), "defend");
        const enough = found != null && (found.count >= item.gap || (found.count >= 2 && found.count * 2 >= item.gap));
        return enough ? { ...found, held: found.count >= item.gap + 1 } : null;
    };
    const defended = cityThreats.map(item => ({ item: item, found: defend(item) })).find(pair => pair.found != null) || null;
    const threatened = defended != null ? defended.item : (cityThreats[0] || null);
    // Or holding a gate a Rival fleet would Catapult through to reach its buildings (the user): when
    // that protects more of them, or it hasn't the ships to hold the city itself
    // The first it can reach with enough ships to take control
    const gates = getGatesToHold(player);
    const holdGate = () => {
        for (const gate of gates) {
            const found = move(gate.id, gate.need, null, "gate");
            if (found == null || found.count < gate.need) { continue; }
            const what = gate.cities.length > 0 ? (gate.cities.length == 1 ? "its city at " + getSystemName(gate.cities[0]) : "its cities") : "its buildings";
            return { ...found, why: "to hold " + getSystemName(gate.id) + ", so Rival fleets can't Catapult through it to " + what, vital: gate.cities.length > 0, protects: gate.count };
        }
        return null;
    };
    const gate = gates[0] || null;
    // Its Fate's control comes first, unless one of its cities is threatened and it can defend it (#312)
    if (controlFirst && defended == null) {
        const where = getFateControlMove(player, fateMove, ok, canTake);
        if (where != null) { return where; }
    }
    if (threatened != null) {
        const found = defended != null ? defended.found : null;
        const direct = found != null && found.held;
        if (!direct || (gate != null && gate.count > 1)) { const held = holdGate(); if (held != null) { return held; } }
        if (found != null) { const { held, ...where } = found; return { ...where, why: "to defend its city there from a Rival fleet in reach" }; }
    }
    if (gate != null) { const held = holdGate(); if (held != null) { return held; } }
    // Its Flagship where its Fate wants it, before its other ships hunt or hide: it's what moves its
    // objective (Banners, Clues, Hammer Fragments: v171226.03, none planted in an Act II game)
    if (fateMove != null && fateMove.flagship) {
        const where = getFlagshipFateMove(player, fateMove, ok);
        if (where != null) { return where; }
    }
    // Rivals its Fate hunts first (getPrey): its fleets don't hide from them, only a ship on its own
    const prey = getBestPrey(player, getPrey(player));
    const gather = getGatherMove(player, ok, canTake, prey);
    if (gather != null) { return gather; }
    const hunt = prey.length > 0 ? getApproachMove(player, ok, canTake, prey) : null;
    if (hunt != null) { return hunt; }
    // Those on their own join its fleet, to battle together later, rather than hide
    const join = prey.length > 0 ? getJoinFleetMove(player, ok, canTake, prey) : null;
    if (join != null) { return join; }
    // Outnumbered on its own: next to the Imperial ships for their protection (a Regent, campaign, #259)
    const shelter = getImperialShelterMove(player, ok, from => getFateHoldCount(player, from, fateMove) > 0 || (prey.length > 0 && getShips(from, player.number).fresh >= 2));
    if (shelter != null) { return shelter; }
    // Blight it controls, moved on its own for its Fate (campaign/blightcards.js)
    const blightMove = runCampaignHook("blightMove", player);
    if (blightMove != null) { return blightMove; }
    // Where its Fate wants it (campaign/fateboard.js, #85): its Flagship with an escort, or ships to the place
    if (fateMove != null && fateMove.from != null) {
        // From where its Fate's token is, such as a Witness
        const to = getMoveDestinationsWithImperial(fateMove.from, player.number).find(id => ok(id) && fateMove.test(id) && !isFleetReturn(player, fateMove.from, id));
        // The Gate Wraith collapses the gate it Catapults into, with all its fresh ships there (campaign/gatewraith.js)
        if (to != null && fateMove.breakGate) { return { from: fateMove.from, to: to, count: getShips(fateMove.from, player.number).fresh, why: fateMove.why, breakGate: to }; }
        if (to != null) { return { from: fateMove.from, to: to, count: canTake(fateMove.from) > 0 ? canTake(fateMove.from) : getShips(fateMove.from, player.number).fresh, why: fateMove.why }; }
    } else if (fateMove != null && fateMove.choose != null) {
        // It weighs up every Move itself (the Blight Speaker, campaign/blightspeaker.js)
        const where = fateMove.choose(ok, canTake);
        if (where != null) { return where; }
    } else if (fateMove != null && fateMove.control) {
        // To take control of a place: enough ships, from further away too (campaign/fateboard.js)
        const where = getFateControlMove(player, fateMove, ok, canTake);
        if (where != null) { return where; }
    } else if (fateMove != null && !fateMove.flagship) {
        for (const to of getSystemIds().filter(id => ok(id) && fateMove.test(id) && getMoveSources(player, id).length > 0)) {
            const found = move(to, 2, null, "fate");
            if (found == null || found.count == 0) { continue; }
            return { ...found, why: fateMove.why };
        }
    }
    // A Rival's city it doesn't control, only with enough fresh ships to control it once they're
    // there: more than any Rival's (#209). Otherwise it can't tax it, so the Move is no use
    const controlsAfter = (id, found) => getShips(id, player.number).fresh + found.count > Math.max(0, ...getRivalNumbers(player).map(number => getShips(id, number).fresh));
    // With a Tax to use this turn (before its card is played, any card might have one), any city it
    // could tax. Or setting up a Tax on a later turn, as no card both Moves and Taxes (the user, #259):
    // holding a card that Taxes, for a city of a resource it needs, or to capture an agent (Tyrant)
    const canTaxThisTurn = getBotPlay(player) == null || canBotTakeAction(player, "tax");
    const canTaxLater = getBotCards(player).some(card => card.actions.includes("tax"));
    const wantsCaptives = declaredAmbitions.includes("tyrant") && isChasingAmbition(player, "tyrant");
    const worthTaxing = (id, city) => canTaxThisTurn || (canTaxLater && (getCityTypes(id).some(resource => getResourceNeed(player, resource) > 0) || (wantsCaptives && typeof city.owner == "number")));
    if (battleTarget == null && (canTaxThisTurn || canTaxLater)) {
        // Only a city it could tax there: not a Rival Regent's where there are Imperial ships (the Truce
        // Law, #259, the user)
        const taxable = (id, city) => city.owner != player.number && worthTaxing(id, city) && (typeof city.owner != "number" || canHarmIn(id, player.number, city.owner));
        for (const id of getSystemIds().filter(id => ok(id) && getController(id) != player.number && getBuildings(id, null, "city").some(city => taxable(id, city)) && getMoveSources(player, id).length > 0)) {
            const found = move(id, null, null, "tax");
            if (found != null && found.count > 0 && controlsAfter(id, found)) { return { ...found, why: "to a Rival's city" }; }
        }
    }
    // Its Flagship to a planet for its next Upgrade or Armor, or to a gate for its Control Array, with
    // the ships there (campaign/flagships.js). A Fate that sends its Flagship places comes first
    if (typeof getFlagshipBuildMove == "function" && !(fateMove != null && fateMove.flagship)) {
        const from = getFlagshipSystem(player);
        const where = from == null ? null : getFlagshipBuildMove(player, ok, canTake(from));
        if (where != null) { return where; }
    }
    // With a Flagship, its cities don't go in the map's slots (campaign rulebook p.22)
    const mapSlots = !(typeof hasFlagship == "function" && hasFlagship(player));
    if (wantsCity != null) {
        const planet = getSystemIds().find(id => mapSlots && ok(id) && isPlanet(id) && getPlanetResource(id) == wantsCity && getEmptySlotCount(id) > 0 && !isControlledByOther(id, player.number) && getMoveSources(player, id).length > 0);
        // Or a gate it may build a city on (Gate Stations) that counts as that type, where it has no
        // piece yet: first when it gives more types it has no city of than the planet would
        const newTypes = id => getGateCityTypes(id).filter(resource => !hasCityOfType(player, resource));
        const gate = getSystemIds().filter(id => ok(id) && isGate(id) && !hasLoyalPiece(id, player.number) && getGateBuildKinds(id, player.number).includes("city")
            && getGateCityTypes(id).includes(wantsCity) && !isControlledByOther(id, player.number) && getMoveSources(player, id).length > 0)
            .sort((a, b) => newTypes(b).length - newTypes(a).length)[0];
        const toGate = () => { const found = move(gate, 1, null, "build"); return found == null ? null : { ...found, why: "to build a gate city there (Gate Stations: " + getGateCityTypes(gate).map(resource => preludeResourceNames[resource]).join(", ") + ")" }; };
        if (gate != null && (planet == null || newTypes(gate).length > 1)) { const found = toGate(); if (found != null) { return found; } }
        if (planet != null) { const found = move(planet, 1, null, "build"); if (found != null) { return { ...found, why: "to build a city" }; } }
        if (gate != null) { const found = toGate(); if (found != null) { return found; } }
    }
    // Closer to a Rival it's after, when none is one Move away
    const approach = getApproachMove(player, ok, canTake);
    if (approach != null) { return approach; }
    // A Fate that roams goes out to open space before guarding a city (#299)
    if (runCampaignHook("roams", player) === true) { const out = getExpansionMove(player, ok, move); if (out != null) { return out; } }
    const unguarded = getUnguardedCity(player, ok);
    if (unguarded != null) { const found = move(unguarded, 1, getCityWorth(player, unguarded), "guard"); if (found != null) { return { ...found, why: getGuardWhy(player, unguarded) }; } }
    // Its cluster's gate, with 2 or more of its buildings there (the user)
    const home = getHomeGate(player);
    if (home != null && ok(home)) {
        const need = Math.max(0, ...getRivalNumbers(player).map(rival => getShips(home, rival).fresh)) + 1 - getShips(home, player.number).fresh;
        const found = move(home, need, null, "gate");
        if (found != null && need > 0 && found.count >= need) { return { ...found, why: "to hold " + getSystemName(home) + ", guarding its buildings in cluster " + getCluster(home) }; }
    }
    // The base game, as it was: an empty planet with a free slot and no Rival pieces, to build on later (#200 phase 3)
    if (!campaignMode) {
        const open = getSystemIds().find(id => ok(id) && isPlanet(id) && getEmptySlotCount(id) > 0 && !hasRivalPieces(id, player) && !hasLoyalPiece(id, player.number) && getMoveSources(player, id).length > 0);
        if (open != null) { const found = move(open, 2, null, "build"); if (found != null && found.count > 0) { return { ...found, why: "to spread out to an open planet, to build there later" }; } }
        return null;
    }
    // A campaign: out into open space (#259, the user): a planet with an empty slot and no Rival pieces,
    // to build on, Blight or not. Blight only means bringing enough ships to stand a Crisis there, and
    // to fight it later. One Move away, or the first of two Moves towards it. Nothing about the turn
    // or chapter: while it has open space it can still reach, this is a Move worth making
    return getExpansionMove(player, ok, move);
}

function getExpansionTargets(player) {
    // Planets it could build on once its ships are there, best first: a type it needs, then less Blight
    const n = player.number;
    return getSystemIds().filter(id => isPlanet(id) && getEmptySlotCount(id) > 0 && !hasRivalPlayerPieces(id, player) && !hasLoyalPiece(id, n)
        && !isControlledByOther(id, n) && !(isOutlawNumber(n) && hasImperialShips(id)))
        .sort((a, b) => getResourceNeed(player, getPlanetResource(b)) - getResourceNeed(player, getPlanetResource(a)) || getExpansionNeed(a) - getExpansionNeed(b));
}

function getExpansionNeed(id) {
    // Ships to send: 2, and more for Blight there (each fresh Blight deals 3 hits in a Crisis, each
    // damaged 1; Imperial ships there take hits first), at most 6
    const blight = getBlight(id);
    const imperial = getSystem(id).imperial != null ? getImperial(id).fresh : 0;
    return Math.min(Math.max(2 + blight.fresh * 2 + blight.damaged - imperial, 2), 6);
}

function getExpansionMove(player, ok, move) {
    const n = player.number;
    const targets = getExpansionTargets(player).filter(ok);
    if (targets.length == 0) { return null; }
    const name = id => getSystemName(id) + (hasBlight(id) ? " (with Blight)" : "");
    // With a Flagship it can't build in the map's slots: it goes there to hold it
    const flagship = typeof hasFlagship == "function" && hasFlagship(player), purpose = flagship ? ", to hold it" : ", to build there";
    // One Move away, with enough ships (any, without Blight, as the base game always did)
    for (const id of targets) {
        const found = move(id, getExpansionNeed(id), null, "build");
        if (found != null && found.count >= (hasBlight(id) ? getExpansionNeed(id) : 1)) { return { ...found, why: "out to open space at " + name(id) + purpose }; }
    }
    // Two Moves away, in a campaign (the base game is as it was): the first, to a system it can reach
    // it from next turn, with the ships it needs there. Its biggest groups first, never from a spot
    // it's settled on
    if (!campaignMode) { return null; }
    const sources = getSystemsWithShips(n).filter(from => getMovableFresh(player, from) > 0 && !isSettledSpot(player, from)).sort((a, b) => getMovableFresh(player, b) - getMovableFresh(player, a));
    for (const id of targets) {
        const need = getExpansionNeed(id);
        for (const from of sources) {
            const mid = getMoveDestinationsWithImperial(from, n).find(step => step != id && ok(step) && getMoveDestinations(step, n).includes(id));
            if (mid == null) { continue; }
            const found = move(mid, need, null, "expand");
            if (found != null && found.from == from && found.count >= need) { return { ...found, why: "heading out to open space at " + name(id) + (flagship ? purpose : purpose + " next turn") }; }
        }
    }
    return null;
}

function isSettledSpot(player, id) {
    // A small group of its ships (1 or 2) on an open planet with a free slot and no Rival pieces:
    // there to build later, so they stay until that changes (#200 phase 3, the user)
    const ships = getShips(id, player.number);
    // Ships on their way to a battle this turn
    if ((movedThisPlan.passing || []).includes(id)) { return false; }
    // Ships holding a gate that stops Rival Catapults to its buildings stay while that's so (the user)
    if (isGate(id)) { return getController(id) == player.number && getGateHoldValue(player, id).count > 0; }
    // With a Flagship it can't build in the map's slots, so it has nothing to wait for (campaign rulebook p.22)
    if (typeof hasFlagship == "function" && hasFlagship(player)) { return false; }
    // The base game, as it was
    if (!campaignMode) { return isPlanet(id) && getEmptySlotCount(id) > 0 && !hasRivalPieces(id, player) && ships.fresh + ships.damaged > 0 && ships.fresh + ships.damaged <= 2; }
    // A campaign: ships sent out to open space (#259) stay until they've built there, as many as it sent
    const settlers = getBuildings(id, player.number).length == 0 ? getExpansionNeed(id) : 2;
    return isPlanet(id) && getEmptySlotCount(id) > 0 && !hasRivalPlayerPieces(id, player) && ships.fresh + ships.damaged > 0 && ships.fresh + ships.damaged <= settlers;
}

function getSettlerCount(player, id) {
    // A campaign: of a bigger group on an open planet it hasn't built on yet, the fresh ships that stay
    // to build there, as many as it would send (#281: 3 ships at 2h, one more than it needed, all went
    // on to the next open planet each turn and never built). 0 anywhere else
    // A Free building there doesn't stop it building in the empty slot
    if (!campaignMode || (typeof hasFlagship == "function" && hasFlagship(player)) || !isPlanet(id) || getEmptySlotCount(id) == 0 || getRivalShipCount(id, player.number) > 0 || isControlledByOther(id, player.number) || getBuildings(id, player.number).length > 0) { return 0; }
    return Math.min(getShips(id, player.number).fresh, getExpansionNeed(id));
}

function getMoveWhy(where) {
    const why = { "to battle": "to set up the Battle", "to a Rival's city": "to take control of a Rival's city and tax it", "to build a city": "to build a city there" }[where.why];
    return why || where.why;
}

// One ship per starport each turn (rulebook p.12, #227). Kept on the board, so its copies used for
// planning (withBoardCopy) count the ships a plan builds too: { turn, players: { number: [system] } }

function getBuildTurnKey() {
    return (typeof campaign != "undefined" && campaign != null ? campaign.act + ":" : "") + roundNumber + ":" + turnNumber;
}

function getShipsBuiltAt(player) {
    const built = board.shipsBuilt;
    return built != null && built.turn == getBuildTurnKey() ? (built.players[player.number] || []) : [];
}

function noteShipBuiltAt(player, system) {
    if (board.shipsBuilt == null || board.shipsBuilt.turn != getBuildTurnKey()) { board.shipsBuilt = { turn: getBuildTurnKey(), players: {} }; }
    board.shipsBuilt.players[player.number] = getShipsBuiltAt(player).concat(system);
}

function getFreeShipStarports(player) {
    // Its starports that haven't built a ship this turn
    return getShipStarports(player).filter(id => !getShipsBuiltAt(player).includes(id));
}

function getBotBuildText(where) {
    // e.g. "Build a starport as its Ship Crane Upgrade", "Build a ship at its Flagship at 2 ⬢",
    // "Build a ship at the Free starport at 4 ▲"
    if (where.kind == "flagshipPiece") { return "Build " + where.text; }
    if (where.kind == "freeBuilding") { return "Build a Free " + where.building + " at " + getSystemName(where.system); }
    if (where.kind == "ship") {
        const free = !where.atFlagship && getBoardBuildings(where.player != null ? where.player : -1, "starport").length == 0 && getBuildings(where.system, freeOwner, "starport").length > 0;
        return "Build a ship at " + (where.atFlagship ? "its Flagship at " : free ? "the Free starport at " : "") + getSystemName(where.system);
    }
    return "Build a " + where.kind + " at " + getSystemName(where.system);
}

function getBotFlagshipShipPlace(player) {
    // A ship at its Flagship (1 a turn, 2 with a Ship Crane), else at a starport, a Free one it
    // controls too (campaign rulebook pp.15, 22)
    const system = getFlagshipSystem(player);
    const atFlagship = getShipsBuiltAt(player).filter(id => id == "flagship").length;
    if (system != null && atFlagship < getFlagshipShipLimit(player)) { return { system: system, kind: "ship", atFlagship: true, reason: "" }; }
    const port = getFreeShipStarports(player)[0];
    return port != null ? { system: port, kind: "ship", player: player.number, reason: "" } : null;
}

function chooseBoardBuild(player) {
    // { system, kind, resource }: what the Build window would choose, at a place on the board
    const choice = getBuildChoice(player, getBoardSlotResources(player));
    // Book of Liberation: a Free city (campaign/liberation.js)
    const freeBuild = typeof chooseFreeBuild == "function" ? chooseFreeBuild(player) : null;
    if (freeBuild != null) { return freeBuild; }
    // A campaign Flagship (campaign/flagships.js, rulebook p.22): cities and starports go on its board,
    // an Upgrade or Armor wherever its Flagship's planet allows one (its only way to add buildings: the
    // map's slots don't count for it), otherwise a ship at its Flagship or a starport
    if (typeof hasFlagship == "function" && hasFlagship(player)) {
        const piece = chooseBotFlagshipBuild(player);
        if (piece != null) { return { ...piece, reason: "" }; }
        const ship = getShipSupply(player) > 0 ? getBotFlagshipShipPlace(player) : null;
        if (ship != null) { return ship; }
    }
    const buildable = getBuildableSystems(player.number);
    // Where it controls the system, the Empire's too for a Regent with pieces there (the Presence
    // Law, campaign rulebook p.10), its building comes in fresh
    const mine = id => (getControllerFor(id, player.number) == player.number ? 2 : 0) + (isControlledByOther(id, player.number) ? -2 : 0);
    if (choice.build == "city") {
        // A gate city (Gate Stations) counts as every city type in its cluster: better the more
        // types it doesn't have a city of yet
        const cityHere = id => isPlanet(id) ? getPlanetResource(id) == choice.resource : getGateBuildKinds(id, player.number).includes("city") && getGateCityTypes(id).includes(choice.resource);
        const newTypes = id => getCityTypes(id).filter(resource => !hasCityOfType(player, resource)).length;
        // Prospectors: planets with no Loyal piece too
        let system = buildable.concat(getExtraCitySystems(player.number)).filter(cityHere).sort((a, b) => newTypes(b) - newTypes(a) || mine(b) - mine(a))[0];
        // Cloud Cities, when there's no slot of that type
        const cloud = system == null ? getCloudCitySystems(player).find(id => getPlanetResource(id) == choice.resource) : null;
        if (cloud != null) { return { system: cloud, kind: "city", cloud: true, resource: choice.resource, reason: choice.reason + " Outside the slots (Cloud Cities: costs 1 " + preludeResourceNames[choice.resource] + ")." }; }
        const gateWhy = system != null && isGate(system) ? " A gate city counts as every city type in its cluster (Gate Stations): " + getCityTypes(system).map(resource => preludeResourceNames[resource]).join(", ") + "." : "";
        if (system != null) { return { system: system, kind: "city", resource: choice.resource, reason: choice.reason + gateWhy }; }
    }
    if (getStarportSupply(player) > 0 && (choice.build == "starport" || (choice.build != "ship" && buildable.length > 0))) {
        // A gate only with Gate Ports
        const system = buildable.filter(id => isPlanet(id) || getGateBuildKinds(id, player.number).includes("starport"))
            .sort((a, b) => mine(b) - mine(a) || getShips(b, player.number).fresh - getShips(a, player.number).fresh)[0];
        if (system != null) { return { system: system, kind: "starport", reason: choice.reason }; }
    }
    // A ship only with one left in its supply (#160)
    // Empath's Bond: at any starport (leaderrules.js)
    // Not a starport that has built a ship this turn (#227)
    const starport = getShipSupply(player) > 0 ? getFreeShipStarports(player)[0] : null;
    if (starport != null) { return { system: starport, kind: "ship", reason: choice.reason }; }
    // It wanted a ship but can't build one: a starport or city where there's room, rather than
    // nothing (#247)
    // Only a building it has left: 5 cities and 5 starports each
    const kindAt = id => !isPlanet(id) ? getGateBuildKinds(id, player.number)[0]
        : hasBuildingLeft(player, "city") && (!hasCityOfType(player, getPlanetResource(id)) || !hasBuildingLeft(player, "starport")) ? "city" : hasBuildingLeft(player, "starport") ? "starport" : null;
    const room = buildable.filter(id => kindAt(id) != null).sort((a, b) => mine(b) - mine(a))[0];
    if (room != null) {
        return { system: room, kind: kindAt(room), resource: isPlanet(room) ? getPlanetResource(room) : null, reason: "Nothing better to build" };
    }
    return null;
}

function chooseGateShips(player) {
    // Gatekeepers: the gates it places a ship in, as many as its supply has (#303). Too few for them
    // all: where the ship takes control first, then where it has none, then where Rivals are
    const n = player.number;
    const rivals = id => players.filter(other => other !== player).reduce((most, other) => Math.max(most, getShips(id, other.number).fresh), (getImperial(id) || { fresh: 0 }).fresh);
    const score = id => (getShips(id, n).fresh <= rivals(id) && getShips(id, n).fresh + 1 > rivals(id) ? 4 : 0)
        + (getShips(id, n).fresh + getShips(id, n).damaged == 0 ? 2 : 0) + (rivals(id) > 0 ? 1 : 0);
    const gates = getSystemIds().filter(isGate);
    return gates.slice().sort((a, b) => score(b) - score(a)).slice(0, getShipSupply(player)).sort((a, b) => gates.indexOf(a) - gates.indexOf(b));
}

function applyBoardStep(player, where) {
    // A step's effect on the board
    if (where == null) { return; }
    if (where.from != null) {
        // Fresh and damaged ships (#214)
        // Whether it controls where its ships leave from, before they go (Witnesses, campaign/fateboard.js)
        const controlledFrom = typeof controlsForTokens == "function" && controlsForTokens(player, where.from);
        // The Gate Wraith: what it Catapults with, before its ships leave (campaign/gatewraith.js)
        // A Slipstream Drive Move (campaign/flagships.js) Catapults with its Flagship's Upgrade
        const breakSource = where.breakGate == null || typeof getCatapultSource != "function" ? undefined : where.slipstream ? { slipstream: true } : getCatapultSource(player, where.from);
        moveShips(where.from, where.to, player.number, where.count, Math.min(where.damaged || 0, getShips(where.from, player.number).damaged));
        if (where.blight != null) { moveBlight(where.from, where.to, where.blight.fresh, where.blight.damaged); }
        // Imperial ships going with them (#238), as many of those noted as are there
        if (where.imperial != null && getSystem(where.from).imperial != null) {
            const there = getImperial(where.from);
            moveImperial(where.from, where.to, Math.min(where.imperial.fresh, there.fresh), Math.min(where.imperial.damaged, there.damaged));
        }
        // Its campaign Flagship goes with its fleet (campaign/flagships.js)
        // Not with a Slipstream Drive move of other ships (campaign/flagships.js)
        if (player.flagship != null && hasFlagshipAt(where.from, player.number) && !where.noFlagship) { moveFlagship(player, where.from, where.to); }
        // Its campaign tokens that go with its ships, such as Witnesses (campaign/fateboard.js)
        if (typeof carryFateTokens == "function") { carryFateTokens(player, where.from, where.to, controlledFrom); }
        // The Gate Wraith's Catapult into its cluster's gate collapses it (campaign/gatewraith.js)
        if (where.breakGate != null && typeof breakGate == "function") { where.breakText = breakGate(player, where.from, where.breakGate, breakSource); }
    }
    if (where.kind == "city" || where.kind == "starport") {
        // Cloud Cities: outside the slots, for 1 resource of the planet's type (leaderrules.js)
        if (placeBuilding(where.system, player.number, where.kind, isBuiltDamaged(where.system, player.number, where.kind), where.cloud === true) && where.cloud) {
            const resource = getPlanetResource(where.system);
            setPlayerResource(player, resource, Math.max(player[resource + "Value"] - 1, 0));
        }
    }
    // Book of Liberation (campaign/liberation.js)
    if (where.kind == "freeBuilding") { buildFreeBuilding(player, where.system, where.building, isBuiltDamaged(where.system, player.number, where.building)); }
    if (where.kind == "ship") { addShips(where.system, player.number, 1, isBuiltDamaged(where.system, player.number, "ship")); noteShipBuiltAt(player, where.atFlagship ? "flagship" : where.system); }
    // On its Flagship board (campaign/flagships.js)
    // (The panel follows when the step is completed: syncPanelFromBoard)
    if (where.kind == "flagshipPiece" && player.flagship != null && player.flagship.slots[where.slot][where.part] == null) {
        player.flagship.slots[where.slot][where.part] = { kind: where.build, damaged: where.damaged === true };
    }
    // Guild cards that place ships (#197): 1 in each gate in play, or some in one system
    // No more than its supply has (#303)
    if (where.kind == "gateShips") { (where.gates || chooseGateShips(player)).forEach(id => { if (getShipSupply(player) > 0) { addShips(id, player.number, 1); } }); }
    // Rogue Admirals: Imperial ships (prelude.js, #297)
    if (where.kind == "placeShips") { if (where.imperial) { placeGuildShipsOnBoard(player, where.system, where.count, true); } else { addShips(where.system, player.number, Math.min(where.count, getShipSupply(player))); } }
    if (where.kind == "repair") {
        // A Regent's Imperial ship (campaign rulebook p.10)
        if (where.imperial === true) { repairImperial(where.system); }
        else if (where.blight === true) { repairBlight(where.system); }
        else if (where.token != null) { runCampaignHook("repairToken", where.system, player.number, where.token, false); }
        // Its Flagship's Upgrade or Armor, or a Free building it controls (campaign rulebook pp.15, 22)
        else if (where.flagshipSlot != null) { const piece = player.flagship != null ? player.flagship.slots[where.flagshipSlot][where.flagshipPart] : null; if (piece != null) { piece.damaged = false; } }
        else if (where.freeBuilding != null) { repairFreeBuilding(where.system, where.freeBuilding); }
        else if (getShips(where.system, player.number).damaged > 0) { removeShips(where.system, player.number, 1, true); addShips(where.system, player.number, 1); }
        else { setBuildingDamaged(where.system, player.number, where.building, false); }
    }
}

function getDamagedPieceCount(player) {
    // Its damaged ships and buildings on the board once its prelude is done: how many Repairs
    // are any use (#211)
    return withBoardCopy(() => {
        getBotPreludeSpent(player).filter(offer => offer.where != null && !offer.applied).forEach(offer => applyBoardStep(player, offer.where));
        return getSystemIds().reduce((total, id) => total + getShips(id, player.number).damaged, 0) + getBoardBuildings(player.number).filter(building => building.damaged).length
            // A Regent's damaged Imperial ships where it has pieces (campaign rulebook p.10)
            + getImperialRepairSystems(player.number).reduce((total, id) => total + getImperial(id).damaged, 0)
            // Its Flagship's damaged pieces, and damaged Free buildings it controls
            + (typeof hasFlagship == "function" && hasFlagship(player) ? getFlagshipDamagedPieces(player).length : 0)
            + getFreeRepairOptions(player.number).reduce((total, item) => total + getBuildings(item.system, freeOwner, item.kind).filter(building => building.damaged).length, 0)
            // Blight it wants fresh (campaign/blightcards.js), and its Banners and Bunkers (campaign/hegemon.js)
            + (runCampaignHook("blightToRepair", player) || []).length + (runCampaignHook("tokensToRepair", player) || []).length;
    });
}

function getDamagedPiece(player) {
    // Something of its to repair: a damaged ship first, then a building, then (a Regent) an
    // Imperial ship where it has pieces, which then holds the system for the Empire again
    // Blight its Fate wants fresh comes before them (campaign/blightcards.js)
    const blight = (runCampaignHook("blightToRepair", player) || [])[0];
    if (blight != null) { return { system: blight, kind: "repair", blight: true, piece: "a damaged Blight" }; }
    const ship = getSystemIds().find(id => getShips(id, player.number).damaged > 0);
    if (ship != null) { return { system: ship, kind: "repair", piece: "a damaged ship" }; }
    const building = getBoardBuildings(player.number).find(item => item.damaged);
    if (building != null) { return { system: building.system, kind: "repair", building: building.kind, piece: "its damaged " + building.kind }; }
    // Its Banner or Bunker: the Intermission destroys a damaged one (campaign/hegemon.js)
    const token = (runCampaignHook("tokensToRepair", player) || [])[0];
    if (token != null) { return { system: token.system, kind: "repair", token: token.token, piece: "its damaged " + (token.token == "banner" ? "Banner" : "Bunker") }; }
    // Its Flagship's Upgrade or Armor (its dice, slots and benefits), then a Free building it controls
    const flagshipPiece = typeof hasFlagship == "function" && hasFlagship(player) ? getFlagshipDamagedPieces(player)[0] : null;
    if (flagshipPiece != null) { return { system: getFlagshipSystem(player), kind: "repair", flagshipSlot: flagshipPiece.slot, flagshipPart: flagshipPiece.part, piece: "its Flagship's " + flagshipPiece.name + " " + (flagshipPiece.part == "armor" ? "Armor" : "Upgrade") }; }
    const free = getFreeRepairOptions(player.number)[0];
    if (free != null) { return { system: free.system, kind: "repair", freeBuilding: free.kind, piece: "a damaged Free " + free.kind }; }
    const imperial = getImperialRepairSystems(player.number)[0];
    return imperial != null ? { system: imperial, kind: "repair", imperial: true, piece: "a damaged Imperial ship" } : null;
}

function placeBoardPlan(player, plan) {
    // Adds where to each step, and says it in the step's name
    const battleStep = plan.find(step => step.action == "battle");
    const target = battleStep != null ? getBattleTarget(player) : null;
    const targetNumber = target != null && typeof target.player.number == "number" ? target.player.number : null;
    // Ships that move in this plan stay there, unless they went to battle (#259)
    const movedBefore = movedThisPlan;
    movedThisPlan = {};
    try { withBoardCopy(() => {
        // Its prelude's Moves, Builds and ship placements come first (#197)
        getBotPreludeSpent(player).filter(offer => offer.where != null && !offer.applied && canCompleteBotStep(offer)).forEach(offer => { applyBoardStep(player, offer.where); noteMovedThisPlan(offer.where); });
        // And its Lore actions that change the board, but Fire Rifles, whose hits aren't known yet
        getBotGuildSpent(player).filter(offer => isLoreBoardStep(offer.where) && offer.where.kind != "rifles" && !offer.applied).forEach(offer => applyLoreBoardStep(player, offer.where));
        // Systems it has moved ships out of this turn: never back into them (#197)
        const movedFrom = getBotPreludeSpent(player).filter(offer => offer.where != null && offer.where.from != null).map(offer => offer.where.from);
        const taxedCities = [];
        plan.forEach(step => {
            let where = null;
            if (step.action == "move") {
                // To the Free States, the Blight or the Empire it's going after, if it isn't there yet
                const special = getSpecialTargetSystem(player);
                if (special != null && targetNumber == null && getShips(special, player.number).fresh == 0) {
                    const from = getMoveSources(player, special)[0];
                    if (from != null) { where = addDamagedShips(player, { from: from, to: special, count: getShips(from, player.number).fresh, why: "to battle" }); }
                }
                if (where == null) { where = chooseBoardMove(player, targetNumber, getNewCityResource(player), movedFrom); }
                // Its reason is where it's going and why
                if (where != null) { if (!isBlightOnlyMove(where)) { movedFrom.push(where.from); } step.text = getBotMoveText(player, where) + " (" + getMoveWhy(where) + ")"; }
                // Nothing useful on the board: say so rather than leave it vague (#197)
                else { step.text = "No Move: the board has nowhere useful to go, so skip this action"; }
            } else if (step.action == "build") {
                where = chooseBoardBuild(player);
                if (where != null) { step.text = (where.kind == "freeBuilding" ? step.text : step.text.replace(/ [(]a Free city [^)]*[)]/, "")).replace(/^Build/, getBotBuildText(where)); }
                // Nowhere left: say so (#227: each starport builds one ship a turn)
                else { step.text = "No Build: the board has nowhere left to build this turn (each starport builds one ship a turn), so skip this action"; }
            } else if (step.action == "battle" && targetNumber != null) {
                const system = getBattleSystem(player, targetNumber);
                if (system != null) { where = { system: system, battle: targetNumber }; }
            } else if (step.action == "battle" && getSpecialTargetSystem(player) != null) {
                // Where its ships (or the Imperial ships it commands) still are, after the Moves before it (#304)
                const places = getBattlePlacesFor(player, { campaignDefender: player.campaignTarget.kind });
                const system = places.includes(getSpecialTargetSystem(player)) ? getSpecialTargetSystem(player) : places[0];
                if (system != null) { where = { system: system, battle: player.campaignTarget.kind }; }
            } else if (step.action == "tax") {
                // "Tax a Rival's fuel city" for the Anarchist
                const resource = (step.text.match(/Tax (?:its|a Rival's) (\w+) city/) || [])[1];
                // A Rival's city: the leader's first, capturing their agent (#200)
                const leader = getLeader(player);
                // Each city once a turn, a gate city too whichever type it's taxed for (Gate Stations)
                // Warlord's Cruelty and Overseer (Ruthless) may tax a city again: then the same one will do
                const again = canTaxCityAgain(player) || hasLeader(player, 10);
                // The Open Economy: some cities may be taxed again
                const cities = getTaxableCities(player.number).filter(item => again || !taxedCities.includes(item.system + ":" + item.owner) || canTaxAgain(player, item));
                const rivalCities = cities.filter(item => item.owner != player.number)
                    .sort((a, b) => Number(leader != null && b.owner == leader.number) - Number(leader != null && a.owner == leader.number) || getResourceNeed(player, b.resource) - getResourceNeed(player, a.resource));
                // A planet city of that type before a gate city, which it may need for another type;
                // then a Rival's of that type, any Rival's, and an empty slot (Anarchist, #253)
                const matches = item => resource == null || preludeResourceNames[item.resource].toLowerCase() == resource;
                const slots = cities.filter(item => item.slot && (again || !taxedCities.includes(item.system + ":slot")))
                    .sort((a, b) => Number(matches(b)) - Number(matches(a)) || getResourceNeed(player, b.resource) - getResourceNeed(player, a.resource));
                const city = cities.filter(item => item.owner == player.number && !item.slot && matches(item)).sort((a, b) => Number(a.gate) - Number(b.gate))[0]
                    || rivalCities.find(matches) || rivalCities[0] || slots[0];
                if (city != null) {
                    taxedCities.push(city.system + ":" + (city.slot ? "slot" : city.owner));
                    where = { system: city.system, tax: true, owner: city.owner, resource: city.resource, noCapture: city.noCapture === true, slot: city.slot === true };
                    // Say what it really taxes, if the board had a different one (#253)
                    const name = preludeResourceNames[city.resource].toLowerCase();
                    const what = city.slot ? "Tax an empty " + name + " slot" : city.owner == player.number ? (city.gate ? "Tax its gate city" : "Tax its " + name + " city") : "Tax a Rival's " + name + " city";
                    step.text = step.text.replace(/^Tax[^(]*?(?= \(|$)/, () => what + " at " + getSystemName(city.system) + (city.gate ? " for " + preludeResourceNames[city.resource] : ""));
                }
            } else if (step.action == "repair") {
                where = getDamagedPiece(player);
                if (where != null) { step.text = step.text.replace(/^Repair/, "Repair " + where.piece + " at " + getSystemName(where.system)); }
            }
            step.where = where;
            applyBoardStep(player, where);
            if (step.action == "move") { noteMovedThisPlan(where); }
        });
    }); } finally { movedThisPlan = movedBefore; }
    // A Battle placed against a different Rival from the one its reason names (that one out of reach this
    // turn): just the Battle, the turn window giving the reason for the Rival it really battles (#274, the user)
    plan.filter(step => step.action == "battle" && step.where != null && typeof step.where.battle == "number" && step.text).forEach(step => {
        const named = /Player (\d+)/.exec(step.text);
        if (named != null && Number(named[1]) != step.where.battle) { step.text = "Battle"; }
    });
    // A Move out of the battle's system comes after the Battle, so all its ships roll dice first, then
    // it moves out with what's left (#215)
    // Steps with nowhere on the board take another action its card allows (#235), which can be a Battle
    // too, so its Moves out come after that one as well (#304)
    return putBattlesFirst(fillIdleSteps(player, putBattlesFirst(plan)));
}

function putBattlesFirst(plan) {
    // Each Move out of a battle's system goes after that Battle, unless it takes ships to another one
    const isPlaced = step => step.action == "battle" && step.where != null && step.where.system != null && !step.applied;
    let ordered = plan.slice();
    plan.filter(isPlaced).forEach(battle => {
        const others = ordered.filter(step => isPlaced(step) && step.where.system != battle.where.system).map(step => step.where.system);
        const late = ordered.slice(0, ordered.indexOf(battle)).filter(step => step.action == "move" && !step.applied && step.where != null && step.where.from == battle.where.system && !others.includes(step.where.to));
        if (late.length == 0) { return; }
        const rest = ordered.filter(step => !late.includes(step));
        rest.splice(rest.indexOf(battle) + 1, 0, ...late);
        late.filter(step => !/, after the Battle\)$/.test(step.text)).forEach(step => { step.text = step.text.replace(/\)$/, ", after the Battle)"); });
        ordered = rest;
    });
    return ordered;
}

// #235 (the user): never skip an action its card could still take. A step with nowhere on the board
// (a Move, Build or Battle that found no place, or an empty plan) takes the best thing it can still do:
// a battle it can win now, Build, Repair, Secure, Influence, then a Move towards a Rival or its own
// starport

function getFallbackMove(player, used = []) {
    // Its biggest group of fresh ships, one step nearer the closest Rival pieces (or its own
    // starport); null with nowhere to go
    const n = player.number;
    const rivalPieces = getSystemIds().filter(id => players.some(other => other !== player && hasShipsOrBuildings(id, other.number)));
    const ownPorts = getBoardBuildings(n, "starport").map(port => port.system);
    const distance = (from, targets) => {
        if (targets.includes(from)) { return 0; }
        let seen = new Set([from]), frontier = [from], steps = 0;
        while (frontier.length > 0 && steps < 12) {
            steps++;
            frontier = frontier.flatMap(id => getAdjacent(id)).filter(id => !seen.has(id));
            frontier.forEach(id => seen.add(id));
            if (frontier.some(id => targets.includes(id))) { return steps; }
        }
        return 99;
    };
    // A Rival's building with no ships guarding it, and a gate no one controls (to hold it): the user, 2026-11-29
    const unguarded = id => players.some(other => other !== player && getBuildings(id, other.number).length > 0 && getShips(id, other.number).fresh + getShips(id, other.number).damaged == 0);
    const openGate = id => isGate(id) && getController(id) == null;
    // It leaves 1 ship guarding its own buildings, unless it's going somewhere worth more: a Rival's
    // unguarded building or a gate to hold (#235, the user's save)
    const guard = from => getBuildings(from, n).length > 0 ? 1 : 0;
    const options = getSystemsWithShips(n).filter(from => getShips(from, n).fresh > 0 && !used.includes(from)).flatMap(from =>
        getMoveDestinationsWithImperial(from, n).map(to => {
            const rival = distance(to, rivalPieces), port = distance(to, ownPorts);
            const kind = unguarded(to) ? 3 : openGate(to) ? 2 : Math.min(distance(from, rivalPieces) - rival, 99) > 0 ? 1 : (port == 0 && !ownPorts.includes(from) ? 0 : -1);
            // Not ships held where they are for a reason (#287)
            return { from: from, to: to, count: getShips(from, n).fresh - Math.max(kind >= 2 ? 0 : guard(from), getHeldFresh(player, from, "other", to), getFateHoldCount(player, from)), kind: kind, rival: rival };
        }))
        .filter(option => option.kind >= 0 && option.count > 0)
        // Not leaving one of its cities open to a Rival fleet in reach, for a Move with nothing better to do (#312):
        // as many as can go without that, its Imperial ships counted
        .map(option => { let count = option.count; while (count > 0 && getOpenedGap(player, option.from, count, getImperialEscort(player, { ...option, count: count, why: "" })) > 0) { count--; } return { ...option, count: count }; })
        .filter(option => option.count > 0);
    options.sort((a, b) => b.kind - a.kind || a.rival - b.rival || b.count - a.count);
    const best = options[0];
    if (best != null) {
        const why = ["to its own starport", "closer to its Rivals, for a battle later", "to hold the gate", "to a Rival's building with no ships guarding it"][best.kind];
        return addDamagedShips(player, { from: best.from, to: best.to, count: best.count, why: why });
    }
    // Damaged ships on their own: to its own starport, or to its fleet, so they aren't easy Trophies
    const fleet = getSystemsWithShips(n).filter(id => getShips(id, n).fresh > 0);
    const damaged = getSystemsWithShips(n).filter(from => getShips(from, n).fresh == 0 && getShips(from, n).damaged > 0 && !used.includes(from)).flatMap(from =>
        getMoveDestinationsWithImperial(from, n, 0).filter(to => ownPorts.includes(to) || fleet.includes(to)).map(to => ({ from: from, to: to, count: 0, damaged: getShips(from, n).damaged, why: ownPorts.includes(to) ? "damaged ships to its own starport, to repair" : "damaged ships to join its fleet" })));
    return damaged[0] || null;
}

function isIdleStep(step) {
    if (step.applied) { return false; }
    if (step.action == "none") { return true; }
    // "No Secure / No Influence: nothing in the Court worth it" (turnplan.js)
    if ((step.action == "secure" || step.action == "influence") && step.skip) { return true; }
    // A Move, Build or Repair that found no place on the board (a Tax keeps its city to tax, from the panel)
    if (["move", "build", "repair"].includes(step.action) && step.where == null) { return true; }
    return step.action == "battle" && (step.where == null || step.where.system == null);
}

function fillIdleSteps(player, plan) {
    if (player.isHuman) { return plan; }
    const play = getBotPlay(player);
    if (play == null) { return plan; }
    // Not an action its campaign Fate avoids, such as the Pacifist's battles (campaignhooks.js)
    const avoids = action => { const steer = runCampaignHook("planSteer", player, action); return (steer != null && steer.avoid) || runCampaignHook("avoidsAction", player, action) === true; };
    const actions = play.actions.split(",").filter(action => !avoids(action));
    const usedCards = plan.filter(step => step.card != null).map(step => step.card);
    const movedFrom = plan.filter(step => step.where != null && step.where.from != null).map(step => step.where.from);
    // Builds already in its plan count: a starport builds one ship a turn (#240)
    const builtAt = plan.filter(step => step.action == "build" && step.where != null && step.where.system != null).map(step => step.where.system + step.where.kind);
    const taxed = plan.filter(step => step.where != null && step.where.tax).map(step => step.where.system + ":" + step.where.owner);
    const nothingBetter = "nothing better to do with this action";
    // Its agents left once the plan's other Influences are placed (#300). null: the Court isn't entered
    const agentsFree = () => {
        const left = getAgentsLeft(player);
        return left == null ? null : left - plan.filter(other => other.action == "influence" && !other.applied && !other.skip).length;
    };
    const canInfluence = () => !hasNoAgents(player) && (agentsFree() == null || agentsFree() > 0);
    plan.forEach(step => {
        if (!isIdleStep(step)) { return; }
        // A battle it can win where its ships already are
        // (A Battle step whose target can't be reached battles another Rival it can, keeping its reason)
        if (actions.includes("battle") || (step.action == "battle" && !avoids("battle"))) {
            // After its prelude's Moves, and those that take ships to its plan's other battles (#304)
            const { rival, system } = withBoardCopy(() => {
                getBotPreludeSpent(player).filter(offer => offer.where != null && offer.where.from != null && !offer.applied).forEach(offer => applyBoardStep(player, offer.where));
                const battles = plan.filter(other => other !== step && other.action == "battle" && other.where != null).map(other => other.where.system);
                plan.filter(other => other.action == "move" && !other.applied && other.where != null && battles.includes(other.where.to)).forEach(other => applyBoardStep(player, other.where));
                const found = players.find(other => other !== player && typeof other.number == "number" && canFightNow(player, other));
                return { rival: found, system: found != null ? getBattleSystem(player, found.number) : null };
            });
            // Its reason kept only when it's about this Rival: a reason naming another one it couldn't
            // reach now is just the Battle, with this Rival's reason in the turn window (#274, the user)
            if (system != null) {
                const named = step.action == "battle" && step.text ? /Player (\d+)/.exec(step.text) : null;
                const keep = step.action == "battle" && step.text && (named == null || Number(named[1]) == rival.number);
                const text = keep ? step.text : step.action == "battle" && named != null ? "Battle" : "Battle (" + nothingBetter + ")";
                Object.assign(step, { action: "battle", where: { system: system, battle: rival.number }, text: text, skip: false });
                return;
            }
        }
        if (actions.includes("build")) {
            // With its plan's Builds not yet done on the board first, so it doesn't build at the same
            // starport again (#240)
            const where = withBoardCopy(() => {
                plan.filter(other => other !== step && other.action == "build" && other.where != null && !other.applied).forEach(other => applyBoardStep(player, other.where));
                return chooseBoardBuild(player);
            });
            if (where != null && !builtAt.includes(where.system + where.kind)) {
                builtAt.push(where.system + where.kind);
                Object.assign(step, { action: "build", where: where, skip: false, text: (where.kind == "ship" ? "Build a ship at " + getSystemName(where.system) : getBotBuildText(where)) + " (" + nothingBetter + ")" });
                return;
            }
        }
        if (actions.includes("repair")) {
            const where = getDamagedPiece(player);
            if (where != null) { Object.assign(step, { action: "repair", where: where, skip: false, text: "Repair " + where.piece + " at " + getSystemName(where.system) + " (" + nothingBetter + ")" }); return; }
        }
        // Room for it once the plan's other Taxes are in (#273): its slots as they'll be, or a resource it's
        // chasing that replaces one it needs less
        const taxesPlanned = plan.filter(other => other !== step && other.action == "tax" && !other.applied && !other.skip && other.where != null && other.where.tax).length;
        const roomLeft = getEmptySlots(player) - taxesPlanned;
        const hasRoom = resource => roomLeft > 0 || (getResourceNeed(player, resource) == 2 && -roomLeft < getReplaceableCount(player));
        if (actions.includes("tax")) {
            // Its own city first, then a Rival's it controls (capturing an agent)
            const city = getTaxableCities(player.number).filter(item => !item.slot && getResourceSupply(item.resource) > 0 && (!taxed.includes(item.system + ":" + item.owner) || canTaxAgain(player, item)) && hasRoom(item.resource))
                .sort((a, b) => Number(b.owner == player.number) - Number(a.owner == player.number) || getResourceNeed(player, b.resource) - getResourceNeed(player, a.resource))[0];
            if (city != null) {
                taxed.push(city.system + ":" + city.owner);
                Object.assign(step, { action: "tax", skip: false, where: { system: city.system, tax: true, owner: city.owner, resource: city.resource, noCapture: city.noCapture === true },
                    text: "Tax " + (city.owner == player.number ? "its " : "Player " + city.owner + "'s ") + preludeResourceNames[city.resource].toLowerCase() + " city at " + getSystemName(city.system) + " (" + nothingBetter + ")" });
                return;
            }
        }
        if (actions.includes("secure") && isMarketKnown()) {
            const entry = getCardsToSecure(player).find(card => !usedCards.includes(card.number));
            if (entry != null) {
                usedCards.push(entry.number);
                Object.assign(step, { action: "secure", where: null, card: entry.number, skip: false, hints: [], text: "Secure " + getCourtCard(entry.number).name + " (" + nothingBetter + ")" });
                return;
            }
        }
        if (actions.includes("influence") && canInfluence()) {
            // A card worth an agent, or else the open card it has most agents on
            // Even a card it already has the most agents on, or one it's influencing already this turn:
            // an agent there helps it secure it, rather than missing the action (#247)
            // An empty card first, to secure later, rather than one Rivals are fighting over (#286, the user)
            const empty = card => courtMarket.includes(card) && players.every(other => getMarketAgents(card, other) == 0);
            const open = courtMarket.filter(card => !isMarketCardClosed(card)).sort((a, b) => Number(empty(b)) - Number(empty(a)) || getMarketAgents(b, player) - getMarketAgents(a, player));
            const entry = !isMarketKnown() ? null : (getCardsToInfluence(player).find(card => !usedCards.includes(card.number))
                || open.find(card => !usedCards.includes(card.number)) || open[0]);
            if (entry != null || !isMarketKnown()) {
                if (entry != null) { usedCards.push(entry.number); }
                Object.assign(step, { action: "influence", where: null, card: entry != null ? entry.number : undefined, skip: false, hints: [],
                    text: "Influence" + (entry != null ? " " + getCourtCard(entry.number).name : " a Court card") + " (" + nothingBetter + ")" });
                return;
            }
        }
        if (actions.includes("move")) {
            const where = getFallbackMove(player, movedFrom);
            if (where != null) {
                movedFrom.push(where.from);
                Object.assign(step, { action: "move", where: where, skip: false, text: getBotMoveText(player, where) + " (" + getMoveWhy(where) + "; " + nothingBetter + ")" });
                return;
            }
        }
        // Really nothing: a Battle with nowhere to fight says so
        if (step.action == "battle") { Object.assign(step, { where: null, skip: true, text: "No Battle: nowhere its ships can reach a Rival at good odds, so skip this action" }); }
    });
    // Out of agents for the rest: say so once (#300, the user)
    const idle = plan.filter(step => step.action == "none" && !step.skip && step.text == "");
    if (idle.length > 0 && idle.length < plan.length && actions.includes("influence") && !canInfluence()) {
        Object.assign(idle[0], { skip: true, text: "Nothing to do with its other " + (idle.length == 1 ? "action" : idle.length + " actions") + ": no agents left to Influence" });
        // After what it can do
        plan = plan.filter(step => step !== idle[0]).concat(idle[0]);
    }
    // A left-over action with nothing to do at all isn't listed
    const kept = plan.filter(step => !(step.action == "none" && !step.skip && step.text == ""));
    // Never an empty plan: say why there's nothing (#235, the user's save)
    if (kept.length == 0 && plan.length > 0) {
        const why = actions.filter((action, index) => actions.indexOf(action) == index).map(action => ({
            move: "no Move the board allows", battle: "no Rival its ships can reach at good odds", build: "nowhere to build", repair: "nothing damaged to repair",
            secure: "no Court card it can secure", influence: hasNoAgents(player) ? "no agents left" : "no Court card to influence", tax: "no city to tax"
        }[action])).filter(text => text != null);
        return [{ action: "none", text: "Nothing to do with its card: " + (why.length > 0 ? why.join(", ") : "none of its actions is possible") + ". Skip its actions", tag: "", hints: [], skip: true }];
    }
    return kept;
}

function refreshBotMoveStops(player) {
    // Where its Moves not yet carried out will really stop, on the board as it is now, after the
    // steps before them (the user): a Catapult stops in a gate someone else controls, so a Move
    // planned past one stops there instead, and says so. Its prelude's first, then its plan
    let changed = false;
    const fix = step => {
        const where = step.where;
        // A Slipstream Drive Catapult was checked when it was chosen (campaign/flagships.js)
        if (where == null || where.from == null || where.slipstream || canMove(where.from, where.to, player.number)) { return; }
        // A Regent gets through a Rival Regent's gate with Imperial ships (#238)
        if (getImperialEscort(player, where) != null && canMove(where.from, where.to, player.number, null, true)) {
            const rest = step.text != null && step.text.indexOf(" (") >= 0 ? step.text.slice(step.text.indexOf(" (")) : "";
            const text = getBotMoveText(player, where) + rest;
            if (text != step.text) { step.text = text; changed = true; }
            return;
        }
        const stop = getMoveStop(where.from, where.to, player.number);
        const planned = getSystemName(where.to);
        changed = true;
        if (stop == null) {
            // Somewhere else worth going, rather than nothing (the user, 2026-11-29)
            const other = getFallbackMove(player);
            step.where = other;
            step.text = other != null ? getBotMoveText(player, other) + " (its ships at " + getSystemName(where.from) + " can't reach " + planned + " now, so " + getMoveWhy(other) + " instead)"
                : "No Move: its ships at " + getSystemName(where.from) + " can't reach " + planned + " now, and there's nowhere else to go, so skip this action";
            return;
        }
        const by = getController(stop);
        step.where = { ...where, to: stop, why: "stopped" };
        step.text = getBotMoveText(player, step.where)
            + " (it can't go on to " + planned + " as " + (by != null ? "Player " + by + " controls " : "someone else controls ") + getSystemName(stop) + ", so its Catapult stops there)";
    };
    withBoardCopy(() => {
        getBotPreludeSpent(player).filter(offer => offer.where != null && !offer.applied).forEach(offer => { if (offer.action == "move") { fix(offer); } applyBoardStep(player, offer.where); });
        (player.turnPlan || []).filter(step => !step.applied).forEach(step => { if (step.action == "move") { fix(step); } applyBoardStep(player, step.where); });
    });
    if (changed) { SaveAllSettings(); }
}

function applyBotPlanToBoard(player) {
    // When its turn is done: its Moves, Builds and Repairs on the real board (a Battle's results
    // come from the Battle window). Any not carried out are put right in the board check
    // Its prelude's Moves, Builds and ship placements first, as they came first (#197)
    getBotPreludeSpent(player).forEach(offer => applyBotStep(player, offer));
    // Its Lore actions with a place (leaderrules.js)
    getBotGuildSpent(player).forEach(offer => applyBotStep(player, offer));
    (player.turnPlan || []).forEach(step => applyBotStep(player, step));
    syncPanelFromBoard(player);
    SaveAllSettings();
}

function getBotPreludeSpent(player) {
    return (player.prelude != null && player.prelude.spent != null) ? player.prelude.spent : [];
}

function applyBotStep(player, step) {
    // One step on the real board, once: when ticked Completed (#201) or when its turn is done.
    // A prelude offer with a place works the same way (#197)
    if (step.where == null || step.applied) { return; }
    // Gate Ports: a Rival captures an agent if it moves into their gate (leaderrules.js). Only on
    // the real board, before the ships move in
    if (step.action == "move" && step.where.from != null && step.where.to != null) { applyGatePortsCapture(player, [step.where.from, step.where.to]); }
    if (step.action == "move" || step.action == "build" || step.action == "repair" || step.where.kind == "gateShips" || step.where.kind == "placeShips") { applyBoardStep(player, step.where); }
    // Why its ships went there, for its next turns (#287)
    if (step.action == "move") { noteFleetIntent(player, step.where); }
    // A gate collapsed: everyone's panels, and what to do at the table
    if (step.where.breakText != null) { players.forEach(syncPanelFromBoard); showMessageToast("Player " + player.number + ": Breaking Gates", tagPlayerNames(step.where.breakText)); }
    // A Lore action (leaderrules.js). Fire Rifles only once its hits are known
    // A Fate card action (campaign/fateboard.js)
    if (typeof isFateBoardStep == "function" && isFateBoardStep(step.where)) { applyFateBoardStep(player, step.where); }
    if (isLoreBoardStep(step.where)) {
        if (step.where.kind == "rifles" && step.where.hits == null) { return; }
        applyLoreBoardStep(player, step.where);
    }
    // A Tax: the resource on its panel, if there's one left and room for it, and a Captive
    // from a Rival's city (#187)
    if (step.action == "tax" && step.where.tax) {
        // A gate city's type was chosen with the step (Gate Stations)
        const resource = step.where.resource || getPlanetResource(step.where.system);
        // Its slots full: a resource it's chasing an ambition with replaces one it isn't (#255)
        const replacing = getEmptySlots(player) == 0 && typeof canTaxToReplace == "function" && canTaxToReplace(player, resource);
        // From the city owner's board instead of the supply (a campaign's Tax Collectors)
        const fromOwner = runCampaignHook("taxFromOwner", player, step.where.owner, resource) === true;
        if (resource != null && (fromOwner || getResourceSupply(resource) > 0) && (getEmptySlots(player) > 0 || replacing)) {
            if (fromOwner) { const owner = getPlayer(step.where.owner); setPlayerResource(owner, resource, owner[resource + "Value"] - 1); step.where.fromOwner = true; }
            setPlayerResource(player, resource, player[resource + "Value"] + 1);
            if (replacing) {
                const returned = returnOverCapacity(player);
                if (returned != null) { showMessageToast("Player " + player.number + ": Tax", returned); }
            }
            // Which slot it goes in, in the turn window's Resources gained, as the panel's + button
            // showed before the board did the Tax (#273)
            if (!player.isHuman && typeof showSlotAdvice == "function") { showSlotAdvice(player, [resource]); }
            // A Leader's extra resource for a Copy or Pivot Tax (leaderrules.js)
            applyLeaderTaxBonus(player);
            // Shaper (Mythic): the planet becomes the type it's chasing, if it holds one
            botMythic(player, step.where.system);
        }
        // The Captive from a Rival's city, room for the resource or not (Tyrant, #255)
        // Empath's Bond takes no Captive (leaderrules.js). A Free city has no agents to capture (campaign, #85)
        if (step.where.owner != null && step.where.owner != player.number && !step.where.noCapture && step.where.owner != freeOwner) {
            setPlayerResource(player, "captives", (player.captivesValue || 0) + 1);
            noteTaxedAgent(step.where.owner, 1);
        }
    }
    step.applied = true;
}

function completeBotStep(index) {
    // The Completed button beside a step in its turn window (#201): on the board now, so the next
    // step's window counts from it
    const player = getTurnPlayer();
    if (player == null || player.isHuman) { return; }
    const step = (player.turnPlan || [])[index];
    if (step == null) { return; }
    // An Influence: its agent goes on the card (#301, market.js)
    completeInfluence(player, step);
    // A Secure: the card, then its window (#306)
    if (canCompleteSecure(player, step)) { completeSecure(player, step); return; }
    applyBotStep(player, step);
    syncPanelFromBoard(player);
    SaveAllSettings();
    renderTurn(player);
    showWaitingWindows();
}

function showWaitingWindows() {
    // A step that brought up a window, such as everyone's Outrage (#305): now, then back to its turn
    if (!hasLeaderWindowsWaiting() || !isTurnWindowOpen()) { return; }
    returnToTurnWindow = true;
    closeTurnWindow();
}

function canCompleteBotStep(step) {
    return step.where != null && (["move", "build", "repair", "tax"].includes(step.action) || step.where.kind == "gateShips" || step.where.kind == "placeShips" || isLoreBoardStep(step.where) || (typeof isFateBoardStep == "function" && isFateBoardStep(step.where)));
}

function completeBotGuildOffer(index) {
    // The Completed button beside a Lore action with a place (leaderrules.js). Fire Rifles asks for
    // the hits first
    const player = getTurnPlayer();
    if (player == null || player.isHuman || player.guildActions == null) { return; }
    const offer = (player.guildActions.spent || [])[index];
    if (offer == null) { return; }
    if (offer.where != null && offer.where.kind == "rifles") {
        returnToTurnWindow = true;
        closeTurnWindow(() => queueLeaderWindow(() => showRiflesWindow(index)));
        return;
    }
    completeInfluence(player, offer);
    if (canCompleteSecure(player, offer)) { completeSecure(player, offer); return; }
    applyBotStep(player, offer);
    syncPanelFromBoard(player);
    SaveAllSettings();
    renderTurn(player);
    showWaitingWindows();
}

function getBotGuildSpent(player) {
    return (player.guildActions != null && player.guildActions.spent != null) ? player.guildActions.spent : [];
}

function completeBotPreludeOffer(index) {
    // The Completed button beside a prelude spend with a place (#197)
    const player = getTurnPlayer();
    if (player == null || player.isHuman) { return; }
    const offer = getBotPreludeSpent(player)[index];
    if (offer == null) { return; }
    completeInfluence(player, offer);
    if (canCompleteSecure(player, offer)) { completeSecure(player, offer); return; }
    applyBotStep(player, offer);
    syncPanelFromBoard(player);
    SaveAllSettings();
    renderTurn(player);
    showWaitingWindows();
}

// A bot's Battle window: the counts from the battle system on the board, and its results back on it

function prefillBattleFromBoard() {
    // A bot: the system in its plan. A human player: the first where both sides have pieces, and
    // they can choose another (boardhuman.js)
    battle.boardSystem = null;
    battle.boardBuildingKinds = null;
    // Imperial ships are counted again for the system chosen (#238)
    battle.impAttFresh = 0;
    battle.impAttDamaged = 0;
    battle.impDefFresh = 0;
    battle.impDefDamaged = 0;
    // The Judge's ships and a Bunker, in a campaign (campaign/cfates.js)
    battle.judgeFresh = 0;
    battle.judgeDamaged = 0;
    battle.bunkerHits = 0;
    battle.bunker = null;
    // Predictive Sensors moves from a battle that didn't happen go back (leaderrules.js)
    undoPredictiveSensors();
    const { attacker, defender } = battle;
    if (attacker != null && defender != null && typeof defender.number == "number") {
        const places = getBattlePlacesFor(attacker, defender);
        let system = places[0];
        if (!attacker.isHuman && battle.fromPrelude) {
            // Its prelude's Battle (#231): only the prelude's Moves and placements before it are on
            // the board, not its card's actions, which come after
            const spent = getBotPreludeSpent(attacker);
            const at = spent.findIndex(offer => offer.action == "battle" && !offer.converts && !offer.battleDone);
            spent.slice(0, at >= 0 ? at : spent.length).filter(canCompleteBotStep).forEach(offer => applyBotStep(attacker, offer));
            syncPanelFromBoard(attacker);
            system = getBattleSystem(attacker, defender.number);
        } else if (!attacker.isHuman) {
            const step = (attacker.turnPlan || []).find(item => item.action == "battle" && item.where != null && item.where.battle == defender.number && !item.applied);
            // Its steps before this Battle go on the board first, such as the Move that sets it up,
            // so the counts are where its ships are now (#201)
            const plan = attacker.turnPlan || [];
            const upTo = step != null ? plan.indexOf(step) : plan.length;
            getBotPreludeSpent(attacker).filter(canCompleteBotStep).forEach(offer => applyBotStep(attacker, offer));
            plan.slice(0, upTo).filter(canCompleteBotStep).forEach(item => applyBotStep(attacker, item));
            syncPanelFromBoard(attacker);
            system = step != null ? step.where.system : getBattleSystem(attacker, defender.number);
        }
        if (system != null) { fillBattleFromSystem(system); }
    } else if (attacker != null && defender != null && defender.campaignDefender != null) {
        // The Free States, the Blight or the Empire (#85 stage 7b): the bot's chosen system, or the
        // first where both sides have pieces. A bot's steps before this Battle go on the board first,
        // such as the Move that takes its ships there, as for a Rival (#201, #254)
        const chosen = getSpecialTargetSystem(attacker);
        if (!attacker.isHuman) {
            const plan = attacker.turnPlan || [];
            const step = plan.find(item => item.action == "battle" && item.where != null && item.where.battle == defender.campaignDefender && !item.applied);
            getBotPreludeSpent(attacker).filter(canCompleteBotStep).forEach(offer => applyBotStep(attacker, offer));
            plan.slice(0, step != null ? plan.indexOf(step) : plan.length).filter(canCompleteBotStep).forEach(item => applyBotStep(attacker, item));
            syncPanelFromBoard(attacker);
        }
        const places = getBattlePlacesFor(attacker, defender);
        const system = chosen != null && places.includes(chosen) ? chosen : places[0];
        if (system != null) { fillBattleFromSystem(system); }
    }
    showBattleSystems();
}

function getBoardDestroyed(count) {
    // What the destroyed buildings were, from the defender's buildings in the battle system:
    // { planet, kinds, ask }. Only a city and a starport there, not all destroyed, needs asking
    // (the user). null with no board system. On a gate, a city is a gate city (Gate Stations), with
    // gateTypes: every city type in its cluster, each Provoking Outrage
    const system = battle.boardSystem;
    if (system == null || battle.defender == null || typeof battle.defender.number != "number") { return null; }
    const buildings = getBuildings(system, battle.defender.number).sort((a, b) => b.damaged - a.damaged);
    if (buildings.length == 0 || count > buildings.length) { return null; }
    const kinds = buildings.map(building => building.kind);
    const ask = new Set(kinds).size > 1 && count < buildings.length;
    return { planet: isGate(system) ? "gate" : getPlanetResource(system), kinds: ask ? null : kinds.slice(0, count), ask: ask, gateTypes: isGate(system) ? getGateCityTypes(system) : [] };
}

function applyBattleToBoard(losses) {
    // What's left on each side in the battle system
    const system = battle.boardSystem;
    // Predictive Sensors: its ships moved in stay (leaderrules.js)
    keepPredictiveSensors();
    if (system == null) { return; }
    const attacker = battle.attacker.number;
    // A campaign defender's pieces are the Blight, the Imperial ships or the Free buildings (#85 stage 7b)
    const kind = battle.defender.campaignDefender;
    // The Dead Live (campaign/gatewraith.js): the ships destroyed, and who holds them as Trophies
    const before = number => ({ ...getShips(system, number) });
    const attackerBefore = before(attacker);
    const firstRegent = typeof campaign != "undefined" && campaign != null && campaign.firstRegent != null && campaign.firstRegent != attacker ? campaign.firstRegent : null;
    const imperialBefore = { ...getImperial(system) };
    const noteDead = (owner, was, now, holder) => noteDestroyedShips(owner, { before: was, after: now }, holder);
    if (kind != null) {
        setShips(system, attacker, battle.ships, battle.attackerDamaged || 0);
        if (kind == "blight") {
            const was = { ...getBlight(system) };
            setBlight(system, battle.fresh, battle.damaged);
            if (was.fresh != getBlight(system).fresh || was.damaged != getBlight(system).damaged) { runCampaignHook("blightHarmed", battle.attacker); }
        }
        if (kind == "empire") { setImperial(system, battle.fresh, battle.damaged); noteDead("imperial", imperialBefore, getImperial(system), attacker); }
        noteDead(attacker, attackerBefore, getShips(system, attacker), kind == "empire" ? firstRegent : null);
        // Imperial ships that joined a Regent's attack on the Blight or the Free States (#265), as the
        // window says now
        const start = battle.start || {};
        if (kind != "empire" && (start.impAttFresh || 0) + (start.impAttDamaged || 0) > 0) {
            setImperial(system, imperialBefore.fresh - (start.impAttFresh || 0) + (battle.impAttFresh || 0), imperialBefore.damaged - (start.impAttDamaged || 0) + (battle.impAttDamaged || 0));
            noteDead("imperial", imperialBefore, getImperial(system), null);
        }
        if (kind == "free") {
            for (let lost = 0; lost < losses.defenderBuildings; lost++) {
                const building = getFreeBuildingsInOrder(system)[0];
                if (building != null) { removeBuilding(system, freeOwner, building.kind); }
                // Destroying a Free city Provokes Outrage of its type (campaign rulebook p.15)
                if (building != null && building.kind == "city") { getCityTypes(system).concat(isPlanet(system) ? [getPlanetResource(system)] : []).filter((resource, index, all) => resource != null && all.indexOf(resource) == index).forEach(resource => provokeOutrage(battle.attacker, resource, "destroyed a Free city")); }
            }
            let damaged = battle.damagedBuildings;
            getBuildings(system, freeOwner).forEach(building => { building.damaged = damaged > 0; damaged--; });
        }
        // A Ceasefire covers the Empire and the Free States too, not the Blight (campaign/fateboard.js)
        if (kind != "blight" && typeof applyCeasefireAfterBattle == "function" && board.clusterTokens != null) { applyCeasefireAfterBattle(system, battle.attacker); }
        const done = (battle.attacker.turnPlan || []).find(item => item.action == "battle" && item.where != null && item.where.system == system && !item.applied);
        if (done != null) { done.applied = true; }
        syncPanelFromBoard(battle.attacker);
        // Its Battles still to come, with nothing left to fight there (#308)
        rethinkBotBattles(battle.attacker);
        return;
    }
    const defender = battle.defender.number;
    const defenderBefore = before(defender);
    const removeOne = (number) => { if (getShips(system, number).damaged > 0) { removeShips(system, number, 1, true); } else { removeShips(system, number, 1); } };
    // The attacker's ships there: fresh and damaged, as the window says (#189)
    setShips(system, attacker, battle.ships, battle.attackerDamaged || 0);
    // The kinds the results said were destroyed, damaged ones of each first
    const kinds = battle.destroyed != null && battle.destroyed.kinds != null ? battle.destroyed.kinds : [];
    for (let lost = 0; lost < losses.defenderBuildings; lost++) {
        const left = getBuildings(system, defender).sort((a, b) => b.damaged - a.damaged);
        const building = left.find(item => kinds[lost] == null || item.kind == kinds[lost]) || left[0];
        if (building != null && removeBuilding(system, defender, building.kind) && building.kind == "starport") { battle.defender.starportsTrophy = (battle.defender.starportsTrophy || 0) + 1; }
    }
    // The defender's fresh and damaged ships, and damaged buildings, as the window says: a human
    // player's window has them too now (#194)
    setShips(system, defender, battle.fresh, battle.damaged);
    // Each side's destroyed ships are the other's Trophies
    noteDead(attacker, attackerBefore, getShips(system, attacker), defender);
    noteDead(defender, defenderBefore, getShips(system, defender), attacker);
    // Imperial ships with a Regent (#238): those that took part, as the window says now; any
    // the attacker didn't add are as they were
    if (battle.start != null && getSystem(system).imperial != null) {
        const start = battle.start;
        const sides = [["impAttFresh", "impAttDamaged", defender], ["impDefFresh", "impDefDamaged", attacker]];
        sides.forEach(([freshKey, damagedKey, holder]) => {
            const fresh = start[freshKey] || 0, damaged = start[damagedKey] || 0;
            if (fresh + damaged == 0) { return; }
            const was = { ...getImperial(system) };
            setImperial(system, was.fresh - fresh + (battle[freshKey] || 0), was.damaged - damaged + (battle[damagedKey] || 0));
            noteDead("imperial", was, getImperial(system), holder);
        });
    }
    let damaged = battle.damagedBuildings;
    getBuildings(system, defender).forEach(building => { building.damaged = damaged > 0; damaged--; });
    // The Judge's ships that joined, and a Bunker, in a campaign (campaign/cfates.js)
    runCampaignHook("battleToBoard", system, losses);
    // A Ceasefire at Peace flips to War, for a Weapon (campaign/fateboard.js)
    if (typeof applyCeasefireAfterBattle == "function" && board.clusterTokens != null) { applyCeasefireAfterBattle(system, battle.attacker); }
    // Quartermaster (Resilient) and Repair Drones repair ships there (leaderrules.js)
    applyLeaderBattleRepairs(system);
    // Its prelude's Battle is done, not its plan's (#231)
    const preludeBattle = battle.fromPrelude ? getBotPreludeSpent(battle.attacker).find(offer => offer.action == "battle" && !offer.converts && !offer.battleDone) : null;
    if (preludeBattle != null) { preludeBattle.battleDone = true; }
    const step = preludeBattle != null ? null : (battle.attacker.turnPlan || []).find(item => item.action == "battle" && item.where != null && item.where.system == system && !item.applied);
    if (step != null) { step.applied = true; }
    // Both panels follow the board, human players' too now their actions are on it
    [battle.attacker, battle.defender].forEach(syncPanelFromBoard);
    // Its Battles still to come, with nothing left to fight there (#228)
    rethinkBotBattles(battle.attacker);
}

function rethinkBotBattles(player) {
    // A Battle still in its plan whose system has nothing of that Rival's left: battle them
    // somewhere else, or another Rival worth it; otherwise Secure, then Move, if its card allows;
    // otherwise skip it (#228, the user)
    if (player == null || player.isHuman || !Array.isArray(player.turnPlan)) { return; }
    const steps = player.turnPlan.filter(step => step.action == "battle" && !step.applied && !step.skip && step.where != null && step.where.battle != null);
    if (steps.length == 0) { return; }
    // A campaign's own targets too: the Blight, the Empire and the Free States (#308)
    const coming = id => getBotPreludeSpent(player).concat(player.turnPlan).some(step => !step.applied && !step.skip && step.action != "battle" && step.where != null && (step.where.to == id || step.where.kind == "placeShips" || step.where.kind == "gateShips"));
    const before = JSON.stringify(player.turnPlan);
    const isSpecial = target => typeof target != "number";
    const specialGone = { blight: "no Blight is left", empire: "no Imperial ships are left", free: "no Free buildings are left" };
    const hasPieces = (id, number) => isSpecial(number) ? isSpecialTargetIn(id, { kind: number }) : hasTargetsIn(id, getPlayer(number));
    // Its own ships there, or Imperial ships alone with Imperial Officers
    const canStillFight = (id, number) => getBattlePlacesFor(player, isSpecial(number) ? { campaignDefender: number } : getPlayer(number)).includes(id) && (isSpecial(number) || canBattleIn(id, player.number, number));
    // Where its ships already are, at good odds
    const findBattle = number => {
        // Enough ships for it there, and for the same reason it went after it (findSpecialTargetSystem)
        if (isSpecial(number)) {
            const target = player.campaignTarget != null && player.campaignTarget.kind == number ? player.campaignTarget : { kind: number };
            return getBattlePlacesFor(player, { campaignDefender: number }).filter(id => getShips(id, player.number).fresh >= getSpecialTargetNeeded(id, target, player)
                && (target.resource == null || getPlanetResource(id) == target.resource)
                && !(number == "free" && !isFreeTargetWorthIt(player, id, target))
                && !(target.reason == "clear" && (isGate(id) || getEmptySlotCount(id) == 0)) && !(target.reason == "threat" && getBuildings(id, player.number).length == 0))[0] || null;
        }
        const rival = getPlayer(number);
        const id = rival != null ? getBattleSystem(player, number) : null;
        return id != null && isFavourableBattle(getBattleOdds(player, rival, id)) ? id : null;
    };
    steps.forEach(step => {
        const was = step.where;
        if (canStillFight(was.system, was.battle)) { return; }
        // Its ships are still on their way there
        if (coming(was.system)) { return; }
        const gone = (!isSpecial(was.battle) ? "nothing of Player " + was.battle + "'s is left" : hasPieces(was.system, was.battle) ? "it has no ships left" : specialGone[was.battle]) + " at " + getSystemName(was.system);
        // The same Rival somewhere else
        let system = findBattle(was.battle), number = was.battle;
        // Or another Rival: in a campaign only one worth battling (getUsefulRivalBattle)
        if (system == null) {
            const useful = campaignMode ? getUsefulRivalBattle(player) : null;
            const others = players.filter(other => other !== player && other.number != was.battle && (!campaignMode || (useful != null && useful.rival === other)));
            const other = others.find(rival => findBattle(rival.number) != null);
            if (other != null) { system = findBattle(other.number); number = other.number; }
        }
        // No longer after the Blight, the Empire or the Free States, unless there are more it can fight
        if (isSpecial(was.battle)) { player.campaignTarget = system != null && isSpecial(number) && player.campaignTarget != null ? { ...player.campaignTarget, system: system } : null; }
        if (system != null) {
            step.where = { system: system, battle: number };
            step.text = "Battle (" + gone + (number == was.battle ? ", so here instead" : ", so Player " + number + " instead") + ")";
            return;
        }
        // Another action its card allows
        const play = getBotPlay(player);
        const actions = play != null ? play.actions.split(",") : [];
        const planned = player.turnPlan.filter(item => item.card != null).map(item => item.card);
        const entry = actions.includes("secure") && isMarketKnown() ? getCardsToSecure(player).find(card => !planned.includes(card.number)) : null;
        if (entry != null) {
            const why = getMarketReason(player, entry);
            Object.assign(step, { action: "secure", where: null, card: entry.number, hints: [],
                text: "Secure " + getCourtCard(entry.number).name + " (instead of a Battle: " + gone + (why ? "; " + why : "") + ")" });
            return;
        }
        const move = actions.includes("move") ? chooseBoardMove(player, null, getNewCityResource(player), []) : null;
        if (move != null) {
            Object.assign(step, { action: "move", where: move, hints: [], text: getBotMoveText(player, move) + " (instead of a Battle: " + gone + "; " + getMoveWhy(move) + ")" });
            return;
        }
        // Anything else its card allows: Build, Repair, Tax, Influence, a Move anywhere useful (the user, 2026-11-29)
        Object.assign(step, { where: null, skip: false });
        fillIdleSteps(player, [step]);
        if (step.action != "battle") { step.text = step.text.replace("nothing better to do with this action", "instead of a Battle: " + gone); return; }
        Object.assign(step, { where: null, skip: true, text: "No Battle: " + gone + ", and nowhere else is worth a battle, so skip this action" });
    });
    if (JSON.stringify(player.turnPlan) != before) { SaveAllSettings(); }
}

// Each player has 15 ships: those not on the board or held as Rivals' Trophies are in its supply
const shipsPerPlayer = 15;

function getShipSupply(player) {
    // Less any its Leader scrapped in setup (Overseer, Hated: leaderrules.js)
    // And any its campaign Fate scrapped (campaign/fateboard.js)
    // And any on The Dead Live, till they come back on the Twisted Passage (campaign/gatewraith.js)
    const dead = typeof getDeadLiveShips == "function" ? getDeadLiveShips(player.number) : 0;
    return Math.max(shipsPerPlayer - getLeaderScrappedShips(player) - (player.scrappedShips || 0) - getBoardShips(player.number) - (player.shipsTrophy || 0) - dead
        // And any on the Warden's Levy (campaign/warden.js)
        - (runCampaignHook("shipsAway", player) || 0), 0);
}

// Each player has 5 starports (rulebook p.3): on the map, on its Flagship, or held as Rivals' Trophies,
// and the rest in its supply
const starportsPerPlayer = 5;

function getStarportSupply(player) {
    const flagship = typeof getFlagshipPieces == "function" ? getFlagshipPieces(player).filter(piece => piece.kind == "starport").length : 0;
    return Math.max(starportsPerPlayer - getBoardBuildings(player.number, "starport").length - flagship - (player.starportsTrophy || 0), 0);
}

function hasBuildingLeft(player, kind) {
    // Whether it has one left to build
    return kind == "starport" ? getStarportSupply(player) > 0 : getUncoveredCities(player) < maxCities;
}

const imperialShipCount = 15;

function getImperialSupply() {
    // The Empire's ships left to place (campaign rulebook p.4: 15): not on the map or held as Trophies (#303)
    if (typeof campaign == "undefined" || campaign == null) { return 0; }
    const onMap = getSystemIds().reduce((total, id) => total + getImperial(id).fresh + getImperial(id).damaged, 0);
    const dead = board.deadLive != null && board.deadLive.card != null ? board.deadLive.card.imperial || 0 : 0;
    return Math.max(imperialShipCount - onMap - (campaign.imperialTrophies || 0) - dead, 0);
}

function noteImperialTrophies(count) {
    // Imperial ships taken as Trophies: out of the supply till Warlord returns them
    if (count > 0 && typeof campaign != "undefined" && campaign != null) { campaign.imperialTrophies = (campaign.imperialTrophies || 0) + count; }
}

function getBoardYesReason(ambition, action) {
    // Why it went ahead without asking: the plan's reason
    return { tax: "the board shows a city to tax", reachTax: "the board shows a Rival's city it can reach", battle: "the board shows a battle it can win",
        reachBattle: "the board shows a Rival's ships it can reach", reachRaid: "the board shows a Rival's building it can reach" }[action] || "the board shows it can";
}
