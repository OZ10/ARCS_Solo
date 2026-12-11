// Guild actions (#86): some Guild cards have an action a bot can take in place of one of its
// normal actions, such as Abduct instead of a Battle (see replacesActions in court.js). After a
// bot's prelude it offers the ones it would like in the same window, and the player ticks the
// ones worth doing. The chances are in rules.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// How each normal action reads in the window
const replacedActionNames = { battle: "a Battle", build: "a Build", influence: "an Influence", tax: "a Tax", move: "a Move", repair: "a Repair" };

function canUseGuildActionInsteadOf(player, action) {
    // The bot holds a card it could use in place of this action. Pressgang needs captives to return
    return getPlayerGuildCards(player).some(card => (card.replacesActions || []).some(guildAction =>
        guildAction.replaces == action && (guildAction.name != "Pressgang" || player.captivesValue > 0)));
}

function getBotActionCount(player) {
    // How many actions the bot has this turn: its card's, plus any extra from its prelude.
    // A Weapon only turns one of the card's actions into a Battle, so adds none
    const play = getBotPlay(player);
    if (play == null) { return 0; }
    const spent = (player.prelude != null && player.prelude.spent != null) ? player.prelude.spent : [];
    // A free prelude move (Slipstream Drive) isn't one of its actions
    return play.count + spent.filter(offer => offer.action != null && !offer.converts && !offer.free).length;
}

function getGuildActionOffers(player) {
    // What the bot would like to do this turn, in the same form as its prelude offers
    // In a campaign, Guild Overseers can stop them (campaignhooks.js)
    if (runCampaignHook("guildActionsBlocked", player) === true) { return []; }
    // On a whim: less often on the easier difficulties, never on the hardest (#71)
    const wants = chance => Math.random() * 100 < Math.min(getWhimChance(chance), preludeChance.max);
    const holds = name => getPlayerGuildCards(player).some(card => (card.replacesActions || []).some(guildAction => guildAction.name == name));
    const can = action => canBotTakeAction(player, action);
    const labelFor = (name, action) => name + " instead of " + replacedActionNames[action];
    let offers = [];

    // Abduct: captures from a Court card with fewer Rival agents than its Weapon icons, so it
    // needs at least 2. The most use when chasing Tyrant. The Court isn't tracked, so the player
    // checks there's such a card and adds the captives
    const weaponIcons = player.weaponsValue + getGuildIconCount(player, "weapons");
    if (holds("Abduct") && can("battle") && weaponIcons >= 2 && isMarketKnown()) {
        // With the market entered it knows which card it could abduct from, so decides
        const rivalsOn = entry => getRivalAgents(entry, player).reduce((total, agents) => total + agents, 0);
        const entry = courtMarket.filter(candidate => rivalsOn(candidate) > 0 && rivalsOn(candidate) < weaponIcons).sort((a, b) => rivalsOn(b) - rivalsOn(a))[0];
        if (entry != null) {
            // The app moves them to its Captives, as for a human player's Abduct (guildhuman.js)
            offers.push({ label: labelFor("Abduct", "battle"), text: "capture the " + rivalsOn(entry) + " Rival agent" + (rivalsOn(entry) == 1 ? "" : "s") + " on " + getCourtCard(entry.number).name + " (the app makes them its Captives)",
                decided: true, why: "It has " + weaponIcons + " Weapon icons, more than the Rival agents on that card.", abduct: entry.number });
        }
    } else if (holds("Abduct") && can("battle") && weaponIcons >= 2) {
        const chasingTyrant = isAmbitionInPlay("tyrant") && isChasingAmbition(player, "tyrant");
        if (wants(guildActionChance.abduct + (chasingTyrant ? guildActionChance.abductTyrant : 0))) {
            offers.push({ label: labelFor("Abduct", "battle"),
                text: "capture all Rival agents from a Court card with fewer than " + weaponIcons + " Rival agents, if there is one (add the captives yourself)" });
        }
    }

    // Execute or Pressgang use up all its captives, so not if it's chasing Tyrant with them.
    // Execute if it wants trophies for Warlord, otherwise Pressgang for resources
    const captives = player.captivesValue;
    if (captives > 0 && !(isAmbitionInPlay("tyrant") && isChasingAmbition(player, "tyrant"))) {
        const wantsTrophies = isAmbitionInPlay("warlord") && isChasingAmbition(player, "warlord");
        if (holds("Execute") && can("influence") && (wantsTrophies || wants(guildActionChance.execute))) {
            offers.push({ label: labelFor("Execute", "influence"), text: "move " + captives + " Captive" + (captives == 1 ? "" : "s") + " to its Trophies",
                costs: { captives: captives }, gains: { trophies: captives }, decided: wantsTrophies, why: wantsTrophies ? "It's chasing Warlord, and isn't chasing Tyrant with them." : null });
        } else if (holds("Pressgang") && can("build") && !wantsTrophies && getEmptySlots(player) > 0 && wants(guildActionChance.pressgang)) {
            // The resource it most needs. Equally good ones are picked at random, as a person might
            const best = Math.max(...preludeResources.map(resource => getResourceNeed(player, resource)));
            const choices = preludeResources.filter(resource => getResourceNeed(player, resource) == best);
            const resource = choices[Math.floor(Math.random() * choices.length)];
            // No more than it has empty slots for
            const amount = Math.min(captives, getEmptySlots(player));
            offers.push({ label: labelFor("Pressgang", "build"),
                text: "return " + amount + " Captive" + (amount == 1 ? "" : "s") + " to gain " + amount + " " + preludeResourceNames[resource],
                costs: { captives: amount }, gains: { [resource]: amount }, decided: true, why: "It isn't chasing Tyrant, and has " + getEmptySlots(player) + " empty resource slot" + (getEmptySlots(player) == 1 ? "" : "s") + "." });
        }
    }

    // Manufacture and Synthesize: a resource instead of a Build, more likely when chasing Tycoon.
    // A campaign's Arms Interest Assembles a Weapon, more likely when chasing Warlord
    [["Manufacture", "materials", "tycoon"], ["Synthesize", "fuel", "tycoon"], ["Assemble", "weapons", "warlord"]].forEach(([name, resource, ambition]) => {
        if (holds(name) && can("build") && getEmptySlots(player) > 0) {
            const chasing = isAmbitionInPlay(ambition) && isChasingAmbition(player, ambition);
            if (chasing || wants(guildActionChance.gainResource)) {
                offers.push({ label: labelFor(name, "build"), text: "gain 1 " + preludeResourceNames[resource], gains: { [resource]: 1 },
                    decided: chasing, why: chasing ? "It's chasing " + ambition.charAt(0).toUpperCase() + ambition.slice(1) + "." : null });
            }
        }
    });

    // Trade: it needs a resource to give. Who it trades with depends on the board
    // From the board (#160), as a human player's Trade window (guildhuman.js): the city whose resource
    // it needs most, giving the one it needs least that the Rival doesn't have. The app swaps them
    if (holds("Trade") && can("tax") && preludeResources.some(resource => player[resource + "Value"] > 0) && wants(guildActionChance.trade)) {
        const trades = getTradeCities(player).map(city => {
            const rival = getPlayer(city.owner);
            const give = preludeResources.filter(resource => player[resource + "Value"] > 0 && rival[resource + "Value"] == 0 && resource != city.resource)
                .sort((a, b) => getResourceNeed(player, a) - getResourceNeed(player, b))[0];
            return give == null ? null : { city: city, rival: rival, give: give };
        }).filter(trade => trade != null).sort((a, b) => getResourceNeed(player, b.city.resource) - getResourceNeed(player, a.city.resource));
        const trade = trades[0];
        if (trade != null) {
            offers.push({ label: labelFor("Trade", "tax"),
                text: "take 1 " + preludeResourceNames[trade.city.resource] + " from Player " + trade.rival.number + " (its city at " + getSystemName(trade.city.system) + ") and give them 1 " + preludeResourceNames[trade.give],
                gains: { [trade.city.resource]: 1 }, costs: { [trade.give]: 1 },
                stealFrom: { player: trade.rival.number, resource: trade.city.resource, count: 1 }, giveTo: { player: trade.rival.number, resource: trade.give, count: 1 } });
        }
    }

    // Lore actions (leaderrules.js)
    offers = offers.concat(getLoreActionOffers(player, wants, can));
    // A campaign's Fate Guild cards (campaignhooks.js)
    offers = offers.concat(runCampaignHook("guildActionOffers", player, wants, can) || []);

    // No more than it has actions for
    return applyOfferDifficulty(offers.slice(0, getBotActionCount(player)));
}

function startGuildActions(player) {
    // Called after the prelude. Like the prelude, decided once and saved
    if (player.guildActions == null) {
        player.guildActions = { offers: getGuildActionOffers(player), spent: null };
        SaveAllSettings();
    }
    if (player.guildActions.offers.length > 0 && player.guildActions.spent == null) {
        showPreludeModal(player, "guild");
    } else {
        openTurnWindow();
    }
}

function describeGuildActions(player) {
    // e.g. "Guild actions: Abduct instead of a Battle"
    if (player.guildActions == null || player.guildActions.spent == null || player.guildActions.spent.length == 0) { return null; }
    return (hasLoreOffers(player.guildActions.spent) ? "Guild and Lore actions: " : "Guild actions: ") + player.guildActions.spent.map(offer => offer.label).join(", ");
}
