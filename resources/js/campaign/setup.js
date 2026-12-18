// Blighted Reach campaign (#85): setting up Act I at the table (rulebook p.4-6). The app rolls the
// dice and chooses the starting Policy, and each step is ticked off as it's done.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const planetSymbols = ["&#9650;", "&#11042;", "&#9790;"];
const policyNames = { war: "A Policy of War", peace: "A Policy of Peace", escalation: "A Policy of Escalation" };

function rollNumberDie() {
    return 1 + Math.floor(Math.random() * 6);
}

function rollPlanetSymbol() {
    return Math.floor(Math.random() * 3);
}

registerCampaignHook("setUpPlayers", () => {
    // Once the opening Court has been entered. The Imperial Council is always the leftmost card
    ensureCouncilInCourt();
    if (campaign.act == 1) { showActOneSetup(); } else { showLaterActSetup(); }
    return true;
});

function showLaterActSetup() {
    // Acts II and III start as the last Act ended, with these changes (rulebook p.7)
    const act = campaign.act;
    if (campaign.setupRolls == null) {
        campaign.setupRolls = { symbol: rollPlanetSymbol(), clusters: [rollNumberDie(), rollNumberDie()] };
        SaveAllSettings();
    }
    const rolls = campaign.setupRolls;
    // The new Blight on the app's board, once for each Act (#85 stage 7c)
    if (campaign.laterSetupBoard == null || campaign.laterSetupBoard.act !== act) {
        campaign.laterSetupBoard = { act: act, page: 0, ...addLaterActBlight(rolls.symbol) };
        // Then the Fates' tokens (step F)
        campaign.laterSetupBoard.fateLines = applyFateSetupsToBoard(act);
        campaign.setupChecked = act;
        if (players.length == 2) {
            neutralCounts = {};
            // The resources matching the planets in the rolled clusters (#85 stage 7c)
            [...new Set(rolls.clusters)].forEach(cluster => planetLetters.forEach(letter => {
                const ambition = outOfPlayAmbitions[getPlanetResource(cluster + letter)];
                neutralCounts[ambition] = (neutralCounts[ambition] || 0) + 1;
            }));
        }
        SaveAllSettings();
    }
    showLaterSetupPage();
}

// Acts II and III: one window for the Reach, then one for each player in turn order (#304, the user).
// campaign.laterSetupBoard.page is the one it's at, so a reload carries on there

function getSetupStep(text, note = null) {
    return "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\"><span>" + text + (note ? "<small>" + note + "</small>" : "") + "</span></label>";
}

function showLaterSetupPage() {
    const order = getTurnOrder();
    const page = Math.min(campaign.laterSetupBoard.page || 0, order.length);
    const player = page == 0 ? null : order[page - 1];
    const html = (player == null ? getReachSetupHtml() : getPlayerSetupHtml(player))
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"laterSetupNext\" onclick=\"nextLaterSetup()\">" + getLaterSetupButton(player, order[page]) + "</button>";
    const title = actNames[campaign.act] + " setup &middot; " + (player == null ? "The Reach" : "Player " + player.number + ", " + getFate(getCampaignPlayer(player).fate).name);
    showCampaignWindow(title, html, player, true);
}

function getLaterSetupButton(player, next) {
    // A player's own choices on the board come straight after their window (runSetupSteps)
    const step = player == null ? null : (campaign.setupSteps || []).find(item => item.player == player.number);
    const steps = { flagship: "place the Flagship", fateShips: "the ships", passage: "place the Passage", rumors: "place the Rumors", overlordOutrage: "choose the Outrage", resettle: "Resettle", authority: "choose the Policy", portal: "the Portal" };
    if (step != null) { return "Next, " + steps[step.kind]; }
    return next != null ? "Next, setup Player " + next.number : "Done: start chapter 1";
}

function nextLaterSetup() {
    const order = getTurnOrder();
    const board = campaign.laterSetupBoard;
    const player = board.page > 0 ? order[board.page - 1] : null;
    const goOn = () => {
        if (player != null) { returnNeutralResources(player); }
        board.page = (board.page || 0) + 1;
        SaveAllSettings();
        if (board.page <= order.length) { showLaterSetupPage(); return; }
        // The Act has started: a reload now carries on the game
        if (campaign.stage == "actSetup") { campaign.stage = null; SaveAllSettings(); }
        startRoundAfterMulligan();
    };
    const hasSteps = player != null && (campaign.setupSteps || []).some(item => item.player == player.number);
    // The next window changes what this one shows; anything else waits for it to close
    if (!hasSteps && (board.page || 0) < order.length) { goOn(); return; }
    getCampaignModal().addEventListener('hidden.bs.modal', () => setTimeout(() => { if (hasSteps) { runSetupSteps(goOn, player.number); } else { goOn(); } }, 0), { once: true });
    closeCampaignWindow();
}

function returnNeutralResources(player) {
    // With 2 players some Fates' setups return resources from the ambition boxes (#292, #304): the
    // Peacekeeper the Weapons on Warlord, the Redeemer the Relics on Keeper, the Guardian the Material and
    // Fuel on Tycoon
    if (players.length != 2) { return; }
    const ambition = { 15: "warlord", 19: "keeper", 20: "tycoon" }[getFateNumber(player)];
    if (ambition != null) { neutralCounts[ambition] = 0; }
}

function getReachSetupHtml() {
    const act = campaign.act, rolls = campaign.setupRolls, added = campaign.laterSetupBoard;
    const symbol = planetSymbols[rolls.symbol];
    const step = getSetupStep;
    const list = ids => ids.length > 0 ? "Put it at " + ids.map(getSystemChip).join(" ") : "None needed.";
    let html = "<p class=\"mb-2\">Everything stays as " + actNames[act - 1] + " ended, including Power. Do each step on the table and tick it: the app's board already matches.</p>"
        + "<div class=\"turnsection\">"
        + step(act == 2 ? "Flip the lowest-Power ambition marker to its higher side" : "Flip the two lowest-Power ambition markers to their higher sides", "The others start on their lower sides. The app's markers match.")
        + step("1 damaged Blight on each gate with no Blight and no ships", list(added.gates))
        + step("<span class=\"die\">" + symbol + "</span>In each cluster, 1 damaged Blight on the <b>" + symbol + "</b> planet if it has no Blight",
            "If it does have Blight, 1 damaged Blight on each planet in that cluster with no Blight. " + list(added.planets));
    if (players.length == 2) {
        html += "<div class=\"setstep\"><span class=\"setnum\">2p</span><span><span class=\"die\">" + rolls.clusters[0] + "</span><span class=\"die\">" + rolls.clusters[1] + "</span>Put the resources matching the planets in clusters "
            + rolls.clusters[0] + " and " + rolls.clusters[1] + " on the ambition boxes (as much as the supply has). Enter how many:"
            + "<span class=\"neutralsteps\">" + neutralAmbitions.map(ambition => "<span class=\"neutralstep\"><span>" + capitalise(ambition) + "</span>"
                + "<button type=\"button\" onclick=\"stepNeutral('" + ambition + "', -1)\" aria-label=\"One fewer on " + ambition + "\"><i class=\"bi bi-dash\"></i></button>"
                + "<b id=\"neutralSetup_" + ambition + "\">" + (neutralCounts[ambition] || 0) + "</b>"
                + "<button type=\"button\" onclick=\"stepNeutral('" + ambition + "', 1)\" aria-label=\"One more on " + ambition + "\"><i class=\"bi bi-plus\"></i></button></span>").join("") + "</span></span></div>";
    }
    return html + "</div>";
}

function getPlayerSetupHtml(player) {
    const act = campaign.act, state = getCampaignPlayer(player);
    const marker = state.objectiveStart != null ? state.objectiveStart : state.objective;
    return "<p class=\"mb-2\">Do each step on the table and tick it. The app's board and panels already match." + (player.isHuman ? " You may also rearrange your resources." : "") + "</p>"
        + "<div class=\"turnsection\">" + getPlayerSetupRows(player, act).map(row => getSetupStep(row.text, row.note)).join("")
        + getSetupStep(marker != null ? "Flip the objective card over, and put the objective marker on <b>" + marker + "</b>" : "Flip the objective card over", marker != null ? null : "It has grand ambitions, so no objective marker.")
        + "</div>";
}

function getPlayerSetupRows(player, act) {
    // The sentences of its Fate's setup (laterfates.js), one step each, with what the app did on its board
    // in place of the ones it carries out (applyFateSetupsToBoard, applySetupOutrage). [{ text, note }]
    const lines = getSetupOutrageRows(player, act)
        // Games at this window before #304 have plain text
        .concat((campaign.laterSetupBoard.fateLines || []).map(line => typeof line == "string" ? { player: Number((line.match(/Player (\d)/) || [])[1]) || getTurnOrder()[0].number, text: line } : line)
            .filter(line => line.player == player.number));
    const rows = [], used = [];
    (getFateSetupText(getFate(getCampaignPlayer(player).fate), act).match(/.+?\.(?= [A-Z]|$)/g) || []).forEach(sentence => {
        let text = sentence.trim().replace(/\.$/, "");
        // Only with 2 players
        if (text.startsWith("With 2 players, ")) {
            if (players.length != 2) { return; }
            text = capitalise(text.slice("With 2 players, ".length));
        }
        const covering = lines.filter(line => line.covers != null && text.startsWith(line.covers) && !used.includes(line));
        used.push(...covering);
        const notes = covering.filter(line => line.note).map(line => line.text).join(". ");
        if (covering.length == 0 || notes != "") { rows.push({ text: text, note: notes }); }
        covering.filter(line => !line.note).forEach(line => rows.push({ text: line.text, note: null }));
    });
    lines.filter(line => !used.includes(line)).forEach(line => rows.push({ text: line.text, note: null }));
    return rows;
}

function getFlagshipPiecesText(pieces) {
    // "fresh starports on Tractor Beam and Defense Array"
    const slotName = key => flagshipSlots.find(slot => slot.key == key).name;
    return ["starport", "city"].map(kind => {
        const keys = Object.keys(pieces).filter(key => pieces[key] == kind);
        return keys.length == 0 ? null : (keys.length == 1 ? "a fresh " + kind : "fresh " + (kind == "city" ? "cities" : "starports")) + " on " + keys.map(slotName).join(" and ");
    }).filter(text => text != null).join(" and ");
}

function getReturnedText(player, returned) {
    const slots = getOpenSlots(player).length;
    return "Its cities went back to its board, so it has " + slots + " resource slot" + (slots == 1 ? "" : "s") + ": return "
        + [...new Set(returned)].map(resource => "<b>" + returned.filter(other => other == resource).length + " " + getGameIcon(resource) + " " + preludeResourceNames[resource] + "</b>").join(" and ");
}

registerCampaignHook("modeChanged", () => {
    // A game set up for Act II before #304, loaded in its first round: the setup Outrage, and a bot's
    // resources with no slots, once, with a window saying what to put right on the table. Not later, as
    // Outrage gained in play mustn't be cleared
    if (!campaignMode || campaign == null || campaign.act != 2 || campaign.stage != null || campaign.setupChecked === 2 || campaign.fatesApplied !== 2 || roundNumber != 1 || turnNumber != 1) { return undefined; }
    campaign.setupChecked = 2;
    const sections = players.map(player => {
        applySetupOutrage(player, 2);
        const rows = getSetupOutrageRows(player, 2).map(row => row.text);
        const returned = !player.isHuman && hasFlagship(player) ? returnExtraResources(player) : [];
        if (returned.length > 0) { rows.push(getReturnedText(player, returned)); }
        return rows.length == 0 ? "" : "<div class=\"turnsection\"><div class=\"mb-1\">" + getPlayerTag(player) + " &middot; " + getFate(getCampaignPlayer(player).fate).name + "</div>" + rows.map(text => getSetupStep(text)).join("") + "</div>";
    }).join("");
    SaveAllSettings();
    if (sections == "") { return undefined; }
    showCampaignWindow("Act II setup &middot; Put right", "<p class=\"mb-2\">The app missed these steps in Act II's setup. It has done them on the panels: do them on the table too.</p>" + sections
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" data-bs-dismiss=\"modal\">Done</button>", null, true);
    return undefined;
});

// Human players' own setup steps on the board, one window at a time (#85 stage 7d). Saved, so a
// reload carries on: campaign.setupSteps = [{ kind, player, ... }]

let setupStepsThen = null, setupStepsPlayer = null;

function runSetupSteps(then, number = null) {
    // number: only that player's, after their own setup window (#304)
    setupStepsThen = then;
    setupStepsPlayer = number;
    const own = item => number == null || item.player == number;
    const steps = (campaign.setupSteps || []).filter(own);
    if (steps.length == 0) { setupStepsThen = null; setupStepsPlayer = null; then(); return; }
    // Theirs first: each window works on the first step
    campaign.setupSteps = steps.concat(campaign.setupSteps.filter(item => !own(item)));
    const step = steps[0];
    if (step.kind == "flagship") { showFlagshipPlacement(getPlayer(step.player)); }
    // A "C" Fate's Resettle, giving up its Flagship
    if (step.kind == "resettle") { showResettleWindow(getPlayer(step.player)); }
    // Their ships, as their Fate's setup says (campaign/fatehuman.js)
    if (step.kind == "fateShips") { showFateShipsWindow(getPlayer(step.player), step.setup); }
    // The Gate Wraith's first Passage (campaign/gatewraith.js)
    if (step.kind == "passage") { showPassageSetupWindow(getPlayer(step.player)); }
    // A human Pirate's Rumors (campaign/rumors.js)
    if (step.kind == "rumors") { showRumorSetupWindow(getPlayer(step.player)); }
    // A human Overlord's Outrage for 2 ships (#292)
    if (step.kind == "portal") { showPortalSetupWindow(getPlayer(step.player)); }
    // The First Regent's Policy with Govern with Authority (campaign/steward.js)
    if (step.kind == "authority") { showAuthoritySetup(getPlayer(step.player)); }
    if (step.kind == "overlordOutrage") { showOverlordSetupWindow(getPlayer(step.player)); }
}

function getPlanetsOfType(resource) {
    return getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource);
}

function getPlanetChoicesHtml(planets, onclick) {
    // Planets as buttons with their resource colour down the side, as in the Move window
    return "<div class=\"d-grid gap-2\">" + planets.map(id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(id) + "\" id=\"planetChoice_" + id + "\" onclick=\"" + onclick(id) + "\">" + getSystemName(id)
        + "<small class=\"d-block text-secondary\">" + tagPlayerNames(getPiecesText(id) || "Empty") + "</small></button>").join("") + "</div>";
}

function showOverlordSetupWindow(player, resource = null) {
    // The Overlord with no Outrage may Provoke it once, to place 2 ships at a planet of that type
    // (mock-up M3). Not Sycophants as well
    const option = type => "<button type=\"button\" class=\"btn btn-outline-secondary" + (type == resource ? " active" : "") + "\" id=\"overlordOutrage_" + type + "\" onclick=\"showOverlordSetupWindow(getPlayer(" + player.number + "), '" + type + "')\">"
        + getGameIcon(type) + " " + preludeResourceNames[type] + "<small>lose " + getOutrageTypeCount(player, type) + "</small></button>";
    const html = "<p class=\"mb-2\">You have no Outrage: you may <b>Provoke Outrage once</b> to place <b>2 ships</b> at a planet of that type. (It doesn't trigger Sycophants.)</p>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">1 &middot; Which Outrage?</div><div class=\"brseg brseg3\">" + ["materials", "fuel", "weapons"].map(option).join("") + "</div>"
        + "<div class=\"brseg brseg3 mt-1\">" + ["relics", "psionics"].map(option).join("") + "</div>"
        + "<p class=\"small text-secondary mt-1 mb-0\">You discard all your resources and Guild cards of that type (except cards that say to keep them).</p></div>"
        + (resource != null ? "<div class=\"turnsection\"><div class=\"turnlabel\">2 &middot; Where do the 2 ships go?</div>"
            + getPlanetChoicesHtml(getPlanetsOfType(resource), id => "applyOverlordSetup(" + player.number + ", '" + resource + "', '" + id + "')") + "</div>" : "")
        + "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-2\" id=\"overlordSkip\" onclick=\"finishSetupStep()\">Skip: no Outrage</button>";
    document.getElementById("guildTitle").innerHTML = "Overlord setup";
    const header = document.querySelector("#guildModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("guildBody").innerHTML = html;
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function applyOverlordSetup(number, resource, id) {
    const player = getPlayer(number);
    noSycophants = true;
    provokeOutrage(player, resource, false);
    noSycophants = false;
    addShips(id, number, Math.min(2, getShipSupply(player)));
    syncPanelFromBoard(player);
    showMessageToast("Overlord setup", "You Provoked " + preludeResourceNames[resource] + " Outrage and placed 2 ships at " + getSystemName(id) + ".");
    finishSetupStep();
}

function finishSetupStep() {
    campaign.setupSteps = (campaign.setupSteps || []).slice(1);
    SaveAllSettings();
    const modal = document.getElementById("guildModal");
    const next = () => runSetupSteps(setupStepsThen || (() => startRoundAfterMulligan()), setupStepsPlayer);
    if (modal.classList.contains("show")) { modal.addEventListener('hidden.bs.modal', next, { once: true }); bootstrap.Modal.getOrCreateInstance(modal).hide(); }
    else { next(); }
}

function showFlagshipPlacement(player) {
    // A new Flagship goes in a system with Loyal pieces
    const step = campaign.setupSteps[0];
    const places = getSystemIds().filter(id => hasLoyalPiece(id, player.number));
    const option = id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(id) + "\" id=\"flagshipPlace_" + id + "\" onclick=\"placeNewFlagship(" + player.number + ", '" + id + "')\">" + getSystemName(id)
        + "<small class=\"d-block text-secondary\">" + tagPlayerNames(getPiecesText(id)) + "</small></button>";
    document.getElementById("guildTitle").innerHTML = "Your Flagship";
    const header = document.querySelector("#guildModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("guildBody").innerHTML = "<p class=\"mb-2\">You gain a <b>Flagship</b>, starting with " + Object.entries(step.pieces).map(([slot, kind]) => "a " + kind + " on " + flagshipSlots.find(item => item.key == slot).name).join(" and ")
        + ". Your cities and starports on the map become Free ones. Place the Flagship in a system with your pieces:</p>"
        + "<div class=\"d-grid gap-2\">" + places.map(option).join("") + "</div>";
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function placeNewFlagship(number, id) {
    gainFlagship(getPlayer(number), id, campaign.setupSteps[0].pieces);
    finishSetupStep();
}

// Resettle (campaign rulebook p.25, "C" Fates' Act III setup): "1. Clear your Flagship board and return it to the
// box. Replace your Loyal Flagship piece with a Loyal ship. 2. Place 1 city and 1 starport in empty building slots on
// the map. If there are none, replace Free buildings. 3. If you have fewer than 8 Loyal ships on the map, place ships
// in systems with Loyal pieces until you have 8 Loyal ships on the map." Clearing returns the board's cities and
// starports to the supply. A bot always Resettles, except a Gate Wraith with a Slipstream Drive: its Fate Catapults
// its Flagship into gates (campaign/gatewraith.js)

const resettleShips = 8;
// The window's choices: { player, city, starport }
let resettleEdit = null;

function getResettleSpots(player, kind, cityId = null) {
    // Planets with an empty building slot (less the one the city takes), or with none anywhere, planets with Free
    // buildings to replace: [{ id, replaces }], replaces the Free building's kind or null
    const left = id => getEmptySlotCount(id) - (id == cityId ? 1 : 0);
    const empty = getSystemIds().filter(id => isPlanet(id) && left(id) > 0);
    if (empty.length > 0) { return empty.map(id => ({ id: id, replaces: null })); }
    return getSystemIds().filter(id => isPlanet(id) && getBuildings(id, freeOwner).length > (id == cityId ? 1 : 0))
        .map(id => ({ id: id, replaces: getBuildings(id, freeOwner).some(building => building.kind == kind) ? kind : getBuildings(id, freeOwner)[0].kind }));
}

function chooseBotResettleSpot(player, kind, cityId = null) {
    // Where it has most ships against its Rivals and the Empire, a type it needs for a city, out of the Blight,
    // the starport by its city
    const n = player.number;
    const rivals = id => players.filter(other => other !== player).reduce((total, other) => total + getShips(id, other.number).fresh, 0) + getImperial(id).fresh;
    const score = spot => getShips(spot.id, n).fresh - rivals(spot.id) - (hasBlight(spot.id) ? 3 : 0)
        + (kind == "city" ? getResourceNeed(player, getPlanetResource(spot.id)) : spot.id == cityId ? 1 : 0);
    return getResettleSpots(player, kind, cityId).sort((a, b) => score(b) - score(a))[0] || null;
}

function placeResettleBuilding(player, kind, spot) {
    if (spot == null) { return; }
    if (spot.replaces != null) {
        const buildings = getSystem(spot.id).buildings;
        const index = buildings.findIndex(building => building.owner == freeOwner && building.kind == spot.replaces);
        if (index >= 0) { buildings.splice(index, 1); }
    }
    placeBuilding(spot.id, player.number, kind);
}

function resettleFlagship(player, city, starport) {
    // city, starport: spots from getResettleSpots, or null when there's nowhere. Returns where the Flagship was
    const n = player.number;
    const system = getFlagshipSystem(player);
    if (system != null) {
        const flagships = getFlagships(system);
        const index = flagships.findIndex(flagship => flagship.owner == n);
        const damaged = index >= 0 && flagships[index].damaged === true;
        if (index >= 0) { flagships.splice(index, 1); }
        if (getShipSupply(player) > 0) { addShips(system, n, 1, damaged); }
    }
    player.flagship = null;
    if (flagshipEditing != null && flagshipEditing.player == n) { flagshipEditing = null; }
    placeResettleBuilding(player, "city", city);
    placeResettleBuilding(player, "starport", starport);
    syncPanelFromBoard(player);
    renderFlagshipSection(player);
    return system;
}

function getResettleSlotsText(player, slots) {
    return slots + " resource slot" + (slots == 1 ? "" : "s");
}

function addResettleSteps(add) {
    players.forEach(player => {
        const fate = getFate(getCampaignPlayer(player).fate);
        if (fate == null || fate.set != "C") { return; }
        const covers = getFateSetupText(fate, 3).startsWith("With a Flagship") ? "With a Flagship" : "You may Resettle";
        if (!hasFlagship(player)) { add(player, (player.isHuman ? "You have" : "It has") + " no Flagship, so there's nothing to do", covers, true); return; }
        const n = player.number;
        if (player.isHuman) {
            // First of their steps: the Make up window follows it
            campaign.setupSteps = [{ kind: "resettle", player: n }].concat(campaign.setupSteps || []);
            const slots = resourceSlots.filter(slot => getUncoveredCities(player) - getFlagshipCities(player) + 1 >= slot.cities).length;
            add(player, "You choose in the next window" + (getUsedSlots(player) > slots ? ". If you Resettle, you'll have " + getResettleSlotsText(player, slots) + ": return what doesn't fit, and take it off your panel" : ""), covers, true);
            return;
        }
        if (hasSlipstream(player) && hasFate(player, 22)) { add(player, "It keeps its <b>Flagship</b>: its Fate Catapults it into gates with the Slipstream Drive", covers); return; }
        const city = chooseBotResettleSpot(player, "city");
        const starport = chooseBotResettleSpot(player, "starport", city != null ? city.id : null);
        const pieces = getFlagshipPieces(player).map(piece => piece.kind);
        const system = resettleFlagship(player, city, starport);
        const where = (kind, spot) => spot == null ? null : "its " + kind + " at " + getSystemChip(spot.id) + (spot.replaces != null ? " in place of a Free " + spot.replaces : "");
        add(player, "<b>Resettle</b>: " + (system != null ? "replace its Flagship at " + getSystemChip(system) + " with a Loyal ship" : "remove its Flagship")
            + (pieces.length > 0 ? ", return the Flagship board's " + ["city", "starport"].map(kind => pieces.filter(other => other == kind).length).map((count, index) => count == 0 ? null : count + " " + ["cit", "starport"][index] + (index == 0 ? (count == 1 ? "y" : "ies") : (count == 1 ? "" : "s"))).filter(text => text != null).join(" and ") + " to its supply" : "")
            + ", and place " + [where("city", city), where("starport", starport)].filter(text => text != null).join(" and "), covers);
        const places = getMakeUpPlaces(player, {});
        const added = {};
        let index = 0;
        while (getBoardShips(n) < resettleShips && getShipSupply(player) > 0 && places.length > 0) {
            const id = places[index % places.length];
            addShips(id, n, 1);
            added[id] = (added[id] || 0) + 1;
            index++;
        }
        if (Object.keys(added).length > 0) { add(player, "Make up its ships to <b>" + resettleShips + "</b>: " + Object.entries(added).map(([id, count]) => count + " at " + getSystemChip(id)).join(", "), covers); }
        syncPanelFromBoard(player);
        const returned = returnExtraResources(player);
        if (returned.length > 0) { add(player, getReturnedText(player, returned).replace("Its cities went back to its board", "It has 1 city on the map"), covers); }
    });
}

function showResettleWindow(player) {
    // Mock-up agreed 2026-12-18: the city, then the starport, as planet buttons; then the Make up window
    if (resettleEdit == null || resettleEdit.player != player.number) { resettleEdit = { player: player.number, city: null, starport: null }; }
    const edit = resettleEdit;
    const system = getFlagshipSystem(player);
    const pieces = getFlagshipPieces(player);
    const slotName = key => flagshipSlots.find(slot => slot.key == key).name;
    const onBoard = pieces.length == 0 ? "" : " Its " + pieces.map(piece => piece.kind + " on the " + slotName(piece.slot)).join(" and ") + " go" + (pieces.length == 1 ? "es" : "") + " back to your supply.";
    const choices = (kind, spots, chosen) => spots.length == 0 ? "<p class=\"small text-secondary mb-0\">There's nowhere to place it.</p>" : "<div class=\"d-grid gap-2\">" + spots.map(spot => {
        const slots = getEmptySlotCount(spot.id) - (kind == "starport" && spot.id == edit.city ? 1 : 0);
        const note = spot.replaces != null ? "replaces a Free " + spot.replaces : slots + " empty slot" + (slots == 1 ? "" : "s");
        return "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(spot.id) + (spot.id == chosen ? " active" : "") + "\" id=\"resettle_" + kind + "_" + spot.id + "\" onclick=\"chooseResettleSpot('" + kind + "', '" + spot.id + "')\">" + getSystemName(spot.id)
            + "<small class=\"d-block" + (spot.id == chosen ? "" : " text-secondary") + "\">" + tagPlayerNames(getPiecesText(spot.id) || "Empty") + " &middot; " + note + "</small></button>";
    }).join("") + "</div>";
    const citySpots = getResettleSpots(player, "city");
    const portSpots = edit.city != null || citySpots.length == 0 ? getResettleSpots(player, "starport", edit.city) : [];
    const ready = (edit.city != null || citySpots.length == 0) && (edit.starport != null || portSpots.length == 0);
    const html = "<div class=\"small text-secondary mb-2\">" + getFateName(player) + " &middot; Act III setup</div>"
        + "<p class=\"mb-2\">You have a <b>Flagship</b>, so you may <b>Resettle</b>:</p>"
        + "<ol class=\"small mb-2 ps-3\"><li>Your Flagship" + (system != null ? " at <b>" + getSystemName(system) + "</b>" : "") + " becomes 1 Loyal ship." + onBoard + "</li>"
        + "<li>Place 1 city and 1 starport in empty building slots (if there are none, replace Free buildings).</li>"
        + "<li>Make up " + resettleShips + " Loyal ships on the map: in the next window.</li></ol>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">1 &middot; Where does your city go?</div>" + choices("city", citySpots, edit.city) + "</div>"
        + (edit.city != null || citySpots.length == 0 ? "<div class=\"turnsection\"><div class=\"turnlabel\">2 &middot; Where does your starport go?</div>" + choices("starport", portSpots, edit.starport) + "</div>" : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-3\" id=\"resettleDone\" onclick=\"confirmFlagshipResettle()\"" + (ready ? "" : " disabled") + ">Resettle: on the app's board</button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-2\" id=\"resettleKeep\" onclick=\"keepFlagship()\">Keep my Flagship</button>";
    document.getElementById("guildTitle").innerHTML = "Resettle";
    const header = document.querySelector("#guildModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("guildBody").innerHTML = html;
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function chooseResettleSpot(kind, id) {
    const player = getPlayer(campaign.setupSteps[0].player);
    if (kind == "city") {
        resettleEdit.city = id;
        // A starport chosen on the same planet may not fit any more
        if (resettleEdit.starport != null && !getResettleSpots(player, "starport", id).some(spot => spot.id == resettleEdit.starport)) { resettleEdit.starport = null; }
    } else { resettleEdit.starport = id; }
    showResettleWindow(player);
}

function confirmFlagshipResettle() {
    const player = getPlayer(campaign.setupSteps[0].player);
    const city = getResettleSpots(player, "city").find(spot => spot.id == resettleEdit.city) || null;
    const starport = getResettleSpots(player, "starport", city != null ? city.id : null).find(spot => spot.id == resettleEdit.starport) || null;
    resettleEdit = null;
    resettleFlagship(player, city, starport);
    // The Make up window next, if it has fewer than 8
    if (getBoardShips(player.number) < resettleShips && getShipSupply(player) > 0) {
        campaign.setupSteps.splice(1, 0, { kind: "fateShips", player: player.number, setup: { makeUp: resettleShips } });
    }
    showMessageToast("Resettle", "Your Flagship is now a Loyal ship" + (city != null ? ", with your city at " + getSystemName(city.id) : "") + (starport != null ? " and your starport at " + getSystemName(starport.id) : "") + ".");
    finishSetupStep();
}

function keepFlagship() {
    resettleEdit = null;
    finishSetupStep();
}

function ensureCouncilInCourt() {
    // Only once the Court has been entered: until then the bots ask about it
    if (courtMarket.length > 0 && getCouncilEntry() == null) { courtMarket.unshift({ number: councilNumber, agents: {}, decided: false }); }
}

function showActOneSetup() {
    if (campaign.setupRolls == null) {
        // Rolled once, so the window shows the same after loading
        campaign.setupRolls = { cluster: rollNumberDie(), symbol: rollPlanetSymbol() };
        SaveAllSettings();
    }
    // The Reach on the app's board, once (#85, stage 7a)
    if (!campaign.boardSetUp) { setUpReachBoard(campaign.setupRolls); }
    const rolls = campaign.setupRolls;
    const second = rolls.cluster % 6 + 1;
    const symbol = planetSymbols[rolls.symbol];
    const step = (text, note) => "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\"><span>" + text + (note ? "<small>" + note + "</small>" : "") + "</span></label>";
    const order = getTurnOrder();
    const twoPlayers = players.length == 2;

    let html = "<p class=\"mb-2\">Do each step on the table and tick it. The app has rolled the dice for you, and put the Reach on its board.</p>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">The Reach</div>"
        + step("<span class=\"die\">" + rolls.cluster + "</span>Imperial clusters: <b>" + rolls.cluster + " and " + second + "</b>", "Place 1 Imperial ship in each system of clusters " + rolls.cluster + " and " + second + ", gates too (8 in all).")
        + step("<span class=\"die\">" + symbol + "</span>A Free city on every <b>" + symbol + "</b> planet", "Outside clusters " + rolls.cluster + " and " + second + ".")
        // Gates are systems too (the user missed them, #238)
        + step("1 damaged Blight in every system outside clusters " + rolls.cluster + " and " + second, "Each gate and each planet. Shaded side up.")
        + step("The Imperial Council, In Session, as the leftmost Court card", "Then shuffle 1 lore card for each player into the Court deck.")
        + step("The rules booklet: " + (twoPlayers ? "Guild Envoys Depart (02) in the first slot, then " : "") + "the 3 Govern the Imperial Reach edicts (03-05)",
            "Put <b>" + policyNames[campaign.policy] + "</b> on top: it's the Policy to start with.");
    if (twoPlayers) {
        // The 6 resources of the Imperial clusters' planets go on the ambition boxes (rulebook p.5)
        html += "<div class=\"setstep\"><span class=\"setnum\">2p</span><span>Put the resources matching the planets in clusters " + rolls.cluster + " and " + second + " on the ambition boxes: Material and Fuel on Tycoon, Weapons on Warlord, Relics on Keeper, Psionics on Empath. Enter how many:"
            + "<span class=\"neutralsteps\">" + neutralAmbitions.map(ambition => "<span class=\"neutralstep\"><span>" + capitalise(ambition) + "</span>"
                + "<button type=\"button\" onclick=\"stepNeutral('" + ambition + "', -1)\" aria-label=\"One fewer on " + ambition + "\"><i class=\"bi bi-dash\"></i></button>"
                + "<b id=\"neutralSetup_" + ambition + "\">" + (neutralCounts[ambition] || 0) + "</b>"
                + "<button type=\"button\" onclick=\"stepNeutral('" + ambition + "', 1)\" aria-label=\"One more on " + ambition + "\"><i class=\"bi bi-plus\"></i></button></span>").join("") + "</span></span></div>";
    }
    html += "</div><div class=\"turnsection\"><div class=\"turnlabel\">The players</div>"
        + "<div class=\"small\">Next, each player places <b>3 ships and 1 building</b> at a planet with an Imperial ship, in turn order (" + order.map(player => "Player " + player.number).join(", ")
        + ") and then again in reverse. The app places the bots' pieces and asks you where yours go. Then Free cities fill the empty slots on planets with Imperial ships.</div>"
        + "</div><button type=\"button\" class=\"btn btn-primary w-100 mt-2\" data-bs-dismiss=\"modal\">Done: place the players' pieces</button>";

    // It has to be finished: the placements, the mulligan and chapter 1 follow (#135)
    showCampaignWindow(actNames[1] + " setup", html, null, true, () => nextActOnePlacement());
}

function addLaterActBlight(symbolIndex) {
    // Acts II and III (rulebook p.7): C. damaged Blight on each gate with no Blight and no ships;
    // D. in each cluster, damaged Blight on the rolled-symbol planet if it has none, otherwise on each
    // planet there with no Blight. Returns { gates, planets } where it went
    // A Flagship is a ship too (campaign rulebook p.22, #316)
    const noShips = id => Object.keys(getSystem(id).ships).length == 0 && !hasImperialShips(id) && (getFlagships(id) || []).length == 0;
    const gates = getSystemIds().filter(id => isGate(id) && !hasBlight(id) && noShips(id));
    const placedGates = gates.filter(id => placeDamagedBlight(id));
    const letter = planetSymbolLetters[symbolIndex];
    const planets = [];
    getClustersInPlay().forEach(cluster => {
        const rolled = cluster + letter;
        const targets = !hasBlight(rolled) ? [rolled] : planetLetters.map(other => cluster + other).filter(id => !hasBlight(id));
        targets.forEach(id => { if (placeDamagedBlight(id)) { planets.push(id); } });
    });
    return { gates: placedGates, planets: planets };
}

function applyFateSetupsToBoard(act) {
    // The Fates' tokens placed in their setup (#85 stage 7d), as rows for each player's setup window
    // (#304): { player, text, covers, note }. covers: how the sentence of the Fate's setup it takes the
    // place of starts (getPlayerSetupRows); note: it's added under that sentence instead
    const lines = [];
    const add = (player, text, covers = null, note = false) => lines.push({ player: player.number, text: text, covers: covers, note: note });
    const chips = ids => ids.map(getSystemChip).join(" ");
    // A Flagship for each B Fate in Act II (rulebook p.22): the Pathfinder, the Hegemon, the Planet
    // Breaker and the Pirate, with the pieces their setup cards give. A bot places it where it has most
    // pieces; a human player chooses after the setup window (runSetupSteps)
    const flagshipPieces = { 9: { slipstream: "starport", hull: "city" }, 10: { defense: "starport", slipstream: "starport" }, 11: { slipstream: "starport" }, 12: { tractor: "starport", defense: "starport" } };
    if (act == 2) {
        campaign.setupSteps = [];
        players.filter(player => [9, 10, 11, 12].some(fate => hasFate(player, fate))).forEach(player => {
            const pieces = flagshipPieces[[9, 10, 11, 12].find(fate => hasFate(player, fate))];
            if (player.isHuman) { campaign.setupSteps.push({ kind: "flagship", player: player.number, pieces: pieces }); 
                const cities = Object.values(pieces).filter(kind => kind == "city").length;
                const slots = resourceSlots.filter(slot => cities >= slot.cities).length;
                add(player, "Gain a <b>Flagship</b>. You place it in the next window, and your cities and starports become Free ones", "Gain a Flagship");
                if (getUsedSlots(player) > slots) { add(player, "Your cities go back to your board, so you'll have " + slots + " resource slot" + (slots == 1 ? "" : "s") + ": return what doesn't fit, and take it off your panel", "Gain a Flagship"); }
                return;
            }
            const system = chooseBotFlagshipSystem(player);
            if (system == null) { return; }
            const swapped = getSystemIds().map(id => ({ id: id, kinds: getBuildings(id, player.number).map(building => building.kind) })).filter(item => item.kinds.length > 0);
            gainFlagship(player, system, pieces);
            add(player, "Put its <b>Flagship</b> at " + getSystemChip(system) + ", with " + getFlagshipPiecesText(pieces), "Gain a Flagship");
            if (swapped.length > 0) { add(player, "Swap for <b>Free</b> ones: " + swapped.map(item => "its " + item.kinds.join(" and ") + " at " + getSystemChip(item.id)).join(", "), "Gain a Flagship"); }
            const returned = returnExtraResources(player);
            if (returned.length > 0) { add(player, getReturnedText(player, returned), "Gain a Flagship"); }
        });
    }
    // Resettle (rulebook p.25): a "C" Fate with a Flagship may give it up for a city, a starport and 8 ships
    if (act == 3) { addResettleSteps(add); }
    // The Planet Breaker: a Hammer Fragment on each planet of a rolled symbol (campaign/fateboard.js)
    const breaker = players.find(player => hasFate(player, 11));
    if (act == 2 && breaker != null) { add(breaker, capitalise(placeHammerFragments(breaker)), "Roll the event die"); }
    // Bots make up or scrap their ships as their Fate's setup says (campaign/fateboard.js)
    players.forEach(player => {
        const ships = fateShipSetups[getFateNumber(player)];
        if (player.isHuman || ships == null || ships.act != act) { return; }
        const line = applyBotFateShips(player, act);
        add(player, line != null ? line : ships.gateShips ? "It has ships in every cluster, so none to add" : "It has " + getBoardShips(player.number) + " ships on the map, so none to add", ships.covers);
    });
    // A human player's, in a window after this one (campaign/fatehuman.js)
    players.filter(player => player.isHuman).forEach(player => {
        const setup = fateShipSetups[getFateNumber(player)];
        if (setup == null || setup.act != act) { return; }
        campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "fateShips", player: player.number, setup: setup });
        add(player, "You do this on the app's board in the next window", setup.covers, true);
    });
    // The Pathfinder's Clues: who holds the Portal's planet (a bot's is kept secret by the app)
    if (act == 2) { const clues = setUpClues(); if (clues != null) { add(players.find(player => hasFate(player, 9)), clues, "The player to your right", true); } }
    // The Steward's Act III: the First Regent picks the Govern with Authority card on top
    const steward = players.find(player => hasFate(player, 1));
    const chooser = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    if (act == 3 && steward != null && chooser != null) {
        if (chooser.isHuman) {
            campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "authority", player: chooser.number });
            add(steward, chooser === steward ? "You choose in the next window" : getPlayerTag(chooser) + " chooses in a window after their own setup", "The First Regent picks", true);
        } else {
            campaign.policy = chooseAuthorityPolicy(chooser);
            add(steward, "Player " + chooser.number + ", the First Regent, puts <b>" + policyNames[campaign.policy] + "</b> on top", "The First Regent picks");
        }
    }
    const pacifist = players.find(player => hasFate(player, 14));
    if (act == 2 && pacifist != null) {
        // A Witness on each Weapon planet, spyglass side up
        const planets = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == "weapons");
        planets.forEach(id => addToken(id, "witness", pacifist.number, 0));
        add(pacifist, "Put a <b>Witness</b>, spyglass side up, at " + chips(planets), "Put a Witness token");
    }
    const peacekeeper = players.find(player => hasFate(player, 15));
    if (act == 3 && peacekeeper != null) {
        // A Ceasefire on each cluster: Peace where it controls any system, otherwise War
        const peace = [];
        getClustersInPlay().forEach(cluster => {
            const controls = [cluster + "g"].concat(planetLetters.map(letter => cluster + letter)).some(id => getControllerFor(id, peacekeeper.number) == peacekeeper.number
                // "If you're the First Regent, you control Empire-controlled systems"
                || (campaign.firstRegent == peacekeeper.number && isEmpireControlled(id)));
            board.clusterTokens[cluster] = [{ kind: "ceasefire", owner: null, side: controls ? 1 : 0 }];
            if (controls) { peace.push(cluster); }
        });
        add(peacekeeper, "Put a <b>Ceasefire</b> on each cluster: " + (peace.length > 0 ? "Peace in cluster" + (peace.length == 1 ? " " : "s ") + peace.join(", ") + ", War elsewhere" : "War in all of them"), "Put a Ceasefire token");
    }
    // A bot Overlord with no Outrage Provokes it once, to place 2 ships at a planet of that type
    // (#292). The type that costs it least; not Sycophants as well
    const overlord = players.find(player => hasFate(player, 17));
    // A human Overlord chooses in a window after this one (mock-up M3)
    if (act == 3 && overlord != null && overlord.isHuman && (overlord.outraged || []).length == 0) {
        campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "overlordOutrage", player: overlord.number });
        add(overlord, "You choose in the next window", "With no Outrage", true);
    }
    if (act == 3 && overlord != null && !overlord.isHuman && (overlord.outraged || []).length == 0) {
        const resource = preludeResources.slice().sort((a, b) => getOutrageTypeCount(overlord, a) - getOutrageTypeCount(overlord, b)
            || getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == b).length - getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == a).length)[0];
        noSycophants = true;
        provokeOutrage(overlord, resource, false);
        noSycophants = false;
        const planets = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource);
        const n = overlord.number;
        const rivals = id => players.filter(other => other !== overlord).reduce((total, other) => total + getShips(id, other.number).fresh, 0) + getImperial(id).fresh;
        const where = planets.sort((a, b) => (Number(getShips(b, n).fresh + 2 > rivals(b)) - Number(getShips(a, n).fresh + 2 > rivals(a))) || rivals(a) - rivals(b))[0];
        if (where != null) { addShips(where, n, Math.min(2, getShipSupply(overlord))); syncPanelFromBoard(overlord); }
        add(overlord, "Provoke " + getGameIcon(resource) + " <b>" + preludeResourceNames[resource] + " Outrage</b>" + (where != null ? " and put 2 ships at " + getSystemChip(where) : ""), "With no Outrage");
    }
    // The Gate Wraith: the Twisted Passage, and its first Passage (campaign/gatewraith.js)
    if (act == 3) { setUpTwistedPassage().forEach((line, index) => add(getGateWraith(), capitalise(line), index == 0 ? "Roll the event die" : "Put a Passage token", index > 0)); }
    // The Portal no one found in Act II (campaign/pathfinder.js)
    if (act == 3) { setUpRecordedPortal(); }
    // The Pirate's Rumors of the Haven (campaign/rumors.js)
    if (act == 3) { const rumors = setUpRumors(); if (rumors != null) { add(getPirate(), rumors, "Place 2 True", true); } }
    const pathfinder = players.find(player => hasFate(player, 9));
    if (act == 3 && pathfinder != null) {
        // A Pilgrim on each planet of a rolled symbol
        if (campaign.setupRolls.pilgrimSymbol == null) { campaign.setupRolls.pilgrimSymbol = rollPlanetSymbol(); }
        const symbol = campaign.setupRolls.pilgrimSymbol;
        const planets = getSystemIds().filter(id => isPlanet(id) && id.endsWith(planetSymbolLetters[symbol]));
        planets.forEach(id => addToken(id, "pilgrim", pathfinder.number, 0));
        add(pathfinder, "Rolled " + planetSymbols[symbol] + ": put a <b>Pilgrim</b> at " + chips(planets), "Roll the event die");
    }
    return lines;
}

// Act I on the app's board (#85, stage 7a)

// The event die's symbols, as the planets' letters: arrowhead, hexagon, crescent (planetSymbols' order)
const planetSymbolLetters = ["a", "h", "c"];

function getImperialClusters(rolls) {
    return [rolls.cluster, rolls.cluster % 6 + 1];
}

function setUpReachBoard(rolls) {
    // All clusters in play: Imperial ships in the two Imperial clusters, a Free city on each planet
    // of the rolled symbol elsewhere, and damaged Blight in every other system (rulebook p.5)
    board = newBoard();
    const imperial = getImperialClusters(rolls);
    getAllSystemIds().forEach(id => {
        if (imperial.includes(getCluster(id))) { setImperial(id, 1, 0); return; }
        setBlight(id, 0, 1);
        if (isPlanet(id) && id.endsWith(planetSymbolLetters[rolls.symbol])) { placeBuilding(id, freeOwner, "city"); }
    });
    // 2 players: the Imperial planets' resources on the ambition boxes
    if (players.length == 2) {
        neutralCounts = {};
        getAllSystemIds().filter(id => isPlanet(id) && imperial.includes(getCluster(id))).forEach(id => {
            const ambition = outOfPlayAmbitions[getPlanetResource(id)];
            neutralCounts[ambition] = (neutralCounts[ambition] || 0) + 1;
        });
    }
    // The Caretaker (#85 stage 7d): a sleeping Golem on each gate in the clusters without Imperial ships
    if (players.some(player => hasFate(player, 5))) {
        getAllSystemIds().filter(id => isGate(id) && !imperial.includes(getCluster(id))).forEach(id => addToken(id, "golem", null, 0));
    }
    players.forEach(player => { player.startingCity = 0; syncPanelFromBoard(player); });
    campaign.boardSetUp = true;
    campaign.placeIndex = 0;
    SaveAllSettings();
}

function getActOnePlacementOrder() {
    // In turn order, then again in reverse
    const order = getTurnOrder();
    return order.concat(order.slice().reverse());
}

function getActOnePlaces() {
    // Planets with an Imperial ship and an empty slot
    return getSystemIds().filter(id => isPlanet(id) && getImperial(id).fresh + getImperial(id).damaged > 0 && getEmptySlotCount(id) > 0);
}

function placeActOnePieces(player, id, kind) {
    addShips(id, player.number, 3);
    placeBuilding(id, player.number, kind);
    const resource = getPlanetResource(id);
    setPlayerResource(player, resource, player[resource + "Value"] + 1);
    syncPanelFromBoard(player);
    campaign.placeIndex = (campaign.placeIndex || 0) + 1;
    SaveAllSettings();
}

function chooseBotActOnePlace(player) {
    // A starport first, then a city: on a type of planet it has no resource of yet, with room,
    // and away from Rivals if it can
    const places = getActOnePlaces();
    const placedBefore = getBoardBuildings(player.number).length > 0;
    const score = id => (player[getPlanetResource(id) + "Value"] == 0 ? 4 : 0) + getEmptySlotCount(id)
        - players.filter(other => other !== player && hasLoyalPiece(id, other.number)).length * 2 + Math.random();
    const id = places.sort((a, b) => score(b) - score(a))[0];
    return id == null ? null : { id: id, kind: placedBefore ? "city" : "starport" };
}

function nextActOnePlacement() {
    // The next player to place, until everyone has placed twice
    const order = getActOnePlacementOrder();
    while ((campaign.placeIndex || 0) < order.length) {
        const player = order[campaign.placeIndex];
        if (player.isHuman) { showActOnePlacement(player); return; }
        const choice = chooseBotActOnePlace(player);
        if (choice == null) { campaign.placeIndex++; continue; }
        placeActOnePieces(player, choice.id, choice.kind);
    }
    finishActOnePlacements();
}

function showActOnePlacement(player, chosen = null, kind = null) {
    // kind: none chosen to start with, so a starport isn't missed for the city (the user, 2026-11-29)
    const kindArg = kind == null ? "null" : "'" + kind + "'";
    const places = getActOnePlaces();
    if (places.length == 0) { campaign.placeIndex++; SaveAllSettings(); nextActOnePlacement(); return; }
    const id = chosen != null && places.includes(chosen) ? chosen : places[0];
    const order = getActOnePlacementOrder();
    const imperial = getImperialClusters(campaign.setupRolls);
    const option = place => {
        const others = getPiecesText(place).split(". ").filter(text => /^Player /.test(text)).join(", ");
        // Its resource colour down the side, as in the Move window (#239)
        return "<button type=\"button\" class=\"btn " + (place == id ? "btn-secondary" : "btn-outline-secondary") + " text-start " + getSystemBarClass(place) + "\" id=\"actOnePlace_" + place + "\" onclick=\"showActOnePlacement(getPlayer(" + player.number + "), '" + place + "', " + kindArg + ")\">"
            + getSystemName(place) + "<small class=\"d-block " + (place == id ? "" : "text-secondary") + "\">" + getEmptySlotCount(place) + " empty slot" + (getEmptySlotCount(place) == 1 ? "" : "s") + " &middot; 1 Imperial ship"
            + (others ? " &middot; " + tagPlayerNames(others) : "") + "</small></button>";
    };
    const kindButton = value => "<button type=\"button\" class=\"btn " + (value == kind ? "btn-secondary" : "btn-outline-secondary") + "\" id=\"actOneKind_" + value + "\" onclick=\"showActOnePlacement(getPlayer(" + player.number + "), '" + id + "', '" + value + "')\">" + capitalise(value) + "</button>";
    const next = order[(campaign.placeIndex || 0) + 1];
    const html = "<p class=\"mb-2\">Place <b>3 ships and 1 building</b> in an empty slot at a planet with an Imperial ship. You gain 1 resource of that planet.</p>"
        + "<div class=\"small text-secondary mb-1\">Clusters " + imperial.join(" and ") + " are Imperial. Planets with an empty slot:</div>"
        + "<div class=\"d-grid gap-2 mb-3\">" + places.map(option).join("") + "</div>"
        + "<div class=\"d-flex align-items-center gap-2 mb-3\"><span class=\"small\">Building</span><div class=\"btn-group btn-group-sm\">" + kindButton("city") + kindButton("starport") + "</div></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"actOnePlaceDone\"" + (kind == null ? " disabled>Choose a city or starport" : " onclick=\"confirmActOnePlacement(" + player.number + ", '" + id + "', '" + kind + "')\">Place 3 ships and a " + kind + " at " + getSystemName(id)) + "</button>"
        + (next != null ? "<div class=\"small text-secondary mt-2\">Next: " + getPlayerTag(next) + (next.isHuman ? "" : " (bot)") + ".</div>" : "");
    document.getElementById("guildTitle").innerHTML = actNames[1] + " setup &middot; " + (isYou(player) ? "Your placement" : "Player " + player.number + "'s placement");
    const header = document.querySelector("#guildModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("guildBody").innerHTML = html;
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function confirmActOnePlacement(number, id, kind) {
    placeActOnePieces(getPlayer(number), id, kind);
    nextActOnePlacement();
}

function finishActOnePlacements() {
    // Free cities in every empty slot on a planet with an Imperial ship, then what to place on the table
    if (!campaign.freeCitiesPlaced) {
        getSystemIds().filter(id => isPlanet(id) && getImperial(id).fresh + getImperial(id).damaged > 0)
            .forEach(id => { while (getEmptySlotCount(id) > 0) { placeBuilding(id, freeOwner, "city"); } });
        campaign.freeCitiesPlaced = true;
        SaveAllSettings();
    }
    const systems = getSystemIds().filter(id => getPiecesText(id).split(". ").some(text => /^Player /.test(text)) || getBuildings(id, freeOwner).length > 0 && getImperial(id).fresh > 0);
    const html = "<p class=\"mb-2\">Place the players' pieces, and the Free cities on the Imperial planets:</p>"
        + "<div class=\"mb-2\">" + systems.map(id => "<div class=\"d-flex gap-2 py-1 border-bottom\"><span style=\"min-width:130px\">" + getSystemName(id) + "</span><span class=\"small\">" + tagPlayerNames(getPiecesText(id)) + "</span></div>").join("") + "</div>"
        + "<p class=\"small text-secondary mb-3\">Each player's resources are on their panel.</p>"
        + "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"actOneSetupDone\" onclick=\"closeActOneSetup()\">Done: start chapter 1</button>";
    document.getElementById("guildTitle").innerHTML = actNames[1] + " setup &middot; The players' pieces";
    document.querySelector("#guildModal .modal-header").classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    document.getElementById("guildBody").innerHTML = html;
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function closeActOneSetup() {
    const modal = document.getElementById("guildModal");
    modal.addEventListener('hidden.bs.modal', () => { lastAnnouncedLeader = null; startRoundAfterMulligan(); }, { once: true });
    bootstrap.Modal.getOrCreateInstance(modal).hide();
}

function stepNeutral(ambition, change) {
    neutralCounts[ambition] = Math.max((neutralCounts[ambition] || 0) + change, 0);
    document.getElementById("neutralSetup_" + ambition).innerHTML = neutralCounts[ambition];
    SaveAllSettings();
}
