// The board (#160): the map's 24 systems, what's in each, and the moves between them. The app keeps
// track of every ship and building, so the bots can work out what's possible instead of asking.
// There's no map on screen: the windows offer lists of systems where they're needed.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// A system's id is its cluster number and a letter: g for the gate, then a, c and h for the planets
// with the arrow, crescent and hexagon ID symbols (rulebook p.6). Planets go round the map in that
// order: 1a, 1c, 1h, 2a ... 6h, then back to 1a.

const mapClusterCount = 6;
const planetLetters = ["a", "c", "h"];
const planetLetterNames = { a: "arrow", c: "crescent", h: "hexagon" };

// Each planet's type and building slots
const mapPlanets = {
    "1a": { resource: "weapons", slots: 2 }, "1c": { resource: "fuel", slots: 1 }, "1h": { resource: "materials", slots: 2 },
    "2a": { resource: "psionics", slots: 1 }, "2c": { resource: "weapons", slots: 1 }, "2h": { resource: "relics", slots: 2 },
    "3a": { resource: "materials", slots: 1 }, "3c": { resource: "fuel", slots: 1 }, "3h": { resource: "weapons", slots: 2 },
    "4a": { resource: "relics", slots: 2 }, "4c": { resource: "fuel", slots: 2 }, "4h": { resource: "materials", slots: 1 },
    "5a": { resource: "weapons", slots: 1 }, "5c": { resource: "relics", slots: 1 }, "5h": { resource: "psionics", slots: 2 },
    "6a": { resource: "materials", slots: 1 }, "6c": { resource: "fuel", slots: 2 }, "6h": { resource: "psionics", slots: 1 }
};

// Neighbouring planets in different clusters separated by a thick border: not adjacent
const blockedPlanetLinks = ["1h-2a", "3h-4a", "4h-5a", "6h-1a"];

// The board: which clusters are out of play, and each system's pieces:
// { outOfPlay: [cluster], systems: { id: { ships: { player: { fresh, damaged } }, buildings: [{ owner, kind, damaged }] } } }
// kind is "city" or "starport"
function newSystem() {
    // In a campaign (#85, stage 7a) a system also has Imperial ships, Blight, Flagships and Fate
    // tokens. Free buildings are buildings owned by "free"
    return { ships: {}, buildings: [], imperial: { fresh: 0, damaged: 0 }, blight: { fresh: 0, damaged: 0 }, flagships: [], tokens: [] };
}

function newBoard() {
    const systems = {};
    getMapSystemIds().forEach(id => { systems[id] = newSystem(); });
    // Tokens on a whole cluster, such as the Peacekeeper's Ceasefires: { cluster: [token] }
    return { outOfPlay: [], systems: systems, clusterTokens: {} };
}

// The campaign's pieces (#85, stage 7a)

// The owner of Free cities and starports
const freeOwner = "free";

// The Fates' tokens on the map: a name, whether a player owns it, and its two sides if it has them
const boardTokenKinds = {
    golem: { name: "Golem", sides: ["sleeping", "awake"] },
    banner: { name: "Banner", owned: true },
    hammer: { name: "Hammer" },
    hammerFragment: { name: "Hammer Fragment" },
    brokenWorld: { name: "Broken World" },
    rumor: { name: "Rumor", sides: ["face down", "face up"] },
    // Witnesses, Bunkers and Pilgrims are Loyal, so whose they are matters (hasLoyalPiece)
    witness: { name: "Witness", sides: ["spyglass side", "Psionic side"], owned: true },
    seat: { name: "Seat", owned: true },
    bunker: { name: "Bunker", owned: true },
    clue: { name: "Clue", sides: ["Check", "X"] },
    portal: { name: "Portal" },
    pilgrim: { name: "Pilgrim", owned: true },
    passage: { name: "Passage" },
    twistedPassage: { name: "Twisted Passage" }
};
const clusterTokenKinds = { ceasefire: { name: "Ceasefire", sides: ["War", "Peace"] } };

function getImperial(id) { return getSystem(id).imperial; }
function setImperial(id, fresh, damaged) { getSystem(id).imperial = { fresh: Math.max(fresh, 0), damaged: Math.max(damaged, 0) }; }
function getBlight(id) { return getSystem(id).blight; }
function setBlight(id, fresh, damaged) { getSystem(id).blight = { fresh: Math.max(fresh, 0), damaged: Math.max(damaged, 0) }; }
function getTokens(id) { return getSystem(id).tokens; }
function addToken(id, kind, owner = null, side = 0) { getSystem(id).tokens.push({ kind: kind, owner: owner, side: side }); }
function getFlagships(id) { return getSystem(id).flagships; }

function hitPieces(pieces, hits) {
    // Hits on fresh pieces first (each turns one damaged), then damaged ones (each destroys one).
    // { damaged, destroyed, left }: left is the hits with nothing to hit
    const before = { fresh: pieces.fresh, damaged: pieces.damaged };
    let left = 0;
    for (let hit = 0; hit < hits; hit++) {
        if (pieces.fresh > 0) { pieces.fresh--; pieces.damaged++; }
        else if (pieces.damaged > 0) { pieces.damaged--; }
        else { left = hits - hit; break; }
    }
    return { before: before, after: { fresh: pieces.fresh, damaged: pieces.damaged }, left: left };
}

function noteDestroyedShips(owner, result, holder = null) {
    // The Dead Live (campaign/gatewraith.js): ships destroyed this chapter come back on the Twisted Passage
    const destroyed = result.before.fresh + result.before.damaged - result.after.fresh - result.after.damaged;
    if (destroyed > 0 && typeof noteDeadShips == "function") { noteDeadShips(owner, destroyed, holder); }
}

function describeHits(label, result) {
    // e.g. "Player 2's ships: 1 destroyed, now 0 fresh and 2 damaged", or null if nothing changed
    const { before, after } = result;
    if (before.fresh == after.fresh && before.damaged == after.damaged) { return null; }
    const destroyed = before.fresh + before.damaged - after.fresh - after.damaged;
    return label + ": " + (destroyed > 0 ? destroyed + " destroyed, " : "") + "now " + after.fresh + " fresh and " + after.damaged + " damaged";
}

function getHitsChange(who, result) {
    // What to do on the table: { who, destroyDamaged, destroyFresh, damage }, or null if nothing changed
    const { before, after } = result;
    const destroyed = before.fresh + before.damaged - after.fresh - after.damaged;
    const destroyDamaged = Math.min(destroyed, before.damaged);
    const destroyFresh = destroyed - destroyDamaged;
    const damage = before.fresh - after.fresh - destroyFresh;
    if (destroyed + damage <= 0) { return null; }
    return { who: who, destroyDamaged: destroyDamaged, destroyFresh: destroyFresh, damage: damage };
}

function applyBlightCrises(spared = []) {
    // Each system with Blight (campaign rulebook p.18): each fresh Blight deals 3 hits, each damaged
    // one 1. Imperial ships take them first; once none are left, each remaining hit goes to the
    // Loyal ships of every player there. Fresh before damaged. Buildings aren't hit. Returns what
    // happened, system by system: [{ id, hits, lines }]. Systems spared have none (Blight Society)
    return getSystemIds().filter(id => hasBlight(id) && !spared.includes(id)).map(id => {
        const system = getSystem(id);
        const hits = system.blight.fresh * 3 + system.blight.damaged;
        const lines = [];
        // The same, as what to do on the table (the Crises window)
        const changes = [];
        const imperial = hitPieces(system.imperial, hits);
        noteDestroyedShips("imperial", imperial);
        const imperialLine = describeHits("Imperial ships", imperial);
        if (imperialLine != null) { lines.push(imperialLine); }
        const imperialChange = getHitsChange("imperial", imperial);
        if (imperialChange != null) { changes.push(imperialChange); }
        // What's left once the Imperial ships are gone goes to every player there
        const left = imperial.left;
        if (left > 0) {
            const flagshipOwners = (system.flagships || []).map(flagship => flagship.owner);
            [...new Set(Object.keys(system.ships).map(Number).concat(flagshipOwners))].forEach(number => {
                const ships = { ...getShips(id, number) };
                const result = hitPieces(ships, left);
                setShips(id, number, ships.fresh, ships.damaged);
                noteDestroyedShips(number, result);
                const line = describeHits("Player " + number + "'s ships", result);
                if (line != null) { lines.push(line); }
                const change = getHitsChange(number, result);
                if (change != null) { changes.push(change); }
                // A Flagship takes hits only once no other fresh Loyal ships remain: rightmost Armor,
                // then the rightmost Upgrade (campaign rulebook p.24; campaign/flagships.js)
                const player = getPlayer(number);
                if (flagshipOwners.includes(number) && result.left > 0 && ships.fresh == 0 && player != null && player.flagship != null) {
                    const hit = hitFlagship(player, result.left);
                    if (hit.length > 0) { lines.push("Player " + number + "'s Flagship: " + hit.join(", ")); changes.push({ who: number, flagship: hit.join(", ") }); }
                }
            });
        }
        return { id: id, hits: hits, lines: lines, changes: changes };
    });
}

let lastIntermissionSteps = [];

function applyIntermissionToBoard() {
    // Step D (campaign rulebook p.28): repair all damaged Blight; destroy every damaged ship
    // (Imperial ones too) and building (Free ones too); then destroy the buildings in systems with
    // Blight and no ships. A bot left with no ships or starports places 3 fresh ships in a gate.
    // Returns the lines saying what changed; lastIntermissionSteps has the same system by system, to
    // lay out as steps (campaign/intermission.js)
    const lines = [];
    lastIntermissionSteps = [];
    getSystemIds().forEach(id => {
        const system = getSystem(id);
        const changes = [];
        const step = { id: id, changes: [] };
        if (system.blight.damaged > 0) { changes.push(system.blight.damaged + " Blight repaired"); step.changes.push({ kind: "blight", count: system.blight.damaged }); system.blight = { fresh: system.blight.fresh + system.blight.damaged, damaged: 0 }; }
        if (system.imperial.damaged > 0) { changes.push(system.imperial.damaged + " damaged Imperial ship" + (system.imperial.damaged == 1 ? "" : "s") + " destroyed"); step.changes.push({ kind: "imperial", count: system.imperial.damaged }); system.imperial.damaged = 0; }
        Object.keys(system.ships).map(Number).forEach(number => {
            const ships = getShips(id, number);
            if (ships.damaged > 0) { changes.push("Player " + number + "'s " + ships.damaged + " damaged ship" + (ships.damaged == 1 ? "" : "s") + " destroyed"); step.changes.push({ kind: "ships", owner: number, count: ships.damaged }); setShips(id, number, ships.fresh, 0); }
        });
        const damagedBuildings = system.buildings.filter(building => building.damaged);
        damagedBuildings.forEach(building => { changes.push((building.owner == freeOwner ? "a damaged Free " : "Player " + building.owner + "'s damaged ") + building.kind + " destroyed"); step.changes.push({ kind: "building", owner: building.owner, building: building.kind, damaged: true }); });
        system.buildings = system.buildings.filter(building => !building.damaged);
        const anyShips = Object.keys(system.ships).length > 0 || system.imperial.fresh + system.imperial.damaged > 0;
        if (hasBlight(id) && !anyShips && system.buildings.length > 0) {
            system.buildings.forEach(building => { changes.push((building.owner == freeOwner ? "a Free " : "Player " + building.owner + "'s ") + building.kind + " destroyed by the Blight"); step.changes.push({ kind: "building", owner: building.owner, building: building.kind, blight: true }); });
            system.buildings = [];
        }
        // A campaign's Banners and Bunkers are buildings too (campaign/hegemon.js)
        (runCampaignHook("intermissionTokens", id, anyShips) || []).forEach(gone => { changes.push("Player " + gone.owner + "'s " + (gone.damaged ? "damaged " : "") + gone.building + " destroyed" + (gone.blight ? " by the Blight" : "")); step.changes.push({ kind: "building", ...gone }); });
        if (changes.length > 0) { lines.push(getSystemName(id) + ": " + changes.join(", ")); lastIntermissionSteps.push(step); }
    });
    // Damaged Upgrades and Armor on Flagships (campaign/flagships.js)
    players.forEach(player => {
        const cleared = typeof clearDamagedFlagshipPieces == "function" ? clearDamagedFlagshipPieces(player) : [];
        if (cleared.length > 0) { lines.push("Player " + player.number + "'s Flagship: damaged " + cleared.join(", ") + " destroyed"); lastIntermissionSteps.push({ text: "Player " + player.number + "'s Flagship: <b>destroy the damaged " + cleared.join(", ") + "</b>" }); }
    });
    // No ships or starports left: 3 fresh ships in a gate (a bot chooses one with no Blight)
    players.forEach(player => {
        // A Flagship can't be removed from the map, so its player always has a piece there
        if (getBoardShips(player.number) > 0 || getBoardBuildings(player.number, "starport").length > 0 || player.flagship != null) { return; }
        // A human player chooses a gate in the Intermission window (intermission.js)
        if (player.isHuman) { return; }
        const gate = getSystemIds().find(id => isGate(id) && !hasBlight(id)) || getSystemIds().find(isGate);
        const count = Math.min(3, getShipSupply(player));
        addShips(gate, player.number, count);
        lines.push("Player " + player.number + " has no ships or starports: " + count + " fresh ships at " + getSystemName(gate));
        lastIntermissionSteps.push({ id: gate, changes: [{ kind: "place", owner: player.number, count: count }] });
    });
    return lines;
}

function getTokenText(token) {
    // e.g. "Golem (sleeping)" or "Banner (Player 1)"
    const kind = boardTokenKinds[token.kind] || clusterTokenKinds[token.kind] || { name: token.kind };
    const extra = [kind.sides != null ? kind.sides[token.side || 0] : null, token.owner != null ? "Player " + token.owner : null].filter(text => text != null);
    return kind.name + (extra.length > 0 ? " (" + extra.join(", ") + ")" : "");
}

// The map

function getMapSystemIds() {
    // The map's 24 systems
    const ids = [];
    for (let cluster = 1; cluster <= mapClusterCount; cluster++) { ids.push(cluster + "g", ...planetLetters.map(letter => cluster + letter)); }
    return ids;
}

function getAllSystemIds() {
    // And the Gate Wraith's Twisted Passage, once it's on the map
    return hasTwistedPassage() ? getMapSystemIds().concat(twistedPassageId) : getMapSystemIds();
}

// The Gate Wraith's Twisted Passage (Blighted Reach Act III, campaign/gatewraith.js): a gate in the
// middle of the map, cluster "0". Only there while board.twistedPassage is { letter }: the ID symbol
// on the event die, the planets ships can move to from it. Gates with a Passage token are out of play
const twistedPassageId = "0g";

function hasTwistedPassage() {
    return typeof board != "undefined" && board != null && board.twistedPassage != null && board.systems != null && board.systems[twistedPassageId] != null;
}

function hasPassage(id) {
    return id != twistedPassageId && isGate(id) && board != null && board.systems[id] != null && (board.systems[id].tokens || []).some(token => token.kind == "passage");
}

function getPassageGates() {
    // Gates with a Passage, in clusters in play
    return getMapSystemIds().filter(id => isGate(id) && isClusterInPlay(getCluster(id)) && hasPassage(id));
}

function isNextToPassage(id) {
    // A Passage gate's 3 planets and its neighbouring gates, from which ships can move into the Twisted Passage
    return getPassageGates().some(gate => {
        const cluster = getCluster(gate);
        return (isPlanet(id) && getCluster(id) == cluster) || id == getNeighbourGate(cluster, -1) || id == getNeighbourGate(cluster, 1);
    });
}

function getCluster(id) { return parseInt(id); }
function isGate(id) { return id.endsWith("g"); }
function isPlanet(id) { return !isGate(id); }
function getPlanetResource(id) {
    // Shaper (Mythic) can change a planet's type for the rest of the game (board.planetTypes)
    if (!isPlanet(id)) { return null; }
    return (board != null && board.planetTypes != null && board.planetTypes[id]) || mapPlanets[id].resource;
}
function getPlanetSlots(id) {
    // A Broken World (the Planet Breaker) has no building slots
    if (!isPlanet(id) || (board != null && getSystem(id) != null && (getSystem(id).tokens || []).some(token => token.kind == "brokenWorld"))) { return 0; }
    return mapPlanets[id].slots;
}
function isClusterInPlay(cluster) { return !board.outOfPlay.includes(cluster); }
function isSystemInPlay(id) {
    if (id == twistedPassageId) { return hasTwistedPassage(); }
    // A gate with a Passage is out of play (Passages & the Twisted Passage)
    return isClusterInPlay(getCluster(id)) && !hasPassage(id);
}

function getSystemIds() {
    // The systems in play
    return getAllSystemIds().filter(isSystemInPlay);
}

// Each planet's ID symbol, as printed on the board (rulebook p.6): an arrowhead, a crescent and a hexagon (#185)
const planetSymbolPaths = {
    a: "<path d=\"M8 1.5 L14.5 14.5 L8 10.5 L1.5 14.5 Z\"/>",
    c: "<path d=\"M7.98 2.02A6.5 6.5 0 1 0 13.79 10.15A5 5 0 0 1 7.98 2.02Z\"/>",
    h: "<polygon points=\"8,1 14.6,4.6 14.6,11.4 8,15 1.4,11.4 1.4,4.6\"/>"
};

function getPlanetSymbol(id) {
    return "<svg class=\"planetsymbol\" viewBox=\"0 0 16 16\" width=\"0.95em\" height=\"0.95em\" style=\"vertical-align:-0.1em\" fill=\"currentColor\" aria-label=\""
        + planetLetterNames[id.slice(-1)] + "\">" + planetSymbolPaths[id.slice(-1)] + "</svg>";
}

function getSystemShortName(id) {
    // e.g. "1 Gate" or "3 ⬢": the cluster number and the planet's symbol (#185)
    if (id == twistedPassageId) { return "Twisted Passage"; }
    return isGate(id) ? getCluster(id) + " Gate" : getCluster(id) + "&nbsp;" + getPlanetSymbol(id);
}

function getSystemName(id) {
    // e.g. "1 Gate" or "3 ⬢ [icon] Weapon" (#185)
    if (isGate(id)) { return "<b class=\"text-nowrap\">" + getSystemShortName(id) + "</b>"; }
    const resource = getPlanetResource(id);
    // The label (1 ⬢) and the resource name can each be hidden in Options, Display (#249)
    return "<span class=\"text-nowrap\"><span class=\"syslabel\"><b>" + getSystemShortName(id) + "</b> </span>" + getGameIcon(resource) + "<span class=\"resname\">&nbsp;" + preludeResourceNames[resource] + "</span></span>";
}

function getSystemChip(id) {
    // A system's name on its planet's resource colour, grey for a gate, so it stands out in a step (#304)
    return "<span class=\"syschip" + (isPlanet(id) ? " system-" + getPlanetResource(id) : "") + "\">" + getSystemName(id) + "</span>";
}

function sortSystemsInMapOrder(ids) {
    // Cluster by cluster, each as Gate, Arrow, Crescent, Hexagon (the user, 2026-11-27); the Twisted Passage last
    const rank = id => id == twistedPassageId ? 999 : getCluster(id) * 10 + (isGate(id) ? 0 : 1 + planetLetters.indexOf(id.slice(-1)));
    return ids.slice().sort((a, b) => rank(a) - rank(b));
}

function getSystemBarClass(id) {
    // A system in a list has a bar in its planet's resource colour, grey for a gate (index.css .systembar)
    const resource = isPlanet(id) ? getPlanetResource(id) : null;
    return "systembar" + (resource != null ? " system-" + resource : "");
}

function nextCluster(cluster, step) {
    return ((cluster - 1 + step + mapClusterCount) % mapClusterCount) + 1;
}

function getNeighbourGate(cluster, step) {
    // The next gate round the map that's in play. A path marker on an out-of-play gate joins its
    // neighbours (rulebook p.6)
    // A gate with a Passage is skipped the same way: its neighbours join up (the user, 2026-11-27)
    let next = nextCluster(cluster, step);
    while (!isSystemInPlay(next + "g") && next != cluster) { next = nextCluster(next, step); }
    return next == cluster ? null : next + "g";
}

function getAdjacent(id) {
    // The systems in play next to this one (rulebook p.6): a gate to its 3 planets and the
    // neighbouring gates; a planet to its gate and the neighbouring planets
    if (!isSystemInPlay(id)) { return []; }
    // From the Twisted Passage: any planet with the event die's ID symbol
    if (id == twistedPassageId) { return getSystemIds().filter(other => isPlanet(other) && other.slice(-1) == board.twistedPassage.letter); }
    const cluster = getCluster(id);
    let adjacent;
    // Into it: from systems next to a gate with a Passage
    const passage = hasTwistedPassage() && isNextToPassage(id) ? [twistedPassageId] : [];
    if (isGate(id)) {
        adjacent = planetLetters.map(letter => cluster + letter).concat([getNeighbourGate(cluster, -1), getNeighbourGate(cluster, 1)]);
    } else {
        const index = planetLetters.indexOf(id.slice(-1));
        adjacent = [cluster + "g"];
        // Within its cluster: the planets either side
        if (index > 0) { adjacent.push(cluster + planetLetters[index - 1]); }
        if (index < 2) { adjacent.push(cluster + planetLetters[index + 1]); }
        // Across to the neighbouring cluster, unless there's a thick border
        const across = index == 2 ? nextCluster(cluster, 1) + "a" : index == 0 ? nextCluster(cluster, -1) + "h" : null;
        if (across != null) {
            const link = index == 2 ? id + "-" + across : across + "-" + id;
            if (!blockedPlanetLinks.includes(link)) { adjacent.push(across); }
        }
    }
    return [...new Set(adjacent.concat(passage).filter(other => other != null && other != id && isSystemInPlay(other)))];
}

function areAdjacent(a, b) {
    return getAdjacent(a).includes(b);
}

// What's in each system

function getSystem(id) {
    return board.systems[id];
}

function getShips(id, playerNumber) {
    const ships = getSystem(id).ships[playerNumber];
    return ships != null ? ships : { fresh: 0, damaged: 0 };
}

function setShips(id, playerNumber, fresh, damaged) {
    const system = getSystem(id);
    if (fresh <= 0 && damaged <= 0) { delete system.ships[playerNumber]; return; }
    system.ships[playerNumber] = { fresh: Math.max(fresh, 0), damaged: Math.max(damaged, 0) };
}

function addShips(id, playerNumber, count, damaged = false) {
    // Pieces that would be placed on a gate with a Passage go in the Twisted Passage instead
    if (hasPassage(id) && hasTwistedPassage()) { id = twistedPassageId; }
    const ships = getShips(id, playerNumber);
    setShips(id, playerNumber, ships.fresh + (damaged ? 0 : count), ships.damaged + (damaged ? count : 0));
}

function removeShips(id, playerNumber, count, damaged = false) {
    const ships = getShips(id, playerNumber);
    setShips(id, playerNumber, ships.fresh - (damaged ? 0 : count), ships.damaged - (damaged ? count : 0));
}

function moveShips(from, to, playerNumber, fresh, damaged = 0) {
    removeShips(from, playerNumber, fresh);
    removeShips(from, playerNumber, damaged, true);
    addShips(to, playerNumber, fresh);
    addShips(to, playerNumber, damaged, true);
    // Out of the Twisted Passage: roll the event die again (campaign/gatewraith.js)
    if (from == twistedPassageId && to != from && fresh + damaged > 0 && typeof rerollTwistedPassage == "function") { rerollTwistedPassage(); }
}

function getBuildings(id, playerNumber = null, kind = null) {
    return getSystem(id).buildings.filter(building => (playerNumber == null || building.owner == playerNumber) && (kind == null || building.kind == kind));
}

function getEmptySlotCount(id) {
    // A city outside the slots (Cloud Cities) takes none
    return Math.max(getPlanetSlots(id) - getSystem(id).buildings.filter(building => !building.cloud).length, 0);
}

function getGateBuildKinds(id, playerNumber) {
    // What a player may build on a gate, max 1 of each per gate: starports with Gate Ports (Lore 8),
    // cities with Gate Stations (Lore 11). Gates have no slots otherwise
    if (!isGate(id) || typeof hasLore != "function") { return []; }
    const player = players.find(other => other.number == playerNumber);
    if (player == null) { return []; }
    return [[8, "starport"], [11, "city"]].filter(([lore, kind]) => hasLore(player, lore) && getBuildings(id, playerNumber, kind).length == 0 && hasBuildingLeft(player, kind)).map(([, kind]) => kind);
}

function placeBuilding(id, playerNumber, kind, damaged = false, cloud = false) {
    // cloud: a city outside the building slots (Cloud Cities, leaderrules.js)
    // No more than a player's 5 starports
    const owner = kind == "starport" && typeof playerNumber == "number" ? players.find(player => player.number == playerNumber) : null;
    if (owner != null && getStarportSupply(owner) == 0) { return false; }
    if (cloud) { if (typeof canBuildCloudCity != "function" || !canBuildCloudCity(id, playerNumber)) { return false; } }
    else if (isGate(id) ? !getGateBuildKinds(id, playerNumber).includes(kind) : getEmptySlotCount(id) <= 0) { return false; }
    getSystem(id).buildings.push(cloud ? { owner: playerNumber, kind: kind, damaged: damaged, cloud: true } : { owner: playerNumber, kind: kind, damaged: damaged });
    return true;
}

function removeBuilding(id, playerNumber, kind) {
    // A damaged one first, as that's the one a battle destroys
    const buildings = getSystem(id).buildings;
    const index = buildings.findIndex(building => building.owner == playerNumber && building.kind == kind && building.damaged);
    const any = index >= 0 ? index : buildings.findIndex(building => building.owner == playerNumber && building.kind == kind);
    if (any < 0) { return false; }
    buildings.splice(any, 1);
    return true;
}

function setBuildingDamaged(id, playerNumber, kind, damaged) {
    const building = getSystem(id).buildings.find(item => item.owner == playerNumber && item.kind == kind && item.damaged != damaged);
    if (building == null) { return false; }
    building.damaged = damaged;
    return true;
}

// Fate tokens whose cards call them Loyal: "treat them as being your player color" (campaign rulebook
// p.27). Banners (Planting Banners), Bunkers (Building Bunkers), Witnesses and Pilgrims. No other token is
const loyalTokenKinds = ["banner", "bunker", "witness", "pilgrim"];

function getLoyalTokens(id, playerNumber) {
    return (getTokens(id) || []).filter(token => token.owner == playerNumber && loyalTokenKinds.includes(token.kind));
}

function hasShipsOrBuildings(id, playerNumber) {
    // Its pieces a battle can hit: tokens aren't harmed in the app's battles
    const ships = getShips(id, playerNumber);
    return ships.fresh + ships.damaged > 0 || getBuildings(id, playerNumber).length > 0;
}

function hasLoyalPiece(id, playerNumber) {
    // Its ships, buildings or Loyal tokens: Loyal tokens let it build there and meet the Presence Law (p.27)
    return hasShipsOrBuildings(id, playerNumber) || getLoyalTokens(id, playerNumber).length > 0;
}

// Control (rulebook p.7): more fresh ships than each Rival. On a tie, no one controls it

function getController(id) {
    // A Flagship is a fresh Loyal ship (campaign rulebook p.22)
    const flagships = getSystem(id).flagships || [];
    const owners = [...new Set(Object.keys(getSystem(id).ships).map(Number).concat(flagships.map(flagship => flagship.owner)))];
    const fleets = owners.map(number => ({ number: number, fresh: getShips(id, number).fresh + flagships.filter(flagship => flagship.owner == number).length })).filter(fleet => fleet.fresh > 0);
    if (fleets.length == 0) { return null; }
    const most = Math.max(...fleets.map(fleet => fleet.fresh));
    const top = fleets.filter(fleet => fleet.fresh == most);
    return top.length == 1 ? top[0].number : null;
}

function isControlledByOther(id, playerNumber) {
    const controller = getControllerFor(id, playerNumber);
    return controller != null && controller != playerNumber;
}

// The campaign's Empire (rulebook pp.10-11; #85 stage 7b). Outside a campaign there are no
// Imperial ships or Blight, so none of this changes the base game

function isCampaignOn() {
    return typeof campaign != "undefined" && campaign != null && typeof isRegent == "function";
}

function isRegentNumber(playerNumber) {
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    return isCampaignOn() && player != null && isRegent(player);
}

function isOutlawNumber(playerNumber) {
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    return isCampaignOn() && player != null && !isRegent(player);
}

function canCommandEmpire(playerNumber) {
    // A Regent commands the Imperial Fleet: it takes actions with Imperial ships, and controls the
    // Empire's systems on its turn. Martial Law (the Admiral, Act III) stops some Regents (campaign/acttwo.js)
    return isRegentNumber(playerNumber) && !isUnderMartialLawNumber(playerNumber);
}

function isUnderMartialLawNumber(playerNumber) {
    return typeof isUnderMartialLaw == "function" && typeof playerNumber == "number" && isUnderMartialLaw(playerNumber);
}

function hasImperialShips(id) {
    const imperial = getSystem(id).imperial;
    return imperial != null && imperial.fresh + imperial.damaged > 0;
}

function hasBlight(id) {
    const blight = getSystem(id).blight;
    return blight != null && blight.fresh + blight.damaged > 0;
}

function isEmpireControlled(id) {
    // Any fresh Imperial ship, whatever players' ships are there
    const imperial = getSystem(id).imperial;
    return imperial != null && imperial.fresh > 0;
}

function getControllerFor(id, playerNumber) {
    // Who controls it on this player's turn: the Empire's systems are theirs if they're a Regent
    // with Loyal pieces there (the Presence Law), otherwise "empire". Imperial Officers: "you control
    // all Empire-controlled systems", Loyal pieces or not (the card, F7 02)
    if (isEmpireControlled(id)) { return canCommandEmpire(playerNumber) && (hasLoyalPiece(id, playerNumber) || hasImperialOfficers(playerNumber)) ? playerNumber : "empire"; }
    return getController(id);
}

function isCatapultStop(id, playerNumber, withImperial = false) {
    // A gate that ends a Catapult move: any Blight; the Empire's for an Outlaw; anyone else's
    // (rulebook p.10, p.19). Control is checked before the ships move in (p.13)
    // Catapult Overdrive: the Gate Wraith carries on through the Twisted Passage, ignoring control and Blight
    if (id == twistedPassageId && typeof hasCatapultOverdrive == "function" && hasCatapultOverdrive(playerNumber)) { return false; }
    // Spore Ships (the Blight Speaker, #284): Blight doesn't end its holder's Catapult moves
    const sporeShips = typeof playerNumber == "number" && getPlayer(playerNumber) != null && (getPlayer(playerNumber).guildCards || []).includes(212);
    if (hasBlight(id) && !sporeShips) { return true; }
    // Martial Law: the Empire's gates end a Catapult move for the Regents it binds too
    if (isEmpireControlled(id)) { return isOutlawNumber(playerNumber) || isUnderMartialLawNumber(playerNumber); }
    const controller = getController(id);
    // withImperial: a Regent's ships moving with Imperial ships carry on through a Rival Regent's
    // gate; an Outlaw's still stops them (campaign rulebook p.10, #238)
    if (withImperial && typeof controller == "number" && canCommandEmpire(playerNumber) && isRegentNumber(controller)) { return false; }
    return controller != null && controller != playerNumber;
}

function canHarmIn(id, attackerNumber, defenderNumber) {
    // Players can't harm Rivals in the Twisted Passage (Crises still can)
    if (id == twistedPassageId && typeof attackerNumber == "number" && typeof defenderNumber == "number") { return false; }
    // A campaign's Armistice: Members can't harm each other or Free buildings (campaign/commonwealth.js)
    if (typeof isArmisticeBlocked == "function" && isArmisticeBlocked(attackerNumber, defenderNumber)) { return false; }
    // The Truce Law: a Regent can't harm or tax a Rival Regent where there are Imperial ships
    return !(hasImperialShips(id) && isRegentNumber(attackerNumber) && isRegentNumber(defenderNumber));
}

// Moving (rulebook p.13): to an adjacent system. From a system with a Loyal starport, a Catapult
// keeps going until the ships move into a gate controlled by anyone else, or into any planet.
// Control is checked before moving in

function canCatapultFrom(from, playerNumber) {
    // A Catapult starts from a system with a Loyal starport. A Leader can change that (leaderrules.js)
    // Catapult Overdrive: the Gate Wraith Catapults with Rival starports it controls too (campaign/gatewraith.js)
    // Slipstream Drive: from its Flagship, in its prelude (campaign/flagships.js)
    // A Free starport it controls too (campaign rulebook p.15)
    const base = getBuildings(from, playerNumber, "starport").length > 0 || (typeof playerNumber == "number" && getBuildings(from, freeOwner, "starport").length > 0 && canUseFreeIn(from, playerNumber))
        || (typeof canOverdriveFrom == "function" && canOverdriveFrom(from, playerNumber))
        || (typeof isSlipstreamFrom == "function" && isSlipstreamFrom(from, playerNumber))
        // A Seeker Golem: a Catapult from any one system (campaign/fatebots.js)
        || (typeof humanMove != "undefined" && humanMove != null && humanMove.seeker && humanMove.from == from)
        || (typeof botSeeker != "undefined" && botSeeker != null && botSeeker.player == playerNumber);
    return typeof getLeaderCatapult == "function" ? getLeaderCatapult(from, playerNumber, base) : base;
}

function afterHarm(player, system, harmed) {
    // A player harmed pieces outside a battle (Ruthless, Fire Rifles, Martyr). harmed: [{ owner, kind }].
    // In a campaign, the laws on harm apply (campaign/commonwealth.js). Returns lines to show
    return typeof applyHarmLaws == "function" ? applyHarmLaws(player, system, harmed) : [];
}

function getHarmNotes(player, system, harmed) {
    // Before the harm: what those laws will do, as HTML notes
    return typeof getHarmLawNotes == "function" ? getHarmLawNotes(player, system, harmed) : "";
}

function isBuiltDamaged(id, playerNumber, kind) {
    // A piece built in a system a Rival controls is damaged (rulebook p.12). Lore can change that
    // A Commonwealth Member building at a Free building builds fresh pieces (campaign/commonwealth.js)
    const base = isControlledByOther(id, playerNumber) && !(typeof isMemberFreeSystem == "function" && isMemberFreeSystem(id, playerNumber) && getBuildings(id, freeOwner).length > 0);
    return typeof getLoreBuildDamaged == "function" ? getLoreBuildDamaged(id, playerNumber, kind, base) : base;
}

function getMoveDestinations(from, playerNumber, movingFresh = null, once = false, withImperial = false) {
    // A Lore card can let fresh ships move one more time (Sprinter Drives, leaderrules.js). once: not that
    const reached = getMoveDestinationsOnce(from, playerNumber, movingFresh, withImperial);
    return !once && typeof getLoreExtraMoves == "function" ? getLoreExtraMoves(from, playerNumber, reached) : reached;
}

function getMoveDestinationsOnce(from, playerNumber, movingFresh = null, withImperial = false) {
    // Every system its ships at from could reach with one Move action. movingFresh: how many fresh
    // ships are moving (all of them at from if not given). withImperial: Imperial ships go too (#238)
    // A campaign's Song of the Banner: between planets with Banners as if adjacent (campaign/hegemon.js)
    const linked = runCampaignHook("movesAsAdjacent", from, playerNumber) || [];
    const adjacent = linked.length > 0 ? [...new Set(getAdjacent(from).concat(linked))] : getAdjacent(from);
    if (!canCatapultFrom(from, playerNumber)) { return adjacent; }
    const moving = movingFresh != null ? movingFresh : getShips(from, playerNumber).fresh;
    const reached = new Set();
    const queue = [from];
    while (queue.length > 0) {
        const at = queue.shift();
        getAdjacent(at).forEach(next => {
            if (next == from || reached.has(next)) { return; }
            reached.add(next);
            // It can keep going only through a gate no one else controls, checked before the ships
            // move in (rulebook p.13; #184 was looked at again and this stands)
            if (isGate(next) && !isCatapultStop(next, playerNumber, withImperial)) { queue.push(next); }
        });
    }
    linked.forEach(id => reached.add(id));
    return [...reached];
}

// Imperial ships moving with a Regent's ships (campaign rulebook p.10, #238): 1 for each of its
// own ships moving with them, from a system where it has pieces (the Presence Law)

function canTakeImperial(from, playerNumber) {
    return canCommandEmpire(playerNumber) && getSystem(from).imperial != null && hasImperialShips(from);
}

function hasImperialOfficers(playerNumber) {
    // Imperial Officers (campaign/fatebots.js): its holder ignores the Presence and Movement Laws,
    // so it can move Imperial ships anywhere, any number, with or without its own ships
    return typeof ignoresPresenceLaw == "function" && ignoresPresenceLaw(playerNumber);
}

function getMoveDestinationsWithImperial(from, playerNumber, movingFresh = null, once = false) {
    // Where its ships at from can go, Imperial ships there going too if that gets them further (a
    // Rival Regent's gate doesn't stop them, #238)
    const alone = getMoveDestinations(from, playerNumber, movingFresh, once);
    if (!canTakeImperial(from, playerNumber)) { return alone; }
    return [...new Set(alone.concat(getMoveDestinations(from, playerNumber, movingFresh, once, true)))];
}

function getImperialRepairSystems(playerNumber) {
    // Where a Regent can repair a damaged Imperial ship: with its own pieces there (the Presence Law,
    // campaign rulebook p.10). Imperial Officers ignores that (campaign/fatebots.js)
    if (!canCommandEmpire(playerNumber)) { return []; }
    const anywhere = typeof ignoresPresenceLaw == "function" && ignoresPresenceLaw(playerNumber);
    return getSystemIds().filter(id => getSystem(id).imperial != null && getImperial(id).damaged > 0 && (anywhere || hasLoyalPiece(id, playerNumber)));
}

function repairImperial(id) {
    const imperial = getImperial(id);
    if (imperial.damaged > 0) { setImperial(id, imperial.fresh + 1, imperial.damaged - 1); }
}

function moveImperial(from, to, fresh, damaged) {
    const there = getImperial(from), here = getImperial(to);
    setImperial(from, there.fresh - fresh, there.damaged - damaged);
    setImperial(to, here.fresh + fresh, here.damaged + damaged);
}

function moveBlight(from, to, fresh, damaged) {
    // As many of those as are there (campaign/blightcards.js)
    const there = getBlight(from), here = getBlight(to);
    const moving = { fresh: Math.min(fresh, there.fresh), damaged: Math.min(damaged, there.damaged) };
    setBlight(from, there.fresh - moving.fresh, there.damaged - moving.damaged);
    setBlight(to, here.fresh + moving.fresh, here.damaged + moving.damaged);
}

function repairBlight(id, back = false) {
    // One damaged Blight turned fresh, or back again
    const blight = getBlight(id), change = back ? -1 : 1;
    if ((back ? blight.fresh : blight.damaged) > 0) { setBlight(id, blight.fresh + change, blight.damaged - change); }
}

function getMoveStop(from, to, playerNumber) {
    // Where ships heading for to will really stop: to if they can reach it, otherwise the first gate
    // on a Catapult route there that someone else controls (the user). null if they can't get
    // anywhere towards it
    if (canMove(from, to, playerNumber)) { return to; }
    if (!canCatapultFrom(from, playerNumber)) { return null; }
    // The shortest route through gates, whoever controls them
    const parent = { [from]: null };
    const queue = [from];
    while (queue.length > 0 && parent[to] === undefined) {
        const at = queue.shift();
        if (at != from && !isGate(at)) { continue; }
        getAdjacent(at).forEach(next => { if (parent[next] === undefined) { parent[next] = at; queue.push(next); } });
    }
    if (parent[to] === undefined) { return null; }
    const route = [];
    for (let at = to; at != from; at = parent[at]) { route.unshift(at); }
    return route.find(id => id == to || (isGate(id) && isControlledByOther(id, playerNumber))) || null;
}

function canMove(from, to, playerNumber, movingFresh = null, withImperial = false) {
    return getMoveDestinations(from, playerNumber, movingFresh, false, withImperial).includes(to);
}

// Totals, for the panels and the bots

function getBoardShips(playerNumber) {
    return getSystemIds().reduce((total, id) => { const ships = getShips(id, playerNumber); return total + ships.fresh + ships.damaged; }, 0);
}

function getBoardBuildings(playerNumber, kind) {
    return getSystemIds().flatMap(id => getBuildings(id, playerNumber, kind).map(building => ({ ...building, system: id })));
}

function getGateCityTypes(gate) {
    // A gate city (Gate Stations) matches all cities in its cluster: the types of the planets there
    // with a city on, anyone's (Lore 11). It can be taxed for any of them, and destroying it Provokes
    // Outrage of all of them. Cities in the Twisted Passage are Psionic
    if (gate == twistedPassageId) { return ["psionics"]; }
    const cluster = getCluster(gate);
    return preludeResources.filter(resource => getSystemIds().some(id => isPlanet(id) && getCluster(id) == cluster && getPlanetResource(id) == resource && getBuildings(id, null, "city").length > 0));
}

function getCityTypes(id) {
    // What a city in this system counts as: its planet's type, or a gate city's types
    if (isGate(id)) { return getGateCityTypes(id); }
    const resource = getPlanetResource(id);
    return resource != null ? [resource] : [];
}

function getBoardCities(playerNumber, resource = null) {
    // Its cities, or those that count as this type: a gate city counts as each of its types
    return getBoardBuildings(playerNumber, "city").filter(city => resource == null || getCityTypes(city.system).includes(resource));
}

function getSystemsWithShips(playerNumber) {
    return getSystemIds().filter(id => { const ships = getShips(id, playerNumber); return ships.fresh + ships.damaged > 0; });
}

function getControlledSystems(playerNumber) {
    return getSystemIds().filter(id => getController(id) == playerNumber);
}

function getBuildableSystems(playerNumber) {
    // Planets with an empty slot and a Loyal piece (rulebook p.12), and gates it may build on with
    // Gate Ports or Gate Stations. With a campaign Flagship, no cities or starports in the map's slots:
    // they go on its Flagship board (campaign rulebook p.22); Gate Ports and Cloud Cities still can (p.25)
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    const flagship = player != null && typeof hasFlagship == "function" && hasFlagship(player);
    // A Commonwealth Member builds at Free buildings the Empire doesn't control too (campaign/commonwealth.js)
    const memberFree = id => typeof isMemberFreeSystem == "function" && isMemberFreeSystem(id, playerNumber) && getBuildings(id, freeOwner).length > 0;
    return getSystemIds().filter(id => (isPlanet(id) ? !flagship && getEmptySlotCount(id) > 0 : getGateBuildKinds(id, playerNumber).length > 0) && (hasLoyalPiece(id, playerNumber) || memberFree(id)));
}

function getExtraCitySystems(playerNumber) {
    // Planets with an empty slot where it may build a city without a Loyal piece there, by a campaign
    // rule (the Magnate's Prospectors). Not ones it may build on anyway
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    if (player == null) { return []; }
    const buildable = getBuildableSystems(playerNumber);
    return (runCampaignHook("citySystems", player) || []).filter(id => !buildable.includes(id));
}

function canTaxAgain(player, city) {
    // A city it has taxed this turn may be taxed again, by a campaign rule (the Open Economy)
    return runCampaignHook("taxAgain", player, city) === true;
}

// The Free States (campaign rulebook p.15): a player may build ships at Free starports it controls and
// Catapult from them, and repair Free cities and starports it controls. A Commonwealth Member uses
// Free buildings the Empire doesn't control as if Loyal (campaign/commonwealth.js)

function canUseFreeIn(id, playerNumber) {
    if (typeof playerNumber != "number") { return false; }
    return getControllerFor(id, playerNumber) == playerNumber || (typeof isMemberFreeSystem == "function" && isMemberFreeSystem(id, playerNumber));
}

function getControlledFreeStarports(playerNumber) {
    return getSystemIds().filter(id => getBuildings(id, freeOwner, "starport").length > 0 && canUseFreeIn(id, playerNumber));
}

function getFreeRepairOptions(playerNumber) {
    // Damaged Free buildings in systems it controls: [{ system, kind }], one of each kind per system
    return getSystemIds().filter(id => canUseFreeIn(id, playerNumber))
        .flatMap(id => [...new Set(getBuildings(id, freeOwner).filter(building => building.damaged).map(building => building.kind))].map(kind => ({ system: id, kind: kind })));
}

function repairFreeBuilding(id, kind, damaged = false) {
    const building = getBuildings(id, freeOwner, kind).find(item => item.damaged != damaged);
    if (building != null) { building.damaged = damaged; }
}

function getTaxableCities(playerNumber) {
    // Its Loyal cities, and Rival cities in systems it controls (rulebook p.12). A gate city once for
    // each of its types, as it can be taxed for any one of them (Gate Stations)
    const cities = getSystemIds().flatMap(id => getBuildings(id, null, "city")
        // In a campaign: the Empire's systems where it has Presence, but not a Rival Regent's city where
        // there are Imperial ships (the Truce Law)
        .filter(city => city.owner == playerNumber || (getControllerFor(id, playerNumber) == playerNumber && canHarmIn(id, playerNumber, city.owner)))
        .flatMap(city => getCityTypes(id).map(resource => ({ system: id, owner: city.owner, resource: resource, gate: isGate(id) }))));
    // Leaders that change what can be taxed (leaderrules.js)
    const withLeaders = typeof getLeaderTaxableCities == "function" ? getLeaderTaxableCities(playerNumber, cities) : cities;
    // A campaign Lord taxes any city in its Fiefs (campaign/fiefs.js)
    const withFiefs = typeof addFiefCities == "function" ? addFiefCities(playerNumber, withLeaders) : withLeaders;
    // A Flagship's Control Array in a gate: any city in its cluster (campaign/flagships.js)
    // A Commonwealth Member taxes Free cities the Empire doesn't control (campaign/commonwealth.js)
    const withMembers = typeof addCommonwealthCities == "function" ? addCommonwealthCities(playerNumber, withFiefs) : withFiefs;
    const withControl = typeof addControlArrayCities == "function" ? addControlArrayCities(playerNumber, withMembers) : withMembers;
    // The Steward's Imperial Authority: any city the Empire controls (campaign/fatebots.js)
    const withAuthority = typeof addImperialAuthorityCities == "function" ? addImperialAuthorityCities(playerNumber, withControl) : withControl;
    // The Redeemer's and the Guardian's Ire: not its own cities on those planets unless it controls them (campaign/fatebots.js)
    return typeof removeIreTaxCities == "function" ? removeIreTaxCities(playerNumber, withAuthority) : withAuthority;
}

// The setup cards (rulebook p.4-5): the clusters out of play, and each seat's A, B and C systems.
// Seat 1 has the initiative, then clockwise. A has a city and 3 ships, B a starport and 3 ships,
// C 2 ships (in each of two systems with 2 players). Read from the cards with the map's cluster
// numbers: clockwise from the top 1-6, and within a cluster a, c, h clockwise
const setupCards = [
    { name: "Frontiers", players: 2, experienced: true, outOfPlay: [1, 6], seats: [["5h", "4h", ["3g", "3h"]], ["3a", "5a", ["5g", "4a"]]] },
    { name: "Mix Up 1", players: 2, outOfPlay: [2, 5], seats: [["4c", "3c", ["1g", "6a"]], ["6h", "3h", ["4g", "1c"]]] },
    { name: "Homelands", players: 2, outOfPlay: [1, 4], seats: [["5a", "6a", ["5g", "5h"]], ["3h", "3a", ["3g", "2a"]]] },
    { name: "Mix Up 2", players: 2, outOfPlay: [1, 4], seats: [["5c", "2a", ["3g", "6c"]], ["2c", "6a", ["5g", "3h"]]] },
    { name: "Mix Up", players: 3, outOfPlay: [1, 4], seats: [["3h", "5c", ["2g"]], ["5h", "2a", ["3g"]], ["2h", "3a", ["5g"]]] },
    { name: "Frontiers", players: 3, outOfPlay: [2, 3], seats: [["1h", "4h", ["6g"]], ["5h", "1c", ["5g"]], ["4c", "6a", ["1g"]]] },
    { name: "Homelands", players: 3, outOfPlay: [5, 6], seats: [["2h", "3c", ["3g"]], ["1h", "2a", ["2g"]], ["1a", "4h", ["4g"]]] },
    { name: "Core Conflict", players: 3, experienced: true, outOfPlay: [3, 6], seats: [["1h", "2c", ["1g"]], ["2h", "1c", ["2g"]], ["1a", "2a", ["4g"]]] },
    { name: "Mix Up 1", players: 4, outOfPlay: [3], seats: [["4a", "6h", ["1g"]], ["4h", "5h", ["6g"]], ["5a", "1h", ["4g"]], ["6a", "1a", ["5g"]]] },
    { name: "Mix Up 2", players: 4, outOfPlay: [4], seats: [["5h", "3a", ["2g"]], ["3h", "5c", ["1g"]], ["2h", "1h", ["3g"]], ["1a", "2a", ["5g"]]] },
    { name: "Frontiers", players: 4, outOfPlay: [5], seats: [["1h", "3c", ["2g"]], ["2h", "6h", ["3g"]], ["4c", "2a", ["6g"]], ["1a", "6a", ["4g"]]] },
    { name: "Mix Up 3", players: 4, outOfPlay: [6], seats: [["3h", "5c", ["1g"]], ["1a", "3a", ["2g"]], ["1h", "4h", ["3g"]], ["4a", "2c", ["5g"]]] }
];

function getSetupCards(count) {
    return setupCards.filter(card => card.players == count);
}

function getStartingPieces(player) {
    // [[building, ships] for A, B and C]: the usual ones, or its Leader's (Leaders & Lore)
    return (leadersAndLore && player.leader != null) ? getLeaderCard(player.leader).pieces : [["city", 3], ["starport", 3], [null, 2]];
}

// Where the ambition boxes' resources come from with 2 players (rulebook p.4, step K)
const outOfPlayAmbitions = { materials: "tycoon", fuel: "tycoon", weapons: "warlord", relics: "keeper", psionics: "empath" };

function applySetupCard(card) {
    // Everyone's starting pieces on the board, their starting resources (from their A and B
    // planets, unless their Leader gave them theirs) and, with 2 players, the ambition boxes
    board = newBoard();
    board.outOfPlay = card.outOfPlay.slice();
    board.setupCard = card.name;
    const place = (id, player, [building, ships]) => {
        addShips(id, player.number, ships);
        if (building != null) { placeBuilding(id, player.number, building); }
    };
    getTurnOrder().forEach((player, seat) => {
        const [a, b, c] = card.seats[seat];
        const pieces = getStartingPieces(player);
        place(a, player, pieces[0]);
        place(b, player, pieces[1]);
        c.forEach(id => place(id, player, pieces[2]));
        if (!(leadersAndLore && player.leader != null)) {
            [a, b].forEach(id => { const resource = getPlanetResource(id); setPlayerResource(player, resource, player[resource + "Value"] + 1); });
        }
        player.startingCity = 0;
        syncPanelFromBoard(player);
    });
    if (players.length == 2) {
        neutralCounts = {};
        getAllSystemIds().filter(id => isPlanet(id) && !isSystemInPlay(id)).forEach(id => {
            const ambition = outOfPlayAmbitions[getPlanetResource(id)];
            neutralCounts[ambition] = (neutralCounts[ambition] || 0) + 1;
        });
    }
    SaveAllSettings();
}

function syncPanelFromBoard(player) {
    // The panel's board tiles follow the board: ships on it, starports and cities by planet type
    setPlayerResource(player, "shipsBoard", getBoardShips(player.number));
    setPlayerResource(player, "starports", getBoardBuildings(player.number, "starport").length);
    // Each city once, by its planet's type. A gate city under its first type, so the total is right;
    // its other types count through the board (getBoardCities). With no type yet, startingCity holds it
    const cities = getBoardBuildings(player.number, "city");
    const counted = resource => cities.filter(city => getCityTypes(city.system)[0] == resource).length;
    cityCounters.forEach(counter => setPlayerResource(player, counter, counted(counter.replace(/^cities/, "").toLowerCase())));
    player.startingCity = cities.filter(city => getCityTypes(city.system).length == 0).length;
    const total = document.getElementById("citiestotal" + player.number);
    if (total != null) { total.innerHTML = getCityCount(player); }
    // A campaign Flagship's section (campaign/flagships.js)
    if (typeof renderFlagshipSection == "function" && player.flagship != null) { renderFlagshipSection(player); }
}

function getPiecesText(id) {
    // e.g. "Player 1: 3 ships, a city. Player 2: 2 ships (1 damaged)"
    const system = getSystem(id);
    const count = (pieces, word) => pieces.fresh + pieces.damaged > 0 ? (pieces.fresh + pieces.damaged) + " " + word + (pieces.damaged > 0 ? " (" + pieces.damaged + " damaged)" : "") : null;
    const owners = [...new Set(Object.keys(system.ships).map(Number).concat(system.buildings.map(building => building.owner).filter(owner => owner != freeOwner), (system.flagships || []).map(flagship => flagship.owner)))].sort();
    const lines = owners.map(number => {
        const ships = getShips(id, number);
        const parts = [];
        if (ships.fresh + ships.damaged > 0) { parts.push((ships.fresh + ships.damaged) + " ship" + (ships.fresh + ships.damaged == 1 ? "" : "s") + (ships.damaged > 0 ? " (" + ships.damaged + " damaged)" : "")); }
        getBuildings(id, number).forEach(building => parts.push("a " + (building.damaged ? "damaged " : "") + building.kind));
        (system.flagships || []).filter(flagship => flagship.owner == number).forEach(flagship => parts.push("a " + (flagship.damaged ? "damaged " : "") + "Flagship"));
        return "Player " + number + ": " + parts.join(", ");
    });
    // The campaign's pieces (#85)
    const imperial = system.imperial != null ? count(system.imperial, "Imperial ship" + (system.imperial.fresh + system.imperial.damaged == 1 ? "" : "s")) : null;
    if (imperial != null) { lines.push(imperial); }
    const free = getBuildings(id, freeOwner).map(building => "a " + (building.damaged ? "damaged " : "") + "Free " + building.kind);
    if (free.length > 0) { lines.push(free.join(", ")); }
    const blight = system.blight != null ? count(system.blight, "Blight") : null;
    if (blight != null) { lines.push(blight); }
    (system.tokens || []).forEach(token => lines.push(getTokenText(token)));
    return lines.join(". ");
}

// Saving: with the rest of the game (storage.js)

// An empty board until a game is started or loaded
board = newBoard();

function loadBoard() {
    const saved = getSettingObject("board");
    board = (saved != null && saved.systems != null) ? saved : newBoard();
    // Games saved before a system, or the campaign's pieces, existed
    getMapSystemIds().forEach(id => { board.systems[id] = Object.assign(newSystem(), board.systems[id] || {}); });
    if (board.twistedPassage != null) { board.systems[twistedPassageId] = Object.assign(newSystem(), board.systems[twistedPassageId] || {}); }
    if (board.clusterTokens == null) { board.clusterTokens = {}; }
}
