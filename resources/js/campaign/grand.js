// Blighted Reach campaign (#85), Act III: the new ambitions (the Guardian's Edenguard and the
// Naturalist's Blightkin), the Pathfinder's question about the Portal, and a bot Conspirator's
// Conspiracies, kept secret by the app. The new ambitions count what's on the map, from the app's
// board (#85 stage 7d): a bot declares one when the board shows it controls the most.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// fate: who brings it in; replaces: the ambition it can be declared instead of
const newAmbitions = {
    edenguard: { fate: 20, replaces: "tycoon", condition: "most Fuel and Material planets", short: "most Fuel and Material planets",
        question: "Do I control more Fuel and Material planets than each Rival?", why: "My Fate, the Guardian, can't declare Tycoon: I would declare <b>Edenguard</b> instead." },
    blightkin: { fate: 21, replaces: "empath", condition: "most systems with fresh Blight", short: "most systems with fresh Blight",
        question: "Do I control more systems with fresh Blight than each Rival?", why: "My Fate, the Naturalist: I would declare <b>Blightkin</b> instead of Empath." }
};

// What each counts: the counts last entered in the scoring window. 0 outside Act III, so the base
// game never sees them
Object.entries(newAmbitions).forEach(([ambition, data]) => {
    ambitionResources[ambition] = player => getNewAmbitionCount(ambition, player);
    ambitionConditions[ambition] = data.condition + " (count them on the map)";
});
// Their chips in the top bar: Edenguard's planets, Blightkin's Blight
gameIcons.edenguard = gameIcons.materials;
gameIcons.blightkin = gameIcons.psionics;

function getNewAmbitionCount(ambition, player) {
    if (typeof campaign == "undefined" || campaign == null || campaign.act != 3) { return 0; }
    // From the app's board (#85 stage 7d): the Fuel and Material planets, or the systems with fresh
    // Blight, that the player controls. The scoring window still lets you correct them
    if (typeof getSystemsControlledBy == "function" && typeof player.number == "number") {
        const controlled = getSystemsControlledBy(player.number);
        if (ambition == "edenguard") { return controlled.filter(id => ["fuel", "materials"].includes(getPlanetResource(id))).length; }
        if (ambition == "blightkin") { return controlled.filter(id => getBlight(id).fresh > 0).length; }
    }
    if (campaign.newCounts == null) { return 0; }
    return (campaign.newCounts[ambition] || {})[player.number] || 0;
}

function controlsMostFor(player, ambition) {
    // More than each Rival, from the board
    const own = getNewAmbitionCount(ambition, player);
    return own > 0 && players.filter(other => other !== player).every(other => getNewAmbitionCount(ambition, other) < own);
}

function isNewAmbitionInPlay(ambition) {
    // Its Fate is in play this Act, or it's been declared
    return campaign != null && campaign.act == 3 && (declaredAmbitions.includes(ambition) || players.some(player => hasFate(player, newAmbitions[ambition].fate)));
}

registerCampaignHook("ambitionList", () => {
    const list = [];
    ambitions.forEach(ambition => {
        list.push(ambition);
        Object.keys(newAmbitions).filter(added => newAmbitions[added].replaces == ambition && isNewAmbitionInPlay(added)).forEach(added => list.push(added));
    });
    return list;
});

registerCampaignHook("declareButtons", () => {
    // A human player can declare one instead of the ambition it replaces
    Object.entries(newAmbitions).filter(([ambition]) => isNewAmbitionInPlay(ambition) && (declareOnly == null || declareOnly.includes(ambition))).forEach(([ambition, data]) => {
        const after = document.querySelector("#declareAmbitionModal button[onclick=\"declareAmbitionClick('" + data.replaces + "')\"]");
        // The ambition it replaces left out (the Guardian can't declare Tycoon): at the end of the list
        const list = document.getElementById("declareAmbitionList");
        if (after == null && declareOnly == null) { return; }
        (after != null ? after : list).insertAdjacentHTML(after != null ? "afterend" : "beforeend", "<button type=\"button\" class=\"btn ambpick campaignambition\" onclick=\"declareAmbitionClick('" + ambition + "')\" data-bs-dismiss=\"modal\">"
            + "<span class=\"ambpickicon\">" + getGameIcon(ambition) + "</span><span class=\"flex-fill\"><b>" + capitalise(ambition) + "</b><small>instead of " + capitalise(data.replaces) + ": " + data.short + "</small></span><i class=\"bi bi-chevron-right\"></i></button>");
    });
    return undefined;
});

registerCampaignHook("declareInsteadChoices", (player, card) => {
    // A human player's card that declares an ambition a new one replaces (#292, mock-up M5): Tycoon or
    // Edenguard. The Guardian only Edenguard (Ire of the Tycoons)
    if (campaign == null || campaign.act != 3 || !player.isHuman) { return undefined; }
    const found = Object.entries(newAmbitions).find(([ambition, data]) => data.replaces == card.ambition && isNewAmbitionInPlay(ambition));
    if (found == null) { return undefined; }
    const [added, data] = found;
    const only = hasFate(player, data.fate) && data.fate == 20 ? [added] : [card.ambition, added];
    return { ambitions: only, note: "Your card declares <b>" + capitalise(card.ambition) + "</b>. With the " + capitalise(added) + " Ambition Law, you may declare <b>" + capitalise(added) + "</b> instead."
        + (only.length == 1 ? " Your Fate, the " + getFate(data.fate).name + ", can't declare " + capitalise(card.ambition) + "." : "") };
});

registerCampaignHook("declareBlocked", (player, card, ambition) => {
    // Act III Lore (#292): Ire of the Keepers (the Redeemer), Ire of the Tycoons (the Guardian). A
    // Tycoon card itself offers the Guardian Edenguard instead (declareInsteadChoices)
    if (campaign == null || campaign.act != 3 || campaign.players[player.number] == null) { return undefined; }
    if (ambition == "keeper" && hasFate(player, 19)) { return "Ire of the Keepers"; }
    if (ambition == "tyrant" && hasFate(player, 18)) { return "Vow of Survival"; }
    // (A bot Guardian's Tycoon card declares Edenguard through declareInstead, and it never declares Tycoon: steering.js)
    if (ambition == "tycoon" && hasFate(player, 20) && player.isHuman && !(card != null && card.ambition == "tycoon")) { return "Ire of the Tycoons"; }
    return undefined;
});

registerCampaignHook("ambitionsScored", results => {
    // Remember the counts entered for a new ambition, as its count until it's next scored
    Object.keys(newAmbitions).forEach(ambition => {
        const inputs = document.querySelectorAll("#scoringList .scoringambition[data-ambition=\"" + ambition + "\"] input");
        if (inputs.length == 0) { return; }
        campaign.newCounts = campaign.newCounts || {};
        campaign.newCounts[ambition] = {};
        inputs.forEach(input => { campaign.newCounts[ambition][input.dataset.player] = parseInt(input.value) || 0; });
    });
    return undefined;
});

function getNewAmbitionFor(player, ambition) {
    // The new ambition a bot's Fate declares instead of this one, if any
    if (campaign == null || campaign.act != 3 || player.isHuman) { return null; }
    const found = Object.entries(newAmbitions).find(([added, data]) => data.replaces == ambition && hasFate(player, data.fate) && !declaredAmbitions.includes(added));
    return found != null ? found[0] : null;
}

// The questions a bot asks before choosing its card: the new ambition it could declare, and the Portal

registerCampaignHook("botQuestions", (player, carryOn) => {
    if (campaign == null || campaign.act != 3 || player.isHuman) { return undefined; }
    player.steerAnswers = player.steerAnswers || {};
    const answer = (key, focus, question, then) => {
        askYesNo(focus, question, yes => {
            player.steerAnswers[key] = yes;
            SaveAllSettings();
            carryOn();
        });
        return true;
    };
    // Leading with a card it could declare the new ambition with
    if (isLeadingThisTurn() && declaredAmbitions.length < 3 && canDeclareAmbition(player)) {
        const cards = getBotCards(player);
        const added = Object.keys(newAmbitions).find(ambition => player.steerAnswers[ambition] === undefined
            && cards.some(card => card.ambition == newAmbitions[ambition].replaces) && getNewAmbitionFor(player, newAmbitions[ambition].replaces) == ambition);
        if (added != null) {
            // The board answers (#85 stage 7d): no question
            player.steerAnswers[added] = controlsMostFor(player, added);
        }
    }
    // The Pathfinder: the board answers once the Portal token is on it
    const portal = getSystemIds().find(id => getTokens(id).some(token => token.kind == "portal"));
    if (hasFate(player, 9) && player.steerAnswers.portal === undefined && portal != null) {
        player.steerAnswers.portal = getControllerFor(portal, player.number) == player.number;
    }
    if (hasFate(player, 9) && player.steerAnswers.portal === undefined && getBotCards(player).some(card => card.actions.includes("move"))) {
        return answer("portal", "MOVE", "Do I control the Portal? (My Fate, the Pathfinder: see the Pilgrims delivered.) If not, I move my Flagship towards it.");
    }
    return undefined;
});

registerCampaignHook("declareInstead", (player, ambition, playedCard) => {
    // Nothing for a card with no ambition (the 1s): it can't declare
    if (ambition == null || ambitionResources[ambition] == null) { return undefined; }
    // A bot Conspirator places a Conspiracy instead of a marker, never a marker (Conspiracies): with none
    // to place there, its card doesn't declare (the Conspirator review, 2026-12-22)
    if (isBotConspirator(player)) { placeConspiracy(player, ambition, playedCard); return true; }
    // The Guardian or Naturalist, told it controls the most: the new ambition instead
    const added = getNewAmbitionFor(player, ambition);
    if (added == null || player.steerAnswers == null || player.steerAnswers[added] !== true) { return undefined; }
    return { ambition: added, resources: 3, wins: true };
});

// The Conspirator (Fate 23, Act III). When it declares, it places a Conspiracy face down instead of
// an ambition marker: who it predicts will come first. After scoring, those on scored ambitions are
// revealed: right +1, wrong back 1. Each still face down +1. A Rival who secures a Vox card or a
// card with its agents may guess one: right, it's returned; wrong, the Conspirator advances 1

function isBotConspirator(player) {
    return campaign != null && campaign.act == 3 && !player.isHuman && hasFate(player, 23) && getCampaignPlayer(player).objective != null;
}

function getConspiracies(player) {
    return (campaign.conspiracies || []).filter(conspiracy => conspiracy.by == player.number);
}

function getConspiracyPick(player, ambition) {
    // The player it predicts will come first: the most now, itself on a tie
    const count = other => ambitionResources[ambition](other);
    return players.slice().sort((a, b) => (count(b) - count(a)) || ((b === player) - (a === player)))[0];
}

const conspiracyTokens = 8;

function placeConspiracy(player, ambition, playedCard) {
    // One of its own on each ambition box: on one with no marker yet, or in a box that has markers (the
    // card's "declared ambition box"), where it's revealed when scored. With 8 tokens at most
    if (getConspiracies(player).some(conspiracy => conspiracy.ambition == ambition) || getConspiracies(player).length >= conspiracyTokens) { return false; }
    const pick = getConspiracyPick(player, ambition);
    campaign.conspiracies = (campaign.conspiracies || []).concat({ by: player.number, ambition: ambition, pick: pick.number });
    // Its card turns into a 0, as declaring does (none for a prelude's declare)
    if (playedCard != null) {
        playedCard.declared = placesZeroMarker(player, ambition);
        addPlayedCardToList(playedCard, playedCard.playedAction, "DECLARE", true, player);
    }
    showMessageToast("Player " + player.number + ": Conspiracy", "Instead of an ambition marker, it places a Conspiracy face down on " + capitalise(ambition)
        + ". Take any Conspiracy token without looking at its colour: the app keeps who it's for secret.");
    showCampaignPanel(player);
    SaveAllSettings();
    return true;
}

function getConspiracyLine(player) {
    const list = getConspiracies(player);
    return list.length > 0 ? "Conspiracies face down on " + list.map(conspiracy => capitalise(conspiracy.ambition)).join(" and ") + "." : "";
}

function moveObjectiveBack(player, amount, reason) {
    // A wrong Conspiracy moves its marker back up the track
    const state = getCampaignPlayer(player);
    if (state.objective == null) { return; }
    const before = state.objective;
    state.objective = Math.min(before + amount, state.objectiveStart ?? before + amount);
    state.objectiveLog = (state.objectiveLog || []).concat({ reason: reason, from: before, to: state.objective });
    showCampaignPanel(player);
    SaveAllSettings();
}

registerCampaignHook("ambitionsScored", results => {
    // Reveal those on scored ambitions; each still face down advances it 1
    if (campaign == null || campaign.act != 3) { return undefined; }
    players.filter(isBotConspirator).forEach(player => {
        const kept = [];
        getConspiracies(player).forEach(conspiracy => {
            const scored = results.filter(result => result.ambition == conspiracy.ambition);
            const pick = getPlayer(conspiracy.pick);
            if (!declaredAmbitions.includes(conspiracy.ambition)) {
                kept.push(conspiracy);
                advanceObjective(player, 1, "Its Conspiracy on " + capitalise(conspiracy.ambition) + " is still face down");
                return;
            }
            // First, or tied for first (everyone scored then placed second)
            const firsts = scored.some(result => result.place == 1) ? scored.filter(result => result.place == 1) : scored;
            const right = firsts.some(result => result.player === pick);
            const what = "Its Conspiracy on " + capitalise(conspiracy.ambition) + " was for Player " + pick.number + (right ? ", who came first: right. Return the token" : ", who didn't come first: wrong. Return the token");
            if (right) { advanceObjective(player, 1, what); } else { moveObjectiveBack(player, 1, what); }
        });
        campaign.conspiracies = (campaign.conspiracies || []).filter(conspiracy => conspiracy.by != player.number).concat(kept);
        showCampaignPanel(player);
    });
    // A human Conspirator's: those on declared ambitions are revealed and returned at the table. The app
    // asks how many were right or wrong (laterfates.js)
    players.filter(player => player.isHuman && hasFate(player, 23)).forEach(player => {
        campaign.conspiracies = (campaign.conspiracies || []).filter(conspiracy => conspiracy.by != player.number || !declaredAmbitions.includes(conspiracy.ambition));
    });
    return undefined;
});

// A human Conspirator's declare (mock-up, the Conspirator review 2026-12-22): a Conspiracy face down
// instead of a marker. The app records the box, not who it's for

let conspiracyDeclare = null;

registerCampaignHook("declareHuman", (player, ambition, card, seven) => {
    if (campaign == null || campaign.act != 3 || !player.isHuman || !hasFate(player, 23) || ambitionResources[ambition] == null) { return undefined; }
    conspiracyDeclare = { player: player.number, ambition: ambition, card: card != null ? getCardFullName(card) : null, seven: seven };
    const name = getGameIcon(ambition) + " " + capitalise(ambition);
    const has = getConspiracies(player).some(conspiracy => conspiracy.ambition == ambition);
    showCampaignWindow("Conspiracies", "<div class=\"turnsection\"><div class=\"turnlabel\">Your Fate &middot; the Conspirator</div>"
        + "<p class=\"mb-2\">Your card declares <b>" + name + "</b>. You don't place an ambition marker. Instead, place one of your Conspiracies <b>face down</b> in the " + capitalise(ambition) + " box, in the colour of the player you predict will come first.</p>"
        + (has ? "<p class=\"small mb-2\">You already have one there.</p>" : "")
        + "<p class=\"small text-secondary mb-2\">The app adds no marker and doesn't need to know who it's for. When ambitions are scored, it asks how many of yours were right or are still face down.</p>"
        + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" id=\"conspiracyPlace\" onclick=\"answerConspiracyDeclare(true)\">Place the Conspiracy<small>face down on " + capitalise(ambition) + "</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"conspiracySkip\" onclick=\"answerConspiracyDeclare(false)\">Don't declare<small>the card leads instead</small></button></div></div>", player, true);
    return true;
});

function answerConspiracyDeclare(place) {
    const choice = conspiracyDeclare;
    conspiracyDeclare = null;
    closeCampaignWindow();
    if (choice == null) { return; }
    const player = getPlayer(choice.player);
    const card = choice.card != null ? getCardByNameAndNumber(player.cards, choice.card, true) : null;
    if (choice.seven) { document.getElementById("playedSeven").innerHTML = ""; }
    if (!place) {
        showMessageToast("Player " + player.number, "No Conspiracy placed, so the card leads without declaring.");
    } else {
        campaign.conspiracies = (campaign.conspiracies || []).concat({ by: player.number, ambition: choice.ambition, pick: null });
        // The card played to declare turns into a 0, as declaring does
        if (card != null) { card.declared = placesZeroMarker(player, choice.ambition); addPlayedCardToList(card, "ANY", "DECLARE", true, player); }
        showMessageToast("Player " + player.number + ": Conspiracy", "Place one of your Conspiracies face down on <b>" + capitalise(choice.ambition) + "</b>. No ambition marker.");
        showCampaignPanel(player);
    }
    if (awaitingDone == player.number) { showTurnDone(player); }
    SaveAllSettings();
}

// Foiling Conspiracies for a Rival bot: when it secures a Vox card or a card with the Conspirator's agents,
// it guesses one only when one player clearly leads that ambition (2 or more ahead, or the only one with
// any). A wrong guess advances the Conspirator 1 (the Conspirator review, 2026-12-22)

function getBotFoilGuess(player, conspirator) {
    const guesses = getConspiracies(conspirator).map(conspiracy => {
        const counts = players.map(other => ({ other: other, count: ambitionResources[conspiracy.ambition](other) })).sort((a, b) => b.count - a.count);
        const lead = counts[0].count - (counts[1] != null ? counts[1].count : 0);
        return { ambition: conspiracy.ambition, guess: counts[0].other.number, lead: lead, top: counts[0].count, second: counts[1] != null ? counts[1].count : 0 };
    }).filter(item => item.top > 0 && (item.lead >= 2 || item.second == 0));
    return guesses.sort((a, b) => b.lead - a.lead)[0] || null;
}

function foilConspiracy(conspirator, ambition, guess) {
    // true when right (the Conspiracy is returned), false when wrong (the Conspirator advances 1)
    const conspiracy = getConspiracies(conspirator).find(item => item.ambition == ambition);
    if (conspiracy == null) { return null; }
    if (conspiracy.pick == guess) {
        campaign.conspiracies = campaign.conspiracies.filter(item => item !== conspiracy);
        showCampaignPanel(conspirator);
        SaveAllSettings();
        return true;
    }
    advanceObjective(conspirator, 1, "A wrong guess at its Conspiracy on " + capitalise(ambition) + " (Foiling Conspiracies)");
    showCampaignPanel(conspirator);
    SaveAllSettings();
    return false;
}

registerCampaignHook("afterSecure", (player, card, secured) => {
    if (campaign == null || campaign.act != 3 || player.isHuman || card == null) { return undefined; }
    const conspirator = players.find(other => other !== player && isBotConspirator(other));
    if (conspirator == null) { return undefined; }
    const hadAgents = secured != null && (secured.taken || []).some(taken => taken.number == conspirator.number);
    if (card.type != "vox" && !hadAgents) { return undefined; }
    const guess = getBotFoilGuess(player, conspirator);
    if (guess == null) { return undefined; }
    const right = foilConspiracy(conspirator, guess.ambition, guess.guess);
    showMessageToast("Player " + player.number + ": Foiling Conspiracies", "It guesses Player " + conspirator.number + "'s Conspiracy on <b>" + capitalise(guess.ambition) + "</b> is for Player " + guess.guess
        + (right ? ": <b>right</b>. Return that Conspiracy to Player " + conspirator.number + "." : ": <b>wrong</b>. The token stays face down, and Player " + conspirator.number + "'s objective advances 1."));
    return undefined;
});

function getConspiracyPanelHtml(player) {
    if (!isBotConspirator(player) || getConspiracies(player).length == 0) { return ""; }
    return "<div class=\"favors\"><span class=\"lbl\">Conspiracies on " + getConspiracies(player).map(conspiracy => capitalise(conspiracy.ambition)).join(", ") + "</span>"
        + "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"showFoilWindow(" + player.number + ")\">Foil a Conspiracy</button></div>";
}

let foilChoice = { ambition: null, player: null };

function showFoilWindow(playerNumber) {
    const conspirator = getPlayer(playerNumber);
    const list = getConspiracies(conspirator);
    if (foilChoice.ambition == null || !list.some(conspiracy => conspiracy.ambition == foilChoice.ambition)) { foilChoice.ambition = list.length > 0 ? list[0].ambition : null; }
    if (foilChoice.player == null) { foilChoice.player = players[0].number; }
    const segment = (kind, options) => "<div class=\"brseg\">" + options.map(([value, label]) => "<button type=\"button\" class=\"btn btn-outline-secondary" + (foilChoice[kind] == value ? " active" : "") + "\" onclick=\"pickFoil(" + playerNumber + ", '" + kind + "', '" + value + "')\">" + label + "</button>").join("") + "</div>";
    showCampaignWindow("Foil a Conspiracy", "<div class=\"turnsection\"><div class=\"turnlabel\">" + getPlayerTag(conspirator) + " is the Conspirator</div>"
        + "<p class=\"small mb-2\">You secured a Vox card, or a card with Player " + playerNumber + "'s agents: guess one of its face-down Conspiracies. Right: it's returned. Wrong: Player " + playerNumber + "'s objective advances 1.</p>"
        + "<div class=\"small text-secondary mb-1\">Which ambition?</div>" + segment("ambition", list.map(conspiracy => [conspiracy.ambition, capitalise(conspiracy.ambition)]))
        + "<div class=\"small text-secondary mb-1 mt-2\">Who is it for?</div>" + segment("player", players.map(other => [other.number, "Player " + other.number])) + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"guessConspiracy(" + playerNumber + ")\">Guess</button>", conspirator);
}

function pickFoil(playerNumber, kind, value) {
    foilChoice[kind] = kind == "player" ? Number(value) : value;
    showFoilWindow(playerNumber);
}

function guessConspiracy(playerNumber) {
    const conspirator = getPlayer(playerNumber);
    const right = foilConspiracy(conspirator, foilChoice.ambition, foilChoice.player);
    if (right == null) { closeCampaignWindow(); return; }
    const text = right ? "<b>Right:</b> the Conspiracy on " + capitalise(foilChoice.ambition) + " was for Player " + foilChoice.player + ". Return the token."
        : "<b>Wrong:</b> it isn't for Player " + foilChoice.player + ". The token stays face down, and Player " + playerNumber + "'s objective advances 1.";
    setCampaignWindow("Foil a Conspiracy", "<div class=\"turnsection\"><p class=\"mb-0\">" + text + "</p></div><button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"closeCampaignWindow()\">Close</button>", conspirator);
}
