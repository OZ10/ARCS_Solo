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
    const symbol = planetSymbols[rolls.symbol];
    const step = (text, note) => "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\"><span>" + text + (note ? "<small>" + note + "</small>" : "") + "</span></label>";
    // The new Blight on the app's board, once for each Act (#85 stage 7c)
    if (campaign.laterSetupBoard == null || campaign.laterSetupBoard.act !== act) {
        campaign.laterSetupBoard = { act: act, ...addLaterActBlight(rolls.symbol) };
        // Then the Fates' tokens (step F)
        campaign.laterSetupBoard.fateLines = applyFateSetupsToBoard(act);
        SaveAllSettings();
    }
    const added = campaign.laterSetupBoard;
    const list = ids => ids.length > 0 ? "The app has added it on its board: " + ids.map(getSystemName).join(", ") + "." : "None needed.";
    let html = "<p class=\"mb-2\">Everything stays as " + actNames[act - 1] + " ended, including Power. Do each step on the table and tick it.</p>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">The Reach</div>"
        + step(act == 2 ? "Flip the lowest-Power ambition marker to its higher side" : "Flip the two lowest-Power ambition markers to their higher sides", "The others start on their lower sides. The app's markers match.")
        + step("Shuffle the Court deck and deal " + openingCourtCards[players.length] + " cards into the Court, with the Imperial Council In Session", "The cards you've just entered in the Court window.")
        + step("1 damaged Blight on each gate with no Blight and no ships", list(added.gates))
        + step("<span class=\"die\">" + symbol + "</span>In each cluster, 1 damaged Blight on the <b>" + symbol + "</b> planet if it has no Blight",
            "If it does have Blight, 1 damaged Blight on each planet in that cluster with no Blight. " + list(added.planets));
    if (players.length == 2) {
        neutralCounts = {};
        // The resources matching the planets in the rolled clusters (#85 stage 7c)
        [...new Set(rolls.clusters)].forEach(cluster => planetLetters.forEach(letter => {
            const ambition = outOfPlayAmbitions[getPlanetResource(cluster + letter)];
            neutralCounts[ambition] = (neutralCounts[ambition] || 0) + 1;
        }));
        // Then the Fates' setups return some (#292): the Redeemer the Relics on Keeper, the Guardian
        // the Material and Fuel on Tycoon
        if (act == 3 && players.some(player => hasFate(player, 19))) { neutralCounts.keeper = 0; }
        if (act == 3 && players.some(player => hasFate(player, 20))) { neutralCounts.tycoon = 0; }
        html += "<div class=\"setstep\"><span class=\"setnum\">2p</span><span><span class=\"die\">" + rolls.clusters[0] + "</span><span class=\"die\">" + rolls.clusters[1] + "</span>Put the resources matching the planets in clusters "
            + rolls.clusters[0] + " and " + rolls.clusters[1] + " on the ambition boxes (as much as the supply has). Enter how many:"
            + "<span class=\"neutralsteps\">" + neutralAmbitions.map(ambition => "<span class=\"neutralstep\"><span>" + capitalise(ambition) + "</span>"
                + "<button type=\"button\" onclick=\"stepNeutral('" + ambition + "', -1)\" aria-label=\"One fewer on " + ambition + "\"><i class=\"bi bi-dash\"></i></button>"
                + "<b id=\"neutralSetup_" + ambition + "\">" + (neutralCounts[ambition] || 0) + "</b>"
                + "<button type=\"button\" onclick=\"stepNeutral('" + ambition + "', 1)\" aria-label=\"One more on " + ambition + "\"><i class=\"bi bi-plus\"></i></button></span>").join("") + "</span></span></div>";
    }
    html += "</div><div class=\"turnsection\"><div class=\"turnlabel\">The players</div>"
        + step("Each player does the Setup side of their objective card, then flips it", "In turn order if choices clash. Players may also rearrange their resources.")
        // Each player's Fate setup for this Act (laterfates.js)
        + getTurnOrder().map(player => {
            const fate = getFate(getCampaignPlayer(player).fate);
            return step("Player " + player.number + " &middot; " + fate.name, getFateSetupText(fate, act));
        }).join("")
        + ((campaign.laterSetupBoard.fateLines || []).length > 0 ? step("The Fates' tokens on the map", "The app has placed them on its board: " + campaign.laterSetupBoard.fateLines.join("; ") + ".") : "")
        + step(act == 2 ? "Each player puts their objective marker on its starting space" : "Players with a \"C\" Fate put their objective marker on its starting space",
            (act == 3 ? "\"A\" and \"B\" Fates have grand ambitions instead. " : "") + "The app has set each one on the panels.")
        + "</div><button type=\"button\" class=\"btn btn-primary w-100 mt-2\" data-bs-dismiss=\"modal\">Done: start chapter 1</button>";
    showCampaignWindow(actNames[act] + " setup", html, null, true, () => {
        // A human player's own setup steps on the board first, such as placing a new Flagship (#85 stage 7d)
        runSetupSteps(() => {
            // The Act has started: a reload now carries on the game
            if (campaign.stage == "actSetup") { campaign.stage = null; SaveAllSettings(); }
            startRoundAfterMulligan();
        });
    });
}

// Human players' own setup steps on the board, one window at a time (#85 stage 7d). Saved, so a
// reload carries on: campaign.setupSteps = [{ kind, player, ... }]

let setupStepsThen = null;

function runSetupSteps(then) {
    setupStepsThen = then;
    const steps = campaign.setupSteps || [];
    if (steps.length == 0) { setupStepsThen = null; then(); return; }
    const step = steps[0];
    if (step.kind == "flagship") { showFlagshipPlacement(getPlayer(step.player)); }
    // Their ships, as their Fate's setup says (campaign/fatehuman.js)
    if (step.kind == "fateShips") { showFateShipsWindow(getPlayer(step.player), step.setup); }
    // The Gate Wraith's first Passage (campaign/gatewraith.js)
    if (step.kind == "passage") { showPassageSetupWindow(getPlayer(step.player)); }
    // A human Pirate's Rumors (campaign/rumors.js)
    if (step.kind == "rumors") { showRumorSetupWindow(getPlayer(step.player)); }
    // A human Overlord's Outrage for 2 ships (#292)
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
    provokeOutrage(player, resource);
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
    const next = () => runSetupSteps(setupStepsThen || (() => startRoundAfterMulligan()));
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
    const noShips = id => Object.keys(getSystem(id).ships).length == 0 && !hasImperialShips(id);
    const addDamaged = id => { const blight = getBlight(id); setBlight(id, blight.fresh, blight.damaged + 1); };
    const gates = getSystemIds().filter(id => isGate(id) && !hasBlight(id) && noShips(id));
    gates.forEach(addDamaged);
    const letter = planetSymbolLetters[symbolIndex];
    const planets = [];
    getClustersInPlay().forEach(cluster => {
        const rolled = cluster + letter;
        const targets = !hasBlight(rolled) ? [rolled] : planetLetters.map(other => cluster + other).filter(id => !hasBlight(id));
        targets.forEach(id => { addDamaged(id); planets.push(id); });
    });
    return { gates: gates, planets: planets };
}

function applyFateSetupsToBoard(act) {
    // The Fates' tokens placed in their setup (#85 stage 7d), as lines saying where
    const lines = [];
    // A Flagship for each B Fate in Act II (rulebook p.22): the Pathfinder, the Hegemon, the Planet
    // Breaker and the Pirate, with the pieces their setup cards give. A bot places it where it has most
    // pieces; a human player chooses after the setup window (runSetupSteps)
    const flagshipPieces = { 9: { slipstream: "starport", hull: "city" }, 10: { defense: "starport", slipstream: "starport" }, 11: { slipstream: "starport" }, 12: { tractor: "starport", defense: "starport" } };
    if (act == 2) {
        campaign.setupSteps = [];
        players.filter(player => [9, 10, 11, 12].some(fate => hasFate(player, fate))).forEach(player => {
            const pieces = flagshipPieces[[9, 10, 11, 12].find(fate => hasFate(player, fate))];
            if (player.isHuman) { campaign.setupSteps.push({ kind: "flagship", player: player.number, pieces: pieces }); lines.push("Player " + player.number + " places their new Flagship after this window"); return; }
            const system = chooseBotFlagshipSystem(player);
            if (system != null) { gainFlagship(player, system, pieces); lines.push("Player " + player.number + "'s Flagship at " + getSystemShortName(system) + ", and their cities and starports on the map are now Free"); }
        });
    }
    // The Planet Breaker: a Hammer Fragment on each planet of a rolled symbol (campaign/fateboard.js)
    const breaker = players.find(player => hasFate(player, 11));
    if (act == 2 && breaker != null) { lines.push(placeHammerFragments(breaker)); }
    // Bots make up or scrap their ships as their Fate's setup says (campaign/fateboard.js)
    players.forEach(player => { const line = applyBotFateShips(player, act); if (line != null) { lines.push(line); } });
    // A human player's, in a window after this one (campaign/fatehuman.js)
    players.filter(player => player.isHuman).forEach(player => {
        const setup = fateShipSetups[getFateNumber(player)];
        if (setup == null || setup.act != act) { return; }
        campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "fateShips", player: player.number, setup: setup });
        lines.push("Player " + player.number + " " + (setup.gateShips ? "places their gate ships" : "makes up their ships") + " after this window");
    });
    // The Pathfinder's Clues: who holds the Portal's planet (a bot's is kept secret by the app)
    if (act == 2) { const clues = setUpClues(); if (clues != null) { lines.push(clues); } }
    const pacifist = players.find(player => hasFate(player, 14));
    if (act == 2 && pacifist != null) {
        // A Witness on each Weapon planet, spyglass side up
        const planets = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == "weapons");
        planets.forEach(id => addToken(id, "witness", pacifist.number, 0));
        lines.push("a Witness of Player " + pacifist.number + "'s at " + planets.map(getSystemShortName).join(", "));
    }
    const peacekeeper = players.find(player => hasFate(player, 15));
    if (act == 3 && peacekeeper != null) {
        // A Ceasefire on each cluster: Peace where it controls any system, otherwise War
        const peace = [];
        getClustersInPlay().forEach(cluster => {
            const controls = [cluster + "g"].concat(planetLetters.map(letter => cluster + letter)).some(id => getControllerFor(id, peacekeeper.number) == peacekeeper.number);
            board.clusterTokens[cluster] = [{ kind: "ceasefire", owner: null, side: controls ? 1 : 0 }];
            if (controls) { peace.push(cluster); }
        });
        lines.push("a Ceasefire on each cluster: " + (peace.length > 0 ? "Peace in cluster" + (peace.length == 1 ? " " : "s ") + peace.join(", ") + ", War elsewhere" : "War in all of them"));
    }
    // A bot Overlord with no Outrage Provokes it once, to place 2 ships at a planet of that type
    // (#292). The type that costs it least; not Sycophants as well
    const overlord = players.find(player => hasFate(player, 17));
    // A human Overlord chooses in a window after this one (mock-up M3)
    if (act == 3 && overlord != null && overlord.isHuman && (overlord.outraged || []).length == 0) {
        campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "overlordOutrage", player: overlord.number });
        lines.push("Player " + overlord.number + " may Provoke Outrage to place 2 ships, after this window");
    }
    if (act == 3 && overlord != null && !overlord.isHuman && (overlord.outraged || []).length == 0) {
        const resource = preludeResources.slice().sort((a, b) => getOutrageTypeCount(overlord, a) - getOutrageTypeCount(overlord, b)
            || getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == b).length - getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == a).length)[0];
        noSycophants = true;
        provokeOutrage(overlord, resource);
        noSycophants = false;
        const planets = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource);
        const n = overlord.number;
        const rivals = id => players.filter(other => other !== overlord).reduce((total, other) => total + getShips(id, other.number).fresh, 0) + getImperial(id).fresh;
        const where = planets.sort((a, b) => (Number(getShips(b, n).fresh + 2 > rivals(b)) - Number(getShips(a, n).fresh + 2 > rivals(a))) || rivals(a) - rivals(b))[0];
        if (where != null) { addShips(where, n, Math.min(2, getShipSupply(overlord))); syncPanelFromBoard(overlord); }
        lines.push("Player " + n + " Provokes " + preludeResourceNames[resource] + " Outrage" + (where != null ? " and places 2 ships at " + getSystemShortName(where) : ""));
    }
    // The Gate Wraith: the Twisted Passage, and its first Passage (campaign/gatewraith.js)
    if (act == 3) { lines.push(...setUpTwistedPassage()); }
    // The Pirate's Rumors of the Haven (campaign/rumors.js)
    if (act == 3) { const rumors = setUpRumors(); if (rumors != null) { lines.push(rumors); } }
    const pathfinder = players.find(player => hasFate(player, 9));
    if (act == 3 && pathfinder != null) {
        // A Pilgrim on each planet of a rolled symbol
        if (campaign.setupRolls.pilgrimSymbol == null) { campaign.setupRolls.pilgrimSymbol = rollPlanetSymbol(); }
        const symbol = campaign.setupRolls.pilgrimSymbol;
        const planets = getSystemIds().filter(id => isPlanet(id) && id.endsWith(planetSymbolLetters[symbol]));
        planets.forEach(id => addToken(id, "pilgrim", pathfinder.number, 0));
        lines.push("rolled " + planetSymbols[symbol] + ": a Pilgrim of Player " + pathfinder.number + "'s at " + planets.map(getSystemShortName).join(", "));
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
