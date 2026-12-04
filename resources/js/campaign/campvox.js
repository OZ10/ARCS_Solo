// Blighted Reach campaign (#85): its Vox cards' When Secured (#267) and Court Crises (#269), carried out
// by the app for human players and bots alike, as the base game's Vox cards are (vox.js):
// - 102 Council Intrigue: flip the Imperial Council to In Session; move your agents from it to other Court cards
// - 103 Diplomatic Fiasco: Rivals resolve its Crisis (discard Guild cards down to their agents in supply)
// - 104 Song of Freedom: replace a Loyal or Rival city you control with a Free city, then you may seize
// - 105 Blight Looms: destroy all damaged Blight in a cluster with your Loyal pieces
// A bot values each one by whether it can use it (market.js isVoxUsable).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// The rolled symbol on the event die, as the planets' letters (board.js planetLetters): ▲ a, ⬢ h, ☾ c
const diceSymbolLetters = ["a", "h", "c"];
// Council Intrigue: the agents its securer had on it, to move (set when it's secured)
let intrigueAgents = 0;

// Song of Freedom (104)

function getFreeableCities(player) {
    // Cities it controls that aren't Free: its own, and Rival cities in systems it controls
    return getSystemIds().flatMap(id => getBuildings(id, null, "city")
        .filter(city => city.owner != freeOwner && (city.owner == player.number || getControllerFor(id, player.number) == player.number))
        .map(city => ({ system: id, owner: city.owner })));
}

function canSeizeNow(player) {
    return !player.hasInitiative && !hasInitiativeBeenClaimedThisTurn;
}

function freeCity(city) {
    // The city becomes a Free city: the owner's goes back to their board
    removeBuilding(city.system, city.owner, "city");
    placeBuilding(city.system, freeOwner, "city");
    if (typeof city.owner == "number") { syncPanelFromBoard(getPlayer(city.owner)); }
    return (typeof city.owner == "number" ? "Player " + city.owner + "'s" : "The") + " city at " + getSystemName(city.system) + " is now a Free city";
}

function getBotSongCity(player) {
    // A Rival's city it controls, the leader's first; or, to seize the initiative, its own it needs least
    const leader = getLeader(player);
    const cities = getFreeableCities(player);
    const rival = cities.filter(city => city.owner != player.number).sort((a, b) => Number(getPlayer(b.owner) === leader) - Number(getPlayer(a.owner) === leader))[0];
    if (rival != null) { return { city: rival, why: "Player " + rival.owner + "'s city costs it nothing" + (getPlayer(rival.owner) === leader ? ", and they lead on Power" : "") + "." };}
    if (!canSeizeNow(player) || getBoardCities(player.number).length < 2) { return null; }
    const own = cities.filter(city => city.owner == player.number).sort((a, b) => getCityWorth(player, a.system) - getCityWorth(player, b.system))[0];
    return own == null ? null : { city: own, why: "The city it needs least, to seize the initiative." };
}

function applySong(player, city) {
    const lines = [freeCity(city)];
    if (canSeizeNow(player)) { seizeWithSong(player); lines.push("Player " + player.number + " seizes the initiative"); }
    SaveAllSettings();
    return lines.join(". ") + ". Shuffle Song of Freedom into the Court deck.";
}

// Blight Looms (105)

function getLoomsClusters(player) {
    // Clusters with its Loyal pieces and damaged Blight: [{ cluster, damaged }], most first
    const clusters = [...new Set(getSystemIds().filter(id => hasLoyalPiece(id, player.number)).map(getCluster))];
    return clusters.map(cluster => ({ cluster: cluster, damaged: getSystemIds().filter(id => getCluster(id) == cluster && hasBlight(id)).reduce((total, id) => total + getBlight(id).damaged, 0) }))
        .filter(option => option.damaged > 0).sort((a, b) => b.damaged - a.damaged);
}

function applyLooms(cluster) {
    getSystemIds().filter(id => getCluster(id) == cluster && hasBlight(id)).forEach(id => setBlight(id, getBlight(id).fresh, 0));
    players.forEach(syncPanelFromBoard);
    SaveAllSettings();
    return "Destroyed all damaged Blight in cluster " + cluster + ", on the app's board. Bury Blight Looms.";
}

function applyLoomsCrisis(dice) {
    // Repair all Blight in the rolled cluster; 1 damaged Blight at each planet of the rolled symbol without Blight
    const repaired = getSystemIds().filter(id => getCluster(id) == dice.cluster && hasBlight(id) && getBlight(id).damaged > 0);
    repaired.forEach(id => setBlight(id, getBlight(id).fresh + getBlight(id).damaged, 0));
    const placed = getSystemIds().filter(id => isPlanet(id) && id.endsWith(diceSymbolLetters[dice.symbol]) && !hasBlight(id));
    placed.forEach(id => setBlight(id, 0, 1));
    // As steps with the systems as chips (the user's mock-up); a save from before keeps its words
    const blight = "<i class=\"bi bi-virus\"></i>";
    const chips = ids => "<div class=\"stepchips\">" + ids.map(getStepChip).join("") + "</div>";
    return { html: (repaired.length > 0 ? getStepLine(blight, "<b>Flip to fresh</b>:") + chips(repaired) : getStepLine(blight, "No damaged Blight in cluster " + dice.cluster + " to repair"))
        + (placed.length > 0 ? getStepLine(blight, "<b>Place 1 damaged Blight</b> at:") + chips(placed) : getStepLine(blight, "Every planet of the rolled symbol has Blight already")),
        text: (repaired.length > 0 ? "Repaired the Blight at " + repaired.map(getSystemName).join(", ") + "." : "No damaged Blight in cluster " + dice.cluster + " to repair.")
        + " " + (placed.length > 0 ? "Placed 1 damaged Blight at " + placed.map(getSystemName).join(", ") + "." : "Every planet of the rolled symbol has Blight already.") };
}

// Diplomatic Fiasco (103)

function getFiasco(player) {
    // { over, cards }: how many Guild cards it must discard (protected ones count, but aren't
    // discarded), and those it can. null when the app can't count its agents (the Court not entered)
    const agents = getAgentsLeft(player);
    if (agents == null) { return null; }
    const held = getPlayerGuildCards(player).filter(card => card != null);
    const cards = held.filter(card => !card.protected);
    return { over: Math.min(Math.max(held.length - agents, 0), cards.length), agents: agents, cards: cards };
}

function getBotFiascoDiscards(player, fiasco) {
    // The cards it needs least: the resource it needs least first
    return fiasco.cards.slice().sort((a, b) => getResourceNeed(player, a.resource) - getResourceNeed(player, b.resource)).slice(0, fiasco.over);
}

function discardGuildCards(player, numbers) {
    player.guildCards = (player.guildCards || []).filter(number => !numbers.includes(number));
    showGuildCardsRow(player);
}

function applyBotFiasco(player) {
    // A bot resolves it: returns what it did, or null if it has nothing to discard
    const fiasco = getFiasco(player);
    if (fiasco == null || fiasco.over == 0) { return null; }
    const going = getBotFiascoDiscards(player, fiasco);
    discardGuildCards(player, going.map(card => card.number));
    return "Player " + player.number + " has " + fiasco.agents + " agent" + (fiasco.agents == 1 ? "" : "s") + " in supply: discards " + going.map(card => card.name).join(", ");
}

function getHumanFiascoHtml(player, prefix) {
    // Ticks for a human player's discards: prefix + number as each box's id
    const fiasco = getFiasco(player);
    if (fiasco == null) { return "<div class=\"small\">Player " + player.number + ": discard Guild cards until you have as many as agents in your supply (protected ones count but stay).</div>"; }
    if (fiasco.over == 0) { return "<div class=\"small text-secondary\">Player " + player.number + " has " + fiasco.agents + " agents in supply: nothing to discard.</div>"; }
    return "<div class=\"small mb-1\">Player " + player.number + " has " + fiasco.agents + " agent" + (fiasco.agents == 1 ? "" : "s") + " in supply: tick <b>" + fiasco.over + "</b> Guild card" + (fiasco.over == 1 ? "" : "s") + " to discard.</div>"
        + "<div data-fiasco=\"" + player.number + "\" data-over=\"" + fiasco.over + "\">" + fiasco.cards.map(card => "<label class=\"d-flex align-items-center gap-2 small mb-1\"><input class=\"form-check-input m-0\" type=\"checkbox\" id=\"" + prefix + card.number + "\" value=\"" + card.number + "\">" + card.name + "</label>").join("") + "</div>";
}

function readHumanFiasco(container) {
    // { player, numbers, over } from a human player's ticks, or null with none asked
    if (container == null) { return null; }
    return { player: getPlayer(Number(container.dataset.fiasco)), over: Number(container.dataset.over), numbers: [...container.querySelectorAll("input:checked")].map(box => Number(box.value)) };
}

// Council Intrigue (102)

function placeIntrigueAgents(player, entries) {
    entries.forEach(entry => { entry.agents[player.number] = getMarketAgents(entry, player) + 1; });
    refreshTurnSummary();
    SaveAllSettings();
}

// When Secured: a bot's decision, or a human player's window (vox.js showVoxCard and showHumanVox)

registerCampaignHook("voxCard", (player, card, choose, close) => {
    if (![102, 103, 104, 105].includes(card.number)) { return undefined; }
    const human = player.isHuman;
    const you = human ? "you" : "it";
    switch (card.number) {
        case 102: {
            if (intrigueAgents == 0) { choose(human ? "No agents of yours to move" : "No agents to move", "The Imperial Council is In Session again.", []); break; }
            if (!human) {
                const targets = getInfluenceSequence(player, intrigueAgents);
                if (targets.length == 0) { choose("Its agents go back to its supply", "No Court card is worth one now. The Imperial Council is In Session again.", []); break; }
                choose("Move " + targets.length + " agent" + (targets.length == 1 ? "" : "s") + ": " + targets.map(entry => getCourtCard(entry.number).name).join(", "), "Where an agent does it most good. The Imperial Council is In Session again.",
                    [{ label: "Move them", run: () => { placeIntrigueAgents(player, targets); finishVox(player, "Moved its agents from Council Intrigue to " + targets.map(entry => getCourtCard(entry.number).name).join(", ")); } }]);
                break;
            }
            choose("Move your " + intrigueAgents + " agent" + (intrigueAgents == 1 ? "" : "s"), "To other Court cards (even the Council), or back to your supply. The Imperial Council is In Session again.",
                [{ label: "Move them", run: () => {
                    const entries = [...document.querySelectorAll("#guildBody select[data-intrigue]")].map(select => courtMarket.find(entry => entry.number == Number(select.value))).filter(entry => entry != null);
                    placeIntrigueAgents(player, entries);
                    finishVox(player, entries.length > 0 ? "Moved agents to " + entries.map(entry => getCourtCard(entry.number).name).join(", ") : "Agents back to your supply");
                } }]);
            const options = "<option value=\"\">Back to your supply</option>" + courtMarket.filter(entry => entry.number != 102).map(entry => "<option value=\"" + entry.number + "\">" + getCourtCard(entry.number).name + "</option>").join("");
            const row = document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3");
            row.insertAdjacentHTML("beforebegin", Array.from({ length: intrigueAgents }, (_, index) => "<select class=\"form-select form-select-sm mb-1\" data-intrigue=\"" + index + "\" aria-label=\"Agent " + (index + 1) + "\">" + options + "</select>").join(""));
            break;
        }
        case 103: {
            // Rivals resolve the Crisis: bots now, human players tick theirs
            const rivals = players.filter(other => other !== player);
            const humans = rivals.filter(other => other.isHuman);
            choose("Rivals discard Guild cards", "Each Rival with more Guild cards than agents in their supply discards down to that number. Protected cards count but stay. Bury this card.",
                [{ label: "Done", run: () => {
                    const results = rivals.filter(other => !other.isHuman).map(applyBotFiasco).filter(line => line != null);
                    for (const container of document.querySelectorAll("#guildBody [data-fiasco]")) {
                        const ticked = readHumanFiasco(container);
                        if (ticked.numbers.length != ticked.over) { showMessageToast("Diplomatic Fiasco", "Player " + ticked.player.number + ": tick " + ticked.over + " card" + (ticked.over == 1 ? "" : "s") + "."); return; }
                        discardGuildCards(ticked.player, ticked.numbers);
                        results.push("Player " + ticked.player.number + " discards " + ticked.numbers.map(number => getCourtCard(number).name).join(", "));
                    }
                    finishVox(player, results.length > 0 ? results.join("<br>") : "No Rival had to discard");
                } }]);
            // Not optional: no "Don't"
            const row = document.querySelector("#guildBody .d-flex.flex-wrap.gap-2.mt-3");
            if (row.children.length > 1) { row.firstElementChild.remove(); }
            if (humans.length > 0) { row.insertAdjacentHTML("beforebegin", humans.map(other => getHumanFiascoHtml(other, "fiascoVox")).join("")); }
            break;
        }
        case 104: {
            const seize = canSeizeNow(player) ? " and seize the initiative" : "";
            if (human) {
                const cities = getFreeableCities(player);
                choose(cities.length > 0 ? "Replace a city you control with a Free city" + seize + "?" : "You control no city to replace", canSeizeNow(player) ? "" : "You can't seize the initiative now.",
                    cities.map(city => ({ label: (city.owner == player.number ? "Yours" : "Player " + city.owner + "'s") + " at " + getSystemName(city.system), run: () => finishVox(player, applySong(player, city)) })));
                break;
            }
            const pick = getBotSongCity(player);
            if (pick == null) { choose("It keeps the cities", getFreeableCities(player).length == 0 ? "It controls no city to replace." : "Seizing isn't possible now, so its own city isn't worth it.", []); break; }
            choose("Replace " + (pick.city.owner == player.number ? "its" : "Player " + pick.city.owner + "'s") + " city with a Free city" + seize, pick.why,
                [{ label: "Done", run: () => finishVox(player, applySong(player, pick.city)) }], pick.city.system);
            break;
        }
        case 105: {
            const clusters = getLoomsClusters(player);
            if (clusters.length == 0) { choose("No damaged Blight to destroy", "None in a cluster with " + (human ? "your" : "its") + " Loyal pieces.", []); break; }
            if (human) {
                choose("Destroy the damaged Blight in a cluster", "One with your Loyal pieces.", clusters.map(option => ({ label: "Cluster " + option.cluster + " (" + option.damaged + ")", run: () => finishVox(player, applyLooms(option.cluster)) })));
                break;
            }
            choose("Destroy the damaged Blight in cluster " + clusters[0].cluster, "The most there (" + clusters[0].damaged + ") of the clusters with its Loyal pieces.", [{ label: "Done", run: () => finishVox(player, applyLooms(clusters[0].cluster)) }]);
            break;
        }
    }
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    // Whether its When Secured would do anything for it now (market.js isVoxUsable)
    switch (card.number) {
        case 101: return getBestAmbitionToDeclare(player) != null && declaredAmbitions.length < 3;
        case 102: { const entry = courtMarket.find(item => item.number == 102); return isCouncilDecided() || (entry != null && getMarketAgents(entry, player) > 0); }
        case 103: return players.some(other => other !== player && (getFiasco(other) || { over: 0 }).over > 0);
        case 104: return getBotSongCity(player) != null;
        case 105: return getLoomsClusters(player).length > 0;
        default: return undefined;
    }
});

// The Court Crises (#269): what the app does, and what human players choose

function applyCourtCrises(dice) {
    // Once a Crisis (endofround.js startCrises): the bots' parts and the board. Returns { number: line }
    const done = {};
    if (courtMarket.some(entry => entry.number == 105)) { done[105] = applyLoomsCrisis(dice); }
    // Command Chaos (the Admiral, #284): Imperial Officers attached, Rogue Admirals back into the deck (acttwo.js)
    if (courtMarket.some(entry => entry.number == commandChaosNumber)) { done[commandChaosNumber] = applyCommandChaosCrisis(); }
    if (courtMarket.some(entry => entry.number == 103)) {
        const lines = getTurnOrder().filter(player => !player.isHuman).map(applyBotFiasco).filter(line => line != null);
        done[103] = lines.length > 0 ? lines.join(". ") + "." : "";
    }
    if (courtMarket.some(entry => entry.number == 104)) {
        const most = Math.max(...players.map(player => player.powerValue));
        done[104] = players.filter(player => player.powerValue == most && !player.isHuman).map(player => {
            const own = getBoardCities(player.number).sort((a, b) => getCityWorth(player, a.system) - getCityWorth(player, b.system))[0];
            return own == null ? "Player " + player.number + " has the most Power but no city." : freeCity({ system: own.system, owner: player.number }) + " (Player " + player.number + ", the most Power, its city it needs least)";
        }).join(". ");
    }
    players.forEach(syncPanelFromBoard);
    return done;
}

function getCourtCrisisHtml(card, done, step, doneStep) {
    // One Court card's Crisis in the window: done by the app, or with a human player's choice
    const line = done[card.number];
    switch (card.number) {
        case 101:
        case 102:
            return doneStep(card.name, card.number == 101 ? campaign.blightCrisis.populist : "The app flips the Imperial Council to In Session and moves the agents on this card onto it when you press Done. Do the same on the table.");
        case 105:
            // Laid out with the systems as chips (the user's mock-up)
            if (line != null && typeof line == "object") { return doneStep("<div class=\"stephead\">" + card.name.toUpperCase() + " <i class=\"bi bi-virus\"></i></div>", "", line.html + "<small class=\"d-block text-secondary\">Do the same on the table.</small>"); }
            return doneStep(card.name, line + " Do the same on the table.");
        case 103: {
            const humans = getTurnOrder().filter(player => player.isHuman);
            return doneStep(card.name, line || (humans.length == 0 ? "No bot had to discard." : ""), humans.map(player => getHumanFiascoHtml(player, "fiascoCrisis")).join(""));
        }
        case 104: {
            const most = Math.max(...players.map(player => player.powerValue));
            const humans = players.filter(player => player.powerValue == most && player.isHuman);
            const choices = humans.map(player => {
                const cities = getBoardCities(player.number);
                if (cities.length == 0) { return "<div class=\"small text-secondary\">Player " + player.number + " has the most Power but no city.</div>"; }
                return "<div class=\"small mb-1\">Player " + player.number + " has the most Power: choose the city that becomes a Free city.</div>"
                    + cities.map((city, index) => "<label class=\"d-flex align-items-center gap-2 small mb-1\"><input class=\"form-check-input m-0\" type=\"radio\" name=\"songCrisis" + player.number + "\" value=\"" + city.system + "\"" + (index == 0 ? " checked" : "") + ">" + getSystemName(city.system) + "</label>").join("");
            }).join("");
            return doneStep(card.name, line, choices);
        }
        case commandChaosNumber:
            return doneStep(card.name, (line || "") + " Do the same on the table.");
        default:
            return step(card.name, card.crisis);
    }
}

function applyHumanCrisisChoices() {
    // At Done: human players' discards (Diplomatic Fiasco) and cities (Song of Freedom). false if one is missing
    for (const container of document.querySelectorAll("#campaignBody [data-fiasco]")) {
        const ticked = readHumanFiasco(container);
        if (ticked.numbers.length != ticked.over) { showMessageToast("Diplomatic Fiasco", "Player " + ticked.player.number + ": tick " + ticked.over + " card" + (ticked.over == 1 ? "" : "s") + " to discard."); return false; }
    }
    document.querySelectorAll("#campaignBody [data-fiasco]").forEach(container => { const ticked = readHumanFiasco(container); discardGuildCards(ticked.player, ticked.numbers); });
    players.filter(player => player.isHuman).forEach(player => {
        const chosen = document.querySelector("#campaignBody input[name=songCrisis" + player.number + "]:checked");
        if (chosen != null) { showMessageToast("Song of Freedom", freeCity({ system: chosen.value, owner: player.number }) + ". Do the same on the table."); }
    });
    players.forEach(syncPanelFromBoard);
    return true;
}
