// Blighted Reach campaign (#85): the Warden's Fiefs and Lord titles (Seats & Fiefs, Feudal Law; the
// user's mock-ups, 2026-11-28). A Seat token above a city makes its owner Lord of that cluster (the
// Fief); Rivals with a Loyal city or Flagship there are its Vassals. The Lord taxes any city in the
// Fief, ignoring control (capturing from Vassals), and harm between a Lord and a Vassal there
// Provokes Outrage of every city type in the Fief.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function getFiefs() {
    // [{ cluster, lord, seat }]: one for each Seat still above its owner's city. A Seat whose city
    // has gone returns to its owner, with the Lord title (Seats & Fiefs)
    if (typeof campaign == "undefined" || campaign == null) { return []; }
    return getSystemIds().flatMap(id => getTokens(id).filter(token => token.kind == "seat" && token.owner != null && getBuildings(id, token.owner, "city").length > 0)
        .map(token => ({ cluster: getCluster(id), lord: token.owner, seat: id })));
}

function getFiefLord(cluster) {
    const fief = getFiefs().find(item => item.cluster == cluster);
    return fief != null ? fief.lord : null;
}

function isVassalIn(playerNumber, cluster) {
    // A Rival of the Lord with a Loyal city or Flagship in the Fief
    const lord = getFiefLord(cluster);
    if (lord == null || lord == playerNumber) { return false; }
    return getSystemIds().some(id => getCluster(id) == cluster && (getBuildings(id, playerNumber, "city").length > 0 || getFlagships(id).some(flagship => flagship.owner == playerNumber)));
}

function getFiefCityTypes(cluster) {
    // Every city type in the Fief, for Feudal Law's Outrage
    return [...new Set(getSystemIds().filter(id => getCluster(id) == cluster).flatMap(id => getBuildings(id, null, "city").length > 0 ? getCityTypes(id) : []))];
}

function addFiefCities(playerNumber, cities) {
    // A Lord taxes any city in its Fiefs, ignoring control (Feudal Law)
    const fiefs = getFiefs().filter(fief => fief.lord == playerNumber).map(fief => fief.cluster);
    if (fiefs.length == 0) { return cities; }
    const listed = city => cities.some(other => other.system == city.system && other.owner == city.owner && other.resource == city.resource);
    const more = getSystemIds().filter(id => fiefs.includes(getCluster(id))).flatMap(id => getBuildings(id, null, "city")
        .flatMap(city => getCityTypes(id).map(resource => ({ system: id, owner: city.owner, resource: resource, gate: isGate(id), lord: getCluster(id) }))))
        .filter(city => !listed(city));
    return cities.concat(more);
}

function getFeudalRelation(a, b, system) {
    // In a Fief: { cluster, lord, vassal } when one of them is its Lord and the other a Vassal there
    if (system == null || typeof a != "number" || typeof b != "number") { return null; }
    const cluster = getCluster(system);
    const lord = getFiefLord(cluster);
    if (lord == a && isVassalIn(b, cluster)) { return { cluster: cluster, lord: a, vassal: b }; }
    if (lord == b && isVassalIn(a, cluster)) { return { cluster: cluster, lord: b, vassal: a }; }
    return null;
}

registerCampaignHook("noCityOutrage", (attacker, defender, system) => {
    // Feudal Law: "Vassals do not Provoke Outrage if they destroy a Rival Vassal's city in the Fief"
    if (system == null || typeof attacker != "number" || typeof defender != "number" || attacker == defender) { return undefined; }
    const cluster = getCluster(system);
    return isVassalIn(attacker, cluster) && isVassalIn(defender, cluster) ? true : undefined;
});

function getFeudalBattleNote() {
    // The Battle window's warning (mock-up L2)
    const attacker = battle.attacker, defender = battle.defender;
    if (attacker == null || defender == null) { return ""; }
    const relation = getFeudalRelation(attacker.number, defender.number, battle.boardSystem);
    if (relation == null) { return ""; }
    const types = getFiefCityTypes(relation.cluster).map(resource => preludeResourceNames[resource]);
    return "<div class=\"slotadvice w-100 text-start mt-1\"><b>Feudal Law, Cluster " + relation.cluster + "</b><div class=\"small\">Player " + relation.lord + " is Lord of Cluster " + relation.cluster + " and Player " + relation.vassal
        + " is a Vassal there. Whoever harms the other here Provokes Outrage of every city type in the Fief" + (types.length > 0 ? ": <b>" + types.join(", ") + "</b>" : "") + ". The app adds it when you apply the results.</div></div>";
}

function applyFeudalLaw() {
    // After a battle in a Fief between its Lord and a Vassal: whoever harmed the other Provokes
    // Outrage of every city type there. Returns the lines for the results
    const attacker = battle.attacker, defender = battle.defender, start = battle.start;
    if (attacker == null || defender == null || start == null) { return []; }
    const relation = getFeudalRelation(attacker.number, defender.number, battle.boardSystem);
    if (relation == null) { return []; }
    const types = getFiefCityTypes(relation.cluster);
    const defenderHarmed = battle.fresh < start.fresh || battle.damaged != start.damaged || battle.freshBuildings < start.freshBuildings || battle.damagedBuildings != start.damagedBuildings;
    const attackerHarmed = battle.ships < start.ships || (battle.attackerDamaged || 0) != (start.attackerDamaged || 0);
    const lines = [];
    [[attacker, defenderHarmed], [defender, attackerHarmed]].forEach(([player, harmed]) => {
        if (!harmed) { return; }
        types.forEach(resource => provokeOutrage(player, resource, { card: "Feudal Law" }));
        lines.push("Feudal Law: Player " + player.number + " harmed " + (player.number == relation.lord ? "a Vassal" : "their Lord") + " in Cluster " + relation.cluster + " and Provokes Outrage of " + types.map(resource => preludeResourceNames[resource]).join(", ") + ".");
    });
    return lines;
}

function getFiefPanelHtml(player) {
    // A Lord's Fiefs and its Vassals, or where it's a Vassal (mock-up L3)
    const fiefs = getFiefs();
    // Claims of Nobility and Warden's Levy (campaign/warden.js)
    const cards = getWardenPanelHtml(player);
    if (fiefs.length == 0) { return cards; }
    const own = fiefs.filter(fief => fief.lord == player.number);
    const vassalOf = fiefs.filter(fief => isVassalIn(player.number, fief.cluster));
    if (own.length == 0 && vassalOf.length == 0) { return cards; }
    const vassals = fief => players.filter(other => isVassalIn(other.number, fief.cluster)).map(other => "Player " + other.number);
    return "<div class=\"small mb-1\">"
        + (own.length > 0 ? "<div><b>Lord of</b> " + own.map(fief => "Cluster " + fief.cluster + (vassals(fief).length > 0 ? " (Vassals: " + vassals(fief).join(", ") + ")" : "")).join("; ") + "</div>" : "")
        + (vassalOf.length > 0 ? "<div><b>Vassal</b> in " + vassalOf.map(fief => "Cluster " + fief.cluster + " (Lord: Player " + fief.lord + ")").join("; ") + "</div>" : "") + "</div>" + cards;
}

function countFiefCities(player) {
    // Lord Over the Fiefs: every city in Fiefs it's Lord of, Free and Seat cities too
    const clusters = getFiefs().filter(fief => fief.lord == player.number).map(fief => fief.cluster);
    return getSystemIds().filter(id => clusters.includes(getCluster(id))).reduce((total, id) => total + getBuildings(id, null, "city").length, 0);
}

// Feudal Courts (the Warden's Law, Act III; mock-up K1, 2026-12-12). Each Fief has a Court token, its
// cluster's number (1st-6th). "When you influence an empty card in the Court except the Imperial
// Council, you may also place the Court token from the supply for a Fief where you are a Lord or
// Vassal. To influence or secure a card that has a Court token, you must be a Lord or Vassal in the
// respective Fief. If a Lord secures a card with a Court token, they return the Court token and all
// Vassal agents from the card. If a Vassal secures a card with a Court token, the Court token remains
// on the refilled card. When a player Ransacks the Court, they can secure a card that has a Court token
// only if they destroyed a city in the respective Fief." campaign.courtTokens: { cluster: card number }

function isFeudalCourtsInPlay() {
    return typeof isActThreeFateInPlay == "function" && isActThreeFateInPlay(16);
}

function getOrdinal(number) {
    return number + (number == 1 ? "st" : number == 2 ? "nd" : number == 3 ? "rd" : "th");
}

function getCourtTokenCluster(number) {
    // The Fief whose Court token is on this card, or null
    if (!isFeudalCourtsInPlay()) { return null; }
    const found = Object.entries(campaign.courtTokens || {}).find(([, card]) => card == number);
    return found != null ? Number(found[0]) : null;
}

function isLordOrVassal(playerNumber, cluster) {
    return getFiefLord(cluster) == playerNumber || isVassalIn(playerNumber, cluster);
}

function isCourtTokenBlocked(entry, player) {
    // market.js: it can't influence or secure this card
    if (player == null || typeof player.number != "number") { return false; }
    const cluster = getCourtTokenCluster(entry.number);
    return cluster != null && !isLordOrVassal(player.number, cluster);
}

function getFreeCourtTokens(player) {
    // The Fiefs where it's Lord or Vassal whose Court token is in the supply, its own Fiefs first
    const placed = Object.entries(campaign.courtTokens || {}).filter(([, card]) => courtMarket.some(entry => entry.number == card)).map(([cluster]) => Number(cluster));
    const moving = campaign.courtTokenMove != null ? [campaign.courtTokenMove.cluster] : [];
    return getFiefs().filter(fief => isLordOrVassal(player.number, fief.cluster) && !placed.includes(fief.cluster) && !moving.includes(fief.cluster))
        .sort((a, b) => (b.lord == player.number) - (a.lord == player.number) || a.cluster - b.cluster).map(fief => fief.cluster);
}

function afterCourtInfluence(entry, player, wasEmpty) {
    // market.js changeMarketAgents: an agent placed on an empty card may bring a Court token
    if (!isFeudalCourtsInPlay() || !wasEmpty || entry.number == councilNumber || getCourtTokenCluster(entry.number) != null) { return; }
    const free = getFreeCourtTokens(player);
    if (free.length == 0) { return; }
    if (player.isHuman) {
        campaign.courtTokenOffer = { number: entry.number, player: player.number };
        return;
    }
    // A bot places one: only its Lords and Vassals can then contest the card. Its own Fief's first
    placeCourtToken(entry.number, free[0], false);
    showMessageToast("Player " + player.number + " · Feudal Courts", "Place the " + getOrdinal(free[0]) + " Court token on " + getCourtCard(entry.number).name + ".");
}

function placeCourtToken(number, cluster, refresh = true) {
    campaign.courtTokens = { ...(campaign.courtTokens || {}), [cluster]: number };
    campaign.courtTokenOffer = null;
    SaveAllSettings();
    if (refresh) { showCourtWindow(); }
}

function declineCourtToken() {
    campaign.courtTokenOffer = null;
    SaveAllSettings();
    showCourtWindow();
}

function beforeCourtTokenSecure(entry, player) {
    // market.js secureMarketCard, before capturing: a Lord returns the token and the Vassals' agents;
    // a Vassal leaves the token for the card that refills the Court. Returns a line, or null
    const cluster = getCourtTokenCluster(entry.number);
    if (cluster == null) { return null; }
    delete campaign.courtTokens[cluster];
    if (getFiefLord(cluster) == player.number) {
        const vassals = players.filter(other => other !== player && isVassalIn(other.number, cluster) && getMarketAgents(entry, other) > 0);
        vassals.forEach(other => { entry.agents[other.number] = 0; });
        SaveAllSettings();
        return "Return the " + getOrdinal(cluster) + " Court token" + (vassals.length > 0 ? " and the Vassals' agents on it (" + vassals.map(other => "Player " + other.number).join(", ") + ") to their supplies" : "") + ".";
    }
    campaign.courtTokenMove = { cluster: cluster, turn: getCourtTokenTurn() };
    SaveAllSettings();
    return "The " + getOrdinal(cluster) + " Court token stays: put it on the card that refills the Court.";
}

function getCourtTokenTurn() {
    return campaign.act + ":" + roundNumber + ":" + turnNumber;
}

function moveCourtTokenTo(number) {
    // The card that refilled the Court gets the Vassal's Court token (fatedeals.js afterMarketAdded)
    const move = campaign.courtTokenMove;
    if (move == null) { return; }
    campaign.courtTokenMove = null;
    if (move.turn == getCourtTokenTurn() && number != councilNumber) {
        campaign.courtTokens = { ...(campaign.courtTokens || {}), [move.cluster]: number };
        showMessageToast("Feudal Courts", "Put the " + getOrdinal(move.cluster) + " Court token on " + getCourtCard(number).name + ".");
    }
    SaveAllSettings();
}

function isRansackBlocked(entry, player) {
    // market.js getRansackOptions: a card with a Court token only after destroying a city in that Fief
    const cluster = getCourtTokenCluster(entry.number);
    if (cluster == null) { return false; }
    if (typeof battle == "undefined" || battle == null || battle.boardSystem == null || getCluster(battle.boardSystem) != cluster || battle.start == null) { return true; }
    const before = (battle.start.freshBuildings || 0) + (battle.start.damagedBuildings || 0);
    return (battle.freshBuildings || 0) + (battle.damagedBuildings || 0) >= before;
}

registerCampaignHook("courtRow", (entry, row) => {
    if (courtSetup || !isFeudalCourtsInPlay()) { return undefined; }
    const cluster = getCourtTokenCluster(entry.number);
    const heading = row.querySelector("div");
    if (cluster != null) {
        heading.insertAdjacentHTML("afterend", "<div class=\"d-flex align-items-center gap-2 mb-1 ps-1\"><span class=\"stepchip\" style=\"background:#b5523b\"><i class=\"bi bi-bank2\"></i> " + getOrdinal(cluster) + " Court token</span>"
            + "<span class=\"small text-secondary\">Only the Lord and Vassals of the " + getOrdinal(cluster) + " Fief may influence or secure it</span></div>");
    }
    const offer = campaign.courtTokenOffer;
    if (offer != null && offer.number == entry.number && courtPlayer != null && courtPlayer.number == offer.player) {
        const player = getPlayer(offer.player);
        const free = getFreeCourtTokens(player);
        if (free.length > 0) {
            heading.insertAdjacentHTML("afterend", "<div class=\"border rounded p-2 mb-1 small\" style=\"background:#fff8ec\"><b>Feudal Courts:</b> you influenced an empty card. Also place a Court token here?"
                + "<div class=\"d-flex flex-wrap gap-2 mt-1\">" + free.map(item => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" id=\"courtToken_" + item + "\" onclick=\"placeCourtToken(" + entry.number + ", " + item + ")\">"
                    + getOrdinal(item) + " Fief<small class=\"d-block\">" + (getFiefLord(item) == player.number ? "you're its Lord" : "you're a Vassal") + "</small></button>").join("")
                + "<button type=\"button\" class=\"btn btn-sm btn-link\" id=\"courtTokenNo\" onclick=\"declineCourtToken()\">No</button></div></div>");
        }
    }
    return undefined;
});

registerCampaignHook("courtWindowEnd", body => {
    if (courtSetup || !isFeudalCourtsInPlay() || Object.keys(campaign.courtTokens || {}).length == 0 && getFiefs().length == 0) { return undefined; }
    const hint = document.createElement("div");
    hint.classList.add("small", "text-secondary", "mt-2");
    hint.innerHTML = "<b>Feudal Courts:</b> a Lord who secures a card with a Court token returns the token and the Vassals' agents on it; a Vassal leaves the token for the card that refills the Court.";
    body.appendChild(hint);
    return undefined;
});

// Lords Gain Power (Edict 80, mock-up K2): "Resolve this for each Fief, starting with Cluster 1 and
// going clockwise: The Fief's Lord gains 3 Power. Then, if the Fief's Court token is on a card in the
// Court, the Fief's Lord may influence or secure that card." The Power once; then each Lord's choice
const lordsGainPowerNumber = 80;
const lordsPower = 3;

function showLordsGainPower() {
    const name = "Lords Gain Power";
    const result = getEdictResult(lordsGainPowerNumber, () => {
        const fiefs = getFiefs().slice().sort((a, b) => a.cluster - b.cluster);
        fiefs.forEach(fief => { const lord = getPlayer(fief.lord); setPlayerPower(lord, lord.powerValue + lordsPower); });
        return { fiefs: fiefs.map(fief => ({ cluster: fief.cluster, lord: fief.lord, choice: null, line: null })) };
    });
    const intro = "<p class=\"mb-2\">For each Fief, from Cluster 1 clockwise: its Lord gains 3 Power. Then, if the Fief's Court token is on a card in the Court, the Lord may influence or secure that card.</p>";
    if (result.fiefs.length == 0) { showEdictSteps(lordsGainPowerNumber, name, intro + "<p class=\"mb-0\">There are no Fiefs: nothing happens.</p>", []); return; }
    // The next Fief still to decide: a bot decides at once
    let open = null;
    for (const fief of result.fiefs) {
        if (fief.choice != null) { continue; }
        const lord = getPlayer(fief.lord);
        const entry = courtMarket.find(item => item.number == (campaign.courtTokens || {})[fief.cluster]);
        if (entry == null) { fief.choice = "none"; fief.line = "Its Court token isn't in the Court."; continue; }
        if (!lord.isHuman) {
            decideLordCard(fief, lord, entry);
            // Its Secure goes through the Court, which comes back here
            if (fief.choice == "secure") { SaveAllSettings(); return; }
            continue;
        }
        open = { fief: fief, lord: lord, entry: entry };
        break;
    }
    SaveAllSettings();
    const step = fief => getStepLine(getGameIcon("power"), "<b>" + getOrdinal(fief.cluster) + " Fief</b> &middot; " + getPlayerTag(getPlayer(fief.lord)) + " <b>gains 3 Power</b>." + (fief.line != null ? " " + fief.line : ""));
    const done = result.fiefs.filter(fief => fief.choice != null);
    if (open == null) { showEdictSteps(lordsGainPowerNumber, name, intro, done.map(step)); return; }
    const { fief, lord, entry } = open;
    const canInfluence = !hasNoAgents(lord);
    const canSecure = canSecureEntry(entry, lord);
    const card = getCourtCard(entry.number).name;
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + lordsGainPowerNumber + " &middot; " + name + "</div>" + intro
        + done.map(item => getTickStep(step(item))).join("")
        + "<div class=\"turnstep\"><div class=\"turnsteptext\"><b>" + getOrdinal(fief.cluster) + " Fief</b> &middot; " + getPlayerTag(lord) + " <b>gains 3 Power</b> (done). " + (isYou(lord) ? "Your" : "Their") + " Court token is on <b>" + card + "</b>:"
        + "<div class=\"brseg mt-1\"><button type=\"button\" class=\"btn btn-outline-secondary\" id=\"lordsInfluence\"" + (canInfluence ? "" : " disabled") + " onclick=\"chooseLordCard('influence')\">Influence<small>" + (canInfluence ? "place 1 agent there" : "no agents left") + "</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"lordsSecure\"" + (canSecure ? "" : " disabled") + " onclick=\"chooseLordCard('secure')\">Secure<small>" + (canSecure ? "you have the most agents" : "you need the most agents") + "</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"lordsNeither\" onclick=\"chooseLordCard('none')\">Neither</button></div></div></div></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" disabled>Next</button>", lord, true);
}

function decideLordCard(fief, lord, entry) {
    // A bot secures it when it can, otherwise influences it when it wants it
    if (canSecureEntry(entry, lord)) { applyLordCard(fief, lord, entry, "secure"); return; }
    const wants = !hasNoAgents(lord) && getMarketCardValue(lord, entry) > marketValues.base;
    applyLordCard(fief, lord, entry, wants ? "influence" : "none");
}

function chooseLordCard(choice) {
    const result = roundEvent.edictResults[lordsGainPowerNumber];
    const fief = result.fiefs.find(item => item.choice == null);
    const lord = getPlayer(fief.lord);
    const entry = courtMarket.find(item => item.number == campaign.courtTokens[fief.cluster]);
    applyLordCard(fief, lord, entry, choice);
}

function applyLordCard(fief, lord, entry, choice) {
    const card = getCourtCard(entry.number).name;
    fief.choice = choice;
    if (choice == "influence") {
        entry.agents[lord.number] = getMarketAgents(entry, lord) + 1;
        fief.line = "It <b>influences " + card + "</b>: 1 agent there.";
    } else if (choice == "secure") {
        fief.line = "It <b>secures " + card + "</b>" + (lord.isHuman ? ": add the card that refills the Court." : ".");
    } else {
        fief.line = "Its Court token is on " + card + ": it leaves it.";
    }
    SaveAllSettings();
    // A bot's choice is made inside showLordsGainPower, which carries on
    if (choice != "secure") { if (lord.isHuman) { showLordsGainPower(); } return; }
    // Secured through the Court, as any Secure: captures, the Court token, attached cards, the refill
    closeCampaignWindow();
    whenWindowsClosed(() => setTimeout(() => {
        courtPlayer = lord;
        secureMarketCard(entry.number);
        // Its windows (#306), then the Court if it still needs its new card, then the next Fief
        let asked = false;
        const carryOn = () => whenWindowsClosed(() => setTimeout(() => {
            if (hasLeaderWindowsWaiting() || isAnyWindowOpen()) { carryOn(); return; }
            if (!asked && getMarketShortfall() > 0) { asked = true; openCourt(lord.number); carryOn(); return; }
            showLordsGainPower();
        }, 0));
        carryOn();
    }, 0));
}
