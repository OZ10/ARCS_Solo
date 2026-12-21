// Blighted Reach campaign (#85), Phase 2: bots in the Empire (rulebook p.10-15, p.19). Regents
// follow the Empire's laws: Imperial ships move with their own ships (1 for each), attack with them,
// and protect Regents from each other (the Truce Law). Outlaws can battle Regents freely and attack
// the Empire. The Empire, the Free States and the Blight can each defend in a battle. Bots value
// the Imperial Council and give their reasons at the end of a chapter.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// How much a Regent bot would rather battle an Outlaw than a Rival Regent (rules.js battleTargetWeights)
const empireTargetWeights = { outlaw: 2.5, rivalRegent: -1 };
// What the Imperial Council is worth to a bot in the Court (rules.js marketValues)
// perTrustChased, edictsSpared: what becoming First Regent gains it now (getFirstRegentGain, #259)
// summitToLeave, summitFavors: calling the Summit itself (getSummitWant, #259)
const councilValues = { becomeFirstRegent: 1.5, alreadyFirstRegent: 0.5, stewardBecomes: { 1: 1, 2: 2, 3: 1.5 }, stewardStays: { 1: 0.5, 2: 2, 3: 1.5 }, perStolen: 0.75, perTrustChased: 0.5, edictsSpared: 0.75, summitToLeave: 1, summitFavors: 0.5 };

function isRegent(player) {
    return campaign != null && campaign.players[player.number] != null && campaign.players[player.number].title == "regent";
}

function getTitleWord(player) {
    return isRegent(player) ? "Regent" : "Outlaw";
}

function getTrustTotal() {
    return trustResources.reduce((total, resource) => total + campaign.trust[resource], 0);
}

// Choosing who to battle

registerCampaignHook("battleTargetBonus", (player, rival) => {
    // What its Fate steers it towards, such as the Pirate after Rivals holding resources (steering.js)
    // and whom its character picks on, such as the Founder on Regents (personality.js, #299)
    // and, with a Weapon, who it can break a Peace against (peacekeeper.js), and whose Banners it can cut down (hegemon.js)
    const steer = getSteerTargetBonus(player, rival) + getCharacterTargetBonus(player, rival) + getPeaceTargetBonus(player, rival) + getBannerTargetBonus(player, rival);
    if (!isRegent(player)) { return steer; }
    // The Admiral wants Trophies from battles alongside Imperial ships: Outlaws all the more (fatebots.js)
    return steer + (isRegent(rival) ? empireTargetWeights.rivalRegent : empireTargetWeights.outlaw + (hasFate(player, 7) ? 1 : 0));
});

registerCampaignHook("battleTargetWhere", (player, rival) => {
    if (isRegent(player) && isRegent(rival)) { return " Only where there are no Imperial ships: Regents can't harm each other there."; }
    if (isRegent(player)) { return " Imperial ships there can join its attack."; }
    if (isRegent(rival)) { return " Imperial ships there defend with them."; }
    return "";
});

// The Truce Law (#165): a Regent can attack a Rival Regent only where there are no Imperial ships
const truceQuestionNote = " <b>A Rival Regent only where there are no Imperial ships</b> (the Truce Law).";

function hasRivalRegent(player) {
    return isRegent(player) && players.some(other => other !== player && isRegent(other));
}

registerCampaignHook("questionNote", (player, action) => {
    if (!isRegent(player)) { return ""; }
    const truce = hasRivalRegent(player) ? truceQuestionNote : "";
    if (action == "reachBattle") { return " Imperial ships in a system with my ships can come along, 1 for each of my ships." + truce; }
    if (action == "battle" || action == "reachRaid") { return truce; }
    if (action == "tax" || action == "reachTax") { return " Not a Rival Regent's city in a system with Imperial ships."; }
    return "";
});

// The bot's turn window: the Empire's laws for its plan

registerCampaignHook("turnSections", (player, plan) => {
    const actions = plan.map(step => step.action);
    const rows = [];
    const regents = players.filter(isRegent);
    const outlaws = players.filter(other => !isRegent(other));
    const otherOutlaws = outlaws.filter(other => other !== player);
    const status = "Player " + player.number + " is " + (isRegent(player) ? "a <b>Regent</b>" : "an <b>Outlaw</b>") + "."
        + (otherOutlaws.length > 0 ? " " + otherOutlaws.map(other => "Player " + other.number).join(" and ") + (otherOutlaws.length == 1 ? " is an <b>Outlaw</b>." : " are <b>Outlaws</b>.") : "")
        + (campaign.firstRegent != null ? " Player " + campaign.firstRegent + " is First Regent." : " There's no First Regent.");
    if (isRegent(player)) {
        if (actions.includes("move")) { rows.push("<b>Move:</b> it can take 1 Imperial ship along for each of its own ships moving with it, from a system where it has pieces."); }
        if (actions.includes("battle")) { rows.push("<b>Battle:</b> it may add the Imperial ships in the system as attackers. It can't harm Imperial ships, or a Rival Regent where there are Imperial ships."); }
        if (actions.includes("tax")) { rows.push("<b>Tax:</b> not a Rival Regent's city where there are Imperial ships. Free cities it controls can be taxed (no Captives)."); }
        if (actions.some(action => ["move", "battle", "repair", "build", "tax"].includes(action))) { rows.push("It needs its own (Loyal) pieces in a system to use the Imperial ships there."); }
    } else {
        if (actions.includes("battle")) { rows.push("<b>Battle:</b> as an Outlaw it can battle Regents and the Empire. Imperial ships defend with a Regent."); }
        if (actions.includes("tax")) { rows.push("<b>Tax:</b> Free cities it controls can be taxed (no Captives)."); }
        if (actions.includes("move")) { rows.push("<b>Move:</b> a Catapult ends in a gate the Empire or a Regent controls."); }
    }
    if (getSponsorNote() != null) { rows.push(getSponsorNote()); }
    // Its Fate first (fatebots.js), then the Empire
    // Collapsed, its title and the First Regent in the header (#242)
    const chips = [getTitleWord(player), campaign.firstRegent != null ? "First Regent: Player " + campaign.firstRegent : "No First Regent"];
    return getFateTurnSection(player) + getCollapsibleTurnSection("empire", "The Empire", chips, "<div class=\"small\">" + status + "</div>"
        + (rows.length > 0 ? "<div class=\"empirenote\">" + rows.join("<br>") + "</div>" : ""));
});

// The Court: the Imperial Council

registerCampaignHook("marketValue", (player, entry) => {
    // Other cards: what its Fate makes them worth (fatebots.js)
    if (entry.number != councilNumber) { return getFateMarketBonus(player, entry); }
    // The Steward wants to be First Regent all the more (fatebots.js). And whoever secures it calls the
    // Summit (the guide: "make your own luck"), to leave the Empire or call in Favors (getSummitWant)
    const summit = getSummitWant(player).value;
    // Its objective in Act II and a grand ambition in Act III need it to stay First Regent, so it keeps the Council
    // from the Rivals too
    const steward = hasFate(player, 1);
    if (isRegent(player)) { return (isFirstRegent(player) ? Math.max(steward ? councilValues.stewardStays[campaign.act] : councilValues.alreadyFirstRegent, getCouncilThreat(player, entry) != null ? councilValues.becomeFirstRegent : 0) : councilValues.becomeFirstRegent + (steward ? councilValues.stewardBecomes[campaign.act] : 0) + getFirstRegentGain(player).value) + summit; }
    return Math.min(getTrustTotal(), getEmptySlots(player)) * councilValues.perStolen + summit;
});

function getCouncilThreat(player, entry) {
    // The Rival Regent with the most agents on the Council, who'd take First Regent from this player, or null.
    // An Outlaw who secures it can't (they steal from the Trust instead)
    return players.filter(other => other !== player && isRegent(other) && getMarketAgents(entry, other) > 0)
        .sort((a, b) => getMarketAgents(entry, b) - getMarketAgents(entry, a))[0] || null;
}

function getSummitWant(player) {
    // What calling a Summit is worth to it now (the guide, #259): a Regent that would rather be an
    // Outlaw can leave the Empire there; Favors it holds can be called in. { value, reasons }
    const reasons = [];
    let value = 0;
    // Wanting to leave: its Fate wants it to be an Outlaw, or a Rival's Fate runs the Empire (the same
    // signals the Summit weighs, endofround.js; not getLeaveEmpireCase itself, which is for the
    // chapter's end)
    const empireRival = players.some(other => other !== player && typeof getFateTitleWant == "function" && getFateTitleWant(other) == "regent" && isRegent(other));
    const wantsOut = typeof getFateTitleWant == "function" && getFateTitleWant(player) != "regent" && (getFateTitleWant(player) == "outlaw" || empireRival);
    if (isRegent(player) && !isFirstRegent(player) && wantsOut) {
        value += councilValues.summitToLeave; reasons.push("it would call a Summit to leave the Empire");
    }
    const favors = Object.values(getCampaignPlayer(player).favors || {}).reduce((total, count) => total + count, 0);
    if (favors >= 2) { value += councilValues.summitFavors; reasons.push("it would call a Summit to call in the " + favors + " Favors it holds"); }
    return { value: value, reasons: reasons };
}

function getFirstRegentGain(player) {
    // What becoming First Regent is worth to a Regent now (the guide, #259): the Imperial Trust counts
    // for its ambitions, so each resource there it's chasing; and the Edicts stop taking what it's
    // chasing from it. { value, reasons }
    const chased = trustResources.filter(resource => (campaign.trust[resource] || 0) > 0 && getResourceNeed(player, resource) == 2);
    const trust = chased.reduce((total, resource) => total + campaign.trust[resource], 0);
    // Only a policy that spares the First Regent (War: from each Rival Regent); Peace and Escalation take from it too
    const policy = typeof policyDemands != "undefined" ? policyDemands[campaign.policy] : null;
    const demands = policy != null && !policy.fromSelf ? policy.resources : [];
    const taxed = demands.filter(resource => preludeResources.includes(resource) && player[resource + "Value"] > 0 && getResourceNeed(player, resource) == 2);
    const reasons = (trust > 0 ? ["the Imperial Trust's " + chased.map(resource => preludeResourceNames[resource]).join(" and ") + " would count for an ambition it's chasing"] : [])
        .concat(taxed.length > 0 ? ["the Edicts would stop taking its " + taxed.map(resource => preludeResourceNames[resource]).join(" and ")] : []);
    return { value: Math.min(trust, 3) * councilValues.perTrustChased + (taxed.length > 0 ? councilValues.edictsSpared : 0), reasons: reasons };
}

registerCampaignHook("marketReason", (player, entry) => {
    if (entry.number != councilNumber) { return undefined; }
    const summit = getSummitWant(player).reasons;
    const also = summit.length > 0 ? "; " + summit.join(", and ") : "";
    if (isRegent(player)) {
        const threat = isFirstRegent(player) ? getCouncilThreat(player, entry) : null;
        if (threat != null) { return "Player " + threat.number + " could take First Regent from it there" + also; }
        if (isFirstRegent(player)) { return (hasFate(player, 1) && campaign.act > 1 ? "it would stay First Regent, for its Fate, and choose Crises or Edicts" : "it would choose Crises or Edicts") + also; }
        const gain = getFirstRegentGain(player).reasons;
        return "it would become First Regent and choose the Edicts" + (gain.length > 0 ? ": " + gain.join(", and ") : "") + also;
    }
    return (getTrustTotal() > 0 && getEmptySlots(player) > 0 ? "it would steal from the Imperial Trust" : "it would choose Crises or Edicts") + also;
});

// Battles: the Empire, the Free States and the Blight as defenders

const campaignDefenderKinds = {
    empire: "The Empire",
    free: "Free States",
    blight: "The Blight"
};

function makeCampaignDefender(kind) {
    // Stands in for a player in the Battle window. It holds nothing; the Free States have buildings
    const defender = { number: kind, label: campaignDefenderKinds[kind], colour: kind, campaignDefender: kind, isHuman: false,
        guildCards: [], unionDraws: [], shipsBoardValue: 0, starportsValue: kind == "free" ? 1 : 0, startingCity: null, powerValue: 0, outraged: [] };
    playerCounters.forEach(counter => { if (defender[counter + "Value"] == null) { defender[counter + "Value"] = 0; } });
    return defender;
}

registerCampaignHook("battleDefenders", defenders => {
    const attacker = battle.attacker;
    // Regents can't harm Imperial ships, so only an Outlaw can choose the Empire (rulebook p.11)
    const kinds = Object.keys(campaignDefenderKinds).filter(kind => (kind != "empire" || !isRegent(attacker)) && !(kind == "free" && cannotBattleFree(attacker)));
    // A bot's target may be one of these (targets.js): it starts chosen, with its reason
    const target = !attacker.isHuman ? getBattleTarget(attacker) : null;
    kinds.forEach(kind => {
        const input = document.createElement("input");
        input.type = "radio";
        input.classList.add("btn-check");
        input.name = "battleDefender";
        input.id = "battleDefender_" + kind;
        const defender = () => (target != null && target.kind == kind) ? target.player : makeCampaignDefender(kind);
        // The Free States defend with buildings only
        const freeCounts = () => { if (kind == "free") { battle.fresh = 0; battle.damaged = 0; battle.freshBuildings = Math.max(battle.freshBuildings + battle.damagedBuildings, 1) - battle.damagedBuildings; } };
        // Where they are, from the board, as for a Rival: the counts, the Where buttons, and the board after (#254)
        input.onchange = () => { battle.defender = defender(); battle.start = null; battle.ships = Math.max(battle.ships, 1); resetBattleRaid(); prefillBattleFromBoard(); freeCounts(); updateBattleCounts(); };
        if (target != null && target.kind == kind) {
            input.checked = true;
            battle.defender = defender();
            freeCounts();
            resetBattleRaid();
        }
        const label = document.createElement("label");
        label.classList.add("btn", "btn-sm", "playerchoice", "playerchoice" + kind);
        label.htmlFor = input.id;
        label.innerHTML = campaignDefenderKinds[kind];
        defenders.append(input, label);
    });
    let note = document.getElementById("battleCampaignNote");
    if (note == null) {
        note = document.createElement("div");
        note.id = "battleCampaignNote";
        note.classList.add("defnote");
        defenders.after(note);
    }
    if (!defenders.dataset.campaignNote) {
        defenders.addEventListener("change", showBattleCampaignNote);
        defenders.dataset.campaignNote = "1";
    }
    showBattleCampaignNote();
});

registerCampaignHook("modeChanged", () => {
    // A base game has no Empire note in the Battle window
    if (!campaignMode) {
        const note = document.getElementById("battleCampaignNote");
        if (note != null) { note.remove(); }
    }
});

function showBattleCampaignNote() {
    const note = document.getElementById("battleCampaignNote");
    if (note == null || !campaignMode || campaign == null) { return; }
    const { attacker, defender } = battle;
    const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    let lines = [];
    if (defender.campaignDefender == "empire") {
        lines.push("<b>The Empire:</b> only the Imperial ships in the system defend. Enter them as the defender's ships. "
            + (firstRegent != null ? "The First Regent (Player " + firstRegent.number + ") takes any of Player " + attacker.number + "'s ships destroyed as Trophies." : "With no First Regent, any of Player " + attacker.number + "'s ships destroyed go back to it."));
    } else if (defender.campaignDefender == "free") {
        lines.push("<b>The Free States:</b> all the Free buildings in the system defend. Enter them as the defender's buildings. A raid takes exactly 1 resource of the planet's type. Destroying a Free city Provokes Outrage.");
    } else if (defender.campaignDefender == "blight") {
        lines.push("<b>The Blight:</b> all the Blight in the system defends. Enter it as the defender's ships, fresh and damaged. " + (hasBlightHunters(attacker) ? "<b>Blight Hunters: 1 hit damages or destroys Blight</b>, instead of 2." : "It's Tough: 2 hits damage or destroy it, and 1 hit does nothing.") + " Only hits count against it (not building hits), and it doesn't intercept. Blight destroyed becomes a Trophy.");
    } else if (defender.campaignDefender == null) {
        if (isRegent(attacker) && isRegent(defender)) { lines.push("<b>Truce Law:</b> Regents can't battle each other in a system with Imperial ships."); }
        // The purple Imperial boxes count them (battle.js, #238)
        if (isRegent(defender)) { lines.push("Player " + defender.number + " is a Regent: the Imperial ships in the battle system defend with them."); }
    }
    if (isRegent(attacker) && defender.campaignDefender != "empire") { lines.push("Player " + attacker.number + " is a Regent: it may add the Imperial ships in the battle system to its attacking ships" + (attacker.isHuman ? "." : ", and does.")); }
    note.innerHTML = tagPlayerNames(lines.join(" "));
    note.classList.toggle("d-none", lines.length == 0);
}

registerCampaignHook("defenderPieces", defender => defender == null ? undefined : ({ blight: "Blight", empire: "Imperial ships" }[defender.campaignDefender]));

registerCampaignHook("battleTargets", () => {
    // Tough: a fresh Blight needs 4 hits to destroy, a damaged one 2, like 2 ships each. It doesn't intercept
    if (battle.defender.campaignDefender != "blight") { return undefined; }
    // Blight Hunters: 1 hit each time, so like ordinary ships
    const tough = hasBlightHunters(battle.attacker) ? 1 : 2;
    return { fresh: battle.fresh * tough, damaged: battle.damaged * tough, limits: { interceptHits: 0 } };
});

function getFreeRaidTypes(system) {
    if (system == null) { return []; }
    return isPlanet(system) ? [getPlanetResource(system)] : getGateCityTypes(system);
}

function applyFreeRaid(attacker) {
    // The resource raided from the Free States goes on its panel (#309). What happened, or null
    const list = document.getElementById("battleStolenItems");
    const taken = getRaidTakenItems().map(item => item.id).concat(list != null ? [...list.querySelectorAll("input:checked")].map(input => input.value) : []).filter(id => id.startsWith("free"));
    if (taken.length == 0) { return null; }
    const resource = taken[0].split(":")[1];
    if (resource == null) { return "Add the resource it stole on its panel"; }
    const name = preludeResourceNames[resource];
    if (getResourceSupply(resource) == 0) { return "It stole nothing: there's no " + name + " left in the supply"; }
    runCampaignHook("storeStolen", attacker, resource, 1);
    adjustCounter(attacker, resource, 1);
    const returned = returnOverCapacity(attacker);
    return "Stole 1 " + name + " from the Free States (take it from the supply)" + (returned != null ? ". " + returned : "");
}

registerCampaignHook("raidWants", (attacker, defender) => {
    if (defender.campaignDefender == null) { return undefined; }
    // The Free States: exactly 1 resource of the planet's type, for 1 key (rulebook p.15)
    // The board knows which (#309); a gate city counts as each of its types
    if (defender.campaignDefender != "free") { return []; }
    const types = getFreeRaidTypes(battle.boardSystem);
    if (types.length == 0) { return [{ id: "free", name: "1 resource of the planet's type", note: "1 key", keys: 1, need: 1 }]; }
    const wants = types.map(resource => ({ id: "free:" + resource, name: preludeResourceNames[resource], icon: resource, note: "the planet's type, 1 key", keys: 1, need: Math.max(getResourceNeed(attacker, resource), 1) })).sort((a, b) => b.need - a.need);
    return attacker.isHuman ? wants : wants.slice(0, 1);
});

// The Blight's 24 tokens (campaign rulebook p.4). "If you must place Blight but the supply is empty,
// take it from the player who has the most Blight Trophies" (p.11)
const blightTokenCount = 24;

function getBlightTrophies(player) {
    // The Blight among its Trophies: never more than the Trophies it has
    return Math.min(getCampaignPlayer(player).blightTrophies || 0, player.trophiesValue || 0);
}

function noteBlightTrophies(player, count) {
    if (count > 0 && getCampaignPlayer(player) != null) { getCampaignPlayer(player).blightTrophies = (getCampaignPlayer(player).blightTrophies || 0) + count; }
}

function returnBlightTrophies(kept = {}) {
    // Warlord scored, or the Intermission: back to the supply, less any kept (Vow of Survival)
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        if (state != null && state.blightTrophies != null) { state.blightTrophies = Math.min(state.blightTrophies, kept[player.number] || 0); }
    });
}

function getBlightSupply() {
    const onMap = getSystemIds().reduce((total, id) => total + getBlight(id).fresh + getBlight(id).damaged, 0);
    const held = players.filter(player => getCampaignPlayer(player) != null).reduce((total, player) => total + getBlightTrophies(player), 0);
    return Math.max(blightTokenCount - onMap - held, 0);
}

function getBlightGiver() {
    // Who gives up a Trophy when the supply is empty: the most Blight Trophies, in turn order on a tie
    return players.filter(player => getCampaignPlayer(player) != null && getBlightTrophies(player) > 0)
        .sort((a, b) => getBlightTrophies(b) - getBlightTrophies(a) || getTurnOrderPosition(a) - getTurnOrderPosition(b))[0] || null;
}

function canPlaceBlight() {
    return getBlightSupply() > 0 || getBlightGiver() != null;
}

function placeDamagedBlight(id, givers = null) {
    // 1 damaged Blight in a system. False if there's none anywhere to place. givers: filled with the
    // numbers of the players who gave up a Trophy, otherwise it's said here
    if (getBlightSupply() == 0) {
        const giver = getBlightGiver();
        if (giver == null) { return false; }
        getCampaignPlayer(giver).blightTrophies = getBlightTrophies(giver) - 1;
        adjustCounter(giver, "trophies", -1);
        if (givers != null) { givers.push(giver.number); } else { showMessageToast("The Blight", getBlightGiversText([giver.number])); }
    }
    const blight = getBlight(id);
    setBlight(id, blight.fresh, blight.damaged + 1);
    return true;
}

function getBlightGiversText(givers) {
    // "The Blight supply is empty: 2 taken from Player 1's Trophies"
    return "The Blight supply is empty: " + [...new Set(givers)].map(number => givers.filter(item => item == number).length + " taken from Player " + number + "'s Trophies").join(", ") + ".";
}

registerCampaignHook("applyBattle", losses => {
    const { attacker, defender } = battle;
    if (defender.campaignDefender == null) { return undefined; }
    const lines = [];
    adjustCounter(attacker, "shipsBoard", -losses.attackerShips);
    if (defender.campaignDefender == "empire") {
        adjustCounter(attacker, "trophies", losses.defenderShips);
        noteImperialTrophies(losses.defenderShips);
        if (losses.defenderShips > 0) { lines.push(losses.defenderShips + " Imperial ship" + (losses.defenderShips == 1 ? "" : "s") + " destroyed, " + (hasOathOfPeace(attacker) ? "returned (Oath of Peace)" : "taken as Trophies")); }
        const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
        if (losses.attackerShips > 0) {
            if (firstRegent != null && firstRegent !== attacker) { adjustCounter(firstRegent, "trophies", losses.attackerShips); lines.push(hasOathOfPeace(firstRegent) ? losses.attackerShips + " of its ships destroyed, returned (Player " + firstRegent.number + "'s Oath of Peace)" : "Player " + firstRegent.number + " (First Regent) takes " + losses.attackerShips + " of its ships as Trophies"); }
            else { lines.push(losses.attackerShips + " of its ships destroyed, back to its supply"); }
        }
    } else if (defender.campaignDefender == "free") {
        adjustCounter(attacker, "trophies", losses.defenderBuildings);
        // A Free city destroyed Provokes Outrage of its type: the board does it (boardbot.js
        // applyBattleToBoard), damaged buildings going first, as here
        const system = battle.boardSystem;
        const going = system != null ? getFreeBuildingsInOrder(system).slice(0, losses.defenderBuildings) : [];
        const outrage = going.some(building => building.kind == "city") && isPlanet(system) ? " Destroying the Free city Provokes " + preludeResourceNames[getPlanetResource(system)] + " Outrage." : "";
        if (losses.defenderBuildings > 0) { lines.push(losses.defenderBuildings + " Free building" + (losses.defenderBuildings == 1 ? "" : "s") + " destroyed, " + (hasOathOfPeace(attacker) ? "returned (Oath of Peace)." : "taken as Trophies.") + outrage); }
        if (losses.attackerShips > 0) { lines.push(losses.attackerShips + " of its ships destroyed"); }
        const raided = applyFreeRaid(attacker);
        if (raided != null) { lines.push(raided); }
    } else {
        adjustCounter(attacker, "trophies", losses.defenderShips);
        noteBlightTrophies(attacker, losses.defenderShips);
        if (losses.defenderShips > 0) { lines.push(losses.defenderShips + " Blight destroyed, taken as Trophies"); }
        if (losses.attackerShips > 0) { lines.push(losses.attackerShips + " of its ships destroyed"); }
    }
    // Imperial ships that joined its attack (#265)
    if (defender.campaignDefender != "empire" && (losses.attackerImperial || 0) > 0) { lines.push(losses.attackerImperial + " Imperial ship" + (losses.attackerImperial == 1 ? "" : "s") + " attacking with it destroyed"); }
    showMessageToast("Player " + attacker.number + " attacked " + defender.label, lines.length > 0 ? lines.join("<br>") : "Nothing was destroyed.");
    // Objectives can advance for the Trophies taken (fatebots.js)
    runCampaignHook("afterBattle", losses);
    return true;
});
