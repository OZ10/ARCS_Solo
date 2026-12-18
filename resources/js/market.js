// The Court market (#74): the cards on offer and everyone's agents on them, entered in the Court
// window. From these a bot works out what to Influence and Secure, using generic values rather
// than each card's text. Secure needs more agents on the card than any Rival; the Rival agents
// on it are captured.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// The player using the Court window
let courtPlayer = null;

function isMarketKnown() {
    // Until the market has been entered, the bot has to ask about it
    return courtMarket.length > 0;
}

function getMarketAgents(entry, player) {
    return entry.agents[player.number] || 0;
}

function getRivalAgents(entry, player) {
    return players.filter(other => other !== player).map(other => getMarketAgents(entry, other));
}

function canSecureEntry(entry, player) {
    const own = getMarketAgents(entry, player), most = Math.max(...getRivalAgents(entry, player));
    // A tie for most is enough with a campaign's Spirit of Freedom (campaign/commonwealth.js)
    const ahead = own > most || (own == most && runCampaignHook("secureTie", entry, player) === true);
    return own > 0 && ahead && !isParanoidBlocked(entry, player) && !isMarketCardClosed(entry) && !isCardBlockedFor(entry, player);
}

function isCardBlockedFor(entry, player) {
    // A card this player can't influence or secure: a campaign's Court token, for Lords and Vassals
    // of its Fief only (Feudal Courts, campaign/fiefs.js)
    return typeof isCourtTokenBlocked == "function" && isCourtTokenBlocked(entry, player);
}

function isMarketCardClosed(entry) {
    // A card no one can influence or secure for now: a campaign's Imperial Council once Decided
    return runCampaignHook("isCardClosed", entry) === true;
}

function removeFromMarket(number) {
    // A card's own number takes a copy of it when only a copy is there (#311)
    if (!courtMarket.some(entry => entry.number == number) && Number(number) < courtCopyStep) {
        const copy = courtMarket.find(entry => getBaseCardNumber(entry.number) == number);
        if (copy != null) { courtMarket = courtMarket.filter(entry => entry !== copy); return; }
    }
    courtMarket = courtMarket.filter(entry => entry.number != number);
}

// Guild Struggle (Vox): steal a Rival's Guild card when secured
const guildStruggleNumber = 30;

function getMarketCardValue(player, entry) {
    // How much the bot wants a card, from generic values by its type. A Guild card for its
    // resource icon, a Vox card by what it does, plus the agents it would capture
    const card = getCourtCard(entry.number);
    const chasingTyrant = declaredAmbitions.includes("tyrant") && isChasingAmbition(player, "tyrant");
    const rivalAgents = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);

    let value = marketValues.base;
    // A Lore card in a campaign's Court (campaign/courtcards.js)
    if (card.type == "lore") {
        value += typeof getLoreCourtValue == "function" ? getLoreCourtValue(player) : 0;
    } else if (card.type == "vox") {
        // Nothing to it while its When Secured would do nothing for it (vox.js isVoxUsable): Guild
        // Struggle with no Guild card to steal (#158), Song of Freedom when it can't seize (#267)...
        value += isVoxUsable(player, card) ? marketValues.vox[card.number] : 0;
    } else if (card.resource == "weapons") {
        if (declaredAmbitions.includes("warlord") && isChasingAmbition(player, "warlord")) { value += marketValues.perNeed * 2; }
    } else {
        value += marketValues.perNeed * getResourceNeed(player, card.resource);
    }
    // What a Guild card does (#200 phase 4): drawing a card (another turn when others have run
    // out), stealing, or a new action
    if (card.type == "guild") { value += getCardAbilityValue(card); }
    // The leader (#200): capturing their agents, and taking a card they could secure now
    const leader = typeof getLeader == "function" ? getLeader(player) : null;
    if (leader != null) {
        const threat = getLeaderThreat(player, leader);
        value += getMarketAgents(entry, leader) * leaderWeights.capture * Math.min(threat, 2) / 2;
        if (canSecureEntry(entry, leader)) { value += leaderWeights.secureDeny * Math.min(threat, 2); }
    }
    // In a campaign, what the Imperial Council is worth to it (campaignhooks.js)
    return value + rivalAgents * (chasingTyrant ? marketValues.captiveTyrant : marketValues.captive) + (runCampaignHook("marketValue", player, entry) || 0)
        + getAttachedValue(player, entry) + (runCampaignHook("attachedValue", player, entry.number) || 0);
}

// What a Guild card's ability is worth to a bot (#200 phase 4)
const cardAbilityValues = { draw: 1.5, steal: 1, action: 0.5 };

function getCardAbilityValue(card) {
    const text = card.text || "";
    let value = 0;
    if (card.drawsPlayed != null || /\bdraw/i.test(text)) { value += cardAbilityValues.draw; }
    if (/\bsteal/i.test(text) && !/cannot steal/i.test(text)) { value += cardAbilityValues.steal; }
    if (/\((Build|Move|Tax|Battle|Influence|Secure|Repair)\)/.test(text)) { value += cardAbilityValues.action; }
    return value;
}

function getAttachedValue(player, entry) {
    // Guild cards attached to it (Guild Investigators' Recover, #176) come with it when it's secured
    // A campaign's lore card attached by Librarians, worth what a Lore card in the Court is (campaign/courtcards.js)
    return (entry.attached || []).map(getCourtCard).filter(card => card != null).reduce((total, card) => total + marketValues.base + (runCampaignHook("attachedValue", player, card.number) || 0)
        + (card.type == "lore" ? (typeof getLoreCourtValue == "function" ? getLoreCourtValue(player) : 0) : card.resource == "weapons" ? (declaredAmbitions.includes("warlord") && isChasingAmbition(player, "warlord") ? marketValues.perNeed * 2 : 0)
            : card.resource == null ? 0 : marketValues.perNeed * getResourceNeed(player, card.resource)), 0);
}

function takeAttachedCards(player, entry) {
    // The Guild cards attached to a card it secured or ransacked go to its Guild row (#176)
    // In a campaign, the Believer's Faithful action cards (Teach) go into its hand instead
    // A campaign card that stays in the Court when its card is taken (Passage Storms, campaign/gatewraith.js)
    const special = runCampaignHook("takeAttached", player, entry) || [];
    const attached = (entry.attached || []).filter(number => getCourtCard(number) != null && runCampaignHook("attachedStays", player, entry, number) !== true);
    // A campaign's lore cards attached by Librarians are kept as Lore (campaign/fatedeals.js)
    const isLore = number => getCourtCard(number).type == "lore";
    attached.filter(number => getCourtCard(number).faithful == null && !isLore(number)).forEach(number => player.guildCards.push(number));
    attached.filter(isLore).forEach(number => { player.lore = (player.lore || []).concat(getCourtCard(number).lore); });
    entry.attached = [];
    attached.filter(number => getCourtCard(number).faithful != null).forEach(number => {
        const faithful = getCourtCard(number).faithful;
        drawCardIntoHand(player, makeFaithfulCard(faithful));
        // It stays in the action deck from now on (campaign/fatebots.js)
        if (typeof addFaithfulToDeck == "function") { addFaithfulToDeck(faithful); }
    });
    if (attached.length > 0) { showGuildCardsRow(player); }
    return attached.map(number => getCourtCard(number).name + (getCourtCard(number).faithful != null ? " (into " + (player.isHuman ? "your" : "its") + " hand)" : "")).concat(special);
}

function getMarketReason(player, entry) {
    // Why it wants a card, if there's a clear reason. In a campaign, the Imperial Council (campaignhooks.js)
    const special = runCampaignHook("marketReason", player, entry);
    if (special != null) { return special; }
    // Guild cards attached to it (#176)
    const attached = (entry.attached || []).map(getCourtCard).filter(card => card != null);
    if (attached.length > 0) { return "it comes with " + attached.map(card => card.name).join(" and ") + " attached"; }
    const card = getCourtCard(entry.number);
    const rivalAgents = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
    if (rivalAgents > 0 && declaredAmbitions.includes("tyrant") && isChasingAmbition(player, "tyrant")) { return "captures for Tyrant"; }
    if (card.resource == "weapons") { return declaredAmbitions.includes("warlord") && isChasingAmbition(player, "warlord") ? "chasing Warlord" : ""; }
    if (card.resource != null && getResourceNeed(player, card.resource) == 2) { return "chasing " + capitalise(preludeAmbitions[card.resource] || "warlord"); }
    return "";
}

function getCardsToSecure(player) {
    // The cards it could secure now, the one it wants most first
    return courtMarket.filter(entry => canSecureEntry(entry, player))
        .sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a));
}

function getAgentsLeft(player) {
    // Its 10 agents, less those on Court cards, on its Outrage slots, and held by Rivals (#123).
    // null if the Court hasn't been entered, so it can't tell
    if (!isMarketKnown()) { return null; }
    const onCourt = courtMarket.reduce((total, entry) => total + getMarketAgents(entry, player), 0);
    // A campaign's Sower of Division puts a Rival's agent on an Outrage slot (campaign/fatedeals.js)
    const placedBy = (other, resource) => (other.outrageAgents || {})[resource];
    const ownOutrage = (player.outraged || []).filter(resource => placedBy(player, resource) == null).length;
    const onRivals = players.filter(other => other !== player).reduce((total, other) => total + (other.outraged || []).filter(resource => placedBy(other, resource) == player.number).length, 0);
    return Math.max(agentsPerPlayer - onCourt - ownOutrage - onRivals - (player.agentsCaptive || 0) - (player.agentsTrophy || 0)
        // Scrapped for good by a campaign card (campaign/blightcards.js)
        - (runCampaignHook("agentsScrapped", player) || 0), 0);
}

function hasNoAgents(player) {
    // Out of agents, by the count or by your answer (#123)
    return getAgentsLeft(player) === 0 || player.agentsOut === true;
}

function recordCapturedAgents(entry, player, kind) {
    // The Rival agents on a card it took are now held by it, as Captives or Trophies (#123)
    const byRival = {};
    players.filter(other => other !== player).forEach(other => {
        other[kind] = (other[kind] || 0) + getMarketAgents(entry, other);
        if (getMarketAgents(entry, other) > 0) { byRival[other.number] = getMarketAgents(entry, other); }
    });
    // A campaign objective can advance for agents captured (the Admiral's Dominate Rival Regents)
    if (kind == "agentsCaptive") { runCampaignHook("agentsCaptured", player, byRival); }
}

function noteTaxedAgent(owner, change) {
    // A Captive from taxing a Rival's city is one of that Rival's 10 agents (#300); -1 to undo it
    const rival = getPlayer(Number(owner));
    if (rival != null) { rival.agentsCaptive = Math.max((rival.agentsCaptive || 0) + change, 0); }
}

function captureCourtAgents(player, number) {
    // Abduct (Court Enforcers): capture all Rival agents on a Court card. Returns how many
    const entry = courtMarket.find(item => item.number == number);
    if (entry == null) { return 0; }
    const byRival = {};
    let captured = 0;
    players.filter(other => other !== player).forEach(rival => {
        const agents = getMarketAgents(entry, rival);
        if (agents == 0) { return; }
        entry.agents[rival.number] = 0;
        rival.agentsCaptive = (rival.agentsCaptive || 0) + agents;
        byRival[rival.number] = agents;
        captured += agents;
    });
    adjustCounter(player, "captives", captured);
    runCampaignHook("agentsCaptured", player, byRival);
    return captured;
}

function getInfluenceNeed(player, entry) {
    // Agents it still needs to lead the card
    return Math.max(...getRivalAgents(entry, player)) + 1 - getMarketAgents(entry, player);
}

function canSecureLater(player) {
    // A card left in its hand that can Secure (Aggression, a Faithful card's Wisdom side), or a Relic to
    // spend in a prelude for a Secure, unless it's Outraged in Relics (the user, #286). Only used to weigh
    // its chances, never said (#236)
    if ((player.relicsValue || 0) > 0 && !(player.outraged || []).includes("relics")) { return true; }
    return getUnplayedCards(player.cards).some(card => (card.actions || "").split(",").includes("secure"));
}

function getInfluenceWinChance(player, entry) {
    // How likely it is to end up securing the card if it puts agents on it (#286): by the agents it still
    // needs, the Rivals already on it (each may add more), and whether it can Secure later at all.
    // 0 when it hasn't the agents or the turns to get ahead
    const need = getInfluenceNeed(player, entry);
    const agentsLeft = getAgentsLeft(player);
    if (need > Math.min(agentsLeft == null ? 10 : agentsLeft, getUnplayedCards(player.cards).length + 1)) { return 0; }
    const weights = influenceWeights;
    const rivalsOn = getRivalAgents(entry, player).filter(agents => agents > 0).length;
    return weights.needChance[Math.min(need, weights.needChance.length - 1)] * Math.pow(weights.perRival, rivalsOn) * (canSecureLater(player) ? 1 : weights.noSecure);
}

function getInfluenceBlockValue(player, entry) {
    // Evening the count against a Rival who could secure the card now (#286): only when one agent does
    // it, by what the card is worth to them over a plain card (captures, what they're chasing, what it
    // does), more against the leader. Nothing for a card that gives them nothing much
    const mine = getMarketAgents(entry, player);
    // In a campaign, a Fate that blocks Rivals more than most (#299, campaignhooks.js)
    const spite = runCampaignHook("courtSpite", player) ?? 1;
    return spite * Math.max(0, ...players.filter(rival => rival !== player && canSecureEntry(entry, rival) && getMarketAgents(entry, rival) - mine == 1)
        .map(rival => influenceWeights.block * Math.max(getMarketCardValue(rival, entry) - marketValues.base, 0) * (1 + Math.min(getLeaderThreat(player, rival), 2) / 2)));
}

function getInfluenceScore(player, entry) {
    // What one more agent here is worth (#286): the card's worth to it, times its chance of winning it,
    // shared over the agents it takes; less the agent a Rival would capture if it loses; plus blocking
    const chance = getInfluenceWinChance(player, entry);
    const need = Math.max(getInfluenceNeed(player, entry), 1);
    return getMarketCardValue(player, entry) * chance / need - (1 - chance) * influenceWeights.lossCost + getInfluenceBlockValue(player, entry);
}

function getCardsToInfluence(player) {
    // The cards worth an agent, best first (#286, the user): one it can win and wants (its resources,
    // what the card does, the agents it would capture), one where an agent evens the count against a
    // Rival who'd secure it now, or else an empty card, to secure later. Not a crowded card it's unlikely
    // to win: its agent would only be captured. None on its last card, as there's no later turn to
    // secure one. It leaves alone a card it's already ahead on. None with no agents left (#123)
    if (getUnplayedCards(player.cards).length == 0 || hasNoAgents(player)) { return []; }
    const empty = entry => getRivalAgents(entry, player).every(agents => agents == 0) && getMarketAgents(entry, player) == 0;
    const scores = new Map(courtMarket.map(entry => [entry, getInfluenceScore(player, entry)]));
    return courtMarket.filter(entry => getInfluenceNeed(player, entry) > 0 && !isMarketCardClosed(entry) && !isCardBlockedFor(entry, player)
        && (scores.get(entry) > 0 || getInfluenceBlockValue(player, entry) > 0 || (empty(entry) && getInfluenceWinChance(player, entry) > 0)))
        .sort((a, b) => scores.get(b) - scores.get(a));
}

function getInfluenceSequence(player, count) {
    // The card for each of count Influences, best first, each chosen as if its earlier agents were
    // already placed (#156). The agents are put back afterwards
    const before = new Map();
    const targets = [];
    for (let index = 0; index < count; index++) {
        const entry = getCardsToInfluence(player)[0];
        if (entry == null) { break; }
        targets.push(entry);
        if (!before.has(entry)) { before.set(entry, entry.agents[player.number]); }
        entry.agents[player.number] = getMarketAgents(entry, player) + 1;
    }
    before.forEach((agents, entry) => {
        if (agents === undefined) { delete entry.agents[player.number]; } else { entry.agents[player.number] = agents; }
    });
    return targets;
}

function isMarketQuestionPossible(ambition, action, player) {
    // Whether a Yes/No question about the market could be answered Yes. If the market hasn't
    // been entered, it could
    if (!isMarketKnown() || (action != "secure" && action != "influence")) { return true; }

    const resourcesFor = { TYCOON: ["fuel", "materials"], WARLORD: ["weapons"], KEEPER: ["relics"], EMPATH: ["psionics"] };
    if (ambition == "TYRANT") {
        return courtMarket.some(entry => Math.max(...getRivalAgents(entry, player)) > 0 && (action != "secure" || canSecureEntry(entry, player)));
    }
    const matches = courtMarket.filter(entry => (resourcesFor[ambition] || []).includes(getCourtCard(entry.number).resource));
    return action == "influence" ? matches.length > 0 : matches.some(entry => canSecureEntry(entry, player));
}

// The Court window

function showCourtModal(button) {
    // Opened from the Court icon on a player's panel
    hideIconTooltip(button, "courtModal");
    openCourt(getPlayerNumberFromString(button.parentNode.id));
}

function askOpeningCourt() {
    // A new game (or a campaign Act): the cards dealt to the Court. It can't be skipped (the user,
    // 2026-12-11): the bots and the app's card windows need it, so the window only closes once it's
    // full, entered by hand or dealt by the app
    courtPlayer = players[0];
    courtSetup = true;

    const modal = document.getElementById("courtModal");
    modal.querySelector(".modal-header").classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    document.getElementById("courtTitle").innerHTML = "The Court";
    // No ✕, Esc or tap outside while it's set up
    const close = modal.querySelector(".modal-header .btn-close");
    if (close != null) { close.classList.add("d-none"); }
    const existing = bootstrap.Modal.getInstance(modal);
    if (existing != null) { existing.dispose(); }
    const setupModal = new bootstrap.Modal(modal, { backdrop: "static", keyboard: false });
    // Then the Leader draft, or setting up the players. A campaign has its own setup (campaignhooks.js)
    modal.addEventListener('hidden.bs.modal', () => {
        courtSetup = false;
        // The Court window closes normally again
        if (close != null) { close.classList.remove("d-none"); }
        setupModal.dispose();
        if (leadersAndLore) { startLeaderDraft(); } else if (runCampaignHook("setUpPlayers") !== true) { showSetUpPlayers(); }
    }, { once: true });

    showCourtWindow();
    setupModal.show();
}

function showSetUpPlayers() {
    // A new game, once the Court has been entered: the setup card (rulebook p.4-5). The app deals
    // one, or the player picks the one they drew, and places everyone's pieces (board.js, #160)
    document.getElementById("guildTitle").innerHTML = "Set up the board";
    document.querySelector("#guildModal .modal-header").classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    const body = document.getElementById("guildBody");
    const cards = getSetupCards(players.length);
    body.innerHTML = "<p class=\"mb-2\">Deal a setup card for " + players.length + " players, or pick the one you drew. The app places everyone's starting pieces"
        + (leadersAndLore ? " (as their Leaders say)" : " and gives each player the 2 resources of their A and B planets") + ".</p>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mb-3\" id=\"dealSetupCard\" onclick=\"chooseSetupCard(null)\"><i class=\"bi bi-shuffle\"></i> Deal a setup card</button>"
        + "<div class=\"small text-secondary mb-1\">Or the one you drew:</div><div class=\"d-grid gap-2\">"
        + cards.map(card => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" onclick=\"chooseSetupCard(" + setupCards.indexOf(card) + ")\">"
            + players.length + " Players &middot; <b>" + card.name + "</b>" + (card.experienced ? " <small class=\"text-secondary\">for experienced players</small>" : "") + "</button>").join("")
        + "</div>";
    // It has to be finished: the mulligan and Round 1 follow (#135)
    showLockedModal(document.getElementById("guildModal"));
}

function chooseSetupCard(index) {
    // Dealt (null): one at random for the player count
    const cards = getSetupCards(players.length);
    const card = index != null ? setupCards[index] : cards[Math.floor(Math.random() * cards.length)];
    applySetupCard(card);
    showStartingPieces(card);
}

function showStartingPieces(card) {
    // What to place where, system by system, then on to the game
    document.getElementById("guildTitle").innerHTML = players.length + " Players &middot; " + card.name;
    const body = document.getElementById("guildBody");
    const systems = getSystemIds().filter(id => getPiecesText(id) != "");
    body.innerHTML = "<p class=\"mb-2\">" + (card.outOfPlay.length == 1 ? "Cluster " : "Clusters ") + card.outOfPlay.join(" and ") + " " + (card.outOfPlay.length == 1 ? "is" : "are") + " out of play: cover "
        + (card.outOfPlay.length == 1 ? "its gate with a path marker and its planets" : "their gates with path markers and their planets") + " with out-of-play markers. Place these:</p>"
        + "<div class=\"mb-2\">" + systems.map(id => "<div class=\"d-flex gap-2 py-1 ps-2 mb-1 border-bottom " + getSystemBarClass(id) + "\"><span style=\"min-width:130px\">" + getSystemName(id) + "</span><span class=\"small\">" + tagPlayerNames(getPiecesText(id)) + "</span></div>").join("") + "</div>"
        + "<p class=\"small text-secondary mb-3\">" + (leadersAndLore ? "Resources, ships and Outrage come from each Leader." : "Each player's 2 starting resources are on their panel.")
        + (players.length == 2 ? " The resources of the out-of-play planets are on the ambition boxes." : "") + "</p>";

    const done = document.createElement("button");
    done.type = "button";
    done.id = "setUpPlayersDone";
    done.classList.add("btn", "btn-primary", "w-100");
    done.innerHTML = "OK";
    done.onclick = () => {
        bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).hide();
        lastAnnouncedLeader = null;
        // Then the mulligan (2 players), then Round 1 (#122)
        startRoundAfterMulligan();
    };
    body.appendChild(done);
    // The window is still open from choosing the card; it has to be finished (#135)
    const modal = document.getElementById("guildModal");
    if (!modal.classList.contains("show")) { showLockedModal(modal); }
}

function getMarketShortfall() {
    // How many cards the market is missing, if it has been entered
    if (!isMarketKnown()) { return 0; }
    return Math.max(getCourtSize() - courtMarket.length, 0);
}

function getMarketReminder(player) {
    // For the turn summary, until the replacement is added. Tapping it opens the Court window
    const shortfall = getMarketShortfall();
    if (shortfall == 0) { return null; }
    return "<a href=\"#0\" class=\"marketreminder small fw-normal\" onclick=\"openCourt(" + player.number + "); return false;\">The market is " + shortfall + " card" + (shortfall == 1 ? "" : "s") + " short: add " + (shortfall == 1 ? "the replacement" : "the replacements") + "</a>";
}

function openCourt(playerNumber) {
    courtCardOpen = null;
    courtPlayer = getPlayer(playerNumber);

    const header = document.querySelector("#courtModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(courtPlayer));
    document.getElementById("courtTitle").innerHTML = "Player " + courtPlayer.number + " at the Court";

    showCourtWindow();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("courtModal")).show();
}

function changeMarketAgents(number, playerNumber, change) {
    const entry = courtMarket.find(card => card.number == number);
    const before = entry.agents[playerNumber] || 0;
    if (change > 0 && isCardBlockedFor(entry, getPlayer(playerNumber))) {
        showMessageToast("Player " + playerNumber, "Only the Lord and Vassals of this card's Fief may influence it (Feudal Courts).");
        return;
    }
    const wasEmpty = Object.values(entry.agents).every(count => count == 0);
    // No more than its 10 agents (#226)
    if (change > 0 && getAgentsLeft(getPlayer(playerNumber)) === 0) {
        showMessageToast("Player " + playerNumber, "Has no agents left: all 10 are on Court cards, Outrage, or held by Rivals.");
        return;
    }
    entry.agents[playerNumber] = Math.max(before + change, 0);
    logManualChange({ type: "marketAgents", number: number, player: playerNumber, amount: change });
    // A human player's own agent on their turn is an Influence action (#186, boardhuman.js)
    if (entry.agents[playerNumber] != before) { countHumanInfluence(getPlayer(playerNumber), number, change); }
    // A bot's agent on its turn ticks off its next Influence step, or puts it back (#224)
    if (entry.agents[playerNumber] != before) { countBotCourtStep(getPlayer(playerNumber), "influence", change); }
    // A campaign's Court token, placed with an agent on an empty card (Feudal Courts, campaign/fiefs.js)
    if (change > 0 && entry.agents[playerNumber] != before && typeof afterCourtInfluence == "function") { afterCourtInfluence(entry, getPlayer(playerNumber), wasEmpty); }
    SaveAllSettings();
    showCourtWindow();
    refreshTurnSummary();
}

function addToMarket(number) {
    // A copy of a card already there gets a number of its own (#311)
    const placed = getFreeMarketNumber(parseInt(number));
    courtMarket.push({ number: placed, agents: {} });
    logManualChange({ type: "marketAdd", number: placed });
    // A campaign's Librarians attaches a lore card to the card that refilled the Court (campaign/fatedeals.js)
    if (typeof afterMarketAdded == "function") { afterMarketAdded(placed); }
    SaveAllSettings();
    showCourtWindow();
    refreshTurnSummary();
}

function dealCourtForMe() {
    // At setup: the app deals the Court at random from the cards not yet in it, and the player
    // takes the same cards from their Court deck (#136)
    const target = getCourtSize();
    // Not Lore cards: a campaign shuffles them into the deck after the Court is dealt
    const available = getCourtPool().filter(card => card.type != "lore" && isCourtCardFree(card));
    shuffleCards(available).slice(0, Math.max(target - courtMarket.length, 0)).forEach(card => addToMarket(card.number));
}

function isCourtCardFree(card) {
    // A card that can be added to the market: not in it already, and not held. A campaign's Court
    // deck can have copies of a card (campaign/courtdeck.js)
    const free = runCampaignHook("courtCardFree", card);
    if (free !== undefined) { return free; }
    return !courtMarket.some(entry => entry.number == card.number) && getGuildCardHolder(card.number) == null;
}

function removeMarketCard(number) {
    removeFromMarket(number);
    logManualChange({ type: "marketRemove", number: number });
    SaveAllSettings();
    showCourtWindow();
    refreshTurnSummary();
}

function refreshTurnSummary() {
    // The plan names market cards and the summary says if the market is short, so keep it up to date
    if (awaitingDone != null) { showTurnDone(getPlayer(awaitingDone)); }
    updateCardCounts();
}

function canCompleteInfluence(player, step) {
    // A bot's Influence step the turn window can do itself (#301): its card is in the Court, open to
    // it, and it has an agent left. Otherwise the Court window, as before
    if (player == null || player.isHuman || step.action != "influence" || step.skip) { return false; }
    if (step.applied) { return true; }
    const entry = courtMarket.find(item => item.number == step.card);
    return entry != null && !isCardBlockedFor(entry, player) && getAgentsLeft(player) !== 0;
}

function completeInfluence(player, step) {
    // Completed: its agent goes on the card, as if added in the Court window
    if (step.applied || !canCompleteInfluence(player, step)) { return; }
    const entry = courtMarket.find(item => item.number == step.card);
    const wasEmpty = Object.values(entry.agents).every(count => count == 0);
    entry.agents[player.number] = (entry.agents[player.number] || 0) + 1;
    logManualChange({ type: "marketAgents", number: entry.number, player: player.number, amount: 1 });
    step.applied = true;
    if (typeof afterCourtInfluence == "function") { afterCourtInfluence(entry, player, wasEmpty); }
}

function countBotCourtStep(player, action, change) {
    // On a bot's turn, an agent placed (or a card secured) in the Court window is its next Influence
    // (or Secure) step done; an agent taken off puts the last one back (#224)
    const plan = getCourtPlanSteps(player);
    if (plan == null) { return; }
    // Its prelude's Secure or Influence first, as the prelude comes first (#260)
    const steps = getBotPreludeSpent(player).filter(offer => offer.action == "secure" || offer.action == "influence").concat(plan);
    if (change > 0) {
        const step = steps.find(item => item.action == action && !item.applied && !item.skip);
        if (step != null) { step.applied = true; }
    } else {
        const step = steps.filter(item => item.action == action && item.applied).pop();
        if (step != null) { step.applied = false; }
    }
    SaveAllSettings();
}

function getCourtPlanSteps(player) {
    // The bot's plan, while it's its turn: the steps the Court window follows. null otherwise
    if (player.isHuman || awaitingDone != player.number || !Array.isArray(player.turnPlan)) { return null; }
    return player.turnPlan;
}

// The card opened in the Court window, showing its other controls, or null
let courtCardOpen = null;

const courtBandColours = { materials: "#9b59b6", fuel: "#d4a017", weapons: "#8e1b1b", relics: "#3aa6c9", psionics: "#e0609a" };

function getCourtCardRow(entry) {
    // A card in the Court window (the user's mock-ups, 2026-12-16): its colour and name, the agents on it
    // and the one thing a human player would do. Everything else shows once it's tapped
    const card = getCourtCard(entry.number);
    const player = courtPlayer;
    const open = !courtSetup && courtCardOpen == entry.number;
    const canSecure = !courtSetup && canSecureEntry(entry, player);
    const row = document.createElement("div");
    row.id = "courtCard_" + entry.number;
    row.classList.add("courtcard");
    row.classList.toggle("courtcardhot", canSecure && player.isHuman);
    const band = card.council ? "#5b2a86" : courtBandColours[card.resource] || "#8a8a8a";
    row.innerHTML = "<div class=\"courtband\" style=\"background:" + band + "\">" + (card.council ? getGameIcon("imperial") : card.resource != null ? getGameIcon(card.resource) : "<i class=\"bi " + (card.type == "lore" ? "bi-journal-text" : "bi-megaphone-fill") + "\"></i>") + "</div>";
    const main = document.createElement("div");
    main.classList.add("courtmain");
    row.appendChild(main);

    const button = (id, kind, label, run) => {
        const element = document.createElement("button");
        element.type = "button";
        element.id = id;
        element.className = "btn btn-sm " + kind;
        element.innerHTML = label;
        element.onclick = run;
        return element;
    };
    const head = document.createElement("div");
    head.classList.add("courthead");
    head.innerHTML = "<div class=\"courtname\">" + card.name.replace(" (Decided)", "") + (card.council && entry.decided ? "<small>Decided: closed until it's In Session</small>" : "") + "</div>"
        + "<div class=\"courtpips\">" + players.filter(other => getMarketAgents(entry, other) > 0).map(other => "<span class=\"courtpip playertag" + getPlayerColour(other) + "\" aria-label=\"Player " + other.number + ": " + getMarketAgents(entry, other) + "\"><i class=\"bi bi-person-fill\"></i>" + getMarketAgents(entry, other) + "</span>").join("") + "</div>";
    const remove = () => button("courtRemove_" + entry.number, "btn-outline-secondary text-start", "<i class=\"bi bi-box-arrow-up\"></i>" + (courtSetup ? "" : " Take this card out of the Court"), () => removeMarketCard(entry.number));
    if (courtSetup) {
        const out = remove();
        out.setAttribute("aria-label", "Take " + card.name + " out of the Court");
        head.appendChild(out);
    } else {
        // For a human player: a bot's steps have Completed in its turn window
        if (player.isHuman && canSecure) { head.appendChild(button("courtSecure_" + entry.number, "btn-primary", "Secure", () => secureMarketCard(entry.number))); }
        else if (player.isHuman && !isMarketCardClosed(entry) && !isCardBlockedFor(entry, player) && getAgentsLeft(player) !== 0) {
            head.appendChild(button("courtInfluence_" + entry.number, "btn-outline-primary", "<i class=\"bi bi-person-plus-fill\"></i> Influence", () => changeMarketAgents(entry.number, player.number, 1)));
        }
        head.insertAdjacentHTML("beforeend", "<button type=\"button\" class=\"courtmore\" aria-expanded=\"" + open + "\" aria-label=\"" + (open ? "Less" : "More") + " for " + card.name + "\"><i class=\"bi bi-chevron-" + (open ? "up" : "down") + "\"></i></button>");
        head.onclick = event => {
            if (event.target.closest("button:not(.courtmore)") != null) { return; }
            courtCardOpen = open ? null : entry.number;
            showCourtWindow();
        };
    }
    main.appendChild(head);

    // Its other controls, once opened: everyone's agents in their colours, then what else can be done
    const more = document.createElement("div");
    more.classList.add("courtopen");
    if (open) {
        more.innerHTML = "<div class=\"courtlabel\">Agents</div><div class=\"courtagents courtagents" + players.length + "\">" + players.map(other => "<div class=\"marketcounter playertag" + getPlayerColour(other) + "\">"
            + "<button type=\"button\" class=\"marketstep\" aria-label=\"One agent fewer for Player " + other.number + "\" onclick=\"changeMarketAgents(" + entry.number + ", " + other.number + ", -1)\"><i class=\"bi bi-dash-lg\"></i></button>"
            + "<span class=\"marketagents\" id=\"marketAgents_" + entry.number + "_" + other.number + "\">" + getMarketAgents(entry, other) + "</span>"
            + "<button type=\"button\" class=\"marketstep\" aria-label=\"One agent more for Player " + other.number + "\" onclick=\"changeMarketAgents(" + entry.number + ", " + other.number + ", 1)\"><i class=\"bi bi-plus-lg\"></i></button></div>").join("") + "</div>"
            + "<div class=\"courtlabel\">More</div><div class=\"d-grid gap-2 courtmorelist\"></div>";
        const list = more.querySelector(".courtmorelist");
        if (!player.isHuman && canSecure) { list.appendChild(button("courtSecure_" + entry.number, "btn-primary", "Secure it for Player " + player.number, () => secureMarketCard(entry.number))); }
        list.appendChild(remove());
    }
    // In a campaign: cards attached, the Imperial Council's side, Court tokens (campaignhooks.js)
    runCampaignHook("courtRow", entry, main, open ? more.querySelector(".courtmorelist") : null);
    if (open) { main.appendChild(more); }
    return row;
}

function showCourtWindow() {
    const body = document.getElementById("courtBody");
    body.innerHTML = "";

    const shortfall = getMarketShortfall();
    const hintText = courtSetup
        ? "Add the " + openingCourtCards[players.length] + " cards dealt to the Court, so the bots can plan around them."
        : (!isMarketKnown()
            ? "Add the cards in the market, and the app can track them and everyone's agents."
            : "");
    if (hintText != "") {
        const hint = document.createElement("div");
        hint.classList.add("small", "text-muted", "mb-2");
        hint.id = "courtHint";
        hint.innerHTML = hintText;
        body.appendChild(hint);
    }

    courtMarket.forEach(entry => body.appendChild(getCourtCardRow(entry)));

    // Add a card, until the market is full: any Court card not held by anyone or already in the market
    const available = getCourtPool().filter(isCourtCardFree).sort(byCardName);
    const add = document.createElement("select");
    add.classList.add("form-select", "form-select-sm", "mt-2");
    add.id = "courtAdd";
    // In a campaign, Lore cards in their own group (campaign/courtcards.js)
    const option = card => "<option value=\"" + card.number + "\">" + card.name + (card.type == "lore" ? " (Lore)" : card.type == "vox" ? " (Vox)" : " (" + preludeResourceNames[card.resource] + ")") + "</option>";
    const lore = available.filter(card => card.type == "lore");
    const others = available.filter(card => card.type != "lore");
    add.innerHTML = "<option value=\"\">Add a card to the market&hellip;</option>"
        + (lore.length > 0 ? "<optgroup label=\"Guild and Vox\">" + others.map(option).join("") + "</optgroup><optgroup label=\"Lore (shuffled in at setup)\">" + lore.map(option).join("") + "</optgroup>" : others.map(option).join(""));
    add.onchange = () => { if (add.value != "") { addToMarket(add.value); } };
    const isFull = courtMarket.length >= getCourtSize();
    if (!isFull && !courtSetup && shortfall > 0) {
        // Short of a card: it stands out, with the list as its button
        const need = document.createElement("div");
        need.id = "courtShort";
        need.classList.add("courtshort");
        need.innerHTML = "<i class=\"bi bi-plus-square\"></i><span><b>" + shortfall + " card" + (shortfall == 1 ? "" : "s") + " short</b>: draw the new card" + (shortfall == 1 ? "" : "s") + "</span>";
        add.classList.remove("mt-2");
        add.options[0].innerHTML = "Add card&hellip;";
        need.appendChild(add);
        body.appendChild(need);
    } else if (!isFull) { body.appendChild(add); }

    // At setup, until it's full: or the app can deal the cards (#136)
    if (courtSetup && !isFull) {
        body.insertAdjacentHTML("beforeend", "<div class=\"courtdeal\"><div class=\"small flex-fill\">Or let the app deal them, then take the same cards from your Court deck.</div>"
            + "<button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"courtDealForMe\" onclick=\"dealCourtForMe()\"><i class=\"bi bi-shuffle\"></i> Deal for me</button></div>");
    }

    // In a campaign, the Court deck (campaign/courtdeck.js, #285)
    runCampaignHook("courtWindowEnd", body);

    if (courtSetup) {
        const done = document.createElement("button");
        done.type = "button";
        done.id = "courtSetupDone";
        // Only once the Court is full: no skipping it (the user, 2026-12-11)
        done.classList.add("btn", "btn-primary", "w-100", "mt-3");
        done.disabled = !isFull;
        const missing = getCourtSize() - courtMarket.length;
        done.innerHTML = isFull ? "Done" : "Add " + missing + " more card" + (missing == 1 ? "" : "s") + " first";
        done.onclick = () => { if (courtMarket.length >= getCourtSize()) { bootstrap.Modal.getOrCreateInstance(document.getElementById("courtModal")).hide(); } };
        body.appendChild(done);
    }
}

function getRansackOptions(player, defender) {
    // Ransacking the Court: any card with any of the defender's agents (rulebook p.16), the one
    // the player wants most first
    // getMarketCardValue counts the leader's agents and a card they could secure (#200)
    // In a campaign, a card with a Court token only after destroying a city in its Fief (campaign/fiefs.js)
    return courtMarket.filter(entry => getMarketAgents(entry, defender) > 0 && !(typeof isRansackBlocked == "function" && isRansackBlocked(entry, player)))
        .sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a));
}

// What the last Ransack took: { card, own, taken: [{ number, count }], attached }
let lastRansack = null;

function getCourtTakenSteps(player, taken, kind) {
    // What to do at the table with a Court card taken: the card, anything attached, the agents and the
    // new card. kind: "trophies" (Ransacked) or "captives" (Secured)
    const card = taken.card;
    const you = isYou(player);
    const own = you ? "your" : player.isHuman ? "their" : "its";
    const agents = count => count + " agent" + (count == 1 ? "" : "s");
    const step = (icon, html) => getTickStep(getStepLine(icon.startsWith("<") ? icon : "<i class=\"bi " + icon + "\"></i>", html));
    const attached = taken.attached || [];
    const first = card.council ? step("bi-arrow-repeat", "<b>Turn it to Decided</b>: it stays in the Court, and at the end of the round " + (you ? "you resolve" : "Player " + player.number + " resolves") + " it")
        : taken.stays ? "<div class=\"small text-secondary\">" + card.name + " stays in the Court.</div>"
        : card.type == "vox" ? step("bi-box-arrow-in-down", "<b>Take the Vox card</b>: what it does comes next")
        : step("bi-box-arrow-in-down", "<b>" + (you ? "Take the card" : "Give the card") + "</b>" + (you ? "" : " to Player " + player.number) + (card.type == "lore" ? ", kept as Lore" : ""));
    return first
        + (attached.length > 0 ? step("bi-paperclip", "<b>Also take</b> " + attached.join(", ")) : "")
        + (taken.lines || []).map(line => step("bi-info-circle", line)).join("")
        + taken.taken.map(item => kind == "captives" ? step(getGameIcon("captives"), "<b>Capture " + agents(item.count) + "</b> from Player " + item.number)
            : step("bi-trophy-fill", "<b>" + agents(item.count) + "</b> from Player " + item.number + " " + (item.count == 1 ? "becomes " : "become ") + own + " <b>" + (item.count == 1 ? "Trophy" : "Trophies") + "</b>")).join("")
        + (taken.own > 0 ? step("bi-person-fill", "<b>" + agents(taken.own) + "</b> of " + (you ? "yours" : own + " own") + " " + (taken.own == 1 ? "goes" : "go") + " back to " + own + " supply") : "")
        + getCourtRefillStep(player);
}

const courtRefillText = "<b>Draw a new card</b> for the Court, and add it in the Court window";

function getCourtRefillStep(player) {
    // The new card, with the Court window to add it in rather than a box to tick (#306, the user).
    // Nothing once the Court is full
    if (getMarketShortfall() == 0) { return ""; }
    return "<div class=\"turnstep tickstep\" id=\"refillStep\"><span class=\"tickmark\"></span><div class=\"turnsteptext\">" + getStepLine("<i class=\"bi bi-plus-square\"></i>", courtRefillText)
        + "</div><button type=\"button\" class=\"btn btn-primary btn-sm turnact\" id=\"refillCourt\" onclick=\"refillCourtFor(" + player.number + ")\"><i class=\"bi " + turnTools.court.icon + "\"></i> " + turnTools.court.name + "</button></div>";
}

function refillCourtFor(playerNumber) {
    // To the Court window and back to this one, with the step done once the Court is full
    leaveLeaderWindowFor(() => openCourt(playerNumber), () => {
        const step = document.getElementById("refillStep");
        if (step != null && getMarketShortfall() == 0) { step.outerHTML = getTickStep(getStepLine("<i class=\"bi bi-plus-square\"></i>", courtRefillText), true, "refillDone"); }
    });
}

function getTakenCardHtml(card) {
    return "<div class=\"ransackcard" + (card.resource != null ? " card-" + card.resource : "") + "\">" + (card.resource != null ? getGameIcon(card.resource) + " " : "") + card.name + "</div>";
}

function showRansacked(player, rivalNumber, ransack, outrages = []) {
    // The Court has been ransacked: who, which card, and what to do at the table (#302, the user's
    // mock-up). For human players too, so everyone sees it. The city's Outrage is in the same window (#305)
    if (ransack == null) { if (outrages.length > 0) { showOutrage(outrages); } return; }
    const you = isYou(player);
    showLeaderWindow(player, outrages.length > 0 ? "Outrage, and the Court" : "The Court", (outrages.length > 0 ? getOutrageHtml(outrages) : "")
        + "<div class=\"ransackhead mb-3\"><i class=\"bi bi-bank2\"></i><b>THE COURT HAS BEEN RANSACKED!</b></div>"
        + "<p class=\"text-center mb-1\">" + (you ? "You" : "Player " + player.number) + (outrages.length > 0 ? " " : " destroyed Player " + rivalNumber + "'s city, and ") + (you ? "take" : "takes") + "</p>"
        + getTakenCardHtml(ransack.card)
        + "<div class=\"turnsection mt-3\"><div class=\"turnlabel\">On the table</div>" + getCourtTakenSteps(player, ransack, "trophies") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"ransackOk\" onclick=\"closeLeaderWindow()\">OK</button>");
    popWindowHead();
}

function showSecured(player, secured) {
    // A card secured, by a bot or a human player (#306, the user's mock-up): what to do at the table
    const you = isYou(player);
    showLeaderWindow(player, "The Court", "<div class=\"ransackhead securedhead mb-3\"><i class=\"bi bi-bank2\"></i><b>CARD SECURED</b></div>"
        + "<p class=\"text-center mb-1\">" + (you ? "You" : "Player " + player.number) + " " + (secured.stays ? "secure" : "take") + (you ? "" : "s") + "</p>"
        + getTakenCardHtml(secured.card)
        + "<div class=\"turnsection mt-3\"><div class=\"turnlabel\">On the table</div>" + getCourtTakenSteps(player, secured, "captives") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"securedOk\" onclick=\"closeLeaderWindow()\">OK</button>");
    popWindowHead();
}

function ransackMarketCard(player, number) {
    // Like securing it, except the Rival agents are taken as Trophies. Returns the card
    const entry = courtMarket.find(card => card.number == number);
    const card = getCourtCard(number);
    // A campaign's Armistice attached: the agents move to other cards instead (campaign/commonwealth.js)
    const armisticeLine = typeof beforeArmisticeSecure == "function" ? beforeArmisticeSecure(entry, player) : null;
    if (armisticeLine != null) { showMessageToast("Armistice", armisticeLine); }
    // For the pop-up (#302): whose agents it took, and how many of its own go home
    lastRansack = { card: card, own: getMarketAgents(entry, player), taken: players.filter(other => other !== player && getMarketAgents(entry, other) > 0).map(other => ({ number: other.number, count: getMarketAgents(entry, other) })) };
    recordCapturedAgents(entry, player, "agentsTrophy");
    adjustCounter(player, "trophies", getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0));
    lastRansack.attached = takeAttachedCards(player, entry);
    removeFromMarket(number);
    if (card.type == "guild") {
        player.guildCards.push(number);
        showGuildCardsRow(player);
    }
    // A Lore card in a campaign's Court is kept as Lore (campaign/courtcards.js)
    // (Claims of Nobility has no Lore number: campaign/warden.js)
    if (card.type == "lore" && card.lore != null) {
        player.lore = (player.lore || []).concat(card.lore);
        showGuildCardsRow(player);
    }
    return card;
}

function canCompleteSecure(player, step) {
    // A bot's Secure step the turn window can do itself (#306): its card is there to secure now.
    // Otherwise the Court window, as before
    if (player == null || player.isHuman || step.action != "secure" || step.skip) { return false; }
    if (step.applied) { return true; }
    const entry = courtMarket.find(item => item.number == step.card);
    return entry != null && canSecureEntry(entry, player);
}

function canCompleteCourtStep(player, step) {
    return canCompleteInfluence(player, step) || canCompleteSecure(player, step);
}

function completeSecure(player, step) {
    // Completed: it takes the card, then the windows that follow, then back to its turn (#306)
    if (step.applied || !canCompleteSecure(player, step) || !isTurnWindowOpen()) { return; }
    returnToTurnWindow = true;
    closeTurnWindow(() => {
        courtPlayer = player;
        secureMarketCard(step.card, step);
    });
}

function secureMarketCard(number, step = null) {
    // The player takes the card: their agents go back and any Rival agents on it are captured.
    // step: the bot's step it's for, when Completed is tapped (#306)
    const player = courtPlayer;
    const entry = courtMarket.find(card => card.number == number);
    const card = getCourtCard(number);
    const courtModal = document.getElementById("courtModal");
    // A human player's Secure on their turn counts as an action (#186, boardhuman.js)
    countHumanSecure(player, card.name);
    // A bot's ticks off its next Secure step (#224)
    if (step != null) { step.applied = true; } else { countBotCourtStep(player, "secure", 1); }
    // A campaign card whose When Secured decides whether it's taken at all (Planet-Eater Loose,
    // campaign/fatevox.js): nothing is captured yet
    if (runCampaignHook("secureFirst", entry, player) === true) {
        SaveAllSettings();
        refreshTurnSummary();
        return;
    }
    const secured = { card: card, own: 0, taken: [], attached: [], lines: [], stays: false };
    // Windows this opens, such as what a Vox card does, come after the card secured window
    const after = collectLeaderWindows(() => {
        // A campaign's Librarians: the card that refills the Court may get a lore card (campaign/fatedeals.js)
        if (typeof noteLibrariansSecure == "function") { noteLibrariansSecure(player); }
        // A campaign's Court token: a Lord returns it and the Vassals' agents (Feudal Courts, campaign/fiefs.js)
        const tokenLine = typeof beforeCourtTokenSecure == "function" ? beforeCourtTokenSecure(entry, player) : null;
        // A campaign's Armistice attached: the agents move to other cards instead (campaign/commonwealth.js)
        const armisticeLine = typeof beforeArmisticeSecure == "function" ? beforeArmisticeSecure(entry, player) : null;
        secured.lines = [["Feudal Courts", tokenLine], ["Armistice", armisticeLine]].filter(([, line]) => line != null).map(([name, line]) => "<b>" + name + "</b>: " + line);
        const captured = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
        secured.own = getMarketAgents(entry, player);
        secured.taken = players.filter(other => other !== player && getMarketAgents(entry, other) > 0).map(other => ({ number: other.number, count: getMarketAgents(entry, other) }));
        recordCapturedAgents(entry, player, "agentsCaptive");
        // Guild cards attached to it come too (#176)
        secured.attached = takeAttachedCards(player, entry);
        // A campaign's own cards, such as the Imperial Council (campaignhooks.js)
        if (runCampaignHook("secureCard", entry, player, captured) === true) {
            adjustCounter(player, "captives", captured);
            return;
        }
        removeFromMarket(number);
        adjustCounter(player, "captives", captured);
        if (card.type == "guild") {
            player.guildCards.push(number);
            showGuildCardsRow(player);
        } else {
            // What a Vox card does: a bot's decision, or a human player's window (#119, #204)
            queueLeaderWindow(() => {
                showVoxForPlayer(player, card);
                if (!player.isHuman) { bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show(); }
            });
        }
        // A campaign's Conspirator may refill the Court with its own Guild card (campaign/cfates.js)
        runCampaignHook("afterSecure", player, card, secured);
    });
    secured.stays = courtMarket.some(item => item.number == number);
    SaveAllSettings();
    refreshTurnSummary();
    // The Court window closes: the next window has a Court button for the new card (#306)
    queueLeaderWindow(() => showSecured(player, secured));
    after.forEach(open => queueLeaderWindow(open));
    if (courtModal.classList.contains("show")) { bootstrap.Modal.getOrCreateInstance(courtModal).hide(); }
}
