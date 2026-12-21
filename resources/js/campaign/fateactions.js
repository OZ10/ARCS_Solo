// Blighted Reach campaign (#85): the Act II and III Fate cards' own actions for bots, offered in
// the bot's prelude window like any Guild card's (Claim Fief, Building Bunkers, Repair Hammer...).
// Each is decided from the app's board, with its place (campaign/fateboard.js). The Pathfinder's Clues
// are still for the player to carry out. Act I's (Spy, Recover, Teach...) are in fatebots.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function isFateActionPlayer(player, fate, acts) {
    return campaign != null && !player.isHuman && acts.includes(campaign.act) && hasFate(player, fate);
}

function getFateActionOffers(player, wants, can) {
    // Instead of one of its card's actions. Called from fatebots.js's guildActionOffers. Each is
    // decided from the app's board, with its place (campaign/fateboard.js, #85 stage 7d): none when
    // the board has nowhere for it
    const offers = [];
    const instead = (name, action) => name + " instead of " + replacedActionNames[action];
    const add = (name, action, kind, extras) => {
        if (!can(action)) { return; }
        const decided = getFateBoardOffer(player, kind, can);
        if (decided == null) { return; }
        offers.push(Object.assign({ label: instead(name, action), text: decided.text, decided: true, why: decided.why, where: decided.where }, extras));
    };

    // The Warden: a Seat above one of its Loyal cities in a cluster with no Seat
    // With Claims of Nobility, whoever holds it now (campaign/warden.js)
    if (campaign != null && !player.isHuman && isClaimsHolder(player)) { add("Claim Fief", "tax", "seat"); }
    // Warden's Levy
    if (campaign != null && !player.isHuman && hasWardensLevy(player)) { add("Levy", "tax", "levy"); }
    // The Survivalist: a Bunker captures a Rival's agent, and Bunkers count with Captives
    if (isFateActionPlayer(player, 18, [3]) && player.agentsOut !== true) { add("Build a Bunker", "build", "bunker", { gains: { captives: 1 } }); }
    // The Planet Breaker: Hammer Fragments, then the Planet Hammer
    if (isFateActionPlayer(player, 11, [2])) {
        add("Repair Hammer", "repair", "fragment");
        // Or one its prelude's Moves reach this turn, such as its Flagship's Slipstream Drive or a Fuel's Move:
        // the offers are decided before those are on the board (the Planet Breaker review, 2026-12-21)
        if (!offers.some(offer => offer.where != null && offer.where.kind == "fate:fragment") && can("repair")) {
            const later = withBoardCopy(() => {
                getBotPreludeSpent(player).filter(offer => offer.where != null && !offer.applied && !isFateBoardStep(offer.where)).forEach(offer => applyBoardStep(player, offer.where));
                return getFateBoardOffer(player, "fragment", can);
            });
            if (later != null) { offers.push({ label: instead("Repair Hammer", "repair"), text: later.text, decided: true, why: later.why, where: later.where }); }
        }
    }
    if (campaign != null && !player.isHuman && hasPlanetHammer(player)) {
        add("Break World", "battle", "break");
        add("Prepare", "build", "prepare");
    }
    // The Refugees' Resettle, for any holder (campaign/planetbreaker.js)
    offers.push(...getResettleOffers(player, can));
    // The Blight Speaker: Spore Ships
    offers.push(...getSpawnOffers(player, can));
    // Blight Fury's Anger, and Blight Reapers' Harvest for any holder (campaign/blightcards.js)
    offers.push(...getAngerOffers(player, can), ...getHarvestOffers(player, can));
    // Song of the Banner, and Happy Hosts for any holder (campaign/hegemon.js)
    offers.push(...getBannerOffers(player, can), ...getPacifyOffers(player, can));
    // The Naturalist: Spore Guides
    if (isFateActionPlayer(player, 21, [3])) { add("Seed", "build", "seed"); }
    // The Founder: Freedom Fighters
    if (isFateActionPlayer(player, 2, [3])) { add("Incite Revolt", "battle", "revolt"); }
    // The Pathfinder (Act III): Use the Portal
    if (isFateActionPlayer(player, 9, [3])) { add("Use the Portal", "move", "portal"); }
    return offers;
}
function canDeclareEmpathWithWitness(player) {
    // Witnesses: "You may declare Empath", when it isn't declared yet and a marker is left
    return !declaredAmbitions.includes("empath") && canPreludeDeclare(player) && !isDeclareBlocked(player, null, "empath");
}

function getFatePreludeOffers(player) {
    // In its prelude. Called from fatebots.js's preludeOffers
    const offers = [];
    // The Hegemon: Banners, more than once if it can
    if (isFateActionPlayer(player, 10, [2, 3])) {
        // At its Flagship's planet, when the board shows it can (campaign/fateboard.js)
        const banner = getFateBoardOffer(player, "banner");
        if (banner != null) { offers.push({ label: "Plant a Banner", text: banner.text, decided: true, why: banner.why, where: banner.where }); }
    }
    // The Pathfinder (Act III): its Pilgrims a step towards the Portal, once a turn (campaign/fateboard.js)
    if (isFateActionPlayer(player, 9, [3])) {
        const pilgrims = getFateBoardOffer(player, "pilgrims");
        if (pilgrims != null) { offers.push({ label: "Move Pilgrims", text: pilgrims.text, decided: true, why: pilgrims.why, where: pilgrims.where }); }
    }
    // The Pacifist: a Witness at a Psionic planet it controls, flipped and taken (campaign/fateboard.js)
    if (isFateActionPlayer(player, 14, [2])) {
        const witness = getFateBoardOffer(player, "witness");
        // "You may declare Empath": when it isn't, and it would place in it with this Psionic (the Pacifist review, 2026-12-21)
        const empath = witness != null && canDeclareEmpathWithWitness(player) && botMayDeclare(player, "empath") && getAmbitionPlacePoints(player, "empath", ambitionResources.empath(player) + 1) >= 1;
        if (witness != null) { offers.push({ label: "Take a Witness", text: witness.text + (empath ? ", and declare Empath" : ""), gains: { psionics: 1 }, decided: true,
            why: witness.why + (empath ? " With Empath declared, Spread Empathy counts the Psionics it spends in its preludes." : ""), where: witness.where, declares: empath ? "empath" : null }); }
    }
    // The Pathfinder: Clues to the Portal. With its Flagship at a planet with no Clue, it pays the resource it
    // has most of; the app places a bot holder's Clue, or asks a human holder (campaign/fatehuman.js)
    const clue = isFateActionPlayer(player, 9, [2]) ? getClueOffer(player) : null;
    if (clue != null) {
        offers.push(clue);
    } else if (isFateActionPlayer(player, 9, [2]) && campaign.portalHolder == null && preludeResources.some(resource => player[resource + "Value"] > 0)) {
        // A game saved before the app kept the Clues
        offers.push({ label: "Uncover a Clue", text: "with its Flagship at a planet with no Clue, spend 1 resource different from every planet type in that cluster. The player to its right places a Clue (Uncovering Clues). Take the resource off its panel" });
    }
    return offers;
}
