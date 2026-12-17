// Blighted Reach campaign (#299): the Pathfinder's Clues in Act II. What a Clue gives besides the Clue
// (Uncovering Clues), and where a bot looks next, from what the Clues so far say. The Clues themselves,
// and who keeps the secret planet, are in fatehuman.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const pathfinderFate = 9;
const clueTokens = 6;

const clueWeights = {
    portal: 8,   // the Portal there: what it's worth to the objective
    check: 1,    // a Check Clue
    city: 0.5,   // each city there gives 1 resource
    starport: 0.5 // each starport there places 2 ships
};

function getClueLog() {
    // Every Clue placed this Act: [{ system, result }], "check" or "x", whether its token is still on the map
    if (campaign.clueLog == null) { campaign.clueLog = getSystemIds().flatMap(id => getTokens(id).filter(token => token.kind == "clue").map(token => ({ system: id, result: (token.side || 0) == 0 ? "check" : "x" }))); }
    return campaign.clueLog;
}

function getPortalCandidates() {
    // The planets the Portal could still be at, from the Clues everyone can see
    const fits = (id, clue) => { const alike = getCluster(id) == getCluster(clue.system) || id.slice(-1) == clue.system.slice(-1); return id != clue.system && alike == (clue.result == "check"); };
    const planets = getSystemIds().filter(isPlanet);
    const left = planets.filter(id => getClueLog().every(clue => fits(id, clue)));
    // A human holder can get one wrong: then it knows nothing
    return left.length > 0 ? left : planets.filter(id => !getClueLog().some(clue => clue.system == id));
}

function getClueWorth(system, candidates = getPortalCandidates()) {
    const w = clueWeights, count = kind => getBuildings(system, null, kind).length;
    const checks = candidates.filter(id => id != system && (getCluster(id) == getCluster(system) || id.slice(-1) == system.slice(-1))).length;
    return ((candidates.includes(system) ? w.portal : 0) + checks * w.check) / candidates.length + count("city") * w.city + count("starport") * w.starport;
}

function getCluePay(player, system) {
    // The resources that pay for a Clue there: no type of planet in that cluster
    const types = getSystemIds().filter(id => isPlanet(id) && getCluster(id) == getCluster(system)).map(getPlanetResource);
    return preludeResources.filter(resource => !types.includes(resource));
}

function isSeekingPortal(player) {
    return campaign != null && campaign.act == 2 && hasFate(player, pathfinderFate) && !getSystemIds().some(id => getTokens(id).some(token => token.kind == "portal"));
}

function getClueOffer(player) {
    // A bot's Uncover a Clue where its Flagship is, or null
    const spot = campaign != null && campaign.portalHolder != null && isSeekingPortal(player) ? getClueSpot(player) : null;
    if (spot == null) { return null; }
    const pay = spot.pay.slice().sort((a, b) => getResourceNeed(player, a) - getResourceNeed(player, b) || player[b + "Value"] - player[a + "Value"])[0];
    const gains = getClueGainsText(player, spot.system);
    return { label: "Uncover a Clue", text: "spend 1 " + preludeResourceNames[pay] + " to uncover a Clue at its Flagship's planet, " + getSystemName(spot.system) + (gains != null ? ", and " + gains.charAt(0).toLowerCase() + gains.slice(1) : "") + " (Uncovering Clues)", costs: { [pay]: 1 }, decided: true,
        why: "Find the Portal: each Check Clue advances its objective, and the Portal is worth 8.", where: { kind: "fate:clue", system: spot.system } };
}

// "Gain 1 resource of the planet type for each city there, and place 2 ships there for each starport there"

function getClueGains(player, system) {
    const resource = getPlanetResource(system);
    return { resource: resource, count: Math.min(getBuildings(system, null, "city").length, getResourceSupply(resource)), ships: Math.min(getBuildings(system, null, "starport").length * 2, getShipSupply(player)) };
}

function getClueGainsText(player, system) {
    const gains = getClueGains(player, system);
    const parts = [gains.count > 0 ? "gain " + gains.count + " " + preludeResourceNames[gains.resource] + " (" + (gains.count == 1 ? "a city" : gains.count + " cities") + " there)" : "", gains.ships > 0 ? "place " + gains.ships + " fresh ships there (a starport)" : ""].filter(text => text != "").join(" and ");
    return parts == "" ? null : parts.charAt(0).toUpperCase() + parts.slice(1);
}

function applyClueGains(player, system) {
    // Returns what it gained, as text, or null
    const gains = getClueGains(player, system), text = getClueGainsText(player, system);
    if (text == null) { return null; }
    if (gains.count > 0) {
        setPlayerResource(player, gains.resource, player[gains.resource + "Value"] + gains.count);
        if (!player.isHuman) { returnOverCapacity(player); }
    }
    if (gains.ships > 0) { addShips(system, player.number, gains.ships); }
    syncPanelFromBoard(player);
    if (!player.isHuman) { showMessageToast("Player " + player.number + ": Uncovering Clues", text + ", at " + getSystemName(system) + "."); }
    return text;
}

function noteClue(system, result) {
    // Before its token goes down: kept for what it says, and with all 6 on the map, the first one is taken back
    const log = getClueLog();
    if (result != "portal") { log.push({ system: system, result: result }); }
    const placed = getSystemIds().filter(id => getTokens(id).some(token => token.kind == "clue"));
    if (result == "portal" || placed.length < clueTokens) { return null; }
    const first = log.map(clue => clue.system).find(id => placed.includes(id)) || placed[0];
    removeToken(first, "clue");
    showMessageToast("Uncovering Clues", "All " + clueTokens + " Clue tokens are on the map, so the one at " + getSystemName(first) + " is taken for this Clue.");
    return first;
}

// The end of Act II, for the tokens on the map. The Pathfinder failed: "Place the Portal token at the
// recorded system. Scrap the Clues". The Pacifist failed: "Scrap the Witness tokens on the map"

function applyTokenResolution(player, state) {
    if (campaign.act != 2) { return; }
    const scrap = kind => getSystemIds().forEach(id => { getSystem(id).tokens = getTokens(id).filter(token => token.kind != kind); });
    // Completed, they go to the supply, on their Psionic side
    if (state.fate == 14) { scrap("witness"); }
    if (state.completed || state.fate != pathfinderFate || getPortalSystem() != null) { return; }
    scrap("clue");
    // A bot's secret planet is the app's. A human player is asked for theirs in Act III's setup
    if (campaign.portalPlanet != null) { addToken(campaign.portalPlanet, "portal", null, 0); } else { campaign.portalAsk = campaign.portalHolder; }
}

function setUpRecordedPortal() {
    // Act III's setup steps (setup.js)
    const holder = campaign.portalAsk != null ? getPlayer(campaign.portalAsk) : null;
    if (holder == null || !holder.isHuman || getPortalSystem() != null || (campaign.setupSteps || []).some(step => step.kind == "portal")) { return; }
    campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "portal", player: holder.number });
}

function showPortalSetupWindow(player) {
    document.getElementById("guildTitle").innerHTML = "The Portal";
    const header = document.querySelector("#guildModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("guildBody").innerHTML = tagPlayerNames("<p class=\"mb-2\">The Pathfinder never found the Portal, so it goes on the planet you wrote down at the start of Act II. Which was it?</p>")
        + getPlanetChoicesHtml(getSystemIds().filter(id => isPlanet(id) && isSystemInPlay(id)), id => "placeRecordedPortal('" + id + "')");
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function placeRecordedPortal(system) {
    addToken(system, "portal", null, 0);
    campaign.portalAsk = null;
    finishSetupStep();
}

// Act III, See the Pilgrims Delivered: the Portal under its control, and its Pilgrims brought there. "Move
// each Pilgrim once into a system you control or with your Flagship", so it needs the systems on their way

function getPilgrimSystems(player) {
    return getSystemIds().filter(id => getTokens(id).some(token => token.kind == "pilgrim" && token.owner == player.number));
}

function getPilgrimTarget(player) {
    // Where it wants to Move (fateboard.js getFateMoveTarget), or null
    const portal = getPortalSystem(), n = player.number;
    if (portal == null) { return null; }
    const flagship = getFlagshipSystem(player), mine = getControllerFor(portal, n) == n;
    if (!mine && flagship != null && flagship != portal) {
        return { flagship: true, test: id => id == portal, escort: id => getMostRivalFresh(player, id) - getShips(id, n).fresh, why: "for its Fate: to the Portal, to control it" };
    }
    // Each Pilgrim's ways on, towards the Portal. One open to it is enough
    const open = id => getControllerFor(id, n) == n || id == flagship;
    const ways = getPilgrimSystems(player).filter(id => id != portal).map(id => getAdjacent(id).filter(to => getSystemDistance(to, portal) < getSystemDistance(id, portal)));
    const steps = new Set([portal].concat(...ways));
    const needed = id => mine ? ways.some(way => way.includes(id) && !way.some(open)) : id == portal;
    const held = id => steps.has(id) && !isEmpireControlled(id) && getController(id) == n;
    return { flagship: false, control: true, flagshipStays: flagship == portal ? portal : null, place: id => steps.has(id), test: id => needed(id) && getChapterController(id) != n,
        hold: id => held(id) ? Math.max(getMostRivalFresh(player, id) + 1 - (hasFlagshipAt(id, n) ? 1 : 0), 0) : 0,
        why: mine ? "for its Fate: to a system on its Pilgrims' way to the Portal, to control it" : "for its Fate: to the Portal, to control it" };
}

// The bot wants the resources that pay for its next Clue, and keeps them for it

function getCluePayTypes(player) {
    const open = getSystemIds().filter(id => isPlanet(id) && !getTokens(id).some(token => token.kind == "clue"));
    const candidates = getPortalCandidates(), best = open.sort((a, b) => getClueWorth(b, candidates) - getClueWorth(a, candidates)).slice(0, 3);
    return [...new Set(best.flatMap(id => getCluePay(player, id)))];
}

registerCampaignHook("resourceNeed", (player, resource, need) => {
    if (player.isHuman || !isSeekingPortal(player)) { return undefined; }
    return need < 1 && getCluePayTypes(player).includes(resource) ? 1 : undefined;
});

registerCampaignHook("keepsResource", (player, resource) => {
    if (player.isHuman || !isSeekingPortal(player)) { return undefined; }
    return getCluePayTypes(player).includes(resource) ? true : undefined;
});
