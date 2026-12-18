// Book of Liberation (the Founder's Lore card, gained for completing Act I): "You cannot harm Free
// buildings. You may build Free buildings, except in Empire-controlled systems. When you build a Free
// building on a planet, clear your Outrage of its type."

const founderFate = 2;

function hasBookOfLiberation(player) {
    if (!campaignMode || campaign == null || player == null || typeof player.number != "number" || campaign.act == null) { return false; }
    const state = getCampaignPlayer(player);
    if (state == null) { return false; }
    // Still the Founder after Act I: kept, so it was completed
    if (campaign.act > 1 && state.fate == founderFate) { return true; }
    // Another Fate since: their Act I Fate, and its Resolution as the Court deck has it (courtdeck.js)
    return (campaign.firstFates || {})[player.number] == founderFate
        && (getCourtDeck().changes || []).some(change => change.from == getFate(founderFate).name + ", " + actNames[1] + " completed");
}

function cannotHarmFree(player) {
    return hasBookOfLiberation(player);
}

function cannotBattleFree(player) {
    // Nor while an Armistice is in the Court, for a Member (campaign/commonwealth.js, #315)
    return cannotHarmFree(player) || (typeof isArmisticeBlocked == "function" && isArmisticeBlocked(player.number, freeOwner));
}

function getFreeBuildSystems(player) {
    // Planets with an empty slot and a Loyal piece (or a Free building, for a Member: "as if Loyal"), not
    // controlled by the Empire. With a Flagship too: it only rules out Loyal buildings (rulebook p.22)
    if (!hasBookOfLiberation(player)) { return []; }
    const number = player.number;
    return getSystemIds().filter(id => isPlanet(id) && getEmptySlotCount(id) > 0 && !isEmpireControlled(id)
        && (hasLoyalPiece(id, number) || (isMemberFreeSystem(id, number) && getBuildings(id, freeOwner).length > 0)));
}

function getFreeBuildOptions(player) {
    return getFreeBuildSystems(player).flatMap(id => ["city", "starport"].map(kind => ({ system: id, kind: "freeBuilding", building: kind, damaged: isBuiltDamaged(id, player.number, kind) })));
}

function buildFreeBuilding(player, system, building, damaged) {
    // On the board, and their Outrage of the planet's type cleared. Returns null, or what to undo:
    // { resource, agent } when there was one
    if (!placeBuilding(system, freeOwner, building, damaged)) { return null; }
    const resource = getPlanetResource(system);
    // Only trying it out (boardbot.js withBoardCopy): the board is a copy, but their Outrage is not
    if (boardCopies > 0) { return {}; }
    if (!(player.outraged || []).includes(resource)) { return {}; }
    const agent = (player.outrageAgents || {})[resource];
    clearOutrage(player, resource);
    return { resource: resource, agent: agent };
}

function undoFreeBuilding(player, action) {
    const buildings = getSystem(action.system).buildings;
    const at = buildings.findIndex(item => item.owner == freeOwner && item.kind == action.building && item.damaged == action.damaged);
    if (at >= 0) { buildings.splice(at, 1); }
    const cleared = action.cleared;
    if (cleared == null || cleared.resource == null) { return; }
    // Another they built this turn on a planet of that type clears it all the same
    const other = getBoardActions(player).find(item => item !== action && item.kind == "freeBuilding" && getPlanetResource(item.system) == cleared.resource);
    if (other != null) { other.cleared = cleared; return; }
    player.outraged = (player.outraged || []).filter(held => held != cleared.resource).concat(cleared.resource);
    if (cleared.agent != null) { player.outrageAgents = { ...(player.outrageAgents || {}), [cleared.resource]: cleared.agent }; }
    showOutrageRow(player);
}

function getFreeBuildHtml(player, options) {
    // The Build window's section (the user's mock-up, 2026-12-16): a row per system. options have their index
    if (options.length == 0) { return ""; }
    const outraged = player.outraged || [];
    const row = id => {
        const picks = options.filter(option => option.system == id);
        const slots = getEmptySlotCount(id);
        return "<div class=\"btn btn-outline-secondary text-start d-flex align-items-center gap-2 " + getSystemBarClass(id) + "\" style=\"cursor:default\" id=\"freeBuild_" + id + "\"><div class=\"flex-fill\">" + getSystemName(id)
            + "<small class=\"d-block text-secondary\">" + slots + " empty slot" + (slots == 1 ? "" : "s") + (outraged.includes(getPlanetResource(id)) ? " &middot; clears your " + preludeResourceNames[getPlanetResource(id)] + " Outrage" : "")
            + (picks[0].damaged ? " &middot; damaged: a Rival controls it" : "") + "</small></div>"
            + picks.map(option => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" id=\"humanOption" + option.index + "\" onclick=\"humanBuild(" + option.index + ")\">" + capitalise(option.building) + "</button>").join("") + "</div>";
    };
    // Protect Freedom, their Act II objective
    const objective = campaign.act == 2 && hasFate(player, founderFate) ? "A Free city advances your objective 1 each chapter while the Empire doesn't control it. " : "";
    return "<div class=\"small text-secondary mt-3\">Free buildings (Book of Liberation)</div><div class=\"small mb-2\">" + objective + "Building either clears your Outrage of the planet's type.</div>"
        + "<div class=\"d-grid gap-2\">" + [...new Set(options.map(option => option.system))].map(row).join("") + "</div>";
}

function chooseFreeBuild(player) {
    // A bot's. The Founder: a Free city, for its objective (Act II) and its grand ambitions (Act III),
    // unless it's short of ships to hold anything. Another Fate: to clear an Outrage it needs gone
    // Not once its Act II objective is done
    const founder = hasFate(player, founderFate) && !(campaign.act == 2 && getCampaignPlayer(player).objective <= 0);
    const systems = getFreeBuildSystems(player);
    if (systems.length == 0 || (founder && player.shipsBoardValue < fewShipsOnBoard)) { return null; }
    const clears = id => (player.outraged || []).includes(getPlanetResource(id)) && getResourceNeed(player, getPlanetResource(id)) > 0;
    const mine = id => (getControllerFor(id, player.number) == player.number ? 2 : 0) - (isControlledByOther(id, player.number) ? 2 : 0);
    const system = systems.filter(id => founder || clears(id)).sort((a, b) => mine(b) - mine(a) || clears(b) - clears(a))[0];
    if (system == null) { return null; }
    const why = [founder ? (campaign.act == 2 ? "A Free city advances its objective each chapter the Empire doesn't control it" : "Free cities count for its grand ambitions") : null,
        clears(system) ? "it clears its " + preludeResourceNames[getPlanetResource(system)] + " Outrage" : null].filter(text => text != null).join(", and ");
    return { system: system, kind: "freeBuilding", building: "city", damaged: isBuiltDamaged(system, player.number, "city"), reason: capitalise(why) + " (Book of Liberation)." };
}
