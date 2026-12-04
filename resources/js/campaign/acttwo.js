// Blighted Reach campaign (#284): the "A" Fates' Act II rules the app carries out, for bots and human
// players alike. The Partisan: Show Your Leadership counted as cards are played, People's Hero when it
// declares (with Burnish Your Image). The Admiral: Crush the Empire's Foes and Dominate Rival Regents
// counted from battles and captures, and Command Chaos (its Court card) secured and in a Crisis.
// Partisan Seizing for everyone is in fatebots.js (followsPartisanSeizing).
// Loaded before courtdeck.js, so Command Chaos is done here rather than left to the table.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const commandChaosNumber = 343;

// The Partisan: Show Your Leadership, 1 for each action card played while it has the initiative

registerCampaignHook("cardPlayed", (player, card) => {
    if (campaign == null || campaign.act != 2 || !hasFate(player, 6) || !player.hasInitiative) { return undefined; }
    advanceObjective(player, 1, "Played a card with the initiative (Show Your Leadership)");
    return undefined;
});

// People's Hero (the Partisan's Lore in Act II): when it declares an ambition, it may clear 1 Outrage
// of a type it has more Guild cards of than each Rival. Burnish Your Image: then 1 for each Guild card

function getGuildCountOf(player, resource) {
    return getPlayerGuildCards(player).filter(card => card != null && card.resource == resource).length;
}

function getPeoplesHeroTypes(player) {
    return (player.outraged || []).filter(resource => players.every(other => other === player || other.isNeutral || getGuildCountOf(player, resource) > getGuildCountOf(other, resource)));
}

registerCampaignHook("ambitionDeclared", player => {
    if (campaign == null || campaign.act != 2 || !hasFate(player, 6)) { return undefined; }
    const types = getPeoplesHeroTypes(player);
    if (types.length == 0) { return undefined; }
    if (player.isHuman) { queueLeaderWindow(() => showPeoplesHero(player)); return undefined; }
    // A bot always clears one: the Outrage it needs gone most
    const best = types.slice().sort((a, b) => getOutrageNeed(player, b) - getOutrageNeed(player, a) || player[b + "Value"] - player[a + "Value"])[0];
    clearPeoplesHero(player, best);
    return undefined;
});

function showPeoplesHero(player) {
    const types = getPeoplesHeroTypes(player);
    // Nothing to clear by now: the next window follows by itself (leaderrules.js runLeaderWindows)
    if (types.length == 0) { return; }
    const cards = (player.guildCards || []).length;
    const buttons = types.map(resource => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"peoplesHero_" + resource + "\" onclick=\"clearPeoplesHero(getPlayer(" + player.number + "), '" + resource + "'); closeLeaderWindow()\">"
        + getGameIcon(resource) + " Clear " + preludeResourceNames[resource] + " Outrage<small class=\"d-block text-secondary\">You have more " + preludeResourceNames[resource] + " Guild cards than each Rival</small></button>").join("");
    showLeaderWindow(player, "People's Hero", "<p class=\"mb-2\">You declared an ambition: you may clear 1 Outrage of a type you have more Guild cards of than each Rival.</p>"
        + "<div class=\"empirenote mb-2\">Burnish Your Image: clearing it advances your objective " + cards + " (1 for each Guild card you have).</div>"
        + "<div class=\"d-grid gap-2\">" + buttons + "<button type=\"button\" class=\"btn btn-secondary\" onclick=\"closeLeaderWindow()\">Not now</button></div>");
}

function clearPeoplesHero(player, resource) {
    player.outraged = (player.outraged || []).filter(held => held != resource);
    showOutrageRow(player);
    showMessageToast("Player " + player.number + ": People's Hero", "Clears " + preludeResourceNames[resource] + " Outrage.");
    const cards = (player.guildCards || []).length;
    advanceObjective(player, cards, "Cleared " + preludeResourceNames[resource] + " Outrage with People's Hero, with " + cards + " Guild card" + (cards == 1 ? "" : "s") + " (Burnish Your Image)");
    SaveAllSettings();
}

// The Admiral, while a Regent. Crush the Empire's Foes: 2 for each Outlaw piece it takes as a Trophy
// in battle, attacking or defending. Dominate Rival Regents: 2 for each Rival Regent agent it captures

function isActTwoAdmiral(player) {
    return player != null && !player.isNeutral && campaign != null && campaign.act == 2 && campaign.players[player.number] != null && hasFate(player, 7) && isRegent(player);
}

function isOutlawPlayer(player) {
    return player != null && !player.isNeutral && player.campaignDefender == null && campaign.players[player.number] != null && !isRegent(player);
}

registerCampaignHook("afterBattle", losses => {
    if (campaign == null || campaign.act != 2) { return undefined; }
    const { attacker, defender } = battle;
    // Attacking an Outlaw: its ships and buildings destroyed. Defending against one: its ships
    const taken = isActTwoAdmiral(attacker) && isOutlawPlayer(defender) ? { admiral: attacker, count: losses.defenderShips + losses.defenderBuildings }
        : isActTwoAdmiral(defender) && isOutlawPlayer(attacker) ? { admiral: defender, count: losses.attackerShips } : null;
    if (taken == null || taken.count <= 0) { return undefined; }
    advanceObjective(taken.admiral, taken.count * 2, taken.count + " Outlaw piece" + (taken.count == 1 ? "" : "s") + " taken as Trophies in battle (Crush the Empire's Foes)");
    return undefined;
});

registerCampaignHook("agentsCaptured", (player, byRival) => {
    // { rival number: agents } captured by securing a card or Abduct (not Summit transfers)
    if (!isActTwoAdmiral(player)) { return undefined; }
    const count = Object.entries(byRival).filter(([number]) => { const rival = getPlayer(Number(number)); return rival != null && isRegent(rival); })
        .reduce((total, [, agents]) => total + agents, 0);
    if (count > 0) { advanceObjective(player, count * 2, count + " Rival Regent agent" + (count == 1 ? "" : "s") + " captured (Dominate Rival Regents)"); }
    return undefined;
});

// Command Chaos (the Admiral's Act II Court card). When Secured: influence once, may become a Regent,
// shuffle it into the Court deck. Crisis: Imperial Officers is attached to it, and the Rogue Admirals
// in the Court discard pile go back into the Court deck

function getChaosOpenCards(player) {
    // The other Court cards it could place an agent on
    if (hasNoAgents(player)) { return []; }
    return courtMarket.filter(entry => entry.number != commandChaosNumber && !isMarketCardClosed(entry));
}

function getChaosInfluenceCards(player) {
    // The one it wants most first
    return getChaosOpenCards(player).sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a));
}

function influenceOnce(player, number) {
    // Not one of its actions: the card's own Influence
    const entry = courtMarket.find(item => item.number == number);
    if (entry == null || hasNoAgents(player)) { return ""; }
    entry.agents[player.number] = getMarketAgents(entry, player) + 1;
    SaveAllSettings();
    return "Placed an agent on " + getCourtCard(number).name;
}

function becomeRegentByChaos(player) {
    applyTitle(player.number, "regent");
    return "Became a Regent";
}

function wantsRegentByChaos(player) {
    // An Outlaw bot becomes a Regent, unless its Fate needs it to be an Outlaw (the Founder in Act I)
    return !isRegent(player) && !(campaign.act == 1 && hasFate(player, 2));
}

registerCampaignHook("voxCard", (player, card, choose, close) => {
    if (card.number != commandChaosNumber) { return undefined; }
    const options = getChaosInfluenceCards(player);
    const shuffle = "Shuffle Command Chaos into the Court deck.";
    if (player.isHuman) {
        // Where to place the agent, then whether to become a Regent
        const regentStep = placed => {
            if (isRegent(player)) { finishVox(player, placed || "Command Chaos"); return; }
            choose("Become a Regent?", (placed ? placed + ". " : "") + "You're an Outlaw: Command Chaos lets you become a Regent.", [{ label: "Become a Regent", run: () => finishVox(player, [placed, becomeRegentByChaos(player)].filter(Boolean).join(". ")) }]);
        };
        if (options.length == 0) { regentStep(""); return true; }
        choose("Influence once: place an agent", (hasNoAgents(player) ? "You have no agents left. " : "") + shuffle, options.map(entry => ({ label: getCourtCard(entry.number).name, run: () => regentStep(influenceOnce(player, entry.number)) })));
        return true;
    }
    const pick = options[0];
    const regent = wantsRegentByChaos(player);
    const parts = [pick != null ? "Influence " + getCourtCard(pick.number).name : null, regent ? "become a Regent" : null].filter(Boolean);
    if (parts.length == 0) { choose("It does nothing more", (hasNoAgents(player) ? "It has no agents left. " : "") + shuffle, []); return true; }
    const headline = parts.join(", and ");
    choose(headline.charAt(0).toUpperCase() + headline.slice(1), (pick != null ? "The Court card it wants most. " : "") + (regent ? "It's an Outlaw, and a Regent can act with the Empire. " : "") + shuffle, [{ label: "Done", run: () => {
        const done = [pick != null ? influenceOnce(player, pick.number) : null, regent ? becomeRegentByChaos(player) : null].filter(Boolean);
        finishVox(player, done.join(". "));
    } }]);
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    if (card.number != commandChaosNumber) { return undefined; }
    // Not by the cards' values: that asks this again for Command Chaos in the market
    return getChaosOpenCards(player).length > 0 || wantsRegentByChaos(player);
});

function applyCommandChaosCrisis() {
    // Imperial Officers onto Command Chaos, from whoever holds it; the Rogue Admirals the app saw
    // discarded go back into the Court deck. Returns the line for the Crisis window
    const entry = courtMarket.find(item => item.number == commandChaosNumber);
    if (entry == null) { return null; }
    const holder = players.find(player => (player.guildCards || []).includes(201));
    const lines = [];
    if (holder != null) {
        holder.guildCards = holder.guildCards.filter(number => number != 201);
        entry.attached = (entry.attached || []).concat(201);
        showGuildCardsRow(holder);
        lines.push("Player " + holder.number + "'s Imperial Officers is attached to Command Chaos: whoever secures it takes it.");
    } else if (!(entry.attached || []).includes(201)) {
        lines.push("No one holds Imperial Officers.");
    }
    const deck = getCourtDeck();
    const rogue = deck.seen.filter(item => item.number == 318).length;
    deck.seen = deck.seen.filter(item => item.number != 318);
    lines.push("Shuffle " + (rogue > 0 ? "the Rogue Admirals (" + rogue + ")" : "any Rogue Admirals") + " from the Court discard pile into the Court deck.");
    SaveAllSettings();
    return lines.join(" ");
}
