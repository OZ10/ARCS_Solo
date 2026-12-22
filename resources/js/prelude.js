// Prelude (#72): after a bot plays its card, before its actions, it may spend resources for
// extra actions (with a Loyal card, any resource as that card's type) and use its Guild cards.
// Where the app knows enough (the Court, its hand, Rivals' resources, the player's answers this
// turn) the bot decides itself, and its decisions are ticked with the reason. The rest depend on
// the board, so the player ticks the ones that are worth doing. The settings are in rules.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// The bot whose window is open or waiting to open, and which step: "prelude" or "guild"
// (its Guild card actions, see guildactions.js, which use the same window)
let preludePlayer = null;
let preludeStep = null;

function getAmbitionPlacePoints(player, ambition, count) {
    // How this player would place in an ambition with this count against everyone else (and
    // the neutral with 2 players): 2 for first, 1 for second or a tie for first, 0 for nothing
    let counts = players.map(p => ({ player: p, count: (p === player) ? count : ambitionResources[ambition](p) }));
    if (players.length == 2 && neutralAmbitions.includes(ambition)) {
        counts.push({ player: neutralPlayer, count: neutralCounts[ambition] || 0 });
    }

    const result = scoreAmbition(counts, [[2, 1]], ambition).find(r => r.player === player);
    return (result == null) ? 0 : result.points - result.cityBonus;
}

function couldGainPlace(player, ambition) {
    // A few more would move it up
    const own = ambitionResources[ambition](player);
    return getAmbitionPlacePoints(player, ambition, own + preludeReachGap) > getAmbitionPlacePoints(player, ambition, own);
}

function isChasingAmbition(player, ambition) {
    // Placing now, or likely to with the cards it has left this round (#200: the ambition model)
    if (ambitionResources[ambition] == null) { return false; }
    return getAmbitionOutlook(player, ambition).likely > 0;
}

// The ambition model (#200): where it places now, what its hand could still add this round, and so
// where it's likely to end up. Late in the round, with few cards left, there's little left to gain

// Set while the model works something out: what it asks (such as whether a Fuel can be spared to
// Move into a battle) can ask whether it's chasing an ambition again, which counts its place now only
let ambitionGainBusy = false;

function getAmbitionGain(player, ambition) {
    // How many more it could gain this round: one for each card left that can get it some
    if (ambitionGainBusy) { return 0; }
    ambitionGainBusy = true;
    try { return countAmbitionGain(player, ambition); } finally { ambitionGainBusy = false; }
}

function countAmbitionGain(player, ambition) {
    const cards = getUnplayedCards(player.cards || []);
    const resources = ambitionTaxResources[ambition.toUpperCase()] || [];
    // Its own cities of the type (not getTaxTargets: that sorts by need, which asks this again)
    const canTax = resources.some(resource => player["cities" + capitalise(resource) + "Value"] > 0);
    const rivals = players.filter(other => other !== player);
    const goodBattle = typeof hasFavourableBattle == "function" && rivals.some(other => hasFavourableBattle(player, other));
    const canRaid = resources.length > 0 && goodBattle && rivals.some(other => resources.some(resource => other[resource + "Value"] > 0));
    const helps = card => {
        const actions = card.actions || "";
        if (ambition == "warlord") { return actions.includes("battle") && goodBattle; }
        if (ambition == "tyrant") { return (actions.includes("tax") && getTaxableCities(player.number).some(city => city.owner != player.number && !city.noCapture)) || actions.includes("secure"); }
        return (actions.includes("tax") && canTax) || (actions.includes("battle") && canRaid);
    };
    return cards.filter(helps).length;
}

// The leader (#200, the user): the Rival with the most Power, any player, human players too. Bots
// avoid helping them and go after them, more so the further ahead they are and the nearer the target

function getLeader(player) {
    // The Rival with the most Power, if they have any and aren't behind this player
    const rivals = players.filter(other => other !== player);
    if (rivals.length == 0) { return null; }
    const leader = rivals.slice().sort((a, b) => (b.powerValue || 0) - (a.powerValue || 0))[0];
    return (leader.powerValue || 0) > 0 && (leader.powerValue || 0) >= (player.powerValue || 0) ? leader : null;
}

function isLeaderNearTarget(leader) {
    // The endgame: within a few Power of winning
    const target = typeof getPowerTarget == "function" ? (getPowerTarget() || {}).target : null;
    return leader != null && target != null && (leader.powerValue || 0) >= target - leaderEndgameGap;
}

function getLeaderThreat(player, rival) {
    // How much this player should go after this Rival: 0 unless they're the leader; more the further
    // ahead they are, and more again near the target
    const leader = getLeader(player);
    if (leader == null || rival !== leader) { return 0; }
    const lead = (leader.powerValue || 0) - (player.powerValue || 0);
    return 1 + lead / 5 + (isLeaderNearTarget(leader) ? 2 : 0);
}

function getNextMarkerValues() {
    // [first, second] Power for the next ambition declared this round, or null with none left
    // The highest still Available: one can be returned (Populist Demands, scoring.js)
    return getNextAmbitionMarker();
}

function getAmbitionOutlook(player, ambition) {
    // { own, now, gain, likely }: points for where it places now and where it's likely to (2 first,
    // 1 second or a tie for first)
    const own = ambitionResources[ambition](player);
    const now = getAmbitionPlacePoints(player, ambition, own);
    const gain = getAmbitionGain(player, ambition);
    const likely = Math.max(now, getAmbitionPlacePoints(player, ambition, own + gain));
    return { own: own, now: now, gain: gain, likely: likely };
}

function isAmbitionInReach(player, ambition, spent = 0) {
    // Spending one would cost it a place, or a few more would gain it one
    // spent: what its prelude already spends towards this ambition, when it spends several (#203)
    const own = Math.max(ambitionResources[ambition](player) - spent, 0);
    const now = getAmbitionPlacePoints(player, ambition, own);
    return getAmbitionPlacePoints(player, ambition, Math.max(own - 1, 0)) < now || couldGainPlace(player, ambition);
}

function isAmbitionInPlay(ambition) {
    // Declared, or could still be declared after the first few turns of the round
    if (declaredAmbitions.includes(ambition)) { return true; }
    return turnNumber > preludeEarlyTurns && declaredAmbitions.length < 3;
}

function canSpareResource(player, resource, spent = 0) {
    // In a campaign, never one its Fate keeps (campaignhooks.js)
    if (runCampaignHook("keepsResource", player, resource) === true) { return false; }
    // A resource its coming Outrage would discard anyway (Loyal card, boardbot.js #208)
    if (isOutrageComing(player, resource)) { return true; }
    // Never a resource it could use to chase an ambition within reach
    const ambition = preludeAmbitions[resource];
    if (ambition == null || !isAmbitionInPlay(ambition)) { return true; }
    return !isAmbitionInReach(player, ambition, spent);
}

function canSpareWhenSlotsFull(player, resource, spent = 0) {
    // Every resource slot full (the user, 2026-12-11, #293): a resource no ambition needs, or one more
    // than keeps its place in the ambition it counts for. An undeclared ambition only counts with a card
    // in its hand to declare it. Not whether one more could gain a place: with no room, it can't
    if (runCampaignHook("keepsResource", player, resource) === true) { return false; }
    if (isOutrageComing(player, resource)) { return true; }
    const ambition = preludeAmbitions[resource];
    if (ambition == null || !isAmbitionInPlay(ambition)) { return true; }
    if (!declaredAmbitions.includes(ambition) && !holdsAmbitionCard(player, ambition)) { return true; }
    const own = Math.max(ambitionResources[ambition](player) - spent, 0);
    // Winning or possibly winning it (first, or tied first): kept if spending one drops it behind the
    // best Rival, from their public counts
    const best = Math.max(0, ...players.filter(other => other !== player).map(other => ambitionResources[ambition](other)));
    if (own >= best && own - 1 < best) { return false; }
    return own > 0 && getAmbitionPlacePoints(player, ambition, own - 1) >= getAmbitionPlacePoints(player, ambition, own);
}

function getLeadRisk(player, resource, spent) {
    // When it's first (or tied first) in an ambition this resource counts for, the Rival who could
    // catch it on their next turn if it spends this many: what they hold, plus a city of that
    // resource they can tax for each one left in the shared pool, which its spend adds to. A
    // resource kept on its board is harder for Rivals to get (#203, the user). null if its lead is
    // safe. Not on Easy, which leaves its prelude to the player
    if (getDifficulty().decides === false) { return null; }
    const ambition = preludeAmbitions[resource];
    if (ambition == null || !isAmbitionInPlay(ambition)) { return null; }
    const count = ambitionResources[ambition];
    const own = count(player);
    const rivals = players.filter(other => other !== player);
    if (rivals.length == 0 || rivals.some(other => count(other) > own)) { return null; }
    const resources = preludeResources.filter(item => preludeAmbitions[item] == ambition);
    const after = own - spent;
    const pool = resources.reduce((total, item) => total + getResourceSupply(item), 0) + spent;
    for (const rival of rivals) {
        const cities = getTaxableCities(rival.number).filter(city => resources.includes(city.resource));
        // Each city taxed once, a gate city too though it's listed for each of its types
        const reach = count(rival) + Math.min(new Set(cities.map(city => city.system + ":" + city.owner)).size, pool);
        if (cities.length > 0 && pool > 0 && reach >= after) {
            return { rival: rival, why: "Keeps its " + preludeResourceNames[resource] + ": Player " + rival.number + " could tax a "
                + preludeResourceNames[cities[0].resource] + " city and " + (reach > after ? "pass" : "tie") + " it in " + capitalise(ambition) + "." };
        }
    }
    return null;
}

function getResourceWord(resource) {
    // e.g. "relics", "fuel"
    return preludeResourceNames[resource].toLowerCase() + (resource == "fuel" ? "" : "s");
}

function holdsAmbitionCard(player, ambition) {
    // A card in its hand it could declare this ambition with, while there's a marker left
    return !declaredAmbitions.includes(ambition) && declaredAmbitions.length < 3
        && getUnplayedCards(player.cards).some(card => card.ambition == ambition);
}

function couldScoreFromHand(player, resource) {
    // It could declare the ambition this resource counts for from its hand, and would place in it,
    // so it keeps the resource
    const ambition = preludeAmbitions[resource];
    if (ambition == null || !holdsAmbitionCard(player, ambition)) { return false; }
    return getAmbitionPlacePoints(player, ambition, ambitionResources[ambition](player)) > 0;
}

function getPlannedCount(player, action) {
    // How many of this action its plan already has, before any prelude
    return getTurnPlan(player).filter(step => step.action == action).length;
}

function getSecureReason(player, entry) {
    // e.g. "Securing Loyal Engineers captures 2 Rival agents, and Tyrant is declared"
    const card = getCourtCard(entry.number);
    const captured = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
    const reason = getMarketReason(player, entry);
    let text = "Securing " + card.name + (captured > 0 ? " captures " + captured + " Rival agent" + (captured == 1 ? "" : "s") : "") + (reason ? " (" + reason + ")" : "");
    if (captured > 0) {
        const captives = players.filter(other => other !== player && other.captivesValue >= preludeDecision.rivalCaptives).sort((a, b) => b.captivesValue - a.captivesValue)[0];
        if (declaredAmbitions.includes("tyrant")) { text += ", and Tyrant is declared"; }
        // (Not that it holds a card to declare Tyrant: its hand is hidden, #236)
        else if (captives != null) { text += ", and Player " + captives.number + " has " + captives.captivesValue + " Captives"; }
    }
    return text + ".";
}

function getSameAsPlanNote(action, resource, freed) {
    // A prelude spend that makes the action its plan already has, with its card (the user, #213): what
    // its card's action does instead. freed: e.g. "move 2 fresh ships 3 ⬢ → 3 Gate (to guard its city)", or null
    return " This is the " + action + " in its plan. Spending the " + resource + " makes it now and frees its card's " + action + ": "
        + (freed != null ? "it would then " + freed + "." : "its card's action goes to something else in its plan.");
}

function getRelicDecision(player, spend = "relics", skip = 0) {
    // A Relic (or the resource spent) to Secure a Court card its plan doesn't already secure, if the
    // card is worth more than the resource. Captured agents count for more when Tyrant is declared or
    // could be. null if not. skip: cards its prelude already secures (#203)
    const entry = getCardsToSecure(player).slice(getPlannedCount(player, "secure") + skip)[0];
    if (entry == null) { return null; }
    const captured = getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
    const tyrantLikely = declaredAmbitions.includes("tyrant") || holdsAmbitionCard(player, "tyrant")
        || players.some(other => other !== player && other.captivesValue >= preludeDecision.rivalCaptives);
    const chasingTyrant = declaredAmbitions.includes("tyrant") && isChasingAmbition(player, "tyrant");
    const value = getMarketCardValue(player, entry) + ((tyrantLikely && !chasingTyrant) ? captured * (marketValues.captiveTyrant - marketValues.captive) : 0);
    const need = getResourceNeed(player, spend);
    if (value <= preludeDecision.relicCost[need]) { return null; }
    const keeper = declaredAmbitions.includes("keeper") ? "It isn't chasing Keeper. " : (need == 0 ? "Keeper isn't in play. " : "Keeper isn't declared, and it can spare a relic. ");
    return { entry: entry, why: keeper + getSecureReason(player, entry) };
}

function getLeadActionDecision(player, lead, done = {}) {
    // A Psionic for an action from the lead card, when it knows that action is worth it: a card
    // to Secure or Influence, or a city to Tax for a resource it needs. null if not
    // done: how many of each its prelude already takes, so the next one is another card or city (#203)
    const actions = lead.actions.split(",");
    const already = action => done[action] || 0;
    if (actions.includes("secure") && isMarketKnown()) {
        const relic = getRelicDecision(player, "psionics", already("secure"));
        if (relic != null) { return { action: "secure", entry: relic.entry, text: "Secure " + getCourtCard(relic.entry.number).name + ", from the lead card", why: getSecureReason(player, relic.entry) }; }
    }
    if (actions.includes("tax")) {
        // Not a Psionic city: spending a Psionic to gain one is no gain (#202)
        const city = getCitiesToTax(player).slice(getPlannedCount(player, "tax")).filter(resource => resource != "psionics")[already("tax")];
        if (city != null && getResourceNeed(player, city) > 0) {
            const ambition = preludeAmbitions[city] || "warlord";
            return { action: "tax", text: getTaxStepName(player, city) + ", from the lead card", why: "It needs " + getResourceWord(city) + " for " + capitalise(ambition) + "." };
        }
    }
    if (actions.includes("influence") && isMarketKnown() && getPlannedCount(player, "influence") + already("influence") == 0) {
        const entry = getCardsToInfluence(player)[0];
        if (entry != null && getMarketCardValue(player, entry) > marketValues.base) {
            const reason = getMarketReason(player, entry);
            return { action: "influence", entry: entry, text: "Influence " + getCourtCard(entry.number).name + ", from the lead card", why: "It's worth getting ahead on " + getCourtCard(entry.number).name + (reason ? " (" + reason + ")" : "") + "." };
        }
    }
    return null;
}

function getResourceNeed(player, resource) {
    // How much the bot needs a resource: 2 for an ambition it's chasing, 1 for one that could
    // still be declared, otherwise 0
    const ambition = preludeAmbitions[resource];
    const need = ambition == null ? 0 : (declaredAmbitions.includes(ambition) && isChasingAmbition(player, ambition)) ? 2 : isAmbitionInPlay(ambition) ? 1 : 0;
    // In a campaign, what its Fate wants this Act (campaignhooks.js)
    const steered = runCampaignHook("resourceNeed", player, resource, need);
    return steered != null ? steered : need;
}

// While a bot weighs up its cards, the play it's trying out: { number, play } (campaign/cardchoice.js)
let pretendPlay = null;

function getBotPlay(player) {
    // The actions the bot's card gives it this turn: { actions, count, leading }. A card
    // played face down to seize the initiative gives none
    if (pretendPlay != null && pretendPlay.number == player.number) { return pretendPlay.play; }
    const card = playedCardList.find(c => c.playedByPlayerNumber == player.number && c.cardAction != "CLAIM");
    if (card == null) { return null; }

    const lead = playedCardList[0];
    // A campaign's Event card takes the lead card's actions, or none (campaignhooks.js)
    const special = runCampaignHook("botPlay", card, lead);
    if (special != null) { return special; }
    switch (card.cardAction) {
        case "COPY":
            return { actions: lead.actions, count: 1, leading: false };
        case "PIVOT":
            return { actions: card.actions, count: 1, leading: false };
        case "SURPASS":
            return { actions: card.actions, count: card.pips, leading: false };
        default:
            // LEAD or DECLARE
            return { actions: card.actions, count: card.pips, leading: true };
    }
}

function canBotTakeAction(player, action) {
    // The bot can take this action ("build" or "battle") this turn: its card has it
    // (Construction builds, Aggression battles), or its prelude gave it (a Material for
    // Build, a Weapon or Psionic for Battle, or a Psionic for an action from a lead card that has it)
    const play = getBotPlay(player);
    if (play == null) { return false; }
    if (play.actions.includes(action)) { return true; }

    const spent = (player.prelude != null && player.prelude.spent != null) ? player.prelude.spent : [];
    return spent.some(offer => offer.action == action || (offer.action == "lead" && playedCardList[0].actions.includes(action)));
}

function updateActionButtons(player) {
    // A bot's are in its turn window instead
    if (usesTurnWindow(player)) {
        showHideElement(["battlebutton", "buildbutton", "courtbutton"].map(id => document.getElementById(id + player.number)), false);
        return;
    }

    // The Battle and Build icons only show for a bot that has played a card (or prelude)
    // that lets it battle or build, until its Done
    [["battlebutton", "battle"], ["buildbutton", "build"]].forEach(([id, action]) => {
        const button = document.getElementById(id + player.number);
        if (button == null) { return; }
        showHideElement([button], !player.isHuman && awaitingDone == player.number && canBotTakeAction(player, action));
    });

    // The Court icon for a bot that can Influence or Secure
    const court = document.getElementById("courtbutton" + player.number);
    if (court != null) {
        showHideElement([court], !player.isHuman && awaitingDone == player.number && (canBotTakeAction(player, "influence") || canBotTakeAction(player, "secure")));
    }

    // The human player keeps track of their own battles and agents, once they've played a card.
    // The app doesn't know what they spend in their prelude, so it can't tell what they can do
    if (player.isHuman && awaitingDone == player.number) {
        showHideElement([document.getElementById("battlebutton" + player.number), court], true);
    }
}

function getPreludeOffers(player) {
    // What the bot would like to do this turn, as [{ label, text, costs, gains, discards, seize, union }]:
    // the resources it spends and gains, a Guild card it discards, whether it seizes the
    // initiative and a Union card it places ({ guild, card }). See confirmPrelude
    const play = getBotPlay(player);
    if (play == null) { return []; }

    // On a whim: less often on the easier difficulties, never on the hardest (#71)
    const wants = chance => Math.random() * 100 < Math.min(getWhimChance(chance), preludeChance.max);
    const chasingWarlord = declaredAmbitions.includes("warlord") && isChasingAmbition(player, "warlord");
    // Lots of ships, or a fleet big enough to attack this turn (#125)
    const fleetReady = hasAttackFleet(player);
    const manyShips = hasManyShips(player) || fleetReady;
    const keenToBattle = chasingWarlord || manyShips;
    // A battle in mind: a fleet that can attack this turn, or Warlord to chase. Then it decides on
    // spending what helps it battle, rather than leaving it to chance (#140)
    const battleWhy = fleetReady ? "Its fleet of " + getFleetForBattle(player) + " can attack this turn"
        : (chasingWarlord ? "It's chasing Warlord" : null);
    const guild = getPlayerGuildCards(player);
    const holds = number => guild.some(card => card.number == number);
    // In a campaign, its Fate can want a Guild card's Prelude used because it discards itself (#304)
    const discardPays = runCampaignHook("discardPays", player) === true;

    // What's left to spend, as offers are added
    let available = {};
    preludeResources.forEach(resource => { available[resource] = getBotSpendable(player, resource); });
    const atStart = { ...available };

    // What it keeps because a Rival could catch it in an ambition, and why: shown in the window
    const keeps = [];
    // No room for anything it gains (#293): it spends more freely
    const slotsFull = preludeFullSlots.spendSurplus && getEmptySlots(player) == 0;
    // vital: a very useful spend (a Move to its battle or to defend a city, a city, a Secure that
    // captures Rival agents, a Battle at good odds), which only has to keep its place now (#203)
    const payFor = (resource, vital = false) => {
        // The resource to spend for this resource's prelude action: its own if it can spare
        // it, otherwise (with the Loyal card for it) any other resource it can spare, the one
        // it has most of. null if it can't pay
        // An Outraged resource can't be spent for its Prelude action, unless the Loyal card for
        // it says to ignore that (rulebook p.16)
        const hasLoyal = guild.some(card => card.spendAnyAs == resource);
        const outraged = (player.outraged || []).includes(resource);
        // Counting what it's already spending towards the same ambition (#203)
        const spentFor = other => preludeAmbitions[other] == null ? 0 : preludeResources.filter(item => preludeAmbitions[item] == preludeAmbitions[other])
            .reduce((total, item) => total + atStart[item] - available[item], 0);
        const safeLead = other => {
            if (vital) { return true; }
            const risk = getLeadRisk(player, other, spentFor(other) + 1);
            if (risk != null && !keeps.includes(risk.why)) { keeps.push(risk.why); }
            return risk == null;
        };
        // Every slot full: what's more than it needs goes (canSpareWhenSlotsFull). A Rival who could
        // catch it still keeps it (safeLead)
        const spare = other => (slotsFull ? canSpareWhenSlotsFull(player, other, spentFor(other)) : canSpareResource(player, other, spentFor(other)) && !couldScoreFromHand(player, other)) && safeLead(other);
        if (available[resource] > 0 && spare(resource) && (!outraged || hasLoyal)) { return resource; }
        if (!hasLoyal) { return null; }
        return preludeResources.filter(other => other != resource && available[other] > 0 && spare(other))
            .sort((a, b) => available[b] - available[a])[0] || null;
    };

    let offers = [];
    // action is what it gives: "build", "move", "secure", "battle" or "lead" (an action from
    // the lead card), so the Build icon can show when the bot can build (see canBotBuild)
    // why: the bot has decided this itself, and why (ticked in the window). Without it, it's the
    // player's call
    const offerAction = (resource, text, action, converts, why, vital = false) => {
        // At most so many of each resource's actions a prelude, by difficulty: more on Hard, fewer
        // on Easy and Relaxed (#203, the user)
        if (offers.filter(offer => offer.spends == resource).length >= (getDifficulty().preludeEach || 1)) { return; }
        const pay = payFor(resource, vital);
        if (pay == null) { return; }
        const amount = Math.min(available[pay], maxPreludePerResource);
        available[pay] -= amount;

        const loyal = guild.find(card => card.spendAnyAs == resource);
        const label = (pay == resource) ? amount + " " + preludeResourceNames[resource]
            : amount + " " + preludeResourceNames[pay] + " as " + preludeResourceNames[resource] + " (" + loyal.name + ")";
        offers.push({ label: label, text: text, costs: { [pay]: amount }, spends: resource, action: action, converts: converts, decided: why != null, why: why });
    };

    const usefulIf = { materials: "Build or Repair, if there's a good spot", fuel: "Move, if there's a useful move", relics: "Secure, if there's a card worth securing" };
    const gives = { materials: "build", fuel: "move", relics: "secure" };
    // With a battle in mind, whether it has a way to battle this turn: its card, or a Weapon (#140)
    const canBattle = play.actions.includes("battle") || (play.count > 0 && available.weapons > 0);
    // Raiding for a resource with every slot full: spending a spare resource frees one for it (#158)
    const raidFor = player.playReason != null && player.playReason.type == "chase" ? ambitionTaxResources[player.playReason.ambition.toUpperCase()] : null;
    const slotWhy = (raidFor != null && canBattle && getEmptySlots(player) == 0 && runCampaignHook("hoards", player) == null)
        ? "It's raiding for " + raidFor.map(resource => preludeResourceNames[resource]).join(" or ") + " with every resource slot full: spending this frees one." : null;
    const offered = () => offers.length;
    let slotFreed = false;
    // Very useful: worth spending even when a Rival could then catch it in an ambition (#203)
    const isVitalMove = where => where.vital === true || where.why == "to battle" || where.why.startsWith("to defend");
    const capturesAgents = entry => getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0) > 0;
    // Work on a copy of the board with the Moves and Builds offered so far made, in order (#203)
    const afterOffers = work => withBoardCopy(() => {
        offers.forEach(offer => applyBoardStep(player, offer.where));
        return work();
    });
    // How many of an action its card covers itself: with one action (Copy, Pivot) none, as that
    // action is free for something else; otherwise all but one (#203)
    const cardCovers = action => play.actions.includes(action) ? Math.max(0, play.count - 1) : 0;
    const target = battleWhy != null && canBattle ? getBattleTarget(player) : null;
    const targetNumber = target != null && typeof target.player.number == "number" ? target.player.number : null;
    if (slotWhy != null && player.canBuild !== false && !play.actions.includes("build")) {
        const before = offered();
        offerAction("materials", "Build or Repair, and free a slot for what it raids", "build", false, slotWhy);
        slotFreed = offered() > before;
    }
    // Material: decided if the player said it can build or repair and its card doesn't. Not if
    // they said it can't. Or, with a battle in mind and a starport, a ship built or repaired for it
    if (slotFreed) {
        // Already spent to free a slot
    } else if (player.canBuild === true && !play.actions.includes("build")) {
        offerAction("materials", "Build or Repair", "build", false, "The board shows it can build or repair, and its card doesn't build.");
    } else if (battleWhy != null && canBattle && player.canBuild !== false && (player.starportsValue || 0) > 0 && !play.actions.includes("build")) {
        offerAction("materials", "Build a ship at a starport, or repair a damaged ship, ready for its battle", "build", false, battleWhy + ": one more ship, or a repaired one, makes the battle safer.");
    } else {
        // The board's good spots to build, one after another: decided, and where (#197). Several
        // Materials for several Builds (#203): past the first, only a city (more slots and its
        // bonus) or a ship for its battle. The card covers some of them itself
        const builds = afterOffers(() => {
            const list = [];
            while (list.length < preludeMost.builds) {
                const where = chooseBoardBuild(player);
                if (where == null || (list.length > 0 && where.kind != "city" && !(where.kind == "ship" && battleWhy != null))) { break; }
                list.push(where);
                applyBoardStep(player, where);
            }
            return list;
        });
        const cardBuilds = cardCovers("build");
        const materialBuilds = Math.max(0, builds.length - cardBuilds);
        const buildText = where => where.kind == "ship" ? "Build a ship at " + getSystemName(where.system) : where.kind == "freeBuilding" ? getBotBuildText(where) : "Build a " + where.kind + " at " + getSystemName(where.system);
        for (const [index, where] of builds.slice(0, materialBuilds).entries()) {
            const before = offered();
            // Its card builds too: the Build in its plan, made now, and its card's goes on to the next (the user, #213)
            const freed = builds[materialBuilds + index];
            offerAction("materials", buildText(where), "build", false,
                "The board has a good spot for it" + (where.reason ? " (" + where.reason + ")" : "") + (play.actions.includes("build") ? ", more than its card's actions can build." : ", and its card doesn't build.")
                + (play.actions.includes("build") ? getSameAsPlanNote("Build", "Material", freed != null ? buildText(freed).replace(/^Build/, "build") : null) : ""), where.kind == "city");
            if (offered() == before) { break; }
            offers[offers.length - 1].where = where;
        }
        // A Repair: a damaged building, or a damaged ship with a battle in mind (#203)
        const damaged = cardBuilds == 0 ? afterOffers(() => getDamagedPiece(player)) : null;
        if (damaged != null && (damaged.building != null || battleWhy != null)) {
            const before = offered();
            offerAction("materials", "Repair " + damaged.piece + " at " + getSystemName(damaged.system), "build", false,
                damaged.building != null ? "Its damaged " + damaged.building + " is destroyed by the next hit." : battleWhy + ": a repaired ship makes the battle safer.");
            if (offered() > before) { offers[offers.length - 1].where = damaged; }
        }
    }
    // Fuel: decided if the player said it can reach something and its card doesn't move
    // Or, with a battle in mind and a way to battle, to bring more ships to it (#140)
    if (slotWhy != null && !slotFreed && !play.actions.includes("move") && !raidFor.includes("fuel")) {
        const before = offered();
        offerAction("fuel", "Move, and free a slot for what it raids", "move", false, slotWhy);
        slotFreed = offered() > before;
    } else {
        // The board's useful Moves, one after another, never back the way it came: to its battle, a
        // city to defend or take, or a planet to build on. Decided, and exactly where (#197). One
        // Fuel for each the card can't cover, so a Copy or Pivot can move and still act (#203)
        const battleAt = !play.actions.includes("battle") ? null : getSpecialTargetSystem(player) || (targetNumber != null ? getBattleSystem(player, targetNumber) : null);
        const moves = afterOffers(() => {
            const list = [];
            const movedFrom = offers.filter(offer => offer.where != null && offer.where.from != null).map(offer => offer.where.from);
            while (list.length < preludeMost.moves) {
                const where = chooseBoardMove(player, targetNumber, getNewCityResource(player), movedFrom);
                if (where == null) { break; }
                // Not its ships out of the battle its card is about to fight (#304), unless it's vital
                if (where.from == battleAt && !isVitalMove(where)) { break; }
                list.push(where);
                movedFrom.push(where.from);
                applyBoardStep(player, where);
            }
            return list;
        });
        const fuelMoves = Math.max(0, moves.length - cardCovers("move"));
        for (const [index, where] of moves.slice(0, fuelMoves).entries()) {
            const before = offered();
            // Its card moves too: this is the Move in its plan, made now, and its card's Move goes on to
            // the next useful one (the user, #213)
            const freed = moves[fuelMoves + index];
            const sameAsPlan = play.actions.includes("move")
                ? getSameAsPlanNote("Move", "Fuel", freed != null ? getBotMoveText(player, freed).replace(/^Move/, "move") + " (" + getMoveWhy(freed) + ")" : null)
                : "";
            offerAction("fuel", getBotMoveText(player, where) + " (" + getMoveWhy(where) + ")", "move", false,
                (battleWhy != null && where.why == "to battle" ? battleWhy + ", and" : "The board has a useful Move, and")
                + (!play.actions.includes("move") ? " its card doesn't move." : play.count == 1 ? " its card's one action is free for something else." : " its card has more useful Moves than actions.") + sameAsPlan,
                isVitalMove(where));
            if (offered() == before) { break; }
            offers[offers.length - 1].where = where;
        }
    }
    // Relic: with the market entered it knows what it could secure, so decides, one Relic for each
    // card worth securing (#203). Otherwise the player's call
    const secured = () => offers.filter(offer => offer.action == "secure").length;
    if (isMarketKnown()) {
        for (let relic = getRelicDecision(player); relic != null; relic = getRelicDecision(player, "relics", secured())) {
            const before = offered();
            // (Never the card its plan secures: getRelicDecision skips those, so no "same as its plan" note)
            offerAction("relics", "Secure " + getCourtCard(relic.entry.number).name, "secure", false, relic.why, capturesAgents(relic.entry));
            if (offered() == before) { break; }
            offers[offers.length - 1].card = relic.entry.number;
        }
    } else if (wants(preludeChance.spare)) {
        offerAction("relics", usefulIf.relics, "secure");
    }

    // A Weapon lets any of the card's actions Battle this turn (it doesn't give extra actions),
    // so only when the card has actions and doesn't battle already (rulebook p.17)
    // Only with a battle at good odds it can reach this turn (#188), even when chasing Warlord
    const keepsWeapon = available.weapons == 1 && runCampaignHook("needsWeaponToBattle", player) === true;
    if (play.count > 0 && !keepsWeapon && !play.actions.includes("battle") && battleWhy != null && players.some(other => other !== player && hasFavourableBattle(player, other))) {
        offerAction("weapons", "Its card's actions can Battle this turn", "battle", true, battleWhy + ", and its card can't Battle.");
    } else if (play.count > 0 && !keepsWeapon && !play.actions.includes("battle") && players.some(other => other !== player && hasFavourableBattle(player, other))) {
        // The board shows a battle at good odds (#197, #198): decided, not a guess
        offerAction("weapons", "Its card's actions can Battle this turn", "battle", true, "The board shows a battle it can win the odds in, and its card can't Battle.");
    }

    // Psionics give an action from the lead card. When the bot led, that's only worth it for
    // more battles than its card allows
    const lead = playedCardList[0];
    // In a campaign, its Fate may want it spent (campaignhooks.js)
    const steerWhy = play.leading ? null : runCampaignHook("spendWhy", player, "psionics", lead);
    if (steerWhy != null && available.psionics > 0 && !(player.outraged || []).includes("psionics")) {
        available.psionics -= 1;
        offers.push({ label: "1 Psionic", text: "An action from the lead card (" + lead.actions.split(",").filter(action => action != "battle").join(", ") + ")", costs: { psionics: 1 }, action: "lead", converts: false, decided: true, why: steerWhy });
    } else {
        // Any action from the lead card it knows is worth it, its own card too when it led, one
        // Psionic each (#203): a card to Secure or Influence, a city to Tax, a useful Move or Build
        // the rest of its turn doesn't cover, or one more Battle at good odds (#197, #198)
        const leadActions = lead.actions.split(",");
        const from = play.leading ? ", from its own card" : ", from the lead card";
        const done = action => offers.filter(offer => offer.action == action).length;
        let battles = 0;
        for (let psionic = 0; psionic < preludeMost.psionics; psionic++) {
            let decision = getLeadActionDecision(player, lead, { secure: done("secure"), tax: done("tax"), influence: done("influence") });
            if (decision != null) { decision.text = decision.text.replace(/, from the lead card$/, from); }
            if (decision == null && leadActions.includes("move")) {
                const where = afterOffers(() => chooseBoardMove(player, targetNumber, getNewCityResource(player), offers.filter(offer => offer.where != null && offer.where.from != null).map(offer => offer.where.from)));
                // Not just to spread out: too little for a Psionic
                if (where != null && !play.actions.includes("move") && !where.why.startsWith("to spread")) { decision = { action: "move", where: where, text: getBotMoveText(player, where) + " (" + getMoveWhy(where) + ")" + from, why: "The board has another useful Move." }; }
            }
            if (decision == null && leadActions.includes("build") && !play.actions.includes("build")) {
                const where = afterOffers(() => chooseBoardBuild(player));
                if (where != null && where.kind == "city") { decision = { action: "build", where: where, text: "Build a city at " + getSystemName(where.system) + from, why: "The board has a spot for another city." }; }
            }
            // In its prelude, before its card's Moves: only where its ships already are, after the
            // prelude's own Moves (#231)
            if (decision == null && leadActions.includes("battle") && battles == 0 && battleWhy != null && (!play.leading || play.actions.includes("battle"))
                && afterOffers(() => players.some(other => other !== player && hasFavourableBattle(player, other, false)))) {
                decision = { action: "battle", text: play.leading ? "One more Battle than the card allows" : "A Battle, from the lead card", why: battleWhy + ", at good odds on the board." };
                battles++;
            }
            if (decision == null) { break; }
            const before = offered();
            const vital = decision.action == "battle" || (decision.action == "build" && decision.where != null)
                || (decision.action == "move" && isVitalMove(decision.where)) || (decision.entry != null && capturesAgents(decision.entry));
            offerAction("psionics", decision.text, decision.action, false, decision.why, vital);
            if (offered() == before) { break; }
            if (decision.where != null) { offers[offers.length - 1].where = decision.where; }
            // Its Court card, for the Court window's advice (#290)
            if (decision.entry != null) { offers[offers.length - 1].card = decision.entry.number; }
        }
    }

    // Slipstream Drive (campaign/flagships.js): a Catapult from its Flagship, once a turn, free
    const slipstream = typeof getBotSlipstreamOffer == "function" ? afterOffers(() => getBotSlipstreamOffer(player, targetNumber, getNewCityResource(player))) : null;
    if (slipstream != null) {
        offers.push({ label: "Slipstream Drive", text: getBotMoveText(player, slipstream) + " (" + getMoveWhy(slipstream) + ")", action: "move", where: slipstream, free: true,
            decided: true, why: "A Catapult from its Flagship, once a turn in its prelude: it costs nothing and uses none of its actions." });
    }

    // The bot's own Guild cards. Tagged, as Guild Overseers can stop them (campaign/fatebots.js)
    const guildFrom = offers.length;
    const discard = (card, text, extras) => offers.push(Object.assign({ label: "Discard " + card.name, text: text, discards: card.number }, extras));

    // Lattice Spies: seize the initiative, unless it has it or it's been seized this turn. Decided
    // if leading next turn lets it declare an ambition from its hand that it would win
    if (holds(16) && !player.hasInitiative && !hasInitiativeBeenClaimedThisTurn) {
        const toDeclare = ["tycoon", "tyrant", "warlord", "keeper", "empath"].find(ambition => holdsAmbitionCard(player, ambition)
            && getAmbitionPlacePoints(player, ambition, ambitionResources[ambition](player)) == 2);
        // Only when it knows it's worth it: no guess left to the player (#197)
        if (toDeclare != null || discardPays) { discard(getCourtCard(16), "seize the initiative", { seize: true, decided: true, why: "Leading next turn suits its plans." }); }
    }

    // Ships: a ship in each gate, or 3 ships in the system it controls with most of its ships, when
    // keen to battle. Decided, and put on the board (#197). Only one of these a turn
    if (keenToBattle || discardPays) {
        // Its own ships first; Rogue Admirals' are Imperial ships, which join its battles (#297)
        const shipCard = guild.find(card => card.placesShips && card.number != 8) || guild.find(card => card.placesImperial);
        const controlled = getControlledSystems(player.number).sort((a, b) => getShips(b, player.number).fresh - getShips(a, player.number).fresh)[0];
        // No more ships than its supply has, and kept for later with fewer than 2 (#303)
        const supply = getShipSupply(player);
        const gates = holds(8) ? chooseGateShips(player) : [];
        const count = shipCard != null ? getGuildShipCount(player, shipCard) : 0;
        const fewest = discardPays ? 1 : 2;
        if (gates.length >= fewest) {
            const all = gates.length == getSystemIds().filter(isGate).length;
            discard(getCourtCard(8), all ? "place 1 ship in each gate" : "place 1 ship in " + (gates.length == 1 ? "1 gate: " : "each of " + gates.length + " gates: ") + gates.map(getSystemName).join(", ") + " (it only has " + supply + " ships left)",
                { decided: true, why: "It's keen to battle: more ships across the map.", where: { kind: "gateShips", gates: gates } });
        } else if (shipCard != null && controlled != null && count >= fewest) {
            const imperial = !!shipCard.placesImperial;
            discard(shipCard, "place " + count + " " + (imperial ? "Imperial " : "") + "ships at " + getSystemName(controlled) + (count < 3 ? " (all it has left)" : ""), { decided: true, why: "It's keen to battle: " + count + " more ships where it's strongest.", where: { kind: "placeShips", system: controlled, count: count, imperial: imperial || undefined } });
        }
    }

    // Mining or Shipping Interest: fill its empty resource slots, when chasing Tycoon. A campaign's
    // Arms Interest fills them with Weapons when chasing Warlord, only from the supply (it can't steal)
    const interest = guild.find(card => isInterestCard(card) && (interestSteals(card) || getResourceSupply(card.resource) > 0));
    const interestAmbition = interest != null && interest.resource == "weapons" ? "warlord" : "tycoon";
    if (interest != null && getEmptySlots(player) > 0 && (discardPays || (isAmbitionInPlay(interestAmbition) && isChasingAmbition(player, interestAmbition)))) {
        const emptySlots = getEmptySlots(player);
        const amount = interestSteals(interest) ? emptySlots : Math.min(emptySlots, getResourceSupply(interest.resource));
        discard(interest, "gain " + amount + " " + preludeResourceNames[interest.resource] + (amount == emptySlots ? ", filling its empty resource slots" : ", all the supply has"), { gains: { [interest.resource]: amount },
            decided: true, why: "It's chasing " + (interestAmbition == "warlord" ? "Warlord" : "Tycoon") + ", and has " + emptySlots + " empty resource slot" + (emptySlots == 1 ? "" : "s") + "." });
    }

    // Elder Broker: a material, fuel and weapon, when it can spare the card's relic icon. Only those
    // left in the supply, and only with room for all of them, at least 2 (#273: it gained 3 with 2
    // empty slots, and a Fuel the supply didn't have)
    const brokerSupply = ["materials", "fuel", "weapons"].filter(resource => getResourceSupply(resource) > 0);
    // When the discard itself pays: as many as it has room for, the ones it needs first
    const brokerGains = discardPays ? brokerSupply.slice().sort((a, b) => getResourceNeed(player, b) - getResourceNeed(player, a)).slice(0, getEmptySlots(player)) : brokerSupply;
    if (holds(23) && brokerGains.length >= (discardPays ? 1 : 2) && getEmptySlots(player) >= brokerGains.length && (discardPays || canSpareResource(player, "relics"))) {
        const names = brokerGains.map(resource => "1 " + preludeResourceNames[resource]);
        discard(getCourtCard(23), "gain " + (names.length > 1 ? names.slice(0, -1).join(", ") + " and " : "") + names[names.length - 1], { gains: Object.fromEntries(brokerGains.map(resource => [resource, 1])),
            decided: true, why: "It can spare the card's Relic, and has " + getEmptySlots(player) + " empty resource slots"
                + (brokerSupply.length < 3 ? " (the supply has no " + ["materials", "fuel", "weapons"].filter(resource => !brokerSupply.includes(resource)).map(resource => preludeResourceNames[resource]).join(" or ") + " left)" : "") + "." });
    }

    // Relic Fence (kept): swap a spare resource for a relic, when chasing Keeper, or when it needs Relics
    // most for something else (a campaign Fate such as the Redeemer, campaignhooks.js resourceNeed)
    if (holds(24) && ((isAmbitionInPlay("keeper") && isChasingAmbition(player, "keeper")) || getResourceNeed(player, "relics") >= 2)) {
        const pay = preludeResources.filter(resource => resource != "relics" && available[resource] > 0 && canSpareResource(player, resource))
            .sort((a, b) => available[b] - available[a])[0];
        if (pay != null) {
            available[pay] -= 1;
            offers.push({ label: "Relic Fence", text: "discard 1 " + preludeResourceNames[pay] + " to gain 1 Relic", costs: { [pay]: 1 }, gains: { relics: 1 },
                decided: true, why: (isChasingAmbition(player, "keeper") ? "It's chasing Keeper" : "It needs Relics") + ", and can spare " + preludeResourceNames[pay].toLowerCase() + "." });
        }
    }

    // Silver-Tongues: steal a Guild card or resource. Decided when a Rival holds a resource it's
    // chasing an ambition with
    if (holds(20)) {
        // (Any resource when the discard itself pays, the ones it needs first)
        const needed = preludeResources.filter(resource => getResourceNeed(player, resource) == 2);
        const chased = discardPays && !players.some(other => other !== player && needed.some(resource => other[resource + "Value"] > 0)) ? preludeResources : needed;
        const target = players.filter(other => other !== player).flatMap(other => chased.map(resource => ({ other: other, resource: resource, count: getSpendable(other, resource) })))
            // The leader first, unless another Rival holds clearly more (#200)
            .filter(option => option.count > 0).sort((a, b) => (b.count + (b.other === getLeader(player) ? 1.5 : 0)) - (a.count + (a.other === getLeader(player) ? 1.5 : 0)))[0];
        if (target != null) {
            discard(getCourtCard(20), "steal 1 " + preludeResourceNames[target.resource] + " from Player " + target.other.number, { gains: { [target.resource]: 1 }, stealFrom: { player: target.other.number, resource: target.resource, count: 1 },
                decided: true, why: "Player " + target.other.number + " holds " + target.count + " " + getResourceWord(target.resource) + ", which it needs for " + capitalise(preludeAmbitions[target.resource] || "warlord") + "." });
        }
    }

    // Galactic Bards: on a Surpass or Pivot, if nothing's been declared this round, it may declare
    // the ambition on its card. The card keeps its number
    const playedCard = playedCardList.find(played => played.playedByPlayerNumber == player.number && played.cardAction != "CLAIM");
    if (holds(25) && canDeclareAmbition(player) && declaredAmbitions.length == 0 && (playedCard.cardAction == "SURPASS" || playedCard.cardAction == "PIVOT")) {
        const ambition = (playedCard.ambition == "any") ? (getBestAmbitionToDeclare(player) || {}).ambition : playedCard.ambition;
        if (ambitionResources[ambition] != null && ambitionResources[ambition](player) > 0 && getAmbitionPlacePoints(player, ambition, ambitionResources[ambition](player)) > 0) {
            offers.push({ label: "Galactic Bards", text: "declare " + capitalise(ambition) + ", the ambition on its card", declares: ambition,
                decided: true, why: "It would place in " + capitalise(ambition) + "." });
        }
    }

    // Farseers: discards itself and any cards from its hand, and draws as many from the bottom
    // of the discard pile. Those cards are unknown, so it only swaps its low cards
    const bottom = getDiscardedCards();
    if (holds(17) && bottom.length > 0 && (discardPays || wants(preludeChance.farseers))) {
        const discards = getUnplayedCards(player.cards).filter(card => card.number <= farseersLowCard).slice(0, bottom.length - 1).map(getCardFullName);
        const draws = discards.length + 1;
        discard(getCourtCard(17), "draw " + draws + " from the bottom of the discard pile", { label: ["Discard Farseers"].concat(discards).join(" and "), farseers: { discards: discards, draws: draws } });
    }

    // Cartels: giving up the supply to steal 1 is rarely worth it, but it might if chasing Tycoon.
    // The Rival with the most loses it
    guild.filter(card => card.holdsSupply != null).forEach(card => {
        const rival = players.filter(other => other !== player && getSpendable(other, card.holdsSupply) > 0)
            .sort((a, b) => b[card.holdsSupply + "Value"] - a[card.holdsSupply + "Value"])[0];
        if (rival != null && getEmptySlots(player) > 0 && (discardPays || (isAmbitionInPlay("tycoon") && isChasingAmbition(player, "tycoon") && wants(preludeChance.cartelSteal)))) {
            // The app takes it off their panel too (applyPrelude)
            discard(card, "steal 1 " + preludeResourceNames[card.holdsSupply] + " from Player " + rival.number, { gains: { [card.holdsSupply]: 1 }, stealFrom: { player: rival.number, resource: card.holdsSupply, count: 1 } });
        }
    });

    // Unions: placed next to the highest face-up played card of their suit, which the bot
    // draws when the turn ends. Not on its last card, as the round may then end
    if (getUnplayedCards(player.cards).length > 0) {
        guild.filter(card => card.drawsPlayed != null).forEach(card => {
            const target = playedCardList.filter(played => played.name == card.drawsPlayed && played.cardAction != "COPY" && played.cardAction != "CLAIM")
                .sort((a, b) => b.number - a.number)[0];
            if (target != null) {
                offers.push({ label: card.name, text: "place it next to " + getCardFullName(target) + " and draw that card when the turn ends",
                    union: { guild: card.number, card: getCardFullName(target) }, decided: true, why: "A card back in its hand, for nothing." });
            }
        });
    }
    // Lesser Regent (H1): declare the ambition it would come 1st in, as Populist Demands
    if (holds(lesserRegentNumber) && canPreludeDeclare(player)) {
        const best = getBestAmbitionToDeclare(player);
        if (best != null && best.place == 2 && botMayDeclare(player, best.ambition)) {
            discard(getCourtCard(lesserRegentNumber), "declare " + capitalise(best.ambition), { declares: best.ambition, decided: true, why: "It would come 1st in " + capitalise(best.ambition) + " (it has " + best.count + ")." });
        }
    }

    // A Liaison (H2): declare its ambition when it would come 1st, attached to the Court card with no
    // agents it most wants to secure. One a turn: only one ambition is worth declaring
    const liaison = canPreludeDeclare(player) && isMarketKnown() ? guild.find(card => {
        const ambition = preludeLiaisons[card.number];
        return ambition != null && ambitionResources[ambition] != null && botMayDeclare(player, ambition)
            && getAmbitionPlacePoints(player, ambition, ambitionResources[ambition](player)) == 2 && ambitionResources[ambition](player) > 0;
    }) : null;
    if (liaison != null && !offers.some(offer => offer.declares != null)) {
        const entry = getLiaisonEntries().sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a))[0];
        const ambition = preludeLiaisons[liaison.number];
        if (entry != null) {
            offers.push({ label: "Attach " + liaison.name, text: "attach it to " + getCourtCard(entry.number).name + " and declare " + capitalise(ambition), discards: liaison.number, attachTo: entry.number, declares: ambition,
                decided: true, why: "It would come 1st in " + capitalise(ambition) + ", and wants to secure " + getCourtCard(entry.number).name + "." });
        }
    }

    // The Prodigal One or The Young Light (H3): when the highest played Faithful card is higher than
    // its lowest non-Event card, that card for the Faithful one. Which card it discards stays hidden
    const prodigal = guild.find(card => prodigalCards.includes(card.number));
    const faithfulTarget = getProdigalTargets()[0];
    const lowest = getProdigalDiscards(player).sort((a, b) => a.number - b.number)[0];
    if (prodigal != null && faithfulTarget != null && lowest != null && faithfulTarget.number > lowest.number) {
        offers.push({ label: prodigal.name, text: "discard 1 card from its hand to place it next to Faithful " + faithfulTarget.number + ", and draw that card when the turn ends",
            union: { guild: prodigal.number, card: getCardFullName(faithfulTarget), returns: true }, prodigalDiscard: getCardFullName(lowest),
            decided: true, why: "A higher card for one of its lowest; the card comes back too." });
    }
    offers.slice(guildFrom).forEach(offer => { offer.guildCard = true; });

    // Lore in its prelude (leaderrules.js). In a campaign, a Fate can make some of them decisions (campaignhooks.js)
    const all = offers.concat(getLorePreludeOffers(player, () => true, available));
    lastPreludeKeeps = keeps;
    return applyOfferDifficulty(runCampaignHook("preludeOffers", player, all) || all);
}

// What the last getPreludeOffers kept so a Rival can't catch it in an ambition (#203)
let lastPreludeKeeps = [];

function startPrelude(player) {
    // Called once the bot's card is played. The offers are decided once and saved, so a
    // reload shows the same window again until it's answered
    // Stone-Speakers ended its turn when it declared: no prelude, no Guild actions (campaign/fatebots.js)
    if (player.stoneSpeakers != null && player.stoneSpeakers.ended) {
        player.prelude = { offers: [], spent: [] };
        player.guildActions = { offers: [], spent: [] };
        SaveAllSettings();
        openTurnWindow();
        return;
    }
    if (player.prelude == null) {
        player.prelude = { offers: getPreludeOffers(player), spent: null };
        player.prelude.keeps = lastPreludeKeeps;
        SaveAllSettings();
    }
    if (player.prelude.offers.length > 0 && player.prelude.spent == null) {
        showPreludeModal(player, "prelude");
    } else {
        startGuildActions(player);
    }
}

function showPreludeModal(player, step) {
    if (preludePlayer === player && preludeStep == step) { return; }

    // Another window (e.g. the Yes/No questions) may still be closing, and two can't be
    // open at once, so wait for it
    const open = document.querySelector(".modal.show");
    if (open != null && open.id != "preludeModal") {
        open.addEventListener('hidden.bs.modal', () => showPreludeModal(player, step), { once: true });
        return;
    }
    preludePlayer = player;
    preludeStep = step;

    const isGuild = (step == "guild");
    document.getElementById("preludeTitle").innerHTML = "Player " + player.number + (isGuild ? (hasLoreOffers(player.guildActions.offers) ? "'s Guild and Lore actions" : "'s Guild actions") : "'s prelude");
    const offers = (isGuild ? player.guildActions : player.prelude).offers;
    const anyDecided = offers.some(offer => offer.decided);
    document.getElementById("preludeIntro").innerHTML = (isGuild
        ? "In place of its normal actions, the bot would like to use these." : "Before its actions, the bot would like to spend these.")
        + (anyDecided ? " It has decided the ticked ones itself: untick any that don't make sense on the table." : " Tick the ones worth doing.");
    document.getElementById("confirmPrelude").innerHTML = isGuild ? "Use ticked" : "Spend ticked";

    // What it played and what it means to do without these, so the offers can be judged (#111)
    let summary = document.getElementById("preludeSummary");
    if (summary == null) {
        summary = document.createElement("div");
        summary.id = "preludeSummary";
        summary.classList.add("turnsection", "mb-3");
        document.getElementById("preludeIntro").before(summary);
    }
    // (Its plan waits while its card is revealed, turnwindow.js)
    // Its plan as its steps' action words and icons (the user's mock-up)
    const planSteps = getTurnPlan(player).filter(planned => !planned.skip && planned.action != "none")
        .map(planned => "<span class=\"stephead preludeplanstep\">" + planned.action.toUpperCase() + (stepIcons[planned.action] ? " <i class=\"bi " + stepIcons[planned.action] + "\"></i>" : "") + "</span>");
    summary.innerHTML = "<div class=\"turnlabel\">Card played</div>" + getCardHtml(player)
        + "<div class=\"preluderest\"><div class=\"turnlabel mt-2\">Its plan</div><div class=\"d-flex flex-wrap align-items-center gap-1\">"
        + (planSteps.length > 0 ? planSteps.join(" <i class=\"bi bi-arrow-right text-secondary\"></i> ") : "No actions") + "</div></div>";
    const header = document.querySelector("#preludeModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));

    const list = document.getElementById("preludeList");
    list.replaceChildren();
    // Its own decisions first, ticked, then the player's call. Each keeps its place in the
    // offers for confirmPrelude
    const addRow = (offer, index) => {
        const row = document.createElement("div");
        row.classList.add("form-check", "mb-2");

        const input = document.createElement("input");
        input.type = "checkbox";
        input.classList.add("form-check-input");
        input.id = "preludeOffer" + index;
        input.checked = offer.decided == true;

        const label = document.createElement("label");
        label.classList.add("form-check-label");
        label.htmlFor = input.id;
        const why = offer.decided ? offer.why : (anyDecided ? "Depends on the board." : null);
        // Laid out like its turn window's steps (the user's mock-up): what it spends, the action with
        // where on the board, then why
        const block = stepIcons[offer.action] ? getStepBlockHtml(player, offer.action, offer.where, offer.card) : null;
        const parts = /^(.*?) \((.*)\)$/.exec(String(offer.text || "").replace(/<[^>]+>/g, ""));
        const spends = "<div class=\"small text-secondary fw-semibold\">" + (isGuild ? offer.label : "Spend " + offer.label) + "</div>";
        const heads = { lead: "THE LEAD CARD'S ACTION", battle: "BATTLE", secure: "SECURE", influence: "INFLUENCE", tax: "TAX", move: "MOVE", build: "BUILD", repair: "REPAIR" };
        const small = text => text ? "<small class=\"d-block text-secondary\">" + tagPlayerNames(text) + "</small>" : "";
        label.innerHTML = block != null
            ? spends + tagPlayerNames(block) + small(parts != null ? capitalise(parts[2]) : why)
            : spends + (heads[offer.action] ? "<div class=\"stephead\">" + heads[offer.action] + (stepIcons[offer.action] ? " <i class=\"bi " + stepIcons[offer.action] + "\"></i>" : "") + "</div>" : "")
                + "<div>" + tagPlayerNames(capitalise(String(offer.text || ""))) + "</div>" + small(why);

        row.append(input, label);
        list.appendChild(row);
    };
    const addLabel = (text, first) => {
        const label = document.createElement("div");
        label.classList.add("turnlabel");
        if (!first) { label.classList.add("mt-3"); }
        label.innerHTML = text;
        list.appendChild(label);
    };
    if (anyDecided) { addLabel("Its decisions", true); }
    offers.forEach((offer, index) => { if (offer.decided) { addRow(offer, index); } });
    if (anyDecided && offers.some(offer => !offer.decided)) { addLabel("Your call", false); }
    offers.forEach((offer, index) => { if (!offer.decided) { addRow(offer, index); } });
    // What it kept so a Rival can't catch it in an ambition (#203)
    const keeps = (!isGuild && player.prelude.keeps) || [];
    if (keeps.length > 0) {
        addLabel("Kept", offers.length == 0);
        keeps.forEach(why => { const row = document.createElement("div"); row.classList.add("small", "text-muted", "mb-1"); row.innerHTML = tagPlayerNames(why); list.appendChild(row); });
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById("preludeModal")).show();
}

function setPlayerResource(player, resource, value, returned = false) {
    // returned: one it had already, coming back (Undo)
    const before = player[resource + "Value"] || 0;
    player[resource + "Value"] = Math.max(value, 0);
    // What a campaign card holds of it (campaign/cardstores.js)
    if (preludeResources.includes(resource)) { runCampaignHook("resourceChanged", player, resource, before, returned); }
    const input = document.getElementById(resource + "Value_" + player.number);
    if (input != null) { input.value = player[resource + "Value"]; }
    refreshPanelSections(player);
}

function applyPrelude(player, offers) {
    // Spend and gain the offers' resources and discard their Guild cards (undoLastCard puts them back)
    offers.forEach(offer => {
        Object.entries(offer.costs || {}).forEach(([resource, amount]) => setPlayerResource(player, resource, player[resource + "Value"] - amount));
        // What it stole goes on its Pirate Hoard, in a campaign (a trade isn't stealing)
        if (offer.stealFrom != null && offer.giveTo == null) { runCampaignHook("storeStolen", player, offer.stealFrom.resource, offer.stealFrom.count); }
        Object.entries(offer.gains || {}).forEach(([resource, amount]) => setPlayerResource(player, resource, player[resource + "Value"] + amount));
        // What it stole comes off the Rival's panel (a Cartel, Trade), and what it gave goes on (Trade)
        if (offer.stealFrom != null) { const rival = getPlayer(offer.stealFrom.player); if (rival != null) { setPlayerResource(rival, offer.stealFrom.resource, rival[offer.stealFrom.resource + "Value"] - offer.stealFrom.count); } }
        if (offer.giveTo != null) { const rival = getPlayer(offer.giveTo.player); if (rival != null) { setPlayerResource(rival, offer.giveTo.resource, rival[offer.giveTo.resource + "Value"] + offer.giveTo.count); } }
        if (offer.discards != null) { player.guildCards = player.guildCards.filter(number => number != offer.discards); }
        // Abduct (Court Enforcers) with the market known: the Rival agents become its Captives (market.js)
        if (offer.abduct != null) { captureCourtAgents(player, offer.abduct); }
        applyLorePrelude(player, offer);
        // A campaign's Fate offers (campaignhooks.js)
        runCampaignHook("applyOffer", player, offer);
    });
}

function confirmPrelude() {
    // Carry out the ticked offers
    const player = preludePlayer;
    if (player == null) { return; }

    const step = preludeStep;
    const record = (step == "guild") ? player.guildActions : player.prelude;
    record.spent = record.offers.filter((offer, index) => document.getElementById("preludeOffer" + index).checked);
    applyPrelude(player, record.spent);
    if (step != "guild") { record.spent.forEach(offer => Object.entries(offer.costs || {}).forEach(([resource, amount]) => runCampaignHook("preludeSpent", player, resource, amount))); }

    // Where to put anything it gained
    showSlotAdvice(player, record.spent.flatMap(offer => Object.keys(offer.gains || {}).filter(resource => preludeResources.includes(resource))));

    record.spent.forEach(offer => {
        if (offer.seize) {
            hasInitiativeBeenClaimedThisTurn = true;
            changeInitiative(player);
        }
        if (offer.union != null) { player.unionDraws = (player.unionDraws || []).concat(offer.union); }
        // The Prodigal One: the card it discards
        if (offer.prodigalDiscard != null) { discardFromHand(player, offer.prodigalDiscard); }
        // A Liaison: on the Court card, for whoever secures it
        if (offer.attachTo != null) { const entry = courtMarket.find(item => item.number == offer.attachTo); if (entry != null) { entry.attached = (entry.attached || []).concat(offer.discards); } }
        // In a campaign, its Fate may place something else instead, such as a Conspiracy (campaign/grand.js)
        if (offer.declares != null && runCampaignHook("declareInstead", player, offer.declares, null) !== true) {
            // Galactic Bards: no zero marker, so the card keeps its number
            declaredAmbitions.push(offer.declares);
            updateAmbitionsDisplay();
            showMessageToast("Player " + player.number, getAmbitionDeclaredMessage(offer.declares));
            onAmbitionDeclared(player);
        }
        if (offer.farseers != null) {
            // Take the cards from the bottom first, as what it discards goes on top
            const draws = getDiscardedCards().slice(0, offer.farseers.draws);
            offer.farseers.discards.forEach(name => {
                const card = player.cards.find(held => getCardFullName(held) == name);
                card.played = true;
                discardPile.push(card);
            });
            draws.forEach(card => drawCardIntoHand(player, card));
        }
    });
    showGuildCardsRow(player);

    preludePlayer = null;
    preludeStep = null;

    // After the prelude come its Guild card actions, once this window has closed
    const preludeModal = document.getElementById("preludeModal");
    preludeModal.addEventListener('hidden.bs.modal', () => { if (step == "prelude") { startGuildActions(player); } else { openTurnWindow(); } }, { once: true });
    bootstrap.Modal.getOrCreateInstance(preludeModal).hide();

    // The turn summary lists what was done
    if (awaitingDone == player.number) { showTurnDone(player); }
    SaveAllSettings();
}

function describePrelude(player) {
    // e.g. "Prelude: 1 Fuel (Move), Discard Lattice Spies (seize the initiative)"
    if (player.prelude == null || player.prelude.spent == null || player.prelude.spent.length == 0) { return null; }
    return "Prelude: " + player.prelude.spent.map(offer => offer.label + " (" + offer.text.replace(/, if .*$/, "") + ")").join(", ");
}

// Your own prelude (#127): in your turn window, what your resources and Guild cards can do before
// your actions. Spending one takes it off your panel and adds its action to Your actions. Each
// can be put back until the turn ends. player.preludeSpent lists them, as
// { resource } or { guild, gains, kept, seize, union }

const humanPreludeActions = {
    materials: { text: "Build or Repair", action: "build", note: "Build, or repair a damaged ship or building" },
    fuel: { text: "Move", action: "move", note: "Move your ships" },
    weapons: { text: "Your card's actions can Battle", action: "battle", note: "Any of your card's actions can Battle this turn" },
    relics: { text: "Secure", action: "secure", note: "Secure a card in the Court" },
    psionics: { text: "An action from the lead card", action: "lead", note: "" }
};

function getPreludeSpent(player) {
    return player.preludeSpent || [];
}

function getLoyalCardFor(player, resource) {
    return getPlayerGuildCards(player).find(card => card.spendAnyAs == resource) || null;
}

function getPreludePayOptions(player, resource) {
    // What you can pay with for this resource's prelude action: one of it, unless you're Outraged in
    // it (your Loyal card for it ignores that); with that Loyal card, any other resource you hold,
    // Outraged or not (#237)
    const loyal = getLoyalCardFor(player, resource) != null;
    const own = getSpendable(player, resource) > 0 && (!(player.outraged || []).includes(resource) || loyal) ? [resource] : [];
    return own.concat(loyal ? preludeResources.filter(other => other != resource && getSpendable(player, other) > 0) : []);
}

function canSpendForPrelude(player, resource) {
    // You can pay for it (getPreludePayOptions), and it would do something. One Weapon lets all your
    // card's actions Battle, so one is enough
    if (getPreludePayOptions(player, resource).length == 0) { return false; }
    const play = getBotPlay(player);
    if (play == null) { return false; }
    if (resource == "weapons") { return play.count > 0 && !play.actions.includes("battle") && !getPreludeSpent(player).some(spent => spent.resource == "weapons"); }
    // Not an action that can't be done (#148): a Secure with no Court card it could secure (when
    // the Court's been entered), or a Move with no ships on the board
    if (resource == "relics" && isMarketKnown() && getCardsToSecure(player).length == 0) { return false; }
    if (resource == "fuel" && player.shipsBoardValue == 0) { return false; }
    return true;
}

function getLeadActionsText() {
    return playedCardList.length > 0 ? " (" + playedCardList[0].actions.split(",").join(", ") + ")" : "";
}

function getUnionTarget(card) {
    // The face-up played card of its suit to place it next to: the highest, as for the bots
    return playedCardList.filter(played => played.name == card.drawsPlayed && played.cardAction != "COPY" && played.cardAction != "CLAIM")
        .sort((a, b) => b.number - a.number)[0];
}

function getGuildPreludeOptions(player) {
    // Your Guild cards with a Prelude ability you could use now: { card, text, note, use }.
    // use is null when it's done by hand. Each once a turn
    const used = getPreludeSpent(player).map(spent => spent.guild);
    return getPlayerGuildCards(player).filter(card => card.prelude && !used.includes(card.number)).map(card => {
        const text = card.text.replace(/^.*Prelude: /, "").replace(/^You may /, "").replace(/^Before any other actions, you may /, "");
        const option = { card: card, text: capitalise(text.replace(/\.$/, "")), note: "Discards the card. Do the rest on the table", use: {} };
        if (card.number == 16) {
            if (player.hasInitiative || hasInitiativeBeenClaimedThisTurn) { return null; }
            option.note = "Discards the card. You lead the next turn";
            option.use = { seize: true };
        } else if (card.number == 23) {
            option.note = "Discards the card, and adds them to your panel";
            option.use = { gains: { materials: 1, fuel: 1, weapons: 1 } };
        } else if (card.number == 24) {
            // Relic Fence: its window (the user's mock-ups, 2026-11-28)
            if (!preludeResources.some(resource => resource != "relics" && getSpendable(player, resource) > 0)) { return null; }
            option.note = "Keeps the card. Choose the resource to discard";
            option.use = { window: "fence" };
        } else if (isInterestCard(card) && !interestSteals(card)) {
            // A campaign's Arms Interest: Weapons from the supply only, so nothing to choose
            const amount = Math.min(getEmptySlots(player), getResourceSupply(card.resource));
            if (amount == 0) { return null; }
            option.note = "Discards the card. Gains " + amount + " " + preludeResourceNames[card.resource] + (amount < getEmptySlots(player) ? ", all the supply has" : "");
            option.use = { gains: { [card.resource]: amount } };
        } else if (isInterestCard(card)) {
            if (getEmptySlots(player) == 0) { return null; }
            option.note = "Discards the card. Choose where it comes from";
            option.use = { window: "interest" };
        } else if (card.holdsSupply != null) {
            // The Cartels: the base game's Material and Fuel, a campaign's Weapon, Psionic and Relic
            if (getStealableRivals(player, card.holdsSupply).length == 0) { return null; }
            option.note = "Discards the card. Choose who you steal from";
            option.use = { window: "cartel" };
        } else if (card.number == lesserRegentNumber) {
            if (!canPreludeDeclare(player)) { return null; }
            option.note = "Discards the card. Choose the ambition";
            option.use = { window: "regent" };
        } else if (preludeLiaisons[card.number] != null) {
            if (!canPreludeDeclare(player) || getLiaisonEntries().length == 0) { return null; }
            option.note = "Attaches the card and declares " + capitalise(preludeLiaisons[card.number]) + ". Choose the Court card";
            option.use = { window: "liaison" };
        } else if (prodigalCards.includes(card.number)) {
            if (getProdigalTargets().length == 0 || getProdigalDiscards(player).length == 0) { return null; }
            option.note = "You draw the Faithful card when the turn ends, and take this back. Choose the cards";
            option.use = { window: "prodigal" };
        } else if (card.number == 20) {
            if (getSilverTargets(player).length == 0) { return null; }
            option.note = "Discards the card. Choose what you steal";
            option.use = { window: "silver" };
        } else if (card.drawsPlayed != null) {
            const target = getUnionTarget(card);
            if (target == null || getUnplayedCards(player.cards).length == 0) { return null; }
            option.text = "Place it next to " + getCardFullName(target).replace(/([A-Za-z])(\d)/, "$1 $2");
            option.note = "You draw that card when the turn ends";
            option.use = { kept: true, union: { guild: card.number, card: getCardFullName(target) } };
        } else if (card.number == 17) {
            // Its own window, as from the Guild row (farseers.js)
            if (getDiscardedCards().length == 0) { return null; }
            option.note = "Choose the cards to swap";
            option.use = { farseers: true };
        } else if (card.number == 8) {
            // Gatekeepers: the app places them (#233)
            option.note = "Discards the card. The app places 1 ship in each gate in play";
            option.use = { gateShips: true };
        } else if (card.placesImperial) {
            // Rogue Admirals (a campaign card): 3 Imperial ships, not its own (#297)
            if (getGuildShipSystems(player).length == 0) { return null; }
            option.note = "Discards the card. Choose the system and the app places 3 Imperial ships";
            option.use = { placeShips: 3 };
        } else if (card.placesShips && /place 3 ships in a system you control/.test(card.text)) {
            // 3 ships in a system you control: you choose where, the app places them (#233)
            if (getGuildShipSystems(player).length == 0) { return null; }
            option.note = "Discards the card. Choose the system and the app places them";
            option.use = { placeShips: 3 };
        }
        return option;
    }).filter(option => option != null);
}

function getPreludeHtml(player) {
    // The Prelude section: what's been spent, with Undo, then what could be
    const button = (label, onclick, style) => "<button type=\"button\" class=\"btn " + style + " btn-sm turnact\" onclick=\"" + onclick + "\">" + label + "</button>";
    // The prelude comes before your actions: once one is taken, it's closed (#186)
    // A free prelude move (Slipstream Drive) doesn't close it
    const closed = player.isHuman && getBoardActions(player).some(action => !action.free);
    const spentRows = getPreludeSpent(player).map((spent, index) => {
        const undo = (spent.seize || closed) ? "" : button("Undo", "undoPrelude(" + index + ")", "btn-outline-secondary");
        if (spent.resource != null) {
            const offer = humanPreludeActions[spent.resource];
            // Paid with another resource through a Loyal card (#237)
            const paid = spent.paidWith != null ? "1 " + preludeResourceNames[spent.paidWith] + " as " + preludeResourceNames[spent.resource] + " (" + (getLoyalCardFor(player, spent.resource) || { name: "Loyal card" }).name + ")" : "1 " + preludeResourceNames[spent.resource];
            return getSpentTurnRow(getGameIcon(spent.resource), paid + ": " + offer.text, "Spent" + (undo ? ". Tap Undo to put it back" : ""), undo);
        }
        // A Lore card's prelude (lorehuman.js)
        if (spent.lore != null) { return getSpentTurnRow("<i class=\"bi bi-book\"></i>", getHumanLoreSpentText(spent), "Used" + (undo ? ". Tap Undo to put it back" : ""), undo); }
        return getSpentTurnRow("<i class=\"bi bi-person-vcard\"></i>", getCourtCard(spent.guild).name, "Used" + (undo ? ". Tap Undo to put it back" : ""), undo);
    });
    const resourceRows = preludeResources.filter(resource => canSpendForPrelude(player, resource)).map(resource => {
        const offer = humanPreludeActions[resource];
        const name = preludeResourceNames[resource];
        // A Loyal card: any resource as this one, and which to pay with when there's a choice (#237)
        const loyal = getLoyalCardFor(player, resource);
        const options = getPreludePayOptions(player, resource);
        const note = "You have " + player[resource + "Value"] + (loyal != null ? ". <b>" + loyal.name + "</b>: spend any resource as " + (/^[AEIOU]/.test(name) ? "an " : "a ") + name + ", Outrage or not" : "");
        const choosing = preludePayChoosing == resource && options.length > 1;
        const row = getTurnRow(getGameIcon(resource), "1 " + name + ": " + offer.text + (resource == "psionics" ? getLeadActionsText() : ""), note,
            choosing ? "" : button("Spend", options.length > 1 ? "choosePreludePay('" + resource + "')" : "spendPrelude('" + resource + "')", "btn-outline-primary"));
        if (!choosing) { return row; }
        return row + "<div class=\"d-flex flex-wrap gap-2 align-items-center mb-2\" style=\"margin-left:44px\"><span class=\"small text-secondary\">Pay with</span>"
            + options.map(pay => button(getGameIcon(pay) + " " + preludeResourceNames[pay] + ((player.outraged || []).includes(pay) ? " <small class=\"opacity-75\">(Outraged)</small>" : ""), "spendPrelude('" + resource + "', '" + pay + "')", "btn-outline-secondary")).join("")
            + button("Cancel", "choosePreludePay(null)", "btn-link") + "</div>";
    });
    // In a campaign, Guild Overseers can stop them (campaign/fatebots.js)
    const overseers = typeof getOverseersBlock == "function" ? getOverseersBlock(player) : null;
    const guildRows = getGuildPreludeOptions(player).map(option => getTurnRow("<i class=\"bi bi-person-vcard\"></i>", option.card.name + ": " + option.text, overseers || option.note,
        option.use != null && overseers == null ? button("Use", "useGuildPrelude(" + option.card.number + ")", "btn-outline-primary") : ""));
    // Your Lore cards' preludes (lorehuman.js)
    const loreRows = (typeof getHumanLorePreludeRows == "function" ? getHumanLorePreludeRows(player) : [])
        // Slipstream Drive (campaign/flagships.js)
        .concat(typeof getSlipstreamPreludeRows == "function" ? getSlipstreamPreludeRows(player) : [])
        // An Awake Golem to spend (campaign/fatebots.js)
        .concat(typeof getGolemPreludeRows == "function" ? getGolemPreludeRows(player) : []);
    if (closed) {
        return spentRows.join("") + "<div class=\"small text-muted\">The prelude is over: it comes before your actions.</div>";
    }
    return spentRows.concat(resourceRows, guildRows, loreRows).join("");
}

function getSpentTurnRow(marker, text, note, buttons) {
    return getTurnRow(marker, text, note, buttons).replace("class=\"turnstep\"", "class=\"turnstep preludespent\"");
}

function getPreludeActionRows(player, offered) {
    // What your spent resources add to Your actions. A window's button once, as for your card
    return getPreludeSpent(player).filter(spent => spent.resource != null).map(spent => {
        const offer = humanPreludeActions[spent.resource];
        const actions = (offer.action == "lead") ? (playedCardList.length > 0 ? playedCardList[0].actions.split(",") : []) : [offer.action];
        const buttons = actions.map(action => humanActionTools[action]).filter(name => name != null && !offered.includes(name))
            .filter((name, index, names) => names.indexOf(name) == index).map(name => { offered.push(name); return getToolButton(name); }).join("");
        const name = (offer.action == "lead") ? "An action from the lead card" + getLeadActionsText() : (offer.action == "battle" ? "Battle" : offer.text);
        // Marked as a prelude action, with its own background (#151)
        return getTurnRow("<i class=\"bi " + (humanActionIcons[offer.action] || "bi-dot") + "\"></i>", name + "<span class=\"preludetag\">Prelude</span>",
            "From your " + preludeResourceNames[spent.resource] + (offer.note ? ". " + offer.note : ""), buttons).replace("class=\"turnstep\"", "class=\"turnstep preludestep\"");
    }).join("");
}

// The resource whose "Pay with" choice is open (a Loyal card, #237)
let preludePayChoosing = null;

function choosePreludePay(resource) {
    preludePayChoosing = resource;
    renderTurn(getTurnPlayer());
}

function spendPrelude(resource, payWith = null) {
    const player = getTurnPlayer();
    if (player == null || !canSpendForPrelude(player, resource)) { return; }
    if (player.isHuman && getBoardActions(player).some(action => !action.free)) { return; }
    // What it's paid with: chosen, or the only option (a Loyal card lets any resource pay, #237)
    const options = getPreludePayOptions(player, resource);
    const pay = payWith != null && options.includes(payWith) ? payWith : options[0];
    setPlayerResource(player, pay, player[pay + "Value"] - 1);
    runCampaignHook("preludeSpent", player, pay, 1);
    player.preludeSpent = getPreludeSpent(player).concat(pay == resource ? { resource: resource } : { resource: resource, paidWith: pay });
    preludePayChoosing = null;
    SaveAllSettings();
    renderTurn(player);
}

function useGuildPrelude(number) {
    const player = getTurnPlayer();
    if (player == null) { return; }
    const option = getGuildPreludeOptions(player).find(other => other.card.number == number);
    if (option == null || option.use == null) { return; }
    if (option.use.farseers) {
        // Its window takes the card and swaps the cards. This window comes back after
        returnToTurnWindow = true;
        closeTurnWindow(() => {
            showFarseersPrelude(player);
            bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show();
        });
        return;
    }
    if (option.use.window != null) {
        // Its window chooses, then comes back here (the user's mock-ups, 2026-11-28)
        returnToTurnWindow = true;
        closeTurnWindow(() => queueLeaderWindow(() => showGuildPreludeWindow(player, number, option.use.window)));
        return;
    }
    if (option.use.placeShips) {
        // Its window chooses where, then comes back here (#233)
        returnToTurnWindow = true;
        closeTurnWindow(() => queueLeaderWindow(() => showGuildShipsWindow(player, number)));
        return;
    }
    const use = Object.assign({ guild: number }, option.use);
    // Gatekeepers: 1 ship in each gate in play, while there are ships in the supply (#233)
    if (use.gateShips) {
        use.placed = [];
        getSystemIds().filter(id => isGate(id) && isSystemInPlay(id)).forEach(id => {
            if (getShipSupply(player) > 0) { addShips(id, player.number, 1); use.placed.push({ system: id, count: 1 }); }
        });
        syncPanelFromBoard(player);
    }

    if (!use.kept) { player.guildCards = player.guildCards.filter(held => held != number); }
    Object.entries(use.gains || {}).forEach(([resource, amount]) => setPlayerResource(player, resource, player[resource + "Value"] + amount));
    if (use.union != null) { player.unionDraws = (player.unionDraws || []).concat(use.union); }
    if (use.seize) {
        hasInitiativeBeenClaimedThisTurn = true;
        changeInitiative(player);
    }
    showGuildCardsRow(player);
    player.preludeSpent = getPreludeSpent(player).concat(use);
    // A campaign objective can advance for it (campaignhooks.js)
    // (A Union card discards itself too, when the round ends: #304, the user)
    runCampaignHook("guildPreludeUsed", player, number, !use.kept || (use.union != null && !use.union.returns));
    if (use.gains != null) { showSlotAdvice(player, Object.keys(use.gains)); }
    SaveAllSettings();
    renderTurn(player);
}

// A Guild card's prelude that places 3 ships in a system you control (#233): where, then on the board

function placeGuildShipsOnBoard(player, id, count, imperial) {
    // Its own ships, or Imperial ones (Rogue Admirals, #297), which count for the Admiral's objective
    if (count <= 0) { return; }
    if (!imperial) { addShips(id, player.number, count); return; }
    // No more than the Empire has left (#303)
    count = Math.min(count, getImperialSupply());
    const there = getImperial(id);
    setImperial(id, there.fresh + count, there.damaged);
    if (typeof imperialShipsPlaced == "function") { imperialShipsPlaced(count, getCourtCard(318).name); }
}

function getGuildShipSystems(player) {
    return getSystemIds().filter(id => isSystemInPlay(id) && getControllerFor(id, player.number) == player.number);
}

function getGuildShipCount(player, card) {
    // Imperial ships (Rogue Admirals, #297) come from the Empire's supply, not its own
    return Math.min(3, card.placesImperial ? getImperialSupply() : getShipSupply(player));
}

function showGuildShipsWindow(player, number) {
    const card = getCourtCard(number);
    const count = getGuildShipCount(player, card);
    const kind = card.placesImperial ? " Imperial ship" : " ship";
    const places = sortSystemsInMapOrder(getGuildShipSystems(player));
    showLeaderWindow(player, card.name, "<div class=\"small text-secondary mb-2\">" + card.name + " &middot; your prelude, discarding the card</div>"
        + "<p class=\"mb-2\">Place " + count + kind + (count == 1 ? "" : "s") + " in a system you control:" + (count < 3 ? " <span class=\"text-secondary\">(only " + count + " left in " + (card.placesImperial ? "the" : "your") + " supply)</span>" : "") + "</p><div class=\"d-grid gap-2 mb-2\">"
        + places.map(id => getOptionButton(getSystemName(id), tagPlayerNames(getPiecesText(id)), "placeGuildShips(" + number + ", '" + id + "')", "guildShips_" + id, id)).join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
}

function placeGuildShips(number, id) {
    const player = getTurnPlayer();
    const card = getCourtCard(number);
    const count = getGuildShipCount(player, card);
    const imperial = !!card.placesImperial;
    placeGuildShipsOnBoard(player, id, count, imperial);
    player.guildCards = player.guildCards.filter(held => held != number);
    showGuildCardsRow(player);
    player.preludeSpent = getPreludeSpent(player).concat({ guild: number, placed: count > 0 ? [{ system: id, count: count, imperial: imperial || undefined }] : [] });
    runCampaignHook("guildPreludeUsed", player, number, true);
    syncPanelFromBoard(player);
    SaveAllSettings();
    closeLeaderWindow();
}

// Guild preludes that change panels (the user's mock-ups, 2026-11-28): Mining and Shipping Interest,
// Material and Fuel Cartel, Silver-Tongues, Relic Fence. Sworn Guardians: its holder's resources and
// other Guild cards can't be stolen

function isStealProtected(rival) {
    return (rival.guildCards || []).includes(22);
}

// Mining and Shipping Interest, and a campaign's Arms Interest: gain their resource up to the empty
// resource slots. Only the base game's two steal when the supply runs out
function isInterestCard(card) {
    return card.number == 2 || card.number == 9 || card.number == 325;
}

function interestSteals(card) {
    return card.number == 2 || card.number == 9;
}

// A campaign's Lesser Regent (declare any ambition) and the 5 Liaisons (attach to a Court card with
// no agents to declare their ambition): the user's mock-ups H1 and H2, 2026-12-11
const lesserRegentNumber = 303;
const preludeLiaisons = { 308: "tycoon", 309: "tycoon", 310: "warlord", 311: "keeper", 312: "empath" };

function canPreludeDeclare(player) {
    return getNextAmbitionMarker() != null && canDeclareAmbition(player);
}

function botMayDeclare(player, ambition) {
    // Not one its Fate never declares, or the Doctrine or an Act III Lore rules out (campaign)
    // Nor one its Fate doesn't care to win (#298)
    return !isDeclareBlocked(player, null, ambition) && runCampaignHook("cannotDeclare", player, ambition) !== true
        && runCampaignHook("ambitionStance", player, ambition) != "never";
}

function declarePreludeAmbition(player, ambition) {
    // As the top bar's Declare (scoring.js). Returns the marker it took, so Undo can return it
    declaredAmbitions.push(ambition);
    const indexes = getAmbitionMarkerIndexes();
    updateAmbitionsDisplay();
    showMessageToast("Player " + player.number, getAmbitionDeclaredMessage(ambition));
    onAmbitionDeclared(player);
    return indexes[indexes.length - 1];
}

function getLiaisonEntries() {
    // The Court cards with no agents on them
    return courtMarket.filter(entry => getCourtCard(entry.number) != null && Object.values(entry.agents || {}).every(count => !count));
}

// The Prodigal One, The Young Light and The Prophet (mock-up H3): discard 1 non-Event action card to
// place it next to a played Faithful card (face down too). When the turn ends (the card's "round"), its
// holder draws that Faithful card and takes the Guild card back, as a Union card's draw (drawUnionCards)
const prodigalCards = [319, 320, 213];

function getProdigalTargets() {
    return playedCardList.filter(isFaithfulCard).sort((a, b) => b.number - a.number);
}

function getProdigalDiscards(player) {
    return getUnplayedCards(player.cards || []).filter(card => !(typeof isEventCard == "function" && isEventCard(card)));
}

function discardFromHand(player, name) {
    // As Farseers: played, on the discard pile. Undo takes it back off
    const card = (player.cards || []).find(held => getCardFullName(held) == name && !held.played);
    if (card == null) { return; }
    card.played = true;
    discardPile.push(card);
}

function getStealableRivals(player, resource) {
    return players.filter(rival => rival !== player && !isStealProtected(rival) && rival[resource + "Value"] > 0);
}

function getSilverTargets(player) {
    // [{ rival, items: [{ resource } | { guild }] }]
    return players.filter(rival => rival !== player).map(rival => ({
        rival: rival,
        items: isStealProtected(rival) ? [{ guild: 22 }] : preludeResources.filter(resource => rival[resource + "Value"] > 0).map(resource => ({ resource: resource }))
            // Not a campaign's protected Guild cards: only their holder's Outrage or a card naming them removes them (#313)
            .concat((rival.guildCards || []).filter(number => !(getCourtCard(number) || {}).protected).map(number => ({ guild: number })))
    })).filter(target => target.items.length > 0);
}

let guildPreludeWindow = null;

function showGuildPreludeWindow(player, number, kind) {
    guildPreludeWindow = { number: number, kind: kind, steal: {}, rival: null, item: null, resource: null };
    if (kind == "silver") { guildPreludeWindow.rival = getSilverTargets(player)[0].rival.number; }
    renderGuildPreludeWindow();
}

function renderGuildPreludeWindow() {
    const player = getTurnPlayer();
    const state = guildPreludeWindow;
    const card = getCourtCard(state.number);
    const choice = (onclick, text, sub, chosen) => "<button type=\"button\" class=\"btn " + (chosen ? "btn-secondary" : "btn-outline-secondary") + " text-start\" onclick=\"" + onclick + "\">" + text + (sub ? "<small class=\"d-block opacity-75\">" + sub + "</small>" : "") + "</button>";
    const row = (label, value, field) => "<div class=\"d-flex align-items-center justify-content-between py-1 border-bottom\"><span>" + label + "</span>" + getMoveStepper(value, "stepGuildPrelude('" + field + "', -1)", "stepGuildPrelude('" + field + "', 1)") + "</div>";
    const how = { fence: "once a turn, keeping the card", liaison: "attaching the card", prodigal: "placing the card" };
    let html = "<div class=\"small text-secondary mb-2\">" + card.name + " &middot; your prelude, " + (how[state.kind] || "discarding the card") + "</div>";
    let ready = true, label = "";
    const next = getNextAmbitionMarker() || [0, 0];
    const marker = "<b>" + next[0] + "</b> for 1st, <b>" + next[1] + "</b> for 2nd";
    if (state.kind == "regent") {
        // H1: any ambition, as the Declare window lists them
        html += "<p class=\"mb-2\">Declare any ambition. It takes the next marker: " + marker + ".</p><div class=\"d-grid gap-2\">"
            + getDeclarableAmbitions().map(ambition => choice("chooseGuildPrelude('ambition', '" + ambition + "')", (getGameIcon(ambition) != "" ? getGameIcon(ambition) + " " : "") + "<b>" + capitalise(ambition) + "</b>",
                ambitionConditions[ambition] != null ? capitalise(ambitionConditions[ambition]) : "", state.ambition == ambition)).join("") + "</div>";
        ready = state.ambition != null;
        label = ready ? "Declare " + capitalise(state.ambition) : "Choose an ambition";
    } else if (state.kind == "liaison") {
        // H2: the Court card with no agents it goes on
        const ambition = preludeLiaisons[state.number];
        const entries = getLiaisonEntries();
        html += "<p class=\"mb-2\">Attach it to a Court card with no agents, and declare " + (getGameIcon(ambition) != "" ? getGameIcon(ambition) + " " : "") + "<b>" + capitalise(ambition) + "</b> (the next marker: " + marker + "). Whoever secures that card takes the Liaisons too.</p>"
            + "<div class=\"turnlabel\">Court cards with no agents</div><div class=\"d-grid gap-2\">"
            + entries.map(entry => { const court = getCourtCard(entry.number); return choice("chooseGuildPrelude('entry', " + entry.number + ")", court.name, court.type == "vox" ? "Vox" : court.type == "lore" ? "Lore" : preludeResourceNames[court.resource] + " Guild card", state.entry == entry.number); }).join("") + "</div>";
        ready = state.entry != null && entries.some(entry => entry.number == state.entry);
        label = ready ? "Attach to " + getCourtCard(state.entry).name + " and declare " + capitalise(ambition) : "Choose a Court card";
    } else if (state.kind == "prodigal") {
        // H3: the played Faithful card, and the card from your hand to discard
        const targets = getProdigalTargets();
        const discards = getProdigalDiscards(player);
        const by = played => played.playedByPlayerNumber == player.number ? "you" : getPlayerTag(getPlayer(played.playedByPlayerNumber));
        html += "<p class=\"mb-2\">Discard 1 non-Event action card to place this next to a played Faithful card. When the turn ends, the app draws that Faithful card into your hand and gives this card back.</p>"
            + "<div class=\"turnlabel\">Played Faithful cards</div><div class=\"d-grid gap-2 mb-2\">"
            + targets.map((played, index) => choice("chooseGuildPrelude('target', " + index + ")", "<b>Faithful " + played.number + "</b>",
                (played.cardAction == "COPY" || played.cardAction == "CLAIM" ? "Played face down by " : "Played by ") + by(played) + " this turn", state.target == index)).join("") + "</div>"
            + "<div class=\"turnlabel\">Discard from your hand</div><div class=\"d-flex flex-wrap gap-2 mb-2\">"
            + discards.map((held, index) => choice("chooseGuildPrelude('discard', " + index + ")", getCardFullName(held).replace(/([A-Za-z])(\d)/, "$1 $2"), "", state.discard == index)).join("") + "</div>";
        const target = state.target != null ? targets[state.target] : null;
        const discard = state.discard != null ? discards[state.discard] : null;
        ready = target != null && discard != null;
        label = ready ? "Discard " + getCardFullName(discard).replace(/([A-Za-z])(\d)/, "$1 $2") + ", place it by Faithful " + target.number : "Choose the cards";
    } else if (state.kind == "interest") {
        const resource = getCourtCard(state.number).resource;
        const name = preludeResourceNames[resource];
        const slots = getEmptySlots(player), supply = Math.min(getResourceSupply(resource), slots);
        const stealing = Object.values(state.steal).reduce((total, count) => total + count, 0);
        html += "<p class=\"mb-2\">Gain " + name + " up to your <b>" + slots + " empty resource slot" + (slots == 1 ? "" : "s") + "</b>." + (supply < slots ? " The supply has only <b>" + supply + "</b>, so steal the rest:" : "") + "</p>"
            + "<div class=\"turnlabel\">From the supply</div><div class=\"py-1 border-bottom\">" + getGameIcon(resource) + " " + supply + " " + name + "</div>";
        if (supply < slots) {
            const rivals = getStealableRivals(player, resource);
            html += "<div class=\"turnlabel mt-2\">Steal up to " + (slots - supply) + " more from</div>"
                + (rivals.length > 0 ? rivals.map(rival => row(getPlayerTag(rival) + " <small class=\"text-secondary\">has " + rival[resource + "Value"] + "</small>", state.steal[rival.number] || 0, "steal:" + rival.number)).join("")
                    : "<div class=\"small text-secondary\">No Rival has " + name + " you can steal.</div>");
        }
        label = "Gain " + (supply + stealing) + " " + name;
        ready = supply + stealing > 0;
    } else if (state.kind == "cartel") {
        const resource = card.holdsSupply;
        html += "<p class=\"mb-2\">Steal 1 " + preludeResourceNames[resource] + " from:</p><div class=\"d-grid gap-2\">"
            + getStealableRivals(player, resource).map(rival => choice("chooseGuildPrelude('rival', " + rival.number + ")", getPlayerTag(rival), "Has " + rival[resource + "Value"] + " " + preludeResourceNames[resource], state.rival == rival.number)).join("") + "</div>";
        ready = state.rival != null;
        label = ready ? "Steal from Player " + state.rival : "Choose a Rival";
    } else if (state.kind == "silver") {
        const targets = getSilverTargets(player);
        const target = targets.find(item => item.rival.number == state.rival);
        html += "<p class=\"mb-2\">Steal a Guild card or a resource from:</p><div class=\"d-flex flex-wrap gap-2 mb-2\">"
            + targets.map(item => choice("chooseGuildPrelude('rival', " + item.rival.number + ")", getPlayerTag(item.rival), isStealProtected(item.rival) ? "Sworn Guardians: only that card" : "", state.rival == item.rival.number)).join("") + "</div>";
        if (target != null) {
            html += "<div class=\"turnlabel\">Player " + target.rival.number + "'s</div><div class=\"d-grid gap-2\">"
                + target.items.map((item, index) => item.resource != null
                    ? choice("chooseGuildPrelude('item', " + index + ")", getGameIcon(item.resource) + " 1 " + preludeResourceNames[item.resource], "They have " + target.rival[item.resource + "Value"], state.item == index)
                    : choice("chooseGuildPrelude('item', " + index + ")", "<b>" + getCourtCard(item.guild).name + "</b>", item.guild == 22 ? "Guild card: stolen, it's buried" : "Guild card", state.item == index)).join("") + "</div>";
        }
        const item = target != null && state.item != null ? target.items[state.item] : null;
        ready = item != null;
        label = item == null ? "Choose what to steal" : "Steal " + (item.resource != null ? "1 " + preludeResourceNames[item.resource] : getCourtCard(item.guild).name);
    } else {
        // Relic Fence
        html += "<p class=\"mb-2\">Discard 1 resource to gain 1 Relic:</p><div class=\"d-grid gap-2\">"
            + preludeResources.filter(resource => resource != "relics" && player[resource + "Value"] > 0).map(resource => choice("chooseGuildPrelude('resource', '" + resource + "')", getGameIcon(resource) + " " + preludeResourceNames[resource], "You have " + player[resource + "Value"], state.resource == resource)).join("") + "</div>";
        ready = state.resource != null;
        label = ready ? "Swap 1 " + preludeResourceNames[state.resource] + " for 1 Relic" : "Choose a resource";
    }
    html += "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"guildPreludeConfirm\" onclick=\"confirmGuildPrelude()\"" + (ready ? "" : " disabled") + ">" + label + "</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>";
    showLeaderWindow(player, card.name, tagPlayerNames(html));
}

function stepGuildPrelude(field, change) {
    const player = getTurnPlayer();
    const state = guildPreludeWindow;
    const number = Number(field.split(":")[1]);
    const resource = getCourtCard(state.number).resource;
    const room = getEmptySlots(player) - Math.min(getResourceSupply(resource), getEmptySlots(player));
    const total = Object.values(state.steal).reduce((sum, count) => sum + count, 0);
    if (change > 0 && total >= room) { return; }
    state.steal[number] = Math.min(Math.max((state.steal[number] || 0) + change, 0), getPlayer(number)[resource + "Value"]);
    renderGuildPreludeWindow();
}

function chooseGuildPrelude(field, value) {
    guildPreludeWindow[field] = value;
    if (field == "rival") { guildPreludeWindow.item = null; }
    renderGuildPreludeWindow();
}

function confirmGuildPrelude() {
    const player = getTurnPlayer();
    const state = guildPreludeWindow;
    if (state == null) { return; }
    const add = (who, resource, change) => setPlayerResource(who, resource, Math.max(who[resource + "Value"] + change, 0));
    const spent = { guild: state.number, gains: {}, costs: {}, stolen: [] };
    if (state.kind == "regent") {
        if (state.ambition == null || !canPreludeDeclare(player)) { return; }
        spent.declared = { ambition: state.ambition, marker: declarePreludeAmbition(player, state.ambition) };
    } else if (state.kind == "liaison") {
        const entry = getLiaisonEntries().find(item => item.number == state.entry);
        if (entry == null || !canPreludeDeclare(player)) { return; }
        entry.attached = (entry.attached || []).concat(state.number);
        spent.attached = entry.number;
        const ambition = preludeLiaisons[state.number];
        spent.declared = { ambition: ambition, marker: declarePreludeAmbition(player, ambition) };
    } else if (state.kind == "prodigal") {
        const target = getProdigalTargets()[state.target];
        const discard = getProdigalDiscards(player)[state.discard];
        if (target == null || discard == null) { return; }
        spent.discarded = getCardFullName(discard);
        discardFromHand(player, spent.discarded);
        // Kept until the turn ends, then it comes back with the Faithful card (drawUnionCards)
        spent.kept = true;
        spent.union = { guild: state.number, card: getCardFullName(target), returns: true };
        player.unionDraws = (player.unionDraws || []).concat(spent.union);
    } else if (state.kind == "interest") {
        const resource = getCourtCard(state.number).resource;
        const supply = Math.min(getResourceSupply(resource), getEmptySlots(player));
        let gained = supply;
        Object.entries(state.steal).forEach(([number, count]) => {
            if (count == 0) { return; }
            add(getPlayer(Number(number)), resource, -count);
            spent.stolen.push({ from: Number(number), resource: resource, count: count });
            gained += count;
        });
        runCampaignHook("storeStolen", player, resource, gained - supply);
        add(player, resource, gained);
        spent.gains[resource] = gained;
    } else if (state.kind == "cartel") {
        const resource = getCourtCard(state.number).holdsSupply;
        const rival = getPlayer(state.rival);
        add(rival, resource, -1);
        runCampaignHook("storeStolen", player, resource, 1);
        add(player, resource, 1);
        spent.gains[resource] = 1;
        spent.stolen.push({ from: rival.number, resource: resource, count: 1 });
    } else if (state.kind == "silver") {
        const target = getSilverTargets(player).find(item => item.rival.number == state.rival);
        const item = target.items[state.item];
        if (item.resource != null) {
            add(target.rival, item.resource, -1);
            runCampaignHook("storeStolen", player, item.resource, 1);
            add(player, item.resource, 1);
            spent.gains[item.resource] = 1;
            spent.stolen.push({ from: target.rival.number, resource: item.resource, count: 1 });
        } else {
            target.rival.guildCards = target.rival.guildCards.filter(held => held != item.guild);
            // Sworn Guardians is buried when stolen
            if (item.guild != 22) { player.guildCards = player.guildCards.concat(item.guild); }
            spent.stolen.push({ from: target.rival.number, guild: item.guild });
            showGuildCardsRow(target.rival);
        }
    } else {
        add(player, state.resource, -1);
        add(player, "relics", 1);
        spent.costs[state.resource] = 1;
        spent.gains.relics = 1;
        spent.kept = true;
    }
    // The card itself: discarded, except Relic Fence
    if (!spent.kept) { player.guildCards = player.guildCards.filter(held => held != state.number); }
    showGuildCardsRow(player);
    player.preludeSpent = getPreludeSpent(player).concat(spent);
    // (A Liaison is attached, not discarded)
    runCampaignHook("guildPreludeUsed", player, state.number, !spent.kept && spent.attached == null);
    const gained = Object.keys(spent.gains).filter(resource => preludeResources.includes(resource));
    if (gained.length > 0) { showSlotAdvice(player, gained); }
    SaveAllSettings();
    guildPreludeWindow = null;
    closeLeaderWindow();
}

function undoPrelude(index) {
    // Put back what was spent or used (not seizing the initiative)
    const player = getTurnPlayer();
    if (player == null) { return; }
    const spent = getPreludeSpent(player)[index];
    if (spent == null || spent.seize) { return; }

    if (spent.resource != null) {
        // What it was paid with comes back (a Loyal card, #237)
        const paid = spent.paidWith || spent.resource;
        setPlayerResource(player, paid, player[paid + "Value"] + 1, true);
        runCampaignHook("preludeSpent", player, paid, -1);
    } else if (spent.lore != null) {
        undoHumanLoreSpent(player, spent);
    } else {
        if (!spent.kept && !player.guildCards.includes(spent.guild)) { player.guildCards = player.guildCards.concat(spent.guild); }
        (spent.stolen || []).filter(item => item.resource != null).forEach(item => runCampaignHook("storeStolen", player, item.resource, -item.count));
        Object.entries(spent.gains || {}).forEach(([resource, amount]) => setPlayerResource(player, resource, player[resource + "Value"] - amount));
        if (spent.union != null) { player.unionDraws = (player.unionDraws || []).filter(draw => draw.guild != spent.union.guild); }
        // Lesser Regent or a Liaison: its marker back to Available; a Liaison off the Court card
        if (spent.declared != null) { returnAmbitionMarker(spent.declared.ambition, spent.declared.marker); }
        if (spent.attached != null) { const entry = courtMarket.find(item => item.number == spent.attached); if (entry != null) { entry.attached = (entry.attached || []).filter(number => number != spent.guild); } }
        // The Prodigal One: the card it discarded back into the hand
        if (spent.discarded != null) {
            const card = (player.cards || []).find(held => getCardFullName(held) == spent.discarded && held.played);
            // (After a reload the pile holds copies, so by name)
            const at = discardPile.map(getCardFullName).lastIndexOf(spent.discarded);
            if (card != null) { card.played = false; }
            if (at >= 0) { discardPile.splice(at, 1); }
        }
        // What it cost, and what was stolen, go back (guild prelude windows)
        Object.entries(spent.costs || {}).forEach(([resource, amount]) => setPlayerResource(player, resource, player[resource + "Value"] + amount, true));
        (spent.stolen || []).forEach(item => {
            const rival = getPlayer(item.from);
            if (rival == null) { return; }
            if (item.resource != null) { setPlayerResource(rival, item.resource, rival[item.resource + "Value"] + item.count, true); }
            if (item.guild != null) {
                player.guildCards = player.guildCards.filter(held => held != item.guild);
                if (!rival.guildCards.includes(item.guild)) { rival.guildCards = rival.guildCards.concat(item.guild); }
                showGuildCardsRow(rival);
            }
        });
        // Ships it placed come off the board (#233)
        // Imperial ones too (Rogue Admirals, #297)
        (spent.placed || []).forEach(place => {
            if (place.imperial) { const there = getImperial(place.system); setImperial(place.system, there.fresh - Math.min(place.count, there.fresh), there.damaged); return; }
            removeShips(place.system, player.number, Math.min(place.count, getShips(place.system, player.number).fresh));
        });
        if (spent.placed != null) { syncPanelFromBoard(player); }
        showGuildCardsRow(player);
        // A campaign objective that advanced for it goes back (campaignhooks.js, #304)
        runCampaignHook("guildPreludeUndone", player, spent.guild);
    }
    player.preludeSpent = getPreludeSpent(player).filter((other, at) => at != index);
    SaveAllSettings();
    renderTurn(player);
}

function drawUnionCards() {
    // The turn has ended: each Union card placed this turn draws its card into its holder's
    // hand, then is discarded
    players.forEach(player => {
        (player.unionDraws || []).forEach(draw => {
            const card = discardPile.find(played => getCardFullName(played) == draw.card);
            if (card != null) {
                drawCardIntoHand(player, card);
                // (A campaign's Faithful card stays in the action deck, as one taken with Teach)
                if (isFaithfulCard(card) && typeof addFaithfulToDeck == "function") { addFaithfulToDeck(card.number); }
                showMessageToast("Player " + player.number, "Draws " + draw.card + " (" + getCourtCard(draw.guild).name + ")" + (draw.returns ? " and takes " + getCourtCard(draw.guild).name + " back" : ""));
            }
            // The Prodigal One and The Young Light come back; a Union card is discarded
            if (draw.returns) { return; }
            player.guildCards = player.guildCards.filter(number => number != draw.guild);
            showGuildCardsRow(player);
        });
        player.unionDraws = [];
    });
}