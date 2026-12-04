// Blighted Reach campaign: the Fates' Vox cards the app carries out itself, When Secured and in the
// Crises (#259). Read from the scans (sheets 7, 18, 27, 42, 43, 47). Group A:
// - 331 Political Intrigue: take 1 Favor from each Rival / Favors to the left, right or both
// - 337-340 Unstable Harvester, Seeker, Protector, Warrior: take that Golem, Awake / its holder's Crisis
// - 342 Terror Strike: destroy damaged pieces at planets matching any player's Outrage
// - 346 Against Hegemony: take the Banners you control as Trophies
// - 350 Itinerant Empaths: gain Psionic up to your empty resource slots
// The other Fate Vox cards are carried out on the table (courtdeck.js). Navy Reprisal and Imperial
// Defectors are in campvox.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Those that leave the Court after their Crisis (endofround.js finishCrises)
const fateVoxLeaving = [331, 342, 346, 350];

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
    return done;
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
