// Blighted Reach campaign (#85): the Caretaker's later Acts (Fate 5), as its cards say.
// - its Golems at Act I's Resolution, and flipped Awake in its Act II and III setups
// - how many Lore cards each player has, with the ones their Fates gave them (Act II's objective)
// - Golems Sate Their Appetite (Edict 10, Act III)
// - its Act III grand ambitions: scrapping 1 Lore card, then 1 Golem, at the end of a chapter
// - when a bot spends its Golems, and which Golems and cards it gives up
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const caretakerFate = 5, appetiteEdict = 10;

// Golems out of the game

function getScrappedGolems() { return campaign.scrappedGolems || []; }

function applyCaretakerResolution(player, state) {
    // Act I. Completed: "Place all Golem tokens from the map onto your Golem Hearth". Failed: "Scrap all
    // Golem tokens on the map"
    if (campaign.act != 1 || state.fate != caretakerFate) { return; }
    let count = 0;
    getSystemIds().forEach(id => {
        const tokens = getTokens(id), left = tokens.filter(token => token.kind != "golem");
        count += tokens.length - left.length;
        getSystem(id).tokens = left;
    });
    for (let i = 0; i < count; i++) {
        if (state.completed) { getGolems(player).push({ type: null, awake: false, hearth: true }); } else { campaign.scrappedGolems = getScrappedGolems().concat(null); }
    }
    state.golems = state.golemsSeen = getGolems(player).length;
}

// Lore cards held: the ones from the lore deck, and the ones each Fate's setup or Resolution gave, as they are in
// Act II. The Caretaker's own is Golem Hearth

const fateLoreCards = { 2: "Book of Liberation", 5: "Golem Hearth", 6: "People's Hero", 10: "Song of the Banner", 11: "Planet Hammer", 12: "Pirate Hoard", 14: "Well of Empathy", 15: "Oath of Peace", 16: "Claims of Nobility" };

function getFateLore(player) {
    const state = getCampaignPlayer(player);
    if (state == null) { return []; }
    const own = fateLoreCards[state.fate];
    // Imperial Authority stays in play after the Steward, until its holder is an Outlaw
    const authority = (state.fate == 1 || (campaign.firstFates || {})[player.number] == 1) && !(state.buried || []).includes("Imperial Authority");
    return (own != null ? [own] : []).concat(authority ? ["Imperial Authority"] : []);
}

function getLoreHeld(player) { return (player.lore || []).length + getFateLore(player).length; }

function countRivalsWithLessLore(player) {
    // Build the Largest Collection: "1 for each Rival you have more lore cards than"
    return players.filter(other => other !== player && campaign.players[other.number] != null && getLoreHeld(other) < getLoreHeld(player)).length;
}

function noteLoreSecured(player, count) {
    // Collect the Galaxy's Knowledge: "2 each time you secure a lore card". An attached card is secured too
    if (count > 0 && campaign != null && campaign.act == 2 && hasFate(player, caretakerFate)) { advanceObjective(player, count * 2, "Secured " + (count == 1 ? "a Lore card" : count + " Lore cards") + " (Collect the Galaxy's Knowledge)"); }
}

// How much a bot Caretaker wants to Secure and Influence in Act II, from the Court (steering.js). Influence is the
// last thing a bot does with a card (rules.js actionPriority), so without this it comes too late to win Lore

const lorePlanWeights = { secure: 0.5, secureLore: 1.5, influence: 0.25, influenceLore: 0.75 };

function bringsLore(entry) {
    // Lore itself, or attached to it
    return isLoreCourtNumber(entry.number) || (entry.attached || []).some(isLoreCourtNumber);
}

function getLorePlan(player) {
    const w = lorePlanWeights;
    if (!isMarketKnown()) { return { secure: { add: w.secure } }; }
    const securable = getCardsToSecure(player);
    const librarians = (player.guildCards || []).includes(librariansNumber) && getLoreDeck().length > 0;
    const plan = { secure: { add: securable.length > 0 && (librarians || securable.some(entry => bringsLore(entry))) ? w.secureLore : w.secure, reason: "for Lore" } };
    // Lore it isn't ahead for yet, or nothing it could secure
    const behind = courtMarket.some(entry => bringsLore(entry) && !securable.includes(entry) && !isMarketCardClosed(entry));
    if (behind) { plan.influence = { add: w.influenceLore, reason: "to be ahead on a Lore card" }; }
    else if (securable.length == 0 && librarians) { plan.influence = { add: w.influence, reason: "to have a card to secure, which brings Lore" }; }
    return plan;
}

// When a bot spends a Golem (fatebots.js getGolemPreludeOffers)

function getCaretakerSpendReason(player, golem, plan, receiver, passed, spending) {
    // Why a bot Caretaker spends this Awake Golem now, or null to keep it. receiver: the Rival it would go to
    // (null: no Rival has room, so it stays, Sleeping). spending: how many it's spending already, passed: to Rivals
    const left = getGolems(player).length - passed;
    if (campaign.act == 1) {
        if (receiver == null) { return "No Rival has room for it, so it keeps the Golem, and its objective advances 2."; }
        // Each ambition it wins counts every Golem it still has, so they're worth keeping until scoring
        const objective = (getCampaignPlayer(player).objective ?? 0) - spending * 2;
        const awake = getGolems(player).filter(other => other.awake).length - spending;
        if (objective <= 0) { return null; }
        if (objective <= awake * 2) { return "Spending its Golems completes its objective."; }
        const winning = [...new Set(declaredAmbitions)].filter(ambition => wouldWinAmbition(player, ambition)).length;
        const cards = getUnplayedCards(player.cards).length;
        if (roundNumber < chaptersInAct[1]) { return null; }
        if (winning == 0 && cards <= 3) { return "It isn't winning an ambition and the Act is nearly over, so spending it is what advances its objective."; }
        if (winning == 1 && cards <= 1) { return "The Act is nearly over: spending it advances its objective 2 for certain."; }
        return null;
    }
    if (receiver == null) {
        if (plan != null) { return plan.why + " No Rival has room for it, so it keeps the Golem."; }
        // Sleeping, it doesn't make it scrap a Guild card (Golems Sate Their Appetite)
        return campaign.act == 3 && getPlayerGuildCards(player).length > 0 ? "Sleeping, it doesn't make it scrap a Guild card (Golems Sate Their Appetite)." : null;
    }
    // Its Golems are for its grand ambitions: 1 to scrap in each chapter of Act III
    const needed = campaign.act == 2 ? chaptersInAct[3] : chaptersInAct[3] - roundNumber + 1;
    return plan != null && left > needed ? plan.why + " It has more Golems than its grand ambitions need." : null;
}

// Golems Sate Their Appetite (Edict 10): "First, Consume Sentience. In turn order, each player must scrap 1
// Guild card for each Awake Golem they have, ignoring the limits of protected Guild cards. If they have no Guild
// cards, scrap the leftmost Guild card in the Court that has any agents, and scrap those agents. Then, Golems
// Awaken. Flip all Sleeping Golems to Awake."

function scrapGolemDeckCard(number, from) {
    // Out of the game, not onto the Court discard pile (courtdeck.js noteCourtDiscards)
    // Its own name: courtdeck.js's scrapDeckCard is the Court deck window's Scrap button (#311)
    // A second copy from the Court is the card itself (#311)
    number = getBaseCardNumber(number);
    if (isTrackedDeckCard(number)) { getCourtDeck().changes.push({ number: Number(number), copies: -1, from: from }); }
    if (getCourtDeck().held != null) { delete getCourtDeck().held[number]; }
}

function scrapHeldGuildCards(player, numbers) {
    const names = numbers.map(number => getCourtCard(number).name);
    player.guildCards = player.guildCards.filter(number => !numbers.includes(number));
    numbers.forEach(number => scrapGolemDeckCard(number, "Golems Sate Their Appetite"));
    showGuildCardsRow(player);
    return names;
}

function scrapLeftmostCourtCard() {
    // { card, agents: [[player number, count]], next } or null with no such card. A card attached to it slides down
    const entry = courtMarket.find(item => (getCourtCard(item.number) || {}).type == "guild" && Object.values(item.agents || {}).some(count => count > 0));
    if (entry == null) { return null; }
    const agents = Object.entries(entry.agents).filter(([, count]) => count > 0).map(([number, count]) => [Number(number), count]);
    agents.forEach(([number, count]) => { const state = campaign.players[number]; if (state != null) { state.agentsScrapped = (state.agentsScrapped || 0) + count; } });
    const attached = entry.attached || [], card = getCourtCard(entry.number).name;
    scrapGolemDeckCard(entry.number, "Golems Sate Their Appetite");
    if (attached.length > 0) { entry.number = attached[0]; entry.attached = attached.slice(1); entry.agents = {}; } else { removeFromMarket(entry.number); }
    return { card: card, agents: agents, next: attached.length > 0 ? getCourtCard(attached[0]).name : null };
}

function getAppetiteScraps(player, count) {
    // The Guild cards a bot gives up: the ones worth least to it
    return getPlayerGuildCards(player).slice().sort((a, b) => getGuildCardWorth(player, a.number, false) - getGuildCardWorth(player, b.number, false)).slice(0, count).map(card => card.number);
}

let appetitePicks = [];

function getAppetiteIntro() {
    return "<p class=\"small mb-2\">In turn order, each player scraps <b>1 Guild card for each Awake Golem</b> they have, protected ones too. With no Guild cards, the leftmost Guild card in the Court with agents is scrapped, and those agents. Then every Golem flips Awake.</p>";
}

function showGolemsSate() {
    // Saved as it goes, so a reload carries on from the player it had reached
    const state = roundEvent.appetite = roundEvent.appetite || { order: getTurnOrder().map(player => player.number), lines: [], done: false };
    while (state.order.length > 0) {
        const player = getPlayer(state.order[0]);
        const awake = getGolems(player).filter(golem => golem.awake).length;
        const cards = getPlayerGuildCards(player).filter(card => card != null);
        if (awake > 0 && player.isHuman && cards.length > awake) {
            appetitePicks = [];
            SaveAllSettings();
            renderAppetitePick();
            return;
        }
        applyAppetite(player, awake, getAppetiteScraps(player, awake));
    }
    if (!state.done) {
        const sleeping = players.map(player => ({ player: player, names: getGolems(player).filter(golem => !golem.awake).map(golem => golem.type != null ? getGolemName(golem) : "Golem") })).filter(item => item.names.length > 0);
        flipGolemsAwake();
        state.lines.push(sleeping.length > 0 ? getStepLine("<i class=\"bi bi-sun-fill\"></i>", "Flip every Sleeping Golem <b>Awake</b>: " + sleeping.map(item => getPlayerTag(item.player) + "'s " + item.names.join(" and ")).join(", "))
            : getStepLine("<i class=\"bi bi-sun-fill\"></i>", "No Golem is Sleeping, so none to flip"));
        state.done = true;
        SaveAllSettings();
    }
    showEdictSteps(appetiteEdict, "Golems Sate Their Appetite", getAppetiteIntro(), state.lines);
}

function applyAppetite(player, awake, numbers) {
    const state = roundEvent.appetite;
    state.order.shift();
    if (awake > 0 && numbers.length > 0) {
        state.lines.push(getStepLine("<i class=\"bi bi-trash3\"></i>", getPlayerTag(player) + " scraps <b>" + scrapHeldGuildCards(player, numbers).join("</b> and <b>") + "</b> (" + awake + " Awake Golem" + (awake == 1 ? "" : "s") + ")"));
    } else if (awake > 0) {
        const court = scrapLeftmostCourtCard();
        state.lines.push(court == null ? getStepLine("<i class=\"bi bi-dash-circle\"></i>", getPlayerTag(player) + " has no Guild cards, and no Guild card in the Court has agents: nothing is scrapped")
            : getStepLine("<i class=\"bi bi-trash3\"></i>", getPlayerTag(player) + " has no Guild cards: scrap <b>" + court.card + "</b> from the Court, with " + court.agents.map(([number, count]) => getPlayerTag(getPlayer(number)) + "'s " + count + " agent" + (count == 1 ? "" : "s")).join(" and ")
                + ". " + (court.next != null ? "<b>" + court.next + "</b>, attached to it, takes its place" : "Then refill the Court")));
    }
    SaveAllSettings();
}

function renderAppetitePick() {
    const player = getPlayer(roundEvent.appetite.order[0]);
    const golems = getGolems(player).filter(golem => golem.awake), need = golems.length, ready = appetitePicks.length == need;
    const names = golems.map(getGolemName);
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + appetiteEdict + " &middot; Golems Sate Their Appetite</div>" + getAppetiteIntro()
        + (roundEvent.appetite.lines.length > 0 ? roundEvent.appetite.lines.map(line => getTickStep(line)).join("") : "") + "</div>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">Your Guild cards</div><p class=\"mb-2\">" + getPlayerTag(player) + " has " + need + " Awake Golem" + (need == 1 ? "" : "s") + " (" + names.join(", ") + "). Choose <b>" + need + " Guild card" + (need == 1 ? "" : "s") + " to scrap</b>: "
        + (need == 1 ? "it's" : "they're") + " out of the game.</p><div class=\"caretakerpick\">"
        + getPlayerGuildCards(player).filter(card => card != null).map(card => getCaretakerChoice("appetite" + card.number, getGameIcon(card.resource), card.name, card.protected ? "Protected, but it can be scrapped here" : "", appetitePicks.includes(card.number), "toggleAppetite(" + card.number + ")")).join("") + "</div></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"appetiteDone\"" + (ready ? " onclick=\"confirmAppetite()\"" : " disabled") + ">" + (ready ? "Scrap " + appetitePicks.map(number => getCourtCard(number).name).join(" and ") : "Choose " + (need - appetitePicks.length) + (appetitePicks.length > 0 ? " more" : "")) + "</button>", player, true);
}

function getCaretakerChoice(id, icon, name, note, chosen, action) {
    // A row to tap: a card or a Golem to scrap
    return "<button type=\"button\" class=\"btn ambpick" + (chosen ? " active" : "") + "\" id=\"" + id + "\" aria-pressed=\"" + chosen + "\" onclick=\"" + action + "\"><span class=\"ambpickicon\">" + icon + "</span><span class=\"flex-fill\"><b>" + name + "</b>"
        + (note != "" ? "<small>" + note + "</small>" : "") + "</span>" + (chosen ? "<i class=\"bi bi-check-circle-fill\"></i>" : "<i class=\"bi bi-circle\"></i>") + "</button>";
}

function toggleAppetite(number) {
    const player = getPlayer(roundEvent.appetite.order[0]), need = getGolems(player).filter(golem => golem.awake).length;
    if (appetitePicks.includes(number)) { appetitePicks = appetitePicks.filter(other => other != number); }
    // One needed: a tap on another changes it
    else if (need == 1) { appetitePicks = [number]; } else if (appetitePicks.length < need) { appetitePicks.push(number); }
    renderAppetitePick();
}

function confirmAppetite() {
    const player = getPlayer(roundEvent.appetite.order[0]);
    applyAppetite(player, appetitePicks.length, appetitePicks);
    appetitePicks = [];
    showGolemsSate();
}

// Its grand ambitions (Act III): "At the end of a chapter, you have a Golem and choose to scrap 1 lore card you have
// except the Golem Hearth", and "you choose to scrap 1 Golem you have". Each once per chapter, the lore card first

let caretakerScrap = null;

function getBotCaretakerScraps(player) {
    // { lore, golem }: which to do this chapter for the most Power over what's left of the Act, with what it has now
    const best = (chapter, golems, lore) => {
        if (chapter > chaptersInAct[3]) { return { power: 0 }; }
        const power = count => count == 0 ? 0 : grandAmbitionPower[chapter][count - 1];
        const options = [[0, 0]].concat(golems > 0 ? [[1, 0]] : [], golems > 0 && lore > 0 ? [[0, 1], [1, 1]] : []);
        return options.map(([golem, card]) => ({ golem: golem == 1, lore: card == 1, power: power(golem + card) + best(chapter + 1, golems - golem, lore - card).power }))
            .reduce((top, option) => option.power > top.power ? option : top);
    };
    return best(roundNumber, getGolems(player).length, (player.lore || []).length);
}

function showCaretakerScrap(then) {
    // After scoring in Act III. True if the window is shown; then runs once it's done
    const player = campaign.act == 3 ? players.find(other => campaign.players[other.number] != null && hasFate(other, caretakerFate)) : null;
    if (player == null || getGolems(player).length == 0) { return false; }
    const chapter = campaign.act + ":" + roundNumber;
    if (getCampaignPlayer(player).scrapped === chapter) { return false; }
    caretakerScrap = { player: player, then: then, lore: null, golem: null };
    if (!player.isHuman) {
        const plan = getBotCaretakerScraps(player);
        if (plan.lore) { caretakerScrap.lore = player.lore[0]; }
        // A Sleeping one first: an Awake one has an action
        if (plan.golem) { caretakerScrap.golem = getGolems(player).map((golem, index) => ({ index: index, worth: golem.awake ? 1 : 0 })).sort((a, b) => a.worth - b.worth)[0].index; }
    }
    renderCaretakerScrap();
    return true;
}

function renderCaretakerScrap() {
    const { player, lore, golem } = caretakerScrap;
    const golems = getGolems(player), cards = player.lore || [], human = player.isHuman;
    const count = (lore != null ? 1 : 0) + (golem != null ? 1 : 0), total = Math.min(count + getPortalSeekersCount(player), 2);
    const ambition = (number, text) => "<div class=\"turnlabel\">Grand ambition " + number + "</div><p class=\"small mb-2\">" + text + "</p>";
    const power = (grandAmbitionPower[roundNumber] || grandAmbitionPower[4]);
    const loreIcon = "<i class=\"bi bi-book\"></i>", golemIcon = "<i class=\"bi bi-gem\"></i>";
    const names = [lore != null ? getLoreCard(lore).name : null, golem != null ? "the " + (golems[golem].type != null ? getGolemName(golems[golem]) : "Golem") : null].filter(name => name != null);
    const note = "<div class=\"cardpicknote\">" + (total == 0 ? "One fulfilled is " + power[0] + " Power, both " + power[1] + "." : (total == 2 ? "Both fulfilled" : "One fulfilled") + ": <b>+" + power[total - 1] + " Power</b>.") + "</div>";
    let html;
    if (human) {
        html = "<p class=\"mb-2\">The end of chapter " + roundNumber + ". You may do either, or both. What you scrap is out of the game.</p>"
            + "<div class=\"turnsection\">" + ambition(1, "You have a Golem, so you may scrap 1 Lore card (not Golem Hearth).")
            + (cards.length == 0 ? "<p class=\"small text-secondary mb-0\">You have no Lore card to scrap.</p>" : "<div class=\"caretakerpick\">" + cards.map(number => getCaretakerChoice("scrapLore" + number, loreIcon, getLoreCard(number).name, getLoreCard(number).text, lore == number, "pickCaretakerScrap('lore', " + number + ")")).join("") + "</div>") + "</div>"
            + "<div class=\"turnsection\">" + ambition(2, "You may scrap 1 Golem" + (cards.length > 0 ? ", after the Lore card." : ".")) + "<div class=\"caretakerpick\">"
            + golems.map((item, index) => getCaretakerChoice("scrapGolem" + index, golemIcon, getGolemName(item), (item.awake ? "Awake" : "Sleeping") + (isOnHearth(player, item) ? ", on Golem Hearth" : ", in a resource slot"), golem == index, "pickCaretakerScrap('golem', " + index + ")")).join("") + "</div></div>" + note
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"caretakerScrapDone\" onclick=\"applyCaretakerScrap()\">" + (names.length == 0 ? "Scrap nothing" : "Scrap " + names.join(" and ")) + "</button>";
    } else {
        const lines = (lore != null ? [getStepLine(loreIcon, getPlayerTag(player) + " scraps the Lore card <b>" + getLoreCard(lore).name + "</b>")] : [])
            .concat(golem != null ? [getStepLine(golemIcon, getPlayerTag(player) + " scraps its " + (golems[golem].type != null ? "<b>" + getGolemName(golems[golem]) + "</b> Golem" : "<b>" + (golems[golem].awake ? "Awake" : "Sleeping") + " Golem</b>"))] : []);
        const keeps = golem == null ? "It keeps its " + (golems.length == 1 ? "Golem" : golems.length + " Golems") + (roundNumber < chaptersInAct[3] ? " for later chapters, when a grand ambition is worth more." : ".")
            : lore == null && cards.length == 0 ? "It has no Lore card to scrap." : lore == null ? "It keeps its Lore for later chapters, when a grand ambition is worth more." : "";
        html = "<div class=\"turnsection\"><div class=\"turnlabel\">Consume Dangerous Lore, but Silence Them</div>" + (lines.length > 0 ? "<p class=\"mb-1\">On the table, out of the game:</p>" + lines.map(line => getTickStep(line)).join("") : "")
            + (keeps != "" ? "<p class=\"small mt-2 mb-0\">" + keeps + "</p>" : "") + "</div>" + note + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"caretakerScrapDone\" onclick=\"applyCaretakerScrap()\">OK</button>";
    }
    showCampaignWindow((human ? "Your" : "Player " + player.number + "'s") + " grand ambitions", html, player, true);
}

function pickCaretakerScrap(kind, value) {
    caretakerScrap[kind] = caretakerScrap[kind] === value ? null : value;
    renderCaretakerScrap();
}

function applyCaretakerScrap() {
    const { player, then, lore, golem } = caretakerScrap;
    caretakerScrap = null;
    const state = getCampaignPlayer(player);
    if (lore != null) {
        player.lore = player.lore.filter(number => number != lore);
        campaign.scrappedLore = (campaign.scrappedLore || []).concat(lore);
        showGuildCardsRow(player);
    }
    if (golem != null) {
        const gone = getGolems(player).splice(golem, 1)[0];
        state.golems = state.golemsSeen = getGolems(player).length;
        campaign.scrappedGolems = getScrappedGolems().concat(gone.type);
    }
    state.scrapped = campaign.act + ":" + roundNumber;
    applyGrandAmbitions(player, Math.min((lore != null ? 1 : 0) + (golem != null ? 1 : 0) + getPortalSeekersCount(player), 2));
    showAllGolemPanels();
    SaveAllSettings();
    closeCampaignWindow();
    whenWindowsClosed(() => setTimeout(then, 0));
}
