// Blighted Reach campaign (#85): the Believer's Doctrine and Ideals (Fate 8, Acts II and III). The
// Doctrine card is Zeal or Wisdom: Faithful action cards are played on that side. Leading one, a
// player can't declare an ambition whose Ideal marker is the other side's, and declaring one with no
// Ideal places the Doctrine's Ideal there (Doctrinal Faith, F8 23). After a failed Act II, Repressed
// Faith (F8 28): no Ideals placed, and no ambition without one declared with a Faithful card. In Act
// III, Dominant Faith (F8 30) adds: a non-Faithful card can't declare an ambition with an Ideal.
// The app tracks the Doctrine and the Ideals (the user's mock-ups D1-D4, 2026-12-09), so the
// Believer's objective is counted, not asked.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// campaign.doctrine - { side: "zeal" | "wisdom", law: "doctrinal" | "repressed" }
// campaign.ideals   - { ambition: "zeal" | "wisdom" }: the Ideal marker on each ambition box

const idealMarkers = 5;
const youngLightCard = 320;
const prophetCard = 213;

function getDoctrineLaw() {
    // The Doctrine's rules in force now, or null: { side, repressed, dominant }
    if (!campaignMode || campaign == null || campaign.doctrine == null || campaign.act < 2) { return null; }
    return { side: campaign.doctrine.side, repressed: campaign.doctrine.law == "repressed", dominant: campaign.act >= 3 && players.some(player => hasFate(player, 8)) };
}

function getIdeal(ambition) {
    return campaign != null && campaign.ideals != null ? campaign.ideals[ambition] || null : null;
}

function getIdealCount() {
    return campaign != null && campaign.ideals != null ? Object.keys(campaign.ideals).length : 0;
}

function getDoctrineBlock(player, card, ambition) {
    // Why this card can't declare this ambition under the Doctrine, or null
    const law = getDoctrineLaw();
    if (law == null || card == null || ambition == null) { return null; }
    const ideal = getIdeal(ambition);
    if (isFaithfulCard(card)) {
        if (ideal != null && ideal != law.side) { return capitalise(ideal) + " Ideal: not with a Faithful card on " + capitalise(law.side); }
        if (ideal == null && law.repressed) { return "No Ideal: not with a Faithful card (Repressed Faith)"; }
        return null;
    }
    if (law.dominant && ideal != null) { return capitalise(ideal) + " Ideal: not with a non-Faithful card (Dominant Faith)"; }
    return null;
}

function getIdealBadge(side) {
    return "<span class=\"idealbadge " + (side || "none") + "\">" + (side != null ? side[0].toUpperCase() : "") + "</span>";
}

// Faithful cards are played on the Doctrine's side (cards.js chooseFaithfulSide, human.js showFaithSide)

registerCampaignHook("faithfulRules", (player, card, isleading) => {
    const law = getDoctrineLaw();
    if (law == null) { return undefined; }
    const side = law.side;
    const other = getOtherFaithfulSide(side);
    let note = "<b>Doctrine of " + capitalise(side) + ":</b> Faithful cards are played on their " + capitalise(side) + " side.";
    let declare = null;
    if (isleading) {
        const otherIdeal = ambitions.filter(ambition => getIdeal(ambition) == other && !declaredAmbitions.includes(ambition)).map(capitalise);
        if (otherIdeal.length > 0) { note += " You can't declare <b>" + otherIdeal.join("</b> or <b>") + "</b> (" + (otherIdeal.length == 1 ? "a " : "") + capitalise(other) + " Ideal" + (otherIdeal.length == 1 ? "" : "s") + ")."; }
        if (law.repressed) {
            note += " Nor an ambition with no Ideal (Repressed Faith).";
            declare = "Lead + a " + capitalise(side) + " ambition";
        } else {
            if (getIdealCount() < idealMarkers) { note += " Declaring an ambition with no Ideal places a <b>" + capitalise(side) + " Ideal</b> there."; }
            declare = "Lead + ambition, not " + capitalise(other);
        }
    }
    return { side: side, note: note, declare: declare };
});

// Declaring: what each ambition allows (panel.js showDeclareAmbitionModal, game.js, bot.js)

registerCampaignHook("declareBlocked", (player, card, ambition) => getDoctrineBlock(player, card, ambition) || undefined);

registerCampaignHook("declareChoices", (player, card) => {
    // { rows: { ambition: { badge, note, blocked } }, footer } for the Declare window
    const law = getDoctrineLaw();
    if (law == null) { return undefined; }
    const rows = {};
    ambitions.forEach(ambition => {
        const ideal = getIdeal(ambition);
        const blocked = getDoctrineBlock(player, card, ambition);
        const places = ideal == null && isFaithfulCard(card) && !law.repressed && getIdealCount() < idealMarkers;
        rows[ambition] = { badge: getIdealBadge(ideal), blocked: blocked != null,
            note: blocked != null ? blocked : places ? "No Ideal: a <b>" + capitalise(law.side) + " Ideal</b> goes on it" : ideal != null ? capitalise(ideal) + " Ideal" : "No Ideal" };
    });
    const believer = players.find(other => hasFate(other, 8));
    return { rows: rows, footer: "Doctrine of " + capitalise(law.side) + " (" + (law.repressed ? "Repressed Faith" : "Doctrinal Faith") + (law.dominant ? ", Dominant Faith" : "") + ")."
        + (believer != null && campaign.act == 2 ? " Player " + believer.number + ", the Believer, gains for ambitions it wins with an Ideal." : "") };
});

registerCampaignHook("ambitionDeclared", player => {
    // Leading a Faithful card, declaring an ambition with no Ideal places the Doctrine's Ideal there
    const law = getDoctrineLaw();
    const card = playedCardList[0];
    const ambition = declaredAmbitions[declaredAmbitions.length - 1];
    if (law == null || law.repressed || !isFaithfulCard(card) || card.playedByPlayerNumber != player.number || ambition == null || !ambitions.includes(ambition)) { return undefined; }
    if (getIdeal(ambition) != null || getIdealCount() >= idealMarkers) { return undefined; }
    campaign.ideals = campaign.ideals || {};
    campaign.ideals[ambition] = law.side;
    updateAmbitionsDisplay();
    SaveAllSettings();
    showMessageToast("Player " + player.number, "Declared with a Faithful card: a " + capitalise(law.side) + " Ideal goes on " + capitalise(ambition) + ".");
    return undefined;
});

// The top bar: the Doctrine, and an Ideal badge on each ambition with one (mock-up D1)

registerCampaignHook("ambitionsShown", () => {
    showDoctrinePill();
    if (getDoctrineLaw() == null) { return undefined; }
    document.querySelectorAll("#ambitionTrack .ambitionchip[data-ambition]").forEach(chip => {
        const ideal = getIdeal(chip.dataset.ambition);
        if (ideal != null) { chip.insertAdjacentHTML("beforeend", getIdealBadge(ideal).replace("idealbadge", "idealbadge onchip")); }
    });
    return undefined;
});

function showDoctrinePill() {
    document.querySelectorAll(".topcounters .doctrinepill").forEach(pill => pill.remove());
    const law = campaignMode ? getDoctrineLaw() : null;
    const counters = document.querySelector(".topcounters");
    if (law == null || counters == null) { return; }
    counters.insertAdjacentHTML("afterbegin", "<span class=\"doctrinepill " + law.side + "\" title=\"The Doctrine: Faithful cards are played on their " + capitalise(law.side) + " side\"><i class=\"bi bi-stars\"></i>" + law.side.toUpperCase() + "</span>");
}

registerCampaignHook("modeChanged", () => {
    if (!campaignMode) { document.querySelectorAll(".topcounters .doctrinepill").forEach(pill => pill.remove()); }
});

// Setup: Act II starts the Doctrine (Zeal if the Believer has the initiative); Act III flips it to
// the Ideal with more markers (a tie: Wisdom)

function setupDoctrine(act) {
    const believer = players.find(player => hasFate(player, 8));
    if (act == 2 && believer != null) {
        campaign.doctrine = { side: believer.hasInitiative ? "zeal" : "wisdom", law: "doctrinal" };
        campaign.ideals = {};
        if (!campaign.edicts.includes(90)) { campaign.edicts.push(90); }
    }
    if (act == 3 && campaign.doctrine != null) {
        const count = side => Object.values(campaign.ideals || {}).filter(ideal => ideal == side).length;
        campaign.doctrine.side = count("zeal") > count("wisdom") ? "zeal" : "wisdom";
    }
    updateAmbitionsDisplay();
}

function applyDoctrineResolution(player, state) {
    // The Believer failed Act II: Set Lay Doctrine and Repressed Faith replace Set Doctrine and
    // Doctrinal Faith (F8 24)
    if (campaign.act == 2 && hasFate(player, 8) && !state.completed && campaign.doctrine != null) { campaign.doctrine.law = "repressed"; }
}

// The Believer's objective: for each ambition it wins with an Ideal, 1 for each Power gained

registerCampaignHook("ambitionsScored", results => {
    if (getDoctrineLaw() == null) { return undefined; }
    // Act III, Guide the Flock: how many ambition markers are on ambitions with Ideals (not how many
    // ambitions), kept for the end of the chapter as the markers are cleared at scoring
    campaign.flockMarkers = getDeclaredAmbitionMarkers().filter(group => getIdeal(group.ambition) != null).reduce((total, group) => total + group.markers.length, 0);
    results.filter(result => result.place == 1 && hasFate(result.player, 8) && getIdeal(result.ambition) != null).forEach(result => {
        const state = getCampaignPlayer(result.player);
        state.idealPower = (state.idealPower || 0) + result.points;
    });
    return undefined;
});

function placesIdealNow(player, card, ambition) {
    // Leading this Faithful card, declaring this ambition would place the Doctrine's Ideal on it
    const law = getDoctrineLaw();
    return law != null && !law.repressed && isFaithfulCard(card) && (card.playedByPlayerNumber == null || card.playedByPlayerNumber == player.number)
        && ambitions.includes(ambition) && getIdeal(ambition) == null && getIdealCount() < idealMarkers;
}

function getFaithfulDeclares(player, card) {
    // The ambitions a bot Believer would declare leading this Faithful card (Acts II and III): Act II,
    // with an Ideal or getting one, that it's likely to win (Develop the Ideals); Act III, any of
    // those whatever it holds (Guide the Flock: the markers count, whoever wins)
    if (campaign == null || campaign.act < 2 || !hasFate(player, 8) || !isFaithfulCard(card) || getDoctrineLaw() == null || declaredAmbitions.length >= 3) { return []; }
    return ambitions.filter(ambition => ambitionResources[ambition] != null && !declaredAmbitions.includes(ambition) && getDoctrineBlock(player, card, ambition) == null
        && (getIdeal(ambition) != null || placesIdealNow(player, card, ambition))
        && (campaign.act == 3 || getAmbitionOutlook(player, ambition).likely == 2));
}

function hasFaithfulCourtCard(card, entry) {
    // A Faithful card in the Court, or one attached to this card (Teach)
    return (card != null && card.faithful != null) || ((entry || {}).attached || []).some(number => getCourtCard(number) != null && getCourtCard(number).faithful != null);
}

registerCampaignHook("declareAnyway", (player, ambition) => {
    // Act III, Guide the Flock: a bot Believer leading a Faithful card declares an ambition with an
    // Ideal, or one that gets the Doctrine's, whatever it holds
    if (campaign == null || campaign.act != 3 || player.isHuman || !hasFate(player, 8) || needsPower(player)) { return undefined; }
    return getFaithfulDeclares(player, playedCardList[0]).includes(ambition) ? true : undefined;
});

function getIdealAmbitions(player) {
    // Declared ambitions with an Ideal marker: the Believer leads with those (steering.js)
    return [...new Set(declaredAmbitions.filter(ambition => getIdeal(ambition) != null))];
}

// Breaking the Faith (F8 31, Act III): a Rival who destroys a Loyal city of the Believer may remove
// 1 Ideal from an undeclared ambition (mock-ups E1 and E1b, 2026-12-09)

function getBreakableIdeals() {
    return ambitions.filter(ambition => getIdeal(ambition) != null && !declaredAmbitions.includes(ambition));
}

registerCampaignHook("afterBattle", losses => {
    const law = getDoctrineLaw();
    const attacker = battle.attacker, defender = battle.defender;
    if (law == null || !law.dominant || !(losses.citiesDestroyed > 0) || defender == null || !hasFate(defender, 8) || attacker === defender || attacker.isNeutral) { return undefined; }
    if (getBreakableIdeals().length > 0) { showBreakingTheFaith(attacker, defender); }
    return undefined;
});

function getBotBreakingChoice(believer) {
    // The Ideal on the undeclared ambition the Believer is closest to winning, from public counts
    const score = ambition => { const outlook = getAmbitionOutlook(believer, ambition); return outlook.likely * 100 + outlook.own; };
    return getBreakableIdeals().sort((a, b) => score(b) - score(a))[0];
}

function showBreakingTheFaith(attacker, believer) {
    const ideals = getBreakableIdeals();
    const kept = ambitions.filter(ambition => getIdeal(ambition) != null && declaredAmbitions.includes(ambition));
    const keptNote = kept.length == 0 ? "" : "<div class=\"cardpicknote\">" + kept.map(ambition => capitalise(ambition) + "'s " + capitalise(getIdeal(ambition)) + " Ideal").join(" and ")
        + (kept.length == 1 ? " stays: " + capitalise(kept[0]) + " is declared." : " stay: they're declared.") + "</div>";
    let html;
    if (attacker.isHuman) {
        html = "<div class=\"turnsection\"><div class=\"turnlabel\">Breaking the Faith (31)</div>"
            + "<p class=\"small mb-2\">Player " + attacker.number + " destroyed a Loyal city of Player " + believer.number + ", the Believer. You may remove 1 Ideal marker from an ambition that isn't declared.</p>"
            + ideals.map(ambition => "<button type=\"button\" class=\"btn ambpick\" onclick=\"applyBreakingTheFaith('" + ambition + "')\">" + getIdealBadge(getIdeal(ambition)) + "<span class=\"flex-fill\"><b>" + capitalise(ambition) + "</b><small>"
                + capitalise(getIdeal(ambition)) + " Ideal, not declared: remove it</small></span><i class=\"bi bi-x-lg\"></i></button>").join("")
            + keptNote + "</div><button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-1\" onclick=\"applyBreakingTheFaith(null)\">Leave the Ideals</button>";
    } else {
        // A bot always removes one (bots always act): straight away, then says which
        const ambition = getBotBreakingChoice(believer);
        const side = getIdeal(ambition);
        removeIdeal(ambition);
        html = "<div class=\"turnsection\"><div class=\"turnlabel\">Breaking the Faith (31)</div>"
            + "<p class=\"small mb-2\">Player " + attacker.number + " destroyed a Loyal city of Player " + believer.number + ", the Believer, so it may remove 1 Ideal marker from an ambition that isn't declared.</p>"
            + "<p class=\"mb-2\">Player " + attacker.number + " (bot) removes the " + getIdealBadge(side) + " <b>" + capitalise(side) + " Ideal from " + capitalise(ambition) + "</b>: the ambition the Believer is closest to winning.</p>" + keptNote + "</div>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-1\" onclick=\"closeCampaignWindow()\">OK</button>";
    }
    showCampaignWindow("Law: Breaking the Faith", html, attacker, true);
}

function removeIdeal(ambition) {
    if (campaign.ideals == null || ambition == null) { return; }
    delete campaign.ideals[ambition];
    updateAmbitionsDisplay();
    SaveAllSettings();
}

function applyBreakingTheFaith(ambition) {
    if (ambition != null) { showMessageToast("Breaking the Faith", "The " + capitalise(getIdeal(ambition)) + " Ideal comes off " + capitalise(ambition) + "."); }
    removeIdeal(ambition);
    closeCampaignWindow();
}

// An Ideal set by hand, in the ambition's window from the top bar (mock-up E2)

registerCampaignHook("ambitionWindowExtra", ambition => {
    if (getDoctrineLaw() == null || !ambitions.includes(ambition)) { return undefined; }
    const ideal = getIdeal(ambition);
    const full = ideal == null && getIdealCount() >= idealMarkers;
    const button = (side, label) => "<button type=\"button\" class=\"btn " + (ideal == side ? "btn-dark" : "btn-outline-secondary") + "\"" + (full && side != null ? " disabled" : "")
        + " onclick=\"setIdealByHand('" + ambition + "', " + (side == null ? "null" : "'" + side + "'") + ")\">" + (side != null ? getIdealBadge(side) + " " : "") + label + "</button>";
    return "<div class=\"turnsection mt-2\"><div class=\"turnlabel\">Ideal marker</div><div class=\"brseg brseg3\">" + button(null, "None") + button("zeal", "Zeal") + button("wisdom", "Wisdom") + "</div>"
        + "<div class=\"cardpicknote\">Set by the app when a Faithful card declares. Change it here to match the table." + (full ? " All " + idealMarkers + " Ideal markers are on ambitions." : "") + "</div></div>";
});

function setIdealByHand(ambition, side) {
    campaign.ideals = campaign.ideals || {};
    if (side == null) { delete campaign.ideals[ambition]; } else { campaign.ideals[ambition] = side; }
    updateAmbitionsDisplay();
    SaveAllSettings();
    showAmbitionWindow(ambition);
}

// Set Doctrine (Edict 90): the holder of The Young Light or The Prophet may flip it. Set Lay
// Doctrine, after a failed Act II: whoever reveals the highest Faithful card may (mock-up D4)

function getDoctrineSetter() {
    // { player, why } or null
    const law = getDoctrineLaw();
    if (law == null) { return null; }
    if (law.repressed) {
        const best = players.filter(player => !player.isNeutral).map(player => ({ player: player, high: Math.max(0, ...getUnplayedCards(player.cards || []).filter(isFaithfulCard).map(card => card.number)) }))
            .sort((a, b) => b.high - a.high)[0];
        return best != null && best.high > 0 ? { player: best.player, lay: true, why: "revealed the highest Faithful card, a " + best.high } : null;
    }
    const holder = players.find(player => (player.guildCards || []).includes(youngLightCard) || (player.guildCards || []).includes(prophetCard));
    return holder != null ? { player: holder, lay: false, why: "holds " + ((holder.guildCards || []).includes(prophetCard) ? "The Prophet" : "The Young Light") } : null;
}

function getBotDoctrineSide(player) {
    // From its own hand and the board: the side whose actions its Faithful cards can use more, and
    // whose Ideals are on ambitions it's likely to win. It flips only if the other side is better
    const law = getDoctrineLaw();
    const faithful = getUnplayedCards(player.cards || []).filter(isFaithfulCard);
    const uses = {};
    const score = side => faithful.reduce((total, card) => total + getUsefulActionCount(player, { pips: card.pips, actions: faithfulSides[side] }, uses), 0)
        + 2 * ambitions.filter(ambition => getIdeal(ambition) == side && getAmbitionOutlook(player, ambition).likely == 2).length;
    const other = getOtherFaithfulSide(law.side);
    return score(other) > score(law.side) ? other : law.side;
}

function showSetDoctrine() {
    const setter = getDoctrineSetter();
    if (setter == null) { nextFateEdict(); return; }
    const law = getDoctrineLaw();
    const player = setter.player;
    const name = setter.lay ? "Set Lay Doctrine" : "Set Doctrine";
    const choice = side => "<button type=\"button\" class=\"btn btn-outline-secondary doctrinechoice " + side + "\" onclick=\"applySetDoctrine('" + side + "')\">" + (side == law.side ? "Keep " : "Flip to ") + capitalise(side)
        + "<small>" + faithfulSides[side].split(",").map(capitalise).join(" &middot; ") + "</small></button>";
    let body;
    if (player.isHuman) {
        body = "<p class=\"small mb-2\">Player " + player.number + " " + setter.why + ": you may flip the Doctrine. It decides the side Faithful cards are played on, and which ambitions a Faithful card can declare.</p>"
            + "<div class=\"brseg\">" + choice(law.side) + choice(getOtherFaithfulSide(law.side)) + "</div>";
    } else {
        const side = getBotDoctrineSide(player);
        body = "<p class=\"small mb-2\">Player " + player.number + " " + setter.why + ", so it may flip the Doctrine.</p>"
            + "<p class=\"mb-2\">Player " + player.number + " (bot) " + (side == law.side ? "keeps it on <b>" + capitalise(side) + "</b>." : "flips it to <b>" + capitalise(side) + "</b>.") + "</p>"
            + "<button type=\"button\" class=\"btn btn-primary w-100\" onclick=\"applySetDoctrine('" + side + "')\">OK</button>";
    }
    const ideals = side => ambitions.filter(ambition => getIdeal(ambition) == side).map(capitalise);
    const none = ambitions.filter(ambition => getIdeal(ambition) == null).map(capitalise);
    const idealsHtml = "<div class=\"turnsection\"><div class=\"turnlabel\">Ideals on the ambitions</div><p class=\"small mb-0\">"
        + ["zeal", "wisdom"].filter(side => ideals(side).length > 0).map(side => getIdealBadge(side) + " " + ideals(side).join(", ")).join(" &nbsp; ")
        + (none.length > 0 ? (none.length < ambitions.length ? " &nbsp; " : "") + "none: " + none.join(", ") : "") + "</p></div>";
    showCampaignWindow("Edict: " + name, "<div class=\"turnsection\"><div class=\"turnlabel\">" + name + " (90)</div>" + body + "</div>" + idealsHtml, player, true);
}

function applySetDoctrine(side) {
    const law = getDoctrineLaw();
    if (law != null && side != law.side) {
        campaign.doctrine.side = side;
        showMessageToast("The Doctrine", "Flipped to " + capitalise(side) + ": Faithful cards are played on their " + capitalise(side) + " side.");
    }
    updateAmbitionsDisplay();
    SaveAllSettings();
    nextFateEdict();
}
