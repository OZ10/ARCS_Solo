// Blighted Reach campaign (#85): the Gate Wraith (Fate 22, Act III) on the app's board. The Twisted
// Passage is a gate in the middle of the map (board.js, "0g"); gates with a Passage token are out of
// play, and their neighbours join up (the user, 2026-11-27). Catapult Overdrive, Breaking Gates &
// Placing Passages, The Dead Live (every player's ships and Imperial ships) and Passage Storms.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function getGateWraith() {
    if (typeof campaign == "undefined" || campaign == null || campaign.act != 3) { return null; }
    return players.find(player => hasFate(player, 22)) || null;
}

function hasCatapultOverdrive(playerNumber) {
    const wraith = getGateWraith();
    return wraith != null && wraith.number === playerNumber;
}

function canOverdriveFrom(from, playerNumber) {
    // Catapult Overdrive: with Rival starports it controls
    return hasCatapultOverdrive(playerNumber) && getControllerFor(from, playerNumber) == playerNumber
        && getBuildings(from, null, "starport").some(starport => starport.owner != playerNumber && starport.owner != freeOwner);
}

// The Twisted Passage, and the event die that says where ships go from it

function openTwistedPassage() {
    board.twistedPassage = { letter: null };
    board.systems[twistedPassageId] = newSystem();
    board.deadLive = { card: {}, trophies: [] };
    rollTwistedPassage();
}

function rollTwistedPassage() {
    board.twistedPassage.letter = planetSymbolLetters[rollPlanetSymbol()];
}

function getTwistedPassageSymbol() {
    // e.g. "▲": the event die in the middle of the map
    return hasTwistedPassage() ? planetSymbols[planetSymbolLetters.indexOf(board.twistedPassage.letter)] : "";
}

function rerollTwistedPassage() {
    // Ships moved out of it (board.js moveShips): roll the event die again
    if (!hasTwistedPassage()) { return; }
    rollTwistedPassage();
    showMessageToast("The Twisted Passage", "Ships left it: the event die is rerolled. Ships now leave it for the " + getTwistedPassageSymbol() + " planets. Turn the die on the table to match.");
}

// Breaking Gates & Placing Passages: a Catapult from a planet into its own cluster's gate

function getBreakableGate(player, from) {
    // The gate it could collapse with a Catapult from this planet, or null
    if (getGateWraith() !== player || !isPlanet(from) || !canCatapultFrom(from, player.number)) { return null; }
    const gate = getCluster(from) + "g";
    return isSystemInPlay(gate) ? gate : null;
}

function getCatapultSource(player, from) {
    // What it Catapulted with, checked before its ships leave (control can change once they have):
    // { slipstream: true } for its Flagship's Slipstream Drive, { starport } for its own starport, a
    // Rival's it controls (Overdrive) or a Free one it controls, or {} (a Seeker Golem: nothing)
    const n = player.number;
    if (typeof isSlipstreamFrom == "function" && isSlipstreamFrom(from, n)) { return { slipstream: true }; }
    const own = getBuildings(from, n, "starport")[0];
    if (own != null) { return { starport: own }; }
    if (getControllerFor(from, n) != n) { return {}; }
    const rival = canOverdriveFrom(from, n) ? getBuildings(from, null, "starport").find(item => item.owner != n && item.owner != freeOwner) : null;
    const free = getBuildings(from, freeOwner, "starport")[0];
    return rival != null ? { starport: rival } : free != null ? { starport: free } : {};
}

function getCatapultSourceText(player, from, source) {
    // e.g. "Player 2's starport at 3 ▲", "its Flagship's Slipstream Drive Upgrade and Armor"
    if (source.slipstream) { return "its Flagship's Slipstream Drive Upgrade and Armor"; }
    if (source.starport == null) { return null; }
    const owner = source.starport.owner;
    return (owner == player.number ? "its" : owner == freeOwner ? "the Free" : "Player " + owner + "'s") + " starport at " + getSystemName(from);
}

function breakGate(player, from, gate, source = getCatapultSource(player, from)) {
    // The card's steps 1-3, once its ships have moved into the gate. Returns what happened
    const lines = [];
    // 2. What it Catapulted with: the starport (its own, a Rival's it controls with Overdrive, or a
    // Free one it controls), or its Flagship's Slipstream Drive Upgrade and Armor. No Trophies
    const what = getCatapultSourceText(player, from, source);
    if (source.starport != null) { removeBuilding(from, source.starport.owner, "starport"); }
    if (source.slipstream && player.flagship != null) {
        player.flagship.slots.slipstream.upgrade = null;
        player.flagship.slots.slipstream.armor = null;
        if (typeof renderFlagshipSection == "function") { renderFlagshipSection(player); }
    }
    if (what != null) { lines.push(what + " destroyed"); }
    lines.push(collapseGate(gate));
    return "Breaking Gates: a Passage on " + getSystemName(gate) + "; " + lines.join("; ");
}

function collapseGate(gate) {
    // 1. A Passage on the gate. 3. Everything on it to the Twisted Passage; its buildings destroyed (no Trophies)
    const system = getSystem(gate);
    const into = getSystem(twistedPassageId);
    const moved = [];
    Object.keys(system.ships).map(Number).forEach(number => {
        const ships = getShips(gate, number);
        addShips(twistedPassageId, number, ships.fresh);
        addShips(twistedPassageId, number, ships.damaged, true);
        moved.push(getPlayerTag(getPlayer(number)) + "'s " + (ships.fresh + ships.damaged) + " ship" + (ships.fresh + ships.damaged == 1 ? "" : "s"));
    });
    system.ships = {};
    // Imperial ships, Blight and Flagships are pieces on the gate too
    ["imperial", "blight"].forEach(kind => {
        const pieces = system[kind];
        if (pieces.fresh + pieces.damaged > 0) {
            into[kind] = { fresh: into[kind].fresh + pieces.fresh, damaged: into[kind].damaged + pieces.damaged };
            moved.push((pieces.fresh + pieces.damaged) + (kind == "imperial" ? " Imperial ship" + (pieces.fresh + pieces.damaged == 1 ? "" : "s") : " Blight"));
            system[kind] = { fresh: 0, damaged: 0 };
        }
    });
    system.flagships.forEach(flagship => { into.flagships.push(flagship); moved.push("Player " + flagship.owner + "'s Flagship"); });
    system.flagships = [];
    system.tokens.forEach(token => { into.tokens.push(token); moved.push(getTokenText(token)); });
    system.tokens = [{ kind: "passage", owner: null, side: 0 }];
    const destroyed = system.buildings.map(building => (building.owner == freeOwner ? "a Free " : "Player " + building.owner + "'s ") + building.kind);
    // Panels follow once it's on the real board (the caller): this also runs on copies of the board
    system.buildings = [];
    return (moved.length > 0 ? moved.join(", ") + " to the Twisted Passage" : "nothing on it to move") + (destroyed.length > 0 ? "; " + destroyed.join(", ") + " destroyed" : "");
}

// Act III setup: the Twisted Passage, and a Passage on any gate (step 3 of the card)

function chooseBotPassageGate(player) {
    // Where Rivals have most, and it has least: they go into the Twisted Passage, their buildings destroyed
    const n = player.number;
    const rivals = id => players.filter(other => other !== player).reduce((total, other) => total + getShips(id, other.number).fresh + getShips(id, other.number).damaged + 2 * getBuildings(id, other.number).length, 0);
    const own = id => getShips(id, n).fresh + getShips(id, n).damaged + 2 * getBuildings(id, n).length;
    // Next to its pieces, so it can move into the Twisted Passage
    const near = id => getAdjacent(id).some(other => hasLoyalPiece(other, n)) ? 1 : 0;
    return getSystemIds().filter(id => isGate(id) && id != twistedPassageId)
        .sort((a, b) => (rivals(b) - own(b) + near(b)) - (rivals(a) - own(a) + near(a)))[0] || null;
}

function setUpTwistedPassage() {
    // Lines for the setup window. A human Gate Wraith chooses its gate in a window after it
    const wraith = getGateWraith();
    if (wraith == null) { return []; }
    openTwistedPassage();
    const lines = ["the Twisted Passage in the middle of the map, with the event die on " + getTwistedPassageSymbol()];
    if (wraith.isHuman) {
        campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "passage", player: wraith.number });
        lines.push("You place it in the next window");
        return lines;
    }
    const gate = chooseBotPassageGate(wraith);
    if (gate != null) { lines.push("Player " + wraith.number + " places a Passage on " + getSystemShortName(gate) + ": " + collapseGate(gate)); players.forEach(syncPanelFromBoard); }
    return lines;
}

// The Dead Live: ships destroyed this chapter, on the card or as Trophies, come back fresh on the
// Twisted Passage after scoring. board.deadLive = { card: { owner: count }, trophies: [{ holder, owner, count }] }

function noteDeadShips(owner, count, holder) {
    if (!hasTwistedPassage() || board.deadLive == null) { return; }
    if (holder == null) { board.deadLive.card[owner] = (board.deadLive.card[owner] || 0) + count; }
    else { board.deadLive.trophies.push({ holder: holder, owner: owner, count: count }); }
}

function getDeadLiveShips(playerNumber) {
    // On the card, out of its supply. Those captured by Happy Hosts are too (campaign/hegemon.js)
    const captured = campaign != null && campaign.players != null && campaign.players[playerNumber] != null ? campaign.players[playerNumber].shipsCaptive || 0 : 0;
    return captured + (hasTwistedPassage() && board.deadLive != null ? board.deadLive.card[playerNumber] || 0 : 0);
}

function applyDeadLive() {
    // After all scoring, even if Warlord wasn't scored. Returns what came back
    if (!hasTwistedPassage() || board.deadLive == null) { return null; }
    const back = {};
    Object.entries(board.deadLive.card).forEach(([owner, count]) => { back[owner] = (back[owner] || 0) + count; });
    board.deadLive.trophies.forEach(entry => {
        back[entry.owner] = (back[entry.owner] || 0) + entry.count;
        // Out of the holder's Trophies (if scoring hasn't already returned them)
        const holder = getPlayer(entry.holder);
        if (holder != null) { setPlayerResource(holder, "trophies", Math.max((holder.trophiesValue || 0) - entry.count, 0)); }
        const owner = typeof entry.owner == "number" ? getPlayer(entry.owner) : null;
        if (owner != null) { owner.shipsTrophy = Math.max((owner.shipsTrophy || 0) - entry.count, 0); }
    });
    board.deadLive = { card: {}, trophies: [] };
    const lines = Object.entries(back).filter(([, count]) => count > 0).map(([owner, count]) => {
        if (owner == "imperial") { const imperial = getImperial(twistedPassageId); setImperial(twistedPassageId, imperial.fresh + count, imperial.damaged); return count + " Imperial ship" + (count == 1 ? "" : "s"); }
        addShips(twistedPassageId, Number(owner), count);
        syncPanelFromBoard(getPlayer(Number(owner)));
        return "Player " + owner + "'s " + count + " ship" + (count == 1 ? "" : "s");
    });
    if (lines.length == 0) { return null; }
    const text = "Ships destroyed this chapter come back fresh on the Twisted Passage: " + lines.join(", ") + ". Place them there.";
    showMessageToast("The Dead Live", tagPlayerNames(text));
    SaveAllSettings();
    return text;
}

// Passage Storms (Vox): its Crisis hits each piece in the Twisted Passage

function applyPassageStorms() {
    if (!hasTwistedPassage()) { return []; }
    const system = getSystem(twistedPassageId);
    const lines = [];
    const imperial = hitPieces(system.imperial, system.imperial.fresh + system.imperial.damaged);
    noteDestroyedShips("imperial", imperial);
    const imperialLine = describeHits("Imperial ships", imperial);
    if (imperialLine != null) { lines.push(imperialLine); }
    Object.keys(system.ships).map(Number).forEach(number => {
        const ships = { ...getShips(twistedPassageId, number) };
        const result = hitPieces(ships, ships.fresh + ships.damaged);
        setShips(twistedPassageId, number, ships.fresh, ships.damaged);
        noteDestroyedShips(number, result);
        const line = describeHits("Player " + number + "'s ships", result);
        if (line != null) { lines.push(line); }
        syncPanelFromBoard(getPlayer(number));
    });
    // Blight isn't hit (the user, 2026-12-11)
    // Each building: a fresh one damaged, a damaged one destroyed (a Crisis: no Trophies, no Outrage)
    const owners = new Set();
    system.buildings = system.buildings.filter(building => {
        owners.add(building.owner);
        const whose = building.owner == freeOwner ? "A Free " : "Player " + building.owner + "'s ";
        if (building.damaged) { lines.push(whose + building.kind + " destroyed"); return false; }
        building.damaged = true;
        lines.push(whose + building.kind + " damaged");
        return true;
    });
    owners.forEach(owner => { if (typeof owner == "number" && getPlayer(owner) != null) { syncPanelFromBoard(getPlayer(owner)); } });
    // A Flagship is a piece too: 1 hit on its board (campaign/flagships.js)
    system.flagships.forEach(flagship => {
        const owner = getPlayer(flagship.owner);
        if (owner == null || owner.flagship == null || typeof hitFlagship != "function") { return; }
        const hit = hitFlagship(owner, 1);
        lines.push("Player " + flagship.owner + "'s Flagship: " + (hit.length > 0 ? hit.join(", ") : "nothing on its board to hit"));
        if (typeof renderFlagshipSection == "function") { renderFlagshipSection(owner); }
    });
    SaveAllSettings();
    return lines;
}

// A human Gate Wraith's windows (the user's mock-ups H to K, 2026-11-27)

function showPassageSetupWindow(player) {
    // H: its first Passage, on any gate, at Act III setup (a setupSteps "passage" step)
    const gates = getSystemIds().filter(id => isGate(id) && id != twistedPassageId);
    const option = id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(id) + "\" id=\"passageGate_" + id + "\" onclick=\"placeSetupPassage('" + id + "')\">" + getSystemName(id)
        + "<small class=\"d-block text-secondary\">" + getCollapseText(id) + "</small></button>";
    const html = "<div class=\"small text-secondary mb-2\">The Gate Wraith &middot; Act III setup</div>"
        + "<p class=\"mb-2\">Place a Passage on any gate. Everything on it goes to the Twisted Passage, and its buildings are destroyed (no Trophies). The gate is then out of play.</p>"
        + "<div class=\"d-grid gap-2 mb-2\">" + gates.map(option).join("") + "</div>"
        + "<div class=\"small text-secondary\">The event die in the middle of the map: " + getTwistedPassageSymbol() + ". Ships leave the Twisted Passage for the " + getTwistedPassageSymbol() + " planets.</div>";
    document.getElementById("guildTitle").innerHTML = "Place your Passage";
    const header = document.querySelector("#guildModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("guildBody").innerHTML = tagPlayerNames(html);
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function getCollapseText(gate) {
    // What collapsing it would do, e.g. "Player 3: 2 ships → Twisted Passage · Player 3's city destroyed"
    const system = getSystem(gate);
    const parts = Object.keys(system.ships).map(Number).map(number => { const count = getShips(gate, number).fresh + getShips(gate, number).damaged; return "Player " + number + ": " + count + " ship" + (count == 1 ? "" : "s") + " &rarr; Twisted Passage"; });
    if (system.imperial.fresh + system.imperial.damaged > 0) { const count = system.imperial.fresh + system.imperial.damaged; parts.push(count + " Imperial ship" + (count == 1 ? "" : "s") + " &rarr; Twisted Passage"); }
    if (system.blight.fresh + system.blight.damaged > 0) { parts.push((system.blight.fresh + system.blight.damaged) + " Blight &rarr; Twisted Passage"); }
    system.flagships.forEach(flagship => parts.push("Player " + flagship.owner + "'s Flagship &rarr; Twisted Passage"));
    system.buildings.forEach(building => parts.push((building.owner == freeOwner ? "a Free " : "Player " + building.owner + "'s ") + building.kind + " destroyed"));
    return parts.length > 0 ? parts.join(" &middot; ") : "Empty";
}

function placeSetupPassage(gate) {
    const step = campaign.setupSteps[0];
    const text = collapseGate(gate);
    players.forEach(syncPanelFromBoard);
    showMessageToast("Player " + step.player + ": a Passage on " + getSystemShortName(gate), tagPlayerNames(text));
    finishSetupStep();
}

// I: the Move window. From a planet it Catapults from into its cluster's gate: a Break switch (off)

function getMoveBreakHtml(player, from, to) {
    if (from == null || to == null || getBreakableGate(player, from) != to) { if (humanMove != null) { humanMove.breakGate = false; } return ""; }
    // What it Catapulted with is destroyed: a starport, or its Flagship's Slipstream Drive
    const source = getCatapultSource(player, from);
    const owner = source.starport != null ? source.starport.owner : null;
    const what = source.slipstream ? "Your Flagship's Slipstream Drive Upgrade and Armor are"
        : (owner == player.number ? "Your starport" : owner == freeOwner ? "The Free starport you control" : "Player " + owner + "'s starport you control") + " at " + getSystemShortName(from) + " is";
    const others = Object.keys(getSystem(to).ships).map(Number).filter(number => number != player.number).map(number => "Player " + number + "'s " + (getShips(to, number).fresh + getShips(to, number).damaged) + " ship" + (getShips(to, number).fresh + getShips(to, number).damaged == 1 ? "" : "s"));
    return "<div class=\"form-check form-switch mb-1\"><input class=\"form-check-input\" type=\"checkbox\" id=\"moveBreak\"" + (humanMove.breakGate ? " checked" : "") + " onchange=\"humanMove.breakGate = this.checked; renderHumanMove()\">"
        + "<label class=\"form-check-label\" for=\"moveBreak\"><b>Break the gate</b>: place a Passage on " + getSystemShortName(to) + "</label></div>"
        + "<div class=\"small text-secondary mb-2 ms-4\">" + what + " destroyed; your ships" + (others.length > 0 ? " and " + others.join(", ") : "") + " on " + getSystemShortName(to)
        + " go to the Twisted Passage. " + getSystemShortName(to) + " is then out of play.</div>";
}

// J: Passage Storms' Crisis, while it's in the Court (attached to a card, or on its own once secured)

function getPassageStormsCrisisHtml() {
    if (!hasTwistedPassage() || !isInCourt(passageStormsNumber)) { return ""; }
    const done = campaign.passageStorms != null && campaign.passageStorms.key == getCrisisKey();
    const now = getPiecesText(twistedPassageId);
    const host = getPassageStormsHost();
    return "<div class=\"setstep d-flex align-items-start gap-2\" id=\"passageStormsStep\"><span class=\"flex-fill\">Passage Storms" + (host != null ? " <span class=\"small text-secondary\">(attached to " + getCourtCard(host.number).name + ")</span>" : "")
        + "<small class=\"d-block\">Hit each piece in the Twisted Passage, then place it under the top card of the Court deck.</small>"
        + "<small class=\"d-block text-secondary\">" + (done ? "On the app's board: " + (campaign.passageStorms.lines.join(". ") || "nothing there to hit") : "Twisted Passage now: " + (now || "empty")) + "</small></span>"
        + (done ? "<i class=\"bi bi-check-lg\"></i>" : "<button type=\"button\" class=\"btn btn-sm btn-dark\" id=\"passageStormsHit\" onclick=\"hitPassageStorms()\">Hit them</button>") + "</div>";
}

function getCrisisKey() {
    return campaign.act + ":" + roundNumber + ":" + turnNumber;
}

function hitPassageStorms() {
    if (campaign.passageStorms != null && campaign.passageStorms.key == getCrisisKey()) { return; }
    campaign.passageStorms = { key: getCrisisKey(), lines: applyPassageStorms() };
    SaveAllSettings();
    const step = document.getElementById("passageStormsStep");
    if (step != null) { step.outerHTML = tagPlayerNames(getPassageStormsCrisisHtml()); }
}

function finishPassageStormsCrisis() {
    // Done in the Crises window: hit them if that wasn't pressed, then it goes under the top card of
    // the Court deck (out of the Court)
    if (!isInCourt(passageStormsNumber)) { return; }
    if (hasTwistedPassage() && (campaign.passageStorms == null || campaign.passageStorms.key != getCrisisKey())) {
        campaign.passageStorms = { key: getCrisisKey(), lines: applyPassageStorms() };
        showMessageToast("Passage Storms", tagPlayerNames("Each piece in the Twisted Passage is hit: " + (campaign.passageStorms.lines.join(". ") || "nothing there to hit") + ". Do the same on the table."));
    }
    courtMarket = courtMarket.filter(entry => entry.number != passageStormsNumber);
    courtMarket.forEach(entry => { if ((entry.attached || []).includes(passageStormsNumber)) { entry.attached = entry.attached.filter(number => number != passageStormsNumber); } });
    showMessageToast("Passage Storms", "Place it under the top card of the Court deck.");
    SaveAllSettings();
}

// Passage Storms in the Court (the user's mock-ups M14a, M14b and M15, 2026-12-11). When Drawn, the
// player with initiative attaches it to a card in the Court; whoever secures that card (or it, once
// it's on its own) moves from the Twisted Passage to any planets, and it stays in the Court. Moves
// out this way don't reroll the event die (the user)

const passageStormsNumber = 362;
let stormsAttachPick = null;
let stormsMove = null;

function getPassageStormsHost() {
    return courtMarket.find(entry => (entry.attached || []).includes(passageStormsNumber)) || null;
}

function needsPassageStormsAttach() {
    // Just drawn: on its own in the Court, not yet attached (and not left there after being secured)
    const entry = courtMarket.find(item => item.number == passageStormsNumber);
    return entry != null && !entry.stormsSecured && courtMarket.some(item => item.number != passageStormsNumber);
}

function attachPassageStorms(number) {
    const host = courtMarket.find(entry => entry.number == number);
    if (host == null || number == passageStormsNumber) { return; }
    courtMarket = courtMarket.filter(entry => entry.number != passageStormsNumber);
    host.attached = (host.attached || []).concat(passageStormsNumber);
    stormsAttachPick = null;
    SaveAllSettings();
}

function chooseBotStormsHost(player) {
    // The card with most of its own agents if it has ships in the Twisted Passage (so it can secure it
    // and move them out), otherwise the card with fewest agents (hardest for anyone to secure)
    const n = player.number;
    // Not the Imperial Council, which isn't secured like the others
    const cards = courtMarket.filter(entry => entry.number != passageStormsNumber && !isMarketCardClosed(entry) && !getCourtCard(entry.number).council);
    const total = entry => Object.values(entry.agents).reduce((sum, count) => sum + count, 0);
    const ships = getShips(twistedPassageId, n);
    if (ships.fresh + ships.damaged > 0) {
        const own = cards.filter(entry => getMarketAgents(entry, player) > 0).sort((a, b) => getMarketAgents(b, player) - getMarketAgents(a, player) || total(a) - total(b));
        if (own.length > 0) { return { entry: own[0], why: "the card with most of its agents, as it has ships in the Twisted Passage" }; }
    }
    const fewest = cards.slice().sort((a, b) => total(a) - total(b))[0];
    return fewest != null ? { entry: fewest, why: "the card with fewest agents" } : null;
}

registerCampaignHook("courtWindowEnd", body => {
    if (courtSetup || campaign == null || !needsPassageStormsAttach()) { return undefined; }
    const holder = getPlayerWithInitiative();
    if (holder == null) { return undefined; }
    if (!holder.isHuman) {
        // M15, a bot: it attaches it at once
        const choice = chooseBotStormsHost(holder);
        if (choice == null) { return undefined; }
        attachPassageStorms(choice.entry.number);
        showMessageToast("Player " + holder.number + ": Passage Storms", "Passage Storms was drawn. It has the initiative, so it attaches it to " + getCourtCard(choice.entry.number).name + " (" + choice.why + "). Do the same on the table.");
        showCourtWindow();
        return true;
    }
    // M15, a human player with initiative: pick a card, then Attach
    const cards = courtMarket.filter(entry => entry.number != passageStormsNumber);
    if (!cards.some(entry => entry.number == stormsAttachPick)) { stormsAttachPick = null; }
    const option = entry => "<button type=\"button\" class=\"btn btn-outline-secondary text-start" + (entry.number == stormsAttachPick ? " active" : "") + "\" id=\"stormsHost_" + entry.number + "\" onclick=\"stormsAttachPick = " + entry.number + "; showCourtWindow()\">" + getCourtCard(entry.number).name + "</button>";
    body.insertAdjacentHTML("afterbegin", tagPlayerNames("<div class=\"turnsection mb-2\" id=\"stormsAttach\"><div class=\"turnlabel\">Passage Storms drawn</div>"
        + "<p class=\"small mb-2\">When Drawn: Player " + holder.number + ", you have the initiative: attach it to a card in the Court. Whoever secures that card takes it too (move out of the Twisted Passage to any planets). Its Crisis hits each piece in the Twisted Passage.</p>"
        + "<div class=\"d-grid gap-2\">" + cards.map(option).join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"stormsAttachOk\"" + (stormsAttachPick == null ? " disabled" : "") + " onclick=\"attachPassageStorms(stormsAttachPick); showCourtWindow()\">"
        + (stormsAttachPick == null ? "Choose a card" : "Attach to " + getCourtCard(stormsAttachPick).name) + "</button></div>"));
    return undefined;
});

// M14: secured, on its own or with the card it's attached to. It stays in the Court, on its own

registerCampaignHook("attachedStays", (player, entry, number) => {
    if (number != passageStormsNumber) { return undefined; }
    courtMarket.push({ number: passageStormsNumber, agents: {}, stormsSecured: true });
    startPassageStorms(player, getCourtCard(entry.number).name);
    return true;
});

registerCampaignHook("secureCard", (entry, player) => {
    if (entry.number != passageStormsNumber) { return undefined; }
    entry.agents = {};
    entry.stormsSecured = true;
    startPassageStorms(player, null);
    return true;
});

function startPassageStorms(player, host) {
    // host: the card it was attached to, or null when it was secured on its own
    const how = host != null ? "Passage Storms came with " + host + "; it stays in the Court." : "Passage Storms stays in the Court.";
    if (!hasTwistedPassage()) { showMessageToast("Player " + player.number + ": Passage Storms", how + " There's no Twisted Passage on the map, so nothing to move."); return; }
    if (player.isHuman) {
        stormsMove = { player: player.number, to: null, fresh: 0, damaged: 0, done: [] };
        queueLeaderWindow(() => renderStormsMove(true));
        return;
    }
    // M14b, a bot
    showMessageToast("Player " + player.number + ": Passage Storms", tagPlayerNames("It secured " + how + " It " + moveBotOutOfPassage(player) + "."));
}

function chooseStormsPlanet(player) {
    // Where its buildings are most outnumbered by Rival ships; with none, the planet with fewest Rival
    // ships and most free slots
    const n = player.number;
    const rivals = id => players.filter(other => other !== player).reduce((total, other) => total + getShips(id, other.number).fresh + getShips(id, other.number).damaged, 0);
    const own = id => getShips(id, n).fresh + getShips(id, n).damaged;
    const planets = getSystemIds().filter(isPlanet);
    const held = planets.filter(id => getBuildings(id, n).length > 0)
        .sort((a, b) => (rivals(b) - own(b)) - (rivals(a) - own(a)) || getBuildings(b, n, "city").length - getBuildings(a, n, "city").length);
    if (held.length > 0) { return { id: held[0], why: "to hold its " + (getBuildings(held[0], n, "city").length > 0 ? "city" : "starport") + " there" }; }
    const free = id => getPlanetSlots(id) - getBuildings(id, null).length;
    const best = planets.slice().sort((a, b) => rivals(a) - rivals(b) || free(b) - free(a))[0];
    return best != null ? { id: best, why: "where Rivals have fewest ships" } : null;
}

function moveBotOutOfPassage(player) {
    // What it did, e.g. "moves 2 ships from the Twisted Passage to 3 ▲ (to hold its city there)"
    const n = player.number;
    const have = getShips(twistedPassageId, n);
    let fresh = have.fresh, damaged = have.damaged;
    // The Gate Wraith keeps 1 there while it has Passages to score (Control the Twisted Passage)
    const keep = getGateWraith() === player && getPassageGates().length > 0 && fresh + damaged > 0;
    if (keep) { if (fresh > 0) { fresh--; } else { damaged--; } }
    const target = fresh + damaged > 0 ? chooseStormsPlanet(player) : null;
    if (target == null) { return keep ? "keeps its only ship in the Twisted Passage (to control it)" : "has no ships in the Twisted Passage to move"; }
    removeShips(twistedPassageId, n, fresh);
    removeShips(twistedPassageId, n, damaged, true);
    addShips(target.id, n, fresh);
    addShips(target.id, n, damaged, true);
    syncPanelFromBoard(player);
    SaveAllSettings();
    const count = fresh + damaged;
    return "moves <b>" + count + " ship" + (count == 1 ? "" : "s") + "</b> from the Twisted Passage to <b>" + getSystemShortName(target.id) + "</b> (" + target.why + ")"
        + (keep ? " and keeps 1 in the Twisted Passage (to control it)" : "") + ". The app has moved them on its board: do the same on the table";
}

// M14a: a human player's window, from the Twisted Passage to any planets, as many times as they like

function renderStormsMove(first = false) {
    const n = stormsMove.player;
    const have = getShips(twistedPassageId, n);
    stormsMove.fresh = Math.min(stormsMove.fresh, have.fresh);
    stormsMove.damaged = Math.min(stormsMove.damaged, have.damaged);
    const planets = getSystemIds().filter(isPlanet);
    const chip = id => getMoveChip(id, getMoveSystemNote(id, n), id == stormsMove.to, "pickStormsTo('" + id + "')");
    const cell = (field, value, of) => getMoveStepper(value, "stepStormsMove('" + field + "', -1)", "stepStormsMove('" + field + "', 1)") + "<small class=\"movegridof\">of " + of + "</small>";
    const count = stormsMove.fresh + stormsMove.damaged;
    const ready = stormsMove.to != null && count > 0;
    const html = "<div class=\"alert alert-secondary py-2 px-3 mb-2 small\"><b>Passage Storms:</b> move any number of times from the Twisted Passage to <b>any</b> planets. The card stays in the Court.</div>"
        + (have.fresh + have.damaged == 0 ? "<p class=\"small mb-2\" id=\"stormsNone\">" + (stormsMove.done.length > 0 ? "No more of your ships in the Twisted Passage." : "You have no ships in the Twisted Passage to move.") + "</p>"
            : "<div class=\"small text-secondary mb-1\">From</div><div class=\"d-flex flex-wrap gap-1 mb-2\">" + getMoveChip(twistedPassageId, have.fresh + " fresh, " + have.damaged + " damaged", true, "") + "</div>"
            + "<div class=\"small text-secondary mb-1\">To <span class=\"text-body\">(any planet)</span></div>" + getMoveChipRows(planets, chip)
            + "<div class=\"small text-secondary mb-1\">Ships</div><div class=\"mb-2\">" + getMoveGrid([{ label: "Yours", fresh: cell("fresh", stormsMove.fresh, have.fresh), damaged: cell("damaged", stormsMove.damaged, have.damaged) }], true, true) + "</div>")
        + (stormsMove.done.length > 0 ? "<div class=\"small text-secondary mb-2\" id=\"stormsDone\">Done so far: " + stormsMove.done.join(", ") + "</div>" : "")
        + "<div class=\"brseg\">" + (have.fresh + have.damaged > 0 ? "<button type=\"button\" class=\"btn btn-primary\" id=\"stormsMoveOk\"" + (ready ? "" : " disabled") + " onclick=\"confirmStormsMove()\">"
            + (ready ? "Move " + count + " ship" + (count == 1 ? "" : "s") + " &rarr; " + getSystemShortName(stormsMove.to) : "Choose ships and a planet") + "</button>" : "")
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"stormsMoveDone\" onclick=\"finishStormsMove()\">Done</button></div>";
    if (first) { showLeaderWindow(getPlayer(n), "Passage Storms", html); return; }
    document.getElementById("guildBody").innerHTML = tagPlayerNames(html);
}

function pickStormsTo(id) {
    stormsMove.to = id;
    renderStormsMove();
}

function stepStormsMove(field, change) {
    const have = getShips(twistedPassageId, stormsMove.player);
    stormsMove[field] = Math.max(0, Math.min(stormsMove[field] + change, have[field]));
    renderStormsMove();
}

function confirmStormsMove() {
    const n = stormsMove.player;
    const { to, fresh, damaged } = stormsMove;
    if (to == null || fresh + damaged == 0) { return; }
    // Not moveShips: these don't reroll the event die (the user)
    removeShips(twistedPassageId, n, fresh);
    removeShips(twistedPassageId, n, damaged, true);
    addShips(to, n, fresh);
    addShips(to, n, damaged, true);
    syncPanelFromBoard(getPlayer(n));
    SaveAllSettings();
    stormsMove.done.push((fresh + damaged) + " ship" + (fresh + damaged == 1 ? "" : "s") + " to " + getSystemShortName(to));
    stormsMove.fresh = 0;
    stormsMove.damaged = 0;
    stormsMove.to = null;
    renderStormsMove();
}

function finishStormsMove() {
    if (stormsMove != null && stormsMove.done.length > 0) { showMessageToast("Player " + stormsMove.player + ": Passage Storms", "Moved " + stormsMove.done.join(", ") + " from the Twisted Passage. Do the same on the table."); }
    stormsMove = null;
    closeLeaderWindow();
}

// K: Check the board's Twisted Passage page (boardui.js)

function getTwistedPassageCheckHtml() {
    const passages = getPassageGates();
    return "<div class=\"turnsection\"><div class=\"d-flex align-items-center gap-2\"><b>Event die</b><span>" + getTwistedPassageSymbol() + "</span>"
        + "<span class=\"small text-secondary flex-fill\">ships leave for the " + getTwistedPassageSymbol() + " planets</span>"
        + "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary py-0\" id=\"twistedDie\" onclick=\"changeTwistedPassageDie()\">Change</button></div>"
        + "<div class=\"small text-secondary mt-1\">Passages: " + (passages.length > 0 ? passages.map(getSystemShortName).join(", ") + " (out of play)" : "none yet") + "</div></div>";
}

function changeTwistedPassageDie() {
    // To match the die on the table: the next symbol round
    const letters = planetSymbolLetters;
    board.twistedPassage.letter = letters[(letters.indexOf(board.twistedPassage.letter) + 1) % letters.length];
    boardChanged();
}

function getDeadLiveCheckHtml() {
    const dead = board.deadLive || { card: {}, trophies: [] };
    const counts = {};
    Object.entries(dead.card).forEach(([owner, count]) => { counts[owner] = (counts[owner] || 0) + count; });
    dead.trophies.forEach(entry => { counts[entry.owner] = (counts[entry.owner] || 0) + entry.count; });
    const lines = Object.entries(counts).filter(([, count]) => count > 0).map(([owner, count]) => owner == "imperial" ? count + " Imperial ship" + (count == 1 ? "" : "s") : getPlayerTag(getPlayer(Number(owner))) + " " + count + " ship" + (count == 1 ? "" : "s"));
    return "<div class=\"turnsection\"><b>The Dead Live</b><div class=\"small text-secondary\">Destroyed this chapter, back fresh here after scoring:</div><div class=\"small\">" + (lines.length > 0 ? lines.join(" &middot; ") : "None yet") + "</div></div>";
}

// The bot: when to collapse a gate, and when to hold the Twisted Passage

function getGateWraithMove(player) {
    // { from, test, why, breakGate, hold } for getFateMoveTarget (fateboard.js), or null
    if (getGateWraith() !== player) { return null; }
    const n = player.number;
    // Its ships in the Twisted Passage stay, enough to keep control until the chapter ends (the review,
    // 2026-12-18: other Moves took them out again)
    const hold = id => id == twistedPassageId && getPassageGates().length > 0 && getShips(id, n).fresh > 0 ? getMostRivalFresh(player, id) + 1 : 0;
    const passages = getPassageGates().length;
    const many = count => count + " Passage" + (count == 1 ? "" : "s");
    // Collapse a gate: from a planet it can Catapult from, with fresh ships. Its own starport only while
    // it has another on the map, or once a Passage is on the map (each one more counts for every ambition
    // it wins and every chapter it holds the Twisted Passage); a Rival's (Overdrive) any time
    const ownStarports = getBoardBuildings(n, "starport").length;
    const flagshipAt = typeof getFlagshipSystem == "function" ? getFlagshipSystem(player) : null;
    const slipstream = typeof botSlipstream != "undefined" && botSlipstream != null && botSlipstream.player == n ? botSlipstream.from : null;
    const breaks = getSystemIds().filter(id => getBreakableGate(player, id) != null && (getShips(id, n).fresh > 0 || (id == slipstream && id == flagshipAt)))
        .filter(id => getBuildings(id, n, "starport").length == 0 || ownStarports >= 2 || passages > 0)
        .map(id => ({ from: id, gate: getBreakableGate(player, id), rivalStarport: getBuildings(id, n, "starport").length == 0 && id != slipstream, slipstream: id == slipstream }))
        // A Rival's starport first, then its Flagship's Slipstream Drive last (it loses that Upgrade and
        // Armor), then the gate with most Rival pieces on it
        .sort((a, b) => (b.rivalStarport - a.rivalStarport) || (a.slipstream - b.slipstream) || (rivalPiecesOn(player, b.gate) - rivalPiecesOn(player, a.gate)));
    if (breaks.length > 0) {
        const best = breaks[0];
        const what = best.slipstream ? "its Flagship's Slipstream Drive Upgrade and Armor destroyed" : "the starport at " + getSystemShortName(best.from) + " destroyed";
        return { from: best.from, test: id => id == best.gate, breakGate: true, hold: hold,
            why: "for its Fate: Catapult into " + getSystemShortName(best.gate) + " and collapse it (Breaking Gates): a Passage there, " + what + ", and everything on the gate to the Twisted Passage" };
    }
    // Hold the Twisted Passage at the end of the chapter (Control the Twisted Passage)
    if (hasTwistedPassage() && passages > 0 && getChapterController(twistedPassageId) != n) {
        return { test: id => id == twistedPassageId, hold: hold, why: "for its Fate: to control the Twisted Passage at the end of the chapter (" + many(passages) + ")" };
    }
    // Get ready to collapse a gate next turn (the review, 2026-12-18)
    const ready = getGateWraithBreakSetup(player);
    if (ready != null) { return { ...ready, hold: hold }; }
    // Holding it: its ships there stay
    if (hold(twistedPassageId) > 0) { return { test: () => false, hold: hold, why: "for its Fate: to keep control of the Twisted Passage (" + many(passages) + ")" }; }
    return null;
}

function isBreakablePlanet(id) {
    // A planet whose cluster's gate is still in play, with no Passage yet
    const gate = getCluster(id) + "g";
    return isPlanet(id) && isSystemInPlay(id) && isSystemInPlay(gate) && !hasPassage(gate);
}

function getGateWraithBreakSetup(player) {
    // Where to go so that it can collapse a gate next turn, or null. With a Flagship and its Slipstream
    // Drive Upgrade: its Flagship to a planet by an unbroken gate (its prelude Catapults it in). Without
    // the Upgrade it builds that first (getFlagshipBuildOrder). Without a Flagship: fresh ships to its
    // own starport by an unbroken gate
    const n = player.number;
    if (typeof hasFlagship == "function" && hasFlagship(player)) {
        const at = getFlagshipSystem(player);
        if (player.flagship.slots.slipstream.upgrade == null || at == null || isBreakablePlanet(at)) { return null; }
        return { flagship: true, test: isBreakablePlanet, why: "for its Fate: its Flagship to a planet by a gate still in play, to Catapult into it with its Slipstream Drive and collapse it" };
    }
    const sites = getSystemIds().filter(id => isBreakablePlanet(id) && getBuildings(id, n, "starport").length > 0 && getShips(id, n).fresh == 0);
    if (sites.length == 0) { return null; }
    return { flagship: false, test: id => sites.includes(id), why: "for its Fate: ships to its starport by a gate still in play, to Catapult into the gate and collapse it" };
}

function rivalPiecesOn(player, id) {
    return players.filter(other => other !== player).reduce((total, other) => total + getShips(id, other.number).fresh + getShips(id, other.number).damaged + getBuildings(id, other.number).length, 0);
}
