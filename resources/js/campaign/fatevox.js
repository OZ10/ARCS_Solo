// Blighted Reach campaign: the Fates' Vox cards the app carries out itself, When Secured and in the
// Crises (#259). Read from the scans (sheets 7, 18, 27, 42, 43, 47). Group A:
// - 331 Political Intrigue: take 1 Favor from each Rival / Favors to the left, right or both
// - 337-340 Unstable Harvester, Seeker, Protector, Warrior: take that Golem, Awake / its holder's Crisis
// - 342 Terror Strike: destroy damaged pieces at planets matching any player's Outrage
// - 346 Against Hegemony: take the Banners you control as Trophies
// - 350 Itinerant Empaths: gain Psionic up to your empty resource slots
// Groups B and C (below) add Empire Falls, Guilds Withdraw, Blight Panic, Extortion, Golem Worship,
// Plot to Kidnap, Call to Pilgrimage, Blight Purge and Feast Day; group D Guild Fair and Planet-Eater
// Loose. Navy Reprisal and Imperial Defectors are in campvox.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Those that leave the Court after their Crisis (endofround.js finishCrises)
const fateVoxLeaving = [331, 342, 346, 350, 334, 341, 348, 360, 336, 349, 335];

function mustChoose(choose, headline, reason, buttons) {
    // A When Secured that isn't optional: no "Don't" or "None"
    choose(headline, reason, buttons);
    const row = document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3");
    if (row != null && row.children.length > 1) { row.firstElementChild.remove(); }
}

function getLeftPlayer(player) {
    // Clockwise, as turns pass
    return getNextPlayer(player.number);
}

function getRightPlayer(player) {
    return players[(player.number - 2 + players.length) % players.length];
}

// Political Intrigue (331). A Favor is 1 Loyal agent from your supply on a Rival's Fate card
// (rulebook p.27): the app records it; with no agent in their supply, there's nothing to give

function addFavor(holder, giver) {
    const favors = getCampaignPlayer(holder).favors;
    favors[giver.number] = (favors[giver.number] || 0) + 1;
}

function applyPoliticalIntrigue(player) {
    players.filter(other => other !== player).forEach(rival => addFavor(player, rival));
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    return "Took 1 Favor from each Rival: 1 agent from each Rival's supply onto " + (player.isHuman ? "your" : "its") + " Fate card (if they have one).";
}

function applyPoliticalIntrigueCrisis(dice) {
    // ▲ to the left, ⬢ to the right, ☾ to both
    const lines = [];
    players.forEach(giver => {
        const to = dice.symbol == 0 ? [getLeftPlayer(giver)] : dice.symbol == 1 ? [getRightPlayer(giver)] : [getLeftPlayer(giver), getRightPlayer(giver)];
        [...new Set(to)].filter(holder => holder !== giver).forEach(holder => { addFavor(holder, giver); lines.push("Player " + giver.number + " gives Player " + holder.number + " 1 Favor"); });
    });
    players.forEach(showCampaignPanel);
    return lines.join(". ") + " (1 agent from their supply onto the other's Fate card, if they have one).";
}

// The Unstable Golems (337-340): "Flip the <Golem> to Awake and take it"

const unstableTypes = { 337: "harvester", 338: "seeker", 339: "protector", 340: "warrior" };

function findGolem(type) {
    // { holder, index } of the Golem of this type, or null (not held, or its type not set on a panel)
    for (const player of players.filter(other => campaign.players[other.number] != null)) {
        const index = getGolems(player).findIndex(golem => golem.type == type);
        if (index >= 0) { return { holder: player, index: index }; }
    }
    return null;
}

function takeUnstableGolem(player, type) {
    const name = golemTypes[type].name;
    const found = findGolem(type);
    if (found != null && found.holder === player) {
        getGolems(player)[found.index].awake = true;
        showCampaignPanel(player);
        SaveAllSettings();
        return (player.isHuman ? "You hold" : "It holds") + " the " + name + " already: flipped Awake.";
    }
    let golem = { type: type, awake: true, hearth: false };
    if (found != null) {
        golem = getGolems(found.holder).splice(found.index, 1)[0];
        golem.awake = true;
        golem.hearth = false;
        getCampaignPlayer(found.holder).golems = getGolems(found.holder).length;
        showCampaignPanel(found.holder);
    }
    getGolems(player).push(golem);
    getCampaignPlayer(player).golems = getGolems(player).length;
    showCampaignPanel(player);
    SaveAllSettings();
    return "Took the " + name + (found != null ? " from Player " + found.holder.number : "") + ", flipped Awake, into " + (player.isHuman ? "your" : "its") + " resource slots.";
}

function applyUnstableCrisis(number, dice) {
    const type = unstableTypes[number];
    const found = findGolem(type);
    const name = golemTypes[type].name;
    if (found == null) { return "No one holds the " + name + " (that the app knows of), so nothing happens."; }
    const holder = found.holder;
    if (type == "harvester") {
        const lost = preludeResources.filter(resource => (holder[resource + "Value"] || 0) > 0).map(resource => holder[resource + "Value"] + " " + preludeResourceNames[resource]);
        preludeResources.forEach(resource => setPlayerResource(holder, resource, 0));
        return "Player " + holder.number + " holds the Harvester and discards all their resources" + (lost.length > 0 ? ": " + lost.join(", ") : " (they have none)") + ".";
    }
    if (type == "seeker") {
        const gate = dice.cluster + "g";
        if (!isSystemInPlay(gate)) { return "Cluster " + dice.cluster + "'s gate isn't in play, so nothing happens."; }
        const moved = [];
        getSystemIds().filter(id => isPlanet(id) && id.endsWith(diceSymbolLetters[dice.symbol])).forEach(id => {
            const ships = getShips(id, holder.number);
            if (ships.fresh + ships.damaged == 0) { return; }
            const there = getShips(gate, holder.number);
            setShips(gate, holder.number, there.fresh + ships.fresh, there.damaged + ships.damaged);
            setShips(id, holder.number, 0, 0);
            moved.push((ships.fresh + ships.damaged) + " from " + getSystemName(id));
        });
        return "Player " + holder.number + " holds the Seeker: " + (moved.length > 0 ? "move their ships to " + getSystemName(gate) + ": " + moved.join(", ") : "they have no ships at planets of the rolled symbol") + ".";
    }
    if (type == "protector") {
        const repaired = [];
        getSystemIds().forEach(id => {
            Object.keys(getSystem(id).ships).map(Number).filter(number => number != holder.number).forEach(number => {
                const ships = getShips(id, number);
                if (ships.damaged > 0) { setShips(id, number, ships.fresh + ships.damaged, 0); repaired.push("Player " + number + "'s at " + getSystemName(id)); }
            });
            const imperial = getImperial(id);
            if (imperial.damaged > 0) { setImperial(id, imperial.fresh + imperial.damaged, 0); repaired.push("Imperial at " + getSystemName(id)); }
        });
        return "Player " + holder.number + " holds the Protector: repair all other ships" + (repaired.length > 0 ? ": " + repaired.join(", ") : " (none are damaged)") + ".";
    }
    // Warrior
    const destroyed = [];
    getSystemIds().forEach(id => {
        const ships = getShips(id, holder.number);
        if (ships.damaged == 0) { return; }
        noteDestroyedShips(holder.number, { before: { ...ships }, after: { fresh: ships.fresh, damaged: 0 }, left: 0 });
        destroyed.push(ships.damaged + " at " + getSystemName(id));
        setShips(id, holder.number, ships.fresh, 0);
    });
    return "Player " + holder.number + " holds the Warrior: destroy all their damaged ships" + (destroyed.length > 0 ? ": " + destroyed.join(", ") : " (they have none)") + ".";
}

// Terror Strike (342): "Destroy all damaged pieces at planets matching any players' Outrage." Pieces
// are ships (Imperial too), buildings (Free ones too) and Blight (the user, 2026-12-04). When
// Secured: "Resolve the Crisis but do not destroy Loyal pieces"

function getTerrorPlanets() {
    const outraged = new Set(players.flatMap(player => player.outraged || []));
    return getSystemIds().filter(id => isPlanet(id) && outraged.has(getPlanetResource(id)));
}

function getTerrorLosses(spare = null) {
    // What it would destroy: [{ id, owner: number | "imperial" | "blight" | "free", kind, count }]
    const losses = [];
    getTerrorPlanets().forEach(id => {
        const system = getSystem(id);
        Object.keys(system.ships).map(Number).filter(number => number !== spare).forEach(number => {
            const ships = getShips(id, number);
            if (ships.damaged > 0) { losses.push({ id: id, owner: number, kind: "ships", count: ships.damaged }); }
        });
        if (system.imperial.damaged > 0) { losses.push({ id: id, owner: "imperial", kind: "ships", count: system.imperial.damaged }); }
        system.buildings.filter(building => building.damaged && building.owner !== spare).forEach(building => losses.push({ id: id, owner: building.owner, kind: building.kind, count: 1 }));
        if (system.blight.damaged > 0) { losses.push({ id: id, owner: "blight", kind: "blight", count: system.blight.damaged }); }
    });
    return losses;
}

function describeTerrorLoss(loss) {
    const whose = loss.owner == "imperial" ? "Imperial" : loss.owner == "blight" ? "" : typeof loss.owner == "number" ? "Player " + loss.owner + "'s" : "Free";
    const what = loss.kind == "ships" ? loss.count + " damaged ship" + (loss.count == 1 ? "" : "s") : loss.kind == "blight" ? loss.count + " damaged Blight" : "1 damaged " + loss.kind;
    return (whose ? whose + " " : "") + what + " at " + getSystemName(loss.id);
}

function applyTerrorStrike(spare = null) {
    const losses = getTerrorLosses(spare);
    losses.forEach(loss => {
        const system = getSystem(loss.id);
        if (loss.kind == "ships" && loss.owner == "imperial") { noteDestroyedShips("imperial", { before: { ...system.imperial }, after: { fresh: system.imperial.fresh, damaged: 0 }, left: 0 }); system.imperial.damaged = 0; }
        else if (loss.kind == "ships") { const ships = getShips(loss.id, loss.owner); noteDestroyedShips(loss.owner, { before: { ...ships }, after: { fresh: ships.fresh, damaged: 0 }, left: 0 }); setShips(loss.id, loss.owner, ships.fresh, 0); }
        else if (loss.kind == "blight") { setBlight(loss.id, system.blight.fresh, 0); }
        else {
            const index = system.buildings.findIndex(building => building.damaged && building.owner === loss.owner && building.kind == loss.kind);
            if (index >= 0) { system.buildings.splice(index, 1); }
        }
    });
    players.forEach(syncPanelFromBoard);
    if (getTerrorPlanets().length == 0) { return "No player has Outrage, so nothing happens."; }
    return losses.length > 0 ? "Destroy " + losses.map(describeTerrorLoss).join("; ") + "." : "There are no damaged pieces at planets matching anyone's Outrage.";
}

function getTerrorValue(player) {
    // For a bot securing it: its Rivals' losses (its own Loyal pieces are spared)
    return getTerrorLosses(player.number).reduce((total, loss) => total + (typeof loss.owner == "number" ? loss.count * (loss.kind == "ships" ? 1 : 2) * getRivalWeight(player, getPlayer(loss.owner)) : 0), 0);
}

// Against Hegemony (346): "You may take any Banners you control as Trophies"

function getHegemonyBanners(player) {
    // Banners in systems it controls: [{ id, owner }]
    return getSystemIds().filter(id => getControllerFor(id, player.number) == player.number)
        .flatMap(id => getTokens(id).filter(token => token.kind == "banner").map(token => ({ id: id, owner: token.owner })));
}

function applyAgainstHegemony(player, onlyRivals) {
    // A bot leaves its own Banners (they're its objective's); a human player takes all
    const taken = getHegemonyBanners(player).filter(banner => !onlyRivals || banner.owner != player.number);
    taken.forEach(banner => {
        const tokens = getTokens(banner.id);
        const index = tokens.findIndex(token => token.kind == "banner" && token.owner == banner.owner);
        if (index >= 0) { tokens.splice(index, 1); }
    });
    if (taken.length > 0) { adjustCounter(player, "trophies", taken.length); }
    players.forEach(syncPanelFromBoard);
    SaveAllSettings();
    return taken.length == 0 ? "No Banners taken." : "Took " + taken.length + " Banner" + (taken.length == 1 ? " as a Trophy" : "s as Trophies") + ", from " + [...new Set(taken.map(banner => getSystemName(banner.id)))].join(", ") + ". Do the same on the table.";
}

// Itinerant Empaths (350): "Gain Psionic up to your number of empty resource slots"

function getEmpathsGain(player) {
    return Math.max(Math.min(getEmptySlots(player), getResourceSupply("psionics")), 0);
}

function applyEmpaths(player) {
    const gain = getEmpathsGain(player);
    if (gain > 0) { setPlayerResource(player, "psionics", player.psionicsValue + gain); }
    showCampaignPanel(player);
    SaveAllSettings();
    return "Player " + player.number + " gains " + gain + " Psionic" + (gain == 0 ? " (no empty resource slots, or none left in the supply)" : "") + ".";
}

function applyEmpathsCrisis() {
    // The least Power; tied, the earliest in turn order (the user, 2026-12-04)
    const least = Math.min(...players.map(player => player.powerValue || 0));
    const player = getTurnOrder().find(other => (other.powerValue || 0) == least);
    return "Player " + player.number + " has the least Power" + (players.filter(other => (other.powerValue || 0) == least).length > 1 ? " (the earliest in turn order of those tied)" : "") + ": " + applyEmpaths(player).replace("Player " + player.number + " gains", "gains");
}

// The Crises, once (campvox.js applyCourtCrises): { number: line }

function applyFateVoxCrises(dice) {
    const done = {};
    const inCourt = number => courtMarket.some(entry => entry.number == number);
    if (inCourt(331)) { done[331] = applyPoliticalIntrigueCrisis(dice); }
    Object.keys(unstableTypes).map(Number).filter(inCourt).forEach(number => { done[number] = applyUnstableCrisis(number, dice); });
    if (inCourt(342)) { done[342] = applyTerrorStrike(); }
    if (inCourt(346)) { done[346] = "Bury it."; }
    if (inCourt(350)) { done[350] = applyEmpathsCrisis(); }
    const c = applyFateVoxCrisesC(dice), b = applyFateVoxCrisesB(dice), d = applyFateVoxCrisesD(dice);
    return Object.assign(done, c, b, d, { leaving: [].concat(c.leaving || [], b.leaving || [], d.leaving || []) });
}

// When Secured: a bot's decision, or a human player's window (vox.js)

registerCampaignHook("voxCard", (player, card, choose, close) => {
    const number = card.number;
    if (![331, 337, 338, 339, 340, 342, 346, 350].includes(number)) { return undefined; }
    const you = player.isHuman ? "you" : "it";
    const done = message => finishVox(player, message);
    if (number == 331) {
        mustChoose(choose, "Take 1 Favor from each Rival", "1 agent from each Rival's supply onto " + (player.isHuman ? "your" : "its") + " Fate card, if they have one. The app records them.", [{ label: "Done", run: () => done(applyPoliticalIntrigue(player)) }]);
    } else if (unstableTypes[number] != null) {
        const type = unstableTypes[number];
        const found = findGolem(type);
        mustChoose(choose, "Take the " + golemTypes[type].name + ", Awake", found == null ? "The app doesn't know who holds it: take it on the table, and set its type on the panel." : found.holder === player ? capitalise(you) + " hold it already: it flips Awake." : "From Player " + found.holder.number + ".", [{ label: "Done", run: () => done(takeUnstableGolem(player, type)) }]);
    } else if (number == 342) {
        const losses = getTerrorLosses(player.number);
        mustChoose(choose, "Resolve the Crisis, sparing " + (player.isHuman ? "your" : "its") + " Loyal pieces", losses.length > 0 ? "Destroy " + losses.map(describeTerrorLoss).join("; ") + "." : getTerrorPlanets().length == 0 ? "No player has Outrage, so nothing happens." : "No other damaged pieces at planets matching anyone's Outrage.",
            [{ label: "Done", run: () => done(applyTerrorStrike(player.number) + " Do the same on the table.") }]);
    } else if (number == 346) {
        const banners = getHegemonyBanners(player).filter(banner => player.isHuman || banner.owner != player.number);
        if (banners.length == 0) { choose(player.isHuman ? "You control no Banners" : "It controls no Rival's Banners", "", []); }
        else if (player.isHuman) { choose("Take the " + banners.length + " Banner" + (banners.length == 1 ? "" : "s") + " you control as Trophies?", "At " + [...new Set(banners.map(banner => getSystemName(banner.id)))].join(", ") + ".", [{ label: "Take them", run: () => done(applyAgainstHegemony(player, false)) }]); }
        else { choose("Take " + banners.length + " Banner" + (banners.length == 1 ? "" : "s") + " as Trophies", "Its Rivals' Banners in systems it controls.", [{ label: "OK", run: () => done(applyAgainstHegemony(player, true)) }]); }
    } else {
        const gain = getEmpathsGain(player);
        mustChoose(choose, "Gain " + gain + " Psionic", gain == 0 ? "No empty resource slots, or none left in the supply." : "Up to " + (player.isHuman ? "your" : "its") + " empty resource slots.", [{ label: "Done", run: () => done(applyEmpaths(player)) }]);
    }
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    switch (card.number) {
        case 331: return players.length > 1;
        case 337: case 338: case 339: case 340: { const found = findGolem(unstableTypes[card.number]); return found == null || found.holder !== player || !getGolems(player)[found.index].awake; }
        case 342: return getTerrorValue(player) > 0;
        case 346: return getHegemonyBanners(player).some(banner => banner.owner != player.number);
        case 350: return getEmpathsGain(player) > 0;
        default: return undefined;
    }
});

// Group C (#259, the user's mock-ups, 2026-12-04), from the scans (sheets 16, 22, 37, 43, 54, 57):
// - 334 Extortion: steal 1 resource from a Rival / the player(s) with the most of each type discard 1
// - 341 Golem Worship: take any Golem, Awake / each player with Golems returns 1 Loyal city
// - 344 Plot to Kidnap: draw the highest Faithful card from the action discard pile / attach The Young
//   Light (first, the user) or The Prophet; each player discards their highest Faithful card
// - 345 Call to Pilgrimage: choose a suit of your Guild cards; Rivals discard all theirs of it.
//   Protected cards stay (rulebook: they can't be removed unless named or by Outrage)
// - 348 Blight Purge: 2 Power per Blight Trophy. The app doesn't keep Blight Trophies apart, so the
//   counts are entered; the last ones entered are kept as a start
// - 360 Feast Day: replace a Rival city with a Seat with your Loyal city (the Seat stays: you're Lord)

function renderVoxBody(choose, card, html) {
    // A human player's window from the mock-ups: the card's text, then the choices
    choose("", "", []);
    document.getElementById("guildBody").innerHTML = "<div class=\"small text-muted mb-2\">" + card.text + "</div>" + tagPlayerNames(html);
}

function voxOption(onclick, id, label, sub) {
    return "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"" + id + "\" onclick=\"" + onclick + "\">" + label
        + (sub ? "<small class=\"d-block text-secondary\">" + sub + "</small>" : "") + "</button>";
}

// Extortion (334)

function getExtortionOptions(player) {
    // [{ rival, resource, count, value }]: what it would most like to take, from whom
    return players.filter(rival => rival !== player).flatMap(rival => preludeResources.filter(resource => (rival[resource + "Value"] || 0) > 0)
        .map(resource => ({ rival: rival, resource: resource, count: rival[resource + "Value"],
            value: getResourceNeed(player, resource) + 0.3 * getResourceNeed(rival, resource) + (rival === getLeader(player) ? 0.5 : 0) })));
}

function stealExtortion(playerNumber, rivalNumber, resource) {
    const player = getPlayer(playerNumber), rival = getPlayer(rivalNumber);
    setPlayerResource(rival, resource, rival[resource + "Value"] - 1);
    setPlayerResource(player, resource, (player[resource + "Value"] || 0) + 1);
    // A bot with no room returns what it needs least (#167)
    const room = !player.isHuman && typeof returnOverCapacity == "function" ? returnOverCapacity(player) : null;
    players.forEach(showCampaignPanel);
    finishVox(player, "Stole 1 " + preludeResourceNames[resource] + " from Player " + rivalNumber + "." + (room ? " " + room : "") + " Do the same on the table.");
}

function applyExtortionCrisis() {
    const lines = [];
    preludeResources.forEach(resource => {
        const most = Math.max(...players.map(player => player[resource + "Value"] || 0));
        if (most == 0) { return; }
        players.filter(player => (player[resource + "Value"] || 0) == most).forEach(player => {
            setPlayerResource(player, resource, most - 1);
            lines.push("Player " + player.number + " discards 1 " + preludeResourceNames[resource]);
        });
    });
    players.forEach(showCampaignPanel);
    return lines.length > 0 ? lines.join(". ") + "." : "No one has any resources.";
}

// Golem Worship (341)

function getHeldGolemList() {
    // [{ holder, index, golem }] for every Golem a player holds
    return players.filter(player => campaign.players[player.number] != null)
        .flatMap(player => getGolems(player).map((golem, index) => ({ holder: player, index: index, golem: golem })));
}

function takeGolemAwake(playerNumber, holderNumber, index) {
    const player = getPlayer(playerNumber), holder = getPlayer(holderNumber);
    const golem = getGolems(holder)[index];
    if (golem == null) { return; }
    golem.awake = true;
    if (holder !== player) {
        getGolems(holder).splice(index, 1);
        golem.hearth = false;
        getGolems(player).push(golem);
        getCampaignPlayer(holder).golems = getGolems(holder).length;
        getCampaignPlayer(player).golems = getGolems(player).length;
    }
    players.forEach(showCampaignPanel);
    finishVox(player, (holder === player ? "Flipped " + (player.isHuman ? "your " : "its ") : "Took Player " + holder.number + "'s ") + getGolemName(golem) + " Awake." + (holder === player ? "" : " Do the same on the table."));
}

function getBotGolemPick(player) {
    // A Rival's Golem, the leader's first, Awake ones first; else its own Sleeping one to flip
    const list = getHeldGolemList();
    const rival = list.filter(item => item.holder !== player).sort((a, b) => (b.holder === getLeader(player)) - (a.holder === getLeader(player)) || b.golem.awake - a.golem.awake)[0];
    return rival || list.find(item => item.holder === player && !item.golem.awake) || null;
}

function getCityToReturn(player) {
    // The Loyal city it needs least
    return getBoardBuildings(player.number, "city").sort((a, b) => getCityWorth(player, a.system) - getCityWorth(player, b.system))[0] || null;
}

function returnCityToBoard(player, id) {
    removeBuilding(id, player.number, "city");
    syncPanelFromBoard(player);
    return "Player " + player.number + " returns their city at " + getSystemName(id) + " to their player board";
}

function applyGolemWorshipCrisis() {
    // Bots now; human players choose in the Crises window (applyFateVoxCrisisChoices)
    const lines = getTurnOrder().filter(player => getGolems(player).length > 0 && !player.isHuman).map(player => {
        const city = getCityToReturn(player);
        return city == null ? "Player " + player.number + " has Golems but no Loyal city" : returnCityToBoard(player, city.system) + " (the one it needs least)";
    });
    return lines.length > 0 ? lines.join(". ") + "." : (players.some(player => getGolems(player).length > 0) ? "" : "No one holds a Golem.");
}

// Plot to Kidnap (344)

function getHighestFaithful(cards) {
    return cards.filter(isFaithfulCard).sort((a, b) => b.number - a.number)[0] || null;
}

function applyPlotToKidnap(player) {
    const card = getHighestFaithful(discardPile);
    if (card == null) { return "There's no Faithful card in the action discard pile."; }
    drawCardIntoHand(player, card);
    discardPile = shuffleCards(discardPile);
    createCardButtonsForHumanPlayer();
    updateCardCounts();
    SaveAllSettings();
    return "Drew Faithful card " + card.number + " from the action discard pile into " + (player.isHuman ? "your" : "its") + " hand, then shuffled the pile. Do the same on the table.";
}

function applyPlotToKidnapCrisis() {
    const lines = [];
    // The Young Light first, then The Prophet (the user): from a player, or the Court
    const entry = courtMarket.find(item => item.number == 344);
    for (const number of [320, 213]) {
        const holder = players.find(player => (player.guildCards || []).includes(number));
        const inCourt = courtMarket.find(item => item.number == number);
        if (holder == null && inCourt == null) { continue; }
        if (holder != null) { holder.guildCards = holder.guildCards.filter(held => held != number); showGuildCardsRow(holder); }
        else { courtMarket = courtMarket.filter(item => item !== inCourt); }
        if (entry != null) { entry.attached = (entry.attached || []).concat(number); }
        lines.push("Attach " + getCourtCard(number).name + " (from " + (holder != null ? "Player " + holder.number : "the Court: refill it") + ") to Plot to Kidnap");
        break;
    }
    players.forEach(player => {
        const card = getHighestFaithful(getUnplayedCards(player.cards || []));
        if (card == null) { return; }
        // From the hand (removePlayedCard only takes played ones)
        player.cards.splice(player.cards.indexOf(card), 1);
        discardPile.push(card);
        lines.push("Player " + player.number + " discards Faithful card " + card.number);
    });
    createCardButtonsForHumanPlayer();
    updateCardCounts();
    return lines.length > 0 ? lines.join(". ") + "." : "Neither The Young Light nor The Prophet is in play, and no one holds a Faithful card.";
}

// Call to Pilgrimage (345)

function getPilgrimageOptions(player) {
    // The suits of its Guild cards: [{ resource, losses: [{ rival, cards }], value }]
    const suits = [...new Set(getPlayerGuildCards(player).filter(card => card != null && card.resource != null).map(card => card.resource))];
    return suits.map(resource => {
        const losses = players.filter(rival => rival !== player).map(rival => ({ rival: rival, cards: getPlayerGuildCards(rival).filter(card => card != null && card.resource == resource && !card.protected) }));
        return { resource: resource, losses: losses, value: losses.reduce((total, loss) => total + loss.cards.length * getRivalWeight(player, loss.rival), 0) };
    });
}

function choosePilgrimage(playerNumber, resource) {
    const player = getPlayer(playerNumber);
    const option = getPilgrimageOptions(player).find(item => item.resource == resource);
    const lines = option.losses.filter(loss => loss.cards.length > 0).map(loss => {
        discardGuildCards(loss.rival, loss.cards.map(card => card.number));
        return "Player " + loss.rival.number + " discards " + loss.cards.map(card => card.name).join(", ");
    });
    finishVox(player, preludeResourceNames[resource] + ": " + (lines.length > 0 ? lines.join(". ") + "." : "no Rival has a Guild card of that suit to discard.") + " Do the same on the table.");
}

// Blight Purge (348)

function getBlightTrophyCounts() {
    return players.map(player => getCampaignPlayer(player).blightTrophies || 0);
}

function getBlightStepsHtml(prefix) {
    // The steppers from the mock-up: each player's Blight Trophies, the last counts entered to start
    return "<span class=\"dealsteps\" data-blightsteps=\"" + prefix + "\">" + players.map(player => {
        const value = getCampaignPlayer(player).blightTrophies || 0;
        return "<span class=\"dealstep" + (value > 0 ? " on" : "") + "\"><small>" + getPlayerTag(player) + "</small>"
            + "<button class=\"btn resourcebutton resourceminus\" type=\"button\" id=\"" + prefix + "Minus_" + player.number + "\" onclick=\"stepBlightTrophies(this, -1)\" aria-label=\"One fewer\"><i class=\"bi bi-dash-lg\"></i></button>"
            + "<b data-blight=\"" + player.number + "\">" + value + "</b>"
            + "<button class=\"btn resourcebutton resourceplus\" type=\"button\" id=\"" + prefix + "Plus_" + player.number + "\" onclick=\"stepBlightTrophies(this, 1)\" aria-label=\"One more\"><i class=\"bi bi-plus-lg\"></i></button></span>";
    }).join("") + "</span>";
}

function stepBlightTrophies(button, change) {
    const step = button.closest(".dealstep");
    const count = step.querySelector("b");
    const value = Math.max(Number(count.textContent) + change, 0);
    count.textContent = value;
    step.classList.toggle("on", value > 0);
    const note = document.getElementById("blightPurgeNote");
    if (note != null) { note.innerHTML = getBlightPurgeNote(Number(note.dataset.player)); }
}

function readBlightTrophies(prefix) {
    // { number: count } from the steppers, kept as the start for next time
    const counts = {};
    document.querySelectorAll("[data-blightsteps=" + prefix + "] b[data-blight]").forEach(element => {
        counts[element.dataset.blight] = Number(element.textContent);
        getCampaignPlayer(getPlayer(Number(element.dataset.blight))).blightTrophies = Number(element.textContent);
    });
    return counts;
}

function getBlightPurgeNote(playerNumber) {
    const counts = {};
    document.querySelectorAll("[data-blightsteps=purge] b[data-blight]").forEach(element => { counts[element.dataset.blight] = Number(element.textContent); });
    const player = getPlayer(playerNumber);
    const rivals = players.filter(other => other !== player && (counts[other.number] || 0) > 0);
    return (player.isHuman ? "You gain" : "Player " + playerNumber + " gains") + " <b>" + 2 * (counts[playerNumber] || 0) + " Power</b>."
        + (rivals.length > 0 ? " " + tagPlayerNames(rivals.map(other => "Player " + other.number).join(" and ")) + " return" + (rivals.length == 1 ? "s" : "") + " their Blight Trophies to the supply." : "");
}

function applyBlightPurge(playerNumber) {
    const player = getPlayer(playerNumber);
    const counts = readBlightTrophies("purge");
    const gain = 2 * (counts[playerNumber] || 0);
    if (gain > 0) { setPlayerPower(player, player.powerValue + gain); }
    players.filter(other => other !== player && (counts[other.number] || 0) > 0).forEach(other => {
        adjustCounter(other, "trophies", -Math.min(counts[other.number], other.trophiesValue || 0));
        getCampaignPlayer(other).blightTrophies = 0;
    });
    players.forEach(showCampaignPanel);
    finishVox(player, "Gained " + gain + " Power; Rivals' Blight Trophies returned to the supply. Do the same on the table.");
}

// Feast Day (360)

function getFeastDayOptions(player) {
    // Rival cities with a Seat: [{ id, owner }]
    return getSystemIds().flatMap(id => getTokens(id).filter(token => token.kind == "seat" && token.owner != null && token.owner != player.number && getBuildings(id, token.owner, "city").length > 0)
        .map(token => ({ id: id, owner: token.owner })));
}

function chooseFeastDay(playerNumber, id) {
    const player = getPlayer(playerNumber);
    const seat = getTokens(id).find(token => token.kind == "seat" && token.owner != playerNumber);
    const owner = seat.owner;
    const damaged = getBuildings(id, owner, "city").some(building => building.damaged);
    removeBuilding(id, owner, "city");
    placeBuilding(id, playerNumber, "city", damaged);
    seat.owner = playerNumber;
    players.forEach(syncPanelFromBoard);
    finishVox(player, "Replaced Player " + owner + "'s city at " + getSystemName(id) + " with " + (player.isHuman ? "your" : "its") + " Loyal city: the Seat stays, so " + (player.isHuman ? "you're" : "it's") + " Lord of cluster " + getCluster(id) + ". Do the same on the table.");
}

// The Crises: done by the app, and the human players' choices in the Crises window

function applyFateVoxCrisesC(dice) {
    const done = {};
    const inCourt = number => courtMarket.some(entry => entry.number == number);
    if (inCourt(334)) { done[334] = applyExtortionCrisis(); }
    if (inCourt(341)) { done[341] = applyGolemWorshipCrisis(); }
    if (inCourt(344)) { done[344] = applyPlotToKidnapCrisis(); }
    if (inCourt(348)) { done[348] = "Each player gains 2 Power for each Blight Trophy they have. How many does each have? The app adds the Power when you press Done."; }
    if (inCourt(360)) { done[360] = "Scrap Feast Day and the agents on it."; }
    return done;
}

function getFateVoxCrisisExtra(number) {
    // What human players choose in the Crises window, under the card's step
    if (number == 348) { return getBlightStepsHtml("purgeCrisis"); }
    if (number != 341) { return getFateVoxCrisisExtraB(number); }
    return players.filter(player => player.isHuman && getGolems(player).length > 0).map(player => {
        const cities = getBoardBuildings(player.number, "city");
        if (cities.length == 0) { return "<div class=\"small text-secondary\">Player " + player.number + " has Golems but no Loyal city.</div>"; }
        return "<div class=\"small mb-1\">" + tagPlayerNames("Player " + player.number) + " has Golems: choose the Loyal city to return to your player board.</div>"
            + cities.map((city, index) => "<label class=\"d-flex align-items-center gap-2 small mb-1\"><input class=\"form-check-input m-0\" type=\"radio\" name=\"worshipCrisis" + player.number + "\" value=\"" + city.system + "\"" + (index == 0 ? " checked" : "") + ">" + getSystemName(city.system) + "</label>").join("");
    }).join("");
}

function applyFateVoxCrisisChoices() {
    // At the Crises window's Done (campvox.js applyHumanCrisisChoices)
    applyBlightPanicChoices();
    players.filter(player => player.isHuman).forEach(player => {
        const chosen = document.querySelector("#campaignBody input[name=worshipCrisis" + player.number + "]:checked");
        if (chosen != null) { showMessageToast("Golem Worship", returnCityToBoard(player, chosen.value) + ". Do the same on the table."); }
    });
    if (document.querySelector("[data-blightsteps=purgeCrisis]") != null) {
        const counts = readBlightTrophies("purgeCrisis");
        const lines = players.filter(player => (counts[player.number] || 0) > 0).map(player => {
            setPlayerPower(player, player.powerValue + 2 * counts[player.number]);
            return "Player " + player.number + " gains " + 2 * counts[player.number] + " Power";
        });
        if (lines.length > 0) { showMessageToast("Blight Purge", lines.join("<br>")); }
    }
    return true;
}

// When Secured

registerCampaignHook("voxCard", (player, card, choose, close) => {
    const number = card.number;
    if (![334, 341, 344, 345, 348, 360].includes(number)) { return undefined; }
    const human = player.isHuman;
    const n = player.number;
    if (number == 334) {
        const options = getExtortionOptions(player);
        if (options.length == 0) { choose("No Rival has a resource to steal", "", []); return true; }
        if (human) {
            const rivals = [...new Set(options.map(option => option.rival))];
            renderVoxBody(choose, card, "<div class=\"turnlabel\">Steal 1 resource from</div>" + rivals.map(rival => "<div class=\"mb-1\">Player " + rival.number + "</div><div class=\"d-flex flex-wrap gap-2 mb-2\">"
                + options.filter(option => option.rival === rival).map(option => "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"extortion_" + rival.number + "_" + option.resource + "\" onclick=\"stealExtortion(" + n + ", " + rival.number + ", '" + option.resource + "')\" aria-label=\"" + preludeResourceNames[option.resource] + "\">" + getGameIcon(option.resource) + " " + option.count + "</button>").join("") + "</div>").join(""));
            return true;
        }
        const pick = options.sort((a, b) => b.value - a.value)[0];
        mustChoose(choose, "Steal 1 " + preludeResourceNames[pick.resource] + " from Player " + pick.rival.number, getResourceNeed(player, pick.resource) == 2 ? "For an ambition it's chasing." : pick.rival === getLeader(player) ? "From the leader." : "What it needs most.",
            [{ label: "Done", run: () => stealExtortion(n, pick.rival.number, pick.resource) }]);
        return true;
    }
    if (number == 341) {
        const list = getHeldGolemList();
        if (list.length == 0) { choose("No one holds a Golem", "Take one on the table if there is one, and add it on the panel.", []); return true; }
        if (human) {
            renderVoxBody(choose, card, "<div class=\"turnlabel\">Take a Golem and flip it Awake</div><div class=\"d-grid gap-2 mb-2\">"
                + list.map(item => voxOption("takeGolemAwake(" + n + ", " + item.holder.number + ", " + item.index + ")", "worship_" + item.holder.number + "_" + item.index, getGolemName(item.golem),
                    (item.holder === player ? "Yours" : "Player " + item.holder.number + "'s") + (isOnHearth(item.holder, item.golem) ? ", on Golem Hearth" : "") + ", " + (item.golem.awake ? "Awake" : "Sleeping"))).join("") + "</div>");
            return true;
        }
        const pick = getBotGolemPick(player);
        if (pick == null) { choose("It keeps its Golems", "Its own are Awake already, and no Rival holds one.", []); return true; }
        mustChoose(choose, (pick.holder === player ? "Flip its " : "Take Player " + pick.holder.number + "'s ") + getGolemName(pick.golem) + " Awake", pick.holder === player ? "No Rival holds a Golem." : pick.holder === getLeader(player) ? "From the leader." : "An Awake Golem has an action.",
            [{ label: "Done", run: () => takeGolemAwake(n, pick.holder.number, pick.index) }]);
        return true;
    }
    if (number == 344) {
        const top = getHighestFaithful(discardPile);
        mustChoose(choose, top != null ? "Draw Faithful card " + top.number : "No Faithful card to draw", top != null ? "The highest in the action discard pile, then the pile is shuffled." : "There's none in the action discard pile.",
            [{ label: "Done", run: () => finishVox(player, applyPlotToKidnap(player)) }]);
        return true;
    }
    if (number == 345) {
        const options = getPilgrimageOptions(player);
        if (options.length == 0) { choose(human ? "You have no Guild card with a suit" : "It has no Guild card with a suit", "", []); return true; }
        const lossText = option => option.losses.map(loss => "Player " + loss.rival.number + (loss.cards.length > 0 ? " discards " + loss.cards.map(card => card.name).join(" and ") : " has none")).join("; ");
        if (human) {
            renderVoxBody(choose, card, "<div class=\"turnlabel\">Choose a suit</div><div class=\"d-grid gap-2 mb-2\">"
                + options.map(option => voxOption("choosePilgrimage(" + n + ", '" + option.resource + "')", "pilgrimage_" + option.resource, getGameIcon(option.resource) + " " + preludeResourceNames[option.resource], tagPlayerNames(lossText(option)))).join("") + "</div>");
            return true;
        }
        const pick = options.sort((a, b) => b.value - a.value)[0];
        mustChoose(choose, preludeResourceNames[pick.resource] + ": Rivals discard their " + preludeResourceNames[pick.resource] + " Guild cards", lossText(pick) + ".", [{ label: "Done", run: () => choosePilgrimage(n, pick.resource) }]);
        return true;
    }
    if (number == 348) {
        const html = "<p class=\"mb-2\">How many Blight Trophies does each player have?</p><div class=\"mb-2\">" + getBlightStepsHtml("purge") + "</div><div class=\"empirenote mb-2\" id=\"blightPurgeNote\" data-player=\"" + n + "\"></div>";
        if (human) {
            renderVoxBody(choose, card, html + "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"blightPurgeDone\" onclick=\"applyBlightPurge(" + n + ")\">Done</button>");
        } else {
            mustChoose(choose, "Gain 2 Power for each of its Blight Trophies", "Rivals return theirs to the supply. The app doesn't keep Blight Trophies apart from others: enter the counts.", [{ label: "Done", run: () => applyBlightPurge(n) }]);
            document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3").insertAdjacentHTML("beforebegin", html);
        }
        document.getElementById("blightPurgeNote").innerHTML = getBlightPurgeNote(n);
        return true;
    }
    // Feast Day (360): optional
    const options = getFeastDayOptions(player);
    if (options.length == 0) { choose("No Rival city has a Seat", "", []); return true; }
    if (human) {
        renderVoxBody(choose, card, "<div class=\"turnlabel\">Replace with your Loyal city</div><div class=\"d-grid gap-2 mb-2\">"
            + options.map(option => voxOption("chooseFeastDay(" + n + ", '" + option.id + "')", "feastDay_" + option.id, "Player " + option.owner + "'s city at " + getSystemName(option.id), "Cluster " + getCluster(option.id) + "'s Seat is on it: you become its Lord")).join("")
            + "</div><button type=\"button\" class=\"btn btn-link w-100\" id=\"feastDayNone\" onclick=\"finishVox(getPlayer(" + n + "), 'Feast Day: nothing replaced')\">Don't</button>");
        return true;
    }
    const pick = options.sort((a, b) => getBoardBuildings(null, "city").filter(city => getCluster(city.system) == getCluster(b.id)).length - getBoardBuildings(null, "city").filter(city => getCluster(city.system) == getCluster(a.id)).length)[0];
    choose("Replace Player " + pick.owner + "'s city at " + getSystemName(pick.id) + " with its own", "The Seat stays: it becomes Lord of cluster " + getCluster(pick.id) + ".", [{ label: "OK", run: () => chooseFeastDay(n, pick.id) }]);
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    switch (card.number) {
        case 334: return getExtortionOptions(player).length > 0;
        case 341: return getBotGolemPick(player) != null;
        case 344: return getHighestFaithful(discardPile) != null;
        case 345: return getPilgrimageOptions(player).some(option => option.value > 0);
        case 348: return (getCampaignPlayer(player).blightTrophies || 0) > 0;
        case 360: return getFeastDayOptions(player).length > 0;
        default: return undefined;
    }
});
// Group B (#259, 2026-12-04): reusing windows the app has, from the scans (sheets 8, 16, 40, 57):
// - 330 Empire Falls: you may move your agents from it to other Court cards (as Council Intrigue) /
//   if ▲ is rolled: all Regents become Outlaws, each Imperial ship is hit, and it's discarded
// - 336 Guilds Withdraw: each Rival buries 1 Guild card / if ⬢ or ▲, each player buries 1
// - 345 Call to Pilgrimage's Crisis: if ▲, each player discards 1 Guild card
// - 349 Blight Panic: destroy all damaged Blight in a cluster with your Loyal pieces, as Trophies /
//   each player returns 1 Loyal agent from the Court for each Blight at their Loyal building or Flagship
// Human players tick their Guild cards as for Diplomatic Fiasco (campvox.js, applied at the Crises
// window's Done) and choose Court cards for agents as for Council Intrigue

function getGuildDiscardHtml(player, prefix, verb) {
    // Ticks for 1 Guild card to bury or discard; protected ones can't go (rulebook p.27)
    const cards = getPlayerGuildCards(player).filter(card => card != null && !card.protected);
    if (cards.length == 0) { return "<div class=\"small text-secondary\">" + getPlayerTag(player) + " has no Guild card to " + verb + ".</div>"; }
    return "<div class=\"small mb-1\">" + getPlayerTag(player) + ": tick <b>1</b> Guild card to " + verb + ".</div>"
        + "<div data-fiasco=\"" + player.number + "\" data-over=\"1\" data-list=\"" + prefix + "\" data-verb=\"" + verb + "\" data-title=\"" + (guildDiscardTitles[prefix] || "") + "\">" + cards.map(card => "<label class=\"d-flex align-items-center gap-2 small mb-1\"><input class=\"form-check-input m-0\" type=\"checkbox\" id=\"" + prefix + card.number + "\" value=\"" + card.number + "\" onchange=\"syncGuildDiscardTicks()\">" + card.name + "</label>").join("") + "</div>"
        + (prefix == "pilgrimageCrisis" ? "<div class=\"small text-secondary d-none\" data-pilgrimagenone=\"" + player.number + "\">No other Guild card to discard.</div>" : "");
}

const guildDiscardTitles = { withdrawCrisis: "Guilds Withdraw", withdrawVox: "Guilds Withdraw", pilgrimageCrisis: "Call to Pilgrimage" };

function syncGuildDiscardTicks() {
    // In the Crises window, Guilds Withdraw comes first: a card ticked to bury can't also be the
    // one Call to Pilgrimage discards. With none left, that list asks for none
    document.querySelectorAll("#campaignBody [data-list=pilgrimageCrisis]").forEach(list => {
        const playerNumber = list.dataset.fiasco;
        const first = document.querySelector("#campaignBody [data-list=withdrawCrisis][data-fiasco=\"" + playerNumber + "\"]");
        const buried = first == null ? [] : [...first.querySelectorAll("input:checked")].map(box => box.value);
        let left = 0;
        list.querySelectorAll("input").forEach(box => {
            const taken = buried.includes(box.value);
            if (taken) { box.checked = false; }
            box.disabled = taken;
            box.closest("label").classList.toggle("text-decoration-line-through", taken);
            box.closest("label").classList.toggle("text-secondary", taken);
            if (!taken) { left++; }
        });
        list.dataset.over = Math.min(1, left);
        const none = document.querySelector("#campaignBody [data-pilgrimagenone=\"" + playerNumber + "\"]");
        if (none != null) { none.classList.toggle("d-none", left > 0); }
    });
}

function applyBotGuildDiscard(player, verb) {
    // The one it needs least; null if it has none it can lose
    const cards = getPlayerGuildCards(player).filter(card => card != null && !card.protected);
    if (cards.length == 0) { return null; }
    const going = getBotFiascoDiscards(player, { cards: cards, over: 1 });
    discardGuildCards(player, going.map(card => card.number));
    return "Player " + player.number + " " + verb + "s " + going[0].name;
}

// Empire Falls (330): the agents its securer had on it (courtcards.js sets intrigueAgents)

function applyEmpireFallsCrisis(dice) {
    if (dice.symbol != 0) { return "&#9650; wasn't rolled, so nothing happens."; }
    const regents = players.filter(isRegent);
    regents.forEach(player => applyTitle(player.number, "outlaw"));
    const hits = getClustersInPlay().flatMap(applyImperialHits);
    players.forEach(syncPanelFromBoard);
    return (regents.length > 0 ? "Players " + regents.map(player => player.number).join(", ") + " become Outlaws: flip their titles. " : "")
        + (hits.length > 0 ? "Hit each Imperial ship: " + hits.join("; ") + "." : "There are no Imperial ships to hit.") + " Discard Empire Falls.";
}

// Blight Panic (349)

function applyBlightPanic(player, cluster) {
    const ids = getClusterSystems(cluster).filter(id => hasBlight(id) && getBlight(id).damaged > 0);
    const count = ids.reduce((total, id) => total + getBlight(id).damaged, 0);
    ids.forEach(id => setBlight(id, getBlight(id).fresh, 0));
    if (count > 0) {
        adjustCounter(player, "trophies", count);
        getCampaignPlayer(player).blightTrophies = (getCampaignPlayer(player).blightTrophies || 0) + count;
    }
    players.forEach(syncPanelFromBoard);
    SaveAllSettings();
    return "Destroyed " + count + " damaged Blight in cluster " + cluster + ", taken as Trophies. Do the same on the table.";
}

function getBlightPanicCount(player) {
    // Blight at its Loyal buildings or Flagship
    return getSystemIds().filter(id => getBuildings(id, player.number).length > 0 || (getSystem(id).flagships || []).some(flagship => flagship.owner == player.number))
        .reduce((total, id) => total + getBlight(id).fresh + getBlight(id).damaged, 0);
}

function returnBotCourtAgents(player, count) {
    // From the Court cards it wants least
    const returned = [];
    for (let step = 0; step < count; step++) {
        const entry = courtMarket.filter(item => getMarketAgents(item, player) > 0).sort((a, b) => getMarketCardValue(player, a) - getMarketCardValue(player, b))[0];
        if (entry == null) { break; }
        entry.agents[player.number] -= 1;
        returned.push(getCourtCard(entry.number).name);
    }
    return returned;
}

function applyBlightPanicCrisis() {
    // Bots now; human players choose the Court cards in the Crises window
    const lines = getTurnOrder().filter(player => !player.isHuman).map(player => {
        const count = getBlightPanicCount(player);
        if (count == 0) { return null; }
        const returned = returnBotCourtAgents(player, count);
        return "Player " + player.number + " has " + count + " Blight at its buildings: returns " + (returned.length > 0 ? returned.length + " agent" + (returned.length == 1 ? "" : "s") + " from " + returned.join(", ") : "no agents (none in the Court)");
    }).filter(line => line != null);
    refreshTurnSummary();
    return lines.length > 0 ? lines.join(". ") + "." : "No bot has Blight at its buildings.";
}

function getBlightPanicHumanHtml(player) {
    // A select for each agent to return, as Council Intrigue's
    const count = getBlightPanicCount(player);
    const entries = courtMarket.filter(entry => getMarketAgents(entry, player) > 0);
    if (count == 0) { return ""; }
    if (entries.length == 0) { return "<div class=\"small text-secondary\">Player " + player.number + " has " + count + " Blight at their buildings, but no agents in the Court.</div>"; }
    const total = entries.reduce((sum, entry) => sum + getMarketAgents(entry, player), 0);
    const options = entries.map(entry => "<option value=\"" + entry.number + "\">" + getCourtCard(entry.number).name + " (" + getMarketAgents(entry, player) + ")</option>").join("");
    return "<div class=\"small mb-1\">" + tagPlayerNames("Player " + player.number) + " has " + count + " Blight at their buildings: return " + Math.min(count, total) + " agent" + (Math.min(count, total) == 1 ? "" : "s") + " from:</div>"
        + Array.from({ length: Math.min(count, total) }, (_, index) => "<select class=\"form-select form-select-sm mb-1\" data-panic=\"" + player.number + "\" aria-label=\"Agent " + (index + 1) + "\">" + options + "</select>").join("");
}

// The Crises (fatevox.js applyFateVoxCrises): { number: line, leaving: [numbers] }

function applyFateVoxCrisesB(dice) {
    const done = { leaving: [] };
    const inCourt = number => courtMarket.some(entry => entry.number == number);
    if (inCourt(330)) { done[330] = applyEmpireFallsCrisis(dice); if (dice.symbol == 0) { done.leaving.push(330); } }
    if (inCourt(336)) {
        if (dice.symbol == 0 || dice.symbol == 1) {
            const lines = getTurnOrder().filter(player => !player.isHuman).map(player => applyBotGuildDiscard(player, "burie")).filter(line => line != null);
            done[336] = (lines.length > 0 ? lines.join(". ") + "." : "No bot has a Guild card to bury.") + " Bury Guilds Withdraw.";
        } else { done[336] = "Neither &#11042; nor &#9650; was rolled. Bury Guilds Withdraw."; }
    }
    if (inCourt(345)) {
        if (dice.symbol == 0) {
            const lines = getTurnOrder().filter(player => !player.isHuman).map(player => applyBotGuildDiscard(player, "discard")).filter(line => line != null);
            done[345] = lines.length > 0 ? lines.join(". ") + "." : "No bot has a Guild card to discard.";
        } else { done[345] = "&#9650; wasn't rolled, so nothing happens."; }
    }
    if (inCourt(349)) { done[349] = applyBlightPanicCrisis(); }
    return done;
}

function getFateVoxCrisisExtraB(number) {
    // A human player's part in the Crises window (dice: the window's)
    const dice = roundEvent != null ? roundEvent.dice : null;
    const humans = getTurnOrder().filter(player => player.isHuman);
    if (number == 336 && dice != null && (dice.symbol == 0 || dice.symbol == 1)) { return humans.map(player => getGuildDiscardHtml(player, "withdrawCrisis", "bury")).join(""); }
    if (number == 345 && dice != null && dice.symbol == 0) { return humans.map(player => getGuildDiscardHtml(player, "pilgrimageCrisis", "discard")).join(""); }
    if (number == 349) { return humans.map(getBlightPanicHumanHtml).join(""); }
    return "";
}

function applyBlightPanicChoices() {
    // At the Crises window's Done: the agents human players return
    document.querySelectorAll("#campaignBody select[data-panic]").forEach(select => {
        const player = getPlayer(Number(select.dataset.panic));
        const entry = courtMarket.find(item => item.number == Number(select.value));
        if (entry != null && getMarketAgents(entry, player) > 0) { entry.agents[player.number] -= 1; }
    });
    refreshTurnSummary();
}

registerCampaignHook("voxCard", (player, card, choose, close) => {
    const number = card.number;
    if (![330, 336, 349].includes(number)) { return undefined; }
    const human = player.isHuman;
    const n = player.number;
    if (number == 330) {
        if (intrigueAgents == 0) { choose(human ? "No agents of yours to move" : "No agents to move", "", []); return true; }
        if (!human) {
            const targets = getInfluenceSequence(player, intrigueAgents);
            if (targets.length == 0) { choose("Its agents go back to its supply", "No Court card is worth one now.", []); return true; }
            choose("Move " + targets.length + " agent" + (targets.length == 1 ? "" : "s") + ": " + targets.map(entry => getCourtCard(entry.number).name).join(", "), "Where an agent does it most good.",
                [{ label: "Move them", run: () => { placeIntrigueAgents(player, targets); finishVox(player, "Moved its agents from Empire Falls to " + targets.map(entry => getCourtCard(entry.number).name).join(", ") + ". Do the same on the table."); } }]);
            return true;
        }
        choose("Move your " + intrigueAgents + " agent" + (intrigueAgents == 1 ? "" : "s"), "To other Court cards, or back to your supply.",
            [{ label: "Move them", run: () => {
                const entries = [...document.querySelectorAll("#guildBody select[data-intrigue]")].map(select => courtMarket.find(entry => entry.number == Number(select.value))).filter(entry => entry != null);
                placeIntrigueAgents(player, entries);
                finishVox(player, entries.length > 0 ? "Moved agents to " + entries.map(entry => getCourtCard(entry.number).name).join(", ") : "Agents back to your supply");
            } }]);
        const options = "<option value=\"\">Back to your supply</option>" + courtMarket.filter(entry => entry.number != 330).map(entry => "<option value=\"" + entry.number + "\">" + getCourtCard(entry.number).name + "</option>").join("");
        document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3").insertAdjacentHTML("beforebegin", Array.from({ length: intrigueAgents }, (_, index) => "<select class=\"form-select form-select-sm mb-1\" data-intrigue=\"" + index + "\" aria-label=\"Agent " + (index + 1) + "\">" + options + "</select>").join(""));
        return true;
    }
    if (number == 336) {
        // Not optional: Rivals bury 1 each, bots now and human players' ticks
        const rivals = players.filter(other => other !== player);
        mustChoose(choose, "Each Rival buries 1 Guild card", "Protected ones can't be buried.", [{ label: "Done", run: () => {
            for (const container of document.querySelectorAll("#guildBody [data-fiasco]")) {
                const ticked = readHumanFiasco(container);
                if (ticked.numbers.length != 1) { showMessageToast("Guilds Withdraw", "Player " + ticked.player.number + ": tick 1 card."); return; }
            }
            const lines = rivals.filter(other => !other.isHuman).map(other => applyBotGuildDiscard(other, "burie")).filter(line => line != null);
            document.querySelectorAll("#guildBody [data-fiasco]").forEach(container => { const ticked = readHumanFiasco(container); discardGuildCards(ticked.player, ticked.numbers); lines.push("Player " + ticked.player.number + " buries " + ticked.numbers.map(number => getCourtCard(number).name).join(", ")); });
            finishVox(player, (lines.length > 0 ? lines.join("<br>") : "No Rival had a Guild card to bury") + ". Do the same on the table.");
        } }]);
        const humans = rivals.filter(other => other.isHuman);
        if (humans.length > 0) { document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3").insertAdjacentHTML("beforebegin", humans.map(other => getGuildDiscardHtml(other, "withdrawVox", "bury")).join("")); }
        return true;
    }
    // Blight Panic (349): not optional
    const clusters = getLoomsClusters(player);
    if (clusters.length == 0) { choose("No damaged Blight to destroy", "None in a cluster with " + (human ? "your" : "its") + " Loyal pieces.", []); return true; }
    if (human) {
        mustChoose(choose, "Destroy the damaged Blight in a cluster", "One with your Loyal pieces. You take them as Trophies.", clusters.map(option => ({ label: "Cluster " + option.cluster + " (" + option.damaged + ")", run: () => finishVox(player, applyBlightPanic(player, option.cluster)) })));
        return true;
    }
    mustChoose(choose, "Destroy the damaged Blight in cluster " + clusters[0].cluster, "The most there (" + clusters[0].damaged + ") of the clusters with its Loyal pieces, taken as Trophies.", [{ label: "Done", run: () => finishVox(player, applyBlightPanic(player, clusters[0].cluster)) }]);
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    switch (card.number) {
        case 330: { const entry = courtMarket.find(item => item.number == 330); return entry != null && getMarketAgents(entry, player) > 0; }
        case 336: return players.some(other => other !== player && getPlayerGuildCards(other).some(item => item != null && !item.protected));
        case 349: return getLoomsClusters(player).length > 0;
        default: return undefined;
    }
});
// Group D (#259, 2026-12-04), from the scans (sheets 9, 10, 40) and the user's rulings:
// - 335 Guild Fair: return the Rival agents on the Court's Guild cards, then secure all the Guild
//   cards you can / everyone secures all the Guild cards they can now (Rival agents captured)
// - 347 Planet-Eater Loose: roll 1 skirmish die per agent on it, every player's (the user); with 3+
//   hits gain 3 Power, draw the bottom card of the action discard pile, bury it, otherwise it and its
//   agents stay / roll the event die again: the same symbol breaks the rolled planet as Breaking
//   Worlds, with no Rival battles and always (the user): Outrage, buildings destroyed, that type's
//   Refugees on top of the Court deck (on the table), its Guild cards scrapped from the Court

function getGuildFairPlan(player) {
    // { returned: [{ rival, count, name }], secured: [entry], staying: [names] }
    const guilds = courtMarket.filter(entry => getCourtCard(entry.number) != null && getCourtCard(entry.number).type == "guild");
    const returned = guilds.flatMap(entry => players.filter(rival => rival !== player && getMarketAgents(entry, rival) > 0)
        .map(rival => ({ rival: rival, count: getMarketAgents(entry, rival), name: getCourtCard(entry.number).name })));
    const can = entry => getMarketAgents(entry, player) > 0 && !isParanoidBlocked(entry, player) && !isMarketCardClosed(entry);
    return { returned: returned, secured: guilds.filter(can), staying: guilds.filter(entry => !can(entry)).map(entry => getCourtCard(entry.number).name) };
}

function takeGuildEntry(player, entry) {
    // Secure a Guild card in the Court: its agents leave it (Rival ones captured), attached cards come too
    const rivals = players.filter(rival => rival !== player && getMarketAgents(entry, rival) > 0).map(rival => "Player " + rival.number + "'s " + getMarketAgents(entry, rival));
    const captured = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
    if (captured > 0) { recordCapturedAgents(entry, player, "agentsCaptive"); adjustCounter(player, "captives", captured); }
    const attached = takeAttachedCards(player, entry);
    player.guildCards.push(entry.number);
    entry.agents = {};
    showGuildCardsRow(player);
    return getCourtCard(entry.number).name + (attached.length > 0 ? " (with " + attached.join(" and ") + ")" : "") + (captured > 0 ? ", capturing " + rivals.join(" and ") + " agent" + (captured == 1 ? "" : "s") : "");
}

function applyGuildFair(playerNumber) {
    const player = getPlayer(playerNumber);
    const plan = getGuildFairPlan(player);
    courtMarket.filter(entry => getCourtCard(entry.number) != null && getCourtCard(entry.number).type == "guild")
        .forEach(entry => players.filter(rival => rival !== player).forEach(rival => { delete entry.agents[rival.number]; }));
    const names = plan.secured.map(entry => takeGuildEntry(player, entry));
    plan.secured.forEach(entry => removeFromMarket(entry.number));
    refreshTurnSummary();
    finishVox(player, (plan.returned.length > 0 ? "Rival agents on the Guild cards went back. " : "")
        + (names.length > 0 ? "Secured " + names.join(", ") + ". Add the replacements in the Court window." : "No Guild card to secure.") + " Do the same on the table.");
}

function getGuildFairHtml(player) {
    const plan = getGuildFairPlan(player);
    const you = player.isHuman ? "your" : "its";
    const list = items => "<ul class=\"small mb-2 ps-3\">" + items.map(item => "<li>" + item + "</li>").join("") + "</ul>";
    return (plan.returned.length > 0 ? "<div class=\"turnlabel\">Return Rival agents from the Guild cards</div>"
        + list(plan.returned.map(item => "Player " + item.rival.number + "'s " + item.count + " agent" + (item.count == 1 ? "" : "s") + " from " + item.name)) : "")
        + "<div class=\"turnlabel\">Then " + (player.isHuman ? "you secure" : "it secures") + "</div>"
        + (plan.secured.length > 0 ? list(plan.secured.map(entry => getCourtCard(entry.number).name + " (" + you + " " + getMarketAgents(entry, player) + " agent" + (getMarketAgents(entry, player) == 1 ? "" : "s") + " return" + (getMarketAgents(entry, player) == 1 ? "s" : "") + ")"))
            : "<div class=\"small mb-2\">Nothing: no Guild card in the Court has " + you + " agents.</div>")
        + (plan.staying.length > 0 && plan.secured.length > 0 ? "<div class=\"small text-secondary mb-2\">" + plan.staying.join(", ") + (plan.staying.length == 1 ? " has" : " have") + " none of " + you + " agents, so " + (plan.staying.length == 1 ? "it stays" : "they stay") + ".</div>" : "");
}

function applyGuildFairCrisis(gone = []) {
    // Each Guild card goes to whoever can secure it now (the most agents on it); they leave the Court.
    // gone: cards an earlier Crisis has already taken out
    const lines = [], leaving = [];
    courtMarket.filter(entry => !gone.includes(entry.number) && getCourtCard(entry.number) != null && getCourtCard(entry.number).type == "guild").forEach(entry => {
        const player = players.find(other => canSecureEntry(entry, other));
        if (player == null) { return; }
        lines.push("Player " + player.number + " secures " + takeGuildEntry(player, entry));
        leaving.push(entry.number);
    });
    refreshTurnSummary();
    return { line: (lines.length > 0 ? lines.join(". ") + "." : "No one can secure a Guild card.") + " Bury Guild Fair.", leaving: leaving };
}

// Planet-Eater Loose (347)

function getPlanetEaterAgents(entry) {
    // Every player's agents on it (the user)
    return players.map(player => ({ player: player, count: getMarketAgents(entry, player) })).filter(item => item.count > 0);
}

function getAtLeastThreeChance(dice) {
    // Skirmish dice: half the faces hit
    const ways = (n, k) => { let result = 1; for (let i = 1; i <= k; i++) { result = result * (n - k + i) / i; } return result; };
    let below = 0;
    for (let hits = 0; hits < 3 && hits <= dice; hits++) { below += ways(dice, hits) * Math.pow(0.5, dice); }
    return 1 - below;
}

registerCampaignHook("secureFirst", (entry, player) => {
    if (entry.number != 347) { return undefined; }
    // It stays in the Court until the roll says otherwise: its window decides
    const card = getCourtCard(347);
    const show = () => { showVoxForPlayer(player, card); if (!player.isHuman) { bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show(); } };
    const court = document.getElementById("courtModal");
    if (court.classList.contains("show")) { court.addEventListener('hidden.bs.modal', show, { once: true }); bootstrap.Modal.getOrCreateInstance(court).hide(); } else { show(); }
    return true;
});

function resolvePlanetEater(playerNumber, success) {
    const player = getPlayer(playerNumber);
    const entry = courtMarket.find(item => item.number == 347);
    if (!success || entry == null) { finishVox(player, "Fewer than 3 hits: Planet-Eater Loose and all its agents stay in the Court."); return; }
    const captured = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
    recordCapturedAgents(entry, player, "agentsCaptive");
    adjustCounter(player, "captives", captured);
    const attached = takeAttachedCards(player, entry);
    removeFromMarket(347);
    setPlayerPower(player, player.powerValue + 3);
    const bottom = discardPile[0];
    if (bottom != null) { drawCardIntoHand(player, bottom); createCardButtonsForHumanPlayer(); }
    // A bot's hand stays hidden (#236)
    const drew = bottom == null ? "The action discard pile is empty: nothing to draw" : player.isHuman ? "Drew " + getCardLabel(bottom) + " from the bottom of the action discard pile" : "Drew the bottom card of the action discard pile";
    refreshTurnSummary();
    finishVox(player, "3 or more hits: gained 3 Power. " + drew + ". Bury Planet-Eater Loose"
        + (captured > 0 ? ", capturing " + captured + " agent" + (captured == 1 ? "" : "s") : "") + (attached.length > 0 ? ", with " + attached.join(" and ") : "") + ". Add its replacement to the market. Do the same on the table.");
}

const refugeeCards = { materials: "Forgeworld Refugees", fuel: "Blazeworld Refugees", weapons: "Deadworld Refugees", relics: "Lostworld Refugees", psionics: "Heartworld Refugees" };

function applyPlanetEaterCrisis(dice, gone = []) {
    const again = rollPlanetSymbol();
    const rolled = "Rolled the event die again: " + planetSymbols[again];
    if (again != dice.symbol) { return { line: rolled + ", not the same symbol, so nothing happens.", leaving: [] }; }
    const id = dice.cluster + diceSymbolLetters[dice.symbol];
    if (getSystem(id) == null) { return { line: rolled + ", the same symbol, but the rolled planet isn't in play.", leaving: [] }; }
    if (!getTokens(id).some(token => token.kind == "brokenWorld")) { addToken(id, "brokenWorld", null); }
    const resource = getPlanetResource(id);
    const name = preludeResourceNames[resource];
    // Outrage discards that type's Guild cards (slots.js provokeOutrage): name them
    const lost = players.map(player => ({ player: player, cards: getPlayerGuildCards(player).filter(card => card != null && card.resource == resource && !card.keepOnOutrage) })).filter(item => item.cards.length > 0);
    players.forEach(player => provokeOutrage(player, resource));
    const destroyed = getBuildings(id).slice().map(building => {
        removeBuilding(id, building.owner, building.kind);
        return (typeof building.owner == "number" ? "Player " + building.owner + "'s " : "a Free ") + building.kind;
    });
    players.forEach(syncPanelFromBoard);
    // That type's Guild cards in the Court are scrapped; their agents go back
    const scrapped = courtMarket.filter(entry => { const card = getCourtCard(entry.number); return !gone.includes(entry.number) && card != null && card.type == "guild" && card.resource == resource; });
    scrapped.forEach(entry => getCourtDeck().changes.push({ number: entry.number, copies: -1, from: "Scrapped by Planet-Eater Loose" }));
    refreshTurnSummary();
    return { line: rolled + ", the same symbol. A Broken World goes on " + getSystemName(id) + " (no building slots from now on). Everyone Provokes " + name + " Outrage" + (lost.length > 0 ? " (" + lost.map(item => "Player " + item.player.number + " discards " + item.cards.map(card => card.name).join(" and ")).join("; ") + ")" : "") + ". "
        + (destroyed.length > 0 ? "Destroyed there, no Trophies: " + destroyed.join(", ") + ". " : "No buildings there to destroy. ")
        + "Put " + refugeeCards[resource] + " on top of the Court deck. "
        + (scrapped.length > 0 ? "Scrapped from the Court: " + scrapped.map(entry => getCourtCard(entry.number).name).join(", ") + " (their agents return)." : "No " + name + " Guild card in the Court to scrap."),
        leaving: scrapped.map(entry => entry.number) };
}

function applyFateVoxCrisesD(dice) {
    const done = { leaving: [] };
    // Left to right: a card one has taken out, the next leaves alone
    courtMarket.filter(entry => entry.number == 335 || entry.number == 347).map(entry => entry.number).forEach(number => {
        const result = number == 335 ? applyGuildFairCrisis(done.leaving) : applyPlanetEaterCrisis(dice, done.leaving);
        done[number] = result.line;
        done.leaving.push(...result.leaving);
    });
    return done;
}

registerCampaignHook("voxCard", (player, card, choose, close) => {
    const number = card.number;
    if (![335, 347].includes(number)) { return undefined; }
    const n = player.number;
    if (number == 335) {
        // Not optional, and nothing to choose: what happens, then Done
        if (player.isHuman) {
            renderVoxBody(choose, card, getGuildFairHtml(player) + "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"guildFairDone\" onclick=\"applyGuildFair(" + n + ")\">Done</button>");
            return true;
        }
        const plan = getGuildFairPlan(player);
        mustChoose(choose, plan.secured.length > 0 ? "Secure " + plan.secured.map(entry => getCourtCard(entry.number).name).join(", ") : "No Guild card to secure", "Rival agents on the Guild cards go back first.", [{ label: "Done", run: () => applyGuildFair(n) }]);
        document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3").insertAdjacentHTML("beforebegin", "<div class=\"mt-2\">" + tagPlayerNames(getGuildFairHtml(player)) + "</div>");
        return true;
    }
    // Planet-Eater Loose: the dice are rolled at the table, for bots too
    const entry = courtMarket.find(item => item.number == 347);
    if (entry == null) { choose("It isn't in the Court", "", []); return true; }
    const agents = getPlanetEaterAgents(entry);
    const dice = agents.reduce((total, item) => total + item.count, 0);
    const own = item => item.player === player ? (player.isHuman ? "your " : "its ") + item.count : item.player.isHuman && !player.isHuman ? "your " + item.count : "Player " + item.player.number + "'s " + item.count;
    const rivals = agents.filter(item => item.player !== player);
    const capture = rivals.length > 0 ? " " + (player.isHuman ? "Your agents return; capture " : "It captures ") + rivals.map(item => item.player.isHuman && !player.isHuman ? "your agents" : "Player " + item.player.number + "'s").join(" and ") + "." : "";
    const options = "<div class=\"d-grid gap-2 mb-2 mt-2\">"
        + voxOption("resolvePlanetEater(" + n + ", true)", "planetEaterHit", "3 or more hits", player.isHuman ? "Gain 3 Power, draw the bottom card of the action discard pile" + (discardPile[0] != null ? " (" + getCardLabel(discardPile[0]) + ")" : "") + ", bury it." + capture : "It gains 3 Power and draws the bottom card of the action discard pile; buried." + capture)
        + voxOption("resolvePlanetEater(" + n + ", false)", "planetEaterMiss", "Fewer than 3", "Planet-Eater Loose and all its agents stay in the Court.") + "</div>";
    const count = dice + " skirmish " + (dice == 1 ? "die" : "dice");
    if (player.isHuman) {
        renderVoxBody(choose, card, "<p class=\"mb-2\">Roll <b>" + count + "</b>, one for each agent on it: " + agents.map(own).join(", ") + ". How many hits?</p>" + options);
        return true;
    }
    choose("Roll " + count + " for it", "One for each agent on it: " + agents.map(own).join(", ") + ". Roll them at the table.", []);
    const row = document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3");
    if (row != null) { row.outerHTML = tagPlayerNames(options); }
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    switch (card.number) {
        case 335: return getGuildFairPlan(player).secured.length > 0;
        case 347: {
            // Worth a Secure once 3 hits are likely enough: the card stays if not
            const entry = courtMarket.find(item => item.number == 347);
            return entry != null && getAtLeastThreeChance(getPlanetEaterAgents(entry).reduce((total, item) => total + item.count, 0)) >= 0.3;
        }
        default: return undefined;
    }
});
