// Blighted Reach campaign (#85): the Magnate's Monopolies (Fate 3, Acts II and III). Gain Monopolies
// (Edict 20): for each resource type, a player with more than half of it in play takes its Monopoly.
// "In play" counts the supply too, usually 5, so 3 takes it (the user, 2026-12-09); the supply on
// the Monopoly card is what the players don't hold. Its holder adds that supply to the ambition but can't spend it, and
// in Summits giving that resource needs their consent (Monopoly Consent). War Profiteering: Warlord
// counts Weapons too. Tracked by the app (the user's option A and mock-ups M1-M2, 2026-12-09), so
// the Magnate's objective and its Act II Resolution are worked out, not asked.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// campaign.monopolies      - { resource: player number } for the Monopolies held
// campaign.monopolyScrapped - resources whose Monopoly was scrapped (the Magnate failed Act II)
// campaign.warProfiteering - Warlord counts Weapons (War Profiteering, F3 20)

const cartelFor = { materials: 3, fuel: 6, weapons: 305, psionics: 306, relics: 307 };

function isMonopolyInPlay() {
    return campaignMode && campaign != null && campaign.monopolies != null;
}

function getMonopolyHolder(resource) {
    if (!isMonopolyInPlay()) { return null; }
    const number = campaign.monopolies[resource];
    return number != null ? getPlayer(number) : null;
}

function getPlayerMonopolies(player) {
    return isMonopolyInPlay() ? preludeResources.filter(resource => campaign.monopolies[resource] == player.number) : [];
}

function getMonopolyAmbitionExtra(player, ambition) {
    // The supply on its Monopoly cards, for their ambitions; and War Profiteering's Weapons for Warlord
    if (campaign == null) { return 0; }
    const forAmbition = resource => resource == "weapons" ? ambition == "warlord" && campaign.warProfiteering : preludeAmbitions[resource] == ambition;
    const supply = getPlayerMonopolies(player).filter(forAmbition).reduce((total, resource) => total + getResourceSupply(resource), 0);
    const profit = ambition == "warlord" && campaign.warProfiteering ? player.weaponsValue + getGuildIconCount(player, "weapons") + getCartelSupply(player, "weapons") : 0;
    return supply + profit;
}

function getOutOfPlay(resource) {
    // 2 players: the resources on the ambition boxes are out of play (rulebook p.4). Tycoon's are
    // Fuel and Material together, so those two come from the out-of-play planets on the board
    // Resources scrapped with a Monopoly (Escape the Reach) have left the game
    const scrapped = (campaign.scrappedResources || {})[resource] || 0;
    if (players.length != 2) { return scrapped; }
    const box = { weapons: "warlord", relics: "keeper", psionics: "empath" }[resource];
    if (box != null) { return scrapped + (neutralCounts[box] || 0); }
    return scrapped + getAllSystemIds().filter(id => isPlanet(id) && !isSystemInPlay(id) && getPlanetResource(id) == resource).length;
}

function getMonopolyResults() {
    // Gain Monopolies: [{ resource, inPlay, held: [[player, count]], holder, taker, result }]. In play:
    // every token of the type, the supply too, less any out of play (the user, 2026-12-09: usually
    // 3 of 5 takes it, as the card says)
    return preludeResources.filter(resource => !(campaign.monopolyScrapped || []).includes(resource)).map(resource => {
        const held = players.filter(player => !player.isNeutral && player[resource + "Value"] > 0).map(player => [player, player[resource + "Value"]]);
        const inPlay = Math.max(resourceTokens - getOutOfPlay(resource), 0);
        const top = held.find(([, count]) => count * 2 > inPlay);
        const holder = getMonopolyHolder(resource);
        const taker = top != null ? top[0] : null;
        const result = taker == null ? (holder != null ? "keeps" : "supply") : holder == null ? "fromSupply" : holder === taker ? "keeps" : "fromPlayer";
        return { resource: resource, inPlay: inPlay, held: held, holder: holder, taker: result == "keeps" ? holder : taker, result: result };
    });
}

function showGainMonopolies() {
    // Edict 20 (mock-up M1): worked out from the panels, the same for human players and bots
    if (!isMonopolyInPlay()) { nextFateEdict(); return; }
    const rows = getMonopolyResults().map(row => {
        const held = row.held.length == 0 ? "nobody" : row.held.map(([player, count]) => "Player " + player.number + " " + count).join(", ");
        const corner = row.result == "fromSupply" && hasFate(row.taker, 3) && campaign.act == 2 ? ": Corner the Market +1" : "";
        const result = row.result == "fromSupply" ? "<b>Player " + row.taker.number + " takes it</b><small class=\"d-block text-secondary\">from the supply" + corner + "</small>"
            : row.result == "fromPlayer" ? "<b>Player " + row.taker.number + " takes it</b><small class=\"d-block text-secondary\">from Player " + row.holder.number + "</small>"
            : row.result == "keeps" ? "<b>Player " + row.taker.number + " keeps it</b>"
            : "Stays in the supply" + (row.held.length > 0 ? "<small class=\"d-block text-secondary\">no one has more than half</small>" : "");
        return "<tr><td class=\"res\">" + getGameIcon(row.resource) + "</td><td><b>" + preludeResourceNames[row.resource] + "</b><small class=\"d-block text-secondary\">" + row.inPlay + " in play &middot; " + held + "</small></td><td class=\"text-end\">" + result + "</td></tr>";
    }).join("");
    showCampaignWindow("Edict: Gain Monopolies", "<div class=\"turnsection\"><div class=\"turnlabel\">Gain Monopolies (20)</div>"
        + "<p class=\"small mb-2\">A player with more than half of a resource type in play takes its Monopoly. Worked out from the panels:</p>"
        + "<table class=\"montable\">" + rows + "</table><div class=\"cardpicknote\">Move each Monopoly card (with its resource supply) as shown.</div></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-1\" onclick=\"applyGainMonopolies()\">OK</button>", null, true);
}

function applyGainMonopolies() {
    getMonopolyResults().forEach(row => {
        if (row.result != "fromSupply" && row.result != "fromPlayer") { return; }
        campaign.monopolies[row.resource] = row.taker.number;
        // Corner the Market: the Magnate, 1 each time it gains a Monopoly from the supply
        if (row.result == "fromSupply" && hasFate(row.taker, 3) && campaign.act == 2) {
            advanceObjective(row.taker, 1, "the " + preludeResourceNames[row.resource] + " Monopoly from the supply (Corner the Market)");
        }
    });
    players.forEach(refreshMonopolyBadges);
    updateAmbitionsDisplay();
    SaveAllSettings();
    nextFateEdict();
}

// The holder's resource tile: a gem badge with the supply it holds (mock-up M2)

function refreshMonopolyBadges() {
    document.querySelectorAll(".resourcetile .monbadge").forEach(badge => badge.remove());
    if (!isMonopolyInPlay()) { return; }
    players.forEach(player => getPlayerMonopolies(player).forEach(resource => {
        const label = document.querySelector("#playerpanel" + player.number + " .resourcelabel[data-icon=\"" + resource + "\"]");
        const tile = label != null ? label.closest(".resourcetile") : null;
        if (tile == null) { return; }
        const ambition = resource == "weapons" ? "Warlord" : capitalise(preludeAmbitions[resource]);
        tile.insertAdjacentHTML("beforeend", "<span class=\"monbadge\" title=\"" + preludeResourceNames[resource] + " Monopoly: the supply on it counts for " + ambition + ", but can't be spent\"><i class=\"bi bi-gem\"></i> +" + getResourceSupply(resource) + "</span>");
    }));
}

registerCampaignHook("panelRefreshed", () => { refreshMonopolyBadges(); return undefined; });
registerCampaignHook("ambitionsShown", () => { refreshMonopolyBadges(); return undefined; });
registerCampaignHook("modeChanged", () => { if (!campaignMode) { document.querySelectorAll(".resourcetile .monbadge").forEach(badge => badge.remove()); } });

// Setup and the Act II Resolution

function setupMonopolies(act) {
    if (act == 2 && players.some(player => hasFate(player, 3))) {
        campaign.monopolies = campaign.monopolies || {};
        campaign.warProfiteering = true;
        if (!campaign.edicts.includes(20)) { campaign.edicts.push(20); }
    }
}

function applyMonopolyResolution(player, state) {
    // The Magnate failed Act II: the Monopolies no one holds are scrapped (their Cartels go into the
    // Court deck, campaign/courtdeck.js)
    if (campaign.act == 2 && hasFate(player, 3) && !state.completed && isMonopolyInPlay()) {
        campaign.monopolyScrapped = preludeResources.filter(resource => campaign.monopolies[resource] == null);
    }
}

function getMonopolyCartels() {
    // The failed Act II Resolution: the Cartels matching the Monopolies no one holds, and the rest scrapped
    const unheld = preludeResources.filter(resource => getMonopolyHolder(resource) == null);
    return { add: unheld.map(resource => [cartelFor[resource], 1]), scrap: preludeResources.filter(resource => !unheld.includes(resource)).map(resource => [cartelFor[resource], 1]) };
}

// Escape the Reach (F3 25, Act III): after scoring, the Magnate must scrap 1 of its Monopolies and
// all of its resources of that type: on its board, on the Monopoly, in the Imperial Trust and on
// Merchant League. They leave the game (mock-up E3, 2026-12-09)

let monopolyScrap = null;

function getScrapMagnate() {
    if (!isMonopolyInPlay() || campaign.act != 3) { return null; }
    return players.find(player => hasFate(player, 3) && getPlayerMonopolies(player).length > 0) || null;
}

function getScrapAmounts(player, resource) {
    // { own, trust, league, card }: what scrapping this Monopoly takes out of the game
    const state = getCampaignPlayer(player);
    return { own: player[resource + "Value"], trust: isFirstRegent(player) && campaign.trust != null ? campaign.trust[resource] || 0 : 0,
        league: state.league != null ? state.league[resource] || 0 : 0, card: getResourceSupply(resource) };
}

function getBotScrapChoice(player) {
    // The Monopoly it needs least, then the one that costs it fewest resources
    const cost = resource => { const amounts = getScrapAmounts(player, resource); return amounts.own + amounts.trust + amounts.league; };
    return getPlayerMonopolies(player).sort((a, b) => getResourceNeed(player, a) - getResourceNeed(player, b) || cost(a) - cost(b))[0];
}

function showMonopolyScrap(then) {
    // True if the window is shown; then runs once it's done
    const player = getScrapMagnate();
    if (player == null) { return false; }
    monopolyScrap = { player: player, then: then };
    const held = getPlayerMonopolies(player);
    const power = grandAmbitionPower[roundNumber] || grandAmbitionPower[4];
    const fulfilled = Math.min(held.length, 2);
    const grand = "<div class=\"cardpicknote\">Grand ambitions this chapter: " + (fulfilled == 2 ? "both fulfilled (" + held.length + " Monopolies), +" + power[1] : "one fulfilled (1 Monopoly), +" + power[0]) + " Power.</div>";
    const what = resource => {
        const amounts = getScrapAmounts(player, resource);
        const name = count => count + " " + preludeResourceNames[resource] + (count == 1 ? "" : "s");
        const parts = [(player.isHuman ? "your " : "its ") + name(amounts.own)].concat(amounts.trust > 0 ? [amounts.trust + " in the Imperial Trust"] : [], amounts.league > 0 ? [amounts.league + " on Merchant League"] : []);
        return parts.join(", ") + " and the " + amounts.card + " on the card";
    };
    let html = "<div class=\"turnsection\"><div class=\"turnlabel\">Escape the Reach, Content with Your Riches</div>";
    if (player.isHuman) {
        html += "<p class=\"small mb-2\">After scoring you must scrap 1 of your Monopolies, and all your resources of its type: on your board, on the Monopoly, in the Imperial Trust and on Merchant League.</p>"
            + held.map(resource => "<button type=\"button\" class=\"btn ambpick\" onclick=\"applyMonopolyScrap('" + resource + "')\"><span class=\"ambpickicon\">" + getGameIcon(resource) + "</span><span class=\"flex-fill\"><b>"
                + preludeResourceNames[resource] + " Monopoly</b><small>Scraps it, " + what(resource) + "</small></span><i class=\"bi bi-trash3\"></i></button>").join("") + grand + "</div>";
    } else {
        const resource = getBotScrapChoice(player);
        html += "<p class=\"small mb-2\">After scoring, Player " + player.number + " must scrap 1 of its Monopolies, and all its resources of that type.</p>"
            + "<p class=\"mb-2\">Player " + player.number + " (bot) scraps the <b>" + preludeResourceNames[resource] + " Monopoly</b>: " + what(resource) + ". It's the one it needs least.</p>" + grand + "</div>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-1\" onclick=\"applyMonopolyScrap('" + resource + "')\">OK</button>";
    }
    showCampaignWindow("Player " + player.number + " scraps a Monopoly", html, player, true);
    return true;
}

function applyMonopolyScrap(resource) {
    const { player, then } = monopolyScrap;
    monopolyScrap = null;
    const amounts = getScrapAmounts(player, resource);
    campaign.scrappedResources = campaign.scrappedResources || {};
    campaign.scrappedResources[resource] = (campaign.scrappedResources[resource] || 0) + amounts.own + amounts.trust + amounts.league + amounts.card;
    if (amounts.own > 0) { adjustCounter(player, resource, -amounts.own); }
    if (amounts.trust > 0) { campaign.trust[resource] = 0; }
    if (amounts.league > 0) { getCampaignPlayer(player).league[resource] = 0; }
    delete campaign.monopolies[resource];
    campaign.monopolyScrapped = (campaign.monopolyScrapped || []).concat(resource);
    showCampaignPanel(player);
    refreshMonopolyBadges();
    updateAmbitionsDisplay();
    SaveAllSettings();
    showMessageToast("Player " + player.number + " scraps a Monopoly", "The " + preludeResourceNames[resource] + " Monopoly and " + (amounts.own + amounts.trust + amounts.league + amounts.card) + " " + preludeResourceNames[resource] + (amounts.own + amounts.trust + amounts.league + amounts.card == 1 ? "" : "s") + " leave the game.");
    closeCampaignWindow();
    whenWindowsClosed(() => setTimeout(then, 0));
}

// Monopoly Consent (F3 19): in a Summit, giving a resource needs its Monopoly holder's consent

// Prospectors (F3 22, gained when the Magnate completes Act II): "You may build cities on any
// planets if you don't have the Monopoly matching that planet type. (You don't need Loyal pieces
// there!)" Not with a Flagship: its cities go on the Flagship board (campaign rulebook p.22)
registerCampaignHook("citySystems", player => {
    if (!campaignMode || campaign == null || !(player.guildCards || []).includes(211)) { return undefined; }
    if (typeof hasFlagship == "function" && hasFlagship(player)) { return undefined; }
    const held = getPlayerMonopolies(player);
    return getSystemIds().filter(id => isPlanet(id) && getEmptySlotCount(id) > 0 && !held.includes(getPlanetResource(id)));
});

// The Economy (F3 26, Closed & Open Economy law 27, Act III): Closed while the Magnate is a Regent,
// Open while it's an Outlaw. The app works it out from the Magnate's title, so the card under the
// map just shows it
function getEconomyMagnate() {
    if (!campaignMode || campaign == null || campaign.act != 3) { return null; }
    return players.find(player => hasFate(player, 3)) || null;
}

function getEconomy() {
    // "closed", "open" or null
    const magnate = getEconomyMagnate();
    return magnate == null ? null : isRegent(magnate) ? "closed" : "open";
}

function removeClosedEconomyCities(player, cities) {
    // Closed Economy: "Regents other than the Magnate cannot tax Empire-controlled cities (even
    // Loyal ones) unless they have the matching Monopoly"
    if (getEconomy() != "closed" || !isRegent(player) || player === getEconomyMagnate()) { return cities; }
    const held = getPlayerMonopolies(player);
    return cities.filter(city => city.slot || !isEmpireControlled(city.system) || held.includes(city.resource));
}

// Open Economy: "players may tax Loyal cities more than once per turn. The Magnate may also tax
// Rival and Free cities more than once"
registerCampaignHook("taxAgain", (player, city) => {
    if (getEconomy() != "open" || city == null || city.slot) { return undefined; }
    return city.owner == player.number || player === getEconomyMagnate() ? true : undefined;
});

function needsMonopolyConsent(resource, giver, receiver) {
    // A third player holds its Monopoly. Bots leave such resources out of their deals and Favor
    // call-ins (negotiation.js), rather than asking the holder
    const holder = preludeResources.includes(resource) ? getMonopolyHolder(resource) : null;
    return holder != null && holder !== giver && holder !== receiver;
}

function getMonopolyConsentNote(deal) {
    if (!isMonopolyInPlay()) { return ""; }
    const notes = [];
    [["give", deal.human], ["want", deal.bot]].forEach(([side, giver]) => {
        Object.entries(deal[side] || {}).filter(([, count]) => count > 0).forEach(([key]) => {
            const resource = key.replace(/^league:/, "");
            const holder = preludeResources.includes(resource) ? getMonopolyHolder(resource) : null;
            if (holder == null || holder === deal.human || holder === deal.bot) { return; }
            notes.push("giving " + preludeResourceNames[resource] + " needs Player " + holder.number + "'s consent");
        });
    });
    if (notes.length == 0) { return ""; }
    return "<div class=\"empirenote mb-2\"><b>Monopoly Consent:</b> " + [...new Set(notes)].join("; ") + ". The player who called the Summit may force it by returning 1 of that player's Favors.</div>";
}
