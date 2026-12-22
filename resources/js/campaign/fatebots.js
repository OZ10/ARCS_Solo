// Blighted Reach campaign (#85), Phase 3: Fates in play. Each Fate's starting cards go on the panel,
// objectives the app can work out move by themselves, an objectives window follows scoring, and
// each Fate's Resolution card is spelled out in the Intermission. The bots learn each "A" Fate in
// turn: Admiral, Partisan, Advocate, Steward, Founder, Caretaker, Believer, Magnate. The Magnate
// advances in Summit deals (negotiation.js).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Fate Guild cards, numbered 200 and up here. They're protected: they can't be stolen
const fateGuildCards = [
    new CourtCard(201, "Imperial Officers", "guild", "weapons", 0,
        "Bury this if you're an Outlaw. You ignore the Presence and Movement Laws: you can act with any Imperial ships, and you control all Empire-controlled systems on your turn.",
        { protected: true, code: "F7 02", buryIfOutlaw: true }),
    new CourtCard(202, "Honor Guard", "guild", "weapons", 0,
        "Your Weapon Guild cards can't be stolen while you have any Weapons.",
        { protected: true, code: "F7 05" }),
    new CourtCard(203, "Informants", "guild", "psionics", 0,
        "Spy (Influence): Once per turn, give your highest action card to a Rival. They give you their highest action card (it can be the same card).",
        { protected: true, code: "F6 02", replacesActions: [{ name: "Spy", replaces: "influence" }] }),
    new CourtCard(204, "Guild Investigators", "guild", "psionics", 0,
        "Recover (Move): Attach the topmost Guild card from the Court discard pile to a Court card with no agents on it.",
        { protected: true, code: "F4 02", replacesActions: [{ name: "Recover", replaces: "move" }] }),
    new CourtCard(205, "Guild Overseers", "guild", "relics", 0,
        "To use actions on Guild cards, you must be first or second for a declared ambition. When Secured: Take any 1 Guild card from the Court deck or discard pile.",
        { protected: true, code: "F4 03" }),
    new CourtCard(206, "Dealmakers", "guild", "psionics", 0,
        "Bargain (Secure): Choose a Court card that a Rival could secure. They secure it but return the agents they would capture. You influence once for each agent they had on the card, then you secure once.",
        { protected: true, code: "F1 03", replacesActions: [{ name: "Bargain", replaces: "secure" }] }),
    new CourtCard(207, "Parade Fleets", "guild", "fuel", 0,
        "When you declare an ambition, you may place 2 fresh ships at a Free city. Then, if you are a Regent, you may become an Outlaw.",
        { protected: true, code: "F2 02" }),
    new CourtCard(208, "Stone-Speakers", "guild", "materials", 0,
        "When you declare an ambition, you may end your turn: take any Golems from your Rivals, then roll the event die and resolve the Crises if they're rolled (not the Edicts).",
        { protected: true, code: "F5 04" }),
    new CourtCard(209, "Faithful Disciples", "guild", "relics", 0,
        "If you play a Faithful action card and declare an ambition you're winning, gain one more action pip.",
        { protected: true, code: "F8 02" }),
    new CourtCard(210, "Merchant League", "guild", "fuel", 0,
        "Crisis: Discard all resources on this card. When you declare an ambition, you may gain any 2 resources and place them here. They're frozen, except for Transfer Asset in Summits.",
        { protected: true, code: "F3 02", crisis: "Discard all resources on Merchant League." }),
    // Gained by a Resolution or an Act II setup (campaign/courtdeck.js, #284, #285)
    new CourtCard(211, "Prospectors", "guild", "materials", 0,
        "You may build cities on any planets whose type's Monopoly you don't have (you don't need Loyal pieces there).",
        { protected: true, code: "F3 22" }),
    new CourtCard(212, "Spore Ships", "guild", "psionics", 0,
        "Your Catapult moves aren't ended by Blight. Spawn (Build): Damage 1 fresh Blight you control to place 1 damaged Blight in the same system.",
        { protected: true, code: "F13 02" }),
    new CourtCard(213, "The Prophet", "guild", "psionics", 0,
        "Prelude: You may discard 1 non-Event action card to place this next to a played Faithful card (even face down). When the round ends, draw that card into your hand and take this back.",
        { protected: true, code: "F8 25" }),
    new CourtCard(214, "Librarians", "guild", "relics", 0,
        "Crisis: The holder attaches this to a Court card. After you secure a card, you may draw 1 lore card and attach it to the card that refilled the Court.",
        { protected: true, code: "F5 13", crisis: "Whoever holds Librarians attaches it to a Court card." }),
    new CourtCard(215, "Pirate Fleet", "guild", "weapons", 0,
        "When attacking, you may collect raid dice even with no defending buildings or Flagships. Then you may only steal resources, at most 1 for each damaged defending ship.",
        { protected: true, code: "F12 03" }),
    new CourtCard(216, "Arsenal Keepers", "guild", "weapons", 0,
        "When you take a Weapon, you may place it here (even one for the Imperial Trust). They're frozen; raid cost 2 keys each.",
        { protected: true, code: "F15 03" }),
    new CourtCard(217, "Sycophants", "guild", "weapons", 0,
        "When you Provoke Outrage, keep this card, and you may place 2 fresh ships at a planet of the Outrage type once per turn. Prelude: You may discard this to place 3 ships in a system you control.",
        // Kept on Outrage, and its Prelude like Skirmishers' (#292)
        { protected: true, code: "F11 02", keepOnOutrage: true, prelude: true, placesShips: true }),
    new CourtCard(218, "Mind Managers", "guild", "psionics", 0,
        "Manipulate (Influence): Choose a Rival you have a Captive of. Look at their hand, take 1 card, and give them any card.",
        { protected: true, code: "F10 06" }),
    // Gained at an Act III setup (#291)
    new CourtCard(219, "Happy Hosts", "guild", "weapons", 0,
        "Pacify (Secure): Capture all damaged ships you control except Loyal ones. When Captives are returned in scoring, you may keep 1 Captive per Banner that you control or is uncontrolled.",
        { protected: true, code: "F10 12", replacesActions: [{ name: "Pacify", replaces: "secure" }] }),
    new CourtCard(220, "Freedom Fighters", "guild", "weapons", 0,
        "Incite Revolt (Battle): In a system with a fresh Free city, destroy all damaged Rival and Imperial ships, ignoring the Imperial Truce Law. Don't take Trophies.",
        { protected: true, code: "F2 27", replacesActions: [{ name: "Incite Revolt", replaces: "battle" }] }),
    new CourtCard(221, "Spore Guides", "guild", "psionics", 0,
        "Seed (Build): Roll the number die. For each Loyal agent you choose to return from the Court, change the roll by 1 (\"6\" wraps to \"1\" and vice versa). In the rolled cluster, place 1 damaged Blight in a system with no Blight.",
        { protected: true, code: "F21 03", replacesActions: [{ name: "Seed", replaces: "build" }] }),
    new CourtCard(222, "The Arbiter", "guild", "relics", 0,
        "At the start of scoring, you may give any number of your Trophies, Captives, and resources to Rivals, up to their number of empty resource slots. Pieces Loyal to that Rival return to their supply.",
        { protected: true, code: "F24 03" })
];

// Fate Guild cards gained at the Act II setup (#284)
const actTwoSetupCards = { 5: [214], 11: [217], 12: [215], 13: [212], 15: [216] };
// And at the Act III setup (#291): Founder, Hegemon, Overlord, Naturalist, Conspirator (its own copy of
// the base Farseers, counted in the Court deck by courtdeck.js), Judge
const actThreeSetupCards = { 2: [220], 10: [219], 17: [217], 21: [221], 23: [17], 24: [222] };
const setupCardsByAct = { 2: actTwoSetupCards, 3: actThreeSetupCards };
// The setups' Outrage in Act II (#304: the Pacifist and the Peacekeeper clear theirs first) and Act III
// (#292). And the Edicts they add to the rules booklet. covers: the sentence of the setup it does (setup.js)
const fateSetupOutrage = {
    2: { 14: { clear: true, covers: "Clear all your Outrage" }, 15: { clear: true, provoke: ["weapons"], covers: "Clear all your Outrage" } },
    3: { 19: { provoke: ["relics"], covers: "Provoke Relic Outrage" }, 20: { provoke: ["fuel", "materials"], covers: "Provoke Outrage of" } }
};
// Rebuke of the Empaths (60, the Pacifist): campaign/acttwo.js. laterFateEdictsVersion goes up when
// more are added, so games set up before get them (courtdeck.js giveMissedSetupCards)
// Advocate's Demand (45, the Advocate's Act II): campaign/fatedeals.js. It stays for Act III while the
// Advocate is in play; a failed Act II scraps it (courtdeck.js actTwoResolutions)
// Lords Gain Power (80, the Warden's Act III): campaign/fiefs.js
// Call for Armistice (25) and Mass Call for Armistice (26), the Founder's: campaign/commonwealth.js
// Imperial Quorum (2) and Imperial Sponsor (5), the Steward's: campaign/steward.js. With Imperial Sponsor, Govern
// with Authority takes the place of Govern the Imperial Reach
const laterFateEdicts = { 2: { 1: [2], 2: [25], 4: [45] }, 3: { 1: [2, 5], 2: [26], 4: [45], 5: [10], 14: [60], 15: [34, 35], 16: [80], 17: [65], 18: [85], 19: [70], 24: [15] } };
const laterFateEdictsVersion = 7;

// Fates the bots aren't dealt yet. None since bots negotiate in Summits (the Magnate, negotiation.js)
const botsNotDealt = [];

// What the app knows of each Fate beyond fates.js:
// cards       - Fate Guild cards gained at setup (on the panel)
// edicts      - Edicts added to the rules booklet at setup, resolved after Govern the Imperial Reach
// other       - other cards and rules it adds, listed on the panel
// resolution  - its Resolution card: { completed, failed, gain (Guild cards), scrapEdicts (on a fail) }
// taught      - the bots play towards its objective
const fateRules = {
    1: { cards: [206], other: ["Imperial Authority"], taught: true, resolution: { completed: "Add Council Intrigue (05), Tax Collectors (06) and Hunter Squads (07) to the Court deck. Add Imperial Protectors (08) to the rules booklet. Scrap Empire Falls (09) and 2 Lesser Regents (10-11).",
        failed: "Scrap Council Intrigue, Tax Collectors, Hunter Squads and Imperial Protectors (05-08). Add Empire Falls (09), 2 Lesser Regents (10-11) and Dealmakers (03) to the Court deck.", loseOnFail: [206] } },
    2: { cards: [207], taught: true, resolution: { completed: "Gain Book of Liberation (04). Add 3 Political Intrigue (05-07) to the Court deck. Put 2 Construction Union (08-09) and 2 Admin Union (10-11) behind the next Resolution card (23).",
        failed: "Scrap Book of Liberation and 3 Political Intrigue (04-07). Add 2 Construction Union and 2 Admin Union (08-11) to the Court deck." } },
    3: { cards: [210], taught: true, resolution: { completed: "Add Elder Broker (04), Relic Fence (05) and Prison Wardens (06) to the Court deck. Put the 5 Cartels (07-11) behind the next Resolution card (21). If Mining or Shipping Interest is in the Court discard, add it to the Court deck.",
        failed: "Scrap Elder Broker, Relic Fence and Prison Wardens (04-06). Add the 5 Cartels (07-11) to the Court deck." } },
    4: { cards: [204, 205], taught: true,
        resolution: { completed: "Add Guild Overseers (03), the 5 Liaisons (05-09) and Diplomatic Fiasco (10) to the Court deck. Scrap Guild Struggle (11).",
            failed: "Add Guild Overseers to the Court deck. For each Guild suit you have more of than each Rival, add its Liaison; scrap the rest. Scrap Diplomatic Fiasco. Add Guild Struggle to the Court deck.", lose: [205] } },
    5: { cards: [208], other: ["Golem Beacon", "Golem Hearth", "Golems", "Golem Actions"], taught: true, resolution: { completed: "Scrap Golem Beacon. Put all the Golems on the map onto Golem Hearth. Add 1 random lore card for each player and the 4 Unstable cards (08-11) to the Court deck.",
        failed: "Scrap Golem Beacon. Add Stone-Speakers to the Court deck. Scrap the Golems on the map. Add the Unstable cards matching Golems still in play; scrap the rest.", loseOnFail: [208] } },
    6: { cards: [203], other: ["Partisan Seizing"], taught: true,
        resolution: { completed: "Add the 5 Loyal cards (05-09) to the Court deck. Gain Galactic Bards (10). Scrap Spacing Union (11), Arms Union (12) and 2 Outrage Spreads (13-14).",
            failed: "Scrap the 5 Loyal cards (05-09). Add Galactic Bards, Spacing Union, Arms Union and 2 Outrage Spreads (10-14) to the Court deck. Scrap Partisan Seizing and clear your Outrage.", gain: [25], failClearsOutrage: true } },
    8: { cards: [209], other: ["Spreading the Faith", "Faithful Cards", "Pluralistic Faith"], taught: true,
        resolution: { completed: "Gain The Young Light (16). Add Plot to Kidnap (17) to the Court deck. Scrap Spreading the Faith, The Prodigal One (18) and Secret Order (19). Add the Faithful cards left in your stack to the Court deck.",
            failed: "Scrap Spreading the Faith, The Young Light and Plot to Kidnap. Add The Prodigal One and Secret Order to the Court deck. Add the Faithful cards left in your stack to the Court deck.", gain: [320] } },
    7: { cards: [201], edicts: [55], other: ["Use Imperial Foundries (Edict 55)"], taught: true,
        resolution: { completed: "Gain Honor Guard (05). Add 2 Rogue Admirals (06-07) and 2 Court Enforcers (08-09) to the Court deck. Scrap 2 Imperial Defectors (10-11).",
            failed: "Scrap Use Imperial Foundries. Scrap Honor Guard and 2 Rogue Admirals (05-07). Add 2 Court Enforcers and 2 Imperial Defectors (08-11) to the Court deck.", gain: [202], scrapEdicts: [55] } }
};

// What losing one of its Fate's own Guild cards to Outrage costs a bot, over any other Guild card (slots.js
// getOutrageCardCost): they can't be won back, and its objective is often built on them
const ownFateCardWorth = 3;

function isOwnFateCard(player, number) {
    const fate = getFateNumber(player), rules = fateRules[fate] || {};
    return fate != null && [].concat(rules.cards || [], (rules.resolution || {}).gain || [], actTwoSetupCards[fate] || [], actThreeSetupCards[fate] || []).includes(number);
}

registerCampaignHook("guildCardWorth", (player, card) => isOwnFateCard(player, card.number) ? ownFateCardWorth : undefined);

function getFateNumber(player) {
    return (campaign == null || campaign.players[player.number] == null) ? null : campaign.players[player.number].fate;
}

function hasFate(player, number) {
    return getFateNumber(player) == number;
}

function isWinningAnAmbition(player) {
    return declaredAmbitions.some(ambition => wouldWinAmbition(player, ambition));
}

registerCampaignHook("courtCard", number => fateGuildCards.find(card => card.number == number));

registerCampaignHook("takeAttached", (player, entry) => {
    // Lore attached to a card the Caretaker secures counts as secured too (caretaker.js); what else is taken goes on
    noteLoreSecured(player, (entry.attached || []).filter(isLoreCourtNumber).length);
    return undefined;
});

// The + list on a player panel (panel.js): its Fate's own setup Guild cards, to put back one the app
// missed (#291)
registerCampaignHook("addableGuildCards", player => {
    const fate = getFateNumber(player);
    if (fate == null) { return undefined; }
    const numbers = [2, 3].flatMap(act => setupCardsByAct[act][fate] || []).concat((fateRules[fate] || {}).cards || []);
    return fateGuildCards.filter(card => numbers.includes(card.number));
});

// Setup: each Fate's starting cards and Edicts (called when the Fates are revealed)

function applyFateSetups(act) {
    campaign.edicts = campaign.edicts || [];
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        state.objectiveStart = state.objective;
        state.objectiveLog = [];
        // The Caretaker shuffles a 4th Event card into the action deck in Act II (events.js)
        if (act == 2 && state.fate == 5) { campaign.extraEvent = true; }
        // "Flip all Sleeping Golems to Awake"
        if (act >= 2 && state.fate == 5) { flipGolemsAwake(); }
        // The Partisan adds Partisan Seizing for everyone (#284); it stays in the rules booklet
        if (act == 2 && state.fate == 6) { campaign.partisanLaw = true; }
        // The setups' Outrage, before the cards they give: Arsenal Keepers is a Weapon card (#304)
        applySetupOutrage(player, act);
        // Act II and III setups' Fate Guild cards (#284, #291)
        if (act >= 2) {
            (setupCardsByAct[act][state.fate] || []).forEach(number => { if (!player.guildCards.includes(number)) { player.guildCards.push(number); } });
            showGuildCardsRow(player);
            campaign.setupCardsGiven = act;
            campaign.setupCardsRechecked = act;
        }
        // Their Edicts: Reach Rejects Overlord (65), Rebuke of the Keepers (70)
        if (act >= 2) { ((laterFateEdicts[act] || {})[state.fate] || []).forEach(number => { if (!campaign.edicts.includes(number)) { campaign.edicts.push(number); } }); campaign.fateEdictsGiven = act; }
        const rules = fateRules[state.fate];
        if (act != 1 || rules == null) { return; }
        (rules.cards || []).forEach(number => { if (!player.guildCards.includes(number)) { player.guildCards.push(number); } });
        (rules.edicts || []).forEach(number => { if (!campaign.edicts.includes(number)) { campaign.edicts.push(number); } });
        // The Believer's 9 Faithful cards, "9" on top
        if (state.fate == 8) { state.faithfulTop = 9; state.wonThisChapter = 0; }
        showGuildCardsRow(player);
    });
    // The Believer's Doctrine and the Magnate's Monopolies (campaign/doctrine.js, monopolies.js)
    setupDoctrine(act);
    setupMonopolies(act);
    // Cards a Fate's setup shuffles into the Court deck (campaign/courtdeck.js, #285)
    applySetupDeck(act);
}

function applySetupOutrage(player, act) {
    // Once for each Act: clearing all Outrage, then Provoking some, discarding those resources and Guild
    // cards (#292, #304). Not the cards this setup gives. Kept for the setup window: state.setupOutrageDone
    const state = getCampaignPlayer(player);
    const setup = (fateSetupOutrage[act] || {})[state.fate];
    if (act < 2 || state.setupOutrage === act) { return; }
    state.setupOutrage = act;
    state.setupOutrageDone = null;
    if (setup == null) { return; }
    const cleared = setup.clear ? (player.outraged || []).slice() : [];
    if (setup.clear) { player.outraged = []; delete player.outrageAgents; showOutrageRow(player); }
    const given = ((setupCardsByAct[act] || {})[state.fate] || []).filter(number => player.guildCards.includes(number));
    player.guildCards = player.guildCards.filter(number => !given.includes(number));
    const provoked = (setup.provoke || []).map(resource => {
        const held = player[resource + "Value"] || 0, before = player.guildCards.slice();
        provokeOutrage(player, resource, false);
        return { resource: resource, count: held, cards: before.filter(number => !player.guildCards.includes(number)).map(number => getCourtCard(number).name) };
    });
    player.guildCards = player.guildCards.concat(given);
    showGuildCardsRow(player);
    state.setupOutrageDone = { act: act, cleared: cleared, provoked: provoked };
}

function getSetupOutrageRows(player, act) {
    // What the setup did to its Outrage, for the table (setup.js)
    const done = getCampaignPlayer(player).setupOutrageDone;
    const setup = (fateSetupOutrage[act] || {})[getFateNumber(player)];
    if (done == null || done.act !== act || setup == null) { return []; }
    const whose = player.isHuman ? "your" : "its";
    const name = resource => getGameIcon(resource) + " " + preludeResourceNames[resource];
    const rows = [];
    if (setup.clear) { rows.push(done.cleared.length > 0 ? "Clear " + whose + " " + done.cleared.map(name).join(" and ") + " Outrage" : "Clear " + whose + " Outrage: " + (player.isHuman ? "you have" : "it has") + " none"); }
    done.provoked.forEach(item => {
        const lost = (item.count > 0 ? [item.count + " " + name(item.resource)] : []).concat(item.cards);
        rows.push("Provoke " + getGameIcon(item.resource) + " <b>" + preludeResourceNames[item.resource] + " Outrage</b>: " + (lost.length > 0 ? "discard " + lost.join(", ") : "nothing to discard"));
    });
    return rows.map(text => ({ player: player.number, text: text, covers: setup.covers, note: false }));
}

function ignoresPresenceLaw(playerNumber) {
    // Imperial Officers (201): its holder acts with any Imperial ships (board.js)
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    return player != null && (player.guildCards || []).includes(201) && isRegent(player);
}

function buryOutlawCards(player) {
    // Some Fate cards are buried when their holder becomes an Outlaw (Imperial Officers, and the
    // Steward's Imperial Authority)
    const state = getCampaignPlayer(player);
    if (hasFate(player, 1) && !(state.buried || []).includes("Imperial Authority")) {
        state.buried = (state.buried || []).concat("Imperial Authority");
        showMessageToast("Player " + player.number + " is an Outlaw", "Bury Imperial Authority.");
    }
    const buried = getPlayerGuildCards(player).filter(card => card.buryIfOutlaw);
    if (buried.length == 0) { return; }
    player.guildCards = player.guildCards.filter(number => !buried.some(card => card.number == number));
    showGuildCardsRow(player);
    showMessageToast("Player " + player.number + " is an Outlaw", "Bury " + buried.map(card => card.name).join(" and ") + ".");
}

// Objectives: moved by the app where it can tell, with a note of why for the objectives window

function advanceObjective(player, amount, reason) {
    const state = getCampaignPlayer(player);
    if (state.objective == null || amount <= 0) { return; }
    const before = state.objective;
    state.objective = Math.max(before - amount, 0);
    state.objectiveLog = (state.objectiveLog || []).concat({ reason: reason, from: before, to: state.objective });
    showCampaignPanel(player);
    SaveAllSettings();
    showMessageToast("Player " + player.number + "'s objective", reason + ": " + before + " &rarr; " + state.objective + (state.objective == 0 ? " (complete)" : ""));
}

function imperialShipsPlaced(count, reason) {
    // The Admiral in Act I: while a Regent and winning an ambition, 1 for each Imperial ship anyone places
    if (campaign.act != 1) { return; }
    players.filter(player => hasFate(player, 7) && isRegent(player) && isWinningAnAmbition(player))
        .forEach(player => advanceObjective(player, count, count + " Imperial ship" + (count == 1 ? "" : "s") + " placed (" + reason + ") while winning an ambition"));
}

registerCampaignHook("afterScoring", carryOn => {
    // What moved this chapter, and what the app needs to be told, then on. Nothing: carry straight on.
    // Acts II and III first count what they can (laterfates.js)
    applyLaterAutoObjectives();
    applyActOneAutoObjectives();
    // Then The Dead Live's ships come back on the Twisted Passage (campaign/gatewraith.js)
    if (typeof applyDeadLive == "function") { applyDeadLive(); }
    // Escape the Reach: once its grand ambitions are counted, the Magnate scraps a Monopoly (monopolies.js)
    // And the Caretaker's, which are to scrap a Lore card and a Golem (caretaker.js)
    const objectives = () => { if (showChapterObjectivesIfAny(carryOn) !== true) { carryOn(); } };
    if (showMonopolyScrap(() => { if (!showCaretakerScrap(objectives)) { objectives(); } })) { return true; }
    if (showCaretakerScrap(objectives)) { return true; }
    return showChapterObjectivesIfAny(carryOn);
});

function showChapterObjectivesIfAny(carryOn) {
    // What moved this chapter and what the app needs to be told; true if the window is shown
    const moved = players.filter(player => (getCampaignPlayer(player).objectiveLog || []).length > 0);
    chapterQuestions = getChapterQuestions().concat(getLaterChapterQuestions()).map(question => ({ ...question, answer: 0 }));
    if (moved.length == 0 && chapterQuestions.length == 0 && (campaign.grandLog || []).length == 0) { resetChapterCounts(); return undefined; }
    chapterCarryOn = carryOn;
    showChapterObjectives();
    return true;
}

let chapterQuestions = [], chapterCarryOn = null;

function applyActOneAutoObjectives() {
    // At the end of a chapter in Act I, what the board can count. The Founder, Defy the Empire's Grip:
    // as an Outlaw, 1 for each system it controls (the First Regent controls the Empire's)
    if (campaign.act != 1) { return; }
    players.filter(player => hasFate(player, 2) && !isRegent(player) && getCampaignPlayer(player).objective > 0).forEach(player => {
        const count = getSystemsControlledBy(player.number).length;
        if (count > 0) { advanceObjective(player, count, count + " system" + (count == 1 ? "" : "s") + " controlled as an Outlaw (Defy the Empire's Grip)"); }
    });
}

function showChapterObjectives() {
    const moved = players.filter(player => (getCampaignPlayer(player).objectiveLog || []).length > 0);
    const rows = moved.map(player => {
        const state = getCampaignPlayer(player);
        const log = state.objectiveLog;
        return "<div class=\"objrow\"><span>Player " + player.number + " &middot; " + getFate(state.fate).name
            + "<small class=\"d-block text-secondary\">" + log.map(entry => entry.reason).join("; ") + "</small></span>"
            + "<span class=\"objdelta\">" + log[0].from + " &rarr; " + log[log.length - 1].to + "</span></div>";
    }).join("");
    const questions = chapterQuestions.map((question, index) => "<div class=\"objrow\"><span>Player " + question.player.number + " &middot; " + getFate(getCampaignPlayer(question.player).fate).name
        + "<small class=\"d-block text-secondary\">" + question.text + "</small></span>"
        + "<span class=\"neutralstep\"><button type=\"button\" onclick=\"stepChapterAnswer(" + index + ", -1)\" aria-label=\"One fewer\"><i class=\"bi bi-dash\"></i></button><b>" + question.answer
        + "</b><button type=\"button\" onclick=\"stepChapterAnswer(" + index + ", 1)\" aria-label=\"One more\"><i class=\"bi bi-plus\"></i></button></span></div>").join("");
    showCampaignWindow("End of chapter " + roundNumber + ": objectives", "<p class=\"mb-2\">The objective markers that moved this chapter" + (questions != "" ? ", and what the app needs to be told" : "") + ". Move them on the Power track to match.</p>"
        + (rows != "" ? "<div class=\"turnsection\"><div class=\"turnlabel\">Worked out by the app</div>" + rows + "</div>" : "")
        + getGrandAmbitionsHtml()
        + (questions != "" ? "<div class=\"turnsection\"><div class=\"turnlabel\">Tell the app</div>" + questions + "</div>" : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"finishChapterObjectives()\">OK</button>", null, true);
}

function getGrandAmbitionsHtml() {
    // The Act III grand ambitions scored this chapter, 0 of 2 included, and why (#319)
    const log = campaign.grandLog || [];
    if (log.length == 0) { return ""; }
    const power = grandAmbitionPower[roundNumber] || grandAmbitionPower[4];
    const rows = log.map(entry => {
        const player = getPlayer(entry.player), state = getCampaignPlayer(player), data = getLaterFate(state.fate, 3);
        const name = data != null && data.grand != null ? data.grand : "Portal Seekers";
        const conditions = data != null && data.conditions != null ? "(1) " + data.conditions[0] + " (2) " + data.conditions[1] : "You control the Portal token.";
        const gain = entry.count == 0 ? 0 : power[entry.count - 1];
        return "<div class=\"objrow\"><span>Player " + player.number + " &middot; " + getFate(state.fate).name + ": <b>" + name + "</b>"
            + "<small class=\"d-block text-secondary\">" + conditions + "</small>" + (entry.why != null ? "<small class=\"d-block\">" + entry.why + "</small>" : "") + "</span>"
            + "<span class=\"objdelta" + (gain == 0 ? " text-secondary" : "") + "\">" + entry.count + " of 2" + (gain > 0 ? "<small class=\"d-block\">+" + gain + " Power</small>" : "<small class=\"d-block text-secondary\">no Power</small>") + "</span></div>";
    }).join("");
    return "<div class=\"turnsection\"><div class=\"turnlabel\">Grand ambitions (one: " + power[0] + " Power, both: " + power[1] + ")</div>" + rows + "</div>";
}

function stepChapterAnswer(index, change) {
    const question = chapterQuestions[index];
    question.answer = Math.min(Math.max(question.answer + change, 0), question.max ?? Infinity);
    showChapterObjectives();
}

function finishChapterObjectives() {
    // Grand ambitions are Power; the rest move objectives
    chapterQuestions.forEach(question => {
        if (question.grand) { applyGrandAmbitions(question.player, question.answer); return; }
        // Or back up the track, such as a human Conspirator's wrong Conspiracies (laterfates.js)
        if (question.back) { if (question.answer > 0) { moveObjectiveBack(question.player, question.answer * (question.multiplier || 1), question.answer + " " + question.reason); } }
        else { advanceObjective(question.player, question.answer * (question.multiplier || 1), question.answer + " " + question.reason); }
        // What the answer changes on the panel, such as the Relics a human Redeemer scraps (laterfates.js)
        if (question.apply != null && question.answer > 0) { question.apply(question.player, question.answer); showCampaignPanel(question.player); }
    });
    chapterQuestions = [];
    resetChapterCounts();
    players.forEach(player => { getCampaignPlayer(player).objectiveLog = []; getCampaignPlayer(player).wonThisChapter = 0; });
    SaveAllSettings();
    closeCampaignWindow();
    const carryOn = chapterCarryOn;
    chapterCarryOn = null;
    whenWindowsClosed(() => setTimeout(carryOn, 0));
}

// The Edicts the Fates add, after Govern the Imperial Reach, lowest number first

function afterGovern() {
    // Imperial Quorum (02) is resolved in place of 03 (endofround.js showGovern)
    const edicts = (campaign.edicts || []).filter(number => number != quorumEdict).sort((a, b) => a - b);
    roundEvent.fateEdicts = edicts;
    nextFateEdict();
}

function nextFateEdict() {
    const number = roundEvent.fateEdicts.shift();
    if (number == null) { finishRoundEvent(); return; }
    // Saved, so a reload comes back to this Edict (endofround.js)
    roundEvent.fateEdict = number;
    setRoundEventStep("fateEdict");
    // Judge Sets Agenda (15) and Captive Release (85): campaign/cfates.js
    if (number == sponsorEdict) { showImperialSponsor(); return; }
    if (number == appetiteEdict) { showGolemsSate(); return; }
    if (number == 15) { showJudgeSetsAgenda(); return; }
    if (number == 20) { showGainMonopolies(); return; }
    if (number == 85) { showCaptiveRelease(); return; }
    if (number == 80) { showLordsGainPower(); return; }
    if (number == 25 || number == 26) { showCallForArmistice(number); return; }
    // The Peacekeeper's (campaign/peacekeeper.js)
    if (number == 34) { showEmpireBalks(); return; }
    if (number == 35) { showPeaceDividends(); return; }
    if (number == 45) { showAdvocatesDemand(); return; }
    if (number == 55) { showImperialFoundries(); return; }
    if (number == 60) { showRebukeOfTheEmpaths(); return; }
    if (number == 65) { showReachRejectsOverlord(); return; }
    if (number == 70) { showRebukeOfTheKeepers(); return; }
    if (number == guildsDecryNumber) { showGuildsDecryTerror(); return; }
    if (number == 90) { showSetDoctrine(); return; }
    nextFateEdict();
}

// The Act III Fates' Edicts (#292, mock-ups M1 and M2). Each is applied once, its result saved with
// the end of the round, so a reload shows it again without applying it twice

function getEdictResult(number, apply) {
    roundEvent.edictResults = roundEvent.edictResults || {};
    if (roundEvent.edictResults[number] == null) { roundEvent.edictResults[number] = apply(); SaveAllSettings(); }
    return roundEvent.edictResults[number];
}

function showEdictSteps(number, name, intro, lines, player = null) {
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + number + " &middot; " + name + "</div>" + intro
        + (lines.length > 0 ? "<p class=\"mt-2 mb-1\">The app has changed the panel. On the table:</p>" + lines.map(line => getTickStep(line)).join("") : "") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"nextFateEdict()\">Next</button>", player, true);
}

const overlordOutrageLoss = { 1: 1, 2: 3, 3: 6, 4: 8, 5: 10 };

function showReachRejectsOverlord() {
    // Edict 65: the Overlord loses Power by its number of Outrage
    const overlord = players.find(player => hasFate(player, 17));
    if (overlord == null) { nextFateEdict(); return; }
    const result = getEdictResult(65, () => {
        const outrage = (overlord.outraged || []).length;
        const loss = overlordOutrageLoss[Math.min(outrage, 5)] || 0;
        const before = overlord.powerValue;
        if (loss > 0) { setPlayerPower(overlord, before - loss); }
        return { outrage: outrage, types: (overlord.outraged || []).map(resource => preludeResourceNames[resource]), loss: loss, before: before };
    });
    const intro = "<div class=\"policy\"><b class=\"t\">The Overlord loses Power for its Outrage</b><br>1 Outrage: 1 &middot; 2: 3 &middot; 3: 6 &middot; 4: 8 &middot; 5: 10</div>"
        + "<p class=\"mt-2 mb-0\">" + getPlayerTag(overlord) + " has <b>" + result.outrage + " Outrage</b>" + (result.outrage > 0 ? " (" + result.types.join(", ") + ")." : ": it loses nothing.") + "</p>";
    showEdictSteps(65, "Reach Rejects Overlord", intro, result.loss > 0 ? [getStepLine(getGameIcon("power"), getPlayerTag(overlord) + " <b>loses " + result.loss + " Power</b> (" + result.before + " &rarr; " + (result.before - result.loss) + ")")] : []);
}

function getKeeperFirstPlace() {
    // Keeper's first-place Power, from its markers
    const group = getDeclaredAmbitionMarkers().find(item => item.ambition == "keeper");
    return group == null ? 0 : group.markers.reduce((sum, marker) => sum + marker[0], 0);
}

function getMostRelics(redeemer) {
    // The player with the most Relics, or null on a tie or with none. The Redeemer can't declare Keeper
    const most = Math.max(...players.map(player => player.relicsValue || 0));
    const top = players.filter(player => (player.relicsValue || 0) == most);
    return most > 0 && top.length == 1 && top[0] !== redeemer ? top[0] : null;
}

function showRebukeOfTheKeepers() {
    // Edict 70: Keeper declared and the Redeemer not winning it: it loses Keeper's first place. Not
    // declared: the player with the most Relics may declare it (a tie: skip)
    const redeemer = players.find(player => hasFate(player, 19));
    if (redeemer == null) { nextFateEdict(); return; }
    const name = "Rebuke of the Keepers";
    if (declaredAmbitions.includes("keeper") || (roundEvent.edictResults || {})[70] != null) {
        const result = getEdictResult(70, () => {
            const winning = wouldWinAmbition(redeemer, "keeper");
            const loss = winning ? 0 : getKeeperFirstPlace();
            const before = redeemer.powerValue;
            if (loss > 0) { setPlayerPower(redeemer, before - loss); }
            const leader = players.find(player => player !== redeemer && wouldWinAmbition(player, "keeper"));
            return { winning: winning, loss: loss, before: before, leader: leader != null ? leader.number : null };
        });
        if (result.declared != null) { showEdictSteps(70, name, "<p class=\"mb-0\">" + result.declared + "</p>", []); return; }
        const intro = "<p class=\"mb-0\">Keeper is declared and " + getPlayerTag(redeemer) + " (Redeemer) " + (result.winning ? "<b>is winning it</b>: nothing happens." : "isn't winning it"
            + (result.leader != null ? ": " + getPlayerTag(getPlayer(result.leader)) + " has the most Relics." : ".")) + "</p>";
        showEdictSteps(70, name, intro, result.loss > 0 ? [getStepLine(getGameIcon("power"), getPlayerTag(redeemer) + " <b>loses " + result.loss + " Power</b>, Keeper's first place (" + result.before + " &rarr; " + (result.before - result.loss) + ")")] : []);
        return;
    }
    const most = getMostRelics(redeemer);
    const next = getNextAmbitionMarker();
    if (most == null || next == null) {
        const why = next == null ? "all the ambition markers are placed" : "no one other than the Redeemer has the most Relics on their own";
        showEdictSteps(70, name, "<p class=\"mb-0\">Keeper isn't declared, and " + why + ": nothing happens.</p>", []);
        return;
    }
    if (!most.isHuman) {
        // A bot with the most Relics declares it: it would win it
        declareKeeperForRebuke(most.number, true);
        return;
    }
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">70 &middot; " + name + "</div>"
        + "<p class=\"mb-2\">Keeper isn't declared. " + getPlayerTag(most) + " has the most Relics (" + most.relicsValue + "), so may declare it now, with the next marker (<b>" + next[0] + "</b> for 1st, <b>" + next[1] + "</b> for 2nd). "
        + getPlayerTag(redeemer) + ", the Redeemer, can't.</p>"
        + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"declareKeeperForRebuke(" + most.number + ", true)\">Declare Keeper<small>Place the next marker</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"declareKeeperForRebuke(" + most.number + ", false)\">Don't<small>Carry on</small></button></div></div>", most, true);
}

function declareKeeperForRebuke(playerNumber, declare) {
    const player = getPlayer(playerNumber);
    getEdictResult(70, () => {
        if (!declare) { return { declared: "Player " + playerNumber + " didn't declare Keeper." }; }
        declaredAmbitions.push("keeper");
        updateAmbitionsDisplay();
        onAmbitionDeclared(player);
        return { declared: "Player " + playerNumber + (player.isHuman ? "" : " (bot)") + " has the most Relics and <b>declares Keeper</b>. Place the next ambition marker on it." };
    });
    if (!player.isHuman && declare) { showEdictSteps(70, "Rebuke of the Keepers", "<p class=\"mb-0\">" + roundEvent.edictResults[70].declared + "</p>", []); return; }
    nextFateEdict();
}

function showImperialFoundries() {
    // Use Imperial Foundries: the holder of Imperial Officers may replace 1 Loyal ship at each of
    // its Loyal starports with an Imperial ship
    // From the board (#259): a human player ticks the starports, a bot's are chosen for it
    const holder = players.find(player => (player.guildCards || []).includes(201));
    if (holder == null || getBoardBuildings(holder.number, "starport").length == 0) { nextFateEdict(); return; }
    showFoundries(holder);
}

function getFoundrySystems(holder) {
    // Its Loyal starports with one of its fresh ships there: where one can become an Imperial ship
    return [...new Set(getBoardBuildings(holder.number, "starport").map(port => port.system))].filter(id => getShips(id, holder.number).fresh > 0);
}

function getBotFoundries(holder) {
    // From the board (#259): one at each starport with its ship there. The Admiral, a Regent winning an
    // ambition, replaces all it can, as each Imperial ship placed advances its objective (Prove Yourself
    // as a New Admiral); otherwise it keeps at least 3 ships of its own
    // No more than the Empire has left (#303)
    const eligible = Math.min(getFoundrySystems(holder).length, getImperialSupply());
    if (campaign.act == 1 && hasFate(holder, 7) && isRegent(holder) && isWinningAnAmbition(holder)) { return eligible; }
    return Math.min(eligible, Math.max(holder.shipsBoardValue - 3, 0));
}

function showFoundries(holder) {
    const eligible = getFoundrySystems(holder);
    const empty = [...new Set(getBoardBuildings(holder.number, "starport").map(port => port.system))].filter(id => !eligible.includes(id));
    const name = id => getSystemName(id);
    let body;
    if (holder.isHuman) {
        // A human player ticks where (#259, mock-up approved): all ticked to start
        const row = id => { const ships = getShips(id, holder.number).fresh;
            return "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\" id=\"foundry-" + id + "\" data-system=\"" + id + "\" checked onchange=\"updateFoundriesButton()\"><span>" + name(id)
                + "<small>" + ships + " of your ship" + (ships == 1 ? "" : "s") + " there: 1 becomes a fresh Imperial ship</small></span></label>"; };
        body = "<p class=\"mb-2\">You hold Imperial Officers: at each of your Loyal starports, you may replace 1 of your ships there with an Imperial ship." + (eligible.length > getImperialSupply() ? " The Empire has only <b>" + getImperialSupply() + "</b> left." : "") + (eligible.length > 0 ? " Tick where:" : "") + "</p>"
            + eligible.map(row).join("")
            + (empty.length > 0 ? "<p class=\"small text-secondary mb-0 mt-1\">Your starport" + (empty.length == 1 ? "" : "s") + " at " + empty.map(name).join(", ") + (empty.length == 1 ? " has" : " have") + " none of your ships there.</p>" : "");
    } else {
        // A bot: from the board, where (#259)
        const replaces = getBotFoundries(holder);
        const where = eligible.slice(0, replaces);
        body = "<p class=\"mb-2\">Player " + holder.number + " holds Imperial Officers: for each of its Loyal starports, it may replace 1 of its ships in that system with an Imperial ship.</p>"
            + "<p class=\"mb-2\">Player " + holder.number + " (bot) replaces <b>" + replaces + "</b>" + (where.length > 0 ? ": 1 of its ships at " + where.map(name).join(", ") + " becomes an Imperial ship" : "")
            + (replaces < eligible.length ? ", keeping enough ships of its own" : "") + ".</p>";
    }
    // Prove Yourself as a New Admiral: each Imperial ship placed advances it (imperialShipsPlaced)
    const admiral = campaign.act == 1 && hasFate(holder, 7) && isRegent(holder) ? declaredAmbitions.find(ambition => wouldWinAmbition(holder, ambition)) : null;
    const objective = getCampaignPlayer(holder).objective;
    const note = admiral == null ? "" : "<div class=\"empirenote mb-2\">Prove Yourself as a New Admiral: " + (holder.isHuman ? "you're" : "it's") + " winning <b>" + capitalise(admiral)
        + "</b>, so each Imperial ship placed advances " + (holder.isHuman ? "your" : "its") + " objective (" + objective + " now).</div>";
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">55 &middot; Use Imperial Foundries</div>" + body + "</div>" + note
        + "<button type=\"button\" id=\"foundriesButton\" class=\"btn btn-primary w-100 mt-1\" onclick=\"applyFoundries(" + holder.number + ")\">OK</button>", holder, true);
    if (holder.isHuman) { updateFoundriesButton(); }
}

function getTickedFoundries() {
    return [...document.querySelectorAll("#campaignBody input[id^='foundry-']:checked")].map(box => box.dataset.system);
}

function updateFoundriesButton() {
    const button = document.getElementById("foundriesButton");
    if (button == null) { return; }
    const count = getTickedFoundries().length;
    button.disabled = count > getImperialSupply();
    button.textContent = button.disabled ? "Only " + getImperialSupply() + " Imperial ship" + (getImperialSupply() == 1 ? "" : "s") + " left" : count == 0 ? "Replace none" : "Replace " + count + " ship" + (count == 1 ? "" : "s");
}

function applyFoundries(playerNumber) {
    const holder = getPlayer(playerNumber);
    // On the board (#259): 1 of its ships at each starport becomes a fresh Imperial ship
    const where = holder.isHuman ? getTickedFoundries().slice(0, getImperialSupply()) : getFoundrySystems(holder).slice(0, getBotFoundries(holder));
    if (where.length > 0) {
        where.forEach(id => { removeShips(id, holder.number, 1); const imperial = getImperial(id); setImperial(id, imperial.fresh + 1, imperial.damaged); });
        syncPanelFromBoard(holder);
        imperialShipsPlaced(where.length, "Use Imperial Foundries");
        SaveAllSettings();
    }
    nextFateEdict();
}

// Battles: the Admiral's Trophies taken with attacking Imperial ships

registerCampaignHook("battleDefenders", () => {
    const attacker = battle.attacker;
    let check = document.getElementById("battleFateCheck");
    if (check != null) { check.remove(); }
    if (!(campaign.act == 1 && hasFate(attacker, 7) && isRegent(attacker))) { return undefined; }
    const note = document.getElementById("battleCampaignNote");
    // A bot's comes from the Imperial ships its battle counts (#238), so no tick of its own: only a
    // human player may tick it, for Imperial ships not counted in the window
    if (!attacker.isHuman) { return undefined; }
    note.insertAdjacentHTML("afterend", "<div class=\"form-check d-flex justify-content-center gap-2 mt-1\" id=\"battleFateCheck\"><input class=\"form-check-input\" type=\"checkbox\" id=\"battleWithImperials\">"
        + "<label class=\"form-check-label small\" for=\"battleWithImperials\">Imperial ships attacked with Player " + attacker.number + " (Admiral: each Trophy advances its objective)</label></div>");
    return undefined;
});

registerCampaignHook("modeChanged", () => {
    if (!campaignMode) {
        const check = document.getElementById("battleFateCheck");
        if (check != null) { check.remove(); }
    }
});

registerCampaignHook("afterBattle", losses => {
    const box = document.getElementById("battleWithImperials");
    const attacker = battle.attacker;
    // Imperial ships counted as attacking in the window (battle.js, #238); a human player's tick too.
    // A bot only with Imperial ships really attacking ("Trophy you take in battle with attacking
    // Imperial ships", the card)
    const withImperials = (attacker.isHuman && box != null && box.checked) || (battle.start != null && (battle.start.impAttFresh || 0) + (battle.start.impAttDamaged || 0) > 0);
    if (!withImperials || campaign.act != 1 || !hasFate(attacker, 7) || !isRegent(attacker)) { return undefined; }
    const trophies = losses.defenderShips + losses.defenderBuildings;
    advanceObjective(attacker, trophies, trophies + " Troph" + (trophies == 1 ? "y" : "ies") + " taken in battle with attacking Imperial ships");
    return undefined;
});

// A bot's choices for its Fate: the Admiral's battle target is in empire.js (battleTargetBonus)

// The Partisan (Fate 6). Sow Division: 1 each time it gets the initiative. Appeal to Your
// Supporters: 2 for each ambition it wins without Outrage of that ambition's resource. Partisan
// Seizing: it can't seize by discarding a second card, but may seize when playing a card by
// Provoking Outrage of a resource it isn't Outraged on. Informants: Spy instead of an Influence

const ambitionOutrageResources = { tycoon: ["fuel", "materials"], tyrant: [], warlord: ["weapons"], keeper: ["relics"], empath: ["psionics"] };

registerCampaignHook("initiativeGained", player => {
    // Sow Division: "each time you get the initiative marker in any way". A seize gets it at once; a
    // Surpass only once the turn ends with it still theirs (the app moves the marker as cards are
    // played, so a Partisan out-surpassed later in the turn never really got it)
    if (campaign == null || campaign.act != 1 || !hasFate(player, 6)) { return undefined; }
    if (hasInitiativeBeenClaimedThisTurn) { advanceObjective(player, 1, "Seized the initiative (Sow Division)"); campaign.sowPending = null; }
    else { campaign.sowPending = player.number; }
    return undefined;
});

function isWinningDeclaredAmbition(player) {
    // First, ahead of each Rival, for any declared ambition (Golem Beacon)
    return declaredAmbitions.some(ambition => ambitionResources[ambition] != null
        && players.filter(other => other !== player).every(other => ambitionResources[ambition](player) > ambitionResources[ambition](other)));
}

// Imperial Authority (the Steward, bury if an Outlaw): "You may tax any cities controlled by the Empire
// like they are Loyal, ignoring the Empire's Presence and Truce Laws. (Don't take Captives.)"
function addImperialAuthorityCities(playerNumber, cities) {
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    if (player == null || campaign == null || campaign.players[playerNumber] == null || !hasFate(player, 1) || !isRegent(player)) { return cities; }
    if ((getCampaignPlayer(player).buried || []).includes("Imperial Authority")) { return cities; }
    const listed = new Set(cities.map(city => city.system + ":" + city.owner));
    const more = getSystemIds().filter(isEmpireControlled).flatMap(id => getBuildings(id, null, "city").filter(city => !listed.has(id + ":" + city.owner))
        .flatMap(city => getCityTypes(id).map(resource => ({ system: id, owner: city.owner, resource: resource, gate: isGate(id), noCapture: true, imperialAuthority: true }))));
    return cities.concat(more);
}

// Ire of the Keepers (the Redeemer) and Ire of the Tycoons (the Guardian), Act III: "You cannot tax
// Loyal cities on Relic (Material and Fuel) planets that you do not control" (#292)
const ireTaxPlanets = { 19: ["relics"], 20: ["materials", "fuel"] };

// Sycophants (the Overlord, Act III; the Breaker, Act II): when its holder Provokes Outrage, it may
// place 2 fresh ships at a planet of that type, once per turn (#292). A bot places them where they
// give it control, or add to its pieces; a setup's Outrage doesn't count (noSycophants)
let noSycophants = false;

function afterOutrageProvoked(player, resource) {
    if (noSycophants || typeof campaign == "undefined" || campaign == null || !(player.guildCards || []).includes(217)) { return; }
    const turn = campaign.act + ":" + roundNumber + ":" + turnNumber;
    if (player.sycophantsTurn == turn) { return; }
    const count = Math.min(2, getShipSupply(player));
    const planets = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource);
    if (count == 0 || planets.length == 0) { return; }
    // A human player chooses where, once the windows open now have closed (mock-up M4)
    if (player.isHuman) { player.sycophantsTurn = turn; queueLeaderWindow(() => showSycophantsWindow(player.number, resource)); return; }
    const n = player.number;
    const rivals = id => players.filter(other => other !== player).reduce((total, other) => total + getShips(id, other.number).fresh, 0) + getImperial(id).fresh;
    const score = id => (getShips(id, n).fresh + count > rivals(id) ? 3 : 0) + (getBuildings(id, n).length > 0 ? 2 : 0) + (getChapterController(id) == n ? -1 : 0) - rivals(id) * 0.5;
    const where = planets.sort((a, b) => score(b) - score(a))[0];
    addShips(where, n, count);
    player.sycophantsTurn = turn;
    syncPanelFromBoard(player);
    showMessageToast("Player " + n + " (bot) · Sycophants", "It Provoked " + preludeResourceNames[resource] + " Outrage, so places " + count + " fresh ship" + (count == 1 ? "" : "s") + " at " + getSystemName(where) + ". Do the same on the table.");
}

function showSycophantsWindow(number, resource) {
    const player = getPlayer(number);
    showCampaignWindow("Sycophants", "<p class=\"mb-2\">You Provoked <b>" + preludeResourceNames[resource] + "</b> Outrage. You keep Sycophants, and may place <b>2 fresh ships</b> at a "
        + preludeResourceNames[resource] + " planet (once a turn). Where?</p>"
        + getPlanetChoicesHtml(getPlanetsOfType(resource), id => "placeSycophantShips(" + number + ", '" + id + "')")
        + "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-2\" id=\"sycophantsSkip\" onclick=\"closeCampaignWindow()\">Not now</button>", player, true);
}

function placeSycophantShips(number, id) {
    const player = getPlayer(number);
    addShips(id, number, Math.min(2, getShipSupply(player)));
    syncPanelFromBoard(player);
    SaveAllSettings();
    showMessageToast("Sycophants", "Player " + number + " places 2 fresh ships at " + getSystemName(id) + ".");
    closeCampaignWindow();
}

function getFateNoPowerNote(player, ambition) {
    // Ire of the Tycoons: the Guardian can't gain Power from scoring Tycoon (it still places)
    if (campaign == null || campaign.act != 3 || campaign.players[player.number] == null) { return null; }
    return ambition == "tycoon" && hasFate(player, 20) ? "Ire of the Tycoons: no Power" : null;
}

function getFateSecondPlaceNote(player) {
    // Vow of Survival: the Survivalist only gains second place's Power for an ambition it wins
    if (campaign == null || campaign.act != 3 || campaign.players[player.number] == null) { return null; }
    return hasFate(player, 18) ? "Vow of Survival: second place's Power" : null;
}

function getBunkerCount(playerNumber) {
    return getSystemIds().reduce((total, id) => total + (getTokens(id) || []).filter(token => token.kind == "bunker" && token.owner == playerNumber).length, 0);
}

function countBunkerCrises(systems) {
    // Protect Against the Blight: 1 for each Blight Crisis at a planet with a Bunker, counted at the end of the chapter
    if (campaign == null || campaign.act != 3) { return; }
    players.filter(player => hasFate(player, 18)).forEach(player => {
        const count = systems.filter(id => isPlanet(id) && (getTokens(id) || []).some(token => token.kind == "bunker")).length;
        if (count > 0) { const state = getCampaignPlayer(player); state.bunkerCrises = (state.bunkerCrises || 0) + count; }
    });
}

registerCampaignHook("keptOnReturn", (player, resource) => {
    // Vow of Survival: when Captives are returned, the Survivalist keeps 1 for each Bunker on the map
    if (resource != "captives" || campaign == null || campaign.act != 3 || campaign.players[player.number] == null || !hasFate(player, 18)) { return undefined; }
    return Math.min(player.captivesValue || 0, getBunkerCount(player.number));
});

function removeIreTaxCities(playerNumber, cities) {
    const player = typeof playerNumber == "number" ? getPlayer(playerNumber) : null;
    if (player == null || campaign == null || campaign.act != 3 || campaign.players[playerNumber] == null) { return cities; }
    // The Magnate's Closed Economy (campaign/monopolies.js)
    cities = removeClosedEconomyCities(player, cities);
    const planets = ireTaxPlanets[getFateNumber(player)];
    if (planets == null) { return cities; }
    return cities.filter(city => !(city.owner == playerNumber && isPlanet(city.system) && planets.includes(getPlanetResource(city.system))
        && getControllerFor(city.system, playerNumber) != playerNumber));
}

function settleSowDivision() {
    // At the end of each turn (game.js nextTurn), and the round's last (beforeScoring): the Partisan
    // that Surpassed to the initiative and still has it
    if (campaign == null || campaign.sowPending == null) { return; }
    const player = getPlayer(campaign.sowPending);
    campaign.sowPending = null;
    if (player != null && player.hasInitiative && campaign.act == 1 && hasFate(player, 6)) { advanceObjective(player, 1, "Got the initiative (Sow Division)"); }
}

registerCampaignHook("ambitionsScored", results => {
    results.filter(result => campaign.act == 1 && result.place == 1 && !result.player.isNeutral && hasFate(result.player, 6)).forEach(result => {
        const outraged = (result.player.outraged || []).filter(resource => (ambitionOutrageResources[result.ambition] || []).includes(resource));
        if (outraged.length == 0) { advanceObjective(result.player, 2, "Won " + capitalise(result.ambition) + " without its Outrage (Appeal to Your Supporters)"); }
    });
    return undefined;
});

function isChapterLastTurn(player) {
    // The card it plays now is its last of the chapter
    return getBotCards(player).length <= 1;
}

function getPartisanSeizeLimit(player) {
    // How much an Outrage may cost a bot Partisan to seize. Act I: each time it gets the initiative
    // advances its objective (Sow Division); Act II: each card it leads with it after (Show Your
    // Leadership). Act III: only holding it at the end of a chapter counts (Form a Dominant Power Bloc, 2)
    if (campaign.act == 3) { return isChapterLastTurn(player) ? 6 : 1; }
    return 3;
}

function getSeizeOutrages(player) {
    // The resources it isn't Outraged on
    return preludeResources.filter(resource => !(player.outraged || []).includes(resource));
}

function isPartisanLaw() {
    // Partisan Seizing for everyone (#284): the Partisan's Act II setup adds it to the rules booklet,
    // and it stays there. Saves from before the flag: a Partisan in Act II or III
    return campaign != null && campaign.act >= 2 && (campaign.partisanLaw === true || players.some(other => campaign.players[other.number] != null && hasFate(other, 6)));
}

function followsPartisanSeizing(player) {
    // Act I: only the Partisan (its Ability). Act II on: everyone, by the Law
    if (campaign == null || campaign.players[player.number] == null) { return false; }
    return campaign.act == 1 ? hasFate(player, 6) : isPartisanLaw();
}

function canPartisanSeize(player) {
    return followsPartisanSeizing(player) && !hasInitiativeBeenClaimedThisTurn && !player.hasInitiative && getSeizeOutrages(player).length > 0;
}

registerCampaignHook("afterActionButtons", (card, player) => {
    // A human player's CLAIM button seizes by Outrage instead, under Partisan Seizing
    const claim = document.getElementById(getActionId(player, "CLAIM"));
    if (claim == null) { return undefined; }
    const partisan = followsPartisanSeizing(player);
    showClaimButtonLabel(claim, partisan ? "SEIZE: OUTRAGE" : "CLAIM", partisan ? "seize the initiative by Provoking Outrage" : null);
    if (partisan) { showHideElement(getActionButtonElements("CLAIM", player), canPartisanSeize(player)); }
    return undefined;
});

registerCampaignHook("seizeByOutrage", player => {
    if (!followsPartisanSeizing(player)) { return undefined; }
    hasInitiativeBeenClaimedThisTurn = true;
    changeInitiative(player);
    const rows = getSeizeOutrages(player).map(resource => {
        const held = player[resource + "Value"], cards = getPlayerGuildCards(player).filter(card => card.resource == resource && !card.keepOnOutrage);
        const loses = [held > 0 ? held + " " + preludeResourceNames[resource] : null].concat(cards.map(card => card.name)).filter(item => item != null);
        return "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" onclick=\"partisanOutrage(" + player.number + ", '" + resource + "')\">" + getGameIcon(resource) + " " + preludeResourceNames[resource]
            + "<small class=\"d-block text-secondary\">" + (loses.length > 0 ? "Discards your " + loses.join(" and ") : "You have none to discard") + "</small></button>";
    }).join("");
    showCampaignWindow("Partisan Seizing", "<p class=\"mb-2\">You seize the initiative: Provoke Outrage of a resource you aren't Outraged on. You discard all that resource and its Guild cards.</p>"
        + "<div class=\"d-grid gap-2\">" + rows + "</div>", player, true);
    return true;
});

function partisanOutrage(playerNumber, resource) {
    const player = getPlayer(playerNumber);
    provokeOutrage(player, resource, "seized the initiative (Partisan Seizing)");
    campaign.partisanSeize = { player: playerNumber, resource: resource, round: roundNumber, turn: turnNumber };
    SaveAllSettings();
    closeCampaignWindow();
    // After the Outrage window (#305)
    queueLeaderWindow(() => finishPlay(player));
}

registerCampaignHook("botClaim", (player, cards, actionToPlay) => {
    // Under Partisan Seizing (the Partisan's Ability in Act I, a Law for everyone from Act II, #284) a
    // bot can't seize by discarding a second card: it may seize by Provoking Outrage of a resource it
    // isn't Outraged on. A bot Partisan seizes when there's an Outrage that costs it little: a
    // resource it holds at most 1 of, with no Guild cards of it, and doesn't need for a declared ambition
    if (!followsPartisanSeizing(player)) { return undefined; }
    if (!canPartisanSeize(player) || cards.length == 0) { return false; }
    const cost = resource => { const losses = getOutrageLosses(player, resource); return losses.count + losses.cards.length * 2 + getOutrageCardCost(player, resource) + getResourceNeed(player, resource) * 3; };
    const resource = getSeizeOutrages(player).sort((a, b) => cost(a) - cost(b))[0];
    let keep = [];
    if (hasFate(player, 6)) {
        // The initiative advances its objective (Sow Division, then Show Your Leadership) or a grand
        // ambition, so it seizes when the Outrage costs it little enough (getPartisanSeizeLimit)
        if (cost(resource) > getPartisanSeizeLimit(player)) { return false; }
    } else {
        // Any other bot: when it would have claimed (bot.js claim), to declare an ambition it's likely
        // to win with few high cards left to surpass, and only for an Outrage that costs it next to nothing
        if (cost(resource) > 1 || declaredAmbitions.length >= 3) { return false; }
        keep = getDeclareKeepCards(player);
        const highCards = getBotCards(player).filter(card => !keep.includes(card) && card.number >= 5).length;
        if (!decideByModel(keep.length > 0 && highCards < 2, keep.length > 0)) { return false; }
    }
    const actionCards = cards.filter(card => !keep.includes(card));
    // It acts with a card it isn't keeping to declare: if every card is kept, it doesn't seize
    if (!hasFate(player, 6) && actionCards.length == 0) { return false; }
    const actionCard = getLowestCardtoPlay(actionCards.length > 0 ? actionCards : cards);
    playCard(player, actionCard, actionToPlay, actionCard.name == playedCardList[0].name ? "COPY" : "PIVOT");
    provokeOutrage(player, resource, "seized the initiative (Partisan Seizing)");
    hasInitiativeBeenClaimedThisTurn = true;
    changeInitiative(player);
    campaign.partisanSeize = { player: player.number, resource: resource, round: roundNumber, turn: turnNumber };
    showMessageToast("Player " + player.number, "Seized the initiative by Provoking " + preludeResourceNames[resource] + " Outrage (Partisan Seizing)");
    SaveAllSettings();
    return true;
});

// The Fates' Guild card actions, offered after a bot's prelude (guildactions.js)

// With the Act II and III Fates' own actions (fateactions.js)
registerCampaignHook("guildActionOffers", (player, wants, can) => getSpyOffers(player, wants, can).concat(getRecoverOffers(player, wants, can), getBargainOffers(player, wants, can), getAwakenOffers(player, wants, can), getTeachOffers(player, wants, can),
    getFateActionOffers(player, wants, can)));

function getSpyOffers(player, wants, can) {
    // Spy (Informants) instead of an Influence: the bot decides it itself, rather than leave it to a
    // human player who can't see its cards (#288, the user). Only from what a player could know: its own
    // hand, never a Rival's (hands are private). When its own highest card is low, with the leader, or a
    // Rival at random with no leader. Otherwise no Spy. On the easiest level every offer is your call
    if (!(player.guildCards || []).includes(203) || !can("influence")) { return []; }
    const own = getHighestCard(getUnplayedCards(player.cards).filter(card => !isEventCard(card)));
    const rivals = players.filter(other => other !== player && getUnplayedCards(other.cards).length > 0);
    if (own == null || rivals.length == 0) { return []; }
    const worth = own.number <= 3;
    if (!worth && getDifficulty().decides) { return []; }
    const leader = getLeader(player);
    const rival = leader != null && rivals.includes(leader) ? leader : rivals[Math.floor(Math.random() * rivals.length)];
    // Without naming its cards: its hand is hidden (#236)
    return [{ label: "Spy instead of an Influence (Informants)", text: "give its highest card to Player " + rival.number + " and take their highest card. The app swaps them.",
        spy: rival.number, decided: worth, why: worth ? "Its own highest card is low" + (rival === leader ? ", and Player " + rival.number + " leads." : ".") : null }];
}

// Recover (Guild Investigators): the topmost Guild card of the Court discard pile, attached to a Court
// card with no agents. The app knows the discards it saw, latest on top (courtdeck.js)

function getRecoverSeen() {
    // The Court discards the app saw, oldest first (none without a campaign)
    return typeof campaign != "undefined" && campaign != null ? getCourtDeck().seen.map(item => Number(item.number)) : [];
}

function getRecoverCards() {
    // The Guild cards that could be in the discard pile, the ones the app saw discarded first, latest first
    const seen = getRecoverSeen().slice().reverse();
    const order = number => { const index = seen.indexOf(Number(number)); return index < 0 ? 999 : index; };
    return getAttachableCards().slice().sort((a, b) => order(a.number) - order(b.number));
}

function getRecoverTop() {
    // The top Guild card, if the app saw it discarded
    const seen = getRecoverSeen();
    const top = getRecoverCards()[0];
    return top != null && seen.includes(Number(top.number)) ? top : null;
}

function getRecoverTargets() {
    // Court cards with no agents (not the Imperial Council)
    if (!isMarketKnown()) { return []; }
    return courtMarket.filter(entry => entry.number != councilNumber && !isMarketCardClosed(entry) && Object.values(entry.agents || {}).every(count => count == 0));
}

function getRecoverOffers(player, wants, can) {
    // Worth a Move to the Advocate while it has Guild Overseers. Otherwise the bot decides it too (#288):
    // when its Move has no use on the board, the Guild card goes on a Court card it wants. Otherwise no
    // Recover. On the easiest level every offer is your call, as before
    if (!(player.guildCards || []).includes(204) || !can("move")) { return []; }
    const overseers = (player.guildCards || []).includes(205);
    const targets = getRecoverTargets();
    // The market is known and has no card without agents: nothing to attach to
    if (isMarketKnown() && targets.length == 0) { return []; }
    // Nothing discarded yet: nothing to Recover, and no objective for it (#304)
    const top = getRecoverTop();
    if (top == null) { return []; }
    // The card it would most like to secure next: the Guild card goes with it
    const target = targets.slice().sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a))[0];
    const idleMove = !overseers && getNextBoardMove(player) == null;
    const worth = overseers || idleMove;
    if (!worth && getDifficulty().decides) { return []; }
    const why = overseers ? "With Guild Overseers, each Recover advances its objective 2." : worth ? "Its Move has no use on the board this turn, and the Guild card goes with a Court card it can secure later." : null;
    if (target != null) {
        return [{ label: "Recover instead of a Move (Guild Investigators)", text: "attach " + top.name + " (the top Guild card of the Court discard pile) to " + getCourtCard(target.number).name + ". The app attaches it",
            recover: true, recoverCard: top.number, recoverTo: target.number, decided: worth, why: why }];
    }
    return [{ label: "Recover instead of a Move (Guild Investigators)", text: "attach the top Guild card of the Court discard pile to a Court card with no agents. Add it to that card in the Court window",
        recover: true, decided: worth, why: why }];
}

function applyRecover(cardNumber, toNumber) {
    const entry = courtMarket.find(item => item.number == toNumber);
    if (entry == null || cardNumber == null) { return; }
    entry.attached = (entry.attached || []).concat(Number(cardNumber));
    SaveAllSettings();
}

registerCampaignHook("applyOffer", (player, offer) => {
    if (offer.spy != null) { applySpy(player, offer); }
    if (offer.recover) {
        if (offer.recoverCard != null) { applyRecover(offer.recoverCard, offer.recoverTo); }
        advanceAdvocate(player, 2, "Recover (Guild Investigators)");
    }
    if (offer.teach) { applyTeach(player, offer.teachTo); }
    if (offer.golem) {
        // Its action, then Sleeping into a Rival's slot, and the Caretaker's objective (Use the Golems)
        const golems = getGolems(player);
        // By its type: spending one moves the others along
        const planned = offer.golemType != null ? golems.findIndex(golem => golem.awake && golem.type == offer.golemType) : offer.golemIndex ?? -1;
        const index = golems[planned] != null && golems[planned].awake ? planned : offer.golemType != null ? -1 : golems.findIndex(golem => golem.awake);
        if (index >= 0) {
            applyGolemAction(player, golems[index].type, offer.golemChoice);
            passGolem(player, index, offer.giveTo);
            noteGolemSpent(player);
        }
    }
    const discarded = getSelfDiscard(offer);
    if (discarded != null) { advanceAdvocate(player, 3, "Used the Prelude of " + discarded.name + ", which discards itself"); }
    return undefined;
});

function applySpy(player, offer) {
    const rival = getPlayer(offer.spy);
    const highest = hand => getHighestCard(getUnplayedCards(hand).filter(card => !isEventCard(card)));
    // Informants: give your highest card; after you do, they give you their highest, which can be the
    // same card (the card's wording)
    const own = highest(player.cards);
    if (own == null) { return; }
    player.cards = player.cards.filter(card => card !== own);
    rival.cards = rival.cards.concat(own);
    const theirs = highest(rival.cards);
    rival.cards = rival.cards.filter(card => card !== theirs);
    player.cards = player.cards.concat(theirs);
    const same = theirs === own;
    createCardButtonsForHumanPlayer();
    // A human player swaps on the table, so they're told the cards; between bots, they stay hidden (#236)
    showMessageToast("Spy (Informants)", rival.isHuman
        ? (same ? "Player " + player.number + " gives " + getCardFullName(own) + " to Player " + rival.number + ", the highest card they then hold, so they give it straight back."
            : "Player " + player.number + " gives " + getCardFullName(own) + " to Player " + rival.number + ", who gives back their highest, " + getCardFullName(theirs) + ".")
        : "Player " + player.number + " gave its highest card to Player " + rival.number + ", who gave back their highest.");
}

// The Advocate (Fate 4). While it has Guild Overseers: 3 each time it uses the Prelude of a Guild
// card that discards itself, and 2 for each Recover. Guild Overseers: to use actions on Guild
// cards, it must be first or second for a declared ambition

function getSelfDiscard(offer) {
    // The Guild card an offer's Prelude discards, or null. A Union card too: it's discarded when the
    // round ends (#304, the user). The Prodigal One comes back
    const number = offer.discards != null ? offer.discards : offer.union != null && !offer.union.returns ? offer.union.guild : null;
    return number != null ? getCourtCard(number) || null : null;
}

function hasOverseers(player) {
    return hasFate(player, 4) && (player.guildCards || []).includes(205);
}

function advanceAdvocate(player, amount, reason) {
    if (campaign.act == 1 && hasOverseers(player)) { advanceObjective(player, amount, reason); }
}

function isPlacedInDeclaredAmbition(player) {
    return declaredAmbitions.some(ambition => getAmbitionPlacePoints(player, ambition, ambitionResources[ambition](player)) >= 1);
}

function getOverseersBlock(player) {
    // Guild Overseers: "To use actions on Guild cards, you must be in first or second place for a
    // declared ambition" (its Guild actions and its Guild cards' Preludes). Why not, or null
    if (typeof campaign == "undefined" || campaign == null || !(player.guildCards || []).includes(205) || isPlacedInDeclaredAmbition(player)) { return null; }
    return "Guild Overseers: only while you're first or second for a declared ambition";
}

registerCampaignHook("guildActionsBlocked", player => getOverseersBlock(player) != null ? true : undefined);

registerCampaignHook("preludeOffers", (player, offers) => {
    // The Advocate: a Guild card's Prelude that discards it advances its objective, so it's a
    // decision. Guild Overseers stops all of them unless it's placed for a declared ambition. The
    // Caretaker spends its Golems
    if (getOverseersBlock(player) != null) { offers = offers.filter(offer => !offer.guildCard); }
    const marked = !hasOverseers(player) ? offers : offers.map(offer => getSelfDiscard(offer) != null
        ? { ...offer, decided: true, why: "Its objective advances 3 for a Guild card's Prelude that discards itself." } : offer);
    return arrangeFlagshipPrelude(player, marked.concat(getGolemPreludeOffers(player), getFatePreludeOffers(player)));
});

// Act I: 3 of its objective for each, so worth using for that alone while it isn't complete (#304)
registerCampaignHook("discardPays", player => (campaign != null && campaign.act == 1 && hasOverseers(player) && getCampaignPlayer(player).objective > 0) ? true : undefined);

registerCampaignHook("guildPreludeUndone", (player, number) => {
    // Undo: what it advanced goes back, with its line in the chapter's list. Any Rival's too (the
    // Admiral's, for Rogue Admirals' Imperial ships)
    const card = getCourtCard(number);
    const reasons = ["Used the Prelude of " + card.name + ", which discards itself"];
    players.forEach(other => {
        const state = getCampaignPlayer(other);
        const at = state == null ? -1 : (state.objectiveLog || []).map(entry => (other === player && reasons.includes(entry.reason)) || entry.reason.includes("placed (" + card.name + ")")).lastIndexOf(true);
        if (at < 0) { return; }
        const entry = state.objectiveLog[at];
        const back = entry.from - entry.to;
        state.objective += back;
        state.objectiveLog = state.objectiveLog.filter((item, index) => index != at).map((item, index) => index < at ? item : { ...item, from: item.from + back, to: item.to + back });
        showCampaignPanel(other);
    });
    return undefined;
});

registerCampaignHook("guildPreludeUsed", (player, number, discarded) => {
    if (discarded) { advanceAdvocate(player, 3, "Used the Prelude of " + getCourtCard(number).name + ", which discards itself"); }
    return undefined;
});

// A human player's Recover is a row in their turn window's Guild cards section (guildhuman.js)

// The Steward (Fate 1). Consolidate Your Imperial Power: each time it wins an ambition while First
// Regent, 1 for each Power gained from it (including bonus city Power). Imperial Authority: it may
// tax any Empire-controlled cities as if Loyal. Dealmakers: Bargain instead of a Secure

registerCampaignHook("ambitionsScored", results => {
    results.filter(result => campaign.act == 1 && result.place == 1 && !result.player.isNeutral && hasFate(result.player, 1) && isFirstRegent(result.player) && result.points > 0)
        .forEach(result => advanceObjective(result.player, result.points, "Won " + capitalise(result.ambition) + " as First Regent: " + result.points + " Power"));
    return undefined;
});

// The Founder (Fate 2). Inspire Confidence in the Cause: while an Outlaw, 3 for each ambition it
// wins. Defy the Empire's Grip: at the end of a chapter, if an Outlaw, 1 for each system it
// controls (counted from the board, applyActOneAutoObjectives). Parade Fleets: when it declares an ambition, it may
// place 2 fresh ships at a Free city, then a Regent may become an Outlaw

registerCampaignHook("ambitionsScored", results => {
    results.filter(result => campaign.act == 1 && result.place == 1 && !result.player.isNeutral && hasFate(result.player, 2) && !isRegent(result.player))
        .forEach(result => advanceObjective(result.player, 3, "Won " + capitalise(result.ambition) + " as an Outlaw (Inspire Confidence)"));
    return undefined;
});

function getFreeCitySystems() {
    return getSystemIds().filter(id => getBuildings(id, freeOwner, "city").length > 0);
}

function getParadeFleetSystem(player) {
    // A bot's choice: where 2 more fresh ships give it control (Defy the Empire's Grip counts it), not
    // where the Empire holds it anyway; then the one nearest its ships
    const n = player.number;
    const fresh = id => getShips(id, n).fresh;
    const wins = id => !isEmpireControlled(id) && players.every(other => other === player || getShips(id, other.number).fresh < fresh(id) + 2);
    const near = id => Math.min(...getSystemsWithShips(n).map(from => getSystemDistance(from, id)).concat(99));
    return getFreeCitySystems().sort((a, b) => wins(b) - wins(a) || near(a) - near(b))[0] || null;
}

function placeParadeFleets(player, id) {
    // 2 fresh ships from its supply, as many as it has. Returns how many
    const count = Math.min(2, getShipSupply(player));
    if (id == null || count <= 0) { return 0; }
    addShips(id, player.number, count);
    syncPanelFromBoard(player);
    SaveAllSettings();
    return count;
}

registerCampaignHook("ambitionDeclared", player => {
    if (!(player.guildCards || []).includes(207)) { return undefined; }
    if (getFreeCitySystems().length == 0 && !isRegent(player)) { return undefined; }
    if (player.isHuman) { queueLeaderWindow(() => showParadeFleets(player)); return undefined; }
    // A bot Founder does both: its objective needs it to be an Outlaw
    const id = getParadeFleetSystem(player);
    const placed = placeParadeFleets(player, id);
    const leaving = isRegent(player);
    if (leaving) { applyTitle(player.number, "outlaw"); }
    showMessageToast("Player " + player.number + ": Parade Fleets", [placed > 0 ? "Places " + placed + " fresh ship" + (placed == 1 ? "" : "s") + " at " + getSystemName(id) + " (a Free city), on the app's board" : null,
        leaving ? "becomes an Outlaw" : null].filter(Boolean).join(", and ") + ".");
    return undefined;
});

function showParadeFleets(player, placedAt) {
    // A human player's Parade Fleets: the Free city for 2 fresh ships, then, as a Regent, whether to
    // become an Outlaw
    const regent = isRegent(player);
    const cities = getFreeCitySystems();
    const supply = Math.min(2, getShipSupply(player));
    let html = "<p class=\"mb-2\">You declared an ambition: you may place 2 fresh ships at a Free city" + (regent ? ", then become an Outlaw" : "") + ".</p>";
    if (placedAt === undefined && cities.length > 0 && supply > 0) {
        html += "<div class=\"turnlabel\">Place " + supply + " fresh ship" + (supply == 1 ? "" : "s") + " at</div><div class=\"d-grid gap-2 mb-2\">"
            + cities.map(id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"paradeFleets_" + id + "\" onclick=\"chooseParadeFleets(" + player.number + ", '" + id + "')\">" + getSystemName(id) + "</button>").join("")
            + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"paradeFleetsNone\" onclick=\"chooseParadeFleets(" + player.number + ", null)\">No ships</button></div>";
    } else {
        if (placedAt) { html += "<div class=\"empirenote mb-2\">Placed at " + getSystemName(placedAt) + ", on the app's board.</div>"; }
        html += "<div class=\"d-grid gap-2\">" + (regent ? "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"paradeFleetsOutlaw\" onclick=\"applyTitle(" + player.number + ", 'outlaw'); closeLeaderWindow()\">Become an Outlaw</button>" : "")
            + "<button type=\"button\" class=\"btn btn-secondary\" id=\"paradeFleetsDone\" onclick=\"closeLeaderWindow()\">" + (regent ? "Stay a Regent" : "Done") + "</button></div>";
    }
    showLeaderWindow(player, "Parade Fleets", html);
}

function chooseParadeFleets(playerNumber, id) {
    const player = getPlayer(playerNumber);
    if (id != null) { placeParadeFleets(player, id); }
    // Nothing more to ask of an Outlaw
    if (!isRegent(player)) { closeLeaderWindow(); return; }
    showParadeFleets(player, id);
}

function getChapterQuestions() {
    // What the objectives window asks at the end of a chapter in Act I: the Founder's systems as an
    // Outlaw, the Golems other players spent for the Caretaker. The app counts them all: the Founder's systems
    // from the board (applyActOneAutoObjectives), Golems as they're spent (noteGolemSpent), and the Believer's
    // pips from its top Faithful card (the ambitionsScored hook)
    return [];
}

// The Believer (Fate 8). Spread the Good Word: for each ambition it wins, 1 for each action pip on
// the top card of its Faithful stack, or 10 if the stack is empty. Spreading the Faith: Teach
// instead of an Influence, taking the top card of the stack. Its stack's top card is on its panel

// (The action pips on each Faithful card, by its number: faithfulPips in cards.js)

registerCampaignHook("ambitionsScored", results => {
    results.filter(result => campaign.act == 1 && result.place == 1 && !result.player.isNeutral && hasFate(result.player, 8)).forEach(result => {
        const top = getCampaignPlayer(result.player).faithfulTop || 0;
        if (top == 0) { advanceObjective(result.player, 10, "Won " + capitalise(result.ambition) + " with its Faithful stack empty"); }
        else { advanceObjective(result.player, faithfulPips[top], "Won " + capitalise(result.ambition) + ": " + faithfulPips[top] + " action pip" + (faithfulPips[top] == 1 ? "" : "s") + " on its top Faithful card, the " + top + " (Spread the Good Word)"); }
    });
    return undefined;
});

function getLoyalCitySuits(player) {
    // The resources of the planets with its Loyal cities
    return [...new Set(getSystemIds().filter(id => isPlanet(id) && getBuildings(id, player.number, "city").length > 0).map(getPlanetResource).filter(resource => resource != null))];
}

function canTeachNow(player) {
    // A bot Believer that could Teach with an Influence this turn (Act I)
    const state = getCampaignPlayer(player);
    if (state == null || campaign.act != 1 || !hasFate(player, 8) || !(state.faithfulTop > 0) || getCityCount(player) == 0) { return false; }
    const targets = getTeachTargets(player);
    return targets == null || targets.length > 0;
}

function getTeachTargets(player) {
    // Guild cards in the Court whose suit matches a planet with its Loyal city (null: the Court isn't
    // entered in the app)
    if (!isMarketKnown()) { return null; }
    const suits = getLoyalCitySuits(player);
    return courtMarket.filter(entry => !isMarketCardClosed(entry) && getCourtCard(entry.number) != null && getCourtCard(entry.number).type == "guild" && suits.includes(getCourtCard(entry.number).resource));
}

function getTeachOffers(player, wants, can) {
    // Teach: the top Faithful card goes to a Guild card in the Court matching a planet where it has a
    // city. A lower card on top means more pips for its objective
    const state = hasFate(player, 8) ? getCampaignPlayer(player) : null;
    if (state == null || campaign.act != 1 || !(state.faithfulTop > 0) || !can("influence") || getCityCount(player) == 0) { return []; }
    const targets = getTeachTargets(player);
    if (targets != null && targets.length == 0) { return []; }
    const why = "Each card taught leaves a lower Faithful card on top, with more action pips for its objective.";
    const rest = ". Then the app scraps the bottom non-Event card of the action discard pile";
    if (targets != null) {
        // The card it would most like to secure itself: the Faithful card comes into its hand with it
        const target = targets.slice().sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a))[0];
        return [{ label: "Teach instead of an Influence (Spreading the Faith)", text: "attach the top Faithful card (the " + state.faithfulTop + ") from its stack to " + getCourtCard(target.number).name + ". The app attaches it" + rest,
            teach: true, teachTo: target.number, decided: true, why: why }];
    }
    return [{ label: "Teach instead of an Influence (Spreading the Faith)", text: "attach the top Faithful card (the " + state.faithfulTop + ") from its stack to a Guild card in the Court whose suit matches a planet with its city" + rest,
        teach: true, decided: true, why: why }];
}

function applyTeach(player, toNumber) {
    // The top Faithful card leaves the stack, onto that Court card if the app knows it
    const state = getCampaignPlayer(player);
    const top = state.faithfulTop || 0;
    if (top == 0) { return; }
    const entry = toNumber != null ? courtMarket.find(item => item.number == toNumber) : null;
    if (entry != null) { entry.attached = (entry.attached || []).concat(350 + top); }
    state.faithfulTop = top - 1;
    // "If you do, scrap the bottom non-Event action card from the discard pile" (Spreading the Faith)
    const scrapped = scrapBottomActionCard();
    showCampaignPanel(player);
    SaveAllSettings();
    showMessageToast("Player " + player.number + ": Teach", "Faithful card " + top + " attached" + (entry != null ? " to " + getCourtCard(entry.number).name : "")
        + ". " + (scrapped != null ? "Scrapped " + scrapped.name + " " + scrapped.number + " from the bottom of the action discard pile: it's out of the game." : "No non-Event card in the action discard pile to scrap."));
}

// The action deck in a campaign: the Faithful cards drawn into hands join it, and scrapped cards leave
// it, from the next round's deal (game.js builds the deck each round)

function getActionDeckChanges() {
    if (campaign.actionDeck == null) { campaign.actionDeck = { faithful: [], scrapped: [] }; }
    return campaign.actionDeck;
}

function scrapBottomActionCard() {
    // The app's discard pile, bottom first: the first card that isn't an Event
    const index = discardPile.findIndex(card => !isEventCard(card));
    if (index < 0) { return null; }
    const card = discardPile.splice(index, 1)[0];
    const changes = getActionDeckChanges();
    if (isFaithfulCard(card)) { changes.faithful = changes.faithful.filter(number => number != card.number); }
    else { changes.scrapped.push(getCardFullName(card)); }
    return card;
}

function addFaithfulToDeck(number) {
    const changes = getActionDeckChanges();
    if (!changes.faithful.includes(number)) { changes.faithful.push(number); }
}

registerCampaignHook("buildActionDeck", cards => {
    // Not before the campaign is set up (the first deal)
    if (typeof campaign == "undefined" || campaign == null) { return undefined; }
    const changes = getActionDeckChanges();
    changes.scrapped.forEach(name => { const index = cards.findIndex(card => getCardFullName(card) == name); if (index >= 0) { cards.splice(index, 1); } });
    changes.faithful.forEach(number => cards.push(makeFaithfulCard(number)));
    return undefined;
});

// Faithful Disciples (209): "If you play a Faithful action card and declare an ambition you're
// winning, gain one more action pip" (the card's pips go up by 1 for this play)
registerCampaignHook("ambitionDeclared", player => {
    if (!(player.guildCards || []).includes(209)) { return undefined; }
    const card = playedCardList[0];
    const ambition = declaredAmbitions[declaredAmbitions.length - 1];
    if (!isFaithfulCard(card) || card.playedByPlayerNumber != player.number || card.disciples || ambition == null || !wouldWinAmbition(player, ambition)) { return undefined; }
    card.disciples = true;
    card.pips = (Number(card.pips) || 0) + 1;
    SaveAllSettings();
    // A human player's turn window is already open when they chose the ambition: show it
    if (awaitingDone == player.number && typeof renderTurn == "function") { renderTurn(player); }
    return undefined;
});

// The Caretaker (Fate 5). Find the Golems: for each ambition it wins, 2 for each Golem it has. Use
// the Golems: 2 each time any player spends a Golem in their Prelude. Golem Beacon: Awaken instead
// of an Influence. Its Golems are counted on its panel

registerCampaignHook("ambitionsScored", results => {
    results.filter(result => campaign.act == 1 && result.place == 1 && !result.player.isNeutral && hasFate(result.player, 5)).forEach(result => {
        const golems = getCampaignPlayer(result.player).golems || 0;
        advanceObjective(result.player, golems * 2, "Won " + capitalise(result.ambition) + " with " + golems + " Golem" + (golems == 1 ? "" : "s") + " (Find the Golems)");
    });
    return undefined;
});

// Golems for every player (Golems and Golem Actions cards; the user's mock-ups, 2026-11-30). Each is
// a Warrior, Protector, Seeker or Harvester, Awake or Sleeping. The Caretaker's sit on Golem Hearth;
// anyone else's fill one of their resource slots. Spent (Awake, in a prelude, for its action) or
// discarded, a Golem goes Sleeping into a Rival's empty resource slot, else it stays. A Crisis flips
// players' Golems Awake. Each one spent advances the Caretaker's objective 2 (Use the Golems)

const golemTypes = {
    warrior: { name: "Warrior", action: "destroy all damaged ships in one system" },
    protector: { name: "Protector", action: "repair any ships of your choice" },
    seeker: { name: "Seeker", action: "Catapult move from one system" },
    harvester: { name: "Harvester", action: "gain any resource" }
};
const golemTypeOrder = [null, "warrior", "protector", "seeker", "harvester"];
// How near its objective the Caretaker is for Rivals to hold back from spending Golems it gains from
const caretakerCloseObjective = 4;

function getGolems(player) {
    // [{ type, awake }]. The old count (state.golems, which Awaken still adds to) is kept in step:
    // Golems of unknown type until set on the panel
    const state = campaign != null && player != null ? getCampaignPlayer(player) : null;
    if (state == null) { return []; }
    if (state.golemList == null) { state.golemList = []; state.golemsSeen = 0; }
    // Only when the count was changed elsewhere (Awaken adds to it) does it change the list; otherwise
    // the list is what's held, so a Golem added on the panel isn't trimmed away (the user)
    const count = state.golems || 0;
    if (count != (state.golemsSeen ?? state.golemList.length)) {
        while (state.golemList.length < count) { state.golemList.push({ type: null, awake: campaign.act > 1 }); }
        if (state.golemList.length > count) { state.golemList.length = count; }
    }
    state.golems = state.golemList.length;
    state.golemsSeen = state.golems;
    return state.golemList;
}

// Only 4 Golems, one of each, each held by one player at a time (the user)
function getHeldGolems() {
    return players.filter(player => campaign.players[player.number] != null).flatMap(player => getGolems(player));
}

function getFreeGolemTypes(except = null) {
    // The types no one holds; except: a Golem whose own type doesn't count against it
    const held = getHeldGolems().filter(golem => golem !== except).map(golem => golem.type).concat(getScrappedGolems()).filter(type => type != null);
    return golemTypeOrder.slice(1).filter(type => !held.includes(type));
}

function getGolemName(golem) {
    return golem.type != null ? golemTypes[golem.type].name : "Golem";
}

function isOnHearth(player, golem) {
    // Only Golems the Caretaker takes from the map sit on Golem Hearth; any passed or stolen to it fill
    // its resource slots like anyone's (the user, 2026-11-30). Older saves: the Caretaker's are on it
    return golem.hearth === true || (golem.hearth == null && hasFate(player, 5));
}

function getSlotGolems(player) {
    // Golems in its resource slots: not the ones on Golem Hearth
    if (typeof campaign == "undefined" || campaign == null || campaign.players == null || campaign.players[player.number] == null) { return 0; }
    return getGolems(player).filter(golem => !isOnHearth(player, golem)).length;
}

function hasGolemsInPlay() {
    return campaign != null && players.some(player => campaign.players[player.number] != null && (hasFate(player, 5) || getGolems(player).length > 0));
}

function flipGolemsAwake() {
    // A Crisis: players' Golems flip Awake
    players.filter(player => campaign.players[player.number] != null).forEach(player => { getGolems(player).forEach(golem => { golem.awake = true; }); showCampaignPanel(player); });
}

function getGolemReceiver(giver, given = {}) {
    // Where a bot's spent Golem goes: the Rival leading on Power with an empty resource slot (the user).
    // given: { player number: Golems it's already getting this Prelude }
    return players.filter(other => other !== giver && campaign.players[other.number] != null && getEmptySlots(other) > (given[other.number] || 0))
        .sort((a, b) => (b.powerValue || 0) - (a.powerValue || 0))[0] || null;
}

function getCaretaker() {
    return players.find(player => campaign.players[player.number] != null && hasFate(player, 5)) || null;
}

function noteGolemSpent(spender) {
    // Use the Golems: the Caretaker's objective advances 2, whoever spends one (Act I)
    const caretaker = getCaretaker();
    if (caretaker == null || campaign.act != 1) { return; }
    advanceObjective(caretaker, 2, (caretaker === spender ? "Spent a Golem" : "Player " + spender.number + " spent a Golem") + " in a Prelude (Use the Golems)");
}

function passGolem(from, index, toNumber) {
    // Spent or discarded: Sleeping, into a Rival's slot, or kept
    const list = getGolems(from);
    const golem = list.splice(index, 1)[0];
    if (golem == null) { return; }
    golem.awake = false;
    const to = toNumber != null ? getPlayer(toNumber) : null;
    // Into a Rival's empty resource slot, the Caretaker's too. Kept, it stays where it was
    if (to != null) { golem.hearth = false; }
    if (to != null && campaign.players[to.number] != null) { getGolems(to).push(golem); getCampaignPlayer(to).golems = getGolems(to).length; } else { list.push(golem); }
    getCampaignPlayer(from).golems = list.length;
    showCampaignPanel(from);
    if (to != null) { showCampaignPanel(to); }
}

// Raids: Golems are stolen like resources (the Golems card); on Golem Hearth each costs 2 keys. A
// stolen one goes into the raider's resource slot as it is, Awake or Sleeping

function getGolemRaidWants(attacker, defender) {
    if (typeof campaign == "undefined" || campaign == null || campaign.players[defender.number] == null || campaign.players[attacker.number] == null) { return []; }
    return getGolems(defender).map((golem, index) => {
        const hearth = isOnHearth(defender, golem);
        // Worth most to a Caretaker (Find the Golems), and taking the Caretaker's denies it; an Awake one has an action
        const need = hasFate(attacker, 5) ? 2 : (golem.awake || hasFate(defender, 5)) ? 1 : 0;
        return { id: "golem:" + (golem.type || "i" + index), golem: true, name: getGolemName(golem) + " Golem" + (golem.awake ? " (Awake)" : ""), keys: hearth ? 2 : null, need: need,
            note: "Golem, " + (hearth ? "2 keys on Golem Hearth" : "in a resource slot") };
    });
}

function stealGolem(from, to, id) {
    const key = id.split(":")[1];
    const list = getGolems(from);
    const index = list.findIndex((golem, at) => (golem.type || "i" + at) == key);
    if (index < 0) { return; }
    const golem = list.splice(index, 1)[0];
    golem.hearth = false;
    getGolems(to).push(golem);
    getCampaignPlayer(from).golems = list.length;
    getCampaignPlayer(to).golems = getGolems(to).length;
    showCampaignPanel(from);
    showCampaignPanel(to);
}

function applyGolemAction(player, type, choice) {
    // Its action on the board and panels. choice: the resource (Harvester), the system (Warrior), or
    // the Move (Seeker: { from, to, count })
    if (type == "harvester" && choice != null) { setPlayerResource(player, choice, (player[choice + "Value"] || 0) + 1); }
    // Protector: "Repair any ships of your choice (also 1 Upgrade or Armor with a Flagship)". choice:
    // ["system|owner", "system|imperial", "flag|player|slot|part"], or null for a bot's own (and the
    // Empire's, as a Regent)
    if (type == "protector") {
        const picks = Array.isArray(choice) ? choice : getProtectorDefaults(player);
        picks.forEach(pick => {
            const [first, second, slot, part] = pick.split("|");
            if (first == "flag") { const owner = getPlayer(Number(second)); if (owner != null && typeof repairFlagshipPiece == "function") { repairFlagshipPiece(owner, slot, part); } return; }
            if (second == "imperial") { const imperial = getImperial(first); setImperial(first, imperial.fresh + imperial.damaged, 0); return; }
            const ships = getShips(first, Number(second));
            if (ships.damaged > 0) { setShips(first, Number(second), ships.fresh + ships.damaged, 0); }
        });
    }
    // Warrior: "Destroy all damaged ships in one system": players' and Imperial ones
    if (type == "warrior" && choice != null) {
        Object.keys(getSystem(choice).ships).map(Number).forEach(number => { const ships = getShips(choice, number); setShips(choice, number, ships.fresh, 0); });
        if (getSystem(choice).imperial != null) { setImperial(choice, getImperial(choice).fresh, 0); }
    }
    if (type == "seeker" && choice != null && choice.from != null) { moveShips(choice.from, choice.to, player.number, choice.count || 0, choice.damaged || 0); }
    players.forEach(syncPanelFromBoard);
}

// The panel: Golems for every player, once a Caretaker is in the game

let golemAdding = null;

function getGolemPanelHtml(player) {
    if (!hasGolemsInPlay()) { return ""; }
    const n = player.number;
    const caretaker = hasFate(player, 5);
    const golems = getGolems(player);
    // Its name only: its type is set when it becomes known, not by tapping (the user). The ✕ discards it
    const chip = (golem, index) => "<span class=\"golemchip" + (golem.awake ? " awake" : "") + "\" id=\"golem_" + n + "_" + index + "\">"
        + "<span>" + getGolemName(golem) + "</span>"
        + " <span class=\"side\">" + (golem.awake ? "Awake" : "Sleeping") + "</span>"
        + "<button type=\"button\" onclick=\"" + (golem.awake ? "showGolemSpend(" + n + ", " + index + ")" : "flipGolem(" + n + ", " + index + ")") + "\">" + (golem.awake ? "Spent" : "Flip") + "</button>"
        + "<button type=\"button\" class=\"x\" id=\"golemDiscard_" + n + "_" + index + "\" aria-label=\"Discard\" onclick=\"showGolemDiscard(" + n + ", " + index + ")\"><i class=\"bi bi-x-lg\"></i></button></span>";
    const onHearth = golems.map((golem, index) => isOnHearth(player, golem) ? chip(golem, index) : "").join("");
    const inSlots = golems.map((golem, index) => isOnHearth(player, golem) ? "" : chip(golem, index)).join("");
    // Only Golems no one holds, and none once all 4 are held
    const canAdd = getHeldGolems().length + getScrappedGolems().length < golemTypeOrder.length - 1 && getFreeGolemTypes().length > 0;
    const plus = canAdd ? "<button type=\"button\" class=\"brchip\" onclick=\"golemAdding = " + n + "; showCampaignPanel(getPlayer(" + n + "))\">+ Golem</button>" : "";
    const adding = golemAdding == n && canAdd ? "<div class=\"favors\">" + getFreeGolemTypes().map(type => "<button type=\"button\" class=\"brchip\" onclick=\"addGolem(" + n + ", '" + type + "')\">" + golemTypes[type].name + "</button>").join("")
        + "<button type=\"button\" class=\"brchip\" onclick=\"golemAdding = null; showCampaignPanel(getPlayer(" + n + "))\">Cancel</button></div>" : "";
    // A Golem taken from the map whose type isn't known yet: which is it (the user's mock-up B)
    const unknown = golems.findIndex(golem => golem.type == null);
    const asking = unknown < 0 ? "" : "<div class=\"mx-3 small text-center\">Which Golem is it? Look at its Awake side.</div><div class=\"favors\" id=\"golemWhich_" + n + "\">"
        + getFreeGolemTypes(golems[unknown]).map(type => "<button type=\"button\" class=\"brchip\" onclick=\"setGolemType(" + n + ", " + unknown + ", '" + type + "')\">" + golemTypes[type].name + "</button>").join("") + "</div>";
    // In the panel's own style: chips like the Fate chips, its text colour, centred (the user)
    const row = (label, chips, more) => "<div class=\"favors golemrow\"><span class=\"lbl\">" + label + "</span>" + (chips || "<span class=\"golemnone\">none</span>") + more + "</div>";
    const rows = caretaker
        ? row("Golems on Golem Hearth", onHearth, inSlots == "" ? plus : "") + (inSlots != "" ? row("Golems in resource slots", inSlots, plus) : "")
        : row("Golems", inSlots + onHearth, plus);
    return rows + adding + asking
        + "<div class=\"mx-3 mb-2 small text-center golemnote\">" + (caretaker ? "Golems taken from the map sit on Golem Hearth; any passed to it fill its resource slots. Spent ones go Sleeping into a Rival's empty slot." : "Each fills one of its resource slots. A Crisis flips them Awake.") + "</div>";
}

function setGolemType(number, index, type) {
    // Once known: a Golem taken from the map, turned over
    const golem = getGolems(getPlayer(number))[index];
    if (golem == null || !getFreeGolemTypes(golem).includes(type)) { return; }
    golem.type = type;
    showAllGolemPanels();
    SaveAllSettings();
}

function showAllGolemPanels() {
    players.filter(player => campaign.players[player.number] != null).forEach(showCampaignPanel);
}

function addGolem(number, type) {
    const player = getPlayer(number);
    if (!getFreeGolemTypes().includes(type)) { golemAdding = null; showCampaignPanel(player); return; }
    getGolems(player).push({ type: type, awake: false });
    getCampaignPlayer(player).golems = getGolems(player).length;
    golemAdding = null;
    // Every panel: what's left to add changes for everyone
    showAllGolemPanels();
    SaveAllSettings();
}

function flipGolem(number, index) {
    const golem = getGolems(getPlayer(number))[index];
    if (golem != null) { golem.awake = !golem.awake; }
    showCampaignPanel(getPlayer(number));
    SaveAllSettings();
}

// Spending one by hand: a human player's prelude, or the panel's Spent button (the user's mock-up)

let golemSpend = null;

function getGolemPreludeRows(player) {
    // Your prelude row: spend an Awake Golem. Stone-Speakers, once you've declared an ambition
    if (!player.isHuman || typeof campaign == "undefined" || campaign == null || campaign.players[player.number] == null) { return []; }
    const stone = player.stoneSpeakersOffer && player.stoneSpeakers == null
        ? [getTurnRow("<i class=\"bi bi-person-vcard\"></i>", "Stone-Speakers: end your turn now", "Take any Golems from Rivals, then roll the event die and resolve Crises if you roll one",
            "<button type=\"button\" class=\"btn btn-outline-primary btn-sm turnact\" id=\"stoneSpeakersStart\" onclick=\"returnToTurnWindow = true; closeTurnWindow(() => showStoneSpeakers(" + player.number + "))\">Use</button>")] : [];
    const awake = getGolems(player).map((golem, index) => ({ golem: golem, index: index })).filter(item => item.golem.awake);
    if (awake.length == 0) { return stone; }
    return stone.concat([getTurnRow("<i class=\"bi bi-gem\"></i>", "Spend an Awake Golem for its action", awake.map(item => getGolemName(item.golem)).join(", ") + ". Then it goes Sleeping into a Rival's empty resource slot",
        "<button type=\"button\" class=\"btn btn-outline-primary btn-sm turnact\" id=\"golemSpendStart\" onclick=\"returnToTurnWindow = true; closeTurnWindow(() => showGolemSpend(" + player.number + ", " + awake[0].index + "))\">Spend</button>")]);
}

// Stone-Speakers (the Caretaker's Guild card): "When you declare an ambition, you may end your turn
// immediately. If you do, take any Golems from Rivals, then roll the event die and resolve Crises if
// you roll it. (Don't resolve Edicts.)" Taken Golems fill its resource slots (the user)

const stoneSpeakersCard = 208;
let stoneSpeakers = null;

registerCampaignHook("ambitionDeclared", player => {
    if (!(player.guildCards || []).includes(stoneSpeakersCard)) { return undefined; }
    if (player.isHuman) { player.stoneSpeakersOffer = true; return undefined; }
    // A bot ends its turn for the Golems when Rivals hold 2 or more, or 1 and its card's actions are of little use
    const rivalGolems = getStoneSpeakersGolems(player);
    const card = playedCardList.find(played => played.playedByPlayerNumber == player.number);
    const useful = card != null && typeof getUsefulActionCount == "function" ? getUsefulActionCount(player, card) : 9;
    if (rivalGolems.length >= 2 || (rivalGolems.length == 1 && useful <= 1)) {
        useStoneSpeakers(player, rivalGolems.map(item => item.from.number + "|" + item.id),
            rivalGolems.length >= 2 ? "Its Rivals hold " + rivalGolems.length + " Golems: each counts when it wins an ambition." : "Its card's actions are of little use, and a Rival holds a Golem.");
    }
    return undefined;
});

function getStoneSpeakersGolems(player) {
    // [{ from, id, golem }] every Golem its Rivals hold
    return players.filter(other => other !== player && campaign.players[other.number] != null)
        .flatMap(other => getGolems(other).map((golem, index) => ({ from: other, id: "golem:" + (golem.type || "i" + index), golem: golem })));
}

function showStoneSpeakers(number) {
    const player = getPlayer(number);
    if (stoneSpeakers == null || stoneSpeakers.number != number) { stoneSpeakers = { number: number, picks: getStoneSpeakersGolems(player).map(item => item.from.number + "|" + item.id) }; }
    const rivals = players.filter(other => other !== player && campaign.players[other.number] != null);
    const rows = rivals.flatMap(other => {
        const held = getStoneSpeakersGolems(player).filter(item => item.from === other);
        if (held.length == 0) { return ["<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" disabled>" + getPlayerTag(other) + " &middot; none</button>"]; }
        return held.map(item => { const key = other.number + "|" + item.id; const on = stoneSpeakers.picks.includes(key);
            return "<button type=\"button\" class=\"btn btn-sm " + (on ? "btn-secondary" : "btn-outline-secondary") + "\" id=\"stoneTake_" + key.replace(/[|:]/g, "_") + "\" onclick=\"toggleStoneSpeakersPick('" + key + "')\">" + getPlayerTag(other) + " &middot; " + getGolemName(item.golem) + ", " + (item.golem.awake ? "Awake" : "Sleeping") + "</button>"; });
    });
    const declared = declaredAmbitions[declaredAmbitions.length - 1];
    showCampaignWindow("Stone-Speakers", "<p class=\"mb-2\">You declared " + (declared != null ? "<b>" + capitalise(declared) + "</b>" : "an ambition") + ". Stone-Speakers: you may end your turn now. If you do, take any Golems from Rivals, then roll the event die and resolve Crises if you roll one (not Edicts).</p>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">Take Golems from Rivals</div><div class=\"d-grid gap-1 mb-1\">" + rows.join("") + "</div>"
        + "<div class=\"small text-secondary\">They go into your resource slots, as they are.</div></div>"
        + "<div class=\"d-grid gap-2 mt-2\"><button type=\"button\" class=\"btn btn-primary\" id=\"stoneSpeakersEnd\" onclick=\"useStoneSpeakers(getPlayer(" + number + "), stoneSpeakers.picks)\">End my turn: " + (stoneSpeakers.picks.length > 0 ? "take them and roll" : "roll") + "</button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" onclick=\"stoneSpeakers = null; closeCampaignWindow()\">Carry on with my turn</button></div>", player);
}

function toggleStoneSpeakersPick(key) {
    stoneSpeakers.picks = stoneSpeakers.picks.includes(key) ? stoneSpeakers.picks.filter(pick => pick != key) : stoneSpeakers.picks.concat(key);
    showStoneSpeakers(stoneSpeakers.number);
}

function useStoneSpeakers(player, picks, why = null) {
    // Its turn ends: the Golems taken, then the event die
    const taken = [];
    // Each key "rival|golem:type": taken one at a time, as taking changes the lists
    picks.forEach(key => {
        const [from, id] = key.split("|");
        const rival = getPlayer(Number(from));
        const golem = getGolems(rival).find((item, at) => "golem:" + (item.type || "i" + at) == id);
        if (golem == null) { return; }
        taken.push("Player " + rival.number + "'s " + getGolemName(golem));
        stealGolem(rival, player, id);
    });
    const dice = rollEventDice();
    player.stoneSpeakers = { ended: true, taken: taken, dice: dice, resolved: !dice.crisis, why: why };
    stoneSpeakers = null;
    SaveAllSettings();
    if (player.isHuman) {
        showCampaignWindow("Stone-Speakers", getStoneSpeakersResultHtml(player) + (dice.crisis
            ? "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"stoneCrises\" onclick=\"startStoneSpeakersCrises(" + player.number + ")\">Resolve the Crises</button>"
            : "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"stoneDone\" onclick=\"closeCampaignWindow()\">OK: your turn ends</button>"), player);
    }
}

function getStoneSpeakersResultHtml(player) {
    const dice = player.stoneSpeakers.dice;
    const you = player.isHuman ? "You" : "Player " + player.number;
    return "<div class=\"turnsection\"><div class=\"setstep\"><span class=\"setnum\">&#10003;</span><span>" + (player.stoneSpeakers.taken.length > 0 ? you + " took " + player.stoneSpeakers.taken.join(", ") + " into " + (player.isHuman ? "your" : "its") + " resource slots." : you + " took no Golems.") + "</span></div></div>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">The app rolled</div><div class=\"mb-1\">" + getDiceHtml(dice) + "</div><div>" + (dice.crisis ? "<b>A Crisis.</b> Rolled cluster " + dice.cluster + ", rolled symbol " + planetSymbols[dice.symbol] + "." : "<b>An Edict</b>: nothing happens.") + "</div></div>"
        + (dice.crisis && !player.stoneSpeakers.resolved ? "<p class=\"small mb-2\">Resolve the Crises as at the end of a round: the Blight, then Fate cards, then the Court. Players' Golems flip Awake.</p>" : "");
}

function startStoneSpeakersCrises(number) {
    // The Crises window, mid-turn: its own event, so nothing of the round's end is touched
    const player = getPlayer(number);
    roundEvent = { kind: "stone", player: player, dice: player.stoneSpeakers.dice, carryOn: null };
    startCrises();
}

function finishStoneSpeakersCrises() {
    const player = roundEvent.player;
    roundEvent = null;
    if (player.stoneSpeakers != null) { player.stoneSpeakers.resolved = true; }
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    returnToTurnWindow = true;
    closeCampaignWindow();
    whenWindowsClosed(openTurnWindow);
}

function getStoneSpeakersTurnHtml(player) {
    // Its turn window once it has ended its turn: what happened, and the Crises to resolve
    if (player.stoneSpeakers == null || !player.stoneSpeakers.ended) { return null; }
    const html = getStoneSpeakersResultHtml(player)
        + (!player.stoneSpeakers.resolved ? "<button type=\"button\" class=\"btn btn-primary w-100 mb-2\" id=\"stoneCrisesTurn\" onclick=\"returnToTurnWindow = true; closeTurnWindow(() => startStoneSpeakersCrises(" + player.number + "))\">Resolve the Crises</button>" : "")
        + "<p class=\"small text-secondary mb-0\">" + (player.stoneSpeakers.why ? player.stoneSpeakers.why + " " : "") + (player.isHuman ? "Your" : "Its") + " turn has ended: no prelude and no actions. Tap Done.</p>";
    return getTurnSection("Stone-Speakers: " + (player.isHuman ? "your" : "its") + " turn ends", html);
}

function showGolemSpend(number, index) {
    golemSpend = { number: number, index: index, choice: null, to: undefined };
    if (getGolems(getPlayer(number))[index] != null && getGolems(getPlayer(number))[index].type == "protector") { golemSpend.choice = getProtectorDefaults(getPlayer(number)); }
    renderGolemSpend();
}

function showGolemDiscard(number, index) {
    // Discarded (the Golems card: "can be discarded ... like resources"): no action, and it isn't
    // spent, so no objective advances. It goes Sleeping into a Rival's empty slot like a spent one
    golemSpend = { number: number, index: index, choice: null, to: undefined, discard: true };
    renderGolemSpend();
}

function getProtectorPieces() {
    // Everything a Protector could repair: [{ key, system, label, count }]
    const rows = [];
    getSystemIds().forEach(id => {
        Object.keys(getSystem(id).ships).map(Number).forEach(owner => { const damaged = getShips(id, owner).damaged; if (damaged > 0) { rows.push({ key: id + "|" + owner, system: id, owner: owner, label: getSystemName(id) + " &middot; Player " + owner, count: damaged }); } });
        if (getSystem(id).imperial != null && getImperial(id).damaged > 0) { rows.push({ key: id + "|imperial", system: id, owner: "imperial", label: getSystemName(id) + " &middot; <span class=\"imperialtag\" style=\"padding:0 6px;border-radius:4px\">Imperial</span>", count: getImperial(id).damaged }); }
    });
    return rows;
}

function getProtectorFlagshipPieces() {
    // Damaged Flagship Upgrades and Armor: it repairs 1 of them
    if (typeof getFlagshipDamagedPieces != "function") { return []; }
    return players.filter(owner => typeof hasFlagship == "function" && hasFlagship(owner)).flatMap(owner => getFlagshipDamagedPieces(owner)
        .map(piece => ({ key: "flag|" + owner.number + "|" + piece.slot + "|" + piece.part, label: "Player " + owner.number + "'s Flagship &middot; " + piece.name + " " + (piece.part == "armor" ? "Armor" : "Upgrade") })));
}

function getProtectorDefaults(player) {
    // What it repairs unless told otherwise: its own ships, and the Empire's as a Regent; never a Rival's.
    // Its own Flagship's first damaged piece
    const own = getProtectorPieces().filter(row => row.owner === player.number || (row.owner == "imperial" && isRegent(player))).map(row => row.key);
    const flag = getProtectorFlagshipPieces().find(row => row.key.startsWith("flag|" + player.number + "|"));
    return flag != null ? own.concat(flag.key) : own;
}

function toggleProtectorPick(key) {
    const picks = Array.isArray(golemSpend.choice) ? golemSpend.choice : [];
    if (picks.includes(key)) { golemSpend.choice = picks.filter(pick => pick != key); }
    // Only 1 Flagship Upgrade or Armor
    else { golemSpend.choice = (key.startsWith("flag|") ? picks.filter(pick => !pick.startsWith("flag|")) : picks).concat(key); }
    renderGolemSpend();
}

function renderGolemSpend() {
    const player = getPlayer(golemSpend.number);
    const golems = getGolems(player);
    const golem = golems[golemSpend.index];
    if (golem == null) { closeCampaignWindow(); return; }
    const discard = golemSpend.discard === true;
    const button = (label, onclick, active, disabled = false, id = "") => "<button type=\"button\" class=\"btn btn-sm " + (active ? "btn-secondary" : "btn-outline-secondary") + "\"" + (id ? " id=\"" + id + "\"" : "") + (disabled ? " disabled" : " onclick=\"" + onclick + "\"") + ">" + label + "</button>";
    let html = "";
    // Which Golem: its Awake ones
    if (discard) {
        html += "<p class=\"mb-2\">Discard your " + (golem.awake ? "Awake" : "Sleeping") + " <b>" + getGolemName(golem) + "</b>" + (isOnHearth(player, golem) ? " from Golem Hearth" : " to free its resource slot") + ". It isn't spent, so it takes no action and no objective advances.</p>";
    } else {
        html += "<p class=\"mb-2\">Spend an Awake Golem for its action, in your prelude:</p><div class=\"d-flex flex-wrap gap-1 mb-2\">"
            + golems.map((item, at) => item.awake ? button(getGolemName(item), "golemSpend.index = " + at + "; golemSpend.choice = getGolems(getPlayer(" + player.number + "))[" + at + "].type == 'protector' ? getProtectorDefaults(getPlayer(" + player.number + ")) : null; renderGolemSpend()", at == golemSpend.index, false, "golemPick_" + at) : "").join("") + "</div>";
    }
    const type = golem.type;
    if (type == null) {
        html += "<div class=\"small text-secondary mb-2\">Which Golem is it?</div><div class=\"d-flex flex-wrap gap-1 mb-2\">" + getFreeGolemTypes(golem).map(key => button(golemTypes[key].name, "getGolems(getPlayer(" + player.number + "))[" + golemSpend.index + "].type = '" + key + "'; " + (key == "protector" ? "golemSpend.choice = getProtectorDefaults(getPlayer(" + player.number + ")); " : "") + "renderGolemSpend()", false)).join("") + "</div>";
    } else if (!discard) {
        html += "<div class=\"mb-2\"><b>" + golemTypes[type].name + "</b>: " + golemTypes[type].action + "</div>";
        if (type == "harvester") { html += "<div class=\"d-flex flex-wrap gap-1 mb-2\">" + preludeResources.map(resource => button(getGameIcon(resource) + " " + preludeResourceNames[resource], "golemSpend.choice = '" + resource + "'; renderGolemSpend()", golemSpend.choice == resource, false, "golemRes_" + resource)).join("") + "</div>"; }
        if (type == "protector") {
            const picks = Array.isArray(golemSpend.choice) ? golemSpend.choice : [];
            const rows = getProtectorPieces().map(row => ({ ...row, label: row.label + "<small>" + row.count + " damaged</small>" })).concat(getProtectorFlagshipPieces().map(row => ({ ...row, label: row.label + "<small>Repair 1 Upgrade or Armor</small>" })));
            html += "<div class=\"turnsection\"><div class=\"turnlabel\">Which ships?</div>" + (rows.length == 0 ? "<p class=\"small mb-0\">Nothing on the board is damaged.</p>"
                : rows.map((row, at) => "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\" id=\"golemFix_" + at + "\"" + (picks.includes(row.key) ? " checked" : "") + " onchange=\"toggleProtectorPick('" + row.key + "')\"><span>" + row.label + "</span></label>").join("")) + "</div>";
        }
        if (type == "warrior") {
            // Imperial ships too
            const systems = getSystemIds().filter(id => Object.keys(getSystem(id).ships).some(owner => getShips(id, Number(owner)).damaged > 0) || (getSystem(id).imperial != null && getImperial(id).damaged > 0));
            html += systems.length == 0 ? "<div class=\"small text-secondary mb-2\">No damaged ships on the board.</div>"
                : "<div class=\"d-flex flex-wrap gap-1 mb-2\">" + systems.map(id => button(getSystemShortName(id), "golemSpend.choice = '" + id + "'; renderGolemSpend()", golemSpend.choice == id, false, "golemSys_" + id)).join("") + "</div>";
        }
        if (type == "seeker") { html += "<div class=\"small text-secondary mb-2\">Then make the Catapult move in the Move window: it uses none of your actions.</div>"; }
        // Its action is optional (Golem Actions: "to optionally take their actions")
        html += "<div class=\"mb-2\">" + button("Skip its action", "golemSpend.skip = !golemSpend.skip; renderGolemSpend()", golemSpend.skip === true, false, "golemSkip") + "</div>";
    }
    // Where it goes: you place it in a Rival's empty resource slot; you keep it only if no Rival has one
    // (the Golems card)
    const rivals = players.filter(other => other !== player && campaign.players[other.number] != null);
    const room = rivals.filter(other => getEmptySlots(other) > 0);
    if (room.length == 0) {
        golemSpend.to = null;
        html += "<div class=\"small mt-2 mb-2\" id=\"golemKeep\">No Rival has an empty resource slot, so you keep it, Sleeping.</div>";
    } else {
        if (golemSpend.to === null) { golemSpend.to = undefined; }
        html += "<div class=\"small text-secondary mt-2 mb-1\">Which Rival's empty resource slot do you place it in?</div><div class=\"d-grid gap-1 mb-2\">"
            + rivals.map(other => {
                const empty = getEmptySlots(other);
                return button(getPlayerTag(other) + " &middot; " + (empty > 0 ? empty + " empty slot" + (empty == 1 ? "" : "s") : "no empty slot"), "golemSpend.to = " + other.number + "; renderGolemSpend()", golemSpend.to === other.number, empty == 0, "golemTo_" + other.number);
            }).join("") + "</div>";
    }
    const caretaker = getCaretaker();
    if (!discard && caretaker != null && campaign.act == 1) { html += "<div class=\"empirenote mb-2\">Use the Golems: " + (caretaker === player ? "your" : getPlayerTag(caretaker) + "'s") + " objective advances 2.</div>"; }
    const ready = type != null && golemSpend.to !== undefined && (discard || !(type == "harvester" && golemSpend.choice == null && !golemSpend.skip));
    const repairs = type == "protector" && !golemSpend.skip && Array.isArray(golemSpend.choice) ? getProtectorPieces().filter(row => golemSpend.choice.includes(row.key)).reduce((total, row) => total + row.count, 0) : 0;
    const label = discard ? "Discard the " + golemTypes[type].name : "Spend the " + golemTypes[type].name + (repairs > 0 ? ": repair " + repairs + " ship" + (repairs == 1 ? "" : "s") : "");
    html += "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"golemSpendDone\"" + (ready ? " onclick=\"confirmGolemSpend()\"" : " disabled") + ">" + (ready ? label : "Choose " + (type == null ? "which Golem" : golemSpend.to === undefined ? "where it goes" : "what it does")) + "</button>";
    showCampaignWindow(discard ? "Discard a Golem" : "Spend a Golem", html, player);
}

function confirmGolemSpend() {
    const player = getPlayer(golemSpend.number);
    const golem = getGolems(player)[golemSpend.index];
    if (golem == null) { return; }
    const type = golem.type;
    // Discarded: it only moves on
    if (golemSpend.discard) {
        passGolem(player, golemSpend.index, golemSpend.to);
        golemSpend = null;
        SaveAllSettings();
        closeCampaignWindow();
        return;
    }
    // Its action, unless skipped
    const skip = golemSpend.skip === true;
    if (!skip) { applyGolemAction(player, type, golemSpend.choice); }
    passGolem(player, golemSpend.index, golemSpend.to);
    noteGolemSpent(player);
    const seeker = type == "seeker" && player.isHuman && !skip;
    golemSpend = null;
    SaveAllSettings();
    closeCampaignWindow();
    // The Seeker's Catapult: the Move window, free
    if (seeker) { setTimeout(() => { showHumanBoardAction("move"); humanMove.seeker = true; document.getElementById("boardActionTitle").innerHTML = "Seeker Golem"; renderHumanMove(); }, 400); }
}

// A bot spends its Awake Golems in its prelude, when they're of use (the user): Seeker to move out
// early in a campaign or when boxed in, Protector with damaged ships, Warrior on a Rival's damaged
// fleet, Harvester for a resource it needs. With no use, only if it needs the space, and never one
// that's only for space while the Caretaker is close to its objective

let botSeeker = null;

function getGolemPreludeOffers(player) {
    if (player.isHuman || campaign == null || campaign.players[player.number] == null) { return []; }
    const golems = getGolems(player);
    const caretaker = hasFate(player, 5);
    const offers = [], given = {};
    let passed = 0;
    golems.forEach((golem, index) => {
        if (!golem.awake) { return; }
        const plan = getBotGolemUse(player, golem);
        const careClose = !caretaker && getCaretaker() != null && (getCampaignPlayer(getCaretaker()).objective ?? 99) <= caretakerCloseObjective;
        const needsSpace = !caretaker && getEmptySlots(player) == 0;
        const to = getGolemReceiver(player, given);
        // The Caretaker keeps them while they serve its Fate (campaign/caretaker.js)
        const reason = caretaker ? getCaretakerSpendReason(player, golem, plan, to, passed, offers.length) : null;
        if (caretaker ? reason == null : plan == null && !needsSpace) { return; }
        if (careClose && !needsSpace) { return; }
        if (to != null) { passed++; given[to.number] = (given[to.number] || 0) + 1; }
        offers.push({ label: "Spend a Golem", golem: true, golemIndex: index, golemType: golem.type, golemChoice: plan != null ? plan.choice : null, giveTo: to != null ? to.number : null, decided: true,
            text: "spend its Awake " + getGolemName(golem) + " Golem" + (plan != null ? ": " + plan.text : caretaker ? "" : " (for the space)") + ". Then it goes Sleeping into " + (to != null ? "Player " + to.number + "'s empty resource slot" : "its own slot (no Rival has room)"),
            why: caretaker ? reason : plan != null ? plan.why : "Its resource slots are full." });
    });
    return offers;
}

function getBotGolemUse(player, golem) {
    // { choice, text, why } or null
    const n = player.number;
    if (golem.type == "protector") {
        // Its own, and the Empire's as a Regent: never a Rival's (Protector: "any ships of your choice")
        const picks = getProtectorDefaults(player);
        const rows = getProtectorPieces().filter(row => picks.includes(row.key));
        const own = rows.filter(row => row.owner === n).reduce((total, row) => total + row.count, 0);
        const imperial = rows.filter(row => row.owner == "imperial").reduce((total, row) => total + row.count, 0);
        const flag = picks.some(pick => pick.startsWith("flag|"));
        if (own + imperial == 0 && !flag) { return null; }
        const parts = [own > 0 ? "its " + own + " damaged ship" + (own == 1 ? "" : "s") : null, imperial > 0 ? imperial + " damaged Imperial ship" + (imperial == 1 ? "" : "s") : null, flag ? "1 Flagship piece" : null].filter(part => part != null);
        return { choice: picks, text: "repair " + parts.join(", "), why: "Damaged ships it can fight with again." };
    }
    if (golem.type == "warrior") {
        const score = id => Object.keys(getSystem(id).ships).map(Number).reduce((total, owner) => total + (owner == n ? -getShips(id, owner).damaged : getShips(id, owner).damaged), 0);
        const best = getSystemIds().filter(id => score(id) > 0).sort((a, b) => score(b) - score(a))[0];
        return best != null ? { choice: best, text: "destroy the damaged ships at " + getSystemName(best), why: "Its Rivals' damaged ships there." } : null;
    }
    if (golem.type == "harvester") {
        const resource = preludeResources.slice().sort((a, b) => getResourceNeed(player, b) - getResourceNeed(player, a))[0];
        return getResourceNeed(player, resource) > 0 && getResourceSupply(resource) > 0 ? { choice: resource, text: "gain 1 " + preludeResourceNames[resource], why: "A resource it needs." } : null;
    }
    if (golem.type == "seeker") {
        // Moving out while it has nowhere to build where its pieces are, from the board (#259)
        const boxed = !getBuildableSystems(n).some(id => isPlanet(id) && getEmptySlotCount(id) > 0);
        if (!boxed) { return null; }
        botSeeker = { player: n };
        let move;
        try { move = getFallbackMove(player); } finally { botSeeker = null; }
        return move != null ? { choice: { from: move.from, to: move.to, count: move.count, damaged: move.damaged || 0 }, text: "Catapult move " + (move.count + (move.damaged || 0)) + " ships " + getSystemName(move.from) + " &rarr; " + getSystemName(move.to), why: "To move out into the open." } : null;
    }
    return null;
}

function getAwakenOffers(player, wants, can) {
    // Awaken (Golem Beacon): take the Golems it controls from the board onto Golem Hearth. Decided
    // from the board, which then counts them on its panel (#85 stage 7d, campaign/fateboard.js)
    if (!hasFate(player, 5) || campaign.act != 1 || !can("influence")) { return []; }
    const systems = getSystemIds().filter(id => getTokens(id).some(token => token.kind == "golem") && getControllerFor(id, player.number) == player.number);
    if (systems.length == 0) { return []; }
    const count = systems.reduce((total, id) => total + getTokens(id).filter(token => token.kind == "golem").length, 0);
    return [{ label: "Awaken instead of an Influence (Golem Beacon)", text: "take the " + (count == 1 ? "Golem" : count + " Golems") + " it controls at " + systems.map(getSystemName).join(" and ") + " onto Golem Hearth (Awake if it's winning a declared ambition)",
        decided: true, why: "Each Golem it has counts when it wins an ambition, and spending one advances its objective.", where: { kind: "fate:awaken", systems: systems } }];
}

function getBargainOffers(player, wants, can) {
    // Bargain (Dealmakers): when a Rival could secure a card in the Court, the Steward takes over
    // their agents' worth of influence and then secures it. The player checks the Court
    if (!(player.guildCards || []).includes(206) || !can("secure")) { return []; }
    // With the Court entered: the card whose Rival has the most agents on it, for the most Influences
    // (the same choices as a human player's, guildhuman.js)
    // Never the Imperial Council: a Rival securing it could take the First Regent tile
    const council = typeof getCouncilEntry == "function" ? getCouncilEntry() : null;
    const choices = isMarketKnown() ? getBargainChoices(player).filter(choice => choice.entry !== council) : [];
    if (isMarketKnown() && choices.length == 0) { return []; }
    const best = choices.sort((a, b) => getMarketAgents(b.entry, b.rival) - getMarketAgents(a.entry, a.rival))[0];
    if (best == null) {
        return [{ label: "Bargain instead of a Secure (Dealmakers)", text: "choose a Court card a Rival could secure: they secure it without capturing; it influences once for each of their agents there, then secures once" }];
    }
    const agents = getMarketAgents(best.entry, best.rival);
    const name = getCourtCard(best.entry.number).name;
    return [{ label: "Bargain instead of a Secure (Dealmakers)", text: "Player " + best.rival.number + " secures " + name + " without capturing; it then Influences " + (agents == 1 ? "once" : agents + " times") + " and Secures once. The app moves the card",
        bargain: { entry: best.entry.number, rival: best.rival.number, agents: agents }, decided: true, why: "Player " + best.rival.number + " has " + agents + " agent" + (agents == 1 ? "" : "s") + " on " + name + ": an Influence for each." }];
}

registerCampaignHook("applyOffer", (player, offer) => {
    // A bot's Bargain: the Rival secures the card in the app's Court; its Influences and Secure join its plan (turnplan.js)
    if (offer.bargain == null) { return undefined; }
    const entry = courtMarket.find(item => item.number == offer.bargain.entry);
    const rival = getPlayer(offer.bargain.rival);
    if (entry != null && rival != null) { offer.bargain.agents = bargainForCard(player, entry, rival).agents; }
    return undefined;
});

function getBargainSecurePlan(player, influences) {
    // The card its Bargain's Influences let it secure, the one it values most: { secure, influences }
    // (#268). The Influences it doesn't need there go where they'd do most, as if those are placed
    const agentsLeft = getAgentsLeft(player);
    const most = Math.min(influences, agentsLeft == null ? influences : agentsLeft);
    const needed = entry => Math.max(0, Math.max(0, ...getRivalAgents(entry, player)) + 1 - getMarketAgents(entry, player));
    const target = courtMarket.filter(entry => !isMarketCardClosed(entry) && !isParanoidBlocked(entry, player) && needed(entry) <= most && getMarketCardValue(player, entry) > 0)
        .sort((a, b) => getMarketCardValue(player, b) - getMarketCardValue(player, a))[0];
    if (target == null) { return null; }
    const first = Array.from({ length: needed(target) }, () => target);
    // The rest, chosen with the first ones placed
    const had = target.agents[player.number];
    target.agents[player.number] = getMarketAgents(target, player) + first.length;
    const rest = getInfluenceSequence(player, influences - first.length);
    if (had === undefined) { delete target.agents[player.number]; } else { target.agents[player.number] = had; }
    return { secure: target, influences: first.concat(rest) };
}

function getBargainSteps(player) {
    // The Influences and Secure a bot's Bargain gives it, first in its plan
    const spent = (player.guildActions != null && player.guildActions.spent != null) ? player.guildActions.spent : [];
    return spent.filter(offer => offer.bargain != null).flatMap(offer => Array.from({ length: offer.bargain.agents }, () => ({ action: "influence", reason: "From its Bargain (Dealmakers): an Influence for each of Player " + offer.bargain.rival + "'s agents there." }))
        .concat({ action: "secure", reason: "From its Bargain (Dealmakers): then it Secures once." }));
}

function getFateMarketBonus(player, entry) {
    // The Advocate wants Guild cards, for their Preludes. In Acts II and III, what its Fate steers
    // it towards (steering.js)
    const card = getCourtCard(entry.number);
    const steer = getSteerMarketBonus(player, entry);
    return ((hasFate(player, 4) && card != null && card.type == "guild") ? 1 : 0) + (steer != null ? steer.value : 0);
}

// The bot's turn window: its Fate

function getFateTurnSection(player) {
    const state = getCampaignPlayer(player);
    const fate = getFate(state.fate);
    const rules = fateRules[state.fate];
    if (fate == null) { return ""; }
    let html = "";
    if (state.objective != null) {
        const start = state.objectiveStart || state.objective;
        const done = start > 0 ? Math.round((start - state.objective) / start * 100) : 100;
        html += "<div class=\"small\">Objective <b>" + state.objective + "</b> to go" + (state.objectiveStart != null ? " (from " + state.objectiveStart + ")" : "")
            + "<div class=\"objbar\"><div style=\"width:" + done + "%\"></div></div>" + getFateObjectiveText(fate, campaign.act) + "</div>";
    } else if (campaign.act == 3) {
        // Act III "A" and "B" Fates: grand ambitions, asked about at the end of each chapter
        html += "<div class=\"small\">" + getFateObjectiveText(fate, 3) + "</div>";
    }
    // In Acts II and III: what its Fate steers it towards (steering.js), where the bots have learned it
    html += getCharacterHtml(player);
    const steering = getSteerHtml(player);
    if (steering != "") { html += steering; }
    else if (rules == null || !rules.taught || campaign.act > 1) { html += "<div class=\"small text-secondary mt-1\">The bots don't play towards this Fate's " + (campaign.act == 3 && state.objective == null ? "grand ambitions" : "objective") + " yet.</div>"; }
    if (followsPartisanSeizing(player)) {
        // The Partisan's Ability in Act I, everyone's Law from Act II (#284)
        const seize = campaign.partisanSeize;
        const now = seize != null && seize.player == player.number && seize.round == roundNumber && seize.turn == turnNumber;
        const why = !hasFate(player, 6) ? "" : campaign.act == 1 ? "Getting the initiative advances its objective." : "Each card it plays while it has the initiative advances its objective (Show Your Leadership).";
        html += "<div class=\"empirenote\">" + (now ? "<b>Seized the initiative</b> by Provoking " + preludeResourceNames[seize.resource] + " Outrage (Partisan Seizing). "
            : "<b>Partisan Seizing:</b> it seizes the initiative by Provoking Outrage of a resource it doesn't need, never by discarding a second card. ")
            + why + "</div>";
    }
    if (hasFate(player, 1)) {
        html += "<div class=\"empirenote\">" + (isFirstRegent(player) ? "<b>First Regent:</b> each ambition it wins now advances its objective by the Power it gains."
            : "<b>Not First Regent:</b> it wants the Imperial Council, to become First Regent and advance its objective with ambitions it wins.")
            + ((getCampaignPlayer(player).buried || []).includes("Imperial Authority") ? "" : " <b>Imperial Authority:</b> it may tax any Empire-controlled city as if it were its own, ignoring the Presence and Truce Laws (no Captives).") + "</div>";
    }
    if (hasFate(player, 8) && campaign.act == 1) {
        const top = getCampaignPlayer(player).faithfulTop || 0;
        html += "<div class=\"empirenote\"><b>Faithful stack:</b> " + (top > 0 ? "the " + top + " is on top. Each ambition it wins advances its objective by that card's action pips, so it Teaches to bring a lower card to the top."
            : "it's empty: each ambition it wins advances its objective 10.") + "</div>";
    }
    if (hasFate(player, 5)) {
        const golems = getCampaignPlayer(player).golems || 0;
        html += "<div class=\"empirenote\"><b>Golems:</b> it has " + golems + ". Each ambition it wins advances its objective 2 for each Golem, and each Golem anyone spends in a Prelude advances it 2. "
            + "It Awakens Golems it controls on the map (Golem Beacon), and keeps them for the ambitions it can win. It spends them when no Rival has room to take one, when that completes its objective, or at the end of the Act.</div>";
    }
    if (hasFate(player, 4)) {
        html += "<div class=\"empirenote\"><b>Guild Overseers:</b> " + (!hasOverseers(player) ? "it no longer has them." : isPlacedInDeclaredAmbition(player)
            ? "it's first or second for a declared ambition, so it can use its Guild card actions. It uses Guild Preludes that discard themselves, and Recovers, to advance its objective."
            : "it isn't first or second for a declared ambition, so it can't use its Guild card actions this turn.") + "</div>";
    }
    if (hasFate(player, 7) && (player.guildCards || []).includes(201)) {
        html += "<div class=\"empirenote\"><b>Imperial Officers:</b> it ignores the Presence and Movement Laws, so it can move and attack with any Imperial ships, even where it has no ships."
            + (isRegent(player) ? " Attacking alongside Imperial ships, each Trophy advances its objective." : "") + "</div>";
    }
    // Use Imperial Foundries needs a ship of its own at each of its starports (#166)
    if ((player.guildCards || []).includes(201) && (player.starportsValue || 0) > 0) {
        html += "<div class=\"empirenote\"><b>Use Imperial Foundries:</b> when it moves, it leaves at least 1 of its ships at each of its starports. At the Edicts, 1 ship at each can become an Imperial ship.</div>";
    }
    // Collapsed, its objective in the header (#242)
    // Its character first (personality.js, #299)
    const character = getCharacter(player);
    const chips = (character != null ? [character.name] : []).concat(state.objective != null ? ["Objective " + state.objective + " to go"] : []);
    return getCollapsibleTurnSection("fate", "Fate: " + fate.name, chips, html);
}

// Panels: the objective's progress and the Fate's other cards

function getFatePanelHtml(player) {
    const state = getCampaignPlayer(player);
    const fate = getFate(state.fate);
    if (fate == null) { return ""; }
    let html = "";
    if (state.objective != null && state.objectiveStart > 0) {
        const done = state.objectiveStart - state.objective;
        html += "<div class=\"mx-3 mb-2 small text-center\">" + fate.name + (campaign.act == 3 ? " final objective" : " objective") + ": <b>" + done + " of " + state.objectiveStart + "</b> done"
            + "<div class=\"objbar\"><div style=\"width:" + Math.round(done / state.objectiveStart * 100) + "%\"></div></div></div>";
    } else if (campaign.act == 3 && getLaterFate(state.fate, 3) != null && getLaterFate(state.fate, 3).grand != null) {
        html += "<div class=\"mx-3 mb-2 small text-center\">Grand ambitions: <b>" + getLaterFate(state.fate, 3).grand + "</b></div>";
    }
    const rules = fateRules[state.fate];
    // The Believer's Faithful stack: the number of the card on top (0 when it's empty), in Act I
    if (hasFate(player, 8) && campaign.act == 1) {
        html += "<div class=\"favors\"><span class=\"lbl\">Faithful stack: top card</span><span class=\"favorstep\"><button type=\"button\" onclick=\"stepCampaign('faithful', " + player.number + ", -1)\" aria-label=\"One card fewer\"><i class=\"bi bi-dash\"></i></button>"
            + "<b>" + (state.faithfulTop || 0) + "</b><button type=\"button\" onclick=\"stepCampaign('faithful', " + player.number + ", 1)\" aria-label=\"One card more\"><i class=\"bi bi-plus\"></i></button></span></div>";
    }
    // Golems, for every player once a Caretaker is in the game
    html += getGolemPanelHtml(player);
    // Merchant League's frozen resources, for Summit deals (negotiation.js)
    html += getLeagueHtml(player);
    // The Pirate Hoard and Arsenal Keepers (cardstores.js)
    html += getCardStoresHtml(player);
    // A bot Conspirator's face-down Conspiracies, to foil (grand.js)
    html += getConspiracyPanelHtml(player);
    const other = (rules == null || campaign.act != 1) ? [] : (rules.other || []).filter(name => !(state.buried || []).includes(name));
    if (other.length > 0) {
        html += "<div class=\"fatecards\"><span class=\"boardgrouplabel mb-0 me-1\">Fate</span>" + other.map(name => "<span class=\"fatechip\">" + name + "</span>").join("") + "</div>";
    }
    return html;
}

// The Intermission: each Fate's Resolution card

function getResolutionHtml(player) {
    // The Act just played's Resolution card (Act II's: campaign/courtdeck.js)
    const state = getCampaignPlayer(player);
    const rules = getResolutionRules(state.fate, campaign.act);
    if (rules == null) { return "Follow its Resolution card."; }
    return (state.completed ? rules.completed : rules.failed) + getStoresResolutionText(player);
}

function applyResolutions() {
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        const rules = getResolutionRules(state.fate, campaign.act);
        // A failed Act II: Repressed Faith, and the Monopolies no one holds scrapped (doctrine.js, monopolies.js)
        applyDoctrineResolution(player, state);
        applyBreakerResolution(player, state);
        applyTokenResolution(player, state);
        applyMonopolyResolution(player, state);
        applyCaretakerResolution(player, state);
        if (rules == null) { return; }
        // Cards that go back into the Court deck either way (Guild Overseers), or on a fail (Dealmakers, Stone-Speakers)
        const lose = (rules.lose || []).concat(state.completed ? [] : rules.loseOnFail || []);
        player.guildCards = player.guildCards.filter(number => !lose.includes(number));
        if (state.completed) {
            (rules.gain || []).forEach(number => { if (!player.guildCards.includes(number)) { player.guildCards.push(number); } });
            // The Believer: The Young Light becomes The Prophet
            if (rules.swap != null && player.guildCards.includes(rules.swap.from)) { player.guildCards = player.guildCards.filter(number => number != rules.swap.from).concat(rules.swap.to); }
            // Edicts it adds to the rules booklet (Guilds Decry Terror, the Partisan's Act II)
            campaign.edicts = campaign.edicts || [];
            (rules.addEdicts || []).forEach(number => { if (!campaign.edicts.includes(number)) { campaign.edicts.push(number); } });
        } else {
            campaign.edicts = (campaign.edicts || []).filter(number => !(rules.scrapEdicts || []).includes(number));
            if (rules.failClearsOutrage) { player.outraged = []; }
        }
        showGuildCardsRow(player);
    });
}
