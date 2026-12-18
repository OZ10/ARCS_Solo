// Resource slots: where a bot should put a resource it gains and what to lose when it's over
// capacity. Which resource is in which slot isn't tracked, but how many slots are open follows
// from the bot's cities (see resourceSlots in rules.js). The human player decides for themselves.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function getOpenSlots(player) {
    const cities = getUncoveredCities(player);
    // Ancient Holdings (Lore) has one more slot, with 4 keys
    return resourceSlots.filter(slot => cities >= slot.cities).concat(hasLore(player, loreNumbers.ancientHoldings) ? [{ slot: "Ancient Holdings", keys: 4, cities: 0 }] : []);
}

function getStoredCount(player, resource) {
    // How many of a resource it has are on a campaign card instead of in a slot (the Pirate Hoard,
    // Arsenal Keepers: campaign/cardstores.js). None in a base game
    return (runCampaignHook("storedResources", player, resource) || []).reduce((total, store) => total + store.count, 0);
}

function takesNoSlot(player, resource) {
    // One it gains goes on a campaign card, not in a slot (Arsenal Keepers: campaign/cardstores.js)
    return runCampaignHook("takesNoSlot", player, resource) === true;
}

function getSpendable(player, resource) {
    // How many it can spend: not those frozen on a campaign card
    return Math.max((player[resource + "Value"] || 0) - (runCampaignHook("frozenResources", player, resource) || 0), 0);
}

function getBotSpendable(player, resource) {
    // How many a bot would spend: not what its Fate keeps on a campaign card (the Pirate Hoard)
    return Math.max(getSpendable(player, resource) - (runCampaignHook("hoarded", player, resource) || 0), 0);
}

function getUsedSlots(player) {
    // A campaign's Golems fill slots too, except the Caretaker's on Golem Hearth (campaign/fatebots.js)
    // Nor what a campaign card holds, such as the Pirate Hoard (campaign/cardstores.js)
    return preludeResources.reduce((total, resource) => total + player[resource + "Value"] - getStoredCount(player, resource), 0) + (typeof getSlotGolems == "function" ? getSlotGolems(player) : 0);
}

function getEmptySlots(player) {
    return Math.max(getOpenSlots(player).length - getUsedSlots(player), 0);
}

function wantsToKeep(player, resource) {
    // Whether a resource is worth protecting from being stolen: it's chasing that ambition, or
    // the ambition could still be declared. Weapons count towards no ambition, but it wants
    // them when chasing Warlord
    if (resource == "weapons") { return declaredAmbitions.includes("warlord") && isChasingAmbition(player, "warlord"); }

    const ambition = preludeAmbitions[resource];
    if (declaredAmbitions.includes(ambition)) { return isChasingAmbition(player, ambition); }
    return declaredAmbitions.length < 3;
}

function getResourceKeepLevel(player, resource) {
    // How much it wants to keep a resource: 2 for an ambition it's chasing (Weapons for Warlord), 1 for
    // one that could still be declared, 0 for none. An Outraged one it isn't chasing can't be spent
    // either, so it goes before them all (#273, the user)
    const need = Math.max(getResourceNeed(player, resource), resource == "weapons" && wantsToKeep(player, resource) ? 2 : 0);
    return need < 2 && (player.outraged || []).includes(resource) ? -1 : need;
}

function getResourceToLose(player) {
    // The resource it needs least, never one it's chasing before one it isn't (#273: it returned the
    // Psionic it had just taxed for Empath). Of equally unwanted ones, the one it has most of
    const held = preludeResources.filter(resource => player[resource + "Value"] - getStoredCount(player, resource) > 0);
    return held.sort((a, b) => (getResourceKeepLevel(player, a) - getResourceKeepLevel(player, b)) || (player[b + "Value"] - player[a + "Value"]))[0];
}

// Outrage provoked, for its window (#305, the user's mock-ups): everything provoked in the same moment
// is in one window, whoever provoked it. { player, resource, count, cards, isNew, reason }
let outrageNotes = [];
// A Rival's city destroyed in battle Ransacks the Court too: the same window ({ player, rival, ransack })
let outrageRansack = null;

function takeOutrageNotes() {
    const notes = outrageNotes;
    outrageNotes = [];
    return notes;
}

function noteOutrage(note) {
    outrageNotes.push(note);
    if (outrageNotes.length > 1) { return; }
    queueLeaderWindow(() => {
        const notes = takeOutrageNotes(), ransacked = outrageRansack;
        outrageRansack = null;
        if (notes.length > 0) { showOutrage(notes, ransacked); }
    }, true);
}

function addRansackToOutrage(player, rivalNumber, ransack) {
    // Whether the Outrage window that's coming shows the Ransack too
    if (outrageNotes.length == 0 || ransack == null) { return false; }
    outrageRansack = { player: player, rival: rivalNumber, ransack: ransack };
    return true;
}

function getResourceCountText(resource, count) {
    // "1 Relic", "2 Psionics", "3 Fuel"
    return count + " " + preludeResourceNames[resource] + (count == 1 || resource == "fuel" ? "" : "s");
}

function getOutrageHtml(notes) {
    const step = (icon, html) => getTickStep(getStepLine(icon.startsWith("<") ? icon : "<i class=\"bi " + icon + "\"></i>", html));
    const own = player => isYou(player) ? "your" : player.isHuman ? "their" : "its";
    const keyOf = note => JSON.stringify(note.reason || null);
    // The same type again for the same player has nothing more to do
    const list = notes.filter((note, index) => !notes.slice(0, index).some(other => other.player === note.player && other.resource == note.resource));
    return "<div class=\"ransackhead outragehead mb-3\"><i class=\"bi bi-fire\"></i><b>OUTRAGE!</b></div>" + [...new Set(list.map(keyOf))].map(key => {
        const group = list.filter(note => keyOf(note) == key);
        const reason = JSON.parse(key);
        const who = [...new Set(group.map(note => note.player))];
        const types = [...new Set(group.map(note => note.resource))];
        const one = who.length == 1;
        const everyone = !one && who.length == players.length;
        const name = one ? (isYou(who[0]) ? "You" : "Player " + who[0].number) : everyone ? "Everyone" : who.map(player => "Player " + player.number).join(" and ");
        const provokes = (one && !isYou(who[0])) || everyone ? "provokes" : "provoke";
        const intro = reason == null ? name + " " + provokes
            : typeof reason == "string" ? name + " " + reason + ", and " + provokes
            : "<b>" + reason.card + "</b>: " + (name == "Everyone" || name == "You" ? name.toLowerCase() : name) + " " + provokes;
        const sections = who.map(player => {
            const rows = group.filter(note => note.player === player).map(note => {
                const type = preludeResourceNames[note.resource];
                const todo = (note.isNew ? step("bi-person-fill", "<b>Place 1 agent</b> " + (one && !isYou(player) ? "of Player " + player.number + " " : "") + "on " + own(player) + " " + type + " Outrage slot") : "")
                    + (note.count > 0 ? step(getGameIcon(note.resource), "<b>Return " + getResourceCountText(note.resource, note.count) + "</b> to the supply") : "")
                    + note.cards.map(card => step("bi-x-square", "<b>Discard</b> " + card)).join("");
                return todo != "" ? todo : "<div class=\"small text-secondary\">Already has " + type + " Outrage, and nothing of that type to lose.</div>";
            }).join("");
            return "<div class=\"turnsection mt-3\"><div class=\"turnlabel\">" + (one ? "On the table" : "Player " + player.number) + "</div>" + rows + "</div>";
        }).join("");
        const fresh = group.filter(note => note.isNew);
        const names = [...new Set(fresh.map(note => getResourceCountText(note.resource, 2).slice(2)))].join(" or ");
        const note = fresh.length == 0 ? "" : one ? (isYou(who[0]) ? "You" : who[0].isHuman ? "They" : "It") + " can't spend " + names + " in " + own(who[0]) + " Prelude any more."
            : "No one can spend " + names + " in their Prelude while they have that Outrage.";
        return "<p class=\"text-center mb-1\">" + intro + "</p>" + types.map(resource => "<div class=\"ransackcard card-" + resource + "\">" + getGameIcon(resource) + " " + preludeResourceNames[resource] + " Outrage</div>").join("")
            + sections + (note != "" ? "<p class=\"small text-secondary mt-2 mb-3\">" + note + "</p>" : "");
    }).join("");
}

function showOutrage(notes, ransacked = null) {
    if (ransacked != null) { showRansacked(ransacked.player, ransacked.rival, ransacked.ransack, notes); return; }
    showLeaderWindow(notes[0].player, "Outrage", getOutrageHtml(notes) + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"outrageOk\" onclick=\"closeLeaderWindow()\">OK</button>");
    popWindowHead();
}

function popWindowHead() {
    // The heading of a window something has just happened in
    const head = document.querySelector("#guildBody .ransackhead");
    if (head != null && canAnimateTurn()) { head.animate([{ transform: "scale(0.6)", opacity: 0 }, { transform: "scale(1.06)", opacity: 1, offset: 0.7 }, { transform: "scale(1)", opacity: 1 }], { duration: 700, easing: "ease-out" }); }
}

function getOutrageLosses(player, resource) {
    // What Outrage of this type would discard: { count, cards, safe }. Not a card that says to keep it
    // A campaign's Guild Loyalty (the Advocate, Act III) keeps them all (campaign/acttwo.js)
    const keepAll = typeof keepsGuildCardsOnOutrage == "function" && keepsGuildCardsOnOutrage(player);
    // The Pirate Hoard's stay (campaign/cardstores.js)
    const safe = runCampaignHook("keptOnOutrage", player, resource) || 0;
    return { count: Math.max((player[resource + "Value"] || 0) - safe, 0), safe: safe,
        cards: keepAll ? [] : getPlayerGuildCards(player).filter(card => card.resource == resource && !card.keepOnOutrage) };
}

function getOutrageCardCost(player, resource) {
    // How much more than any other Guild card the ones it would lose matter to it: in a campaign, its own
    // Fate's (campaign/fatebots.js). 0 in a base game
    return getOutrageLosses(player, resource).cards.reduce((total, card) => total + (runCampaignHook("guildCardWorth", player, card) || 0), 0);
}

function provokeOutrage(player, resource, reason) {
    // reason, for its window (#305): what they did ("destroyed a Free city"), { card } for a card or
    // Law that says so, or false for none, where another window already says what to do
    // Rulebook p.16: discard all resources and Guild cards of that type, except a card that says
    // to keep it, and that resource can no longer be spent for its Prelude action
    const losses = getOutrageLosses(player, resource), safe = losses.safe, lost = losses.cards.map(card => card.number);
    const note = { player: player, resource: resource, count: losses.count, cards: lost.map(number => getCourtCard(number).name), isNew: !(player.outraged || []).includes(resource), reason: reason };
    player.guildCards = player.guildCards.filter(number => !lost.includes(number));
    setPlayerResource(player, resource, safe);
    showGuildCardsRow(player);
    // A new Outrage is their own agent (a campaign's Sower of Division puts a Rival's there, campaign/fatedeals.js)
    if (!(player.outraged || []).includes(resource)) {
        player.outraged = (player.outraged || []).concat(resource);
        if (player.outrageAgents != null) { delete player.outrageAgents[resource]; }
    }
    showOutrageRow(player);
    if (reason !== false) { noteOutrage(note); }
    // A campaign card that acts on it, such as Sycophants (campaign/fatebots.js)
    if (typeof afterOutrageProvoked == "function") { afterOutrageProvoked(player, resource); }
}

function hasGameStarted() {
    // Before the first card, the player is still entering the bots' starting resources and cities
    return !(roundNumber == 1 && turnNumber == 1 && playedCardList.length == 0);
}

function getOverCapacityAdvice(player) {
    // What a bot should lose when it has more resources than open slots, or null
    if (player.isHuman || !hasGameStarted()) { return null; }

    const used = getUsedSlots(player), open = getOpenSlots(player).length;
    if (used <= open) { return null; }
    return used + " resources but only " + open + " slots: lose 1 " + preludeResourceNames[getResourceToLose(player)] + ", the one it needs least.";
}

function returnOverCapacity(player) {
    // A bot can't hold more resources than it has open slots (#167, #172): after a gain or a steal
    // it returns the ones it needs least to the supply. Returns what it returned, as a sentence, or null
    if (player.isHuman || player.isNeutral || !hasGameStarted()) { return null; }
    const returned = returnExtraResources(player);
    if (returned.length == 0) { return null; }
    return "Player " + player.number + " has no room: it returns " + getStolenText(returned.map(resource => ({ id: resource, resource: resource })))
        + " to the supply, the one" + (returned.length == 1 ? "" : "s") + " it needs least.";
}

function returnExtraResources(player) {
    // The resources a bot has no slots for go back to the supply, the ones it needs least first. Returns them
    const returned = [];
    while (getUsedSlots(player) > getOpenSlots(player).length) {
        const resource = getResourceToLose(player);
        if (resource == null) { break; }
        setPlayerResource(player, resource, player[resource + "Value"] - 1);
        returned.push(resource);
    }
    return returned;
}

function getKeepReason(player, resource) {
    // Why it wants to keep a resource hard to steal, or null if it doesn't
    if (!wantsToKeep(player, resource)) { return null; }
    const ambition = (resource == "weapons") ? "warlord" : preludeAmbitions[resource];
    return (declaredAmbitions.includes(ambition) ? "It's chasing " + capitalise(ambition) : capitalise(ambition) + " could still be declared") + ", so keep it hard to steal.";
}

function getSlotAdvice(player, resource) {
    // Where a bot should put a resource it has just gained: high keys if it wants to keep it,
    // so it's harder to steal, otherwise low keys. As { player, title, why, slots }, or null for
    // the human player
    if (player.isHuman || !hasGameStarted()) { return null; }

    const overCapacity = getOverCapacityAdvice(player);
    if (overCapacity != null) { return { player: player, title: overCapacity }; }

    const reason = getKeepReason(player, resource);
    return {
        player: player,
        title: "Put the " + preludeResourceNames[resource] + " in the first empty slot",
        why: reason != null ? reason : "It doesn't need this one, so use a slot with few keys.",
        slots: getOpenSlots(player).slice().sort((a, b) => reason != null ? b.keys - a.keys : a.keys - b.keys)
    };
}

function showSlotAdvice(player, resources) {
    // The advice for the resources just gained, once each. It stays until closed or the turn ends
    // On a campaign card instead of in a slot (campaign/cardstores.js)
    const stored = runCampaignHook("storedAdvice", player, resources);
    if (stored != null) { if (!player.isHuman && hasGameStarted()) { setSlotAdvice([{ player: player, title: stored }]); } return; }
    const advice = [...new Set(resources)].map(resource => getSlotAdvice(player, resource)).filter(line => line != null)
        .filter((line, index, all) => all.findIndex(other => other.title == line.title) == index);
    if (advice.length > 0) { setSlotAdvice(advice); }
}
