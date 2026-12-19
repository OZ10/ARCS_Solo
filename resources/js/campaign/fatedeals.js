// Blighted Reach campaign: the Fate cards the app used to leave to the table (mock-ups J1-J5,
// 2026-12-11). Advocate's Demand (Edict 45, the Advocate), Sower of Division (the Partisan, Act III),
// the Call to Order's Forgive (Reconcile with the Outraged, the Pacifist, Act III) and Librarians (the
// Caretaker, Act II). The Summit's new Negotiation actions (Guild Negotiations, Knowledge Set Free,
// Reconcile with the Outraged) are in the deal builder (negotiation.js), using the helpers here.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Which of the new Negotiation actions are in play: each while its Fate is
function isGuildNegotiationsInPlay() {
    return campaign != null && campaign.act >= 2 && players.some(player => !player.isNeutral && hasFate(player, 4));
}

function isKnowledgeSetFreeInPlay() {
    return campaign != null && campaign.act >= 2 && players.some(player => !player.isNeutral && hasFate(player, 5));
}

function isReconcileInPlay() {
    return isActThreeFateInPlay(14);
}

function getAdvocate() {
    return players.find(player => !player.isNeutral && hasFate(player, 4)) || null;
}

function getFavorsHeld(holder, owner) {
    const favors = getCampaignPlayer(holder).favors = getCampaignPlayer(holder).favors || {};
    return favors[owner.number] || 0;
}

function addFavor(holder, owner, change = 1) {
    // holder takes (or gives back) one of owner's agents as a Favor
    const favors = getCampaignPlayer(holder).favors = getCampaignPlayer(holder).favors || {};
    favors[owner.number] = Math.max((favors[owner.number] || 0) + change, 0);
}

function hasAgentToGive(player) {
    const left = getAgentsLeft(player);
    return left == null || left > 0;
}

// What a Guild card is worth to a bot in a deal or a demand: its icon by need, what it does, and for
// the Advocate a suit it hasn't got (Connect with the Guilds, Consolidate Guild Supremacy)
function getGuildCardWorth(player, number, getting) {
    const card = getCourtCard(number);
    if (card == null) { return 0; }
    const need = card.resource == "weapons" ? (wantsToKeep(player, "weapons") ? 2 : 0) : getResourceNeed(player, card.resource);
    let value = 1 + dealValues.resource[getting ? "get" : "give"][need] + getCardAbilityValue(card) * 0.5;
    if (hasFate(player, 4) && campaign.act >= 2) {
        const suits = getPlayerGuildCards(player).filter(held => held.number != number).map(held => held.resource);
        if (!suits.includes(card.resource)) { value += 2; }
        value += 0.5;
    }
    return value;
}

// Advocate's Demand (Edict 45): "The Advocate may choose 1 Guild card held by a Rival, but its suit
// cannot match any Guild card held by the Advocate. That Rival must either give that Guild card to the
// Advocate and take 1 Favor from the Advocate, or give 1 Favor to the Advocate." Not stealing (Sworn
// Guardians doesn't prevent it); protected cards can be demanded. Scrapped if the Advocate isn't in play
const advocatesDemandNumber = 45;
let advocateDemand = null;

function getDemandOptions(advocate) {
    const suits = getPlayerGuildCards(advocate).map(card => card.resource);
    return players.filter(rival => rival !== advocate && !rival.isNeutral).flatMap(rival => getPlayerGuildCards(rival)
        .filter(card => card != null && card.type == "guild" && card.resource != null && !suits.includes(card.resource))
        .map(card => ({ rival: rival.number, number: card.number })));
}

function getBotDemand(advocate) {
    // The card of a new suit it wants most; of equal ones, from the Rival with the most Power
    return getDemandOptions(advocate).sort((a, b) => (getGuildCardWorth(advocate, b.number, true) - getGuildCardWorth(advocate, a.number, true))
        || (getPlayer(b.rival).powerValue - getPlayer(a.rival).powerValue))[0] || null;
}

function botGivesDemanded(rival, advocate, number) {
    // It gives the card when the card is worth less to it than a Favor's swing: a Favor of the
    // Advocate's gained, rather than one of its own given. With no agent to give, it must give the card
    if (!hasAgentToGive(rival)) { return true; }
    return getGuildCardWorth(rival, number, false) < getFavorWorth(rival, advocate) + dealValues.promise.give;
}

function showAdvocatesDemand() {
    const name = "Advocate's Demand";
    const advocate = getAdvocate();
    if (advocate == null) {
        campaign.edicts = (campaign.edicts || []).filter(number => number != advocatesDemandNumber);
        SaveAllSettings();
        nextFateEdict();
        return;
    }
    const result = (roundEvent.edictResults || {})[advocatesDemandNumber];
    if (result != null) { showDemandResult(result); return; }
    const options = getDemandOptions(advocate);
    if (options.length == 0) { finishDemand(null, null, null, "No Rival holds a Guild card of a suit Player " + advocate.number + " hasn't got."); return; }
    if (!advocate.isHuman) {
        const pick = getBotDemand(advocate);
        advocateDemand = { ...pick, why: "It has no " + preludeResourceNames[getCourtCard(pick.number).resource] + " Guild card, and wants this one most." };
        answerDemand();
        return;
    }
    if (advocateDemand == null || advocateDemand.rival == null || !options.some(option => option.number == advocateDemand.number)) { advocateDemand = { ...options[0] }; }
    const suits = [...new Set(getPlayerGuildCards(advocate).map(card => card.resource).filter(resource => resource != null))];
    const choice = option => {
        const card = getCourtCard(option.number);
        const chosen = option.number == advocateDemand.number && option.rival == advocateDemand.rival;
        return "<button type=\"button\" class=\"btn " + (chosen ? "btn-secondary" : "btn-outline-secondary") + " text-start\" onclick=\"pickDemand(" + option.rival + ", " + option.number + ")\">"
            + getGameIcon(card.resource) + " <b>" + card.name + "</b><small class=\"d-block opacity-75\">Player " + option.rival + "'s &middot; " + preludeResourceNames[card.resource] + " suit</small></button>";
    };
    const picked = getCourtCard(advocateDemand.number);
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + advocatesDemandNumber + " &middot; " + name + "</div>"
        + "<p class=\"mb-2\">You may demand 1 Guild card a Rival holds, of a suit you don't have. They either give it to you and take 1 Favor from you, or give you 1 Favor.</p>"
        + "<div class=\"small text-secondary mb-2\">Your suits: " + (suits.length == 0 ? "none" : suits.map(resource => getGameIcon(resource) + " " + preludeResourceNames[resource]).join(", ")) + ". Protected cards can be demanded too.</div>"
        + "<div class=\"d-grid gap-2\">" + options.map(choice).join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"answerDemand()\">Demand " + picked.name + " from Player " + advocateDemand.rival + "</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"skipDemand()\">Don't demand anything</button></div>", advocate, true);
}

function skipDemand() {
    finishDemand(null, null, null, "Player " + getAdvocate().number + " demanded nothing.");
}

function pickDemand(rival, number) {
    advocateDemand = { rival: rival, number: number };
    showAdvocatesDemand();
}

function answerDemand() {
    // The Rival's answer: a human player chooses, a bot weighs it
    const advocate = getAdvocate();
    const rival = getPlayer(advocateDemand.rival);
    const card = getCourtCard(advocateDemand.number);
    if (!rival.isHuman) {
        const gives = botGivesDemanded(rival, advocate, card.number);
        finishDemand(rival.number, card.number, gives, null, advocateDemand.why);
        return;
    }
    const canKeep = hasAgentToGive(rival);
    const intro = advocateDemand.why != null ? getPlayerTag(advocate) + " (bot, the Advocate) demands your <b>" + card.name + "</b>. " + advocateDemand.why + " Choose one:"
        : "Player " + advocate.number + " (the Advocate) demands your <b>" + card.name + "</b>. Choose one:";
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + advocatesDemandNumber + " &middot; Advocate's Demand</div>"
        + "<p class=\"mb-2\">" + intro + "</p>"
        + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"finishDemand(" + rival.number + ", " + card.number + ", true)\">Give it<small>and take 1 Favor from Player " + advocate.number + "</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\"" + (canKeep ? "" : " disabled") + " onclick=\"finishDemand(" + rival.number + ", " + card.number + ", false)\">Keep it<small>" + (canKeep ? "and give Player " + advocate.number + " 1 Favor" : "you have no agent to give") + "</small></button></div></div>"
        + "<p class=\"small text-secondary mt-2 mb-0\">This isn't stealing, so Sworn Guardians doesn't stop it.</p>", rival, true);
}

function finishDemand(rivalNumber, number, gives, none = null, why = null) {
    const result = getEdictResult(advocatesDemandNumber, () => {
        const advocate = getAdvocate();
        if (rivalNumber == null) { return { none: none }; }
        const rival = getPlayer(rivalNumber);
        const out = { advocate: advocate.number, rival: rivalNumber, number: number, gives: gives, why: why, favor: false };
        if (gives) {
            giveGuildCard(rival, advocate, number);
            // The Advocate's agent, if it has one left
            if (hasAgentToGive(advocate)) { addFavor(rival, advocate); out.favor = true; }
        } else {
            addFavor(advocate, rival);
            out.favor = true;
        }
        players.forEach(showCampaignPanel);
        return out;
    });
    advocateDemand = null;
    showDemandResult(result);
}

function showDemandResult(result) {
    const name = "Advocate's Demand";
    if (result.none != null) { showEdictSteps(advocatesDemandNumber, name, "<p class=\"mb-0\">" + result.none + "</p>", []); return; }
    const advocate = getPlayer(result.advocate), rival = getPlayer(result.rival);
    const card = getCourtCard(result.number);
    const intro = "<p class=\"mb-0\">" + getPlayerTag(advocate) + " demands " + getPlayerTag(rival) + "'s <b>" + card.name + "</b>." + (result.why != null ? " " + result.why : "")
        + " " + getPlayerTag(rival) + (result.gives ? " gives it." : " keeps it.") + "</p>";
    const lines = result.gives
        ? [getStepLine(getGameIcon(card.resource), getPlayerTag(rival) + " <b>gives " + card.name + "</b> to " + getPlayerTag(advocate)),
            result.favor ? getStepLine("<i class=\"bi bi-person-fill\"></i>", getPlayerTag(advocate) + " puts 1 agent on " + getPlayerTag(rival) + "'s Fate card (a Favor)")
                : getStepLine("<i class=\"bi bi-person\"></i>", getPlayerTag(advocate) + " has no agent left, so " + getPlayerTag(rival) + " takes no Favor")]
        : [getStepLine("<i class=\"bi bi-person-fill\"></i>", getPlayerTag(rival) + " puts 1 agent on " + getPlayerTag(advocate) + "'s Fate card (a Favor)")];
    showEdictSteps(advocatesDemandNumber, name, intro, lines, advocate);
}

// Sower of Division (the Partisan, Act III): "At the end of a round, when you get the initiative marker
// from Surpassing, you may place a Loyal agent on a Rival's empty Outrage slot (does not Provoke
// Outrage)." The agent counts as that Rival's Outrage; it's the Partisan's (market.js getAgentsLeft)

registerCampaignHook("initiativeGained", player => {
    if (!isActThreeFateInPlay(6)) { return undefined; }
    // A seize isn't a Surpass; whoever else gets it, the Partisan hasn't got it
    campaign.sowerPending = hasFate(player, 6) && !hasInitiativeBeenClaimedThisTurn ? player.number : null;
    return undefined;
});

let sowerThen = null;
let sowerPick = null;

function getSowerTargets(partisan) {
    // Each Rival's empty Outrage slots
    return players.filter(rival => rival !== partisan && !rival.isNeutral && campaign.players[rival.number] != null)
        .map(rival => ({ rival: rival, empty: preludeResources.filter(resource => !(rival.outraged || []).includes(resource)) }))
        .filter(target => target.empty.length > 0);
}

function getBotSowerPick(partisan) {
    // The Rival leading on Power, on the resource they need most for an ambition (then the one they hold most)
    const targets = getSowerTargets(partisan).sort((a, b) => b.rival.powerValue - a.rival.powerValue);
    if (targets.length == 0) { return null; }
    const rival = targets[0].rival;
    const score = resource => getResourceNeed(rival, resource) * 3 + Math.min(rival[resource + "Value"] || 0, 2);
    const resource = targets[0].empty.slice().sort((a, b) => score(b) - score(a))[0];
    return { rival: rival.number, resource: resource };
}

function askSowerOfDivision(then) {
    // At the end of the round, before scoring (endofround.js). true if a window follows, then runs after it
    const number = campaign != null ? campaign.sowerPending : null;
    if (number == null) { return false; }
    const partisan = getPlayer(number);
    if (partisan == null || !partisan.hasInitiative || !isActThreeFateInPlay(6) || !hasAgentToGive(partisan) || getSowerTargets(partisan).length == 0) {
        campaign.sowerPending = null;
        return false;
    }
    sowerThen = then;
    if (!partisan.isHuman) {
        const pick = getBotSowerPick(partisan);
        applySower(partisan, pick.rival, pick.resource);
        const rival = getPlayer(pick.rival);
        showCampaignWindow("Sower of Division", "<p class=\"mb-2\">" + getPlayerTag(partisan) + " (bot) took the initiative by Surpassing, so it places 1 of its agents on a Rival's empty Outrage slot. It counts as their Outrage, but they don't discard anything.</p>"
            + getTickStep(getStepLine(getGameIcon(pick.resource), getPlayerTag(partisan) + " <b>places 1 agent on " + getPlayerTag(rival) + "'s " + preludeResourceNames[pick.resource] + " Outrage slot</b>")
                + "<small class=\"d-block text-secondary\">" + (rival.isHuman ? "You lead" : "Player " + rival.number + " leads") + " its Rivals on Power" + (getResourceNeed(rival, pick.resource) > 0 ? ", and " + preludeResourceNames[pick.resource] + " counts for an ambition " + (rival.isHuman ? "you" : "they") + " could win" : "") + ".</small>")
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"endSower()\">Next</button>", partisan, true);
        return true;
    }
    sowerPick = null;
    showSowerChoice();
    return true;
}

function showSowerChoice() {
    const partisan = getPlayer(campaign.sowerPending);
    const targets = getSowerTargets(partisan);
    const slot = (rival, resource) => {
        const taken = (rival.outraged || []).includes(resource);
        const chosen = sowerPick != null && sowerPick.rival == rival.number && sowerPick.resource == resource;
        return "<button type=\"button\" class=\"btn btn-sm " + (chosen ? "btn-secondary" : "btn-outline-secondary") + "\"" + (taken ? " disabled" : "")
            + " onclick=\"pickSower(" + rival.number + ", '" + resource + "')\"" + (taken ? " title=\"Outraged\"" : "") + ">" + (taken ? "<i class=\"bi bi-exclamation-octagon-fill\"></i>" : getGameIcon(resource)) + "</button>";
    };
    const row = rival => "<div class=\"d-flex align-items-center gap-2 py-1 border-bottom\"><span class=\"me-auto\">" + getPlayerTag(rival) + "</span>" + preludeResources.map(resource => slot(rival, resource)).join("") + "</div>";
    const place = sowerPick != null
        ? "<button type=\"button\" class=\"btn btn-primary w-100 mt-3\" onclick=\"placeSower()\">Place an agent on Player " + sowerPick.rival + "'s " + preludeResourceNames[sowerPick.resource] + " slot</button>"
        : "<button type=\"button\" class=\"btn btn-primary w-100 mt-3\" disabled>Choose a Rival's empty slot</button>";
    showCampaignWindow("Sower of Division", "<p class=\"mb-2\">You took the initiative by Surpassing. You may place 1 of your agents on a Rival's empty Outrage slot. It counts as their Outrage, but they don't discard anything (it doesn't Provoke Outrage).</p>"
        + "<div class=\"small text-secondary mb-1\"><i class=\"bi bi-exclamation-octagon-fill\"></i> Already Outraged.</div>"
        + targets.map(target => row(target.rival)).join("") + place
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"endSower()\">Don't</button>", partisan, true);
}

function pickSower(rival, resource) {
    sowerPick = { rival: rival, resource: resource };
    showSowerChoice();
}

function placeSower() {
    const partisan = getPlayer(campaign.sowerPending);
    applySower(partisan, sowerPick.rival, sowerPick.resource);
    showMessageToast("Sower of Division", "Place 1 of your agents on Player " + sowerPick.rival + "'s " + preludeResourceNames[sowerPick.resource] + " Outrage slot.");
    endSower();
}

function applySower(partisan, rivalNumber, resource) {
    const rival = getPlayer(rivalNumber);
    rival.outraged = (rival.outraged || []).concat(resource);
    rival.outrageAgents = { ...(rival.outrageAgents || {}), [resource]: partisan.number };
    showOutrageRow(rival);
    players.forEach(showCampaignPanel);
    SaveAllSettings();
}

function endSower() {
    campaign.sowerPending = null;
    sowerPick = null;
    SaveAllSettings();
    const then = sowerThen;
    sowerThen = null;
    closeCampaignWindow();
    whenWindowsClosed(() => setTimeout(then, 0));
}

function clearOutrage(player, resource) {
    // An Outrage slot emptied: its agent back (whoever's it is). Returns whose agent it was
    const owner = (player.outrageAgents || {})[resource];
    player.outraged = (player.outraged || []).filter(held => held != resource);
    if (player.outrageAgents != null) { delete player.outrageAgents[resource]; }
    showOutrageRow(player);
    return owner != null ? getPlayer(owner) : player;
}

// Reconcile with the Outraged (the Pacifist, Act III): "Forgive: Take a Rival's Outrage as a Favor.
// In the Call to Order, the player who called the Summit may Forgive a Rival without their consent by
// giving a Psionic to that Rival. The Rival must be able to hold the Psionic. The caller may return
// this Favor now. If the Psionic Monopoly is in play, the holder must consent to give the Psionic."

function applyForgive(forgiver, rival, resource) {
    // The agent on the Rival's Outrage slot goes onto the forgiver's Fate card: a Favor of its owner
    const owner = clearOutrage(rival, resource);
    if (owner !== forgiver) { addFavor(forgiver, owner); }
    return owner;
}

function getForgiveTargets(caller) {
    // Rivals with Outrage who could hold a Psionic
    if (!isReconcileInPlay() || !(caller.psionicsValue > 0) || caller.isNeutral) { return []; }
    return players.filter(rival => rival !== caller && !rival.isNeutral && campaign.players[rival.number] != null && (rival.outraged || []).length > 0
        && getEmptySlots(rival) > 0 && !needsMonopolyConsent("psionics", caller, rival))
        .flatMap(rival => rival.outraged.map(resource => ({ rival: rival.number, resource: resource })));
}

let forgivePick = null;

function showCallToOrderForgive(rival = null) {
    const caller = roundEvent.player;
    const targets = getForgiveTargets(caller);
    if (targets.length == 0) { showSummit(); return; }
    // From that Rival's choice in the Call to Order (#319)
    if (rival != null && targets.some(target => target.rival == rival) && (forgivePick == null || forgivePick.rival != rival)) { forgivePick = targets.find(target => target.rival == rival); }
    if (forgivePick == null || !targets.some(target => target.rival == forgivePick.rival && target.resource == forgivePick.resource)) { forgivePick = targets[0]; }
    const choice = target => {
        const chosen = target.rival == forgivePick.rival && target.resource == forgivePick.resource;
        return "<button type=\"button\" class=\"btn " + (chosen ? "btn-secondary" : "btn-outline-secondary") + " text-start\" onclick=\"forgivePick = { rival: " + target.rival + ", resource: '" + target.resource + "' }; showCallToOrderForgive()\">"
            + "Player " + target.rival + " &middot; " + getGameIcon(target.resource) + " " + preludeResourceNames[target.resource] + " Outrage<small class=\"d-block opacity-75\">They have room for the Psionic</small></button>";
    };
    setCampaignWindow("Summit: Player " + caller.number + " calls it to order", "<div class=\"turnsection\"><div class=\"turnlabel\">Call to Order &middot; Reconcile with the Outraged</div>"
        + "<p class=\"mb-2\">You called the Summit, so you may Forgive a Rival without their consent: give them 1 Psionic, and take one of their Outrage as a Favor (their Outrage is cleared).</p>"
        + "<div class=\"d-grid gap-2\">" + targets.map(choice).join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"forgiveInCallToOrder()\">Forgive Player " + forgivePick.rival + ": give 1 Psionic, take the " + preludeResourceNames[forgivePick.resource] + " Outrage</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"forgivePick = null; showSummit()\">Don't</button></div>", caller);
}

function forgiveRival(caller, rival, resource) {
    // The Psionic to the Rival, their Outrage as the caller's Favor. Returns whose agent it was
    adjustCounter(caller, "psionics", -1);
    adjustCounter(rival, "psionics", 1);
    const owner = applyForgive(caller, rival, resource);
    returnOverCapacity(rival);
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    return owner;
}

function forgiveInCallToOrder() {
    const caller = roundEvent.player;
    const rival = getPlayer(forgivePick.rival);
    const resource = forgivePick.resource;
    const owner = forgiveRival(caller, rival, resource);
    forgivePick = null;
    roundEvent.forgiven = { owner: owner.number, rival: rival.number, resource: resource, returned: false };
    showForgiveDone();
}

function showForgiveDone() {
    const caller = roundEvent.player;
    const done = roundEvent.forgiven;
    const rival = getPlayer(done.rival), owner = getPlayer(done.owner);
    const lines = [getStepLine(getGameIcon("psionics"), "You <b>give 1 Psionic</b> to " + getPlayerTag(rival)),
        getStepLine(getGameIcon(done.resource), done.returned ? "The agent on " + getPlayerTag(rival) + "'s " + preludeResourceNames[done.resource] + " Outrage slot goes back to " + getPlayerTag(owner) + "'s supply"
            : "Put the agent on " + getPlayerTag(rival) + "'s " + preludeResourceNames[done.resource] + " Outrage slot on your Fate card (" + (owner === caller ? "it's yours, so it goes back to your supply" : "a Favor of " + getPlayerTag(owner) + "'s") + ")")];
    setCampaignWindow("Summit: Player " + caller.number + " calls it to order", "<div class=\"turnsection\"><div class=\"turnlabel\">Call to Order &middot; Forgive</div>"
        + "<p class=\"mt-0 mb-1\">The app has changed the panels. On the table:</p>" + lines.map(line => getTickStep(line)).join("")
        + (!done.returned && owner !== caller ? "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-2\" onclick=\"returnForgiveFavor()\">Give the Favor back now<small class=\"d-block\">The agent goes back to Player " + owner.number + "'s supply</small></button>" : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"roundEvent.forgiven = null; showSummit()\">Back to the Summit</button></div>", caller);
}

function returnForgiveFavor() {
    const done = roundEvent.forgiven;
    addFavor(roundEvent.player, getPlayer(done.owner), -1);
    done.returned = true;
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    showForgiveDone();
}

function getBotForgive(bot) {
    // A bot caller Forgives the Rival whose Favor is worth most to it, with a Psionic it doesn't need
    if (getResourceNeed(bot, "psionics") >= 2) { return null; }
    const cost = dealValues.resource.give[getResourceNeed(bot, "psionics")];
    return getForgiveTargets(bot).map(target => {
        const rival = getPlayer(target.rival);
        const owner = (rival.outrageAgents || {})[target.resource];
        const worth = owner == bot.number ? 0 : getFavorWorth(bot, owner != null ? getPlayer(owner) : rival);
        return { ...target, gain: worth - cost };
    }).filter(option => option.gain > 0).sort((a, b) => b.gain - a.gain)[0] || null;
}

function botForgives(bot) {
    // In its Call to Order (endofround.js botSummit): a line for its Summit note, or null
    const pick = getBotForgive(bot);
    if (pick == null) { return null; }
    const rival = getPlayer(pick.rival);
    const owner = forgiveRival(bot, rival, pick.resource);
    return "It <b>Forgives Player " + rival.number + "</b> (Reconcile with the Outraged): it gives them 1 Psionic and puts the agent on their " + preludeResourceNames[pick.resource] + " Outrage slot on its Fate card"
        + (owner === bot ? " (its own, back to its supply)." : ", a Favor of Player " + owner.number + "'s.");
}

// Librarians (the Caretaker's, Act II): "After you secure a card, you may draw 1 lore card from the lore
// deck and attach it to the card that refilled the Court." The lore deck: Lore cards no one holds, and
// not in the Court or attached. Whoever secures that card takes the Lore too (market.js takeAttachedCards)
const librariansNumber = 214;

function noteLibrariansSecure(player) {
    // Any card secured (market.js secureMarketCard): the next card added this turn refilled the Court
    if (typeof campaign == "undefined" || campaign == null || !(player.guildCards || []).includes(librariansNumber) || getLoreDeck().length == 0) { return; }
    campaign.librariansPending = { player: player.number, turn: getLibrariansTurn() };
    SaveAllSettings();
}

function getLibrariansTurn() {
    return campaign.act + ":" + roundNumber + ":" + turnNumber;
}

function getLoreDeck() {
    const used = new Set(players.flatMap(player => player.lore || []).concat(campaign.scrappedLore || []));
    courtMarket.forEach(entry => {
        if (isLoreCourtNumber(entry.number)) { used.add(entry.number - loreCourtBase); }
        (entry.attached || []).filter(isLoreCourtNumber).forEach(number => used.add(number - loreCourtBase));
    });
    return loreCards.filter(card => !used.has(card.number));
}

function afterMarketAdded(number) {
    // The card that refilled the Court (market.js addToMarket)
    if (typeof campaign == "undefined" || campaign == null) { return; }
    // A Vassal's Court token stays for the refill (Feudal Courts, fiefs.js)
    if (typeof moveCourtTokenTo == "function") { moveCourtTokenTo(number); }
    if (campaign.librariansPending == null) { return; }
    const pending = campaign.librariansPending;
    campaign.librariansPending = null;
    const player = pending.turn == getLibrariansTurn() ? getPlayer(pending.player) : null;
    const entry = courtMarket.find(item => item.number == number);
    if (player == null || entry == null || getLoreDeck().length == 0) { SaveAllSettings(); return; }
    // A bot always does it: Lore in the Court helps the Caretaker, whoever holds Librarians
    if (!player.isHuman) {
        const lore = attachLore(entry);
        showMessageToast("Librarians", "Player " + player.number + " draws " + lore.name + " from the lore deck and attaches it to " + getCourtCard(number).name + ".");
        return;
    }
    campaign.librariansOffer = { player: player.number, number: number };
    SaveAllSettings();
    whenWindowsClosed(() => setTimeout(showLibrarians, 0));
}

function attachLore(entry) {
    const deck = getLoreDeck();
    const lore = deck[Math.floor(Math.random() * deck.length)];
    entry.attached = (entry.attached || []).concat(loreCourtBase + lore.number);
    SaveAllSettings();
    if (typeof refreshTurnSummary == "function") { refreshTurnSummary(); }
    return lore;
}

function showLibrarians() {
    const offer = campaign.librariansOffer;
    if (offer == null) { return; }
    const entry = courtMarket.find(item => item.number == offer.number);
    if (entry == null) { campaign.librariansOffer = null; return; }
    const player = getPlayer(offer.player);
    showLeaderWindow(player, "Librarians", tagPlayerNames("<p class=\"mb-2\">You secured a card. With Librarians you may draw 1 lore card from the lore deck and attach it to the card that refilled the Court: <b>" + getCourtCard(entry.number).name + "</b>.</p>"
        + "<div class=\"small text-secondary mb-2\">The app draws it at random from the lore cards not in play, and shows it in the Court. Whoever secures that card takes the lore card too.</div>"
        + "<div class=\"d-flex flex-wrap gap-2\"><button type=\"button\" class=\"btn btn-outline-secondary flex-fill\" id=\"librariansNo\" onclick=\"answerLibrarians(false)\">Don't</button>"
        + "<button type=\"button\" class=\"btn btn-primary flex-fill\" id=\"librariansYes\" onclick=\"answerLibrarians(true)\">Draw and attach</button></div>"));
}

function answerLibrarians(attach) {
    const offer = campaign.librariansOffer;
    campaign.librariansOffer = null;
    const entry = offer != null ? courtMarket.find(item => item.number == offer.number) : null;
    bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).hide();
    if (attach && entry != null) {
        const lore = attachLore(entry);
        showMessageToast("Librarians", "Draw " + lore.name + " from the lore deck and attach it to " + getCourtCard(entry.number).name + ".");
    }
    SaveAllSettings();
}

// The Summit's new Negotiation actions, while their Fates are in play (negotiation.js deals). Each is
// a deal key: "guild:N" (Transfer Guild Support, Guild Negotiations), "lore:N" and "golem:K" (Transfer
// Lore and Transfer Golem, Knowledge Set Free), "forgive:R" (Forgive, Reconcile with the Outraged: on
// the giver's side, the giver Forgives the other side's Outrage R and takes it as a Favor)
// "rumor:I": Share Rumor (Sharing Rumors, the Pirate's Act III): the other side may put an agent on Rumor I
const fateDealKinds = ["guild", "lore", "golem", "forgive", "rumor"];

function isFateDealKey(key) {
    return fateDealKinds.includes(key.split(":")[0]) && key.includes(":");
}

function getFateDealHolding(player, key, other) {
    if (!isFateDealKey(key)) { return null; }
    const [kind, value] = key.split(":");
    if (kind == "guild") { return (player.guildCards || []).includes(Number(value)) ? 1 : 0; }
    if (kind == "lore") { return (player.lore || []).includes(Number(value)) ? 1 : 0; }
    if (kind == "golem") { return getGolems(player).some((golem, index) => (golem.type || "i" + index) == value) ? 1 : 0; }
    if (kind == "rumor") { return getSharedRumors(player, other).some(item => item.index == Number(value)) ? 1 : 0; }
    return other != null && (other.outraged || []).includes(value) ? 1 : 0;
}

function getFateDealLabel(key) {
    if (!isFateDealKey(key)) { return null; }
    const [kind, value] = key.split(":");
    if (kind == "guild") { const card = getCourtCard(Number(value)); return "Guild card " + (card != null ? card.name : value); }
    if (kind == "lore") { const card = getLoreCard(Number(value)); return "Lore " + (card != null ? card.name : value); }
    if (kind == "golem") { return (golemTypes[value] != null ? "the " + golemTypes[value].name : "a") + " Golem"; }
    if (kind == "rumor") { return "Share the Rumor at " + getRumorPlainName(campaign.rumors.tokens[Number(value)].system); }
    return "Forgive " + preludeResourceNames[value] + " Outrage (taken as a Favor)";
}

function getFateDealValue(bot, key, getting, other) {
    // What it's worth to the bot, getting it (or being Forgiven) or giving it (or Forgiving)
    const [kind, value] = key.split(":");
    const caretaker = hasFate(bot, 5) && campaign.act == 2;
    if (kind == "guild") { return getGuildCardWorth(bot, Number(value), getting); }
    // The Caretaker collects lore (Collect the Galaxy's Knowledge, Build the Largest Collection)
    if (kind == "lore") { return loreCourtValue + (caretaker ? (getting ? 1 + loreCollectorValue * 0.5 : 1.5) : 0); }
    if (kind == "golem") { return 1.5 + (hasFate(bot, 5) ? 2 : 0) - (getting && getEmptySlots(bot) == 0 ? 1 : 0); }
    // A Rumor it hasn't learned helps it guess the Haven (10 Power); sharing one helps a Rival guess it too
    if (kind == "rumor") { return getting ? (getUnknownRumor(bot, getOpenRumors(bot).filter(item => item.index == Number(value))) != null ? rumorDealValues.get : 0) : isPowerLeader(other) ? rumorDealValues.giveLeader : rumorDealValues.give; }
    // Forgiven: the Outrage cleared, for a Favor; Forgiving: a Favor of theirs, for a little help to them
    if (getting) { return 1 + dealValues.resource.get[getResourceNeed(bot, value)] - dealValues.promise.give; }
    return 0.5 - getFavorWorth(bot, other);
}

function getFateDealReason(bot, key, getting, other) {
    const [kind, value] = key.split(":");
    const label = getFateDealLabel(key);
    if (kind == "guild") {
        const card = getCourtCard(Number(value));
        const newSuit = hasFate(bot, 4) && !getPlayerGuildCards(bot).some(held => held.number != card.number && held.resource == card.resource);
        return getting ? (newSuit ? "It's the Advocate, and " + card.name + " is a suit it hasn't got." : card.name + " would be useful to it.") : "Giving " + card.name + " costs it a Guild card.";
    }
    if (kind == "lore") { return hasFate(bot, 5) && campaign.act == 2 ? (getting ? "It's the Caretaker: a lore card from a Rival advances its objective." : "It's the Caretaker: it would rather keep its lore.") : (getting ? label + " is worth something to it." : "Giving " + label + " costs it a lore card."); }
    if (kind == "golem") { return getting ? "A Golem fills a resource slot" + (hasFate(bot, 5) ? ", and the Caretaker wants them." : ".") : "Giving " + label + " costs it."; }
    if (kind == "rumor") { return getting ? (getFateDealValue(bot, key, true, other) > 0 ? "That Rumor would help it guess the Pirate's Haven." : "It knows what that Rumor says already.") : "Sharing a Rumor helps " + (other.isHuman ? "you" : "Player " + other.number) + " guess the Haven too."; }
    return getting ? "Its " + preludeResourceNames[value] + " Outrage would be cleared, for a Favor." : "Forgiving " + (other.isHuman ? "you" : "Player " + other.number) + " gives it a Favor of " + (other.isHuman ? "yours" : "theirs") + ".";
}

function applyFateDealPart(from, to, key) {
    // Carried out on the panels; the line says what to do on the table
    const [kind, value] = key.split(":");
    if (kind == "guild") {
        const card = getCourtCard(Number(value));
        giveGuildCard(from, to, card.number);
        return "Player " + from.number + " gives Player " + to.number + " " + card.name + " (Transfer Guild Support).";
    }
    if (kind == "lore") {
        const number = Number(value);
        from.lore = (from.lore || []).filter(held => held != number);
        to.lore = (to.lore || []).concat(number);
        showGuildCardsRow(from);
        showGuildCardsRow(to);
        // The Caretaker: 1 each time a Rival gives it a lore card, unless it gave them that card in this Summit
        if (roundEvent != null) {
            roundEvent.loreGiven = roundEvent.loreGiven || {};
            const back = roundEvent.loreGiven[to.number + "-" + from.number + "-" + number] === true;
            roundEvent.loreGiven[from.number + "-" + to.number + "-" + number] = true;
            if (hasFate(to, 5) && campaign.act == 2 && !back) { advanceObjective(to, 1, "Player " + from.number + " gave it a lore card (Collect the Galaxy's Knowledge)"); }
        }
        return "Player " + from.number + " gives Player " + to.number + " the lore card " + getLoreCard(number).name + " (Transfer Lore).";
    }
    if (kind == "golem") {
        const name = getFateDealLabel(key);
        stealGolem(from, to, "golem:" + value);
        return "Player " + from.number + " gives Player " + to.number + " " + name + " (Transfer Golem): it goes in one of Player " + to.number + "'s resource slots.";
    }
    if (kind == "rumor") { placeRumorsSpreadAgent(to, Number(value)); return "Player " + to.number + " puts 1 agent on the Rumor at " + getSystemName(campaign.rumors.tokens[Number(value)].system) + ", and may peek at it" + (to.isHuman && campaign.rumors.mode == "app" ? " (Rumors of the Haven, on the Pirate's panel)" : "") + " (Share Rumor)."; }
    const owner = applyForgive(from, to, value);
    return "Player " + from.number + " Forgives Player " + to.number + ": the agent on Player " + to.number + "'s " + preludeResourceNames[value] + " Outrage slot goes on Player " + from.number + "'s Fate card"
        + (owner === from ? " (it's Player " + from.number + "'s own, so back to its supply)." : " (a Favor of Player " + owner.number + "'s).");
}

function getFateDealOptions(kind, owner, other) {
    // What can be chosen, as [{ value, label }]
    if (kind == "guild") { return isGuildNegotiationsInPlay() ? getPlayerGuildCards(owner).filter(card => card != null && card.type == "guild").map(card => ({ value: card.number, label: card.name + (card.resource != null ? " (" + preludeResourceNames[card.resource] + ")" : "") })) : []; }
    if (kind == "lore") { return isKnowledgeSetFreeInPlay() ? (owner.lore || []).map(number => ({ value: number, label: getLoreCard(number).name })) : []; }
    if (kind == "golem") { return isKnowledgeSetFreeInPlay() ? getGolems(owner).map((golem, index) => ({ value: golem.type || "i" + index, label: (golem.awake ? "Awake " : "Sleeping ") + getGolemName(golem) })) : []; }
    if (kind == "rumor") { return getSharedRumors(owner, other).map(item => ({ value: item.index, label: "Rumor at " + getRumorPlainName(item.token.system) })); }
    return isReconcileInPlay() && !other.isNeutral ? (other.outraged || []).map(resource => ({ value: resource, label: "Take Player " + other.number + "'s " + preludeResourceNames[resource] + " Outrage as a Favor" })) : [];
}

function getFateDealGroups(deal, side, owner, other) {
    // The deal builder's groups for them, with what each card says
    const groups = [
        ["guild", "Transfer Guild Support", "Guild Negotiations." + (getAdvocate() != null && getAdvocate() !== deal.human && getAdvocate() !== deal.bot ? " Needs the Advocate's consent (Player " + getAdvocate().number + ")." : "")],
        ["lore", "Transfer Lore", "Knowledge Set Free. Can't be forced with Favors."],
        ["golem", "Transfer Golem", "Knowledge Set Free."],
        ["forgive", "Forgive", "Reconcile with the Outraged: their Outrage is cleared, and " + (side == "give" ? "you hold" : "it holds") + " that agent as a Favor."],
        ["rumor", "Share Rumor", "Sharing Rumors: " + (side == "give" ? "its" : "your") + " agent goes on that Rumor beside " + (side == "give" ? "yours" : "its own") + ", and may peek at it."]];
    const html = groups.map(([kind, label, note]) => {
        const options = getFateDealOptions(kind, owner, other);
        if (options.length == 0) { return ""; }
        const chosen = Object.keys(deal[side]).find(key => key.startsWith(kind + ":") && deal[side][key] > 0);
        const mine = side == "give" ? "Your " : "Its ";
        return "<div class=\"dealgroup\"><div class=\"grouplabel\">" + label + "</div><select class=\"form-select dealsel\" onchange=\"setDealPick('" + side + "', '" + kind + "', this.value)\"><option value=\"\">None</option>"
            + options.map(option => "<option value=\"" + option.value + "\"" + (chosen == kind + ":" + option.value ? " selected" : "") + ">" + (kind == "forgive" ? "" : mine) + option.label + "</option>").join("") + "</select>"
            + "<div class=\"small text-secondary mt-1\">" + note + "</div></div>";
    }).join("");
    return html == "" ? "" : "<div class=\"border-top mt-2 pt-1 small text-secondary\">New Negotiation actions from the Fates' cards in play:</div>" + html;
}

function setDealPick(side, kind, value) {
    Object.keys(negotiation[side]).filter(key => key.startsWith(kind + ":")).forEach(key => { delete negotiation[side][key]; });
    if (value !== "") { negotiation[side][kind + ":" + value] = 1; }
    showDealBuilder();
}

function getAdvocateConsent(deal) {
    // Transfer Guild Support needs the Advocate's consent when it's not in the deal. A bot Advocate
    // consents while it keeps more Guild cards than whoever gets one (Improve Your Standing).
    // { blocked: reason } for a bot that doesn't, { note } for a human Advocate, or null
    const advocate = getAdvocate();
    if (advocate == null || advocate === deal.human || advocate === deal.bot) { return null; }
    const moves = [["give", deal.bot], ["want", deal.human]].filter(([side]) => Object.keys(deal[side] || {}).some(key => key.startsWith("guild:") && deal[side][key] > 0));
    if (moves.length == 0) { return null; }
    if (advocate.isHuman) { return { note: "Transfer Guild Support needs Player " + advocate.number + "'s consent (the Advocate). The player who called the Summit may force it by returning 1 of their Favors." }; }
    const held = (advocate.guildCards || []).length;
    const refuses = moves.find(([, receiver]) => (receiver.guildCards || []).length + 1 >= held);
    return refuses != null ? { blocked: "Player " + advocate.number + " (the Advocate) doesn't consent to Transfer Guild Support: Player " + refuses[1].number + " would have as many Guild cards as it." } : null;
}

function getAdvocateConsentNote(deal) {
    const consent = getAdvocateConsent(deal);
    return consent != null && consent.note != null ? "<div class=\"empirenote mb-2\"><b>Guild Negotiations:</b> " + consent.note + "</div>" : "";
}

function getFateDealAsks(bot, rival) {
    // What a bot may ask a Rival for in its offer: a Guild card of a new suit (the Advocate), a lore card
    // (the Caretaker in Act II), or to be Forgiven its Outrage (with Reconcile in play)
    const asks = [];
    if (isGuildNegotiationsInPlay() && hasFate(bot, 4)) {
        const suits = getPlayerGuildCards(bot).map(card => card.resource);
        const best = getPlayerGuildCards(rival).filter(card => card != null && card.type == "guild" && card.resource != null && !suits.includes(card.resource))
            .sort((a, b) => getGuildCardWorth(bot, b.number, true) - getGuildCardWorth(bot, a.number, true))[0];
        if (best != null) { asks.push("guild:" + best.number); }
    }
    if (isKnowledgeSetFreeInPlay() && hasFate(bot, 5) && campaign.act == 2 && (rival.lore || []).length > 0) { asks.push("lore:" + rival.lore[0]); }
    if (isReconcileInPlay() && (bot.outraged || []).length > 0) {
        const worst = bot.outraged.slice().sort((a, b) => getResourceNeed(bot, b) - getResourceNeed(bot, a))[0];
        asks.push("forgive:" + worst);
    }
    // A Rumor it hasn't learned (Sharing Rumors)
    const rumor = campaign.act == 3 ? getSharedRumors(rival, bot) : [];
    const unknown = rumor.length > 0 ? getUnknownRumor(bot, rumor) : null;
    if (unknown != null) { asks.push("rumor:" + unknown.index); }
    return asks;
}

function getFateAskReason(bot, rival, ask) {
    const [kind, value] = ask.split(":");
    const you = rival.isHuman ? "you" : "Player " + rival.number;
    if (kind == "guild") { return "It's the Advocate, and " + getCourtCard(Number(value)).name + " is a Guild suit it hasn't got (Guild Negotiations)."; }
    if (kind == "lore") { return "It's the Caretaker: a lore card from " + you + " advances its objective (Knowledge Set Free)."; }
    if (kind == "rumor") { return "It wants to guess the Pirate's Haven, and " + you + (rival.isHuman ? " have" : " has") + " an agent on a Rumor it hasn't seen (Sharing Rumors)."; }
    return "It wants its " + preludeResourceNames[value] + " Outrage cleared: Forgiving it gives " + you + " a Favor of its (Reconcile with the Outraged).";
}

// Librarians' Crisis (mock-up M1): "The player holding this card must attach it to a card in the
// Court." Whoever secures that card takes it (market.js takeAttachedCards). A bot attaches it where it
// has the most agents, the card it's likeliest to secure; a human player chooses in the Crises window

function getLibrariansHolder() {
    return players.find(player => (player.guildCards || []).includes(librariansNumber)) || null;
}

function getLibrariansCrisisTargets() {
    return courtMarket.filter(entry => entry.number != councilNumber && !isMarketCardClosed(entry));
}

function getBotLibrariansCard(player) {
    const targets = getLibrariansCrisisTargets();
    return targets.slice().sort((a, b) => getMarketAgents(b, player) - getMarketAgents(a, player) || getMarketCardValue(player, b) - getMarketCardValue(player, a))[0] || null;
}

function attachLibrarians(player, entry) {
    player.guildCards = player.guildCards.filter(number => number != librariansNumber);
    entry.attached = (entry.attached || []).concat([librariansNumber]);
    SaveAllSettings();
}

function applyBotLibrariansCrisis() {
    // Once, when the Crises start: { player, card } for a bot holder, otherwise null
    const holder = getLibrariansHolder();
    if (holder == null || holder.isHuman) { return null; }
    const entry = getBotLibrariansCard(holder);
    if (entry == null) { return null; }
    attachLibrarians(holder, entry);
    return { player: holder.number, card: entry.number };
}

function getLibrariansBotCrisisHtml(doneStep) {
    const done = campaign.blightCrisis != null ? campaign.blightCrisis.librarians : null;
    if (done == null) { return ""; }
    const player = getPlayer(done.player);
    return doneStep("Librarians (Player " + player.number + ", a bot)", "Player " + player.number + " attaches Librarians to " + getCourtCard(done.card).name
        + ": it has the most agents there, so it's the card it's likeliest to secure. Do the same on the table.");
}

function getLibrariansCrisisHtml(player) {
    // A human holder: one of the Court cards, its own likeliest first
    const targets = getLibrariansCrisisTargets();
    if (targets.length == 0) { return "<p class=\"small mb-1\">Librarians (Player " + player.number + "): there's no Court card to attach it to.</p>"; }
    const suggested = getBotLibrariansCard(player);
    const note = entry => {
        const mine = getMarketAgents(entry, player);
        const rivals = players.filter(other => other !== player && getMarketAgents(entry, other) > 0);
        if (mine > 0) { return "you have " + mine + " agent" + (mine == 1 ? "" : "s") + " here"; }
        if (rivals.length > 0) { return rivals.map(other => "Player " + other.number + " has " + getMarketAgents(entry, other)).join(", ") + " agents"; }
        return "no agents";
    };
    return tagPlayerNames("<div class=\"border rounded p-2 mb-2\" style=\"background:#fff8ec\" data-librarians=\"" + player.number + "\"><div class=\"small mb-1\"><b>Librarians</b> (Player " + player.number + "): <i>The player holding this card must attach it to a card in the Court.</i> Choose the card:</div>"
        + "<div class=\"d-grid gap-1\" style=\"grid-template-columns:1fr 1fr\">" + targets.map(entry => "<input type=\"radio\" class=\"btn-check\" name=\"librariansCrisis\" id=\"librariansCrisis_" + entry.number + "\" value=\"" + entry.number + "\"" + (entry === suggested ? " checked" : "") + ">"
            + "<label class=\"btn btn-sm btn-outline-secondary text-start\" for=\"librariansCrisis_" + entry.number + "\">" + getCourtCard(entry.number).name + "<small class=\"d-block opacity-75\">" + note(entry) + "</small></label>").join("") + "</div>"
        + "<div class=\"small text-secondary mt-1\">Whoever secures that card takes Librarians with it.</div></div>");
}

function applyHumanLibrariansCrisis() {
    // At Done in the Crises window (campvox.js applyHumanCrisisChoices)
    const container = document.querySelector("#campaignBody [data-librarians]");
    const chosen = document.querySelector("#campaignBody input[name=librariansCrisis]:checked");
    if (container == null || chosen == null) { return; }
    const player = getPlayer(Number(container.dataset.librarians));
    const entry = courtMarket.find(item => item.number == Number(chosen.value));
    if (player == null || entry == null || !(player.guildCards || []).includes(librariansNumber)) { return; }
    attachLibrarians(player, entry);
    showMessageToast("Librarians", "Player " + player.number + " attaches Librarians to " + getCourtCard(entry.number).name + ". Do the same on the table.");
}
