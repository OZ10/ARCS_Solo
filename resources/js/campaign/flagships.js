// Blighted Reach campaign (#85 stage 7d): Flagships. Where each is on the map (board.js keeps the
// piece), its 6 Upgrade slots with Armor above (on the player as player.flagship), the panel section
// that shows them, and gaining one (Loyal buildings on the map become Free buildings)
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// The Upgrade slots, left to right (campaign rulebook p.25), with the planet types the Flagship must
// be at to build the Upgrade and its Armor. The Hull takes any planet
const flagshipSlots = [
    { key: "crane", name: "Ship Crane", upgrade: "materials", armor: "fuel" },
    { key: "defense", name: "Defense Array", upgrade: "weapons", armor: "psionics" },
    { key: "slipstream", name: "Slipstream Drive", upgrade: "fuel", armor: "relics" },
    { key: "control", name: "Control Array", upgrade: "psionics", armor: "materials" },
    { key: "tractor", name: "Tractor Beam", upgrade: "relics", armor: "weapons" },
    { key: "hull", name: "Hull", upgrade: null, armor: null }
];

// The slot being changed on a panel: { player, slot, part }
let flagshipEditing = null;

function hasFlagship(player) {
    return player != null && player.flagship != null;
}

function getFlagshipSystem(player) {
    return getSystemIds().find(id => getFlagships(id).some(flagship => flagship.owner == player.number)) || null;
}

function newFlagshipBoard(pieces = {}) {
    // pieces: { slotKey: "city" | "starport" } on Upgrades
    const slots = {};
    flagshipSlots.forEach(slot => { slots[slot.key] = { upgrade: pieces[slot.key] ? { kind: pieces[slot.key], damaged: false } : null, armor: null }; });
    return { slots: slots };
}

function getFlagshipPieces(player) {
    // Every building on its Flagship board: [{ slot, part, kind, damaged }]
    if (!hasFlagship(player)) { return []; }
    return flagshipSlots.flatMap(slot => ["armor", "upgrade"].map(part => ({ slot: slot.key, part: part, piece: player.flagship.slots[slot.key][part] })))
        .filter(item => item.piece != null).map(item => ({ slot: item.slot, part: item.part, kind: item.piece.kind, damaged: item.piece.damaged }));
}

function getFlagshipFreshStarports(player) {
    // Its dice in battle (rulebook p.23)
    return getFlagshipPieces(player).filter(piece => piece.kind == "starport" && !piece.damaged).length;
}

function getFlagshipCities(player) {
    // Each opens a resource slot (rulebook p.25)
    return getFlagshipPieces(player).filter(piece => piece.kind == "city").length;
}

// Building on the Flagship board (campaign rulebook p.22): Upgrades and Armor, not buildings on the
// map. An Upgrade needs the Flagship at a planet of its slot's type (the Hull any planet); Armor its
// own type, over a fresh Upgrade. Placed damaged where a Rival controls the system

function getFlagshipSlotState(player, slotKey, part) {
    // { ok, why, damaged }: whether it can build there now, and why (or why not)
    const slot = flagshipSlots.find(item => item.key == slotKey);
    const slots = player.flagship.slots[slotKey];
    const system = getFlagshipSystem(player);
    if (slots[part] != null) { return { ok: false, built: true, why: "Built" }; }
    if (system == null) { return { ok: false, why: "Your Flagship isn't on the board" }; }
    if (!isPlanet(system)) { return { ok: false, why: "Needs a planet: your Flagship is in a gate" }; }
    const need = slot[part];
    const here = getPlanetResource(system);
    if (need != null && here != need) { return { ok: false, why: "Needs a " + preludeResourceNames[need] + " planet: your Flagship is at a " + preludeResourceNames[here] + " planet" }; }
    if (part == "armor" && slots.upgrade == null) { return { ok: false, why: "Needs its Upgrade first" }; }
    if (part == "armor" && slots.upgrade.damaged) { return { ok: false, why: "Needs its Upgrade fresh (repair it first)" }; }
    const damaged = isBuiltDamaged(system, player.number, "city");
    return { ok: true, damaged: damaged, why: (need != null ? preludeResourceNames[need] + " planet" : "Any planet") + (part == "armor" ? ", over a fresh Upgrade" : "") + (damaged ? " &middot; damaged: a Rival controls it" : "") };
}

function getFlagshipBuildRows(player) {
    // Every empty slot: [{ slot, part, name, state }], those it can build in first
    if (!hasFlagship(player)) { return []; }
    const rows = flagshipSlots.flatMap(slot => ["upgrade", "armor"].map(part => ({ slot: slot.key, part: part, name: slot.name, state: getFlagshipSlotState(player, slot.key, part) })))
        .filter(row => !row.state.built);
    return rows.filter(row => row.state.ok).concat(rows.filter(row => !row.state.ok));
}

function buildOnFlagship(player, slotKey, part, kind, damaged) {
    player.flagship.slots[slotKey][part] = { kind: kind, damaged: damaged };
    renderFlagshipSection(player);
}

function getFlagshipShipLimit(player) {
    // Ships it may build at its Flagship each turn: 1, or 2 with a Ship Crane, damaged or not
    // (rulebook pp.22, 25). No starport needed on the board (the user, 2026-11-29)
    return player.flagship.slots.crane.upgrade != null ? 2 : 1;
}

function getFlagshipDamagedPieces(player) {
    // Upgrades and Armor it can repair: [{ slot, part, kind, name }]
    return getFlagshipPieces(player).filter(piece => piece.damaged).map(piece => ({ ...piece, name: flagshipSlots.find(slot => slot.key == piece.slot).name }));
}

function repairFlagshipPiece(player, slotKey, part, damaged = false) {
    const piece = player.flagship.slots[slotKey][part];
    if (piece != null) { piece.damaged = damaged; }
    renderFlagshipSection(player);
}

function addControlArrayCities(playerNumber, cities) {
    // Control Array (rulebook p.25): while its Flagship is in a gate, it may tax any city in that
    // cluster like they are Loyal, taking no Captives. Damaged or not, an Upgrade works
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    if (player == null || !hasFlagship(player) || player.flagship.slots.control.upgrade == null) { return cities; }
    const system = getFlagshipSystem(player);
    if (system == null || !isGate(system) || system == twistedPassageId) { return cities; }
    const cluster = getCluster(system);
    const listed = new Set(cities.map(city => city.system + ":" + city.owner));
    const more = getSystemIds().filter(id => getCluster(id) == cluster).flatMap(id => getBuildings(id, null, "city").filter(city => !listed.has(id + ":" + city.owner))
        .flatMap(city => getCityTypes(id).map(resource => ({ system: id, owner: city.owner, resource: resource, gate: isGate(id), noCapture: true, controlArray: true }))));
    return cities.concat(more);
}

// A bot's choice (boardbot.js chooseBoardBuild): the Upgrades in the order the campaign guide ranks
// them (#259): Defense Array; Tractor Beam and Slipstream Drive; Control Array and Ship Crane; Hull.
// Armor over the most useful ones after their Upgrades. A starport while it has fewer than 2 fresh
// ones (dice in battle), otherwise a city (a resource slot)
const flagshipBuildOrder = [["defense", "upgrade"], ["tractor", "upgrade"], ["slipstream", "upgrade"], ["defense", "armor"], ["control", "upgrade"], ["crane", "upgrade"],
    ["tractor", "armor"], ["slipstream", "armor"], ["control", "armor"], ["crane", "armor"], ["hull", "upgrade"], ["hull", "armor"]];

function getFlagshipBuildOrder(player) {
    // The Gate Wraith (Act III) wants its Slipstream Drive Upgrade first: a Catapult from its Flagship
    // collapses a gate (campaign/gatewraith.js, the review 2026-12-18)
    if (typeof getGateWraith == "function" && getGateWraith() === player) { return [["slipstream", "upgrade"]].concat(flagshipBuildOrder.filter(([slot, part]) => !(slot == "slipstream" && part == "upgrade"))); }
    return flagshipBuildOrder;
}

function chooseBotFlagshipBuild(player) {
    if (!hasFlagship(player)) { return null; }
    const pick = getFlagshipBuildOrder(player).find(([slot, part]) => getFlagshipSlotState(player, slot, part).ok);
    if (pick == null) { return null; }
    const [slot, part] = pick;
    // One it has left: 5 cities and 5 starports each
    const kind = (getFlagshipFreshStarports(player) < 2 ? ["starport", "city"] : ["city", "starport"]).find(item => hasBuildingLeft(player, item));
    if (kind == null) { return null; }
    const name = flagshipSlots.find(item => item.key == slot).name;
    return { system: getFlagshipSystem(player), kind: "flagshipPiece", slot: slot, part: part, build: kind, damaged: getFlagshipSlotState(player, slot, part).damaged,
        text: "a " + kind + " as its " + name + " " + (part == "armor" ? "Armor" : "Upgrade") };
}

// Where a bot takes its Flagship: to the planet its best Upgrade or Armor needs, or to a gate to tax with
// its Control Array. It stays while it has something to do where it is

function getFlagshipBuildRank(player, id) {
    // The best Upgrade or Armor it could build there, as its place in flagshipBuildOrder, or -1. Not the
    // Hull: any planet does for that
    if (!hasFlagship(player) || !isPlanet(id) || !["city", "starport"].some(kind => hasBuildingLeft(player, kind))) { return -1; }
    const type = getPlanetResource(id);
    return getFlagshipBuildOrder(player).findIndex(([key, part]) => {
        const slots = player.flagship.slots[key];
        return key != "hull" && slots[part] == null && flagshipSlots.find(slot => slot.key == key)[part] == type
            && (part != "armor" || (slots.upgrade != null && !slots.upgrade.damaged));
    });
}

function getControlArrayGain(player, gate) {
    // Cities its Control Array would let it tax from this gate, of types it needs, holding a card that
    // Taxes. Not those it can tax anyway, nor a Rival Regent's under the Truce Law
    if (!hasFlagship(player) || player.flagship.slots.control.upgrade == null || !isGate(gate) || gate == twistedPassageId) { return 0; }
    if (!getBotCards(player).some(card => card.actions.includes("tax")) && !(getBotPlay(player) != null && canBotTakeAction(player, "tax"))) { return 0; }
    const already = new Set(getTaxableCities(player.number).filter(city => !city.controlArray).map(city => city.system + ":" + city.owner));
    return getSystemIds().filter(id => getCluster(id) == getCluster(gate)).flatMap(id => getBuildings(id, null, "city").filter(city => !already.has(id + ":" + city.owner)
        && (typeof city.owner != "number" || canHarmIn(id, player.number, city.owner))
        && getCityTypes(id).some(resource => getResourceNeed(player, resource) > 0 && getResourceSupply(resource) > 0))).length;
}

function isFlagshipSettled(player) {
    // It has something to build where it is, or cities to tax from its gate
    const here = getFlagshipSystem(player);
    return here != null && (getControlArrayGain(player, here) > 0 || (getFlagshipBuildRank(player, here) >= 0 && !isControlledByOther(here, player.number)));
}

function getFlagshipBuildMove(player, ok, escort, options = null) {
    // { from, to, count, why, flagshipMove }, or null. escort: the fresh ships that can go with it.
    // options: where it can go, if not one normal Move
    const n = player.number, from = getFlagshipSystem(player);
    if (from == null || isFlagshipSettled(player)) { return null; }
    const reach = getRivalReach(player);
    // Never where a Rival controls (its pieces would be placed damaged), nor where a bigger Rival fleet
    // could come for it
    const open = id => id != from && !isControlledByOther(id, n) && (reach[id] || 0) <= escort + getShips(id, n).fresh + getFlagshipFreshStarports(player) + 1;
    const reachable = (options || getMoveDestinationsWithImperial(from, n)).filter(id => ok(id) && open(id) && !isFleetReturn(player, from, id));
    const go = (to, why) => ({ from: from, to: to, count: escort, why: why, flagshipMove: true });
    const gates = reachable.map(id => ({ id: id, gain: getControlArrayGain(player, id) })).filter(item => item.gain > 0).sort((a, b) => b.gain - a.gain);
    if (gates.length > 0) { return go(gates[0].id, "to tax from its gate with its Control Array: " + gates[0].gain + (gates[0].gain == 1 ? " city" : " cities") + " it needs"); }
    const what = id => { const [key, part] = flagshipBuildOrder[getFlagshipBuildRank(player, id)]; return "its " + flagshipSlots.find(slot => slot.key == key).name + " " + (part == "armor" ? "Armor" : "Upgrade"); };
    // A Fate that hunts (the Pirate): the planet nearest the Rivals it's after, of those it can build on
    const prey = getPrey(player).flatMap(item => getSystemIds().filter(id => hasTargetsIn(id, item.rival)));
    const loot = id => prey.length == 0 ? 0 : Math.min(...prey.map(place => getSystemDistance(id, place)));
    const planets = reachable.map(id => ({ id: id, rank: getFlagshipBuildRank(player, id) })).filter(item => item.rank >= 0)
        .sort((a, b) => (loot(a.id) - loot(b.id)) || a.rank - b.rank || (reach[a.id] || 0) - (reach[b.id] || 0));
    if (planets.length > 0) { return go(planets[0].id, "to build " + what(planets[0].id) + " there, on a " + preludeResourceNames[getPlanetResource(planets[0].id)] + " planet"); }
    // None in reach: a step towards the nearest
    const goals = getSystemIds().filter(id => id != from && getFlagshipBuildRank(player, id) >= 0 && !isControlledByOther(id, n));
    if (goals.length == 0) { return null; }
    const distance = id => Math.min(...goals.map(goal => getSystemDistance(id, goal)));
    const step = reachable.filter(id => distance(id) < distance(from)).sort((a, b) => distance(a) - distance(b))[0];
    if (step == null) { return null; }
    const goal = goals.slice().sort((a, b) => getSystemDistance(step, a) - getSystemDistance(step, b))[0];
    return go(step, "on its way to " + getSystemName(goal) + ", to build " + what(goal));
}

// Gaining one (rulebook p.22): Loyal buildings on the map become Free buildings of the same type

function gainFlagship(player, system, pieces) {
    getSystemIds().forEach(id => getBuildings(id, player.number).forEach(building => { building.owner = freeOwner; }));
    player.flagship = newFlagshipBoard(pieces);
    getFlagships(system).push({ owner: player.number });
    syncPanelFromBoard(player);
    renderFlagshipSection(player);
    SaveAllSettings();
}

function chooseBotFlagshipSystem(player) {
    // Where it has the most Loyal pieces
    const score = id => getShips(id, player.number).fresh + getShips(id, player.number).damaged + getBuildings(id, player.number).length * 2;
    return getSystemIds().filter(id => hasLoyalPiece(id, player.number)).sort((a, b) => score(b) - score(a))[0] || null;
}

function moveFlagship(player, from, to) {
    const flagships = getFlagships(from);
    const index = flagships.findIndex(flagship => flagship.owner == player.number);
    if (index < 0) { return false; }
    flagships.splice(index, 1);
    getFlagships(to).push({ owner: player.number });
    return true;
}

// Slipstream Drive (rulebook p.25, the user, 2026-11-28): "Once per turn, in your Prelude, you may
// Catapult move either your Flagship alone or other ships from your Flagship"

// A bot's Slipstream move being worked out: { player, from }
let botSlipstream = null;

function hasSlipstream(player) {
    return hasFlagship(player) && player.flagship.slots.slipstream != null && player.flagship.slots.slipstream.upgrade != null;
}

function canUseSlipstream(player) {
    return hasSlipstream(player) && !player.slipstreamUsed && getFlagshipSystem(player) != null;
}

function isSlipstreamFrom(from, playerNumber) {
    // A Catapult from its Flagship's system, while a Slipstream move is being made
    const human = typeof humanMove != "undefined" && humanMove != null && humanMove.slipstream && getTurnPlayer() != null && getTurnPlayer().number == playerNumber && humanMove.from == from;
    return human || (botSlipstream != null && botSlipstream.player == playerNumber && botSlipstream.from == from);
}

function getSlipstreamPreludeRows(player) {
    // Your prelude row (Move window in Slipstream mode)
    if (!player.isHuman || !canUseSlipstream(player)) { return []; }
    return [getTurnRow("<i class=\"bi bi-rocket-takeoff\"></i>", "Slipstream Drive: Catapult move your Flagship alone, or other ships from it", "Once a turn, in your prelude. It uses none of your actions",
        "<button type=\"button\" class=\"btn btn-outline-primary btn-sm turnact\" id=\"slipstreamUse\" onclick=\"useSlipstream()\">Move</button>")];
}

function useSlipstream() {
    returnToTurnWindow = true;
    closeTurnWindow(() => {
        showHumanBoardAction("move");
        const player = getTurnPlayer();
        humanMove.slipstream = true;
        chooseMoveFrom(getFlagshipSystem(player), false);
        humanMove.flagship = false;
        document.getElementById("boardActionTitle").innerHTML = "Slipstream Drive";
        renderHumanMove();
    });
}

function getBotSlipstreamOffer(player, targetNumber, wantsCity, done = false) {
    // A bot's prelude: a Catapult from its Flagship's system, when the board has a useful Move there
    // that needs it: its Flagship alone to where its Fate or its next Upgrade wants it, or its ships only
    // (the Flagship stays). Ships going to battle come first
    if (player.isHuman || !canUseSlipstream(player)) { return null; }
    const from = getFlagshipSystem(player);
    const plain = getMoveDestinations(from, player.number);
    botSlipstream = { player: player.number, from: from };
    let where, alone = null;
    try {
        where = chooseBoardMove(player, targetNumber, wantsCity);
        // A Catapult goes into a gate, so one next door will do; a planet next door is a normal Move
        const options = getMoveDestinations(from, player.number, 0).filter(id => isGate(id) || !plain.includes(id));
        const fateMove = getFateMoveTarget(player);
        if (fateMove == null || !fateMove.flagship) { alone = getFlagshipBuildMove(player, () => true, 0, options); }
        else { alone = getFlagshipFateMove(player, fateMove, () => true, options, done); }
    } finally { botSlipstream = null; }
    // The Gate Wraith's Catapult into its cluster's gate collapses it (campaign/gatewraith.js): its Flagship
    // goes too, with or without ships
    if (where != null && where.breakGate != null && where.from == from) { return { ...where, slipstream: true }; }
    const ships = where == null || where.from != from || where.flagshipMove || where.count == 0 || plain.includes(where.to) ? null : where;
    // Its Fate's Flagship comes before its ships' battle (v171226.03)
    const forFate = alone != null && /for its Fate/.test(alone.why);
    if (ships != null && (alone == null || (getMoveKind(ships.why) == "battle" && !forFate))) { return { ...ships, slipstream: true, noFlagship: true }; }
    return alone == null ? null : { ...alone, count: 0, damaged: 0, slipstream: true };
}

// Hits: rightmost Armor first, then the rightmost Upgrade (rulebook p.24). A hit damages a fresh
// building, and destroys a damaged one

function hitFlagship(player, hits) {
    const lines = [];
    for (let hit = 0; hit < hits; hit++) {
        const target = [...flagshipSlots].reverse().map(slot => ({ slot: slot, piece: player.flagship.slots[slot.key].armor, part: "armor" })).find(item => item.piece != null)
            || [...flagshipSlots].reverse().map(slot => ({ slot: slot, piece: player.flagship.slots[slot.key].upgrade, part: "upgrade" })).find(item => item.piece != null);
        if (target == null) { break; }
        const name = target.slot.name + " " + (target.part == "armor" ? "Armor" : "Upgrade");
        if (target.piece.damaged) { player.flagship.slots[target.slot.key][target.part] = null; lines.push(name + " destroyed"); }
        else { target.piece.damaged = true; lines.push(name + " damaged"); }
    }
    return lines;
}

function clearDamagedFlagshipPieces(player) {
    // The Intermission destroys damaged Upgrades and Armor (rulebook p.28)
    if (!hasFlagship(player)) { return []; }
    const lines = [];
    flagshipSlots.forEach(slot => ["armor", "upgrade"].forEach(part => {
        const piece = player.flagship.slots[slot.key][part];
        if (piece != null && piece.damaged) { player.flagship.slots[slot.key][part] = null; lines.push(slot.name + " " + (part == "armor" ? "Armor" : "Upgrade")); }
    }));
    return lines;
}

// Hits on a Flagship in battle (#304), entered with the results (campaign rulebook pp.23-24). Its owner
// chooses where they go when it attacks, the attacker when it defends; Armor always before its Upgrade.
// The app picks: its owner spreads them over fresh pieces, an attacker finishes off damaged ones. Other
// choices can be set on the panel

function getBattleFlagshipSides() {
    // [{ side, player, taker }]: the Flagships in this battle, and who takes destroyed pieces as Trophies
    const { attacker, defender } = battle;
    const firstRegent = campaign != null && campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    const sides = [];
    if (getBattleFlagship(attacker) != null) {
        sides.push({ side: "attacker", player: attacker, taker: typeof defender.number == "number" ? defender : defender.campaignDefender == "empire" && firstRegent !== attacker ? firstRegent : null });
    }
    if (getBattleFlagship(defender) != null) { sides.push({ side: "defender", player: defender, taker: attacker }); }
    return sides;
}

function planFlagshipHits(player, hits, attacking) {
    // Where the hits go: { slots (the board after them), lines, destroyed: ["city" | "starport"], most }
    const slots = JSON.parse(JSON.stringify(player.flagship.slots));
    const most = getFlagshipPieces(player).reduce((total, piece) => total + (piece.damaged ? 1 : 2), 0);
    const done = [], destroyed = [];
    for (let hit = 0; hit < Math.min(hits, most); hit++) {
        const options = flagshipSlots.map((slot, index) => {
            const part = slots[slot.key].armor != null ? "armor" : "upgrade";
            const piece = slots[slot.key][part];
            return piece == null ? null : { slot: slot, part: part, piece: piece, index: index, worth: (part == "upgrade" && slot.key != "hull" ? 2 : 1) + (piece.kind == "starport" ? 0.5 : 0) };
        }).filter(option => option != null);
        const target = options.sort((a, b) => attacking
            ? Number(a.piece.damaged) - Number(b.piece.damaged) || a.worth - b.worth || b.index - a.index
            : Number(b.piece.damaged) - Number(a.piece.damaged) || b.worth - a.worth || b.index - a.index)[0];
        const name = target.slot.name + " " + (target.part == "armor" ? "Armor" : "Upgrade") + " (" + target.piece.kind + ")";
        const line = done.find(item => item.name == name) || (done.push({ name: name, what: [] }), done[done.length - 1]);
        if (target.piece.damaged) { slots[target.slot.key][target.part] = null; destroyed.push(target.piece.kind); line.what.push("destroyed"); }
        else { target.piece.damaged = true; line.what.push("damaged"); }
    }
    return { slots: slots, lines: done.map(item => item.name + ": " + item.what.join(", then ")), destroyed: destroyed, most: most };
}

function getBattleFlagshipHits(side) {
    return (battle.flagshipHits || {})[side] || 0;
}

function getBattleFlagshipHtml() {
    // Under the battle's losses in its results (battle.js showBattleResults)
    if (campaign == null || !campaignMode) { return ""; }
    return getBattleFlagshipSides().filter(item => getFlagshipPieces(item.player).length > 0).map(item => {
        const plan = planFlagshipHits(item.player, getBattleFlagshipHits(item.side), item.side == "attacker");
        const step = (change, label, icon) => "<button type=\"button\" id=\"flagshipHits_" + item.side + (change > 0 ? "_more" : "_fewer") + "\" onclick=\"stepFlagshipHits('" + item.side + "', " + change + ")\" aria-label=\"" + label + "\"><i class=\"bi " + icon + "\"></i></button>";
        return "<div class=\"turnsection mt-2\"><div class=\"d-flex justify-content-between align-items-center\"><span>" + getFlagshipIconHtml() + " Hits on " + getPlayerTag(item.player).replace(/<\/span>$/, "'s</span>") + " <b>Flagship</b></span>"
            + "<span class=\"favorstep\">" + step(-1, "One hit fewer", "bi-dash") + "<b>" + getBattleFlagshipHits(item.side) + "</b>" + step(1, "One hit more", "bi-plus") + "</span></div>"
            + (plan.lines.length > 0 ? "<div class=\"small text-secondary mt-1\">" + plan.lines.join("<br>") + "</div>" : "") + "</div>";
    }).join("");
}

function stepFlagshipHits(side, change) {
    const item = getBattleFlagshipSides().find(other => other.side == side);
    const most = planFlagshipHits(item.player, 0, true).most;
    battle.flagshipHits = { ...(battle.flagshipHits || {}), [side]: Math.min(Math.max(getBattleFlagshipHits(side) + change, 0), most) };
    document.getElementById("battleFlagshipHits").innerHTML = getBattleFlagshipHtml();
}

function applyBattleFlagshipHits() {
    // With the battle's results: on the Flagship boards. Pieces destroyed are Trophies, but its cities don't
    // Provoke Outrage or Ransack the Court (p.22)
    if (campaign == null || !campaignMode) { return; }
    noteOathTrophies();
    getBattleFlagshipSides().forEach(item => {
        const hits = getBattleFlagshipHits(item.side);
        if (hits == 0) { return; }
        const plan = planFlagshipHits(item.player, hits, item.side == "attacker");
        item.player.flagship.slots = plan.slots;
        const kept = item.taker != null && runCampaignHook("returnsTrophies", item.taker) == null;
        // (An Oath of Peace returns them after the battle: campaign/cardstores.js)
        if (item.taker != null) {
            plan.destroyed.forEach(kind => { const key = kind == "city" ? "citiesAsTrophies" : "starportsTrophy"; item.player[key] = (item.player[key] || 0) + 1; });
            adjustCounter(item.taker, "trophies", plan.destroyed.length);
        }
        renderFlagshipSection(item.player);
        const room = plan.destroyed.includes("city") ? returnOverCapacity(item.player) : null;
        showMessageToast("Player " + item.player.number + "'s Flagship", plan.lines.join("<br>") + (kept && plan.destroyed.length > 0 ? "<br>Player " + item.taker.number + " takes " + plan.destroyed.length + " as Trophies." : "") + (room != null ? "<br>" + room : ""));
    });
    battle.flagshipHits = {};
}

function getLoneFlagshipTargets() {
    // A defending Flagship with no other ships there: its pieces take the hits ships would (p.24). It only
    // intercepts with a Defense Array. null when there are ships, or nothing to hit
    if (getBattleFlagship(battle.defender) == null) { return null; }
    const pieces = getFlagshipPieces(battle.defender);
    if (pieces.length == 0) { return null; }
    const damaged = pieces.filter(piece => piece.damaged).length;
    return { fresh: pieces.length - damaged, damaged: damaged, limits: { interceptHits: getFlagshipIntercepts() } };
}

// The panel: a Flagship section in the Board section, in place of the map's building tiles

function renderFlagshipSection(player) {
    const panel = document.querySelector("#player" + player.number + " .boardsection");
    if (panel == null) { return; }
    let section = panel.querySelector(".flagshipsection");
    // The map's starport and city tiles: hidden with a Flagship, unless it has map buildings
    // (Gate Ports, Cloud Cities: rulebook p.25)
    const mapBuildings = getBoardBuildings(player.number).length > 0;
    const groups = [...panel.querySelectorAll(".boardgrouplabel")].map(label => label.parentNode).filter(group => /Starports|Cities/.test(group.querySelector(".boardgrouplabel").textContent));
    groups.forEach(group => group.classList.toggle("d-none", hasFlagship(player) && !mapBuildings));
    if (!hasFlagship(player)) { if (section != null) { section.remove(); } return; }
    if (section == null) {
        section = document.createElement("div");
        section.className = "flagshipsection mt-2";
        panel.appendChild(section);
    }
    const system = getFlagshipSystem(player);
    const editing = flagshipEditing != null && flagshipEditing.player == player.number ? flagshipEditing : null;
    const piece = (slot, part) => {
        const built = player.flagship.slots[slot.key][part];
        const planet = slot[part];
        const active = editing != null && editing.slot == slot.key && editing.part == part ? " border-primary border-2" : "";
        const label = part == "armor" ? "Armor" : "Upgrade";
        const inner = built == null
            ? "<span class=\"text-secondary small\">" + label + "</span><br>" + (planet ? getGameIcon(planet) : "<small>any</small>")
            : "<i class=\"bi " + (built.kind == "city" ? "bi-buildings" : "bi-rocket-takeoff") + "\"></i> " + capitalise(built.kind) + "<br><small>" + (built.damaged ? "damaged" : "fresh") + "</small>";
        const style = built == null ? "btn-outline-secondary" : built.damaged ? "btn-outline-danger" : "btn-secondary";
        return "<button type=\"button\" class=\"btn btn-sm w-100 py-1 " + style + active + "\" style=\"min-height:44px\" id=\"flagship_" + player.number + "_" + slot.key + "_" + part + "\" onclick=\"editFlagshipSlot(" + player.number + ", '" + slot.key + "', '" + part + "')\">" + inner + "</button>";
    };
    const grid = "<div class=\"d-grid gap-1\" style=\"grid-template-columns:repeat(3,1fr)\">" + flagshipSlots.map(slot => "<div class=\"border rounded p-1 text-center\"><div class=\"small fw-semibold mb-1\" style=\"font-size:.72rem\">" + slot.name + "</div>"
        + piece(slot, "armor") + "<div class=\"mt-1\"></div>" + piece(slot, "upgrade") + "</div>").join("") + "</div>";
    let actions = "";
    if (editing != null) {
        const built = player.flagship.slots[editing.slot][editing.part];
        const button = (label, action) => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"changeFlagshipSlot(" + player.number + ", '" + action + "')\">" + label + "</button>";
        actions = "<div class=\"d-flex flex-wrap gap-1 mt-1\">" + (built == null ? button("Build a city", "city") + button("Build a starport", "starport")
            : button(built.damaged ? "Repaired" : "Damaged", "toggle") + button("Destroyed", "destroy")) + button("Cancel", "cancel") + "</div>";
    }
    const freshPorts = getFlagshipFreshStarports(player), cities = getFlagshipCities(player);
    section.innerHTML = "<div class=\"d-flex justify-content-between align-items-center mb-1\"><div>" + getFlagshipIconHtml() + " <b>Flagship</b>"
        + (system != null ? " at " + getSystemName(system) : " <span class=\"text-secondary\">(not on the board)</span>") + "</div></div>"
        + grid + actions
        + "<div class=\"d-flex flex-wrap gap-3 mt-1 small\"><span><b>" + freshPorts + "</b> fresh starport" + (freshPorts == 1 ? "" : "s") + ": " + freshPorts + " " + (freshPorts == 1 ? "die" : "dice") + " in battle</span>"
        + "<span><b>" + cities + "</b> cit" + (cities == 1 ? "y" : "ies") + ": open" + (cities == 1 ? "s " : " ") + cities + " resource slot" + (cities == 1 ? "" : "s") + "</span></div>";
}

function editFlagshipSlot(number, slot, part) {
    flagshipEditing = { player: number, slot: slot, part: part };
    renderFlagshipSection(getPlayer(number));
}

function changeFlagshipSlot(number, action) {
    const player = getPlayer(number);
    const { slot, part } = flagshipEditing;
    const slots = player.flagship.slots[slot];
    if (action == "city" || action == "starport") {
        // Armor only over a fresh Upgrade (rulebook p.22)
        if (part == "armor" && (slots.upgrade == null || slots.upgrade.damaged)) { showMessageToast("Flagship", "Armor needs a fresh Upgrade below it."); }
        else { slots[part] = { kind: action, damaged: false }; }
    }
    if (action == "toggle" && slots[part] != null) { slots[part].damaged = !slots[part].damaged; }
    if (action == "destroy") { slots[part] = null; }
    flagshipEditing = null;
    SaveAllSettings();
    renderFlagshipSection(player);
}
