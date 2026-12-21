// Blighted Reach campaign (#299): the Hegemon's Banners. Song of the Banner (move between planets with
// Banners, Call Spirits, Call Bodies), Banners harmed and repaired like buildings (Banners of Hegemony),
// and Happy Hosts' Pacify. Planting them is in fateboard.js and fatehuman.js. Mostly through hooks.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const hegemonFate = 10;
const happyHostsNumber = 219;

const hegemonWeights = {
    unguarded: 2, // Call Bodies: a Banner with none of its ships (the Blight, or a Rival, can take it)
    threat: 1     // each fresh ship a Rival has there or next to it, beyond its own
};

function getBannerSystems(owner = null) {
    return getSystemIds().filter(id => getTokens(id).some(token => token.kind == "banner" && (owner == null || token.owner == owner)));
}

function getBannerToken(system, owner) {
    return (getTokens(system) || []).find(token => token.kind == "banner" && token.owner == owner) || null;
}

function hasSongOfTheBanner(player) {
    // A Lore card gained in Act II: it stays with its player in Act III, whatever Fate they then have
    if (campaign == null || campaign.act < 2 || player == null || campaign.players[player.number] == null) { return false; }
    return hasFate(player, hegemonFate) || (campaign.act == 3 && getCampaignPlayer(player).previousFate == hegemonFate);
}

// "You may move between planets with Banners as if they were adjacent" (board.js getMoveDestinationsOnce)

registerCampaignHook("movesAsAdjacent", (from, playerNumber) => {
    if (campaign == null || campaign.act < 2 || typeof playerNumber != "number" || getTokens(from).every(token => token.kind != "banner") || !hasSongOfTheBanner(getPlayer(playerNumber))) { return undefined; }
    return getBannerSystems().filter(id => id != from && isPlanet(id));
});

function arrangeFlagshipPrelude(player, offers) {
    // A bot whose Flagship does its Fate's work: its prelude in order. The Banner (or Clue) where its
    // Flagship is, then Slipstream Drive on to the next planet, then a Banner there too
    const first = offers.find(offer => offer.where != null && ["fate:banner", "fate:clue"].includes(offer.where.kind));
    const fateMove = campaign == null || campaign.act < 2 || player.isHuman ? null : getFateMoveTarget(player);
    if (fateMove == null || !fateMove.flagship || !canUseSlipstream(player)) { return offers; }
    const old = offers.find(offer => offer.label == "Slipstream Drive");
    const before = offers.filter(offer => offer !== first && offer !== old);
    // After the Moves its prelude makes before it, and with the first Banner down
    // A Clue's resource is spent
    const paid = first != null ? Object.keys(first.costs || {}) : [];
    paid.forEach(resource => { player[resource + "Value"] -= first.costs[resource]; });
    let plan = null;
    try { plan = withBoardCopy(() => {
        before.filter(offer => offer.where != null && offer.decided !== false && !isFateBoardStep(offer.where)).forEach(offer => applyBoardStep(player, offer.where));
        if (first != null) { addToken(first.where.system, first.where.kind == "fate:banner" ? "banner" : "clue", player.number); }
        const where = getBotSlipstreamOffer(player, null, null, first != null);
        if (where == null || !where.flagshipMove || !/for its Fate/.test(where.why)) { return null; }
        const slip = { label: "Slipstream Drive", text: getBotMoveText(player, where) + " (" + getMoveWhy(where) + ")", action: "move", where: where, free: true,
            decided: true, why: "A Catapult from its Flagship, once a turn in its prelude: it costs nothing and uses none of its actions." };
        moveFlagship(player, where.from, where.to);
        const banner = hasFate(player, hegemonFate) ? getFateBoardOffer(player, "banner") : null;
        const next = banner != null ? { label: "Plant a Banner", text: banner.text, decided: true, why: banner.why, where: banner.where } : getClueOffer(player);
        return { slip: slip, next: next };
    }); } finally { paid.forEach(resource => { player[resource + "Value"] += first.costs[resource]; }); }
    if (plan == null) { return offers; }
    return before.concat(first != null ? [first] : [], [plan.slip], plan.next != null ? [plan.next] : []);
}

// Call Spirits (Tax) and Call Bodies (Build), once a turn each

function getSpiritsGain(player, system) {
    // Up to 2 of its planet's resource: what the supply has, and its empty slots
    const resource = getPlanetResource(system);
    return resource == null ? 0 : Math.min(2, getResourceSupply(resource), getEmptySlots(player));
}

function getSpiritsChoice(player) {
    // A bot's: 2 of the resource it needs most. With room for only 1, a city to tax is as good
    if (campaign == null || player.isHuman || !hasSongOfTheBanner(player)) { return null; }
    const least = getCitiesToTax(player).length > 0 ? 2 : 1;
    return getBannerSystems().map(id => ({ system: id, resource: getPlanetResource(id), count: getSpiritsGain(player, id), need: getResourceNeed(player, getPlanetResource(id)) }))
        .filter(option => option.count >= least).sort((a, b) => b.need - a.need || b.count - a.count)[0] || null;
}

function getBodiesChoice(player) {
    // A bot's: the Banner it could lose soonest
    if (campaign == null || player.isHuman || !hasSongOfTheBanner(player) || getShipSupply(player) == 0) { return null; }
    const w = hegemonWeights, reach = getRivalReach(player);
    const worth = id => { const own = getShips(id, player.number).fresh; return (own == 0 ? w.unguarded : 0) + Math.max((reach[id] || 0) - own, 0) * w.threat; };
    const system = getBannerSystems(player.number).sort((a, b) => worth(b) - worth(a))[0];
    return system == null ? null : { system: system, count: Math.min(2, getShipSupply(player)) };
}

function getBannerOffers(player, can) {
    const offers = [], plural = (count, word) => count + " " + word + (count == 1 ? "" : "s");
    const spirits = can("tax") ? getSpiritsChoice(player) : null;
    if (spirits != null) {
        const name = preludeResourceNames[spirits.resource];
        offers.push({ label: "Call Spirits instead of a Tax", text: "gain " + spirits.count + " " + name + " from the Banner at " + getSystemName(spirits.system) + " (Song of the Banner)", gains: { [spirits.resource]: spirits.count }, decided: true,
            why: spirits.count > 1 ? "2 resources, where a Tax gives 1." : "It has no city to tax.", where: { kind: "fate:spirits", system: spirits.system } });
    }
    const bodies = can("build") ? getBodiesChoice(player) : null;
    if (bodies != null) {
        offers.push({ label: "Call Bodies instead of a Build", text: "place " + plural(bodies.count, "fresh ship") + " at the Banner at " + getSystemName(bodies.system) + " (Song of the Banner)", decided: true,
            why: "Ships keep its Banner from the Blight and its Rivals.", where: { kind: "fate:bodies", system: bodies.system, count: bodies.count } });
    }
    return offers;
}

registerCampaignHook("extraActionUses", (player, action) => {
    // They make a Tax or a Build worth playing a card for, until its Guild actions are decided this turn
    if (campaign == null || player.isHuman || player.guildActions != null || !["tax", "build", "secure"].includes(action)) { return undefined; }
    const choice = action == "tax" ? getSpiritsChoice(player) : action == "build" ? getBodiesChoice(player) : null;
    return choice != null ? 1 : undefined;
});

// Banners of Hegemony: harmed and repaired like buildings. In battle they're hit like a Bunker (cfates.js),
// but 1 hit damages one and 2 destroy it, and it's a Trophy

function takeBannerTrophy(player, count) {
    const state = getCampaignPlayer(player);
    adjustCounter(player, "trophies", count);
    state.bannerTrophies = (state.bannerTrophies || 0) + count;
}

registerCampaignHook("tokenTargets", (id, rival) => {
    // A planet with nothing of theirs but a Banner or a Bunker can be battled too
    if (campaign == null || typeof rival.number != "number") { return undefined; }
    return getTokens(id).some(token => ["banner", "bunker"].includes(token.kind) && token.owner == rival.number) ? true : undefined;
});

registerCampaignHook("tokensToRepair", player => campaign == null ? undefined : getSystemIds().flatMap(id => getTokens(id)
    .filter(token => ["banner", "bunker"].includes(token.kind) && token.owner == player.number && token.damaged).map(token => ({ system: id, kind: "token", token: token.kind }))));

registerCampaignHook("ambitionsScored", results => {
    // Valuable: 2 more Power for each Banner in a player's Trophies when Warlord is scored, placed or not
    if (campaign.act == 1 || !results.some(result => result.ambition == "warlord")) { return undefined; }
    players.forEach(player => {
        const state = getCampaignPlayer(player), count = Math.min(state == null ? 0 : state.bannerTrophies || 0, player.trophiesValue || 0);
        if (state != null) { state.bannerTrophies = 0; }
        if (count == 0) { return; }
        setPlayerPower(player, player.powerValue + count * 2);
        showMessageToast("Player " + player.number + ": Banners of Hegemony", count + " Banner" + (count == 1 ? "" : "s") + " in its Trophies when Warlord is scored: +" + count * 2 + " Power.");
    });
    return undefined;
});

// Rivals cut down Banners (the Hegemon review, 2026-12-21): a bot battles a Hegemon's Banner it can reach
// at good odds, as a human player would. Each Banner counts for the Hegemon at the end of every chapter,
// and in Act III for its grand ambition. Destroyed, it's a Trophy

const bannerCutWeights = {
    banner: 1,   // each Banner its Fate counts this chapter
    won: 1,      // 1 more for each when it has won an ambition (Act II)
    grand: 2,    // the one that would leave no more Banners than the chapter (Act III, grand ambition 2)
    warlord: 1,  // a Trophy, with Warlord declared
    leader: 1    // the Hegemon leads in Power
};

function getBannerCutWorth(player, owner) {
    // How much cutting down 1 of the owner's Banners is worth to this bot
    const w = bannerCutWeights;
    let worth = w.banner;
    if (campaign.act == 2 && getAmbitionsWonThisChapter(owner) > 0) { worth += w.won; }
    if (campaign.act == 3 && countTokens("banner") == roundNumber + 1) { worth += w.grand; }
    if (declaredAmbitions.includes("warlord")) { worth += w.warlord; }
    if (getLeader(player) === owner) { worth += w.leader; }
    return worth;
}

function getBannerCuts(player) {
    // The Rivals' Banners it could battle this turn at good odds, best first: [{ system, rival, worth }]
    if (campaign == null || campaign.act < 2 || player == null || player.isHuman || typeof player.number != "number") { return []; }
    return getSystemIds().flatMap(id => getTokens(id).filter(token => token.kind == "banner" && token.owner != player.number && typeof token.owner == "number").map(token => ({ system: id, rival: getPlayer(token.owner) })))
        .filter(item => item.rival != null && canBattleIn(item.system, player.number, item.rival.number)).map(item => {
            const here = getShips(item.system, player.number).fresh > 0 || getFlagshipDiceAt(player, item.system) > 0;
            const extra = here ? 0 : Math.max(0, ...getMoveSources(player, item.system).map(from => getMovableFresh(player, from) + getFlagshipDiceAt(player, from)));
            return { ...item, odds: getBattleOdds(player, item.rival, item.system, extra), reach: here || extra > 0 };
        }).filter(item => item.reach && isFavourableBattle(item.odds))
        .map(item => ({ system: item.system, rival: item.rival, worth: getBannerCutWorth(player, item.rival) - getShips(item.system, item.rival.number).fresh * 0.5 }))
        .filter(item => item.worth > 0).sort((a, b) => b.worth - a.worth);
}

function getBannerCutText(item) {
    return "to cut down Player " + item.rival.number + "'s Banner at " + getSystemName(item.system) + ": each Banner counts for their Fate every chapter";
}

function getBannerPlan(player, action) {
    // { add, reason }: a Battle to cut down a Banner, as for breaking a Peace (steering.js, peacekeeper.js planSteer). null for none
    if (action != "battle" || player.isHuman) { return null; }
    const found = getBannerCuts(player)[0];
    return found == null ? null : { add: Math.min(0.25 + found.worth * 0.15, 1), reason: getBannerCutText(found) };
}

function getBannerTargetBonus(player, rival) {
    // Who to battle (empire.js battleTargetBonus)
    const found = getBannerCuts(player).find(item => item.rival === rival);
    return found != null ? Math.min(found.worth, 3) : 0;
}

registerCampaignHook("battleReason", (player, rival) => {
    // Reason enough to battle this Rival (boardbot.js getUsefulRivalBattle)
    const found = getBannerCuts(player).find(item => item.rival === rival);
    return found != null ? getBannerCutText(found) : undefined;
});

registerCampaignHook("battleSiteBonus", (player, rival, id) => {
    // Which system: where its Banner is (boardbot.js getBattleSystem)
    if (rival == null || getBannerToken(id, rival.number) == null) { return undefined; }
    const found = getBannerCuts(player).find(item => item.rival === rival && item.system == id);
    return found != null ? Math.min(found.worth, 3) : undefined;
});

registerCampaignHook("battleSite", (player, rival) => {
    // The Banner to Move to for this battle (boardbot.js chooseBoardMoveAny)
    if (rival == null) { return undefined; }
    const found = getBannerCuts(player).find(item => item.rival === rival);
    return found != null ? found.system : undefined;
});

// Happy Hosts (Act III): Pacify instead of a Secure, and the Captives it keeps

function getPacifyCaptures(player) {
    // The damaged ships in systems it controls, except its own: [{ system, who, count }] (who: a player's number, or "imperial")
    if (campaign == null || campaign.act != 3 || !(player.guildCards || []).includes(happyHostsNumber)) { return []; }
    return getSystemIds().filter(id => getControllerFor(id, player.number) == player.number).flatMap(id => players.filter(other => other !== player && typeof other.number == "number")
        .map(other => ({ system: id, who: other.number, count: getShips(id, other.number).damaged })).concat({ system: id, who: "imperial", count: getImperial(id).damaged })).filter(item => item.count > 0);
}

function getPacifyText(captures) {
    return captures.map(item => item.count + " of " + (item.who == "imperial" ? "the Empire's" : "Player " + item.who + "'s") + " damaged ships at " + getSystemName(item.system)).join(", ");
}

function applyPacify(player) {
    // On the board and as its Captives. Returns how many
    const captures = getPacifyCaptures(player);
    captures.forEach(item => {
        if (item.who == "imperial") { const there = getImperial(item.system); setImperial(item.system, there.fresh, 0); return; }
        const rival = getPlayer(item.who), there = getShips(item.system, item.who);
        setShips(item.system, item.who, there.fresh, 0);
        // Out of their supply until Captives are returned (boardbot.js getShipSupply)
        getCampaignPlayer(rival).shipsCaptive = (getCampaignPlayer(rival).shipsCaptive || 0) + item.count;
    });
    const total = captures.reduce((sum, item) => sum + item.count, 0);
    setPlayerResource(player, "captives", (player.captivesValue || 0) + total);
    players.forEach(syncPanelFromBoard);
    return total;
}

function getPacifyOffers(player, can) {
    const captures = can("secure") ? getPacifyCaptures(player) : [];
    if (captures.length == 0) { return []; }
    return [{ label: "Pacify instead of a Secure", text: "capture " + getPacifyText(captures) + " (Happy Hosts). The app adds the Captives", decided: true, why: "Captives for Tyrant, and fewer Rival ships near its Banners.", where: { kind: "fate:pacify" } }];
}

registerCampaignHook("keptOnReturn", (player, resource) => {
    // When Captives are returned in scoring: 1 kept for each Banner it controls or no one does
    if (resource != "captives" || campaign == null || campaign.act != 3) { return undefined; }
    players.forEach(other => { const state = getCampaignPlayer(other); if (state != null) { state.shipsCaptive = 0; } });
    if (!(player.guildCards || []).includes(happyHostsNumber)) { return undefined; }
    const banners = getBannerSystems().filter(id => [player.number, null].includes(getChapterController(id))).length;
    return Math.min(player.captivesValue || 0, banners);
});

registerCampaignHook("keptOnReturnBy", player => campaign != null && campaign.act == 3 && (player.guildCards || []).includes(happyHostsNumber) ? "Happy Hosts" : undefined);

// A human player's Pacify: what it captures, then done

humanGuildActions.push(["pacify", "Pacify", happyHostsNumber, "secure", "capture the damaged ships in systems you control, except your own"]);

registerCampaignHook("humanGuildBlock", (player, kind) => kind != "pacify" ? undefined : getPacifyCaptures(player).length == 0 ? "no damaged ships but yours in a system you control" : null);

registerCampaignHook("showHumanGuild", (player, kind) => {
    if (kind != "pacify") { return undefined; }
    const captures = getPacifyCaptures(player), total = captures.reduce((sum, item) => sum + item.count, 0);
    showLeaderWindow(player, "Pacify", "<div class=\"small text-secondary mb-2\">Happy Hosts &middot; instead of a Secure</div><p class=\"mb-2\">Capture every damaged ship in the systems you control, except your own:</p>"
        + captures.map(item => getTickStep(getStepLine(getGameIcon(item.who == "imperial" ? "imperial" : "ships"), "<b>" + item.count + "</b> of " + (item.who == "imperial" ? "the Empire's" : getPlayerTag(getPlayer(item.who)) + "'s") + " at " + getSystemName(item.system)))).join("")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"pacifyDone\" onclick=\"confirmPacify()\">Capture " + total + " ship" + (total == 1 ? "" : "s") + "</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
    return true;
});

function confirmPacify() {
    const player = getTurnPlayer(), text = getPacifyText(getPacifyCaptures(player));
    applyPacify(player);
    recordBoardAction(player, { action: "secure", guild: "pacify", text: "Pacify: " + text + " (Happy Hosts)", undo: false });
    closeLeaderWindow();
}

// Why Call Spirits or Call Bodies can't be used now

function getSongBlock(player, kind) {
    if (getBannerSystems().length == 0) { return "No Banner on the board"; }
    if (kind == "bodies") { return "No ships left in your supply"; }
    return getEmptySlots(player) == 0 ? "No empty resource slot" : "None of their resources left";
}

// The Banner in the Battle window, and its hits on the board

function getBannerBoxHtml(hits) {
    const state = hits >= 2 ? " Now: destroyed." : hits == 1 ? " Now: damaged." : "";
    return "<div class=\"boardgrouplabel\">Defender Banner</div><div class=\"d-flex gap-1 justify-content-center\">" + getBattleTileHtml("Hits on it", "bunkerHits", hits, "hit on the Banner") + "</div>"
        + "<div class=\"imperialnote\">" + tagPlayerNames("Player " + battle.defender.number + "'s Banner here is hit like a building: 1 hit damages it, 1 more destroys it. It can't be raided. Destroyed: a Trophy for Player " + battle.attacker.number + ", worth 2 more Power when Warlord is scored." + state) + "</div>";
}

function applyBannerHits(system, losses) {
    const token = getBannerToken(system, battle.defender.number);
    if (token == null) { return; }
    if (!losses.bunkerDestroyed) { token.damaged = (battle.bunkerHits || 0) >= 1; return; }
    const tokens = getTokens(system);
    tokens.splice(tokens.indexOf(token), 1);
    takeBannerTrophy(battle.attacker, 1);
}

registerCampaignHook("repairToken", (system, owner, kind, undo) => {
    const token = getTokens(system).find(item => item.kind == kind && item.owner == owner && (item.damaged === true) != undo);
    if (token != null) { token.damaged = undo; }
    return true;
});

registerCampaignHook("intermissionTokens", (id, anyShips) => {
    // Like buildings: damaged ones are destroyed, and any where there's Blight and no ships
    if (campaign == null || (getTokens(id) || []).length == 0) { return undefined; }
    const blighted = hasBlight(id) && !anyShips && (getSystem(id).flagships || []).length == 0;
    const gone = getTokens(id).filter(token => ["banner", "bunker"].includes(token.kind) && (token.damaged || blighted));
    if (gone.length == 0) { return undefined; }
    getSystem(id).tokens = getTokens(id).filter(token => !gone.includes(token));
    return gone.map(token => ({ token: true, owner: token.owner, building: token.kind == "banner" ? "Banner" : "Bunker", damaged: token.damaged === true, blight: !token.damaged }));
});
