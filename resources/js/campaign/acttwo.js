// Blighted Reach campaign (#284): the "A" Fates' Act II rules the app carries out, for bots and human
// players alike. The Partisan: Show Your Leadership counted as cards are played, People's Hero when it
// declares (with Burnish Your Image). The Admiral: Crush the Empire's Foes and Dominate Rival Regents
// counted from battles and captures, and Command Chaos (its Court card) secured and in a Crisis.
// Partisan Seizing for everyone is in fatebots.js (followsPartisanSeizing).
// Loaded before courtdeck.js, so Command Chaos is done here rather than left to the table.
// The end of the file: the "A" and "B" Fates' Act III Laws and Lore the app carries out (Guild
// Loyalty, Guild Supremacy, Martial Law, Blight Hunger, Empathy for All, Rebuke of the Empaths).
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
    return courtMarket.filter(entry => entry.number != commandChaosNumber && !isMarketCardClosed(entry) && !isCardBlockedFor(entry, player));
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

// Act III: the "A" and "B" Fates' Laws and Lore. Each is in play while its Fate is

function isActThreeFateInPlay(fate) {
    return typeof campaign != "undefined" && campaign != null && campaign.act == 3 && players.some(player => !player.isNeutral && hasFate(player, fate));
}

// Guild Loyalty (the Advocate's Lore): when it Provokes Outrage, it doesn't discard Guild cards (slots.js)
function keepsGuildCardsOnOutrage(player) {
    return typeof campaign != "undefined" && campaign != null && campaign.act == 3 && hasFate(player, 4);
}

// Guild Supremacy (the Advocate's Law): when scoring, Guild cards count twice, for everyone
// (campaign.js's ambitionExtra adds them once more)
function isGuildSupremacy() {
    return isActThreeFateInPlay(4);
}

// Martial Law (the Admiral's Law): Regents other than the Admiral, without Imperial Officers or Rogue
// Admirals, can't command the Imperial Fleet, the First Regent among them doesn't control the
// Empire's systems for ambitions, objectives and events, and the Empire's gates end their Catapult
// moves (board.js canCommandEmpire, isCatapultStop; fateboard.js getChapterController)
const rogueAdmiralsNumber = 318;

function isUnderMartialLaw(playerNumber) {
    if (!isActThreeFateInPlay(7)) { return false; }
    const player = getPlayer(playerNumber);
    if (player == null || player.isNeutral || campaign.players[player.number] == null || !isRegent(player) || hasFate(player, 7)) { return false; }
    return !(player.guildCards || []).some(number => number == 201 || number == rogueAdmiralsNumber);
}

// Blight Hunger (the Blight Speaker's Lore): pieces a Blight Crisis destroys, even its own, go on it.
// Its grand ambition counts them (fateboard.js boardGrandCounts); after scoring they return
// (laterfates.js resetChapterCounts). Returns the line for the Crises window, or null
function feedBlightHunger(systems) {
    if (!isActThreeFateInPlay(13)) { return null; }
    const destroyed = systems.reduce((total, item) => total + (item.changes || []).reduce((sum, change) => sum + (change.destroyDamaged || 0) + (change.destroyFresh || 0), 0), 0);
    campaign.blightHunger = (campaign.blightHunger || 0) + destroyed;
    const speaker = players.find(player => hasFate(player, 13));
    return (destroyed > 0 ? "The app put the " + destroyed + " piece" + (destroyed == 1 ? "" : "s") + " the Blight destroyed on " : "The Blight destroyed nothing to put on ")
        + "Player " + speaker.number + "'s Blight Hunger: " + campaign.blightHunger + " this chapter. Do the same on the table.";
}

// Empathy for All (the Pacifist's Law): a player who harms anything at a planet matching a resource
// they have Provokes Outrage of that type. In battle, after the hits and before the raid (battle.js).
// Whoever harmed the other side, as with Feudal Law (fiefs.js). Returns the lines for the results
function applyEmpathyForAll() {
    if (!isActThreeFateInPlay(14)) { return []; }
    const id = battle.boardSystem, start = battle.start;
    if (id == null || start == null || !isPlanet(id)) { return []; }
    const resource = getPlanetResource(id);
    if (resource == null) { return []; }
    const changed = field => (battle[field] || 0) != (start[field] || 0);
    const defenderHarmed = ["fresh", "damaged", "freshBuildings", "damagedBuildings", "impDefFresh", "impDefDamaged"].some(changed);
    const attackerHarmed = ["ships", "attackerDamaged", "impAttFresh", "impAttDamaged"].some(changed);
    const lines = [];
    [[battle.attacker, defenderHarmed], [battle.defender, attackerHarmed]].forEach(([player, harmed]) => {
        if (!harmed || player == null || typeof player.number != "number" || player.isNeutral || !(player[resource + "Value"] > 0)) { return; }
        provokeOutrage(player, resource, { card: "Empathy for All" });
        lines.push("Empathy for All: Player " + player.number + " harmed pieces at a " + preludeResourceNames[resource] + " planet while holding " + preludeResourceNames[resource] + ", and Provokes " + preludeResourceNames[resource] + " Outrage.");
    });
    return lines;
}

// Rebuke of the Empaths (Edict 60, the Pacifist): with Empath declared, each player discards the
// resources matching their Outrage, and each player with no Psionic Outrage gains 1 Psionic. Not
// Guild cards, or resources frozen on cards (Captives, Merchant League): only the panel's resources
// Guilds Decry Terror (Edict 75, the Partisan's Act II completed): "If Diplomatic Fiasco is not in the
// Court, search the Court deck for it, attach it to the Imperial Council card, and flip the Imperial
// Council to its In Session side." Not in the Court deck either: nothing happens (the user, 2026-12-21)
const guildsDecryNumber = 75;
const fiascoNumber = 103;

function isFiascoInCourtDeck() {
    // Copies not held or in the Court, less those the app saw discarded (courtdeck.js)
    const seen = getCourtDeck().seen.filter(item => Number(item.number) == fiascoNumber).length;
    return getDeckOutOfPlay(fiascoNumber) - seen > 0;
}

registerCampaignHook("attachedValue", (player, number) => {
    // A bot weighing the Council with Diplomatic Fiasco attached: its When Secured, as when it's in the Court
    // (market.js getMarketCardValue): nothing while no Rival would discard
    if (number != fiascoNumber) { return undefined; }
    const card = getCourtCard(fiascoNumber);
    return card != null && isVoxUsable(player, card) ? marketValues.vox[fiascoNumber] : 0;
});

function showGuildsDecryTerror() {
    const result = getEdictResult(guildsDecryNumber, () => {
        if (isInCourt(fiascoNumber)) { return { inCourt: true }; }
        const council = getCouncilEntry();
        if (council == null || !isFiascoInCourtDeck()) { return { found: false }; }
        const decided = isCouncilDecided();
        council.attached = (council.attached || []).concat(fiascoNumber);
        setCouncilInSession();
        return { found: true, decided: decided };
    });
    const intro = "<div class=\"policy\">If Diplomatic Fiasco isn't in the Court: attach it from the Court deck to the Imperial Council, and flip the Council to In Session.</div>"
        + "<p class=\"mt-2 mb-0\">" + (result.inCourt ? "Diplomatic Fiasco is in the Court: nothing happens." : result.found ? "Diplomatic Fiasco is in the Court deck." : "Diplomatic Fiasco isn't in the Court deck: nothing happens.") + "</p>";
    const lines = !result.found ? [] : [getStepLine("<i class=\"bi bi-paperclip\"></i>", "<b>Search the Court deck for Diplomatic Fiasco</b> and attach it to the Imperial Council (shuffle the deck)")]
        .concat(result.decided ? [getStepLine("<i class=\"bi bi-arrow-repeat\"></i>", "<b>Flip the Imperial Council to In Session</b>")] : []);
    showEdictSteps(guildsDecryNumber, "Guilds Decry Terror", intro, lines);
}

registerCampaignHook("takeAttached", (player, entry) => {
    // Whoever secures the Council with Diplomatic Fiasco attached secures it too: its When Secured
    // (Rivals resolve its Crisis), as for one secured on its own (market.js). Not a Guild card
    if (campaign == null || entry.number == fiascoNumber || !(entry.attached || []).includes(fiascoNumber)) { return undefined; }
    entry.attached = entry.attached.filter(number => number != fiascoNumber);
    const card = getCourtCard(fiascoNumber);
    queueLeaderWindow(() => {
        showVoxForPlayer(player, card);
        if (!player.isHuman) { bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show(); }
    });
    return undefined;
});

function showRebukeOfTheEmpaths() {
    const name = "Rebuke of the Empaths";
    if (!declaredAmbitions.includes("empath") && (roundEvent.edictResults || {})[60] == null) {
        showEdictSteps(60, name, "<p class=\"mb-0\">Empath isn't declared: nothing happens.</p>", []);
        return;
    }
    const result = getEdictResult(60, () => players.filter(player => !player.isNeutral).map(player => {
        const discarded = (player.outraged || []).filter(resource => getSpendable(player, resource) > 0).map(resource => {
            const count = getSpendable(player, resource);
            setPlayerResource(player, resource, player[resource + "Value"] - count);
            return { resource: resource, count: count };
        });
        const gains = !(player.outraged || []).includes("psionics");
        if (gains) { setPlayerResource(player, "psionics", (player.psionicsValue || 0) + 1); }
        return { number: player.number, discarded: discarded, gains: gains, returned: gains ? returnOverCapacity(player) : null };
    }));
    const lines = result.flatMap(item => {
        const tag = getPlayerTag(getPlayer(item.number));
        return item.discarded.map(lost => getStepLine(getGameIcon(lost.resource), tag + " <b>discards " + lost.count + " " + preludeResourceNames[lost.resource] + "</b> (their Outrage)"))
            .concat(item.gains ? [getStepLine(getGameIcon("psionics"), tag + " <b>gains 1 Psionic</b> (no Psionic Outrage)" + (item.returned != null ? ". " + item.returned : ""))] : []);
    });
    showEdictSteps(60, name, "<p class=\"mb-0\">Empath is declared: each player discards the resources matching their Outrage, and each player with no Psionic Outrage gains 1 Psionic.</p>", lines);
}
