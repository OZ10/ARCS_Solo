// A human player's actions on the board (#160 stage 3). Their turn window counts the actions
// their card and prelude give them, lists what they've done with Undo, and opens a window for each
// Move, Build, Tax or Repair that offers only what the board allows. A Battle is counted when its
// window updates the panels, and Secure or Influence with Done it.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// The order the actions are listed in
const humanBoardActionOrder = ["move", "battle", "build", "repair", "tax", "secure", "influence"];
const humanBoardActionNames = { move: "Move", battle: "Battle", build: "Build", repair: "Repair", tax: "Tax", secure: "Secure", influence: "Influence" };

// The Move window while it's open: { from, to, fresh, damaged, route, routes, drops }
let humanMove = null;

function getBoardActions(player) {
    return player.boardActions || [];
}

// How many actions, and which kinds

function getHumanActionSlots(player) {
    // One slot for each action: [{ types, prelude }]. Prelude slots come first, as they're done first
    const slots = [];
    const spent = getPreludeSpent(player).filter(item => item.resource != null);
    spent.forEach(item => {
        if (item.resource == "weapons") { return; }
        const offer = humanPreludeActions[item.resource];
        const types = offer.action == "lead" ? (playedCardList.length > 0 ? playedCardList[0].actions.split(",") : [])
            : item.resource == "materials" ? ["build", "repair"] : [offer.action];
        slots.push({ types: types, prelude: true, resource: item.resource });
    });
    // Lore preludes that give actions: Warlord's Terror (Influence), Tyrant's Ego (Secure) (lorehuman.js)
    getPreludeSpent(player).filter(item => item.lore != null && item.slots != null).forEach(item => item.slots.forEach(types => slots.push({ types: types, prelude: true, lore: item.lore })));
    // A Guild action that gives more actions: Bargain's Influences and Secure (guildhuman.js)
    (player.guildSlots || []).forEach(types => slots.push({ types: types, prelude: false, guild: true }));
    const play = getBotPlay(player);
    if (play != null) {
        // A Weapon lets any of the card's actions Battle
        const types = play.actions.split(",").concat(spent.some(item => item.resource == "weapons") ? ["battle"] : []);
        for (let count = 0; count < play.count; count++) { slots.push({ types: types, prelude: false }); }
        // Warrior (Tactical): a Copy or Pivot to Battle may also Move, before or after it (#216)
        if (typeof hasTacticalMove == "function" && hasTacticalMove(player)) { slots.push({ types: ["move"], prelude: false, tactical: true }); }
        // Noble (Influential): a Copy or Pivot to Influence influences twice; Feastbringer (Charismatic):
        // a Copy or Pivot to Secure may also Influence (leaderrules.js)
        // Only once the action they follow is done, so they aren't counted as actions left before (#252)
        if (typeof getCopyPivotPower == "function") {
            const power = action => getCopyPivotPower(player, action);
            const did = action => getBoardActions(player).some(item => item.action == action);
            if (power("influence") != null && power("influence")[0] == 12 && did("influence")) { slots.push({ types: ["influence"], prelude: false, free: true }); }
            if (power("secure") != null && power("secure")[0] == 7 && did("secure")) { slots.push({ types: ["influence"], prelude: false, free: true }); }
        }
    }
    return slots;
}

function getHumanActionUse(player) {
    // Which slot each action done used, a prelude one first. { slots, left, done }
    const slots = getHumanActionSlots(player).map(slot => ({ ...slot, used: false }));
    // Each action takes a prelude slot first, then the one that allows the fewest other actions, so a
    // Move takes the Warrior's free Move before the card's action that could Battle (#216)
    // A Guild action never takes the actions a Guild action gave, such as Bargain's own Secure
    const fits = (item, action) => !item.used && item.types.includes(action.action) && !(action.guild != null && item.guild);
    const done = getBoardActions(player).map(action => {
        // A free prelude move (Slipstream Drive) takes no slot
        if (action.free) { return { ...action, prelude: true, extra: false }; }
        const slot = slots.find(item => fits(item, action) && item.prelude)
            || slots.filter(item => fits(item, action)).sort((a, b) => a.types.length - b.types.length)[0];
        if (slot != null) { slot.used = true; }
        return { ...action, prelude: slot != null && slot.prelude, extra: slot == null };
    });
    return { slots: slots, left: slots.filter(slot => !slot.used), done: done };
}

function getHumanActionsLeftText(player) {
    const use = getHumanActionUse(player);
    return use.slots.length == 0 ? "No actions" : use.left.length + " of " + use.slots.length + " action" + (use.slots.length == 1 ? "" : "s") + " left";
}

// The turn window's sections

function getHumanActionNote(player, type) {
    // What's possible on the board for each kind
    const number = player.number;
    const list = ids => ids.length > 0 ? ids.join(", ") : "none";
    switch (type) {
        case "move": return "Your ships: " + list(getSystemsWithShips(number).map(id => { const ships = getShips(id, number); return getSystemShortName(id) + " (" + (ships.fresh + ships.damaged) + ")"; }));
        case "battle": {
            // In a campaign, the Blight, the Free States and the Empire too (#254)
            const kinds = { blight: "the Blight", free: "the Free States", empire: "the Empire" };
            const campaignOn = typeof isSpecialTargetIn == "function" && typeof campaign != "undefined" && campaign != null;
            const places = getHumanBattlePlaces(player).map(place => ({ system: place.system, who: place.rivals.map(rival => "Player " + rival) }));
            if (campaignOn) {
                getAttackSystems(player).forEach(id => {
                    const found = Object.keys(kinds).filter(kind => (kind != "empire" || !isRegent(player)) && !(kind == "free" && typeof cannotBattleFree == "function" && cannotBattleFree(player)) && isSpecialTargetIn(id, { kind: kind }) && !isPeaceBlocked(id, number, kind)).map(kind => kinds[kind]);
                    if (found.length == 0) { return; }
                    const place = places.find(item => item.system == id);
                    if (place != null) { place.who = place.who.concat(found); } else { places.push({ system: id, who: found }); }
                });
            }
            // At Peace with no Weapon (campaign/peacekeeper.js), and an Armistice in the Court (campaign/commonwealth.js, #315)
            const peace = [typeof getPeaceTurnNote == "function" ? getPeaceTurnNote(player) : "", typeof getArmisticeTurnNote == "function" ? getArmisticeTurnNote(player) : ""].filter(text => text != "").join(". ");
            return places.length > 0 ? "Where your ships can battle: " + places.map(place => getSystemName(place.system) + " (" + place.who.join(", ") + ")").join(", ") + (peace != "" ? ". " + peace : "")
                : peace != "" ? peace : "None of your ships share a system with a Rival";
        }
        case "build": return getHumanBuildOptions(player).length > 0 ? "Where you can: " + [...new Set(getHumanBuildOptions(player).map(option => option.system))].map(getSystemName).join(", ") : "Nowhere on the board";
        case "repair": return getHumanRepairOptions(player).length > 0 ? "Damaged: " + [...new Set(getHumanRepairOptions(player).map(option => option.system))].map(getSystemName).join(", ") : "Nothing damaged";
        case "tax": return getHumanTaxOptions(player).length > 0 ? "Cities you can tax: " + getHumanTaxOptions(player).map(option => getSystemName(option.system)).join(", ") : "No cities to tax";
        default: return "In the Court window: each agent placed or card secured counts";
    }
}

function getHumanActionButton(type, enabled) {
    const disabled = enabled ? "" : " disabled";
    const icon = "<i class=\"bi " + (humanActionIcons[type] || "bi-dot") + "\"></i> ";
    if (type == "battle") { return "<button type=\"button\" class=\"btn btn-primary btn-sm turnact\" id=\"turnTool_battle\" onclick=\"useTurnTool('battle')\"" + disabled + ">" + icon + "Battle</button>"; }
    // The Court window counts each agent placed and card secured (#186)
    if (type == "secure" || type == "influence") {
        return "<button type=\"button\" class=\"btn btn-primary btn-sm turnact\" onclick=\"useTurnTool('court')\"" + disabled + ">" + icon + "Court</button>";
    }
    return "<button type=\"button\" class=\"btn btn-primary btn-sm turnact\" id=\"humanAct_" + type + "\" onclick=\"openHumanBoardAction('" + type + "')\"" + disabled + ">" + icon + humanBoardActionNames[type] + "</button>";
}

function getHumanActionSections(player, offered) {
    // Done, then what's left. The windows offered are added to offered
    const use = getHumanActionUse(player);
    let html = "";
    if (use.done.length > 0) {
        html += getTurnSection("Done", use.done.map((action, index) => {
            const tag = action.prelude ? "<span class=\"preludetag\">Prelude</span>" : action.extra ? "<span class=\"preludetag\">Extra</span>" : "";
            const undo = action.undo === false ? "" : "<button type=\"button\" class=\"btn btn-link btn-sm p-0 turnact\" onclick=\"undoBoardAction(" + index + ")\">Undo</button>";
            return getTurnRow("<i class=\"bi bi-check-lg\"></i>", humanBoardActionNames[action.action] + tag, action.text, undo);
        }).join(""));
    }
    if (use.slots.length == 0) {
        // An Event that gives none: why (campaign/events.js, #254)
        const why = typeof getEventNoActionsReason == "function" ? getEventNoActionsReason(player) : null;
        return html + getTurnSection("Your actions", "<div class=\"small text-muted\">" + (why != null ? why : "No actions this turn.") + "</div>");
    }
    // Every kind the card and prelude give, greyed out once there's no action left for it
    // Prelude actions come first (#192): while one is left, only its kinds are open, listed at the top
    const preludeLeft = use.left.filter(slot => slot.prelude);
    const inPrelude = type => preludeLeft.some(slot => slot.types.includes(type));
    const types = humanBoardActionOrder.filter(type => use.slots.some(slot => slot.types.includes(type)))
        .sort((a, b) => Number(inPrelude(b)) - Number(inPrelude(a)));
    // Every action used: the turn is complete, and Done stands out (#251)
    if (use.left.length == 0) {
        return html + getTurnSection("All " + use.slots.length + " action" + (use.slots.length == 1 ? "" : "s") + " used", "<div class=\"small\" id=\"turnComplete\">Your turn is complete.</div>");
    }
    // Only what's possible on the board now; the rest on one line, saying why (#246). The window is
    // drawn again after each action, so a Move that brings a Rival in reach brings Battle back
    const possible = types.filter(type => isHumanActionPossible(player, type));
    const rows = possible.map(type => {
        const open = preludeLeft.length > 0 ? inPrelude(type) : use.left.some(slot => slot.types.includes(type));
        const tagged = preludeLeft.length > 0 ? inPrelude(type) : false;
        if (type == "battle") { offered.push("battle"); }
        if (type == "secure" || type == "influence") { offered.push("court"); }
        // Build and Repair: the systems as chips on their resource colour, like a bot's steps (the user's
        // mock-up)
        const systems = type == "build" ? getHumanBuildOptions(player) : type == "repair" ? getHumanRepairOptions(player) : [];
        if (systems.length > 0) {
            const chips = [...new Set(systems.map(option => option.system))].map(getStepChip).join("");
            return getTurnRow("<i class=\"bi " + (humanActionIcons[type] || "bi-dot") + "\"></i>",
                "<div class=\"stephead\">" + humanBoardActionNames[type].toUpperCase() + " <i class=\"bi " + (humanActionIcons[type] || "bi-dot") + "\"></i>" + (tagged ? "<span class=\"preludetag\">Prelude</span>" : "") + "</div>"
                + "<div class=\"small text-secondary\">" + (type == "build" ? "Where you can:" : "Damaged:") + "</div><div class=\"stepchips\">" + chips + "</div>", "", getHumanActionButton(type, open));
        }
        return getTurnRow("<i class=\"bi " + (humanActionIcons[type] || "bi-dot") + "\"></i>", humanBoardActionNames[type] + (tagged ? "<span class=\"preludetag\">Prelude</span>" : ""),
            getHumanActionNote(player, type), getHumanActionButton(type, open));
    }).join("");
    const impossible = types.filter(type => !possible.includes(type));
    // Not offered again under Also, as it isn't possible
    impossible.forEach(type => { if (type == "battle") { offered.push("battle"); } if (type == "secure" || type == "influence") { offered.push("court"); } });
    const why = type => type == "influence" ? "no agents left" : type == "secure" ? "no Court card you can secure" : getHumanActionNote(player, type).charAt(0).toLowerCase() + getHumanActionNote(player, type).slice(1);
    const notNow = impossible.length > 0 ? "<div class=\"small text-secondary mt-1\" id=\"turnNotPossible\">Not possible now: " + impossible.map(type => humanBoardActionNames[type] + " (" + why(type) + ")").join(", ") + "</div>" : "";
    const first = preludeLeft.length > 0 ? "<div class=\"small text-secondary mb-1\">Your prelude action" + (preludeLeft.length == 1 ? " comes" : "s come") + " first, then your card's.</div>" : "";
    return html + getTurnSection(getHumanActionsLeftText(player), first + rows + notNow);
}

function isHumanActionPossible(player, type) {
    // Whether the board (or the Court) has a place for it now (#246)
    const n = player.number;
    switch (type) {
        case "move": return getSystemsWithShips(n).length > 0 || getBlightMoveSources(player).length > 0 || (typeof hasFlagship == "function" && hasFlagship(player)) || (typeof hasImperialOfficers == "function" && hasImperialOfficers(n));
        case "battle": {
            if (getHumanBattlePlaces(player).length > 0) { return true; }
            // In a campaign: the Blight, the Empire or the Free States where its ships are
            return typeof isSpecialTargetIn == "function" && typeof campaign != "undefined" && campaign != null
                && getAttackSystems(player).some(id => ["blight", "empire", "free"].some(kind => (kind != "empire" || !isRegent(player)) && isSpecialTargetIn(id, { kind: kind }) && !isPeaceBlocked(id, n, kind)));
        }
        case "build": return getHumanBuildOptions(player).length > 0;
        case "repair": return getHumanRepairOptions(player).length > 0;
        case "tax": return getHumanTaxOptions(player).length > 0;
        case "influence": { const agents = getAgentsLeft(player); return agents == null || agents > 0; }
        case "secure": return !isMarketKnown() || getCardsToSecure(player).length > 0;
        default: return true;
    }
}

// Recording and undoing

function recordBoardAction(player, action) {
    player.boardActions = getBoardActions(player).concat(action);
    syncPanelFromBoard(player);
    SaveAllSettings();
}

function recordCourtAction(type) {
    const player = getTurnPlayer();
    if (player == null) { return; }
    recordBoardAction(player, { action: type, text: type == "secure" ? "A card in the Court" : "An agent in the Court" });
    renderTurn(player);
}

function isHumanTurnOf(player) {
    return player != null && player.isHuman && getTurnPlayer() === player;
}

function countHumanInfluence(player, number, change) {
    // An agent added in the Court window on their own turn is an Influence; taking it off again
    // takes back the last Influence on that card (#186)
    if (!isHumanTurnOf(player)) { return; }
    if (change > 0) {
        player.boardActions = getBoardActions(player).concat({ action: "influence", card: number, text: "An agent on " + getCourtCard(number).name, undo: false });
    } else {
        const actions = getBoardActions(player);
        const last = actions.map(action => action.action == "influence" && action.card == number).lastIndexOf(true);
        if (last >= 0) { player.boardActions = actions.filter((action, index) => index != last); }
    }
    SaveAllSettings();
}

function countHumanSecure(player, name) {
    if (!isHumanTurnOf(player)) { return; }
    player.boardActions = getBoardActions(player).concat({ action: "secure", text: name, undo: false });
    SaveAllSettings();
}

function recordHumanBattle(attacker, defender, system) {
    // From the Battle window, when it updates the panels on the attacker's own turn
    // A campaign defender (the Blight, the Empire, the Free States) counts too (#275)
    if (!attacker.isHuman || getTurnPlayer() !== attacker || defender == null) { return; }
    const who = typeof defender.number == "number" ? "Player " + defender.number : capitalise(defender.label || "the defender");
    attacker.boardActions = getBoardActions(attacker).concat({ action: "battle", text: who + (system != null ? " at " + getSystemName(system) : ""), undo: false });
}

function undoBoardAction(index) {
    // Takes it off the board (and the panel), and gives the action back
    const player = getTurnPlayer();
    if (player == null) { return; }
    const action = getBoardActions(player)[index];
    if (action == null || action.undo === false) { return; }
    const number = player.number;
    if (action.action == "move") {
        // The Judge's ships moved with the Judge's Chosen go back to the Judge's count (campaign/cfates.js)
        const number = action.owner != null ? action.owner : player.number;
        action.placed.forEach(place => {
            const take = (count, damaged) => { const have = damaged ? getShips(place.to, number).damaged : getShips(place.to, number).fresh; const moved = Math.min(count, have); removeShips(place.to, number, moved, damaged); addShips(action.from, number, moved, damaged); };
            take(place.fresh, false);
            take(place.damaged, true);
        });
        if (action.owner != null) { syncPanelFromBoard(getPlayer(action.owner)); }
        // The Imperial ships that went with them (#238)
        (action.imperial || []).forEach(place => { const there = getImperial(place.to); moveImperial(place.to, action.from, Math.min(place.fresh, there.fresh), Math.min(place.damaged, there.damaged)); });
        // Its Witnesses go back too (campaign/fateboard.js)
        if ((action.witnesses || 0) > 0 && typeof returnFateTokens == "function") { returnFateTokens(player, action.from, action.to, action.witnesses); }
        // Blight that moved with them, or on its own (campaign/blightcards.js)
        if (action.blight != null) { moveBlight(action.to, action.from, action.blight.fresh, action.blight.damaged); }
        if (action.slipstream) { player.slipstreamUsed = false; }
        if (action.flagship) { moveFlagship(player, action.to, action.from); }
    } else if (action.action == "build") {
        if (action.kind == "ship") { removeShips(action.system, number, 1, action.damaged); }
        // Off its Flagship board (campaign/flagships.js)
        else if (action.kind == "flagshipPiece") { player.flagship.slots[action.slot][action.part] = null; renderFlagshipSection(player); }
        else if (action.kind == "freeBuilding") { undoFreeBuilding(player, action); }
        else if (action.cloud) {
            // Cloud Cities: that city outside the slots, and the resource it cost back
            const buildings = getSystem(action.system).buildings;
            const at = buildings.findIndex(building => building.owner == number && building.kind == "city" && building.cloud);
            if (at >= 0) { buildings.splice(at, 1); }
            const resource = getPlanetResource(action.system);
            setPlayerResource(player, resource, player[resource + "Value"] + 1);
        }
        else { removeBuilding(action.system, number, action.kind); }
    } else if (action.action == "repair") {
        if (action.kind == "ship") { removeShips(action.system, number, 1); addShips(action.system, number, 1, true); }
        else if (action.kind == "imperial") { const imperial = getImperial(action.system); if (imperial.fresh > 0) { setImperial(action.system, imperial.fresh - 1, imperial.damaged + 1); } }
        else if (action.kind == "flagshipPiece") { repairFlagshipPiece(player, action.slot, action.part, true); }
        else if (action.kind == "blight") { repairBlight(action.system, true); }
        else if (action.kind == "token") { runCampaignHook("repairToken", action.system, number, action.token, true); }
        else if (action.kind == "free") { repairFreeBuilding(action.system, action.building, true); }
        else { setBuildingDamaged(action.system, number, action.kind, true); }
    } else if (action.action == "tax") {
        if (action.gained !== false) { setPlayerResource(player, action.resource, Math.max(player[action.resource + "Value"] - 1, 0)); }
        if (action.fromOwner) { const owner = getPlayer(action.owner); setPlayerResource(owner, action.resource, owner[action.resource + "Value"] + 1); }
        if (action.captured) { setPlayerResource(player, "captives", Math.max(player.captivesValue - 1, 0)); noteTaxedAgent(action.owner, -1); }
    }
    player.boardActions = getBoardActions(player).filter((other, at) => at != index);
    syncPanelFromBoard(player);
    SaveAllSettings();
    renderTurn(player);
}

// What the board allows

function getHumanBattlePlaces(player) {
    // Systems with its ships (or its Flagship) and a Rival's pieces: [{ system, rivals }]
    return getAttackSystems(player).map(id => ({ system: id, rivals: players.filter(other => other.number != player.number && hasTargetsIn(id, other) && canBattleIn(id, player.number, other.number)).map(other => other.number) }))
        .filter(place => place.rivals.length > 0);
}

function getHumanBuildOptions(player) {
    // Cities and starports on planets with an empty slot and its piece; a ship at each starport
    // not yet used this turn. A system a Rival controls gets a damaged piece (rulebook p.12)
    const number = player.number;
    // Ships built at its starports (one each a turn), not at its Flagship
    const shipsBuilt = getBoardActions(player).filter(action => action.action == "build" && action.kind == "ship" && action.at != "flagship").map(action => action.system);
    const options = [];
    // On a gate, only what Gate Ports or Gate Stations allow
    getBuildableSystems(number).forEach(id => (isGate(id) ? getGateBuildKinds(id, number) : ["city", "starport"]).filter(kind => hasBuildingLeft(player, kind)).forEach(kind => options.push({ system: id, kind: kind, damaged: isBuiltDamaged(id, number, kind) })));
    // Cloud Cities: a city outside the slots, for 1 resource of the planet's type (leaderrules.js)
    getCloudCitySystems(player).forEach(id => options.push({ system: id, kind: "city", cloud: true, damaged: isBuiltDamaged(id, number, "city") }));
    // Prospectors: a city where it has no Loyal piece (campaign/monopolies.js)
    if (hasBuildingLeft(player, "city")) { getExtraCitySystems(number).forEach(id => options.push({ system: id, kind: "city", damaged: isBuiltDamaged(id, number, "city") })); }
    // Ships only while some are left in the supply. Empath's Bond: at any starport (leaderrules.js)
    getShipStarports(player).filter(id => !shipsBuilt.includes(id) && getShipSupply(player) > 0)
        .forEach(id => options.push({ system: id, kind: "ship", damaged: isBuiltDamaged(id, number, "ship") }));
    // Overseer (Ruthless): once a turn, another ship at a starport used this turn, hitting it
    if (canUseRuthless(player) && getShipSupply(player) > 0) {
        [...new Set(shipsBuilt)].filter(id => getShipStarports(player).includes(id))
            .forEach(id => options.push({ system: id, kind: "ship", ruthless: true, damaged: isBuiltDamaged(id, number, "ship") }));
    }
    // A campaign Flagship (campaign rulebook p.22): cities and starports as Upgrades and Armor, and
    // 1 ship a turn at it (2 with a Ship Crane)
    if (typeof hasFlagship == "function" && hasFlagship(player)) {
        const system = getFlagshipSystem(player);
        getFlagshipBuildRows(player).filter(row => row.state.ok).forEach(row => ["city", "starport"].filter(kind => hasBuildingLeft(player, kind)).forEach(kind =>
            options.push({ system: system, kind: "flagshipPiece", slot: row.slot, part: row.part, build: kind, damaged: row.state.damaged })));
        const atFlagship = getBoardActions(player).filter(action => action.action == "build" && action.at == "flagship").length;
        if (system != null && atFlagship < getFlagshipShipLimit(player) && getShipSupply(player) > 0) {
            options.push({ system: system, kind: "ship", flagship: true, damaged: isBuiltDamaged(system, number, "ship") });
        }
    }
    // Book of Liberation: Free buildings (campaign/liberation.js)
    if (typeof getFreeBuildOptions == "function") { options.push(...getFreeBuildOptions(player)); }
    return options;
}

function getHumanBuildHtml(player) {
    // The Build window: with a Flagship, its board first, every empty slot (those it can't build in
    // greyed out, with why); then Free starports it controls; then anything else (the user's mock-up)
    const options = getHumanBuildOptions(player).map((option, index) => ({ ...option, index: index }));
    const number = player.number;
    const free = option => option.kind == "ship" && !option.flagship && !option.ruthless && getBuildings(option.system, number, "starport").length == 0 && getBuildings(option.system, freeOwner, "starport").length > 0;
    const head = text => "<div class=\"small text-secondary mt-1\">" + text + "</div>";
    const button = option => option.ruthless
        ? getOptionButton("<b>Ship</b> at " + (getBuildings(option.system, number, "starport").length > 0 ? "your starport" : "the starport") + " at " + getSystemName(option.system) + ruthlessBadge,
            getRuthlessNote(player, option.system, getRuthlessStarportOwner(player, option.system), "starport", "Build another ship here"), "humanBuild(" + option.index + ")", "humanOption" + option.index, option.system)
        : free(option) ? getOptionButton("<b>Ship</b> at the Free starport at " + getSystemName(option.system), "One per starport each turn &middot; you control " + getSystemShortName(option.system) + (option.damaged ? " &middot; damaged: a Rival controls it" : ""), "humanBuild(" + option.index + ")", "humanOption" + option.index, option.system)
        : getOptionButton(
            option.kind == "ship" ? "<b>Ship</b> at " + (getBuildings(option.system, number, "starport").length > 0 ? "your starport" : "the starport") + " at " + getSystemName(option.system)
                : option.cloud ? "<b>City</b> outside the slots at " + getSystemName(option.system) : "<b>" + capitalise(option.kind) + "</b> at " + getSystemName(option.system),
            (option.kind == "ship" ? "One per starport each turn" + (getBuildings(option.system, number, "starport").length > 0 ? "" : " (Empath's Bond)")
                : option.cloud ? "Cloud Cities: costs 1 " + preludeResourceNames[getPlanetResource(option.system)] : isGate(option.system) ? (option.kind == "city" ? "Gate Stations" : "Gate Ports") + ": 1 per gate" : getEmptySlotCount(option.system) + " empty slot" + (getEmptySlotCount(option.system) == 1 ? "" : "s")) + (option.damaged ? " &middot; damaged: a Rival controls it" : ""),
            "humanBuild(" + option.index + ")", "humanOption" + option.index, option.system);
    const grid = items => items.length > 0 ? "<div class=\"d-grid gap-2\">" + items.join("") + "</div>" : "";
    const others = options.filter(option => option.kind != "flagshipPiece" && option.kind != "freeBuilding" && !option.flagship && !free(option)).map(button);
    const frees = options.filter(free).map(button);
    let html = "";
    if (typeof hasFlagship == "function" && hasFlagship(player)) {
        const system = getFlagshipSystem(player);
        const slotRow = row => {
            const picks = options.filter(option => option.kind == "flagshipPiece" && option.slot == row.slot && option.part == row.part);
            const title = "<b>" + row.name + "</b> " + (row.part == "armor" ? "Armor" : "Upgrade");
            return "<div class=\"btn btn-outline-secondary text-start d-flex align-items-center gap-2 flagshipslot" + (system != null ? " " + getSystemBarClass(system) : "") + (row.state.ok ? "" : " opacity-50") + "\" style=\"cursor:default\" id=\"flagshipSlot_" + row.slot + "_" + row.part + "\">"
                + "<div class=\"flex-fill\">" + title + "<small class=\"d-block text-secondary\">" + row.state.why + "</small></div>"
                + picks.map(option => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" id=\"humanOption" + option.index + "\" onclick=\"humanBuild(" + option.index + ")\">" + capitalise(option.build) + "</button>").join("") + "</div>";
        };
        const ship = options.find(option => option.flagship);
        html += "<div class=\"small mb-2\">" + getFlagshipIconHtml() + " Your <b>Flagship</b> is " + (system != null ? "at " + getSystemName(system) : "not on the board") + ". You build cities and starports on its board, not on the map.</div>"
            + head("On your Flagship board") + grid(getFlagshipBuildRows(player).map(slotRow)
                .concat(ship != null ? [getOptionButton("<b>Ship</b> at your Flagship at " + getSystemName(ship.system), (getFlagshipShipLimit(player) == 2 ? "2 a turn (Ship Crane)" : "1 a turn") + (ship.damaged ? " &middot; damaged: a Rival controls it" : ""), "humanBuild(" + ship.index + ")", "humanOption" + ship.index, ship.system)] : []));
    }
    if (frees.length > 0) { html += head("Free starports you control") + grid(frees); }
    if (others.length > 0) { html += (html != "" ? head("On the map") : "") + grid(others); }
    // Why a kind isn't offered: 5 cities and 5 starports each
    const none = [["city", "cities"], ["starport", "starports"]].filter(([kind]) => !hasBuildingLeft(player, kind)).map(([, name]) => name);
    if (html != "" && none.length > 0) { html += "<div class=\"small text-secondary mt-2\" id=\"buildNoneLeft\">You have no " + none.join(" or ") + " left to build.</div>"; }
    // Book of Liberation's Free buildings (campaign/liberation.js)
    if (typeof getFreeBuildHtml == "function") { html += getFreeBuildHtml(player, options.filter(option => option.kind == "freeBuilding")); }
    return html;
}

// Overseer (Ruthless): once a turn, when you tax a city or build a ship at a starport, you may hit the
// building to take that action again with it. Destroying a city Provokes Outrage of its type; a Rival's
// also Ransacks the Court (the user's mock-up, 2026-11-27)

function canUseRuthless(player) {
    return typeof hasLeader == "function" && hasLeader(player, 10) && !player.ruthlessUsed;
}

function getRuthlessBuilding(system, owner, kind) {
    // The building the hit lands on: a fresh one (damaged by it) before a damaged one (destroyed)
    const buildings = getSystem(system).buildings.filter(building => building.owner == owner && building.kind == kind);
    return buildings.find(building => !building.damaged) || buildings[0] || null;
}

function getRuthlessNote(player, system, owner, kind, again) {
    const building = getRuthlessBuilding(system, owner, kind);
    if (building == null) { return ""; }
    const notes = getHarmNotes(player, system, [{ owner: owner, kind: kind }]).replace(/<[^>]+>/g, "");
    if (!building.damaged) { return again + ": hit it, so it's damaged. (Overseer, once a turn)" + (notes ? " " + notes : ""); }
    const types = kind == "city" ? getCityTypes(system).map(resource => preludeResourceNames[resource]).join(" and ") : "";
    const rival = typeof owner == "number" && owner != player.number;
    const noOutrage = rival && runCampaignHook("noCityOutrage", player.number, owner, system) === true;
    return "<span class=\"text-danger\">It's damaged: the hit destroys it.</span> " + again + (kind == "city" ? (noOutrage ? "; you Ransack the Court, with no Outrage (Feudal Law)" : "; you Provoke " + types + " Outrage" + (rival ? " and Ransack the Court" : "")) : "") + ". (Overseer, once a turn)" + (notes ? " " + notes : "");
}

function applyRuthlessHit(player, system, owner, kind) {
    // Damages the building, or destroys it if it's damaged already. Returns what happened
    player.ruthlessUsed = true;
    const building = getRuthlessBuilding(system, owner, kind);
    if (building == null) { return ""; }
    const laws = () => afterHarm(player, system, [{ owner: owner, kind: kind }]).map(line => " " + line).join("");
    if (!building.damaged) { building.damaged = true; syncPanelFromBoard(getPlayer(owner) || player); return "hit: the " + kind + " is damaged" + laws(); }
    const noOutrage = kind == "city" && typeof owner == "number" && owner != player.number && runCampaignHook("noCityOutrage", player.number, owner, system) === true;
    getSystem(system).buildings.splice(getSystem(system).buildings.indexOf(building), 1);
    if (typeof owner == "number") { syncPanelFromBoard(getPlayer(owner)); }
    if (kind != "city") { return "hit: the " + kind + " is destroyed" + laws(); }
    // A city destroyed: Outrage of its type, and a Rival's Ransacks the Court
    (noOutrage ? [] : getCityTypes(system).concat(isPlanet(system) ? [getPlanetResource(system)] : [])).filter((resource, index, all) => all.indexOf(resource) == index).forEach(resource => provokeOutrage(player, resource, "destroyed " + (typeof owner != "number" ? "a Free" : owner != player.number ? "Player " + owner + "'s" : isYou(player) ? "your own" : "their own") + " city"));
    const rival = typeof owner == "number" && owner != player.number ? getPlayer(owner) : null;
    if (rival != null && isMarketKnown() && getRansackOptions(player, rival).length > 0) {
        // The Outrage is in one window with the Ransack, once its card is chosen (#305)
        ruthlessOutrage = takeOutrageNotes();
        queueLeaderWindow(() => showRuthlessRansack(player, rival));
        // Closed without choosing: the Outrage all the same
        queueLeaderWindow(() => { const notes = ruthlessOutrage; ruthlessOutrage = []; if (notes.length > 0) { showOutrage(notes); } });
    }
    return "hit: the city is destroyed, " + (noOutrage ? "you Ransack the Court, with no Outrage (Feudal Law)" : "you Provoke Outrage" + (rival != null ? " and Ransack the Court" : "")) + laws();
}

let ruthlessOutrage = [];

function showRuthlessRansack(player, rival) {
    showLeaderWindow(player, "Ransack the Court", "<p class=\"mb-2\">You destroyed Player " + rival.number + "'s city (Overseer, Ruthless): take a Court card with their agents on it. Their agents there become your Trophies.</p><div class=\"d-grid gap-2\">"
        + getRansackOptions(player, rival).map(entry => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" onclick=\"confirmRuthlessRansack(" + player.number + ", " + entry.number + ", " + rival.number + ")\">" + getCourtCard(entry.number).name + "</button>").join("") + "</div>");
}

function confirmRuthlessRansack(playerNumber, number, rivalNumber) {
    const card = ransackMarketCard(getPlayer(playerNumber), number);
    closeLeaderWindow();
    // That the Court has been ransacked (#302), then what a Vox card does
    const player = getPlayer(playerNumber), ransack = lastRansack, outrages = ruthlessOutrage;
    ruthlessOutrage = [];
    queueLeaderWindow(() => showRansacked(player, rivalNumber, ransack, outrages));
    if (card != null && card.type == "vox") { queueLeaderWindow(() => showVoxForPlayer(player, card)); }
}

function getHumanRepairOptions(player) {
    const number = player.number;
    const ships = getSystemIds().filter(id => getShips(id, number).damaged > 0).map(id => ({ system: id, kind: "ship" }));
    const buildings = getBoardBuildings(number).filter(building => building.damaged).map(building => ({ system: building.system, kind: building.kind }));
    // Its Flagship's damaged Upgrades and Armor, and damaged Free buildings it controls (campaign)
    const flagship = typeof hasFlagship == "function" && hasFlagship(player) ? getFlagshipDamagedPieces(player).map(piece => ({ system: getFlagshipSystem(player), kind: "flagshipPiece", slot: piece.slot, part: piece.part, build: piece.kind, name: piece.name })) : [];
    const free = getFreeRepairOptions(number).map(item => ({ system: item.system, kind: "free", building: item.kind }));
    return ships.concat(buildings.filter((item, index) => buildings.findIndex(other => other.system == item.system && other.kind == item.kind) == index))
        .concat(flagship, free, getImperialRepairSystems(number).map(id => ({ system: id, kind: "imperial" })))
        // Blight you control, in a campaign (campaign/blightcards.js)
        .concat((runCampaignHook("blightRepairSystems", player) || []).map(id => ({ system: id, kind: "blight" })))
        // And its Banners and Bunkers (campaign/hegemon.js)
        .concat(runCampaignHook("tokensToRepair", player) || []);
}

function getHumanTaxOptions(player) {
    // Each city once a turn, unless Warlord's Cruelty lets you tax them again (Leaders & Lore review)
    const again = typeof canTaxCityAgain == "function" && canTaxCityAgain(player);
    const taxed = again ? [] : getBoardActions(player).filter(action => action.action == "tax").map(action => action.system + ":" + action.owner);
    // A gate city once for each of its types: tax it for any one of them (Gate Stations)
    const unique = (city, index, cities) => cities.findIndex(other => other.system == city.system && other.owner == city.owner && other.resource == city.resource) == index;
    // The Open Economy: some cities may be taxed again (campaign/monopolies.js)
    const options = getTaxableCities(player.number).filter(city => !taxed.includes(city.system + ":" + city.owner) || canTaxAgain(player, city)).filter(unique);
    // Overseer (Ruthless): once a turn, a city taxed this turn again, hitting it
    if (canUseRuthless(player) && taxed.length > 0) {
        getTaxableCities(player.number).filter(city => !city.slot && !(city.owner == freeOwner && typeof cannotHarmFree == "function" && cannotHarmFree(player)) && (city.owner == player.number || !isPeaceBlocked(city.system, player.number)) && taxed.includes(city.system + ":" + city.owner)).filter(unique)
            .forEach(city => options.push({ ...city, ruthless: true }));
    }
    return runCampaignHook("taxOptions", player, options) || options;
}

// The windows

function openHumanBoardAction(type) {
    returnToTurnWindow = true;
    closeTurnWindow(() => showHumanBoardAction(type));
}

function showHumanBoardAction(type) {
    const player = getTurnPlayer();
    if (player == null) { return; }
    const header = document.querySelector("#boardActionModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("boardActionTitle").innerHTML = humanBoardActionNames[type];
    if (type == "move") {
        const from = getSystemsWithShips(player.number)[0];
        humanMove = { from: null, to: null, fresh: 0, damaged: 0, impFresh: 0, impDamaged: 0, route: null, routes: [], drops: {}, choosing: false };
        if (from != null) { chooseMoveFrom(from, false); }
        renderHumanMove();
    } else {
        renderHumanOptions(type);
    }
    bootstrap.Modal.getOrCreateInstance(document.getElementById("boardActionModal")).show();
}

function closeHumanBoardAction() {
    bootstrap.Modal.getOrCreateInstance(document.getElementById("boardActionModal")).hide();
}

function getOptionButton(main, sub, onclick, id, system = null) {
    // system: its colour bar (board.js getSystemBarClass)
    return "<button type=\"button\" class=\"btn btn-outline-secondary text-start" + (system != null ? " " + getSystemBarClass(system) : "") + "\"" + (id ? " id=\"" + id + "\"" : "") + " onclick=\"" + onclick + "\">" + main + "<small class=\"d-block text-secondary\">" + sub + "</small></button>";
}

const ruthlessBadge = " <span class=\"badge rounded-pill text-bg-dark ms-1\">Ruthless</span>";

function getRuthlessStarportOwner(player, system) {
    // Its own starport there, or the one Empath's Bond lets it use
    return getBuildings(system, player.number, "starport").length > 0 ? player.number : (getBuildings(system, null, "starport")[0] || {}).owner;
}

function renderHumanOptions(type) {
    const player = getTurnPlayer();
    const body = document.getElementById("boardActionBody");
    let options = [];
    if (type == "build") {
        // Its own layout: the Flagship board and Free starports in sections (campaign)
        const html = getHumanBuildHtml(player);
        body.innerHTML = tagPlayerNames(html != "" ? html : "<p class=\"text-muted mb-0\">Nothing you can build now: no empty slot where you have a piece, and no starport with ships left to build.</p>");
        return;
    } else if (type == "repair") {
        options = getHumanRepairOptions(player).map((option, index) => getOptionButton(
            option.kind == "blight" ? "A damaged <b>Blight</b> <i class=\"bi bi-virus\"></i> at " + getSystemName(option.system)
                : option.kind == "flagshipPiece" ? "A damaged <b>" + option.name + "</b> " + (option.part == "armor" ? "Armor" : "Upgrade") + " on your Flagship"
                : option.kind == "token" ? "Your damaged <b>" + capitalise(option.token) + "</b> at " + getSystemName(option.system)
                : option.kind == "free" ? "A damaged <b>Free " + option.building + "</b> at " + getSystemName(option.system)
                : "A damaged " + (option.kind == "imperial" ? "Imperial ship" : option.kind) + " at " + getSystemName(option.system),
            option.kind == "imperial" ? "Turn it fresh side up: you're a Regent with pieces here" : option.kind == "flagshipPiece" ? "Turn it fresh side up: your Flagship board"
                : option.kind == "free" || option.kind == "blight" ? "Turn it fresh side up: you control " + getSystemShortName(option.system) : "Turn it fresh side up", "humanRepair(" + index + ")", "humanOption" + index, option.system));
    } else if (type == "tax") {
        options = getHumanTaxOptions(player).map((option, index) => {
            const mine = option.owner == player.number;
            const free = option.owner == freeOwner;
            // Anarchist (Inspiring): an empty slot where its ships are
            if (option.slot) { return getOptionButton("An empty <b>" + preludeResourceNames[option.resource] + "</b> slot at " + getSystemName(option.system), "Gain 1 " + preludeResourceNames[option.resource] + " (Anarchist, Inspiring)", "humanTax(" + index + ")", "humanOption" + index, option.system); }
            // Overseer (Ruthless): taxed again, hitting it
            if (option.ruthless) {
                return getOptionButton((mine ? "Your " : free ? "A Free " : "Player " + option.owner + "'s ") + "<b>" + preludeResourceNames[option.resource] + "</b> city at " + getSystemName(option.system) + ruthlessBadge,
                    getRuthlessNote(player, option.system, option.owner, "city", "Tax it again, gaining 1 " + preludeResourceNames[option.resource] + (mine || free ? "" : " and capturing an agent")), "humanTax(" + index + ")", "humanOption" + index, option.system);
            }
            // A Free city: no agent to capture (#85)
            // A Lord's Fief (campaign/fiefs.js): taxed ignoring control, capturing from a Vassal
            const lordBadge = option.lord != null ? "<span class=\"badge rounded-pill text-bg-dark ms-1\">Lord of Cluster " + option.lord + "</span>" : "";
            const where = option.lord != null ? (free || mine ? " (Feudal Law: any city in your Fief)" : ". You're Lord of Cluster " + option.lord + "; Player " + option.owner + " is your Vassal (Feudal Law)")
                : free ? " (you control " + getSystemShortName(option.system) + ")" : " (you control " + getSystemShortName(option.system) + ")";
            return getOptionButton((mine ? "Your " : free ? "A Free " : "Player " + option.owner + "'s ") + (option.gate ? "gate city at " + getSystemName(option.system) + ", for <b>" + preludeResourceNames[option.resource] + "</b>" : "<b>" + preludeResourceNames[option.resource] + "</b> city at " + getSystemName(option.system)) + lordBadge,
                (option.fromOwner ? "Take 1 " + preludeResourceNames[option.resource] + " <b>from Player " + option.owner + "'s board</b> (Tax Collectors)" : getResourceSupply(option.resource) > 0 ? "Gain 1 " + preludeResourceNames[option.resource] : "No " + preludeResourceNames[option.resource] + " left to gain") + (mine && option.lord == null ? "" : option.controlArray ? " (Control Array: your Flagship is in " + getSystemShortName(getFlagshipSystem(player)) + ", no Captive)" : option.imperialAuthority ? " (Imperial Authority: the Empire controls it, no Captive)" : free ? where : option.noCapture ? " (Empath's Bond: no Captive)" : mine ? where : " and capture 1 of their agents" + where), "humanTax(" + index + ")", "humanOption" + index, option.system);
        });
    }
    body.innerHTML = options.length > 0 ? "<div class=\"d-grid gap-2\">" + options.join("") + "</div>"
        : "<p class=\"text-muted mb-0\">Nothing you can " + (type == "repair" ? "repair" : "tax") + " now.</p>";
    // A campaign: Rival Regents' cities in systems you control, which the Truce Law protects (#266)
    if (type == "tax" && campaignMode) {
        const truce = getSystemIds().filter(id => getControllerFor(id, player.number) == player.number).flatMap(id => getBuildings(id, null, "city")
            .filter(city => typeof city.owner == "number" && city.owner != player.number && !canHarmIn(id, player.number, city.owner)).map(city => "Player " + city.owner + "'s city at " + getSystemName(id)));
        if (truce.length > 0) { body.innerHTML += "<p class=\"small text-secondary mt-2 mb-0\">Not " + truce.join(", ") + ": the Truce Law protects a Rival Regent where there are Imperial ships.</p>"; }
    }
    body.innerHTML = tagPlayerNames(body.innerHTML);
}

function humanBuild(index) {
    const player = getTurnPlayer();
    const option = getHumanBuildOptions(player)[index];
    if (option == null) { return; }
    // On its Flagship board (campaign/flagships.js)
    if (option.kind == "flagshipPiece") {
        buildOnFlagship(player, option.slot, option.part, option.build, option.damaged);
        const name = flagshipSlots.find(slot => slot.key == option.slot).name + " " + (option.part == "armor" ? "Armor" : "Upgrade");
        recordBoardAction(player, { action: "build", system: option.system, kind: "flagshipPiece", slot: option.slot, part: option.part, build: option.build,
            text: "A " + (option.damaged ? "damaged " : "") + option.build + " as your " + name });
        closeHumanBoardAction();
        return;
    }
    // Book of Liberation (campaign/liberation.js)
    if (option.kind == "freeBuilding") {
        const cleared = buildFreeBuilding(player, option.system, option.building, option.damaged);
        if (cleared == null) { return; }
        recordBoardAction(player, { action: "build", system: option.system, kind: "freeBuilding", building: option.building, damaged: option.damaged, cleared: cleared,
            text: "A " + (option.damaged ? "damaged " : "") + "Free " + option.building + " at " + getSystemName(option.system) + (cleared.resource != null ? ": your " + preludeResourceNames[cleared.resource] + " Outrage is cleared" : "") });
        closeHumanBoardAction();
        return;
    }
    // Overseer (Ruthless): hit the starport, then the ship (no Undo)
    const hit = option.ruthless ? applyRuthlessHit(player, option.system, getRuthlessStarportOwner(player, option.system), "starport") : "";
    if (option.kind == "ship") { addShips(option.system, player.number, 1, option.damaged); }
    else if (!placeBuilding(option.system, player.number, option.kind, option.damaged, option.cloud === true)) { return; }
    // Cloud Cities: 1 resource of the planet's type
    if (option.cloud) { const resource = getPlanetResource(option.system); setPlayerResource(player, resource, player[resource + "Value"] - 1); }
    // Where the ship was built: its Flagship (its own limit) or a starport, a Free one too
    const at = option.flagship ? "flagship" : undefined;
    const where = option.flagship ? "your Flagship at " : getBuildings(option.system, player.number, "starport").length == 0 && getBuildings(option.system, freeOwner, "starport").length > 0 && option.kind == "ship" ? "the Free starport at " : "";
    recordBoardAction(player, { action: "build", system: option.system, kind: option.kind, damaged: option.damaged, cloud: option.cloud === true, at: at, undo: option.ruthless ? false : undefined,
        text: "A " + (option.damaged ? "damaged " : "") + option.kind + " at " + where + getSystemName(option.system) + (option.ruthless ? " (Ruthless, " + hit + ")" : "") });
    closeHumanBoardAction();
}

function getRepairText(option) {
    if (option.kind == "imperial") { return "An Imperial ship at " + getSystemName(option.system); }
    if (option.kind == "flagshipPiece") { return "Your " + option.name + " " + (option.part == "armor" ? "Armor" : "Upgrade") + " (" + option.build + ")"; }
    if (option.kind == "free") { return "A Free " + option.building + " at " + getSystemName(option.system); }
    if (option.kind == "blight") { return "Blight at " + getSystemName(option.system); }
    if (option.kind == "token") { return "Your " + capitalise(option.token) + " at " + getSystemName(option.system); }
    return "A " + option.kind + " at " + getSystemName(option.system);
}

function humanRepair(index) {
    const player = getTurnPlayer();
    const option = getHumanRepairOptions(player)[index];
    if (option == null) { return; }
    if (option.kind == "ship") { removeShips(option.system, player.number, 1, true); addShips(option.system, player.number, 1); }
    else if (option.kind == "imperial") { repairImperial(option.system); }
    else if (option.kind == "blight") { repairBlight(option.system); }
    else if (option.kind == "token") { runCampaignHook("repairToken", option.system, player.number, option.token, false); }
    // Its Flagship's Upgrades and Armor, and Free buildings it controls (campaign rulebook pp.15, 22)
    else if (option.kind == "flagshipPiece") { repairFlagshipPiece(player, option.slot, option.part); }
    else if (option.kind == "free") { repairFreeBuilding(option.system, option.building); }
    else { setBuildingDamaged(option.system, player.number, option.kind, false); }
    recordBoardAction(player, { action: "repair", system: option.system, kind: option.kind, slot: option.slot, part: option.part, building: option.building, token: option.token, text: getRepairText(option) });
    closeHumanBoardAction();
}

function humanTax(index) {
    const player = getTurnPlayer();
    const option = getHumanTaxOptions(player)[index];
    if (option == null) { return; }
    const free = option.owner == freeOwner;
    const captured = option.owner != player.number && !option.noCapture && !free;
    // None left in the supply: only the Captive (#210)
    // Or from the city owner's board (a campaign's Tax Collectors)
    const gained = option.fromOwner === true || getResourceSupply(option.resource) > 0;
    if (option.fromOwner) { const owner = getPlayer(option.owner); setPlayerResource(owner, option.resource, owner[option.resource + "Value"] - 1); }
    if (gained) { setPlayerResource(player, option.resource, player[option.resource + "Value"] + 1); }
    if (captured) { setPlayerResource(player, "captives", (player.captivesValue || 0) + 1); noteTaxedAgent(option.owner, 1); }
    // A Leader's extra resource for a Copy or Pivot Tax, and Shaper (Mythic) may change the planet (leaderrules.js)
    applyLeaderTaxBonus(player);
    offerMythic(player, option.system);
    // Overseer (Ruthless): the city takes the hit (no Undo)
    const hit = option.ruthless ? applyRuthlessHit(player, option.system, option.owner, "city") : "";
    recordBoardAction(player, { action: "tax", system: option.system, owner: option.owner, resource: option.resource, gained: gained, fromOwner: option.fromOwner, captured: captured, undo: option.ruthless ? false : undefined,
        text: (captured ? "Player " + option.owner + "'s " : free ? "a Free " : "Your ") + preludeResourceNames[option.resource].toLowerCase() + " city at " + getSystemName(option.system) + ": " + (gained ? "1 " + preludeResourceNames[option.resource] + (option.fromOwner ? " from their board" : "") : "no " + preludeResourceNames[option.resource] + " left") + (captured ? " and 1 Captive" : "") + (option.ruthless ? " (Ruthless, " + hit + ")" : "") });
    closeHumanBoardAction();
}

// A Move: where from, where to, how many, and any left on the way

function hasFlagshipAt(id, playerNumber) {
    // Its campaign Flagship is in this system (#85 stage 7d)
    return (getSystem(id).flagships || []).some(flagship => flagship.owner == playerNumber);
}

// Blight you control moves too, with a campaign card that lets it (campaign/blightcards.js): with your
// ships or on its own, one system at a time, as it can't Catapult

function getBlightMoveSources(player) {
    return runCampaignHook("blightMoveSources", player) || [];
}

function getMoveBlightThere() {
    // { fresh, damaged } where the Move is from, or null. Only with your own ships' Move
    return humanMove != null && humanMove.from != null && humanMove.owner == null && !humanMove.slipstream && !humanMove.seeker && getBlightMoveSources(getTurnPlayer()).includes(humanMove.from) ? getBlight(humanMove.from) : null;
}

function isMovingBlight() {
    return humanMove != null && (humanMove.blightFresh || 0) + (humanMove.blightDamaged || 0) > 0;
}

function canMoveBlightTo(from, to) {
    return areAdjacent(from, to) && getSystem(to).blight != null;
}

function stepMoveBlight(field, change) {
    const there = getMoveBlightThere();
    if (there == null || (humanMove.to != null && !canMoveBlightTo(humanMove.from, humanMove.to))) { return; }
    humanMove[field] = Math.min(Math.max((humanMove[field] || 0) + change, 0), there[field == "blightFresh" ? "fresh" : "damaged"]);
    renderHumanMove();
}

function getMoveRoutes(from, to, playerNumber, movingFresh = null, withImperial = false) {
    // The shortest routes, through gates its ships can keep going through (a Catapult): those no
    // one else controls once the moving ships are there (#184). withImperial: Imperial ships go
    // too, so a Rival Regent's gate doesn't stop them (#238)
    if (areAdjacent(from, to)) { return [[from, to]]; }
    const routes = [];
    let paths = [[from]];
    const seen = new Set([from]);
    while (paths.length > 0 && routes.length == 0) {
        const next = [];
        const reachedNow = new Set();
        paths.forEach(path => {
            const at = path[path.length - 1];
            // Only the start, or a gate no one else controls, leads on
            // Control is checked before the ships move in (rulebook p.13)
            if (at != from && !(isGate(at) && !isCatapultStop(at, playerNumber, withImperial))) { return; }
            getAdjacent(at).filter(id => !seen.has(id)).forEach(id => {
                if (id == to) { routes.push(path.concat(id)); return; }
                next.push(path.concat(id));
                reachedNow.add(id);
            });
        });
        reachedNow.forEach(id => seen.add(id));
        paths = next;
    }
    return routes.slice(0, 6);
}

function getMoveOwner() {
    // Whose ships are moving: its own, or the Judge's with the Judge's Chosen (campaign/cfates.js)
    return humanMove != null && humanMove.owner != null ? humanMove.owner : getTurnPlayer().number;
}

function chooseMoveFrom(from, render = true, owner = null) {
    humanMove.owner = owner;
    humanMove.from = from;
    humanMove.to = null;
    // None to start with: the player sets how many, so they don't move them all by mistake (the user,
    // 2026-11-27). The steppers stop at what's there, and at a Leader's limit (Rebel, Disorganized)
    humanMove.fresh = 0;
    humanMove.damaged = 0;
    // Imperial ships going with them (#238)
    humanMove.impFresh = 0;
    humanMove.impDamaged = 0;
    humanMove.blightFresh = 0;
    humanMove.blightDamaged = 0;
    // Its Flagship there moves too, unless untoggled (#85 stage 7d). Not with someone else's ships
    humanMove.flagship = owner == null && hasFlagshipAt(from, getTurnPlayer().number);
    humanMove.routes = [];
    humanMove.route = null;
    humanMove.drops = {};
    humanMove.choosing = false;
    if (render) { renderHumanMove(); }
}

function isMovingImperial() {
    // Imperial ships going with its ships (#238)
    return humanMove != null && (humanMove.impFresh || 0) + (humanMove.impDamaged || 0) > 0;
}

function chooseMoveTo(to) {
    const player = { number: getMoveOwner() };
    const imperial = isMovingImperial();
    humanMove.to = to;
    if (isMovingBlight() && !canMoveBlightTo(humanMove.from, to)) { humanMove.blightFresh = 0; humanMove.blightDamaged = 0; }
    humanMove.routes = getMoveRoutes(humanMove.from, to, player.number, humanMove.fresh, imperial);
    // Sprinter Drives: one more step for its own fresh ships only, so no damaged or Imperial ones that far
    const once = getMoveDestinations(humanMove.from, player.number, humanMove.fresh, true, imperial);
    if (isSprinterStep(humanMove.from, to, player.number, humanMove.fresh, imperial)) {
        humanMove.damaged = 0;
        humanMove.impFresh = 0;
        humanMove.impDamaged = 0;
        const via = getAdjacent(to).find(id => once.includes(id));
        if (humanMove.routes.length == 0 && via != null) { humanMove.routes = getMoveRoutes(humanMove.from, via, player.number, humanMove.fresh, imperial).map(route => route.concat(to)); }
    }
    humanMove.route = humanMove.routes[0] || [humanMove.from, to];
    humanMove.drops = {};
    humanMove.choosing = false;
    renderHumanMove();
}

function isSprinterStep(from, to, playerNumber, fresh, withImperial = false) {
    // Sprinter Drives: only reached with the fresh ships' one more step (damaged ships move once)
    return !getMoveDestinations(from, playerNumber, fresh, true, withImperial).includes(to);
}

function chooseMoveRoute(index) {
    humanMove.route = humanMove.routes[index];
    humanMove.drops = {};
    humanMove.choosing = false;
    renderHumanMove();
}

function toggleMoveRoutes() {
    humanMove.choosing = !humanMove.choosing;
    renderHumanMove();
}

// Ships left on the way: its own and Imperial ones, fresh and damaged said apart (#238)
const moveFields = ["fresh", "damaged", "impFresh", "impDamaged"];

function getMoveDrop(id) {
    return { fresh: 0, damaged: 0, impFresh: 0, impDamaged: 0, ...(humanMove.drops[id] || {}) };
}

function getMoveDropped() {
    // Its own ships left on the way
    return Object.keys(humanMove.drops).reduce((total, id) => total + getMoveDrop(id).fresh + getMoveDrop(id).damaged, 0);
}

function getMoveStops() {
    // The systems on the way, in order
    return humanMove.route != null ? humanMove.route.slice(1, -1) : [];
}

function getMoveLeftAfter() {
    // What carries on after each stop: [{ id, entering, left }], entering before any are left there
    let left = { fresh: humanMove.fresh, damaged: humanMove.damaged, impFresh: humanMove.impFresh || 0, impDamaged: humanMove.impDamaged || 0 };
    return getMoveStops().map(id => {
        const entering = { ...left };
        const drop = getMoveDrop(id);
        left = Object.fromEntries(moveFields.map(field => [field, left[field] - drop[field]]));
        return { id: id, entering: entering, left: { ...left } };
    });
}

function areMoveDropsValid() {
    // Never more left than are moving, at least 1 of its own ships arrives, and no more Imperial
    // ships carry on than its own ships with them (the Movement Law)
    // Imperial Officers ignores the Movement Law: Imperial ships can carry on alone
    const officers = hasImperialOfficers(getTurnPlayer().number);
    const steps = getMoveLeftAfter();
    if (steps.some(step => moveFields.some(field => step.left[field] < 0) || (!officers && step.left.impFresh + step.left.impDamaged > step.left.fresh + step.left.damaged))) { return false; }
    if (steps.length == 0) { return true; }
    const last = steps[steps.length - 1].left;
    const dropped = steps.some(step => moveFields.some(field => getMoveDrop(step.id)[field] > 0));
    return !dropped || last.fresh + last.damaged + (officers ? last.impFresh + last.impDamaged : 0) > 0;
}

function getMoveImperialProblem(number) {
    // A Rival Regent's gate stops its ships unless Imperial ships go into it with them (#238)
    const step = getMoveLeftAfter().find(step => isGate(step.id) && step.entering.impFresh + step.entering.impDamaged == 0
        && isCatapultStop(step.id, number) && !isCatapultStop(step.id, number, true));
    return step == null ? null : "Keep at least 1 Imperial ship with them into " + getSystemName(step.id) + ": a Rival Regent controls it";
}

function fixMoveDrops() {
    // Fewer moving: take ships off the last stops until it adds up
    const stops = getMoveStops();
    Object.keys(humanMove.drops).filter(id => !stops.includes(id)).forEach(id => delete humanMove.drops[id]);
    while (!areMoveDropsValid()) {
        const id = stops.slice().reverse().find(stop => moveFields.some(field => getMoveDrop(stop)[field] > 0));
        if (id == null) { break; }
        const drop = getMoveDrop(id);
        const field = moveFields.slice().reverse().find(name => drop[name] > 0);
        drop[field]--;
        humanMove.drops[id] = drop;
    }
}

function stepMoveShips(field, change) {
    // Its own ships or the Judge's (Judge's Chosen), never Imperial ones with the Judge's
    const number = getMoveOwner();
    const imperialField = field == "impFresh" || field == "impDamaged";
    const ships = imperialField ? getImperial(humanMove.from) : getShips(humanMove.from, number);
    const have = imperialField ? (humanMove.owner == null && canTakeImperial(humanMove.from, number) ? ships[field == "impFresh" ? "fresh" : "damaged"] : 0) : ships[field];
    humanMove[field] = Math.min(Math.max((humanMove[field] || 0) + change, 0), have);
    if (!imperialField) {
        // Slipstream Drive: ships, so not the Flagship
        if (humanMove.slipstream && humanMove.fresh + humanMove.damaged > 0) { humanMove.flagship = false; }
        // Rebel (Disorganized): no more than 2 ships at a time
        const most = getLeaderMoveLimit(getTurnPlayer());
        if (humanMove.fresh + humanMove.damaged > most) { humanMove[field] -= humanMove.fresh + humanMove.damaged - most; }
    }
    // The Movement Law: 1 Imperial ship for each of its own ships moving with them (#238), unless it
    // holds Imperial Officers
    const own = hasImperialOfficers(number) ? Infinity : humanMove.fresh + humanMove.damaged;
    while (humanMove.impFresh + humanMove.impDamaged > own) {
        const less = imperialField && humanMove[field] > 0 ? field : (humanMove.impDamaged > 0 ? "impDamaged" : "impFresh");
        humanMove[less]--;
    }
    // Fewer fresh ships may not take control of a gate on the way, and Imperial ships let them
    // through a Rival Regent's gate, so check where it can go (#184, #238)
    if (humanMove.to != null) {
        const imperial = isMovingImperial();
        if (!getMoveDestinations(humanMove.from, number, humanMove.fresh, false, imperial).includes(humanMove.to)) { humanMove.to = null; humanMove.route = null; humanMove.routes = []; humanMove.drops = {}; }
        else {
            const routes = getMoveRoutes(humanMove.from, humanMove.to, number, humanMove.fresh, imperial);
            if (routes.length > 0) {
                humanMove.routes = routes;
                const same = routes.find(route => humanMove.route != null && route.join() == humanMove.route.join());
                if (same != null) { humanMove.route = same; } else { humanMove.route = routes[0]; humanMove.drops = {}; }
            }
        }
        // Sprinter Drives: damaged ships only move once, so none on the extra step, nor Imperial ships
        if (humanMove.to != null && isSprinterStep(humanMove.from, humanMove.to, number, humanMove.fresh, imperial)) { humanMove.damaged = 0; humanMove.impFresh = 0; humanMove.impDamaged = 0; }
    }
    fixMoveDrops();
    renderHumanMove();
}

function stepMoveDrop(id, change, field = "fresh") {
    // field: fresh or damaged, its own or Imperial (impFresh, impDamaged)
    const before = humanMove.drops[id];
    const drop = getMoveDrop(id);
    drop[field] = Math.max(drop[field] + change, 0);
    humanMove.drops[id] = drop;
    if (change > 0 && !areMoveDropsValid()) {
        if (before == null) { delete humanMove.drops[id]; } else { humanMove.drops[id] = before; }
        return;
    }
    renderHumanMove();
}

function getMoveStepper(value, onminus, onplus) {
    return "<span class=\"favorstep\"><button type=\"button\" onclick=\"" + onminus + "\" aria-label=\"Fewer\"><i class=\"bi bi-dash\"></i></button><b>" + value + "</b>"
        + "<button type=\"button\" onclick=\"" + onplus + "\" aria-label=\"More\"><i class=\"bi bi-plus\"></i></button></span>";
}

function getMoveChipRows(ids, chip) {
    // A line for each cluster, in map order: Gate, Arrow, Crescent, Hexagon (the user, 2026-11-27)
    const rows = [];
    sortSystemsInMapOrder(ids).forEach(id => {
        const last = rows[rows.length - 1];
        if (last != null && last.cluster == getCluster(id)) { last.ids.push(id); } else { rows.push({ cluster: getCluster(id), ids: [id] }); }
    });
    // Each in its column, with a gap where one isn't listed (the Twisted Passage on its own)
    const cells = row => row.cluster == 0 ? row.ids.map(chip).join("")
        : [row.cluster + "g"].concat(planetLetters.map(letter => row.cluster + letter)).map(id => row.ids.includes(id) ? chip(id) : "<span class=\"movechipgap\"></span>").join("");
    return "<div class=\"mb-2\">" + rows.map(row => "<div class=\"d-flex gap-1 mb-1 movechiprow\">" + cells(row) + "</div>").join("") + "</div>";
}

function getMoveChip(id, sub, active, onclick) {
    return "<button type=\"button\" class=\"btn btn-sm " + (active ? "btn-secondary" : "btn-outline-secondary") + " text-start movechip " + getSystemBarClass(id) + "\" style=\"min-width:96px\" id=\"moveChip_" + id + "\" onclick=\"" + onclick + "\">"
        + getSystemShortName(id) + "<small class=\"d-block opacity-75\">" + sub + "</small></button>";
}

function getMoveSystemNote(id, playerNumber) {
    // Its type, and anyone else's pieces there
    // The Twisted Passage: where ships go from it (campaign/gatewraith.js)
    const kind = id == twistedPassageId ? "out to " + getTwistedPassageSymbol() + " planets" : isGate(id) ? "gate" : preludeResourceNames[getPlanetResource(id)];
    const others = players.filter(other => other.number != playerNumber && hasLoyalPiece(id, other.number)).map(other => "Player " + other.number);
    return kind + (others.length > 0 ? " &middot; " + others.join(", ") : "");
}

function getMoveShipsText(fresh, damaged, imperial, split) {
    // e.g. "2 ships", "1 fresh ship and 1 damaged Imperial ship"
    const noun = count => (imperial ? "Imperial ship" : "ship") + (count == 1 ? "" : "s");
    if (!split) { return fresh + damaged > 0 ? (fresh + damaged) + " " + noun(fresh + damaged) : ""; }
    return [[fresh, "fresh"], [damaged, "damaged"]].filter(([count]) => count > 0).map(([count, word]) => count + " " + word + " " + noun(count)).join(" and ");
}

function getMoveText() {
    const total = humanMove.fresh + humanMove.damaged;
    const imperial = (humanMove.impFresh || 0) + (humanMove.impDamaged || 0);
    // Fresh and damaged said apart only when damaged ships are moving
    const split = humanMove.damaged + (humanMove.impDamaged || 0) > 0;
    const drops = getMoveStops().map(id => ({ id: id, drop: getMoveDrop(id) })).filter(({ drop }) => moveFields.some(field => drop[field] > 0));
    // Imperial Officers can move Imperial ships on their own
    const blight = (humanMove.blightFresh || 0) + (humanMove.blightDamaged || 0);
    const own = total > 0 || (!humanMove.flagship && imperial + blight == 0);
    // The Judge's ships with the Judge's Chosen (campaign/cfates.js)
    return "Move " + (humanMove.owner != null ? "Player " + humanMove.owner + "'s " : "") + (humanMove.flagship ? "the Flagship" + (total + imperial > 0 ? " and " : "") : "") + (own ? total + " ship" + (total == 1 ? "" : "s") : "")
        + (imperial > 0 ? (own ? " and " : "") + imperial + " Imperial ship" + (imperial == 1 ? "" : "s") : "")
        + (blight > 0 ? (own || imperial > 0 || humanMove.flagship ? " and " : "") + blight + " Blight" : "") + " " + getSystemName(humanMove.from) + " &rarr; " + getSystemName(humanMove.to)
        + (drops.length > 0 ? ", leaving " + drops.map(({ id, drop }) => [getMoveShipsText(drop.fresh, drop.damaged, false, split), getMoveShipsText(drop.impFresh, drop.impDamaged, true, split)].filter(text => text != "").join(" and ") + " at " + getSystemName(id)).join(", ") : "")
        + (humanMove.breakGate ? " and break it" : "");
}

function getMoveGrid(rows, damagedColumn, heading = false) {
    // Its own ships and Imperial ones in rows, fresh and damaged in columns (#238). rows:
    // [{ label, imperial, fresh, damaged }], each cell some html
    const head = heading ? "<div class=\"movegrid movegridhead" + (damagedColumn ? "" : " nodamaged") + "\"><span></span><span>Fresh</span>" + (damagedColumn ? "<span>Damaged</span>" : "") + "</div>" : "";
    return head + rows.map(row => "<div class=\"movegrid" + (row.imperial ? " imperialbar" : "") + (damagedColumn ? "" : " nodamaged") + "\"><span class=\"movegridlabel\">" + row.label + "</span>"
        + "<span>" + row.fresh + "</span>" + (damagedColumn ? "<span>" + row.damaged + "</span>" : "") + "</div>").join("");
}

function renderHumanMove() {
    const player = getTurnPlayer();
    const number = player.number;
    const body = document.getElementById("boardActionBody");
    // Systems with its ships, and its Flagship's (#85 stage 7d)
    const flagshipSystem = typeof getFlagshipSystem == "function" && player.flagship != null ? getFlagshipSystem(player) : null;
    // Slipstream Drive: from its Flagship only (campaign/flagships.js)
    // Imperial Officers: any system with Imperial ships too (#238)
    const imperialSources = !humanMove.slipstream && hasImperialOfficers(number) ? getSystemIds().filter(id => getSystem(id).imperial != null && hasImperialShips(id)) : [];
    const blightSources = !humanMove.slipstream && !humanMove.seeker ? getBlightMoveSources(player) : [];
    const sources = humanMove.slipstream ? [flagshipSystem] : sortSystemsInMapOrder([...new Set(getSystemsWithShips(number).concat(flagshipSystem != null ? [flagshipSystem] : [], imperialSources, blightSources))]);
    // The Judge's ships, with the Judge's Chosen (campaign/cfates.js)
    const chosen = !humanMove.slipstream && !humanMove.seeker && typeof getChosenMoveSources == "function" ? getChosenMoveSources(player) : null;
    if (sources.length == 0 && (chosen == null || chosen.ids.length == 0)) {
        body.innerHTML = "<p class=\"text-muted mb-0\">You have no ships on the map to move.</p>";
        return;
    }
    // From: its systems in map order, in a plain row (the user, 2026-11-27)
    let html = "<div class=\"small text-secondary mb-1\">From</div><div class=\"d-flex flex-wrap gap-1 mb-2\">"
        + sources.map(id => {
            const ships = getShips(id, number);
            const starport = getBuildings(id, number, "starport").length > 0;
            const imperial = imperialSources.includes(id) ? getImperial(id).fresh + getImperial(id).damaged : 0;
            const own = ships.fresh + ships.damaged;
            const blight = blightSources.includes(id) ? getBlight(id).fresh + getBlight(id).damaged : 0;
            const sub = (own > 0 || imperial + blight == 0 ? own + " ship" + (own == 1 ? "" : "s") : "") + (imperial > 0 ? (own > 0 ? ", " : "") + imperial + " Imperial" : "") + (blight > 0 ? (own + imperial > 0 ? ", " : "") + blight + " Blight" : "") + (starport ? ", starport" : "");
            return getMoveChip(id, sub, id == humanMove.from && humanMove.owner == null, "chooseMoveFrom('" + id + "')");
        }).join("") + "</div>";
    if (chosen != null && chosen.ids.length > 0) {
        html += "<div class=\"small text-secondary mb-1\">Or Player " + chosen.owner + "'s ships <span class=\"text-body\">(Judge's Chosen: they don't count for your control)</span></div><div class=\"d-flex flex-wrap gap-1 mb-2\">"
            + chosen.ids.map(id => {
                const ships = getShips(id, chosen.owner);
                const active = id == humanMove.from && humanMove.owner == chosen.owner;
                return "<button type=\"button\" class=\"btn btn-sm " + (active ? "btn-secondary" : "btn-outline-secondary") + " text-start movechip " + getSystemBarClass(id) + "\" style=\"min-width:96px\" id=\"moveChipJudge_" + id + "\" onclick=\"chooseMoveFrom('" + id + "', true, " + chosen.owner + ")\">"
                    + getSystemShortName(id) + "<small class=\"d-block opacity-75\">" + (ships.fresh + ships.damaged) + " of Player " + chosen.owner + "'s</small></button>";
            }).join("") + "</div>";
    }
    if (humanMove.from != null) {
        // Whose ships: the Judge's with the Judge's Chosen, otherwise its own
        const number = getMoveOwner();
        const catapult = canCatapultFrom(humanMove.from, number);
        // Where all its fresh ships there could go until it sets how many (#184: fewer may reach less far)
        // Imperial ships going too: a Rival Regent's gate doesn't stop them (#238)
        const destinations = getMoveDestinations(humanMove.from, number, humanMove.fresh > 0 ? humanMove.fresh : null, false, isMovingImperial());
        // The system it's moving from shows in its place, greyed out, so no gap is left there
        const here = id => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary text-start movechip " + getSystemBarClass(id) + "\" disabled>" + getSystemShortName(id) + "<small class=\"d-block opacity-75\">you're here</small></button>";
        // A Free starport it controls Catapults too (campaign rulebook p.15)
        const freePort = getBuildings(humanMove.from, number, "starport").length == 0 && getBuildings(humanMove.from, freeOwner, "starport").length > 0 && canUseFreeIn(humanMove.from, number);
        const catapultWhy = humanMove.slipstream ? " has your Flagship: Slipstream Drive Catapult, your Flagship alone or other ships" : freePort ? (getControllerFor(humanMove.from, number) == number ? " has a Free starport you control: Catapult" : " has a Free starport you may use as a Commonwealth Member: Catapult")
            : isGate(humanMove.from) ? ": Catapult (Shaper, Ancient)" : " has your starport: Catapult";
        html += "<div class=\"small text-secondary mb-1\">To" + (catapult ? " <span class=\"text-body\">(" + getSystemShortName(humanMove.from) + catapultWhy + ")</span>" : "") + "</div>"
            + getMoveChipRows(destinations.concat(humanMove.from), id => id == humanMove.from ? here(id) : getMoveChip(id, getMoveSystemNote(id, number), id == humanMove.to, "chooseMoveTo('" + id + "')"));
        const ships = getShips(humanMove.from, number);
        // None to start with: a reminder to set how many (the user, 2026-11-27)
        const none = humanMove.fresh + humanMove.damaged == 0;
        // Its ships and any Imperial ships it can take, in a grid: fresh and damaged in columns (#238)
        const imperialThere = humanMove.owner == null && canTakeImperial(humanMove.from, number) ? getImperial(humanMove.from) : null;
        const blightThere = getMoveBlightThere();
        const damagedColumn = ships.damaged > 0 || (imperialThere != null && imperialThere.damaged > 0) || (blightThere != null && blightThere.damaged > 0);
        const cell = (field, have) => getMoveStepper(humanMove[field] || 0, "stepMoveShips('" + field + "', -1)", "stepMoveShips('" + field + "', 1)") + "<small class=\"movegridof\">of " + have + "</small>";
        const rows = [{ label: humanMove.owner != null ? "Player " + humanMove.owner + "'s" : "Yours", fresh: cell("fresh", ships.fresh), damaged: ships.damaged > 0 ? cell("damaged", ships.damaged) : "" }];
        if (imperialThere != null) { rows.push({ label: "Imperial", imperial: true, fresh: imperialThere.fresh > 0 ? cell("impFresh", imperialThere.fresh) : "", damaged: imperialThere.damaged > 0 ? cell("impDamaged", imperialThere.damaged) : "" }); }
        if (blightThere != null) {
            const blightCell = (field, have) => getMoveStepper(humanMove[field] || 0, "stepMoveBlight('" + field + "', -1)", "stepMoveBlight('" + field + "', 1)") + "<small class=\"movegridof\">of " + have + "</small>";
            rows.push({ label: "<i class=\"bi bi-virus\"></i> Blight", fresh: blightThere.fresh > 0 ? blightCell("blightFresh", blightThere.fresh) : "", damaged: blightThere.damaged > 0 ? blightCell("blightDamaged", blightThere.damaged) : "" });
        }
        html += "<div class=\"small text-secondary mb-1\">" + (blightThere != null ? "Ships and Blight" : "Ships") + "</div><div class=\"mb-2\">" + getMoveGrid(rows, damagedColumn, true)
            + (blightThere != null ? "<div class=\"small text-secondary mt-1\" id=\"moveBlightNote\">" + runCampaignHook("blightMoveNote", player, humanMove.from, humanMove.to) + "</div>" : "")
            + (imperialThere != null ? "<div class=\"small text-secondary mt-1\" id=\"moveImperialNote\">" + (hasImperialOfficers(number) ? "Imperial Officers: any of them, with or without your ships." : "Up to 1 Imperial ship for each of your ships moving with it.")
                + " With Imperial ships, a Rival Regent's gate doesn't stop your Catapult (an Outlaw's still does)</div>" : "") + "</div>"
            + (none && !isMovingImperial() && !isMovingBlight() && ships.fresh + ships.damaged + (imperialThere != null && hasImperialOfficers(number) ? 1 : 0) > 0 ?"<div class=\"small text-danger mb-2\" id=\"moveShipsReminder\"><i class=\"bi bi-exclamation-circle\"></i> Set how many ships you're moving</div>" : "");
    }
    if (humanMove.to != null && humanMove.route != null) {
        const between = humanMove.route.slice(1, -1);
        if (between.length > 0) {
            // Each stop: its own ships left there, and Imperial ones, fresh and damaged (#238)
            const imperial = isMovingImperial();
            const damagedColumn = humanMove.damaged + (humanMove.impDamaged || 0) > 0;
            const dropCell = (id, field) => getMoveStepper(getMoveDrop(id)[field], "stepMoveDrop('" + id + "', -1, '" + field + "')", "stepMoveDrop('" + id + "', 1, '" + field + "')");
            html += "<div class=\"small text-secondary mb-1\">Leave any on the way? <span class=\"text-body\">" + humanMove.route.map(getSystemShortName).join(" &rarr; ") + "</span></div>"
                + "<div class=\"mb-1\">" + getMoveGrid([], damagedColumn, true) + between.map(id => "<div class=\"py-1 border-bottom\" id=\"moveStop_" + id + "\"><div class=\"d-flex align-items-baseline gap-2 mb-1\"><b>" + getSystemShortName(id) + "</b>"
                    + "<span class=\"small text-secondary\">" + getMoveSystemNote(id, number) + "</span></div>"
                    + getMoveGrid([{ label: humanMove.owner != null ? "Player " + humanMove.owner + "'s" : "Yours", fresh: humanMove.fresh > 0 ? dropCell(id, "fresh") : "", damaged: humanMove.damaged > 0 ? dropCell(id, "damaged") : "" }]
                        .concat(imperial ? [{ label: "Imperial", imperial: true, fresh: humanMove.impFresh > 0 ? dropCell(id, "impFresh") : "", damaged: humanMove.impDamaged > 0 ? dropCell(id, "impDamaged") : "" }] : []), damagedColumn)
                    + "</div>").join("") + "</div>";
        }
        // A Rival Regent's gate on the way needs Imperial ships going into it (#238)
        const problem = getMoveImperialProblem(number);
        if (problem != null) { html += "<div class=\"small text-danger mb-2\" id=\"moveImperialProblem\"><i class=\"bi bi-exclamation-circle\"></i> " + problem + "</div>"; }
        if (humanMove.routes.length > 1) {
            html += "<div class=\"small text-secondary mb-2\">Went another way? <a href=\"#\" id=\"moveRoutes\" onclick=\"toggleMoveRoutes(); return false;\">Choose the route</a></div>";
            if (humanMove.choosing) {
                html += "<div class=\"d-grid gap-1 mb-2\">" + humanMove.routes.map((route, index) => "<button type=\"button\" class=\"btn btn-sm " + (route === humanMove.route ? "btn-secondary" : "btn-outline-secondary") + "\" onclick=\"chooseMoveRoute(" + index + ")\">" + route.map(getSystemShortName).join(" &rarr; ") + "</button>").join("") + "</div>";
            }
        }
    }
    // The Gate Wraith: a Catapult into its cluster's gate may collapse it (campaign/gatewraith.js)
    if (typeof getMoveBreakHtml == "function") { html += getMoveBreakHtml(player, humanMove.from, humanMove.to); }
    if (humanMove.from != null && humanMove.owner == null && hasFlagshipAt(humanMove.from, number)) {
        html += "<div class=\"form-check form-switch mb-2\"><input class=\"form-check-input\" type=\"checkbox\" id=\"moveFlagship\"" + (humanMove.flagship ? " checked" : "") + " onchange=\"humanMove.flagship = this.checked; if (humanMove.slipstream && this.checked) { humanMove.fresh = 0; humanMove.damaged = 0; humanMove.impFresh = 0; humanMove.impDamaged = 0; } renderHumanMove()\"><label class=\"form-check-label\" for=\"moveFlagship\">"
            // Slipstream Drive: the Flagship alone, or other ships (campaign/flagships.js)
            + (humanMove.slipstream ? "Move your Flagship alone (no other ships)" : getFlagshipIconHtml() + " Flagship moves too") + "</label></div>";
    }
    const ready = isHumanMoveReady(getMoveOwner());
    html += "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"moveConfirm\" onclick=\"confirmHumanMove()\"" + (ready ? "" : " disabled") + ">"
        + (ready ? getMoveText() : humanMove.to == null ? "Choose where to" : "Choose how many ships") + "</button>";
    body.innerHTML = tagPlayerNames(html);
}

function isHumanMoveReady(number) {
    // Somewhere to go, and at least 1 ship moving (the user, 2026-11-27). Its Flagship on its own only
    // where it has no other ships
    if (humanMove == null || humanMove.from == null || humanMove.to == null) { return false; }
    // What's left on the way adds up, and Imperial ships go through a Rival Regent's gate (#238)
    if (!areMoveDropsValid() || getMoveImperialProblem(number) != null) { return false; }
    // Slipstream Drive: either the Flagship alone or other ships, not both
    if (humanMove.slipstream) { return humanMove.flagship ? humanMove.fresh + humanMove.damaged == 0 : humanMove.fresh + humanMove.damaged > 0; }
    if (humanMove.fresh + humanMove.damaged > 0 || isMovingBlight()) { return true; }
    // Imperial Officers: Imperial ships on their own (#238)
    if (hasImperialOfficers(number) && isMovingImperial() && !humanMove.flagship) { return true; }
    const ships = getShips(humanMove.from, number);
    return humanMove.flagship && ships.fresh + ships.damaged == 0;
}

function confirmHumanMove() {
    const player = getTurnPlayer();
    // Its own ships, or the Judge's with the Judge's Chosen (campaign/cfates.js)
    const owner = humanMove.owner;
    const number = getMoveOwner();
    if (!isHumanMoveReady(number)) { return; }
    // What's left at each stop, fresh and damaged as the player says, its own and Imperial (#238)
    const placed = [], imperial = [];
    getMoveLeftAfter().forEach(step => {
        const drop = getMoveDrop(step.id);
        if (drop.fresh + drop.damaged > 0) { placed.push({ to: step.id, fresh: drop.fresh, damaged: drop.damaged }); }
        if (drop.impFresh + drop.impDamaged > 0) { imperial.push({ to: step.id, fresh: drop.impFresh, damaged: drop.impDamaged }); }
    });
    const steps = getMoveLeftAfter();
    const arriving = steps.length > 0 ? steps[steps.length - 1].left : { fresh: humanMove.fresh, damaged: humanMove.damaged, impFresh: humanMove.impFresh || 0, impDamaged: humanMove.impDamaged || 0 };
    placed.push({ to: humanMove.to, fresh: arriving.fresh, damaged: arriving.damaged });
    if (arriving.impFresh + arriving.impDamaged > 0) { imperial.push({ to: humanMove.to, fresh: arriving.impFresh, damaged: arriving.impDamaged }); }
    // Gate Ports: a Rival captures an agent for each of its gates the move goes into, checked
    // before the ships move in (leaderrules.js)
    applyGatePortsCapture(player, humanMove.route || [humanMove.from, humanMove.to]);
    // A Pacifist's Witnesses go with its ships from a system it controls, checked before they leave
    // (campaign/fateboard.js)
    const controlledFrom = owner == null && typeof controlsForTokens == "function" && controlsForTokens(player, humanMove.from);
    // The Gate Wraith collapsing the gate (campaign/gatewraith.js): checked before its ships leave, as
    // control of where they Catapult from can change once they have
    const broken = owner == null && humanMove.breakGate && typeof getBreakableGate == "function" && getBreakableGate(player, humanMove.from) == humanMove.to;
    const breakSource = broken ? getCatapultSource(player, humanMove.from) : null;
    placed.forEach(place => moveShips(humanMove.from, place.to, number, place.fresh, place.damaged));
    imperial.forEach(place => moveImperial(humanMove.from, place.to, place.fresh, place.damaged));
    if (humanMove.flagship) { moveFlagship(player, humanMove.from, humanMove.to); }
    const blight = isMovingBlight() ? { fresh: humanMove.blightFresh, damaged: humanMove.blightDamaged } : undefined;
    if (blight != null) { moveBlight(humanMove.from, humanMove.to, blight.fresh, blight.damaged); }
    const witnesses = typeof carryFateTokens == "function" ? carryFateTokens(player, humanMove.from, humanMove.to, controlledFrom) : 0;
    // The Gate Wraith collapsed the gate: that can't be undone here
    const text = getMoveText().replace(/^Move /, "");
    if (broken) {
        const result = breakGate(player, humanMove.from, humanMove.to, breakSource);
        players.forEach(syncPanelFromBoard);
        showMessageToast("Breaking Gates", tagPlayerNames(result));
    }
    // Slipstream Drive: in the prelude, once a turn, using none of its actions (campaign/flagships.js)
    const slipstream = !!humanMove.slipstream;
    if (slipstream) { player.slipstreamUsed = true; }
    // A Seeker Golem's Catapult uses none of its actions either (campaign/fatebots.js)
    const seeker = !!humanMove.seeker;
    if (owner != null) { syncPanelFromBoard(getPlayer(owner)); }
    recordBoardAction(player, { action: "move", from: humanMove.from, to: humanMove.to, placed: placed, imperial: imperial, blight: blight, flagship: !!humanMove.flagship, witnesses: witnesses, slipstream: slipstream, free: slipstream || seeker,
        owner: owner != null ? owner : undefined,
        text: (slipstream ? "Slipstream Drive: " : seeker ? "Seeker Golem: " : "") + (owner != null ? "Judge's Chosen: " : "") + text + (witnesses > 0 ? " (and " + witnesses + " Witness" + (witnesses == 1 ? "" : "es") + ")" : ""), undo: broken ? false : undefined });
    humanMove = null;
    closeHumanBoardAction();
}

// The Battle window: where, from the board

function isFlagshipTarget(id, defender) {
    // A campaign's Flagship alone in a system, with Upgrades or Armor to hit (campaign/flagships.js)
    return typeof getFlagshipPieces == "function" && hasFlagshipAt(id, defender.number) && getFlagshipPieces(defender).length > 0;
}

function getBattlePlacesFor(attacker, defender) {
    if (attacker == null || defender == null) { return []; }
    // Imperial Officers: where Imperial ships are, even with none of its own ships (#238)
    const imperialOnly = typeof attacker.number == "number" && hasImperialOfficers(attacker.number) ? getSystemIds().filter(id => getSystem(id).imperial != null && hasImperialShips(id)) : [];
    // The Free States, the Blight or the Empire in a campaign (#85 stage 7b). Imperial ships attack
    // the Blight and the Free States too, never the Empire (#296)
    if (defender.campaignDefender != null) {
        // Book of Liberation: they can't harm Free buildings (campaign/liberation.js)
        // An Armistice in the Court: Members can't harm Free buildings (campaign/commonwealth.js, #315)
        if (defender.campaignDefender == "free" && typeof cannotBattleFree == "function" && cannotBattleFree(attacker)) { return []; }
        const imperial = defender.campaignDefender == "empire" ? [] : imperialOnly;
        return [...new Set(getAttackSystems(attacker).concat(imperial))].filter(id => isSpecialTargetIn(id, { kind: defender.campaignDefender }) && !isPeaceBlocked(id, attacker.number, defender.campaignDefender));
    }
    if (typeof defender.number != "number") { return []; }
    // Not where the Truce Law shields a Rival Regent, nor at Peace with no Weapon
    return [...new Set(getAttackSystems(attacker).concat(imperialOnly))].filter(id => hasTargetsIn(id, defender) && canBattleIn(id, attacker.number, defender.number));
}

function showBattleSystems() {
    // The systems where both sides have pieces, the one the counts came from chosen
    const holder = document.getElementById("battleSystems");
    if (holder == null) { return; }
    const places = getBattlePlacesFor(battle.attacker, battle.defender);
    holder.innerHTML = places.length == 0 ? ""
        // Each on its resource colour, like the turn window's steps (the user's mock-up); the one chosen
        // ringed, the others faded until tapped
        : "<span class=\"small text-secondary\">Where</span>" + places.map(id => getStepChip(id).replace("<span class=\"stepchip", "<button type=\"button\" id=\"battleSystem_" + id + "\" onclick=\"chooseBattleSystem('" + id + "')\" class=\"stepchip stepchipbtn" + (id == battle.boardSystem ? " chosen" : "")).replace(/<\/span>$/, "</button>")).join("");
    // A campaign Flagship in the battle (campaign rulebook pp.23-24): what it adds, to count in by hand
    const system = battle.boardSystem;
    if (system != null && typeof hasFlagship == "function") {
        const notes = [battle.attacker, battle.defender].filter(player => player != null && typeof player.number == "number" && hasFlagship(player) && hasFlagshipAt(system, player.number)).map(player => player === battle.attacker
            ? getPlayerTag(player) + "'s Flagship attacks too: " + getFlagshipFreshStarports(player) + " more dice (fresh starports). Its Upgrades and Armor take hits like ships: enter them with the results."
            : getPlayerTag(player) + "'s Flagship defends: its Upgrades and Armor take hits like buildings: enter them with the results. It intercepts only with a Defense Array.");
        if (notes.length > 0) { holder.innerHTML += "<div class=\"small text-secondary w-100 text-center\">" + notes.join("<br>") + "</div>"; }
    }
    // Feudal Law between a Lord and a Vassal in a Fief (campaign/fiefs.js)
    if (typeof getFeudalBattleNote == "function") { holder.innerHTML += tagPlayerNames(getFeudalBattleNote()); }
    // What a battle at Peace costs (campaign/peacekeeper.js)
    if (typeof getPeaceBattleNote == "function") { holder.innerHTML += tagPlayerNames(getPeaceBattleNote()); }
    // Who an Armistice in the Court stops it battling (campaign/commonwealth.js, #315)
    if (typeof getArmisticeBattleNote == "function") { holder.innerHTML += tagPlayerNames(getArmisticeBattleNote()); }
    // Hunter Squads' rerolls (campaign/steward.js)
    if (typeof getHunterBattleNote == "function") { holder.innerHTML += tagPlayerNames(getHunterBattleNote()); }
}

function chooseBattleSystem(id) {
    fillBattleFromSystem(id);
    showBattleSystems();
    updateBattleCounts();
}

function fillBattleFromSystem(system) {
    // The counts in one system. A human player's window counts all the defender's ships and
    // buildings together; a bot's splits fresh and damaged
    const { attacker, defender } = battle;
    // Another system chosen: a bot's Predictive Sensors moves for the last one go back first (leaderrules.js)
    if (battle.sensorsSystem != null && battle.sensorsSystem != system) { undoPredictiveSensors(); }
    battle.boardSystem = system;
    const mine = getShips(system, attacker.number);
    // The Free States' buildings, the Blight or the Imperial ships for a campaign defender (#85 stage 7b)
    const kind = defender.campaignDefender;
    const ships = kind == "blight" ? getBlight(system) : kind == "empire" ? getImperial(system) : kind == "free" ? { fresh: 0, damaged: 0 } : getShips(system, defender.number);
    const buildings = kind == "free" ? getBuildings(system, freeOwner) : kind != null ? [] : getBuildings(system, defender.number);
    // The attacker's fresh and damaged ships (#189)
    battle.attackerDamaged = mine.damaged;
    // Fresh and damaged, for a human player's window too (#194)
    // Fresh and damaged attacking ships both roll dice (rulebook p.14): no phantom fresh ship
    // Imperial Officers attacking with Imperial ships alone: none of its own (#238)
    const imperialAlone = mine.fresh + mine.damaged == 0 && getImperialSides().attack && hasImperialOfficers(attacker.number);
    // Nor a campaign's Flagship attacking alone
    battle.ships = mine.fresh + mine.damaged > 0 || imperialAlone || getFlagshipDice() > 0 ? mine.fresh : 1;
    battle.fresh = ships.fresh;
    battle.damaged = ships.damaged;
    // Imperial ships there join a Regent (#238): a defender must use them all, and an attacker
    // may, so they start counted in (fewer can be set). Hits it takes can go to them, and it
    // can't harm them otherwise, so a bot always adds them
    const sides = getImperialSides();
    const imperial = sides.attack || sides.defend ? getImperial(system) : { fresh: 0, damaged: 0 };
    battle.impAttFresh = sides.attack ? imperial.fresh : 0;
    battle.impAttDamaged = sides.attack ? imperial.damaged : 0;
    battle.impDefFresh = sides.defend ? imperial.fresh : 0;
    battle.impDefDamaged = sides.defend ? imperial.damaged : 0;
    // A campaign's Judge's ships with the Judge's Chosen, counted in like Imperial ships, and a
    // defending Bunker: 2 hits on it already if damaged (campaign/cfates.js)
    const extras = runCampaignHook("battleExtras", system) || {};
    battle.judgeFresh = extras.judge != null ? extras.judge.fresh : 0;
    battle.judgeDamaged = extras.judge != null ? extras.judge.damaged : 0;
    battle.bunker = extras.bunker || null;
    battle.bunkerHits = extras.bunker != null && extras.bunker.damaged ? getBunkerHitLimit() / 2 : 0;
    battle.freshBuildings = buildings.filter(building => !building.damaged).length;
    battle.damagedBuildings = buildings.filter(building => building.damaged).length;
    // What they are, fresh first, so the window needn't ask (#160)
    battle.boardBuildingKinds = buildings.filter(building => !building.damaged).concat(buildings.filter(building => building.damaged)).map(building => building.kind);
    battle.buildingKinds = battle.boardBuildingKinds.slice();
    // On a gate, its city is a gate city (Gate Stations)
    battle.planet = isPlanet(system) ? getPlanetResource(system) : (getBuildings(system, defender.number, "city").length > 0 ? "gate" : null);
    // Gatekeepers' 2 more dice, in a gate (#160)
    battle.inGate = isGate(system);
    // Predictive Sensors: a bot defender first moves fresh ships in from next door (leaderrules.js)
    if (applyPredictiveSensors(system)) { fillBattleFromSystem(system); }
}
