// Blighted Reach campaign (#299): the cards that work with the Blight. Blight Fury (the Blight Speaker,
// Act III) and Blight Society (the Naturalist, Act III): move and repair Blight you control. Blight
// Fury's Anger (instead of a Battle), Blight Reapers' Harvest (instead of a Tax) and Blight Hunters (1
// hit, not 2). For human players and bots (the user's mock-ups, 2026-12-17). Mostly through hooks.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const naturalistFate = 21;
const blightHuntersNumber = 323;
const blightReapersNumber = 324;

const blightCardWeights = {
    moveGain: 1,        // moving Blight on its own uses an action, so it has to get its Fate this much further
    withShipsGain: 0.5, // going along with its ships is free
    ownShip: 0.25,      // each of its own ships the Blight would destroy, against a Rival's
    psionic: 0.5,       // what a Psionic spent on Anger is worth to it
    psionicEmpath: 1,   // more when it's chasing Empath with them
    angerLeast: 1.5     // what a bot's Anger has to be worth, over the rolls, to use an action
};

function hasBlightFury(player) {
    return campaign != null && campaign.act == 3 && hasFate(player, blightSpeakerFate);
}

function hasBlightSociety(player) {
    return campaign != null && campaign.act == 3 && hasFate(player, naturalistFate);
}

// Imperial Protectors, a Law once the Steward completes Act I: Blight Crises don't happen in systems the
// Empire controls (any fresh Imperial ship there)

function hasImperialProtectors() {
    // The Resolution's cards go into the Court deck with where they're from (campaign/courtdeck.js)
    return campaign != null && campaign.courtDeck != null && campaign.courtDeck.changes.some(change => change.from == getFate(1).name + ", Act I completed");
}

function isProtectedFromBlight(id) {
    return isEmpireControlled(id) && hasImperialProtectors();
}

function getProtectedSystems() {
    return hasImperialProtectors() ? getSystemIds().filter(id => hasBlight(id) && isEmpireControlled(id)) : [];
}

function getProtectorsText(systems) {
    return "The Empire controls " + systems.map(getSystemName).join(", ") + ": no Blight Crises there.";
}

function getBlightCardName(player) {
    // The card that lets it move and repair Blight it controls, or null
    return hasBlightFury(player) ? "Blight Fury" : hasBlightSociety(player) ? "Blight Society" : null;
}

function getControlledBlight(player) {
    return getSystemIds().filter(id => hasBlight(id) && getControllerFor(id, player.number) == player.number);
}

// Moving and repairing Blight. A human player's Move and Repair windows (boardhuman.js)

registerCampaignHook("blightMoveSources", player => getBlightCardName(player) == null ? undefined : getControlledBlight(player));

registerCampaignHook("blightMoveNote", (player, from, to) => getBlightCardName(player) + ": you control " + getSystemShortName(from) + ", so its Blight can move too, with your ships or on its own. "
    + (to != null && !canMoveBlightTo(from, to) ? "<b>Not to " + getSystemShortName(to) + ": it can't Catapult.</b>" : "It can't Catapult."));

registerCampaignHook("blightRepairSystems", player => getBlightCardName(player) == null ? undefined : getControlledBlight(player).filter(id => getBlight(id).damaged > 0));

// A bot's: what its Fate counts

function countsForGarden(player, id) {
    // Live in the Garden (the Naturalist): each system it controls with fresh Blight at the end of a chapter
    return getBlight(id).fresh > 0 && getChapterController(id) == player.number;
}

function getBlightCardWorth(player) {
    // How good the Blight's places are for it now. The Blight Speaker: the pieces the next Crises would put
    // on Blight Hunger, as far as it needs them, and Rivals' rather than its own
    if (hasBlightSociety(player)) { return getSystemIds().filter(id => countsForGarden(player, id)).length; }
    const own = getBlightLosses().players[player.number];
    return getBlightWorth(player) - (own != null ? own.destroyed : 0) * blightCardWeights.ownShip;
}

function getBlightWorthAfter(player, change) {
    return withBoardCopy(() => { change(); return getBlightCardWorth(player); });
}

registerCampaignHook("blightMove", player => {
    // The Move of its Blight that gets its Fate furthest, or undefined. It always ends better off, so
    // it can't go back and forth
    if (player.isHuman || getBlightCardName(player) == null || (hasBlightFury(player) && getHungerNeed() == 0)) { return undefined; }
    const now = getBlightCardWorth(player);
    const options = getControlledBlight(player).flatMap(from => getAdjacent(from).filter(to => canMoveBlightTo(from, to)).flatMap(to => {
        const there = getBlight(from);
        return [{ fresh: 1, damaged: 0 }, { fresh: there.fresh, damaged: 0 }, { fresh: there.fresh, damaged: there.damaged }, { fresh: 0, damaged: 1 }]
            .filter((blight, index, all) => blight.fresh + blight.damaged > 0 && blight.fresh <= there.fresh && blight.damaged <= there.damaged && all.findIndex(other => other.fresh == blight.fresh && other.damaged == blight.damaged) == index)
            .map(blight => ({ from: from, to: to, blight: blight, gain: getBlightWorthAfter(player, () => moveBlight(from, to, blight.fresh, blight.damaged)) - now }));
    })).filter(option => option.gain >= blightCardWeights.moveGain);
    const best = options.sort((a, b) => b.gain - a.gain || a.blight.fresh + a.blight.damaged - b.blight.fresh - b.blight.damaged)[0];
    if (best == null) { return undefined; }
    return { from: best.from, to: best.to, count: 0, damaged: 0, noFlagship: true, blight: best.blight, why: "for its Fate: " + (hasBlightFury(player)
        ? "the Blight destroys more there in a Crisis, for its Blight Hunger" : "it controls that system, and fresh Blight there counts for its objective") };
});

registerCampaignHook("blightWithShips", (player, where) => {
    // Blight that goes along with its ships: { fresh, damaged }, or undefined
    if (player.isHuman || getBlightCardName(player) == null || where == null || where.from == null || !canMoveBlightTo(where.from, where.to) || !getControlledBlight(player).includes(where.from)
        || (hasBlightFury(player) && getHungerNeed() == 0)) { return undefined; }
    const there = getBlight(where.from);
    const worth = blight => getBlightWorthAfter(player, () => {
        moveShips(where.from, where.to, player.number, where.count, where.damaged || 0);
        if (blight != null) { moveBlight(where.from, where.to, blight.fresh, blight.damaged); }
    });
    const without = worth(null);
    const best = [{ fresh: 1, damaged: 0 }, { fresh: there.fresh, damaged: there.damaged }].filter(blight => blight.fresh <= there.fresh && blight.fresh + blight.damaged > 0)
        .map(blight => ({ blight: blight, gain: worth(blight) - without })).sort((a, b) => b.gain - a.gain)[0];
    return best != null && best.gain >= blightCardWeights.withShipsGain ? best.blight : undefined;
});

registerCampaignHook("blightToRepair", player => {
    // The systems where a Repair of its Blight serves its Fate, one for each Repair, best first
    if (player.isHuman || getBlightCardName(player) == null) { return undefined; }
    const systems = getControlledBlight(player).filter(id => getBlight(id).damaged > 0);
    // The Naturalist: one fresh Blight in each system it controls is what counts
    if (hasBlightSociety(player)) { return systems.filter(id => getBlight(id).fresh == 0 && getChapterController(id) == player.number); }
    if (getHungerNeed() == 0) { return []; }
    const now = getBlightWorth(player);
    return systems.map(id => ({ id: id, gain: withBoardCopy(() => { repairBlight(id); return getBlightWorth(player); }) - now })).filter(item => item.gain > 0)
        .sort((a, b) => b.gain - a.gain).map(item => item.id);
});

function getDamagedBlightToRepair(player) {
    // How many Repairs of Blight serve its Fate now (steering.js)
    return (runCampaignHook("blightToRepair", player) || []).length;
}

// Blight Society: once per action, damaging or destroying Blight scraps 1 of its agents from its supply

function noteBlightHarmed(player) {
    if (!hasBlightSociety(player) || getAgentsLeft(player) === 0) { return; }
    const state = getCampaignPlayer(player);
    state.agentsScrapped = (state.agentsScrapped || 0) + 1;
    showMessageToast("Player " + player.number + ": Blight Society", "Scrap 1 of Player " + player.number + "'s agents from their supply, for damaging or destroying Blight.");
}

registerCampaignHook("blightHarmed", player => { noteBlightHarmed(player); return undefined; });

registerCampaignHook("agentsScrapped", player => campaign == null || getCampaignPlayer(player) == null ? undefined
    // Those on Rumors are out of its supply too (campaign/rumors.js)
    : (getCampaignPlayer(player).agentsScrapped || 0) + getRumorAgentCount(player));

// Blight Hunters: 1 hit damages or destroys Blight when its holder attacks

function hasBlightHunters(player) {
    return campaign != null && player != null && (player.guildCards || []).includes(blightHuntersNumber);
}

registerCampaignHook("blightFleetNeeded", (player, blight) => {
    // Half the ships it takes without the card (boardbot.js getSpecialTargetNeeded)
    if (!hasBlightHunters(player)) { return undefined; }
    return blight.fresh > 0 ? blightFleet / 2 : Math.max(Math.ceil(blight.damaged / 2), 1);
});

// Anger (Blight Fury), instead of a Battle: roll the number die, each Psionic spent changes the roll by 1
// ("6" wraps to "1"), then a Blight Crisis in each system of that cluster

function getAngerEffects(cluster) {
    // What its Crises would do, the board unchanged (board.js applyBlightCrises): [{ id, hits, losses }]
    return getSystemIds().filter(id => getCluster(id) == cluster && hasBlight(id) && !isProtectedFromBlight(id)).map(id => {
        const system = getSystem(id), hits = system.blight.fresh * 3 + system.blight.damaged;
        const losses = [];
        const add = (who, pieces, dealt) => { const loss = { who: who, destroyed: 0, damaged: 0 }; addHitLoss(loss, hitPieces({ ...pieces }, dealt)); if (loss.destroyed + loss.damaged > 0) { losses.push(loss); } };
        const left = hitPieces({ ...system.imperial }, hits).left;
        add("imperial", system.imperial, hits);
        if (left > 0) { Object.keys(system.ships).map(Number).forEach(number => add(number, getShips(id, number), left)); }
        return { id: id, hits: hits, losses: losses };
    });
}

function getAngerCost(roll, cluster) {
    // Psionics to change the roll to this cluster, the short way round
    const apart = Math.abs(roll - cluster);
    return Math.min(apart, 6 - apart);
}

function getAngerDestroyed(cluster, number = null) {
    return getAngerEffects(cluster).flatMap(item => item.losses).filter(loss => number == null || loss.who == number).reduce((total, loss) => total + loss.destroyed, 0);
}

function getAngerWorth(player, cluster) {
    // For a bot: as it weighs the Crises (endofround.js getCrisesFactors), and what feeds its Blight Hunger
    const w = councilWeights;
    const fed = Math.min(getAngerDestroyed(cluster), getHungerNeed());
    const value = getAngerEffects(cluster).flatMap(item => item.losses).reduce((total, loss) => {
        const size = loss.destroyed * w.destroyed + loss.damaged * w.damaged;
        if (loss.who == "imperial") { return total + size * w.imperial * (isRegent(player) ? -1 : 1); }
        return total + (loss.who == player.number ? -size : size * getRivalWeight(player, getPlayer(loss.who)));
    }, 0);
    return value + fed * blightSpeakerWeights.hunger + (fed > 0 && fed == getHungerNeed() ? blightSpeakerWeights.hunger : 0);
}

function chooseAngerCluster(player, roll, worths = null) {
    // The best cluster its Psionics can reach from this roll: { cluster, cost, worth }
    const each = declaredAmbitions.includes("empath") && isChasingAmbition(player, "empath") ? blightCardWeights.psionicEmpath : blightCardWeights.psionic;
    const worth = cluster => worths != null ? worths[cluster] : getAngerWorth(player, cluster);
    return [1, 2, 3, 4, 5, 6].map(cluster => ({ cluster: cluster, cost: getAngerCost(roll, cluster) })).filter(option => option.cost <= getSpendable(player, "psionics"))
        .map(option => ({ ...option, worth: worth(option.cluster) - option.cost * each })).sort((a, b) => b.worth - a.worth || a.cost - b.cost)[0];
}

function getAngerValue(player) {
    // On average over the six rolls
    const rolls = [1, 2, 3, 4, 5, 6];
    const worths = Object.fromEntries(rolls.map(cluster => [cluster, getAngerWorth(player, cluster)]));
    return rolls.reduce((total, roll) => total + chooseAngerCluster(player, roll, worths).worth, 0) / 6;
}

function wantsAnger(player) {
    return !player.isHuman && hasBlightFury(player) && getSystemIds().some(hasBlight) && getAngerValue(player) >= blightCardWeights.angerLeast;
}

function getAngerOffers(player, can) {
    if (!can("battle") || !wantsAnger(player)) { return []; }
    return [{ label: "Anger instead of a Battle", text: "roll the number die: a Blight Crisis happens in each system of that cluster (Blight Fury). The app rolls, spends any Psionics it wants to change the roll, and says what to do", decided: true,
        why: getHungerNeed() > 0 ? "The pieces the Blight destroys go on its Blight Hunger." : "The Blight would hit its Rivals more than itself.", where: { kind: "fate:anger" } }];
}

registerCampaignHook("extraActionUses", (player, action) => {
    // They make a Battle or a Tax worth playing a card for, until its Guild actions are decided this turn
    if (campaign == null || player.isHuman || player.guildActions != null || !["battle", "tax"].includes(action)) { return undefined; }
    return action == "battle" ? (wantsAnger(player) ? 1 : undefined) : (getHarvestChoice(player) != null ? 1 : undefined);
});

function getAngerLossText(player, loss) {
    const what = [loss.destroyed > 0 ? loss.destroyed + " destroyed" : "", loss.damaged > 0 ? loss.damaged + " damaged" : ""].filter(text => text != "").join(", ");
    return (loss.who == "imperial" ? "Imperial ships" : loss.who == player.number ? "<b>yours</b>" : "Player " + loss.who) + " " + what;
}

function getAngerEffectHtml(player, cluster) {
    // "1 ▲ · 3 hits · Player 2 1 destroyed, 1 damaged", a line for each system
    return getAngerEffects(cluster).map(item => "<div>" + getSystemShortName(item.id) + " &middot; " + item.hits + " hit" + (item.hits == 1 ? "" : "s") + " &middot; "
        + (item.losses.length > 0 ? item.losses.map(loss => getAngerLossText(player, loss)).join("; ") : "no ships there") + "</div>").join("") 
        || "<div>" + (getProtectedSystems().some(id => getCluster(id) == cluster) ? "No Crises here: the Empire protects it" : "No Blight here") + "</div>";
}

// A human player's windows: what each roll would do, then the cluster to choose, then what it did

let angerPick = null;

function showAngerWindow(player) {
    angerPick = player.angerRoll || null;
    renderAnger();
}

function getPsionicsText(count) {
    return count + " " + getGameIcon("psionics");
}

function renderAnger() {
    const player = getTurnPlayer();
    const have = getSpendable(player, "psionics");
    if (player.angerRoll == null) {
        const rows = [1, 2, 3, 4, 5, 6].map(cluster => {
            const effects = getAngerEffects(cluster), destroyed = getAngerDestroyed(cluster), mine = getAngerDestroyed(cluster, player.number);
            const damaged = effects.some(item => item.losses.length > 0);
            const what = effects.length == 0 ? (getProtectedSystems().some(id => getCluster(id) == cluster) ? "the Empire protects it" : "no Blight") : destroyed == 0 ? (damaged ? "ships damaged, none destroyed" : "no ships there") : null;
            return "<div class=\"d-flex justify-content-between py-1 border-bottom small\"><b>Cluster " + cluster + "</b><span class=\"" + (what != null ? "text-secondary" : "") + "\">"
                + (what || destroyed + " destroyed" + (mine == 0 ? "" : mine == destroyed ? ", <b>all yours</b>" : ", <b>" + mine + " yours</b>")) + "</span></div>";
        }).join("");
        showLeaderWindow(player, "Anger", "<div class=\"small text-secondary mb-2\">Blight Fury &middot; instead of a Battle</div>"
            + "<p class=\"mb-2\">Roll the number die: a Blight Crisis happens in each system of that cluster. " + (have > 0 ? "You have <b>" + getPsionicsText(have) + "</b> to change the roll, 1 for each step." : "You have no Psionics to change the roll.") + "</p>"
            + "<div class=\"turnsection\"><div class=\"turnlabel\">If you roll</div>" + rows + "</div>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"angerRoll\" onclick=\"rollAnger()\"><i class=\"bi bi-dice-5\"></i> Roll</button>"
            + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
        return;
    }
    const roll = player.angerRoll;
    const options = [1, 2, 3, 4, 5, 6].filter(cluster => getAngerCost(roll, cluster) <= have).sort((a, b) => getAngerCost(roll, a) - getAngerCost(roll, b) || a - b);
    if (!options.includes(angerPick)) { angerPick = roll; }
    const cost = getAngerCost(roll, angerPick);
    const button = cluster => {
        const spend = getAngerCost(roll, cluster), on = cluster == angerPick;
        return "<button type=\"button\" class=\"btn " + (on ? "btn-secondary" : "btn-outline-secondary") + " text-start\" id=\"angerCluster" + cluster + "\" onclick=\"pickAnger(" + cluster + ")\"><div class=\"d-flex justify-content-between\"><b>Cluster " + cluster + "</b><span class=\"small\">"
            + (spend == 0 ? "as rolled, free" : "spend " + getPsionicsText(spend)) + "</span></div><small class=\"d-block" + (on ? "" : " text-secondary") + "\">" + getAngerEffectHtml(player, cluster) + "</small></button>";
    };
    const hunger = campaign.blightHunger || 0, added = getAngerDestroyed(angerPick);
    showLeaderWindow(player, "Anger", "<div class=\"d-flex align-items-center gap-2 mb-2\"><span class=\"turnlabel mb-0\">The app rolled</span><span class=\"die\">" + roll + "</span><span class=\"small text-secondary ms-auto\">You have " + getPsionicsText(have) + "</span></div>"
        + "<p class=\"small text-secondary mb-2\">Each Psionic changes it by 1 (6 wraps to 1, and 1 to 6). Choose the cluster:</p><div class=\"d-grid gap-2\">" + options.map(button).join("") + "</div>"
        + "<div class=\"empirenote mt-2\"><b>Blight Hunger:</b> " + hunger + " piece" + (hunger == 1 ? "" : "s") + " now, <b>" + (hunger + added) + "</b> after this. You need more than " + roundNumber + " this chapter.</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"angerDone\" onclick=\"confirmAnger()\">" + (cost > 0 ? "Spend " + cost + " Psionic" + (cost == 1 ? "" : "s") + ": " : "") + "Crises in cluster " + angerPick + "</button>");
}

function rollAnger() {
    // Kept for the turn, so closing the window doesn't roll again
    const player = getTurnPlayer();
    if (player.angerRoll == null) { player.angerRoll = Math.floor(Math.random() * 6) + 1; SaveAllSettings(); }
    angerPick = player.angerRoll;
    renderAnger();
}

function pickAnger(cluster) {
    angerPick = cluster;
    renderAnger();
}

function confirmAnger() {
    const player = getTurnPlayer();
    if (player.angerRoll == null) { return; }
    const roll = player.angerRoll, cluster = angerPick, cost = getAngerCost(roll, cluster);
    if (cost > getSpendable(player, "psionics")) { return; }
    player.angerRoll = null;
    recordFateAction(player, "anger", "battle", "Anger: Blight Crises in cluster " + cluster);
    startAnger(player, { roll: roll, cluster: cluster, cost: cost });
    closeLeaderWindow();
}

function startBotAnger(player) {
    // When its step is Completed, or at the end of its turn (fateboard.js applyFateBoardStep)
    const roll = Math.floor(Math.random() * 6) + 1;
    const choice = chooseAngerCluster(player, roll);
    startAnger(player, { roll: roll, cluster: choice.cluster, cost: choice.cost });
}

let angerSociety = { spend: false };

function startAnger(player, anger) {
    if (anger.cost > 0) { setPlayerResource(player, "psionics", player.psionicsValue - anger.cost); }
    // A Naturalist may prevent these Crises where its ships are (Blight Society). A human one is asked first
    const society = getBlightSocietyPlayer();
    const systems = society == null ? [] : getBlightSocietySystems(society).filter(id => getCluster(id) == anger.cluster);
    if (systems.length == 0) { resolveAnger(player, anger, null, []); return; }
    if (!society.isHuman) {
        const spend = wantsBlightSociety(society, anger.cluster);
        resolveAnger(player, anger, spend ? society : null, spend ? systems : []);
        return;
    }
    angerSociety = { spend: false };
    queueLeaderWindow(() => showLeaderWindow(society, "Blight Society", "<p class=\"mb-2\">Player " + player.number + "'s Anger: Blight Crises in cluster " + anger.cluster + ". " + getPlayerTag(society) + ", you may spend <b>1 Psionic</b> to prevent them in the systems with your Loyal ships: " + systems.map(getStepChip).join(" ") + "</p>"
        + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" id=\"angerSocietySpend\" onclick=\"answerAngerSociety(true)\">Spend 1 Psionic<small>you have " + society.psionicsValue + "</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"angerSocietySkip\" onclick=\"answerAngerSociety(false)\">Don't<small>the Blight hits them</small></button></div>"));
    // Once that window has closed, answered or not
    queueLeaderWindow(() => { const spend = angerSociety.spend; resolveAnger(player, anger, spend ? society : null, spend ? systems : [], true); });
}

function answerAngerSociety(spend) {
    angerSociety = { spend: spend };
    closeLeaderWindow();
}

function resolveAnger(player, anger, society, prevented, now = false) {
    // On the app's board, then a window with what to change on the table
    if (society != null) { setPlayerResource(society, "psionics", society.psionicsValue - 1); showCampaignPanel(society); }
    const guarded = getProtectedSystems().filter(id => getCluster(id) == anger.cluster);
    const spared = getSystemIds().filter(id => getCluster(id) != anger.cluster || prevented.includes(id) || guarded.includes(id));
    const results = applyBlightCrises(spared);
    countBunkerCrises(results.map(item => item.id));
    const hunger = feedBlightHunger(results);
    players.forEach(syncPanelFromBoard);
    SaveAllSettings();
    const hit = results.filter(item => item.changes.length > 0);
    const html = "<p class=\"small mb-2\">Rolled <span class=\"die\">" + anger.roll + "</span>" + (anger.cost > 0 ? ", changed to <b>" + anger.cluster + "</b>" : "") + ". The app has dealt the hits on its board. Change the table to match:</p>"
        + (anger.cost > 0 ? getTickStep(getStepLine("", getPlayerTag(player) + " spends <b>" + getPsionicsText(anger.cost) + "</b>")) : "")
        + (society != null ? getTickStep(getStepLine("", getPlayerTag(society) + " spends <b>" + getPsionicsText(1) + "</b> (Blight Society): no Crises at " + prevented.map(getSystemName).join(", "))) : "")
        + (guarded.length > 0 ? "<p class=\"small mb-2\"><b>Imperial Protectors:</b> " + getProtectorsText(guarded) + "</p>" : "")
        + (hit.length > 0 ? hit.map(getBlightStepHtml).join("") : "<p class=\"small mb-2\">The Blight hits nothing" + (guarded.length > 0 ? " else" : "") + (guarded.length > 0 ? "" : ": no ships share a system with it there") + ".</p>")
        + (hunger != null ? getTickStep("<div class=\"stephead\">BLIGHT HUNGER</div><div class=\"small\">" + hunger + "</div>") : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"angerClose\" onclick=\"closeLeaderWindow()\">Done</button>";
    const show = () => showLeaderWindow(player, "Anger: Crises in cluster " + anger.cluster, html);
    if (now) { show(); } else { queueLeaderWindow(show); }
}

// Harvest (Blight Reapers), instead of a Tax: destroy 1 damaged Blight you control, not a Trophy, for 1
// resource of that planet, or any at a gate

humanGuildActions.push(["harvest", "Harvest", blightReapersNumber, "tax", "destroy 1 damaged Blight you control for 1 of its planet's resource (any at a gate)"]);

function getHarvestSystems(player) {
    return getControlledBlight(player).filter(id => getBlight(id).damaged > 0);
}

function applyHarvest(player, system) {
    const blight = getBlight(system);
    if (blight.damaged == 0) { return; }
    setBlight(system, blight.fresh, blight.damaged - 1);
    noteBlightHarmed(player);
}

registerCampaignHook("humanGuildBlock", (player, kind) => kind != "harvest" ? undefined : getHarvestSystems(player).length == 0 ? "no damaged Blight in a system you control" : null);

let harvestPick = null;

registerCampaignHook("showHumanGuild", (player, kind) => {
    if (kind != "harvest") { return undefined; }
    const systems = getHarvestSystems(player);
    harvestPick = { system: systems.length == 1 ? systems[0] : null, resource: null };
    renderHarvest();
    return true;
});

function renderHarvest() {
    const player = getTurnPlayer();
    const at = harvestPick.system, gate = at != null && isGate(at);
    const resource = at == null ? null : gate ? harvestPick.resource : getPlanetResource(at);
    const gains = type => getResourceSupply(type) > 0 ? "Gain 1 " + preludeResourceNames[type] : "No " + preludeResourceNames[type] + " left to gain";
    const ready = at != null && resource != null;
    showLeaderWindow(player, "Harvest", "<div class=\"small text-secondary mb-2\">Blight Reapers &middot; instead of a Tax</div><p class=\"mb-2\">Destroy 1 damaged Blight in a system you control. It goes back to the supply, not to your Trophies.</p>"
        + "<div class=\"d-grid gap-2\">" + getHarvestSystems(player).map(id => "<button type=\"button\" class=\"btn " + (id == at ? "btn-secondary" : "btn-outline-secondary") + " text-start " + getSystemBarClass(id) + "\" id=\"harvest_" + id + "\" onclick=\"pickHarvest('" + id + "')\">A damaged Blight <i class=\"bi bi-virus\"></i> at " + getSystemName(id)
            + "<small class=\"d-block" + (id == at ? "" : " text-secondary") + "\">" + (isGate(id) ? "Gain 1 of any resource (a gate)" : gains(getPlanetResource(id))) + "</small></button>").join("") + "</div>"
        + (gate ? "<div class=\"turnsection mt-2\"><div class=\"turnlabel\">" + getSystemShortName(at) + ": which resource?</div><div class=\"d-flex gap-2 flex-wrap\">" + preludeResources.map(type => "<button type=\"button\" class=\"btn btn-sm " + (type == harvestPick.resource ? "btn-secondary" : "btn-outline-secondary")
            + "\" id=\"harvestGain_" + type + "\" onclick=\"pickHarvestResource('" + type + "')\"" + (getResourceSupply(type) > 0 ? "" : " disabled") + ">" + getGameIcon(type) + " " + preludeResourceNames[type] + "</button>").join("") + "</div></div>" : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"harvestDone\" onclick=\"confirmHarvest()\"" + (ready ? "" : " disabled") + ">"
        + (at == null ? "Choose the Blight" : !ready ? "Choose the resource" : "Harvest at " + getSystemShortName(at) + (getResourceSupply(resource) > 0 ? ": gain 1 " + preludeResourceNames[resource] : "")) + "</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
}

function pickHarvest(system) {
    harvestPick = { system: system, resource: null };
    renderHarvest();
}

function pickHarvestResource(resource) {
    harvestPick.resource = resource;
    renderHarvest();
}

function confirmHarvest() {
    const player = getTurnPlayer();
    if (harvestPick == null || harvestPick.system == null) { return; }
    const system = harvestPick.system;
    const resource = isGate(system) ? harvestPick.resource : getPlanetResource(system);
    if (resource == null) { return; }
    const gained = getResourceSupply(resource) > 0;
    applyHarvest(player, system);
    if (gained) { setPlayerResource(player, resource, player[resource + "Value"] + 1); }
    recordBoardAction(player, { action: "tax", guild: "harvest", text: "Harvest: the damaged Blight at " + getSystemName(system) + (gained ? ", 1 " + preludeResourceNames[resource] : "") + " (Blight Reapers)", undo: false });
    if (gained) { showSlotAdvice(player, [resource]); }
    harvestPick = null;
    SaveAllSettings();
    closeLeaderWindow();
}

function getHarvestChoice(player) {
    // A bot's: { system, resource } for a resource it needs, from Blight it can spare, or null
    if (campaign == null || player.isHuman || !(player.guildCards || []).includes(blightReapersNumber) || getEmptySlots(player) == 0) { return null; }
    // With a city to tax, only for a resource it's chasing an ambition with
    const least = getCitiesToTax(player).length > 0 ? 2 : 1;
    const speaker = campaign.act > 1 && hasFate(player, blightSpeakerFate);
    const spares = id => {
        if (hasBlightSociety(player)) { return getBlight(id).fresh > 0; }
        return !speaker || withBoardCopy(() => { const now = getBlightWorth(player); setBlight(id, getBlight(id).fresh, getBlight(id).damaged - 1); return getBlightWorth(player) >= now; });
    };
    return getHarvestSystems(player).filter(spares).flatMap(id => (isGate(id) ? preludeResources : [getPlanetResource(id)]).map(resource => ({ system: id, resource: resource, need: getResourceNeed(player, resource) })))
        .filter(option => option.resource != null && option.need >= least && getResourceSupply(option.resource) > 0)
        .sort((a, b) => b.need - a.need || Number(isGate(a.system)) - Number(isGate(b.system)))[0] || null;
}

function getHarvestOffers(player, can) {
    const choice = can("tax") ? getHarvestChoice(player) : null;
    if (choice == null) { return []; }
    const name = preludeResourceNames[choice.resource];
    return [{ label: "Harvest instead of a Tax", text: "destroy a damaged Blight at " + getSystemName(choice.system) + ", back to the supply, to gain 1 " + name + " (Blight Reapers)", gains: { [choice.resource]: 1 }, decided: true,
        why: choice.need >= 2 ? "It's chasing an ambition with " + name + "." : "It needs " + name + ", and has no city to tax.", where: { kind: "fate:harvest", system: choice.system } }];
}

// Seed (Spore Guides, the Naturalist), instead of a Build: roll the number die, each of its agents returned
// from the Court changes the roll by 1 ("6" wraps to "1"), then 1 damaged Blight in a system of that
// cluster with none

const seedWeights = {
    agent: 0.8,      // an agent back from a Court card
    agentWinning: 2, // from one it could secure now
    agentBeaten: 0.3 // from one where a Rival has more
};

function getSeedSystems(cluster = null) {
    return getSystemIds().filter(id => (cluster == null || getCluster(id) == cluster) && !hasBlight(id));
}

function getSeedAgentsText(agents) {
    return agents.map(item => item.count + " agent" + (item.count == 1 ? "" : "s") + " from " + getCourtCard(item.card).name).join(" and ");
}

function returnSeedAgents(player, agents) {
    (agents || []).forEach(item => {
        const entry = courtMarket.find(other => other.number == item.card);
        if (entry != null) { entry.agents[player.number] = Math.max(getMarketAgents(entry, player) - item.count, 0); }
    });
}

function getCourtAgents(player) {
    // Its agents on Court cards: [{ card, count }]
    return courtMarket.filter(entry => getMarketAgents(entry, player) > 0).map(entry => ({ card: entry.number, count: getMarketAgents(entry, player) }));
}

function chooseSeed(player, roll, getWorth) {
    // A bot's: { system, agents } with the agents it would miss least, or null with nowhere to place it
    const w = seedWeights;
    const each = courtMarket.flatMap(entry => {
        const own = getMarketAgents(entry, player), rival = Math.max(...getRivalAgents(entry, player));
        const cost = canSecureEntry(entry, player) ? w.agentWinning : rival > own ? w.agentBeaten : w.agent;
        return Array.from({ length: own }, () => ({ card: entry.number, cost: cost }));
    }).sort((a, b) => a.cost - b.cost);
    const options = getSeedSystems().filter(id => getAngerCost(roll, getCluster(id)) <= each.length).map(id => {
        const used = each.slice(0, getAngerCost(roll, getCluster(id)));
        return { system: id, used: used, worth: getWorth(id) - used.reduce((total, agent) => total + agent.cost, 0) };
    }).sort((a, b) => b.worth - a.worth || a.used.length - b.used.length);
    if (options.length == 0) { return null; }
    const cards = [...new Set(options[0].used.map(agent => agent.card))];
    return { system: options[0].system, agents: cards.map(card => ({ card: card, count: options[0].used.filter(agent => agent.card == card).length })) };
}

// A human player's window: roll, then the system, then which agents come back

let seedPick = null;

function showSeedWindow(player) {
    seedPick = { system: null, agents: {} };
    renderSeed();
}

function getSeedPickCost(player) {
    return seedPick.system == null ? 0 : getAngerCost(player.fateSeedRoll, getCluster(seedPick.system));
}

function renderSeed() {
    const player = getTurnPlayer(), held = getCourtAgents(player);
    const have = held.reduce((total, item) => total + item.count, 0);
    const agents = count => count + " agent" + (count == 1 ? "" : "s");
    if (player.fateSeedRoll == null) {
        showLeaderWindow(player, "Seed", "<div class=\"small text-secondary mb-2\">Spore Guides &middot; instead of a Build</div>"
            + "<p class=\"mb-2\">Roll the number die: 1 damaged Blight goes in a system of that cluster with no Blight. " + (have > 0 ? "You have <b>" + agents(have) + "</b> in the Court: each one you return to your supply changes the roll by 1." : "You have no agents in the Court to change the roll.") + "</p>"
            + "<div class=\"turnsection\"><div class=\"turnlabel\">Systems with no Blight</div>" + [1, 2, 3, 4, 5, 6].map(cluster => "<div class=\"d-flex justify-content-between align-items-center gap-2 py-1 border-bottom small\"><b class=\"text-nowrap\">Cluster " + cluster + "</b><span class=\"text-end\">"
                + (getSeedSystems(cluster).map(getSystemShortName).join(", ") || "<span class=\"text-secondary\">none</span>") + "</span></div>").join("") + "</div>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"seedRoll\" onclick=\"rollSeed()\"><i class=\"bi bi-dice-5\"></i> Roll</button>"
            + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
        return;
    }
    const roll = player.fateSeedRoll, cost = getSeedPickCost(player);
    const clusters = [1, 2, 3, 4, 5, 6].filter(cluster => getAngerCost(roll, cluster) <= have).sort((a, b) => getAngerCost(roll, a) - getAngerCost(roll, b) || a - b);
    const systems = clusters.flatMap(cluster => getSeedSystems(cluster));
    const places = clusters.map(cluster => {
        const spend = getAngerCost(roll, cluster), free = getSeedSystems(cluster);
        return "<div class=\"turnsection mb-2\"><div class=\"d-flex justify-content-between\"><span class=\"turnlabel\">Cluster " + cluster + "</span><span class=\"small text-secondary\">" + (spend == 0 ? "as rolled" : "return " + agents(spend)) + "</span></div>"
            + (free.length == 0 ? "<div class=\"small text-secondary\">Blight in every system</div>" : "<div class=\"d-flex gap-2 flex-wrap\">" + free.map(id => "<button type=\"button\" class=\"btn btn-sm " + (id == seedPick.system ? "btn-secondary" : "btn-outline-secondary") + " " + getSystemBarClass(id) + "\" id=\"seed_" + id + "\" onclick=\"pickSeed('" + id + "')\">"
                + getSystemShortName(id) + (getControllerFor(id, player.number) == player.number ? "<small class=\"d-block" + (id == seedPick.system ? "" : " text-secondary") + "\">you control</small>" : "") + "</button>").join("") + "</div>") + "</div>";
    }).join("");
    // Which agents, when it takes some and there's a choice
    const chosen = Object.values(seedPick.agents).reduce((total, count) => total + count, 0);
    const step = (card, by, off) => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" id=\"seedAgent" + (by > 0 ? "More" : "Less") + "_" + card + "\" onclick=\"stepSeedAgent(" + card + ", " + by + ")\"" + (off ? " disabled" : "") + ">" + (by > 0 ? "+" : "&minus;") + "</button>";
    const agentRows = cost == 0 ? "" : "<div class=\"turnsection mb-2\"><div class=\"turnlabel\">Return " + agents(cost) + " to your supply</div>" + held.map(item => {
        const taken = seedPick.agents[item.card] || 0;
        return "<div class=\"d-flex align-items-center gap-2 py-1 small\"><span class=\"flex-grow-1\">" + getCourtCard(item.card).name + "<span class=\"d-block text-secondary\">you have " + agents(item.count) + " there</span></span>"
            + step(item.card, -1, taken == 0) + "<b>" + taken + "</b>" + step(item.card, 1, taken >= item.count || chosen >= cost) + "</div>";
    }).join("") + "</div>";
    const ready = seedPick.system != null && chosen == cost;
    showLeaderWindow(player, "Seed", "<div class=\"d-flex align-items-center gap-2 mb-2\"><span class=\"turnlabel mb-0\">The app rolled</span><span class=\"die\">" + roll + "</span><span class=\"small text-secondary ms-auto\">" + agents(have) + " in the Court</span></div>"
        + "<p class=\"small text-secondary mb-2\">" + (systems.length == 0 ? "There's Blight in every system you can reach, so nothing is placed." : "Choose where the damaged Blight goes:") + "</p>" + places + agentRows
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"seedDone\" onclick=\"confirmSeed()\"" + (ready || systems.length == 0 ? "" : " disabled") + ">"
        + (systems.length == 0 ? "Done: nothing to place" : seedPick.system == null ? "Choose the system" : !ready ? "Choose " + (cost - chosen) + " more to return" : "Place a damaged Blight at " + getSystemShortName(seedPick.system) + (cost > 0 ? ", return " + agents(cost) : "")) + "</button>");
}

function rollSeed() {
    // Kept for the turn, so closing the window doesn't roll again
    const player = getTurnPlayer();
    if (player.fateSeedRoll == null) { player.fateSeedRoll = Math.floor(Math.random() * 6) + 1; SaveAllSettings(); }
    renderSeed();
}

function pickSeed(system) {
    const player = getTurnPlayer(), held = getCourtAgents(player);
    seedPick = { system: system, agents: {} };
    // No choice of agents: those it has
    const cost = getSeedPickCost(player);
    if (cost > 0 && (held.length == 1 || held.reduce((total, item) => total + item.count, 0) == cost)) { held.forEach(item => { seedPick.agents[item.card] = Math.min(item.count, cost); }); }
    renderSeed();
}

function stepSeedAgent(card, by) {
    seedPick.agents[card] = Math.max((seedPick.agents[card] || 0) + by, 0);
    renderSeed();
}

function confirmSeed() {
    const player = getTurnPlayer(), roll = player.fateSeedRoll;
    if (roll == null || seedPick == null) { return; }
    const system = seedPick.system;
    const agents = Object.entries(seedPick.agents).filter(([, count]) => count > 0).map(([card, count]) => ({ card: Number(card), count: count }));
    if (system != null) {
        if (agents.reduce((total, item) => total + item.count, 0) != getSeedPickCost(player)) { return; }
        applyFateBoardStep(player, { kind: "fate:seed", system: system, roll: roll, agents: agents });
    }
    player.fateSeedRoll = null;
    seedPick = null;
    recordFateAction(player, "seed", "build", "Seed: " + (system == null ? "rolled " + roll + ", nowhere to place Blight" : "a damaged Blight at " + getSystemName(system) + (agents.length > 0 ? ", " + getSeedAgentsText(agents) + " returned" : "")));
    closeLeaderWindow();
}
