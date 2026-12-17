// Blighted Reach campaign (#85): the end of a round with an event (rulebook p.12-21). If the
// Imperial Council was secured, its holder resolves it: maybe a Summit, then becoming First Regent
// (or, as an Outlaw, stealing from the Imperial Trust), then Crises or Edicts by choice. Otherwise,
// if an Event card was played, the player with the initiative may call a Summit, then rolls the
// event and number dice: Crises or Edicts. Then the round is scored as usual.
// Bots call Summits and negotiate (negotiation.js). A Summit called is announced like a turn (#276).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// The event being resolved: { kind: "council" or "event", player, carryOn, dice, choice }
let roundEvent = null;
// The one in a save just loaded, until the players are back and it can be picked up again
let savedRoundEvent = null;

// Saved with the campaign, with the window it had got to (step), so a reload carries on from there
// rather than losing it (the user, #290). Players are saved by number; carryOn is always the scoring

function getRoundEventSave() {
    if (roundEvent == null) { return savedRoundEvent; }
    return JSON.parse(JSON.stringify(roundEvent, (key, value) => typeof value == "function" ? undefined : (players.includes(value) ? { playerRef: value.number } : value)));
}

function setRoundEventStep(step) {
    if (roundEvent == null) { return; }
    roundEvent.step = step;
    SaveAllSettings();
}

registerCampaignHook("load", () => {
    savedRoundEvent = campaign != null ? campaign.roundEvent || null : null;
    roundEvent = null;
});

registerCampaignHook("modeChanged", () => {
    // Loaded mid-way through the end of a round: back to the window it had got to
    if (!campaignMode || campaign == null || savedRoundEvent == null) { savedRoundEvent = null; return; }
    roundEvent = JSON.parse(JSON.stringify(savedRoundEvent), (key, value) => value != null && typeof value == "object" && value.playerRef != null ? getPlayer(value.playerRef) : value);
    savedRoundEvent = null;
    // Not one this app saved (no player): nothing to carry on with
    if (roundEvent.player == null) { roundEvent = null; return; }
    roundEvent.carryOn = roundEvent.kind == "stone" ? null : scoreRound;
    whenWindowsClosed(resumeRoundEvent);
});

function resumeRoundEvent() {
    if (roundEvent == null) { return; }
    // A Summit's deals already made aren't offered again
    const talks = () => { roundEvent.offersStarted = true; roundEvent.offerQueue = []; roundEvent.offer = null; roundEvent.offerResults = roundEvent.offerResults || []; };
    switch (roundEvent.step) {
        case "summit": talks(); showCampaignWindow(getRoundEventTitle(), "", roundEvent.player, true); showSummit(); return;
        case "botSummit": afterBotSummitCallIns(); return;
        case "callIns":
            if (roundEvent.callIn != null) { roundEvent.callIns = [roundEvent.callIn].concat(roundEvent.callIns || []); roundEvent.callIn = null; }
            runFavorCallIns(afterBotSummitCallIns);
            return;
        case "botSummitTalks": talks(); showBotSummitNegotiations(); return;
        case "steal": showCampaignWindow(getRoundEventTitle(), "", roundEvent.player, true); showSteal(); return;
        case "choose": chooseCrisesOrEdicts(); return;
        case "councilSummary": showCouncilSummary(); return;
        case "rolled": showRolledEvent(); return;
        case "crises": startCrises(); return;
        case "edicts": showEdicts(); return;
        case "enforced": showEnforced(); return;
        case "requisition": showRequisition(getPlayer(campaign.firstRegent)); return;
        case "fateEdict":
            roundEvent.fateEdicts = [roundEvent.fateEdict].concat(roundEvent.fateEdicts || []);
            nextFateEdict();
            return;
        default: askForSummit();
    }
}

registerCampaignHook("beforeScoring", carryOn => {
    // Already under way (a save loaded part-way through it): carry on from there
    if (roundEvent != null && roundEvent.kind != "stone") { roundEvent.carryOn = carryOn; resumeRoundEvent(); return true; }
    // The initiative is settled for the round: the Partisan's Sow Division (fatebots.js)
    if (typeof settleSowDivision == "function") { settleSowDivision(); }
    // And its Sower of Division in Act III, which may ask a human Partisan first (fatedeals.js)
    if (typeof askSowerOfDivision == "function" && askSowerOfDivision(() => { if (startRoundEvent(carryOn) !== true) { carryOn(); } })) { return true; }
    return startRoundEvent(carryOn);
});

function startRoundEvent(carryOn) {
    // The Council or an Event card's round event, before scoring: true if one started
    ensureCouncilInCourt();
    const securer = (campaign.councilSecuredBy != null) ? getPlayer(campaign.councilSecuredBy) : null;
    if (securer == null && getEventsPlayedThisRound().length == 0) { return undefined; }
    // The Council comes first, and the Event cards are then ignored (rulebook p.14)
    roundEvent = { kind: securer != null ? "council" : "event", player: securer || getPlayerWithInitiative(), carryOn: carryOn, dice: null };
    askForSummit();
    return true;
}

function finishRoundEvent() {
    const carryOn = roundEvent.carryOn;
    roundEvent = null;
    campaign.councilSecuredBy = null;
    campaign.councilSecuredAt = null;
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    closeCampaignWindow();
    whenWindowsClosed(carryOn);
}

function getRoundEventTitle() {
    return roundEvent.kind == "council" ? "End of chapter " + roundNumber + ": the Imperial Council" : "End of chapter " + roundNumber + ": Event";
}

function getRoundEventIntro() {
    const player = roundEvent.player;
    if (roundEvent.kind == "council") {
        return "<p class=\"mb-2\">Player " + player.number + " secured the Imperial Council. Put it back in the Court, Decided side up."
            + (getEventsPlayedThisRound().length > 0 ? " The Event cards played this round are ignored." : "") + "</p>";
    }
    return "<p class=\"mb-2\">An Event card was played this round, and no one secured the Imperial Council. Player " + player.number + " has the initiative.</p>";
}

// The Summit (rulebook p.16-17)

function askForSummit() {
    const player = roundEvent.player;
    if (!player.isHuman) {
        botSummit(player);
        // Announced like a turn (#276)
        if (roundEvent.summitCalled) { announceSummit(player); }
        setRoundEventStep("botSummit");
        if (roundEvent.summitCalled && roundEvent.callIns.length > 0) { runFavorCallIns(afterBotSummitCallIns); return; }
        afterBotSummitCallIns();
        return;
    }
    setRoundEventStep("askSummit");
    showCampaignWindow(getRoundEventTitle(), getRoundEventIntro()
        + "<div class=\"turnsection\"><div class=\"turnlabel\">" + (isYou(player) ? "You" : "Player " + player.number) + " may call a Summit</div>"
        + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"announceSummit(roundEvent.player); showSummit()\">Call a Summit<small>Call to Order, then deals</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"afterSummit()\">No Summit<small>Carry on</small></button></div></div>", player, true);
}

function afterBotSummitCallIns() {
    // The Favors it called in, in its Call to Order (negotiation.js)
    if ((roundEvent.callInResults || []).length > 0) { roundEvent.summitNote += "<br>" + roundEvent.callInResults.join("<br>"); }
    roundEvent.callInResults = [];
    // Human players may negotiate in a Summit a bot called
    if (roundEvent.summitCalled && players.some(other => other.isHuman)) { showBotSummitNegotiations(); return; }
    // With only bots, their deals are settled straight away
    if (roundEvent.summitCalled) {
        const results = (getPeacekeeper() != null ? runBotBrokers() : []).concat(runBotOffersSilently());
        if (results.length > 0) { roundEvent.summitNote += "<br>" + results.join("<br>"); }
    }
    afterSummit();
}

function showSummit() {
    // The bots' offers first (negotiation.js)
    if (runBotOffersFirst("human")) { return; }
    setRoundEventStep("summit");
    const player = roundEvent.player;
    const state = getCampaignPlayer(player);
    const noRegents = !players.some(other => getCampaignPlayer(other).title == "regent");
    const button = (label, note, action) => "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mb-2 text-start summitaction\" onclick=\"" + action + "\"><b>" + label + "</b><small>" + note + "</small></button>";
    let actions = "";
    if (isCouncilDecided()) { actions += button("Petition the Council", "Flip the Imperial Council to In Session.", "petitionCouncil()"); }
    if (state.title == "regent") { actions += button("Leave the Empire", "Become an Outlaw." + (isFirstRegent(player) ? " The First Regent tile goes to the Regent with the most Power." : ""), "leaveEmpire(" + player.number + "); showSummit()"); }
    // Reconcile with the Outraged (the Pacifist, Act III): Forgive a Rival for a Psionic (fatedeals.js)
    if (typeof getForgiveTargets == "function" && getForgiveTargets(player).length > 0) { actions += button("Forgive a Rival", "Reconcile with the Outraged: give a Rival 1 Psionic and take one of their Outrage as a Favor.", "showCallToOrderForgive()"); }
    if (state.title == "outlaw" && noRegents) { actions += button("Revive the Empire", "There are no Regents: become a Regent and take the First Regent tile.", "reviveEmpire(" + player.number + "); showSummit()"); }
    setCampaignWindow("Summit: Player " + player.number + " calls it to order",
        "<div class=\"turnsection\"><div class=\"turnlabel\">Call to Order</div>"
        // Short, with the Favors you hold (the user, 2026-11-28)
        + "<p class=\"small mb-2\">" + getHeldFavorsText(state) + "</p>"
        // Return Favors (mock-up M3, negotiation.js): force a Rival's Negotiation actions, targeting you
        + (hasFavorsToReturn(player) ? button("Return Favors", "Give a Rival's Favors back to force their Negotiation actions, with you as the target: 1 Favor each, a resource, Guild card or Golem its raid cost.", "showReturnFavors()") : "")
        + actions + (actions == "" ? "<p class=\"small text-secondary\">Nothing else to do in the Call to Order.</p>" : "")
        + "<p class=\"small mb-0\">Player " + player.number + " is " + (getCampaignPlayer(player).title == "regent" ? "a Regent" : "an Outlaw") + (isFirstRegent(player) ? " and the First Regent" : "") + ". The Council is " + (isCouncilDecided() ? "Decided" : "In Session") + ".</p></div>"
        // Deals with the bots (negotiation.js)
        + getOfferResultsHtml()
        // Broker Peace (the Peacekeeper, Act III: peacekeeper.js)
        + getPeaceSectionHtml("human")
        + getNegotiationsHtml("human")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"endSummit()\">End the Summit</button>", player);
}

function getHeldFavorsText(state) {
    // e.g. "You hold 2 of Player 2's Favors."
    const held = Object.entries(state.favors || {}).filter(([, count]) => count > 0);
    return held.length == 0 ? "You hold no Rival's Favors." : "You hold " + held.map(([number, count]) => count + " of Player " + number + "'s Favor" + (count == 1 ? "" : "s")).join(", ") + ". Change them on the panels.";
}

function endSummit() {
    roundEvent.summitNote = "Player " + roundEvent.player.number + " called a Summit." + (roundEvent.forcedLines || []).map(line => "<br>" + line).join("");
    afterSummit();
}

function petitionCouncil() {
    setCouncilInSession();
    SaveAllSettings();
    showMessageToast("Summit", "The Imperial Council is In Session again.");
    showSummit();
}

function leaveEmpire(playerNumber) {
    // An Outlaw can't be First Regent: the tile goes to the Regent with the most Power. With no
    // Regents left, the Trust goes back to the supply, the old First Regent loses 1 Power for each,
    // and the tile goes to the supply (rulebook p.16)
    const player = getPlayer(playerNumber);
    getCampaignPlayer(player).title = "outlaw";
    buryOutlawCards(player);
    if (isFirstRegent(player)) {
        const regents = players.filter(other => getCampaignPlayer(other).title == "regent").sort((a, b) => b.powerValue - a.powerValue);
        if (regents.length > 0) {
            campaign.firstRegent = regents[0].number;
        } else {
            const returned = trustResources.reduce((total, resource) => total + campaign.trust[resource], 0);
            trustResources.forEach(resource => { campaign.trust[resource] = 0; });
            setPlayerPower(player, player.powerValue - returned);
            campaign.firstRegent = null;
        }
    }
    players.forEach(showCampaignPanel);
    SaveAllSettings();
}

function reviveEmpire(playerNumber) {
    campaign.players[playerNumber].title = "regent";
    campaign.firstRegent = playerNumber;
    players.forEach(showCampaignPanel);
    SaveAllSettings();
}

// A bot calling a Summit: it leaves the Empire when that's worth more than staying, revives it
// when there are no Regents, and petitions the Council when it wants it again. It doesn't
// negotiate yet

// What a Fate wants its holder's title to be, by Act
const fateTitleWants = { 1: { 1: "regent", 2: "regent", 3: "regent" }, 2: { 1: "outlaw" }, 7: { 1: "regent", 2: "regent", 3: "regent" } };
// callForDeal: a deal worth this much is reason enough to call a Summit (0.5, was 1: #259 Summits, the
// user: central to the campaign, but not so common they make no sense)
const summitWeights = { fate: 4, perSteal: 0.75, perStealChased: 0.5, edictCost: 1, truce: 1, firstRegent: 3, imperialShips: 1, targeted: 1, petition: 1.5, variation: 1, callForDeal: 0.5, empireRival: 1.5 };

function getFateTitleWant(player) {
    return (fateTitleWants[getCampaignPlayer(player).fate] || {})[campaign.act] || null;
}

function getLeaveEmpireCase(player) {
    // What it gains and loses by becoming an Outlaw, as { score, reasons, against }
    const weights = summitWeights;
    const fateName = getFate(getCampaignPlayer(player).fate).name;
    const reasons = [], against = [];
    let score = 0;
    const want = getFateTitleWant(player);
    if (want == "outlaw") { score += weights.fate; reasons.push("Its Fate, the " + fateName + ", advances its objective only while it's an Outlaw."); }
    if (want == "regent") { score -= weights.fate; against.push("Its Fate, the " + fateName + ", needs it to be a Regent."); }
    // As an Outlaw holding the Council, it steals from the Trust straight away
    const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    const steal = Math.min(getTrustTotal(), getEmptySlots(player));
    if (roundEvent.kind == "council" && steal > 0 && firstRegent != null && firstRegent !== player) {
        const chased = trustResources.filter(resource => campaign.trust[resource] > 0 && getResourceNeed(player, resource) == 2);
        score += steal * weights.perSteal + (chased.length > 0 ? weights.perStealChased : 0);
        reasons.push("As an Outlaw it steals from the Imperial Trust now: " + getTrustTotal() + " resource" + (getTrustTotal() == 1 ? "" : "s") + ", and it has " + getEmptySlots(player) + " empty slot" + (getEmptySlots(player) == 1 ? "" : "s")
            + (chased.length > 0 ? ", with " + chased.map(resource => preludeResourceNames[resource]).join(" and ") + " that it's chasing" : "") + ".");
    }
    // The Edicts keep taking what it's chasing
    const demanded = policyDemands[campaign.policy].resources.filter(resource => preludeResources.includes(resource) && player[resource + "Value"] > 0 && getResourceNeed(player, resource) == 2);
    if (!isFirstRegent(player) && demanded.length > 0) {
        score += weights.edictCost;
        reasons.push(policyNames[campaign.policy] + " would take " + demanded.map(resource => preludeResourceNames[resource]).join(" or ") + ", which it's chasing.");
    }
    // The Truce Law shields every Rival it could battle
    const rivals = players.filter(other => other !== player);
    if (rivals.length > 0 && rivals.every(isRegent) && hasAttackFleet(player)) {
        score += weights.truce;
        reasons.push("All its Rivals are Regents: the Truce Law shields them wherever there are Imperial ships.");
    }
    // A Rival whose Fate drives the Empire (the guide: the Steward or the Admiral move Imperial ships
    // around and work the Court, so the Empire stops protecting everyone else): a reason to leave, unless
    // it's First Regent itself (#259)
    const empireRival = rivals.find(other => getFateTitleWant(other) == "regent" && isRegent(other));
    if (empireRival != null && !isFirstRegent(player)) {
        score += weights.empireRival;
        reasons.push("Player " + empireRival.number + "'s Fate, the " + getFate(getCampaignPlayer(empireRival).fate).name + ", runs the Empire for its own ends: the Imperial ships won't be where it needs them.");
    }
    if (isFirstRegent(player)) { score -= weights.firstRegent; against.push("It's First Regent: it would lose the tile."); }
    score -= weights.imperialShips;
    against.push("Imperial ships move and battle alongside it while it's a Regent.");
    if (rivals.some(other => !other.isHuman && isRegent(other))) { score -= weights.targeted; against.push("Regent bots would rather battle an Outlaw."); }
    score += (Math.random() - 0.5) * weights.variation * getDifficulty().planVariation;
    return { score: score, reasons: reasons, against: against };
}

function wouldPetition(player) {
    // The Council is Decided, and it would want to secure it again
    if (!isCouncilDecided()) { return false; }
    const value = isRegent(player) ? (isFirstRegent(player) ? 0 : councilValues.becomeFirstRegent) : Math.min(getTrustTotal(), getEmptySlots(player)) * councilValues.perStolen;
    return value >= summitWeights.petition;
}

function botSummit(player) {
    const list = items => "<ul class=\"small mb-0 mt-1\">" + items.map(item => "<li>" + item + "</li>").join("") + "</ul>";
    const noRegents = !players.some(isRegent);
    const notes = [];
    let called = false;
    if (isRegent(player)) {
        const leave = getLeaveEmpireCase(player);
        if (leave.score > 0) {
            called = true;
            leaveEmpire(player.number);
            notes.push("Player " + player.number + " (bot) calls a Summit and <b>leaves the Empire</b>: flip its title to Outlaw." + list(leave.reasons.concat(leave.against.map(text => "Against: " + text))));
        } else {
            roundEvent.stayReasons = leave;
        }
    } else if (noRegents && getFateTitleWant(player) != "outlaw") {
        called = true;
        reviveEmpire(player.number);
        notes.push("Player " + player.number + " (bot) calls a Summit and <b>revives the Empire</b>: flip its title to Regent and give it the First Regent tile." + list(["There are no Regents left, so it becomes First Regent."]));
    }
    if (wouldPetition(player)) {
        setCouncilInSession();
        notes.push((called ? "It also" : "Player " + player.number + " (bot) calls a Summit and") + " <b>petitions the Council</b>: flip the Imperial Council to In Session." + list(["It wants to secure the Council again."]));
        called = true;
    }
    // A deal worth making is reason enough to call one (negotiation.js)
    const offer = called ? null : getBotOffer(player);
    // The Magnate calls one for any good deal: each one advances its objective
    if (offer != null && offer.gain >= (isMagnate(player) ? 0 : summitWeights.callForDeal)) {
        called = true;
        const wants = offer.ask == "promise" ? "a Favor from Player " + offer.rival.number + ", to force them in a later Summit"
            : isFateDealKey(offer.ask) ? getFateDealLabel(offer.ask) + " from Player " + offer.rival.number
            : preludeResourceNames[offer.ask] + (getResourceNeed(player, offer.ask) >= 1 ? " for " + capitalise(preludeAmbitions[offer.ask] || "warlord") : "");
        notes.push("Player " + player.number + " (bot) calls a Summit <b>to make deals</b>: it wants " + wants + ".");
    }
    // Reconcile with the Outraged (Act III): it Forgives a Rival for a Psionic it can spare (fatedeals.js)
    const forgive = typeof getBotForgive == "function" ? getBotForgive(player) : null;
    if (forgive != null && (called || forgive.gain >= summitWeights.callForDeal)) {
        notes.push((called ? "" : "Player " + player.number + " (bot) calls a Summit. ") + botForgives(player));
        called = true;
    }
    // Broker Peace (the Peacekeeper, Act III: peacekeeper.js)
    if (!called && canBotCallForPeace(player)) {
        called = true;
        notes.push("Player " + player.number + " (bot) calls a Summit <b>to broker Peace</b> (Peace Accords).");
    }
    // Rivals' Favors it holds: it calls them in to force what it's chasing
    roundEvent.callIns = getFavorCallIns(player);
    roundEvent.callInResults = [];
    if (roundEvent.callIns.length > 0 && !called) {
        called = true;
        notes.push("Player " + player.number + " (bot) calls a Summit <b>to call in Favors</b>.");
    }
    if (!called) {
        const stay = roundEvent.stayReasons;
        notes.push("Player " + player.number + " (bot) doesn't call a Summit" + (isRegent(player) ? ": it stays a Regent." : ".")
            + (stay != null ? list(stay.against.concat(stay.reasons.map(text => "For leaving: " + text))) : ""));
    }
    roundEvent.summitCalled = called;
    roundEvent.stayReasons = null;
    roundEvent.summitNote = notes.join("<br>");
    players.forEach(showCampaignPanel);
    SaveAllSettings();
}

function afterSummit() {
    if (roundEvent.kind == "council") { councilTitleStep(); } else { rollEvent(); }
}

// The Imperial Council's holder: First Regent, or stealing from the Trust (rulebook p.14)

function councilTitleStep() {
    const player = roundEvent.player;
    if (getCampaignPlayer(player).title == "regent") {
        campaign.firstRegent = player.number;
        players.forEach(showCampaignPanel);
        SaveAllSettings();
        roundEvent.titleNote = "Player " + player.number + " is a Regent, so becomes First Regent. Pass them the First Regent tile; the Imperial Trust stays on it.";
        chooseCrisesOrEdicts();
        return;
    }
    // An Outlaw steals up to their empty resource slots
    const slots = getEmptySlots(player);
    const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    const trustTotal = trustResources.reduce((total, resource) => total + campaign.trust[resource], 0);
    if (firstRegent == null || slots == 0 || trustTotal == 0) {
        roundEvent.titleNote = "Player " + player.number + " is an Outlaw, but there's nothing to steal from the Imperial Trust" + (slots == 0 && trustTotal > 0 ? " (no empty resource slots)" : "") + ".";
        chooseCrisesOrEdicts();
        return;
    }
    roundEvent.steal = {};
    trustResources.forEach(resource => { roundEvent.steal[resource] = 0; });
    if (!player.isHuman) {
        // A bot takes what it needs most, then whatever is there
        let left = slots;
        const wanted = resource => getRaidNeed(player, getPlayer(campaign.firstRegent), resource).need;
        trustResources.slice().sort((a, b) => wanted(b) - wanted(a)).forEach(resource => {
            const take = Math.min(left, campaign.trust[resource]);
            roundEvent.steal[resource] = take;
            left -= take;
        });
        applySteal();
        return;
    }
    showSteal();
}

function showSteal() {
    setRoundEventStep("steal");
    const player = roundEvent.player;
    const slots = getEmptySlots(player);
    const taken = trustResources.reduce((total, resource) => total + roundEvent.steal[resource], 0);
    setCampaignWindow(getRoundEventTitle(), "<p class=\"mb-2\">Player " + player.number + " is an Outlaw: steal from the Imperial Trust, up to " + slots + " (empty resource slots). The First Regent, Player " + campaign.firstRegent + ", loses 1 Power for each.</p>"
        + "<div class=\"neutralsteps mb-2\">" + trustResources.filter(resource => campaign.trust[resource] > 0).map(resource => "<span class=\"neutralstep\"><span>" + getGameIcon(resource) + " " + preludeResourceNames[resource] + " (" + campaign.trust[resource] + ")</span>"
            + "<button type=\"button\" onclick=\"stepSteal('" + resource + "', -1)\" aria-label=\"One fewer\"><i class=\"bi bi-dash\"></i></button><b>" + roundEvent.steal[resource] + "</b>"
            + "<button type=\"button\" onclick=\"stepSteal('" + resource + "', 1)\" aria-label=\"One more\"><i class=\"bi bi-plus\"></i></button></span>").join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100\" onclick=\"applySteal()\">Steal " + taken + "</button>", player);
}

function stepSteal(resource, change) {
    const slots = getEmptySlots(roundEvent.player);
    const taken = trustResources.reduce((total, other) => total + roundEvent.steal[other], 0);
    if (change > 0 && taken >= slots) { return; }
    roundEvent.steal[resource] = Math.min(Math.max(roundEvent.steal[resource] + change, 0), campaign.trust[resource]);
    showSteal();
}

function applySteal() {
    const player = roundEvent.player;
    const firstRegent = getPlayer(campaign.firstRegent);
    let total = 0;
    const taken = [];
    trustResources.forEach(resource => {
        const count = roundEvent.steal[resource];
        if (count == 0) { return; }
        campaign.trust[resource] -= count;
        runCampaignHook("storeStolen", player, resource, count);
        adjustCounter(player, resource, count);
        total += count;
        taken.push(count + " " + preludeResourceNames[resource]);
    });
    setPlayerPower(firstRegent, firstRegent.powerValue - total);
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    const wanted = player.isHuman ? null : trustResources.filter(resource => roundEvent.steal[resource] > 0 && getResourceNeed(player, resource) == 2).map(resource => preludeResourceNames[resource]);
    roundEvent.titleNote = "Player " + player.number + " is an Outlaw and stole " + (taken.length > 0 ? taken.join(", ") : "nothing") + " from the Imperial Trust"
        + (wanted != null && wanted.length > 0 ? " (it's chasing the ambition for " + wanted.join(" and ") + ")" : "") + ". Player " + firstRegent.number + ", the First Regent, loses " + total + " Power.";
    chooseCrisesOrEdicts();
}

function chooseCrisesOrEdicts() {
    const player = roundEvent.player;
    if (!player.isHuman) {
        // From the board (#259): what each would do to it and to its Rivals
        const decision = getCouncilChoice(player);
        roundEvent.choice = decision.choice;
        roundEvent.choiceNote = "Player " + player.number + " (bot) chooses the <b>" + (decision.choice == "edicts" ? "Edicts" : "Crises") + "</b>: " + decision.reason + ".";
        showCouncilSummary();
        return;
    }
    setRoundEventStep("choose");
    const steps = [roundEvent.summitNote, roundEvent.titleNote].filter(note => note != null).map(note => "<div class=\"setstep\"><span class=\"setnum\">&#10003;</span><span>" + note + "</span></div>").join("");
    showCampaignWindow(getRoundEventTitle(), getRoundEventIntro() + "<div class=\"turnsection\">" + steps + "</div>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">Player " + player.number + " chooses</div><div class=\"brseg\">"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"roundEvent.choice = 'crises'; startCrises()\">Crises<small>Blight, Fates, Court</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"roundEvent.choice = 'edicts'; startEdicts()\">Edicts<small>The First Regent governs</small></button></div></div>", player, true);
}

function showCouncilSummary() {
    // A bot resolving the Council: what it did, then on to its choice
    setRoundEventStep("councilSummary");
    const player = roundEvent.player;
    const steps = [roundEvent.summitNote, roundEvent.titleNote, roundEvent.choiceNote].map(note => "<div class=\"setstep\"><span class=\"setnum\">&#10003;</span><span>" + note + "</span></div>").join("");
    showCampaignWindow(getRoundEventTitle(), getRoundEventIntro() + "<div class=\"turnsection\">" + steps + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"" + (roundEvent.choice == "edicts" ? "startEdicts()" : "startCrises()") + "\">OK: resolve the " + (roundEvent.choice == "edicts" ? "Edicts" : "Crises") + "</button>", player, true);
}

// A bot's choice at the Council (#259): the Crises or the Edicts, from the board. Each side adds up
// what it would do to the bot against what it would do to its Rivals (the leader counts more). The
// Court Crises' dice aren't rolled yet, so those that use them count by their chances. A Crisis the
// app can't foresee counts nothing. Close calls keep the old rule: the First Regent governs

const councilWeights = {
    destroyed: 1, damaged: 0.4, imperial: 0.3, rival: 0.5, leader: 1,
    resource: [0.4, 0.8, 1.2], rivalResource: 0.4,
    empireFallsFirst: 3, empireFallsRegent: 1.5, empireFallsOutlaw: 0.5, defectorShip: 0.6,
    demand: [0.4, 0.8, 1.2], favor: 0.4, weapon: [0.2, 0.5, 1], foundry: 0.3, firstRegentGain: 0.5,
    closeCall: 0.3
};

function getCouncilChoice(player) {
    const crises = getCrisesFactors(player);
    const edicts = getEdictsFactors(player);
    const sum = factors => factors.reduce((total, factor) => total + factor.value, 0);
    const crisesValue = sum(crises), edictsValue = sum(edicts);
    // The biggest reason for the side it picks: good on that side, or bad on the other
    const reasonFor = (mine, other) => mine.filter(factor => factor.value > 0).concat(other.filter(factor => factor.value < 0).map(factor => ({ ...factor, value: -factor.value })))
        .sort((a, b) => b.value - a.value)[0];
    if (Math.abs(crisesValue - edictsValue) < councilWeights.closeCall) {
        const choice = isFirstRegent(player) ? "edicts" : "crises";
        return { choice: choice, crises: crisesValue, edicts: edictsValue,
            reason: (choice == "edicts" ? "as First Regent, it governs the Empire" : isRegent(player) ? "it isn't First Regent, so the Edicts would mostly serve someone else" : "as an Outlaw it pays nothing to the Empire")
                + (crises.length + edicts.length > 0 ? " (neither would change much for it)" : "") };
    }
    const choice = crisesValue > edictsValue ? "crises" : "edicts";
    const reason = choice == "crises" ? reasonFor(crises, edicts) : reasonFor(edicts, crises);
    return { choice: choice, crises: crisesValue, edicts: edictsValue, reason: reason != null ? reason.text : "it comes out better for it" };
}

function getRivalWeight(player, rival) {
    return rival === getLeader(player) ? councilWeights.leader : councilWeights.rival;
}

function addHitLoss(into, outcome) {
    // From hitPieces: ships destroyed, and fresh ones left damaged (hits turn fresh ones damaged
    // first, then destroy damaged ones, so those destroyed beyond the damaged ones were fresh)
    const destroyed = outcome.before.fresh + outcome.before.damaged - outcome.after.fresh - outcome.after.damaged;
    into.destroyed += destroyed;
    into.damaged += Math.max(outcome.before.fresh - outcome.after.fresh - Math.max(destroyed - outcome.before.damaged, 0), 0);
}

function getBlightStepHtml(item) {
    // One system's Blight Crisis (board.js applyBlightCrises) as a step to tick: its hits, the system as a
    // chip, then what to change on the table, a line each
    const ships = (count, imperial) => count + (imperial ? " Imperial ship" : " ship") + (count == 1 ? "" : "s");
    const changeLines = change => {
        const imperial = change.who == "imperial";
        const symbol = getGameIcon(imperial ? "imperial" : "ships");
        const who = imperial ? "" : getPlayerTag(getPlayer(change.who)) + " ";
        if (change.flagship != null) { return getStepLine(symbol, who + "<b>Flagship</b>: " + change.flagship); }
        return [change.destroyDamaged > 0 ? getStepLine(symbol, who + "<b>Destroy " + ships(change.destroyDamaged, imperial) + "</b> (damaged)") : "",
            change.destroyFresh > 0 ? getStepLine(symbol, who + "<b>Destroy " + ships(change.destroyFresh, imperial) + "</b> (fresh: 2 hits" + (change.destroyFresh == 1 ? "" : " each") + ")") : "",
            change.damage > 0 ? getStepLine(symbol, who + "<b>Damage " + ships(change.damage, imperial) + "</b>") : ""].join("");
    };
    return getTickStep("<div class=\"stephead\">" + item.hits + " HIT" + (item.hits == 1 ? "" : "S") + " <i class=\"bi bi-virus\"></i></div><div class=\"stepchips\">" + getStepChip(item.id) + "</div>" + item.changes.map(changeLines).join(""));
}

function getBlightLosses() {
    // What the Blight Crises would do, without changing the board (board.js applyBlightCrises):
    // { imperial: { destroyed, damaged }, players: { number: { destroyed, damaged } } }
    const result = { imperial: { destroyed: 0, damaged: 0 }, players: {} };
    const add = addHitLoss;
    getSystemIds().filter(id => hasBlight(id) && !isProtectedFromBlight(id)).forEach(id => {
        const system = getSystem(id);
        const hits = system.blight.fresh * 3 + system.blight.damaged;
        const imperial = hitPieces({ ...system.imperial }, hits);
        add(result.imperial, imperial);
        if (imperial.left == 0) { return; }
        Object.keys(system.ships).map(Number).forEach(number => {
            result.players[number] = result.players[number] || { destroyed: 0, damaged: 0 };
            add(result.players[number], hitPieces({ ...getShips(id, number) }, imperial.left));
        });
    });
    return result;
}

function getCrisesFactors(player) {
    // What the Crises would do: [{ value, text }], good for it positive
    const w = councilWeights;
    const factors = [];
    const rivals = players.filter(other => other !== player);
    const name = other => "Player " + other.number;
    const ships = count => count + " ship" + (count == 1 ? "" : "s");
    // The Blight Crises: exactly, from the board
    const blight = getBlightLosses();
    const loss = item => item == null ? 0 : item.destroyed * w.destroyed + item.damaged * w.damaged;
    const own = blight.players[player.number];
    if (loss(own) > 0) { factors.push({ value: -loss(own), text: "the Blight would hit " + ships(own.destroyed + own.damaged) + " of its own" }); }
    rivals.forEach(rival => {
        const theirs = blight.players[rival.number];
        if (loss(theirs) > 0) { factors.push({ value: loss(theirs) * getRivalWeight(player, rival), text: "the Blight would hit " + ships(theirs.destroyed + theirs.damaged) + " of " + name(rival) + "'s" }); }
    });
    const imperialLoss = loss(blight.imperial);
    if (imperialLoss > 0) {
        factors.push({ value: (isRegent(player) ? -1 : 1) * imperialLoss * w.imperial,
            text: isRegent(player) ? "it would keep the Empire's ships from the Blight" : "the Blight would hit " + (blight.imperial.destroyed + blight.imperial.damaged) + " Imperial ships" });
    }
    // Merchant League's Crisis: the resources on it are discarded
    players.filter(holdsMerchantLeague).forEach(holder => {
        const league = getLeague(holder);
        const count = Object.values(league).reduce((total, value) => total + value, 0);
        if (count == 0) { return; }
        if (holder === player) {
            const value = Object.entries(league).reduce((total, [resource, value]) => total + value * w.resource[getResourceNeed(player, resource)], 0);
            factors.push({ value: -value, text: "it would keep the " + count + " resource" + (count == 1 ? "" : "s") + " on its Merchant League" });
        } else {
            factors.push({ value: count * w.rivalResource * getRivalWeight(player, holder), text: "the Crises would discard the " + count + " resource" + (count == 1 ? "" : "s") + " on " + name(holder) + "'s Merchant League" });
        }
    });
    const inCourt = number => courtMarket.some(entry => entry.number == number);
    // Extortion: for each resource type, whoever has the most (all of them, if tied) discards 1
    if (inCourt(334)) {
        preludeResources.forEach(resource => {
            const most = Math.max(...players.map(other => other[resource + "Value"] || 0));
            if (most == 0) { return; }
            players.filter(other => (other[resource + "Value"] || 0) == most).forEach(other => {
                if (other === player) { factors.push({ value: -w.resource[getResourceNeed(player, resource)], text: "Extortion would take 1 " + preludeResourceNames[resource] + " from it" }); }
                else { factors.push({ value: w.rivalResource * getRivalWeight(player, other), text: "Extortion would take 1 " + preludeResourceNames[resource] + " from " + name(other) }); }
            });
        });
    }
    // Empire Falls: if ▲ is rolled (1 in 3), all Regents become Outlaws
    if (inCourt(330)) {
        const regents = rivals.filter(isRegent).length;
        if (isRegent(player)) { factors.push({ value: -(isFirstRegent(player) ? w.empireFallsFirst : w.empireFallsRegent) / 3, text: "Empire Falls could make it an Outlaw" + (isFirstRegent(player) ? " and end its time as First Regent" : "") }); }
        else if (regents > 0) { factors.push({ value: regents * w.empireFallsOutlaw / 3, text: "Empire Falls could make its Rivals Outlaws too" }); }
    }
    // Navy Reprisal: each Imperial ship hits 1 ship of each Outlaw in its system
    if (inCourt(332)) {
        players.filter(other => !isRegent(other)).forEach(outlaw => {
            const hit = { destroyed: 0, damaged: 0 };
            getSystemIds().forEach(id => {
                const imperial = getImperial(id).fresh + getImperial(id).damaged;
                const theirs = getShips(id, outlaw.number);
                if (imperial == 0 || theirs.fresh + theirs.damaged == 0) { return; }
                addHitLoss(hit, hitPieces({ ...theirs }, imperial));
            });
            if (loss(hit) == 0) { return; }
            if (outlaw === player) { factors.push({ value: -loss(hit), text: "Navy Reprisal would hit " + ships(hit.destroyed + hit.damaged) + " of its own" }); }
            else { factors.push({ value: loss(hit) * getRivalWeight(player, outlaw), text: "Navy Reprisal would hit " + ships(hit.destroyed + hit.damaged) + " of " + name(outlaw) + "'s" }); }
        });
    }
    // Imperial Defectors: in the rolled cluster (1 in 6), the earliest Outlaw's ships replace the Imperial ships
    if (inCourt(333)) {
        const outlaw = getTurnOrder().find(other => !isRegent(other));
        const imperial = getSystemIds().reduce((total, id) => total + getImperial(id).fresh + getImperial(id).damaged, 0);
        if (outlaw != null && imperial > 0) {
            const expected = imperial / mapClusterCount;
            if (outlaw === player) { factors.push({ value: expected * w.defectorShip, text: "Imperial Defectors could turn Imperial ships into its own" }); }
            else {
                factors.push({ value: -expected * w.defectorShip * getRivalWeight(player, outlaw), text: "Imperial Defectors could turn Imperial ships into " + name(outlaw) + "'s" });
                if (isRegent(player)) { factors.push({ value: -expected * w.imperial, text: "Imperial Defectors could cost the Empire ships" }); }
            }
        }
    }
    // The Blight Speaker in Act III wants the Blight to destroy pieces (campaign/blightspeaker.js)
    const hunger = getHungerFactor(player);
    if (hunger != null) { factors.push(hunger); }
    return factors;
}

function getEdictsFactors(player) {
    // What the Edicts would do: Govern the Imperial Reach (its Demand and Action) and the Fates' Edicts
    const w = councilWeights;
    const factors = [];
    const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    if (firstRegent != null) {
        const policy = policyNames[campaign.policy];
        if (firstRegent === player) {
            // It governs: what it would choose (enforce now, or change for later)
            const value = Math.max(getPolicyValue(player, campaign.policy).value, 0);
            if (value > 0) { factors.push({ value: value, text: "as First Regent, it would enforce " + policy.replace(/^A /, "a ") }); }
        } else {
            // The First Regent's gain is a Rival's
            const gain = Math.max(getPolicyValue(firstRegent, campaign.policy).value, 0);
            if (gain > 0) { factors.push({ value: -gain * w.firstRegentGain * getRivalWeight(player, firstRegent), text: "the Edicts would serve Player " + firstRegent.number + ", the First Regent" }); }
            if (isRegent(player)) {
                const item = getDemandPlan().find(entry => entry.player === player);
                if (item != null && item.kind != null) {
                    const need = preludeResources.includes(item.kind) ? getResourceNeed(player, item.kind) : 0;
                    factors.push({ value: -w.demand[need], text: "the Demand would take 1 " + getDemandWord(item.kind) + " from it" + (need == 2 ? ", which it needs" : "") });
                } else if (item != null && item.favor) {
                    factors.push({ value: -w.favor, text: "the Demand would take 1 of its agents as a Favor" });
                }
            }
        }
        // The Imperial Action for the Regents
        if (isRegent(player)) {
            if (campaign.policy == "peace" && getCityBonus(player) > 0) { factors.push({ value: getCityBonus(player), text: "Celebrate Regency would give it " + getCityBonus(player) + " Power" }); }
            if (campaign.policy == "war") { factors.push({ value: w.weapon[getResourceNeed(player, "weapons")], text: "Distribute Arms would give it a Weapon" }); }
        }
        if (campaign.policy == "peace") {
            players.filter(other => other !== player && isRegent(other) && other !== firstRegent && getCityBonus(other) > 0)
                .forEach(other => factors.push({ value: -getCityBonus(other) * getRivalWeight(player, other), text: "Celebrate Regency would give Player " + other.number + " " + getCityBonus(other) + " Power" }));
        }
    }
    // Peace Dividends (the Peacekeeper, campaign/peacekeeper.js)
    factors.push(...getDividendFactors(player));
    // Use Imperial Foundries: the holder of Imperial Officers turns its ships at its starports Imperial
    if ((campaign.edicts || []).includes(55)) {
        const holder = players.find(other => (other.guildCards || []).includes(201));
        if (holder === player && typeof getBotFoundries == "function") {
            const count = getBotFoundries(player);
            const admiral = campaign.act == 1 && hasFate(player, 7) && isRegent(player) && isWinningAnAmbition(player);
            if (count > 0 && admiral) { factors.push({ value: count * (1 + w.foundry), text: "Use Imperial Foundries would advance its objective" }); }
        }
    }
    return factors;
}

// The event and number dice (rulebook p.13, p.18). Each face of the event die has the Crisis or
// Edict symbol and a planet symbol

function rollEventDice() {
    return { crisis: Math.random() < 0.5, symbol: rollPlanetSymbol(), cluster: rollNumberDie() };
}

function getDiceHtml(dice) {
    return "<span class=\"die\">" + (dice.crisis ? "<i class=\"bi bi-asterisk\"></i>" : "<i class=\"bi bi-file-earmark-text\"></i>") + "&nbsp;" + planetSymbols[dice.symbol] + "</span><span class=\"die\">" + dice.cluster + "</span>";
}

function rollEvent() {
    roundEvent.dice = rollEventDice();
    roundEvent.choice = roundEvent.dice.crisis ? "crises" : "edicts";
    showRolledEvent();
}

function showRolledEvent() {
    // Saved with the dice, so a reload shows the same roll
    setRoundEventStep("rolled");
    const player = roundEvent.player;
    const note = roundEvent.summitNote != null ? "<p class=\"small mb-2\">" + roundEvent.summitNote + "</p>" : "";
    showCampaignWindow(getRoundEventTitle(), getRoundEventIntro() + note
        + "<div class=\"turnsection\"><div class=\"turnlabel\">The app rolled</div><div class=\"mb-1\">" + getDiceHtml(roundEvent.dice) + "</div>"
        + "<div><b>" + (roundEvent.dice.crisis ? "Crises." : "Edicts.") + "</b>" + (roundEvent.dice.crisis ? " Rolled cluster " + roundEvent.dice.cluster + ", rolled symbol " + planetSymbols[roundEvent.dice.symbol] + "." : "") + "</div></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"" + (roundEvent.dice.crisis ? "startCrises()" : "startEdicts()") + "\">Resolve the " + (roundEvent.dice.crisis ? "Crises" : "Edicts") + "</button>", player, true);
}

function chooseRequisitionSystem(player) {
    // An Empire-controlled system, one with its pieces first (it Commands the ships there); with
    // none, one of its starports
    const empire = getSystemIds().filter(isEmpireControlled).sort((a, b) => Number(hasLoyalPiece(b, player.number)) - Number(hasLoyalPiece(a, player.number)));
    if (empire.length > 0) { return empire[0]; }
    const port = getBoardBuildings(player.number, "starport")[0];
    return port != null ? port.system : null;
}

// Crises (rulebook p.18): the Blight, then Fate cards, then the Court's Vox cards left to right

function startCrises() {
    // The Court Crises use the dice: rolled now, unless just rolled for an Event card
    if (roundEvent.dice == null) { roundEvent.dice = rollEventDice(); }
    setRoundEventStep("crises");
    const dice = roundEvent.dice;
    const step = (text, note) => "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\"><span>" + text + (note ? "<small>" + note + "</small>" : "") + "</span></label>";
    // Passage Storms has its own step (campaign/gatewraith.js)
    const vox = courtMarket.map(entry => getCourtCard(entry.number)).filter(card => card != null && card.crisis != null && card.number != passageStormsNumber)
        // Once for both copies of Rumors Spread: the first flips the Rumors, so the second does nothing
        .filter((card, index, all) => all.findIndex(other => other.number == card.number) == index);
    const fillDice = text => text.replace(/the rolled cluster/g, "cluster " + dice.cluster).replace(/the rolled symbol/g, "the rolled symbol (" + planetSymbols[dice.symbol] + ")");
    // The Blight Crises on the app's board, once (#85 stage 7c): what to change on the table
    // Stone-Speakers' Crises mid-turn are their own (campaign/fatebots.js)
    const key = campaign.act + ":" + roundNumber + ":" + turnNumber + (roundEvent.kind == "stone" ? ":stone" + roundEvent.player.number : "");
    if (campaign.blightCrisis == null || campaign.blightCrisis.key != key) {
        // The Naturalist's Blight Society first: a human Naturalist is asked (campaign/cfates.js)
        const society = getBlightSocietyChoice();
        if (society == null) { showBlightSocietyChoice(); return; }
        // Imperial Protectors: none in systems the Empire controls (campaign/blightcards.js)
        const guarded = getProtectedSystems();
        campaign.blightCrisis = { key: key, systems: applyBlightCrises(society.systems.concat(guarded)), society: society, guarded: guarded };
        // The Survivalist's Protect Against the Blight: each Blight Crisis at a planet with a Bunker (#292)
        countBunkerCrises(campaign.blightCrisis.systems.map(item => item.id));
        // Blight Hunger (the Blight Speaker, Act III): the pieces the Blight destroyed go on it (acttwo.js)
        if (typeof feedBlightHunger == "function") { campaign.blightCrisis.hunger = feedBlightHunger(campaign.blightCrisis.systems); }
        // Players' Golems flip Awake (the Golems card, Golem Hearth's Crisis)
        if (typeof flipGolemsAwake == "function") { flipGolemsAwake(); }
        // Populist Demands in the Court: the declared ambition marker of highest Power goes back to
        // Available Ambitions (#258). The card stays in the Court: its Crisis doesn't bury it
        if (courtMarket.some(entry => entry.number == 101)) {
            const returned = returnHighestDeclaredMarker();
            campaign.blightCrisis.populist = returned == null ? "No ambition is declared, so there's no marker to return."
                : "The app returned " + capitalise(returned.ambition) + "'s " + returned.marker.join("/") + " marker to Available Ambitions"
                    + (returned.stillDeclared ? ": " + capitalise(returned.ambition) + " keeps its other marker." : ": " + capitalise(returned.ambition) + " is no longer declared.")
                    + " Do the same on the table.";
        }
        // The Court's other Crises the app can carry out: on its board, and the bots' choices (campaign/campvox.js, #269)
        campaign.blightCrisis.court = applyCourtCrises(dice);
        // Librarians' Crisis: a bot holder attaches it now; a human player chooses below (campaign/fatedeals.js)
        if (typeof applyBotLibrariansCrisis == "function") { campaign.blightCrisis.librarians = applyBotLibrariansCrisis(); }
        // Claims of Nobility's (campaign/warden.js)
        campaign.blightCrisis.claims = applyBotClaimsCrisis();
        players.forEach(syncPanelFromBoard);
        SaveAllSettings();
    }
    // Done by the app: ticked already, with what to do on the table
    const doneStep = (text, note, extra = "") => "<div class=\"setstep\"><span class=\"setnum\">&#10003;</span><span>" + text + (note ? "<small>" + tagPlayerNames(note) + "</small>" : "") + extra + "</span></div>";
    const fateCards = getTurnOrder().flatMap(player => getPlayerGuildCards(player).filter(card => card != null && card.crisis != null).map(card => ({ player: player, card: card })));
    const hit = campaign.blightCrisis.systems.filter(item => item.lines.length > 0);
    // Each system as a step to tick (the user's mock-up): its hits, the system as a chip, then what to
    // change on the table, a line each. A save from before keeps its words
    const blightStep = item => item.changes == null ? step(getSystemName(item.id) + " &middot; " + item.hits + " hit" + (item.hits == 1 ? "" : "s"), tagPlayerNames(item.lines.join(". ")))
        : getBlightStepHtml(item);
    const blightHtml = hit.length > 0
        ? hit.map(blightStep).join("")
        : "<p class=\"small mb-0\">The Blight hits nothing" + ((campaign.blightCrisis.guarded || []).length > 0 ? " else" : ": no ships share a system with it") + ".</p>";
    showCampaignWindow("Crises", "<p class=\"mb-2\">Resolve these in order on the table and tick each one. Dice: " + getDiceHtml(dice) + "</p>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">1 &middot; Blight Crises</div>"
        + ((campaign.blightCrisis.guarded || []).length > 0 ? doneStep("Imperial Protectors", getProtectorsText(campaign.blightCrisis.guarded)) : "")
        + getBlightSocietyStepHtml(doneStep)
        + "<div class=\"small text-secondary mb-2\">The app has dealt the hits on its board (each fresh Blight 3, each damaged 1; Imperial ships first, then every player's ships there, fresh before damaged). Change the table to match:</div>"
        + blightHtml
        + (campaign.blightCrisis.hunger != null ? doneStep("Blight Hunger", campaign.blightCrisis.hunger) : "") + "</div>"
        // The Fate cards players hold with a Crisis, by name (#269). Merchant League's the app does
        + "<div class=\"turnsection\"><div class=\"turnlabel\">2 &middot; Fate Crises, in turn order</div>"
        + (typeof getLibrariansBotCrisisHtml == "function" ? getLibrariansBotCrisisHtml(doneStep) : "")
        + getClaimsCrisisHtml(doneStep)
        + (fateCards.length > 0 ? fateCards.map(item => item.card.number == librariansNumber ? getLibrariansCrisisHtml(item.player)
            : item.card.number == 203 ? doneStep(item.card.name + " (Player " + item.player.number + ")", "The app discards all resources on it when you press Done.")
            : step(item.card.name + " (Player " + item.player.number + ")", fillDice(item.card.crisis))).join("") : (campaign.blightCrisis.librarians != null || getClaimsCrisisHtml(doneStep) != "" ? "" : "<p class=\"small mb-0\">None of the Fate cards held has a Crisis.</p>")) + "</div>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">3 &middot; Court Crises, left to right</div>"
        + (vox.length > 0 ? vox.map(card => getCourtCrisisHtml({ ...card, crisis: fillDice(card.crisis) }, campaign.blightCrisis.court || {}, step, doneStep)).join("") : "<p class=\"small mb-0\">No Vox cards in the Court (that the app knows of).</p>")
        // The Gate Wraith's Passage Storms, on the app's board (campaign/gatewraith.js)
        + tagPlayerNames(getPassageStormsCrisisHtml())
        + "<p class=\"small text-secondary mt-1 mb-0\">A card that leaves the Court returns its agents, and the Court is refilled.</p></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"finishCrises()\">" + (roundEvent.kind == "stone" ? "Done: the turn ends" : "Done: on to scoring") + "</button>", roundEvent.player, true);
}

function finishCrises() {
    // Human players' choices first: Diplomatic Fiasco's discards and Song of Freedom's city (campaign/campvox.js)
    if (!applyHumanCrisisChoices()) { return; }
    // Passage Storms: hit, then under the top card of the Court deck (campaign/gatewraith.js)
    finishPassageStormsCrisis();
    // The Court's Vox cards that leave after their Crisis. Council Intrigue's agents go onto the Council
    // (Populist Demands and Song of Freedom stay)
    // Navy Reprisal and Imperial Defectors are buried after theirs (campvox.js)
    const leaving = [102, 103, 105, 332, 333].concat(fateVoxLeaving, (campaign.blightCrisis != null && campaign.blightCrisis.court != null && campaign.blightCrisis.court.leaving) || []);
    // Merchant League's Crisis: discard all resources on it (negotiation.js)
    clearLeaguesInCrisis();
    const council = getCouncilEntry();
    const intrigue = courtMarket.find(entry => entry.number == 102);
    if (intrigue != null && council != null) {
        setCouncilInSession();
        Object.entries(intrigue.agents).forEach(([number, count]) => { council.agents[number] = (council.agents[number] || 0) + count; });
        intrigue.agents = {};
    }
    const gone = [...new Set(courtMarket.filter(entry => leaving.includes(entry.number)).map(entry => getCourtCard(entry.number).name))];
    // With both copies of Rumors Spread in the Court, the first flips the Rumors, and the second stays
    let rumorsGone = false;
    courtMarket = courtMarket.filter(entry => !leaving.includes(entry.number) || (entry.number == rumorsSpreadNumber && (rumorsGone || !(rumorsGone = true))));
    if (gone.length > 0) { showMessageToast("Crises", gone.join(", ") + " left the Court. Add the replacements in the Court window."); }
    if (roundEvent.kind == "stone") { finishStoneSpeakersCrises(); return; }
    finishRoundEvent();
}

// Edicts (rulebook p.20-21), lowest number first: Guild Envoys Depart (2 players), then Govern the
// Imperial Reach

function startEdicts() {
    roundEvent.edictStep = players.length == 2 ? "envoys" : "govern";
    showEdicts();
}

function showEdicts() {
    setRoundEventStep("edicts");
    if (roundEvent.edictStep == "envoys") { showGuildEnvoys(); return; }
    showGovern();
}

function showGuildEnvoys() {
    const bare = courtMarket.filter(entry => getCourtCard(entry.number).type == "guild" && Object.values(entry.agents).every(count => count == 0));
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">00 &middot; Guild Envoys Depart</div>"
        + "<p class=\"mb-1\">Bury all Guild cards in the Court with no agents on them, then refill the Court.</p>"
        + "<p class=\"small mb-0\">" + (isMarketKnown() ? (bare.length > 0 ? "That's " + bare.map(entry => getCourtCard(entry.number).name).join(", ") + "." : "There are none.") : "") + "</p></div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"applyGuildEnvoys()\">Done: next Edict</button>", roundEvent.player, true);
}

function applyGuildEnvoys() {
    const before = courtMarket.length;
    courtMarket = courtMarket.filter(entry => !(getCourtCard(entry.number).type == "guild" && Object.values(entry.agents).every(count => count == 0)));
    if (courtMarket.length < before) { showMessageToast("Edicts", "Add the replacements in the Court window."); }
    roundEvent.edictStep = "govern";
    SaveAllSettings();
    showEdicts();
}

const policyDemands = {
    peace: { resources: ["relics", "psionics"], fromSelf: true, words: "1 Relic or Psionic from each Regent, even the First Regent" },
    escalation: { resources: ["materials", "fuel", "weapons"], fromSelf: true, words: "1 Material, Fuel or Weapon from each Regent, even the First Regent" },
    war: { resources: ["trophies", "captives"], fromSelf: false, words: "1 Trophy or Captive (not Imperial or Regent pieces) from each Rival Regent" }
};
const policyActions = {
    peace: "Celebrate Regency: each Regent gains the bonus city Power shown on all uncovered city slots on their player board.",
    escalation: "Requisition Ships: place 2 fresh Imperial ships in an Empire-controlled system (if none, at a Loyal starport).",
    war: "Distribute Arms: give 1 Weapon to each Regent from the supply (if it's empty, from the Imperial Trust)."
};

function getDemandWord(kind) {
    return { trophies: "Trophy", captives: "Captive" }[kind] || preludeResourceNames[kind];
}

function getDemandPlan(policy = campaign.policy) {
    // Who pays what. The First Regent takes the kind the payer has most of
    const firstRegent = getPlayer(campaign.firstRegent);
    const demand = policyDemands[policy];
    return players.filter(player => getCampaignPlayer(player).title == "regent" && (demand.fromSelf || player !== firstRegent)).map(player => {
        // Not Weapons frozen on Arsenal Keepers (cardstores.js)
        const kind = demand.resources.slice().sort((a, b) => getSpendable(player, b) - getSpendable(player, a))[0];
        if (getSpendable(player, kind) > 0) { return { player: player, kind: kind }; }
        if (player === firstRegent) { return { player: player, kind: null }; }
        return { player: player, kind: null, favor: true };
    });
}

function showGovern() {
    const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    if (firstRegent == null) {
        showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">03 &middot; Govern the Imperial Reach</div><p class=\"mb-0\">There's no First Regent, so no one governs.</p></div>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"afterGovern()\">Next</button>", null, true);
        return;
    }
    const demand = policyDemands[campaign.policy];
    const plan = getDemandPlan();
    const describe = item => item.kind != null ? "Player " + item.player.number + " gives 1 " + getDemandWord(item.kind)
        : (item.favor ? "Player " + item.player.number + " has none: the First Regent takes 1 of their agents as a Favor" : "Player " + item.player.number + " (First Regent) has none to add");
    const intro = "<div class=\"turnsection\"><div class=\"turnlabel\">03 &middot; Govern the Imperial Reach</div>"
        + "<div class=\"policy\"><b class=\"t\">" + policyNames[campaign.policy] + "</b><br><b>Demand:</b> " + demand.words + ".<br><b>Action:</b> " + policyActions[campaign.policy] + "</div>";
    if (!firstRegent.isHuman) {
        // A bot enforces the Policy, unless it would gain little and another would serve it better next time
        const decision = choosePolicyForBot(firstRegent);
        const reasons = "<ul class=\"small mb-0\">" + decision.reasons.map(reason => "<li>" + reason + "</li>").join("") + "</ul>";
        if (decision.change != null) {
            showCampaignWindow("Edicts", intro + "<p class=\"mt-2 mb-1\">Player " + firstRegent.number + " (bot) is First Regent. It <b>changes the Policy to " + capitalise(decision.change) + "</b>:</p>" + reasons + "</div>"
                + "<p class=\"small\">Then any other Edicts in the rules booklet, in number order.</p>"
                + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"changePolicy('" + decision.change + "')\">OK</button>", firstRegent, true);
            return;
        }
        // What to move on the table, a line each to tick off (the user's mock-up)
        const step = item => getTickStep(item.kind != null
            ? getStepLine(getGameIcon(item.kind), getPlayerTag(item.player) + " <b>gives 1 " + getDemandWord(item.kind) + "</b>" + (item.kind == "trophies" || item.kind == "captives" ? " to Player " + firstRegent.number : " to the Imperial Trust"))
            : item.favor ? getStepLine("<i class=\"bi bi-person-fill\"></i>", getPlayerTag(item.player) + " has none: <b>1 agent</b> to Player " + firstRegent.number + " as a Favor")
            : getStepLine("<i class=\"bi bi-dash-circle\"></i>", getPlayerTag(item.player) + " (First Regent) has none to add"));
        showCampaignWindow("Edicts", intro + "<p class=\"mt-2 mb-1\">" + getPlayerTag(firstRegent) + " (bot) is First Regent and <b>enforces it</b>. On the table:</p>"
            + plan.map(step).join("") + "<div class=\"mt-2\">" + reasons + "</div></div>"
            + getOutlawChoicesHtml(firstRegent, plan)
            + "<p class=\"small\">Then any other Edicts in the rules booklet, in number order.</p>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"enforcePolicy()\">OK: carry it out</button>", firstRegent, true);
        return;
    }
    // The Peacekeeper's Oath of Peace rules out War (cardstores.js)
    const oath = hasOathOfPeace(firstRegent);
    const others = Object.keys(policyNames).filter(policy => policy != campaign.policy && !(oath && policy == "war"));
    showCampaignWindow("Edicts", intro + "<p class=\"mt-2 mb-1\">Player " + firstRegent.number + " is First Regent: enforce this Policy, or change it (the new one takes effect next time).</p>"
        + "<ul class=\"small mb-2\">" + plan.map(item => "<li>" + describe(item) + "</li>").join("") + "</ul>"
        + (getOutlawChoicesHtml(firstRegent, plan) != "" ? "</div>" + getOutlawChoicesHtml(firstRegent, plan) + "<div class=\"turnsection\">" : "")
        + (oath && campaign.policy == "war" ? "" : "<button type=\"button\" class=\"btn btn-primary w-100 mb-2\" onclick=\"enforcePolicy()\">Enforce " + policyNames[campaign.policy].replace(/^A /, "a ") + "</button>")
        + (oath ? "<p class=\"small mb-2\"><b>Oath of Peace:</b> you can't enforce War, or change to it.</p>" : "")
        + "<div class=\"brseg\">" + others.map(policy => "<button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"changePolicy('" + policy + "')\">Change<small>to " + capitalise(policy) + "</small></button>").join("") + "</div></div>"
        + "<p class=\"small\">Then any other Edicts in the rules booklet, in number order.</p>", firstRegent, true);
}

// A Rival Regent with nothing to give: the First Regent takes an agent as a Favor, or, with none
// left, may make them an Outlaw (rulebook p.21). The app can't count agents on the table, so it asks

function getOutlawReason(firstRegent, rival) {
    // Why a bot First Regent would make this Rival an Outlaw, or null. They're ahead of it or close
    // behind on Power, or its Fate gains from Outlaws (the Admiral in Act II); not while its own
    // grand ambition wants no Outlaws (the Steward in Act III)
    if (hasFate(firstRegent, 1) && campaign.act == 3) { return null; }
    if (hasFate(firstRegent, 7) && campaign.act == 2) { return "its Fate, the Admiral, advances for Outlaw pieces it takes as Trophies"; }
    if (rival.powerValue >= firstRegent.powerValue - outlawPowerGap) {
        return rival.powerValue > firstRegent.powerValue ? "they're ahead of it on Power (" + rival.powerValue + " to its " + firstRegent.powerValue + ")"
            : "they're close behind it on Power (" + rival.powerValue + " to its " + firstRegent.powerValue + ")";
    }
    return null;
}
const outlawPowerGap = 3;

function getOutlawChoicesHtml(firstRegent, plan) {
    const choice = (number, value, label, note, checked) => "<input type=\"radio\" class=\"btn-check\" name=\"outlawChoice" + number + "\" id=\"outlawChoice" + number + value + "\" value=\"" + value + "\"" + (checked ? " checked" : "") + ">"
        + "<label class=\"btn btn-outline-secondary\" for=\"outlawChoice" + number + value + "\">" + label + "<small>" + note + "</small></label>";
    return plan.filter(item => item.favor).map(item => {
        const rival = item.player;
        const words = demandWordsFor(campaign.policy);
        if (!firstRegent.isHuman) {
            const reason = getOutlawReason(firstRegent, rival);
            if (reason == null) { return ""; }
            return "<div class=\"turnsection\"><div class=\"turnlabel\">Player " + rival.number + " has no " + words + "</div><p class=\"small mb-2\">Does Player " + rival.number + " have an agent left in their supply? If not, Player " + firstRegent.number + " (bot) <b>makes them an Outlaw</b>: " + reason + ".</p>"
                + "<div class=\"brseg\">" + choice(rival.number, "favor", "Has agents", "Take 1 as a Favor", true) + choice(rival.number, "outlaw", "None left", "Make them an Outlaw", false) + "</div></div>";
        }
        return "<div class=\"turnsection\"><div class=\"turnlabel\">Player " + rival.number + " has no " + words + "</div><p class=\"small mb-2\">Take 1 of their agents as a Favor. If they have none left in their supply, you may make them an Outlaw.</p>"
            + "<div class=\"brseg brseg3\">" + choice(rival.number, "favor", "Has agents", "Take 1 as a Favor", true) + choice(rival.number, "none", "None left", "Stays a Regent", false) + choice(rival.number, "outlaw", "None left", "Make an Outlaw", false) + "</div></div>";
    }).join("");
}

function demandWordsFor(policy) {
    return policyDemands[policy].resources.map(getDemandWord).join(" or ");
}

function getOutlawChoice(rival) {
    // "favor" (the default), "none" or "outlaw"
    const checked = document.querySelector("input[name=outlawChoice" + rival.number + "]:checked");
    return checked != null ? checked.value : "favor";
}

// What a Policy is worth to the First Regent, from its side (the user, 2026-11-27; rulebook p.20-21):
// - its Imperial Trust: resources collected go there, and count for its ambitions (tycoon, keeper, empath)
//   only, so by how much it needs them; a Weapon there counts for none
// - what it pays itself: a resource it can no longer spend, though it still counts in the Trust
// - draining Rival Regents: more for what they need, and more from the leader; Trophies and Captives
//   (War) go to its own boxes; a Favor is an agent it can call in at a Summit
// - the Imperial Action: what it gains against the best a Rival Regent gains; its Fate's bonus
const policyWeights = {
    trust: [0.3, 0.8, 1.5], trustWeapon: 0.2, ownLoss: [0.4, 0.8, 1.2],
    drain: 0.3, drainNeeded: 0.5, drainLeader: 1.5, boxes: [0.5, 1.5], favor: 0.4,
    weapon: [0.3, 0.8, 1.5], escalation: 0.5, escalationOutlaw: 0.5,
    changeMargin: 0.5, govern: 0.5
};

function getPolicyValue(firstRegent, policy) {
    const w = policyWeights;
    const plan = getDemandPlan(policy);
    const leader = getLeader(firstRegent);
    const rivals = players.filter(player => player !== firstRegent && isRegent(player));
    const notes = [];
    let value = 0;
    // The Demand
    let trust = 0, own = 0, drain = 0, boxes = 0;
    plan.forEach(item => {
        if (item.kind == null) { return; }
        const need = preludeResources.includes(item.kind) ? getResourceNeed(firstRegent, item.kind) : 0;
        if (item.kind == "trophies" || item.kind == "captives") {
            // To its own boxes: for Warlord or Tyrant
            const ambition = item.kind == "trophies" ? "warlord" : "tyrant";
            boxes += w.boxes[declaredAmbitions.includes(ambition) && isChasingAmbition(firstRegent, ambition) ? 1 : 0];
        } else {
            trust += item.kind == "weapons" ? w.trustWeapon : w.trust[need];
        }
        if (item.player === firstRegent) { own -= w.ownLoss[need]; return; }
        const theirNeed = preludeResources.includes(item.kind) ? getResourceNeed(item.player, item.kind) : 0;
        drain += (w.drain + (theirNeed == 2 ? w.drainNeeded : 0)) * (item.player === leader ? w.drainLeader : 1);
    });
    const favors = plan.filter(item => item.favor).length;
    value += trust + own + drain + boxes + favors * w.favor;
    const pieces = plan.filter(item => item.kind != null).length;
    notes.push(pieces == 0 && favors == 0 ? "the Demand collects nothing"
        : "the Demand collects " + pieces + " piece" + (pieces == 1 ? "" : "s") + (favors > 0 ? " and " + favors + " Favor" + (favors == 1 ? "" : "s") : "")
            + (own < 0 ? ", 1 of them its own" : "") + (drain > 0 ? ", draining its Rivals" + (plan.some(item => item.player === leader && item.kind != null) ? " and the leader" : "") : ""));
    // The Imperial Action
    let action = 0;
    if (policy == "peace") {
        const mine = getCityBonus(firstRegent), best = Math.max(0, ...rivals.map(getCityBonus));
        action = mine - best;
        notes.push(mine == 0 && best == 0 ? "Celebrate Regency gives no one any Power yet (no uncovered city slots with a bonus)"
            : "Celebrate Regency gives it " + mine + " Power" + (rivals.length > 0 ? ", and its Rival Regents up to " + best : ""));
    } else if (policy == "war") {
        const mine = w.weapon[getResourceNeed(firstRegent, "weapons")], best = Math.max(0, ...rivals.map(rival => w.weapon[getResourceNeed(rival, "weapons")]));
        action = mine - best;
        notes.push("Distribute Arms gives every Regent a Weapon" + (getResourceNeed(firstRegent, "weapons") == 2 ? ", and it wants one" : ""));
    } else {
        // Imperial ships help a Regent most against Outlaws
        const outlaws = players.some(player => player !== firstRegent && !isRegent(player));
        action = w.escalation + (outlaws ? w.escalationOutlaw : 0);
        notes.push("Requisition Ships adds 2 Imperial ships" + (outlaws ? ", which defend it against Outlaws" : ""));
    }
    value += action;
    // What its Fate makes it worth, such as the Steward filling the Imperial Trust (steering.js)
    const fate = getSteerPolicyBonus(firstRegent, policy, plan);
    if (fate != null) { value += fate.value; notes.push(fate.note); }
    // Peace Dividends and Empire Balks at Peace, the same chapter (peacekeeper.js)
    const peace = getDividendPolicy(firstRegent, policy);
    if (peace != null) { value += peace.value; notes.push(peace.note); }
    return { policy: policy, value: value, now: peace != null ? peace.value : 0, pieces: pieces, favors: favors, actionNote: notes.join("; ") };
}

function getPolicyFutureCount() {
    // How many more times the Policy is likely to be governed: the chapters left in this Act, about one
    // in two of them (an Event or the Council), and a little for the next Act
    const left = Math.max((chaptersInAct[campaign.act] || 4) - roundNumber, 0);
    return left * policyWeights.govern + (campaign.act < 3 ? policyWeights.govern / 2 : 0);
}

function choosePolicyForBot(firstRegent) {
    // Enforce: what the current Policy gives now and later. Change: nothing now, a better Policy later
    // (the user, 2026-11-27). It changes when that comes out clearly ahead
    const future = getPolicyFutureCount();
    const current = getPolicyValue(firstRegent, campaign.policy);
    const others = Object.keys(policyNames).filter(policy => policy != campaign.policy)
        .map(policy => getPolicyValue(firstRegent, policy)).sort((a, b) => b.value - a.value);
    const enforce = current.value * (1 + future);
    // A new Policy already counts for the Edicts that follow it
    const change = others[0].value * future + others[0].now;
    // Its reasons in words: the worths stay hidden (the user, 2026-11-27)
    const lines = [current].concat(others).map(result => "<b>" + capitalise(result.policy) + "</b>" + (result.policy == campaign.policy ? " now" : " next time") + ": " + result.actionNote + ".");
    if (change > enforce + policyWeights.changeMargin) {
        return { change: others[0].policy, reasons: lines.concat("Changing gives up this chapter's Demand, but " + capitalise(others[0].policy) + " serves it better for the rest of the Act.") };
    }
    return { change: null, reasons: lines.concat(future == 0 ? "This is the last chapter, so changing gains it nothing." : "Enforcing serves it at least as well as a change.") };
}

function changePolicy(policy) {
    campaign.policy = policy;
    showMessageToast("Edicts", "Put " + policyNames[policy] + " on top of the Govern the Imperial Reach cards.");
    // Then the Fates' Edicts (fatebots.js)
    afterGovern();
}

function enforcePolicy() {
    const firstRegent = getPlayer(campaign.firstRegent);
    const notes = [];
    // What to change on the table, a line each to tick, for a human First Regent (#290, mock-up F1)
    const lines = [];
    const line = (icon, html) => lines.push(getStepLine(icon, html));
    const outlaws = players.filter(player => !isRegent(player));
    getDemandPlan().forEach(item => {
        if (item.kind == null) {
            if (item.favor) {
                const choice = getOutlawChoice(item.player);
                if (choice == "outlaw") {
                    applyTitle(item.player.number, "outlaw");
                    notes.push("Player " + item.player.number + " has no agents left: Player " + firstRegent.number + " makes them an Outlaw. Flip their title.");
                    line("<i class=\"bi bi-person-x\"></i>", getPlayerTag(item.player) + " has no agents left: <b>flip their title to Outlaw</b>");
                } else if (choice == "none") {
                    notes.push("Player " + item.player.number + " has no agents left to give, and stays a Regent");
                    line("<i class=\"bi bi-dash-circle\"></i>", getPlayerTag(item.player) + " has no agents left to give, and stays a Regent");
                } else {
                    const favors = getCampaignPlayer(firstRegent).favors;
                    favors[item.player.number] = (favors[item.player.number] || 0) + 1;
                    notes.push("Player " + firstRegent.number + " takes a Favor from Player " + item.player.number);
                    line("<i class=\"bi bi-person-fill\"></i>", getPlayerTag(item.player) + " has none: <b>1 of their agents</b> to " + getPlayerTag(firstRegent) + " as a Favor");
                }
            } else {
                line("<i class=\"bi bi-dash-circle\"></i>", getPlayerTag(item.player) + " (First Regent) has none to add");
            }
            return;
        }
        adjustCounter(item.player, item.kind, -1);
        // Arsenal Keepers: the First Regent may place a Weapon for the Trust there instead
        const toArsenal = item.kind == "weapons" && item.player !== firstRegent && hasArsenal(firstRegent);
        const toBoxes = toArsenal || item.kind == "trophies" || item.kind == "captives";
        if (toBoxes) { adjustCounter(firstRegent, item.kind, 1); } else { campaign.trust[item.kind] += 1; }
        notes.push("Player " + item.player.number + " gives 1 " + getDemandWord(item.kind));
        line(getGameIcon(item.kind), getPlayerTag(item.player) + " <b>gives 1 " + getDemandWord(item.kind) + "</b>" + (toBoxes ? " to " + getPlayerTag(firstRegent) : " to the Imperial Trust") + (toArsenal ? ", onto <b>Arsenal Keepers</b>" : ""));
    });
    if (outlaws.length > 0) {
        line("<i class=\"bi bi-dash-circle\"></i>", outlaws.map(getPlayerTag).join(" and ") + (outlaws.length == 1 ? " is an Outlaw: they give" : " are Outlaws: they give") + " nothing");
    }
    // The Imperial Action
    const regents = players.filter(player => getCampaignPlayer(player).title == "regent");
    if (campaign.policy == "peace") {
        regents.forEach(player => {
            const bonus = getCityBonus(player);
            if (bonus > 0) { setPlayerPower(player, player.powerValue + bonus); notes.push("Player " + player.number + " gains " + bonus + " Power"); line(getGameIcon("power"), getPlayerTag(player) + " <b>gains " + bonus + " Power</b>"); }
        });
        if (!regents.some(player => getCityBonus(player) > 0)) { line("<i class=\"bi bi-dash-circle\"></i>", "No Regent has an uncovered city slot with a bonus: no Power gained"); }
    } else if (campaign.policy == "war") {
        regents.forEach(player => {
            if (getResourceSupply("weapons") > 0) { adjustCounter(player, "weapons", 1); notes.push("Player " + player.number + " gains 1 Weapon"); line(getGameIcon("weapons"), getPlayerTag(player) + " <b>gains 1 Weapon</b> from the supply"); }
            else if (campaign.trust.weapons > 0) { campaign.trust.weapons -= 1; adjustCounter(player, "weapons", 1); notes.push("Player " + player.number + " gains 1 Weapon from the Trust"); line(getGameIcon("weapons"), getPlayerTag(player) + " <b>gains 1 Weapon</b> from the Imperial Trust"); }
            // A bot with no room returns what it needs least (#167)
            const room = returnOverCapacity(player);
            if (room != null) { notes.push(room); line("<i class=\"bi bi-arrow-return-left\"></i>", tagPlayerNames(room)); }
        });
    } else {
        // On the app's board (#85 stage 7c): a bot First Regent chooses an Empire system where it has
        // pieces if it can; a human one chooses in a window (below)
        if (!firstRegent.isHuman) {
            const where = chooseRequisitionSystem(firstRegent);
            // As many as the Empire has left (#303)
            const count = Math.min(2, getImperialSupply());
            if (where != null && count > 0) {
                const imperial = getImperial(where);
                setImperial(where, imperial.fresh + count, imperial.damaged);
                notes.push("Player " + firstRegent.number + " places " + count + " fresh Imperial ship" + (count == 1 ? "" : "s") + " at " + getSystemName(where) + (count < 2 ? ", all that's left" : ""));
                imperialShipsPlaced(count, "Requisition Ships");
            } else if (count == 0) { notes.push("The Empire has no ships left to place"); }
        }
    }
    players.forEach(showCampaignPanel);
    // A human First Regent: what changed, to do on the table, then where the requisitioned ships go
    // (#290, mock-up F1). A bot's was listed before it enforced
    if (firstRegent.isHuman) {
        const left = Math.min(2, getImperialSupply());
        const requisition = campaign.policy == "escalation" && left > 0 && getRequisitionPlaces(firstRegent).length > 0;
        if (requisition) { line(getGameIcon("imperial"), "<b>" + left + " fresh Imperial ship" + (left == 1 ? "" : "s") + "</b>: you choose where next"); }
        else if (campaign.policy == "escalation" && left == 0) { line(getGameIcon("imperial"), "The Empire has no ships left to place"); }
        const enforced = { lines: lines, requisition: requisition };
        if (roundEvent != null) { roundEvent.enforced = enforced; }
        showEnforced(enforced);
        return;
    }
    SaveAllSettings();
    if (notes.length > 0) { showMessageToast(policyNames[campaign.policy], notes.join("<br>")); }
    afterGovern();
}

function showEnforced(enforced) {
    // Saved, so a reload shows it again without enforcing twice
    setRoundEventStep("enforced");
    const firstRegent = getPlayer(campaign.firstRegent);
    if (enforced == null) { enforced = roundEvent.enforced; }
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">03 &middot; Govern the Imperial Reach</div>"
        + "<div class=\"policy\"><b class=\"t\">" + policyNames[campaign.policy] + "</b><br><b>Demand:</b> " + policyDemands[campaign.policy].words + ".<br><b>Action:</b> " + policyActions[campaign.policy] + "</div>"
        + "<p class=\"mt-2 mb-1\">" + getPlayerTag(firstRegent) + " enforces it. The app has changed the panels. On the table:</p>"
        + enforced.lines.map(html => getTickStep(html)).join("") + "</div>"
        + "<p class=\"small\">Then any other Edicts in the rules booklet, in number order.</p>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"" + (enforced.requisition ? "showRequisition(getPlayer(campaign.firstRegent))" : "afterGovern()") + "\">"
        + (enforced.requisition ? "Next: place the Imperial ships" : "Next") + "</button>", firstRegent, true);
}

function getRequisitionPlaces(player) {
    // Empire-controlled systems, or with none, its Loyal starports
    const empire = getSystemIds().filter(isEmpireControlled);
    return empire.length > 0 ? empire : getBoardBuildings(player.number, "starport").map(port => port.system);
}

function showRequisition(player) {
    // Requisition Ships for a human First Regent: where the 2 fresh Imperial ships go (#85 stage 7c)
    setRoundEventStep("requisition");
    const empire = getSystemIds().some(isEmpireControlled);
    const places = getRequisitionPlaces(player);
    const option = id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(id) + "\" id=\"requisition_" + id + "\" onclick=\"placeRequisition('" + id + "')\">" + getSystemName(id)
        + "<small class=\"d-block text-secondary\">" + tagPlayerNames(getPiecesText(id) || "Empty") + "</small></button>";
    // "Edict:" so it's clear what the window is for (the user, #290)
    const left = Math.min(2, getImperialSupply());
    showCampaignWindow("Edict: Requisition Ships", "<p class=\"mb-2\">Place <b>" + left + " fresh Imperial ship" + (left == 1 ? "</b> (the last one)" : "s</b>") + " in " + (empire ? "an Empire-controlled system" : "one of your starports (there are no Empire-controlled systems)") + ". Where do they go?</p>"
        + "<div class=\"d-grid gap-2\">" + places.map(option).join("") + "</div>", player, true);
}

function placeRequisition(id) {
    const imperial = getImperial(id);
    const count = Math.min(2, getImperialSupply());
    setImperial(id, imperial.fresh + count, imperial.damaged);
    imperialShipsPlaced(count, "Requisition Ships");
    players.forEach(syncPanelFromBoard);
    SaveAllSettings();
    showMessageToast(policyNames[campaign.policy], "Player " + campaign.firstRegent + " places " + count + " fresh Imperial ship" + (count == 1 ? "" : "s") + " at " + getSystemName(id));
    afterGovern();
}
