// Blighted Reach campaign (#299): the Planet Breaker's Planet Hammer. Breaking Worlds in full (each
// Rival may battle first, then everyone's Outrage, the buildings, the Refugees and the Court), the
// Hammer in Act III, and the Refugees' Resettle. Taking Hammer Fragments is in fateboard.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const planetBreakerFate = 11;
// The Refugees, one for each planet type (courtdeck.js)
const refugeeNumbers = { materials: 364, fuel: 365, weapons: 366, relics: 367, psionics: 368 };

const breakWeights = {
    objective: 6,  // any planet in Act II: its objective advances 6
    any: 1,        // any planet in Act III
    building: 2,   // each Rival or Free building destroyed
    own: -3,       // each of its own
    outrage: -0.5  // each resource of that type it holds, which its Outrage would stop it spending
};

function hasPlanetHammer(player) {
    // A Lore card: it stays with its player in Act III, whatever Fate they then have
    if (campaign == null || campaign.act < 2 || player == null || campaign.players[player.number] == null || (player.hammerFragments || 0) < 6) { return false; }
    return hasFate(player, planetBreakerFate) || (campaign.act == 3 && getCampaignPlayer(player).previousFate == planetBreakerFate);
}

function getHammerSystem() {
    return getSystemIds().find(id => getTokens(id).some(token => token.kind == "hammer")) || null;
}

function canBreakAt(id) {
    return isPlanet(id) && !getTokens(id).some(token => token.kind == "brokenWorld");
}

function canBreakAtPeace(player, id) {
    // Destroying others' buildings is harm: not at Peace without a Weapon (Ceasefires, fateboard.js)
    return getBuildings(id).every(building => building.owner == player.number) || !isPeaceBlocked(id, player.number);
}

function getBreakWorth(player, id) {
    const w = breakWeights, buildings = getBuildings(id);
    const own = buildings.filter(building => building.owner == player.number).length;
    return (campaign.act == 2 && getCampaignPlayer(player).objective > 0 ? w.objective : w.any) + (buildings.length - own) * w.building + own * w.own + (player[getPlanetResource(id) + "Value"] || 0) * w.outrage;
}

function getHammerTarget(player) {
    // Where a bot with the Planet Hammer wants its Flagship (fateboard.js getFateMoveTarget)
    const at = getHammerSystem();
    const spot = id => at != null ? id == at : canBreakAt(id);
    return { flagship: true, test: id => spot(id) && canTakeFragment(player, id), score: id => getBreakWorth(player, id), escort: id => getMostRivalFresh(player, id) - getShips(id, player.number).fresh,
        why: at != null ? "for its Fate: to its Hammer token, to control the planet and break it" : "for its Fate: to a planet to break with its Planet Hammer" };
}

registerCampaignHook("extraActionUses", (player, action) => {
    // They make a Build, Battle or Repair worth playing a card for, until its Guild actions are decided
    if (campaign == null || player.isHuman || player.guildActions != null || !["build", "battle", "repair"].includes(action)) { return undefined; }
    if (action == "repair") { return campaign.act == 2 && hasFate(player, planetBreakerFate) && getFateBoardOffer(player, "fragment") != null ? 1 : undefined; }
    if (!hasPlanetHammer(player)) { return undefined; }
    return getFateBoardOffer(player, action == "build" ? "prepare" : "break") != null ? 1 : undefined;
});

// Breaking Worlds. "In turn order, each Rival may choose to battle you at the planet with the Hammer
// token. After these battles, if you control the planet", it breaks

function getBreakRivals(player, system) {
    // The Rivals who could battle it there, in turn order
    const index = players.indexOf(player);
    return players.slice(index + 1).concat(players.slice(0, index)).filter(rival => typeof rival.number == "number" && getBattlePlacesFor(rival, player).includes(system));
}

function wantsBreakBattle(rival, player, system) {
    // A bot: only with good odds, as it stops everyone's Outrage or at least takes Trophies
    return isFavourableBattle(getBattleOdds(rival, player, system));
}

function startBreakWorld(player, system) {
    // For a bot (its step ticked) or a human player (their Fate window)
    const rivals = getBreakRivals(player, system).filter(rival => rival.isHuman || wantsBreakBattle(rival, player, system));
    if (rivals.length == 0) { finishBreakWorld(player, system); return; }
    campaign.breakWorld = { player: player.number, system: system, rivals: rivals.map(rival => rival.number), done: [] };
    SaveAllSettings();
    queueLeaderWindow(showBreakBattles);
}

// Not decided yet, and no window open or waiting for it: closed with its X, or the page was reloaded
let breakWindowWaiting = false;

function resumeBreakWorld() {
    if (campaign == null || campaign.breakWorld == null || breakWindowWaiting) { return; }
    breakWindowWaiting = true;
    queueLeaderWindow(showBreakBattles, true);
}

registerCampaignHook("modeChanged", () => { breakWindowWaiting = false; resumeBreakWorld(); });

function showBreakBattles() {
    const breaking = campaign == null ? null : campaign.breakWorld;
    breakWindowWaiting = false;
    if (breaking == null) { return; }
    const player = getPlayer(breaking.player);
    const next = breaking.rivals.find(number => !breaking.done.includes(number));
    const rows = breaking.rivals.map(number => {
        const rival = getPlayer(number), done = breaking.done.includes(number);
        const buttons = done || number != next ? "" : "<button type=\"button\" class=\"btn btn-primary btn-sm turnact\" id=\"breakBattle\" onclick=\"openBreakBattle()\"><i class=\"bi bi-crosshair\"></i> Battle</button>"
            + (rival.isHuman ? " <button type=\"button\" class=\"btn btn-outline-secondary btn-sm turnact\" id=\"breakPass\" onclick=\"passBreakBattle()\">Don't</button>" : "");
        return getTurnRow("<i class=\"bi bi-" + (done ? "check-lg" : "crosshair") + "\"></i>", getPlayerTag(rival) + (rival.isHuman ? " may battle " : " battles ") + getPlayerTag(player), done ? "Done" : number != next ? "After the battle before it" : rival.isHuman ? "Your choice" : "Good odds", buttons);
    }).join("");
    showLeaderWindow(player, "Break World", "<p class=\"mb-2\">" + getPlayerTag(player) + " is breaking <b>" + getSystemName(breaking.system) + "</b>. First, in turn order, each Rival there may battle them:</p>" + rows
        + (next == null ? "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"breakGo\" onclick=\"endBreakBattles()\">" + (getControllerFor(breaking.system, player.number) == player.number ? "Break the world" : getPlayerTag(player) + " doesn't control it: it isn't broken") + "</button>" : ""));
    const modal = document.getElementById("guildModal");
    modal.removeEventListener('hidden.bs.modal', resumeBreakWorld);
    modal.addEventListener('hidden.bs.modal', resumeBreakWorld, { once: true });
}

function passBreakBattle() {
    const breaking = campaign.breakWorld;
    breaking.done.push(breaking.rivals.find(number => !breaking.done.includes(number)));
    SaveAllSettings();
    showBreakBattles();
}

function openBreakBattle() {
    // The Battle window for that Rival, against the Planet Breaker there. Closed, this window comes back
    const breaking = campaign.breakWorld, number = breaking.rivals.find(other => !breaking.done.includes(other));
    breaking.done.push(number);
    SaveAllSettings();
    // Back here once the battle is over
    breakWindowWaiting = true;
    queueLeaderWindow(showBreakBattles);
    document.getElementById("guildModal").addEventListener('hidden.bs.modal', () => {
        document.querySelector("#player" + number + " ." + turnTools.battle.icon).click();
        const input = document.getElementById("battleDefender" + breaking.player);
        if (input != null && !input.checked) { input.checked = true; input.onchange(); }
        if (battle.boardSystem != breaking.system) { chooseBattleSystem(breaking.system); }
    }, { once: true });
    closeLeaderWindow();
}

function endBreakBattles() {
    const breaking = campaign.breakWorld;
    campaign.breakWorld = null;
    const player = getPlayer(breaking.player);
    closeLeaderWindow();
    if (getControllerFor(breaking.system, player.number) != player.number) {
        SaveAllSettings();
        showMessageToast("Player " + player.number + ": Break World", "It no longer controls " + getSystemName(breaking.system) + ", so the Hammer token stays.");
        return;
    }
    finishBreakWorld(player, breaking.system);
}

function applyBreakingWorlds(system, card, gone = []) {
    // The Breaking Worlds card, for the Planet Hammer and Planet-Eater Loose (fatevox.js), on the app's
    // board, panels and Court. What changed: { resource, lost, destroyed, count, scrapped }
    const resource = getPlanetResource(system);
    ["hammer", "brokenWorld"].forEach(kind => removeToken(system, kind));
    addToken(system, "brokenWorld", null);
    // Outrage discards that type's Guild cards (slots.js provokeOutrage): name them
    const lost = players.map(player => ({ player: player, cards: getPlayerGuildCards(player).filter(held => held != null && held.resource == resource && !held.keepOnOutrage) })).filter(item => item.cards.length > 0);
    players.forEach(player => provokeOutrage(player, resource, { card: card }));
    // Onto the Breaking Worlds card, not Trophies
    const destroyed = getBuildings(system).slice().map(building => {
        removeBuilding(system, building.owner, building.kind);
        return (typeof building.owner == "number" ? "Player " + building.owner + "'s " : "a Free ") + building.kind;
    });
    campaign.brokenBuildings = (campaign.brokenBuildings || 0) + destroyed.length;
    players.forEach(player => { if (typeof player.number == "number") { syncPanelFromBoard(player); } });
    addRefugees(resource);
    // That type's Guild cards in the Court are scrapped; their agents go back
    const scrapped = (courtMarket || []).filter(entry => { const held = getCourtCard(entry.number); return !gone.includes(entry.number) && held != null && held.type == "guild" && held.resource == resource; });
    scrapped.forEach(entry => getCourtDeck().changes.push({ number: getBaseCardNumber(entry.number), copies: -1, from: "Scrapped by " + card }));
    return { resource: resource, lost: lost, destroyed: destroyed, scrapped: scrapped };
}

function addRefugees(resource) {
    // "Place it on top of the Court deck": once for each type
    const deck = getCourtDeck(), number = refugeeNumbers[resource];
    if (deck.changes.some(change => change.number == number)) { return false; }
    deck.changes.push({ number: number, copies: 1, from: "Breaking Worlds" });
    return true;
}

function finishBreakWorld(player, system) {
    const name = preludeResourceNames[getPlanetResource(system)];
    const first = !getCourtDeck().changes.some(change => change.number == refugeeNumbers[getPlanetResource(system)]);
    const harms = getBuildings(system).some(building => building.owner != player.number);
    // Disgrace: "If a Member harms a Free city, they scrap their Member title" (Breaking Worlds harms all buildings there)
    const disgraced = getBuildings(system, freeOwner, "city").length > 0
        && isCommonwealthInPlay() && isCommonwealthMember(player.number)
        && disgraceMember(player.number, "harmed a Free city in round " + roundNumber + " (Break World at " + getSystemShortName(system) + ")");
    const result = applyBreakingWorlds(system, "Break World");
    if (harms && board.clusterTokens != null) { applyCeasefireAfterBattle(system, player); }
    const leaving = result.scrapped.map(entry => entry.number);
    if (leaving.length > 0) { courtMarket = courtMarket.filter(entry => !leaving.includes(entry.number)); }
    if (campaign.act == 2) { advanceObjective(player, 6, "used Break World (Crush a Planet into Dust)"); }
    refreshTurnSummary();
    SaveAllSettings();
    const step = (icon, text) => getTickStep(getStepLine(icon, text));
    queueLeaderWindow(() => showLeaderWindow(player, "Break World", "<p class=\"small mb-2\">" + getSystemName(system) + " is broken. The app has changed its board, panels and Court. Do the same on the table:</p>"
        + step("<i class=\"bi bi-hammer\"></i>", "<b>Flip the Hammer token</b> at " + getSystemName(system) + " to Broken World: no building slots there now")
        + step(getGameIcon(result.resource), "<b>Everyone Provokes " + name + " Outrage</b>" + (result.lost.length > 0 ? ". Discard " + result.lost.map(item => getPlayerTag(item.player) + "'s " + item.cards.map(held => held.name).join(" and ")).join("; ") : ""))
        + step(getGameIcon("cities"), result.destroyed.length > 0 ? "<b>Destroy</b> " + result.destroyed.join(", ") + ": onto the Breaking Worlds card, no Trophies, and no one Ransacks the Court" : "No buildings there to destroy")
        + (disgraced ? step("<i class=\"bi bi-people\"></i>", "<b>Commonwealth:</b> " + (player.isHuman ? "you harmed a Free city and are Disgraced: scrap your" : "Player " + player.number + " harmed a Free city and is Disgraced: scrap its") + " Member title. It can't become a Member again") : "")
        + (first ? step("<i class=\"bi bi-person-vcard\"></i>", "<b>" + getCourtCard(refugeeNumbers[result.resource]).name + "</b> goes on top of the Court deck") : "")
        + (result.scrapped.length > 0 ? step("<i class=\"bi bi-bank\"></i>", "<b>Scrap from the Court:</b> " + result.scrapped.map(entry => getCourtCard(entry.number).name).join(", ") + ". Their agents go back. Then refill the Court") : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"breakDone\" onclick=\"closeLeaderWindow()\">Done</button>"));
}

function applyBreakerResolution(player, state) {
    // The end of Act II: failed, its Planet Hammer is scrapped, and its tokens go to the supply
    if (campaign.act != 2 || state.fate != planetBreakerFate || state.completed) { return; }
    player.hammerFragments = 0;
    getSystemIds().forEach(id => { getSystem(id).tokens = getTokens(id).filter(token => !["hammer", "hammerFragment"].includes(token.kind)); });
}

// The Refugees' Resettle, instead of a Build: a Free city on a planet of their type you control, your
// Outrage of it cleared, and that resource up to your empty slots

function getRefugeeCards(player) {
    // "Scrap this if you have the Planet Hammer"
    return hasPlanetHammer(player) ? [] : Object.keys(refugeeNumbers).filter(resource => (player.guildCards || []).includes(refugeeNumbers[resource]));
}

function getResettleSystems(player, resource) {
    return getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource && getEmptySlotCount(id) > 0 && getControllerFor(id, player.number) == player.number);
}

function getResettleGain(player, resource) {
    return Math.min(getEmptySlots(player), getResourceSupply(resource));
}

function applyResettle(player, system) {
    // The board, its Outrage and its card. The resources are the offer's, or the window's
    const resource = getPlanetResource(system);
    placeBuilding(system, freeOwner, "city");
    if ((player.outraged || []).includes(resource)) { clearOutrage(player, resource); }
    player.guildCards = (player.guildCards || []).filter(number => number != refugeeNumbers[resource]);
    showGuildCardsRow(player);
    players.forEach(syncPanelFromBoard);
}

function getResettleOffers(player, can) {
    // A bot's: worth it for resources, or to be rid of an Outrage
    if (campaign == null || campaign.act < 2 || !can("build")) { return []; }
    const options = getRefugeeCards(player).flatMap(resource => getResettleSystems(player, resource).slice(0, 1).map(system => ({ system: system, resource: resource, gain: getResettleGain(player, resource), outraged: (player.outraged || []).includes(resource) })))
        .filter(option => option.gain + (option.outraged ? 1 : 0) >= 2).sort((a, b) => b.gain + (b.outraged ? 1 : 0) - a.gain - (a.outraged ? 1 : 0));
    if (options.length == 0) { return []; }
    const best = options[0], name = preludeResourceNames[best.resource];
    return [{ label: "Resettle instead of a Build", text: "place a Free city at " + getSystemName(best.system) + (best.outraged ? ", clear its " + name + " Outrage" : "") + (best.gain > 0 ? ", gain " + best.gain + " " + name : "") + " and tuck " + getCourtCard(refugeeNumbers[best.resource]).name + " under Breaking Worlds",
        gains: best.gain > 0 ? { [best.resource]: best.gain } : {}, decided: true, why: best.gain > 1 ? best.gain + " resources for one Build." : "Its " + name + " Outrage is cleared.", where: { kind: "fate:resettle", system: best.system } }];
}

Object.entries(refugeeNumbers).forEach(([resource, number]) => humanGuildActions.push(["resettle_" + resource, "Resettle", number, "build", "a Free city on a planet of its type you control, clear that Outrage, and fill your empty slots with it"]));

function getResettleKind(kind) {
    return typeof kind == "string" && kind.startsWith("resettle_") ? kind.slice(9) : null;
}

registerCampaignHook("humanGuildBlock", (player, kind) => {
    const resource = getResettleKind(kind);
    if (resource == null) { return undefined; }
    return hasPlanetHammer(player) ? "scrap it: you have the Planet Hammer" : getResettleSystems(player, resource).length == 0 ? "no " + preludeResourceNames[resource] + " planet you control with an empty slot" : null;
});

registerCampaignHook("showHumanGuild", (player, kind) => {
    const resource = getResettleKind(kind);
    if (resource == null) { return undefined; }
    const name = preludeResourceNames[resource], gain = getResettleGain(player, resource), clears = (player.outraged || []).includes(resource);
    showLeaderWindow(player, "Resettle", "<div class=\"small text-secondary mb-2\">" + getCourtCard(refugeeNumbers[resource]).name + " &middot; instead of a Build</div><p class=\"mb-2\">Place a <b>Free city</b>"
        + (clears ? ", <b>clear your " + name + " Outrage</b>" : "") + (gain > 0 ? ", <b>gain " + gain + " " + name + "</b>" : "") + ", and tuck this card under Breaking Worlds. Where?</p><div class=\"d-grid gap-2 mb-2\">"
        + getResettleSystems(player, resource).map(id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(id) + "\" id=\"resettle_" + id + "\" onclick=\"confirmResettle('" + id + "')\">" + getSystemName(id) + "<small class=\"d-block text-secondary\">" + getPiecesText(id) + "</small></button>").join("")
        + "</div><button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
    return true;
});

function confirmResettle(system) {
    const player = getTurnPlayer(), resource = getPlanetResource(system), gain = getResettleGain(player, resource);
    applyResettle(player, system);
    if (gain > 0) { setPlayerResource(player, resource, player[resource + "Value"] + gain); }
    recordBoardAction(player, { action: "build", guild: "resettle", text: "Resettle: a Free city at " + getSystemName(system) + (gain > 0 ? ", " + gain + " " + preludeResourceNames[resource] : ""), undo: false });
    if (gain > 0) { showSlotAdvice(player, [resource]); }
    closeLeaderWindow();
}
