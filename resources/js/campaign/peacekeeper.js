// Blighted Reach campaign (#299): the Peacekeeper in Act III. Broker Peace in Summits (Peace Accords),
// and its Edicts: Empire Balks at Peace (34) and Peace Dividends (35). The Ceasefire tokens, and the
// Weapon spent to battle in a cluster at Peace, are in fateboard.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const peacekeeperFate = 15;
const balksNumber = 34, dividendsNumber = 35;
const peaceSystemsNeeded = 2, dividendPower = 2;

function getPeacekeeper() {
    // Act III only, when the Ceasefires are on the map
    return campaign != null && campaign.act == 3 ? players.find(player => hasFate(player, peacekeeperFate)) || null : null;
}

function getCeasefireClusters(peace) {
    return getClustersInPlay().filter(cluster => (board.clusterTokens[cluster] || []).some(token => token.kind == "ceasefire") && isPeaceCluster(cluster) == peace);
}

function flipCeasefire(cluster, peace) {
    (board.clusterTokens[cluster] || []).forEach(token => { if (token.kind == "ceasefire") { token.side = peace ? 1 : 0; } });
}

function getPeaceControl(cluster) {
    // { playerNumber: { own, empire } }: the systems each controls there. "The First Regent controls
    // Empire-controlled systems"
    const control = {};
    getSystemIds().filter(id => getCluster(id) == cluster).forEach(id => {
        const empire = isEmpireControlled(id), who = empire ? (campaign.firstRegent != null ? Number(campaign.firstRegent) : null) : getController(id);
        if (typeof who != "number") { return; }
        control[who] = control[who] || { own: 0, empire: 0 };
        control[who][empire ? "empire" : "own"]++;
    });
    return control;
}

function getDividendCount(control) {
    return control == null ? 0 : control.own + (campaign.policy == "peace" ? control.empire : 0);
}

function getPeaceGain(cluster) {
    // What one more cluster at Peace (or one fewer, if it is) is worth to the Peacekeeper: its grand ambitions
    const others = getCeasefireClusters(true).filter(other => other != cluster).length, power = grandAmbitionPower[roundNumber] || grandAmbitionPower[4];
    return others + 1 == 2 ? power[0] : others + 1 == 5 ? power[1] - power[0] : 1;
}

function getPeaceWorth(player, cluster) {
    // Peace there, to this bot: its dividends against its best Rival's, and the Peacekeeper's grand ambitions
    const control = getPeaceControl(cluster), keeper = getPeacekeeper();
    const mine = getDividendCount(control[player.number]) * dividendPower;
    const theirs = Math.max(0, ...players.filter(other => other !== player && typeof other.number == "number").map(other => getDividendCount(control[other.number]) * dividendPower));
    return player === keeper ? getPeaceGain(cluster) + mine : mine - theirs - getPeaceGain(cluster) * 0.5;
}

// Broker Peace: "Flip a Ceasefire token from War to Peace, with the consent of players who control at
// least 2 systems in total in that cluster, including yourself. You may get the consent of Rivals by
// returning 1 Favor of theirs"

function getBrokerOptions(player) {
    // [{ cluster, mine, rivals: [{ rival, count, says: "yes" | "ask" | "no", favors }] }] where enough control could agree
    if (getPeacekeeper() == null) { return []; }
    return getCeasefireClusters(false).map(cluster => {
        const control = getPeaceControl(cluster), count = who => control[who] == null ? 0 : control[who].own + control[who].empire;
        const rivals = players.filter(rival => rival !== player && typeof rival.number == "number" && count(rival.number) > 0).map(rival => ({ rival: rival.number, count: count(rival.number),
            says: rival.isHuman ? "ask" : getPeaceWorth(rival, cluster) > 0 ? "yes" : "no", favors: (getCampaignPlayer(player).favors || {})[rival.number] || 0 }));
        return { cluster: cluster, mine: count(player.number), rivals: rivals };
    }).filter(option => option.mine + option.rivals.reduce((total, item) => total + item.count, 0) >= peaceSystemsNeeded);
}

function getBotBroker(bot, option) {
    // How a bot gets there: { agreed, favors, ask } (Rivals' numbers), or null. Those who agree first, then
    // a Favor (the Peacekeeper only), then asking a human player
    const plan = { cluster: option.cluster, agreed: [], favors: [], ask: [] };
    let total = option.mine;
    const take = (list, rivals) => rivals.sort((a, b) => b.count - a.count).forEach(item => { if (total < peaceSystemsNeeded) { plan[list].push(item.rival); total += item.count; } });
    take("agreed", option.rivals.filter(item => item.says == "yes"));
    if (bot === getPeacekeeper()) { take("favors", option.rivals.filter(item => item.says != "yes" && item.favors > 0)); }
    take("ask", option.rivals.filter(item => item.says == "ask" && !plan.favors.includes(item.rival)));
    return total >= peaceSystemsNeeded ? plan : null;
}

function applyBrokerPeace(player, cluster, favors) {
    favors.forEach(number => addFavor(player, getPlayer(number), -1));
    flipCeasefire(cluster, true);
    players.forEach(showCampaignPanel);
    SaveAllSettings();
}

function getBrokerText(player, plan) {
    const names = list => list.map(number => getPlayerTag(getPlayer(number))).join(" and ");
    const agreed = plan.agreed.concat(plan.ask);
    return getPlayerTag(player) + " <b>brokers Peace in Cluster " + plan.cluster + "</b>: flip its Ceasefire token to Peace" + (agreed.length > 0 ? ". " + names(agreed) + " agreed" : "")
        + (plan.favors.length > 0 ? ". It returns a Favor to " + names(plan.favors) + " for their consent" : "");
}

function runBotBrokers(only = null) {
    // The bots' Broker Peace, once a Summit each, best first. What needs a human player's word waits for it
    roundEvent.peace = roundEvent.peace || { lines: [], asks: [], done: [] };
    players.filter(bot => !bot.isHuman && typeof bot.number == "number" && (only == null || bot === only) && !roundEvent.peace.done.includes(bot.number)).forEach(bot => {
        roundEvent.peace.done.push(bot.number);
        getBrokerOptions(bot).filter(option => getPeaceWorth(bot, option.cluster) > 0).sort((a, b) => getPeaceWorth(bot, b.cluster) - getPeaceWorth(bot, a.cluster)).forEach(option => {
            // Again, as the one before may have used a Favor
            const now = getBrokerOptions(bot).find(other => other.cluster == option.cluster), plan = now == null ? null : getBotBroker(bot, now);
            if (plan == null) { return; }
            if (plan.ask.length > 0) { roundEvent.peace.asks.push({ bot: bot.number, ...plan }); return; }
            applyBrokerPeace(bot, plan.cluster, plan.favors);
            roundEvent.peace.lines.push(getBrokerText(bot, plan));
        });
    });
    SaveAllSettings();
    return roundEvent.peace.lines;
}

function canBotCallForPeace(bot) {
    // Reason enough for the Peacekeeper to call a Summit (endofround.js)
    return bot === getPeacekeeper() && getBrokerOptions(bot).some(option => { const plan = getBotBroker(bot, option); return plan != null && plan.ask.length == 0; });
}

function getPeaceSectionHtml(back) {
    // In a Summit's window: what the bots brokered, what they ask of human players, and a button for each human player
    if (getPeacekeeper() == null) { return ""; }
    runBotBrokers();
    const peace = roundEvent.peace;
    peace.asks = peace.asks.filter(ask => !isPeaceCluster(ask.cluster));
    const asks = peace.asks.map((ask, index) => "<div class=\"turnstep\"><div class=\"turnsteptext\">" + getPlayerTag(getPlayer(ask.bot)) + " asks " + ask.ask.map(number => getPlayerTag(getPlayer(number))).join(" and ") + " to agree to <b>Peace in Cluster " + ask.cluster + "</b>"
        + "<small>" + getPeaceWhoText(ask.cluster) + "</small></div><div class=\"d-flex gap-1\"><button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"peaceAgree" + index + "\" onclick=\"answerPeace(" + index + ", true, '" + back + "')\">Agree</button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary btn-sm\" onclick=\"answerPeace(" + index + ", false, '" + back + "')\">No</button></div></div>").join("");
    const humans = getHumanNegotiators().filter(player => getBrokerOptions(player).length > 0);
    // Choices like the Deal buttons, one for each cluster (the user, 2026-12-19, #319)
    const buttons = humans.length == 0 ? "" : "<p class=\"small mb-1 mt-2\">Flip a cluster from War to Peace, if players with 2 or more systems there agree.</p><div class=\"negobtns\">"
        + humans.map(player => getBrokerOptions(player).map((option, index) => "<button type=\"button\" class=\"btn btn-outline-secondary\"" + (index == 0 ? " id=\"brokerPeace" + player.number + "\"" : "")
            + " onclick=\"brokerPick = { player: " + player.number + ", back: '" + back + "', cluster: " + option.cluster + ", with: {} }; showBrokerPeace(" + player.number + ", '" + back + "')\">Broker Peace in Cluster " + option.cluster
            + "<small>" + (humans.length > 1 ? "Player " + player.number + " &middot; " : "") + "you control " + option.mine + "</small></button>").join("")).join("") + "</div>";
    if (peace.lines.length == 0 && asks == "" && buttons == "") { return ""; }
    return "<div class=\"turnsection\"><div class=\"turnlabel\">Peace Accords</div>" + peace.lines.map(line => getTickStep(line)).join("") + asks + buttons + "</div>";
}

function getPeaceWhoText(cluster) {
    // Who controls what there, and what Peace Dividends would give
    const control = getPeaceControl(cluster);
    return Object.keys(control).map(number => "Player " + number + " controls " + (control[number].own + control[number].empire) + (getDividendCount(control[number]) > 0 ? " (+" + getDividendCount(control[number]) * dividendPower + " Power at Peace)" : "")).join(", ");
}

function backToSummit(back) {
    if (back == "bot") { showBotSummitNegotiations(); } else { showSummit(); }
}

function answerPeace(index, agrees, back) {
    const ask = roundEvent.peace.asks.splice(index, 1)[0];
    if (agrees) {
        applyBrokerPeace(getPlayer(ask.bot), ask.cluster, ask.favors);
        roundEvent.peace.lines.push(getBrokerText(getPlayer(ask.bot), ask));
    }
    SaveAllSettings();
    backToSummit(back);
}

// A human player's Broker Peace

let brokerPick = null;

function showBrokerPeace(number, back) {
    const player = getPlayer(number), options = getBrokerOptions(player);
    if (options.length == 0) { brokerPick = null; backToSummit(back); return; }
    if (brokerPick == null || brokerPick.player != number || !options.some(option => option.cluster == brokerPick.cluster)) { brokerPick = { player: number, back: back, cluster: options[0].cluster, with: {} }; }
    const option = options.find(item => item.cluster == brokerPick.cluster);
    // Those who say yes count without asking; the others once they're ticked: a human player's word, or a Favor
    const counts = item => item.says == "yes" || brokerPick.with[item.rival] === true;
    const total = option.mine + option.rivals.filter(counts).reduce((sum, item) => sum + item.count, 0);
    const row = item => {
        const tag = getPlayerTag(getPlayer(item.rival)), note = item.count + " system" + (item.count == 1 ? "" : "s");
        const choice = (label, on) => "<button type=\"button\" class=\"btn btn-sm " + (on ? "btn-secondary" : "btn-outline-secondary") + "\" id=\"brokerWith" + item.rival + "\" onclick=\"toggleBrokerWith(" + item.rival + ")\">" + label + "</button>";
        const said = item.says == "yes" ? "<b>Agrees</b>" : item.says == "ask" ? choice("They agree", counts(item)) : item.favors > 0 ? choice("Return 1 Favor", counts(item)) : "Says no";
        return "<div class=\"turnstep\"><div class=\"turnsteptext\">" + tag + "<small>" + note + "</small></div><div>" + said + "</div></div>";
    };
    setCampaignWindow("Broker Peace", "<div class=\"turnsection\"><div class=\"turnlabel\">Peace Accords</div><p class=\"mb-2\">Flip a cluster from War to Peace, if players who control 2 or more systems there agree, you included. Returning a Rival's Favor gets their consent.</p>"
        + "<div class=\"d-flex flex-wrap gap-1 mb-2\">" + options.map(item => "<button type=\"button\" class=\"btn btn-sm " + (item.cluster == option.cluster ? "btn-secondary" : "btn-outline-secondary") + "\" id=\"brokerCluster" + item.cluster + "\" onclick=\"brokerPick.cluster = " + item.cluster + "; brokerPick.with = {}; showBrokerPeace(" + number + ", '" + back + "')\">Cluster " + item.cluster + "</button>").join("") + "</div>"
        + "<div class=\"turnstep\"><div class=\"turnsteptext\">" + getPlayerTag(player) + "<small>" + option.mine + " system" + (option.mine == 1 ? "" : "s") + "</small></div></div>" + option.rivals.map(row).join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"brokerGo\"" + (total < peaceSystemsNeeded ? " disabled" : "") + " onclick=\"confirmBrokerPeace()\">" + (total < peaceSystemsNeeded ? "Needs " + (peaceSystemsNeeded - total) + " more system" + (peaceSystemsNeeded - total == 1 ? "" : "s") : "Flip Cluster " + option.cluster + " to Peace") + "</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"brokerPick = null; backToSummit('" + back + "')\">Don't</button>", player);
}

function toggleBrokerWith(rival) {
    brokerPick.with[rival] = brokerPick.with[rival] !== true;
    showBrokerPeace(brokerPick.player, brokerPick.back);
}

function confirmBrokerPeace() {
    const { player, back, cluster } = brokerPick, option = getBrokerOptions(getPlayer(player)).find(item => item.cluster == cluster);
    const picked = option.rivals.filter(item => brokerPick.with[item.rival] === true);
    const plan = { cluster: cluster, agreed: option.rivals.filter(item => item.says == "yes").map(item => item.rival), ask: picked.filter(item => item.says == "ask").map(item => item.rival), favors: picked.filter(item => item.says == "no").map(item => item.rival) };
    applyBrokerPeace(getPlayer(player), cluster, plan.favors);
    roundEvent.peace.lines.push(getBrokerText(getPlayer(player), plan));
    brokerPick = null;
    SaveAllSettings();
    backToSummit(back);
}

// Empire Balks at Peace (34): "If the Imperial Policy is War and the Peacekeeper is an Outlaw, the First
// Regent may flip 1 Ceasefire token to War in a cluster where the Empire controls at least 2 systems"

function getBalkClusters() {
    return getCeasefireClusters(true).filter(cluster => getSystemIds().filter(id => getCluster(id) == cluster && isEmpireControlled(id)).length >= 2);
}

function getBotBalk(player) {
    // Where ending the Peace costs its Rivals more than it costs itself
    return getBalkClusters().map(cluster => ({ cluster: cluster, worth: -getPeaceWorth(player, cluster) })).filter(option => option.worth > 0).sort((a, b) => b.worth - a.worth).map(option => option.cluster)[0] || null;
}

function showEmpireBalks() {
    const name = "Empire Balks at Peace", keeper = getPeacekeeper();
    const nothing = text => showEdictSteps(balksNumber, name, "<p class=\"mb-0\">" + text + "</p>", []);
    const given = (roundEvent.edictResults || {})[balksNumber];
    if (given == null) {
        if (keeper == null || campaign.policy != "war") { nothing("The Policy isn't War: nothing happens."); return; }
        if (isRegent(keeper)) { nothing("The Peacekeeper is a Regent: nothing happens."); return; }
        const first = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
        if (first == null) { nothing("There is no First Regent: nothing happens."); return; }
        const clusters = getBalkClusters();
        if (clusters.length == 0) { nothing("The Empire doesn't control 2 systems in any cluster at Peace: nothing happens."); return; }
        if (first.isHuman) {
            showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + balksNumber + " &middot; " + name + "</div><p class=\"mb-2\">The Policy is War and " + getPlayerTag(keeper) + " is an Outlaw. " + getPlayerTag(first) + ", as First Regent, may flip 1 cluster to War where the Empire controls 2 or more systems.</p><div class=\"d-grid gap-2\">"
                + clusters.map(cluster => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"balk" + cluster + "\" onclick=\"chooseBalk(" + cluster + ")\">Cluster " + cluster + " to War<small class=\"d-block text-secondary\">" + getPeaceWhoText(cluster) + "</small></button>").join("")
                + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"balkNone\" onclick=\"chooseBalk(null)\">Leave them at Peace</button></div></div>", first, true);
            return;
        }
        chooseBalk(getBotBalk(first));
        return;
    }
    const first = getPlayer(campaign.firstRegent);
    if (given.cluster == null) { nothing(getPlayerTag(first) + ", the First Regent, leaves the clusters at Peace."); return; }
    showEdictSteps(balksNumber, name, "<p class=\"mb-0\">The Policy is War and the Peacekeeper is an Outlaw, so the First Regent may flip a cluster to War.</p>", [getStepLine("<i class=\"bi bi-arrow-repeat\"></i>", getPlayerTag(first) + " <b>flips Cluster " + given.cluster + "'s Ceasefire to War</b>")]);
}

function chooseBalk(cluster) {
    getEdictResult(balksNumber, () => { if (cluster != null) { flipCeasefire(cluster, false); } return { cluster: cluster }; });
    showEmpireBalks();
}

// Peace Dividends (35): "Players gain 2 Power for each system they control in clusters at Peace. The First
// Regent controls Empire-controlled systems, but only gains Power for them if the Imperial Policy is Peace"

function showPeaceDividends() {
    const clusters = getCeasefireClusters(true);
    const result = getEdictResult(dividendsNumber, () => players.filter(player => typeof player.number == "number" && !player.isNeutral).map(player => {
        const systems = clusters.reduce((total, cluster) => total + getDividendCount(getPeaceControl(cluster)[player.number]), 0);
        if (systems > 0) { setPlayerPower(player, player.powerValue + systems * dividendPower); }
        return { number: player.number, systems: systems };
    }));
    const gained = result.filter(item => item.systems > 0);
    showEdictSteps(dividendsNumber, "Peace Dividends", "<p class=\"mb-0\">" + (clusters.length == 0 ? "No cluster is at Peace: nothing happens." : "At Peace: cluster" + (clusters.length == 1 ? " " : "s ") + clusters.join(", ") + ". Each player gains 2 Power for each system they control there" + (campaign.policy == "peace" ? ", the First Regent for the Empire's too." : ". The Policy isn't Peace, so the Empire's give none.") + (gained.length == 0 ? " No one controls any." : "")) + "</p>",
        gained.map(item => getStepLine(getGameIcon("power"), getPlayerTag(getPlayer(item.number)) + " <b>gains " + item.systems * dividendPower + " Power</b> (" + item.systems + " system" + (item.systems == 1 ? "" : "s") + ")")));
}

// Rivals and the Peace (Act III, the user, 2026-12-17): breaking it costs 1 Weapon, so bots weigh what it
// costs the Peacekeeper and what Peace Dividends give each player, keep a Weapon for it, and battle there

// While a bot weighs it up: { number, armed } as if it had a Weapon to spend, or had none (fateboard.js)
let peaceView = null;
let peaceBusy = false;

function withPeaceView(player, armed, work) {
    const before = peaceView;
    peaceView = { number: player.number, armed: armed };
    try { return work(); } finally { peaceView = before; }
}

const peaceBreakWeights = { grand: 0.6, dividend: 0.5, closer: 0.5, early: 0.6, late: 0.4, cost: 1 };

function getPeaceBreakWorth(player, cluster) {
    // What flipping it to War is worth to this bot, in Power: what the Peacekeeper's grand ambition loses, and
    // the best Rival's dividends there less its own. More late in the chapter, with less time to broker Peace again
    const keeper = getPeacekeeper(), w = peaceBreakWeights;
    if (keeper == null || player === keeper || !isPeaceCluster(cluster)) { return 0; }
    const count = getCeasefireClusters(true).length, power = grandAmbitionPower[roundNumber] || grandAmbitionPower[4];
    const grand = count == 5 ? power[1] - power[0] : count == 2 ? power[0] : count > 1 ? w.closer : 0;
    const control = getPeaceControl(cluster), gives = number => getDividendCount(control[number]) * dividendPower;
    const theirs = Math.max(0, ...players.filter(other => other !== player && typeof other.number == "number").map(other => gives(other.number)));
    return (grand * w.grand + (theirs - gives(player.number)) * w.dividend) * (w.early + w.late * Math.min(turnNumber / 6, 1)) - w.cost;
}

function getPirateBreakWorth(player, rival, cluster) {
    // The Pirate in Act III: a Rival to rob for its Hoard, or one to drive out of its Haven (rumors.js)
    if (campaign.act != 3 || !hasFate(player, 12) || rival == null || typeof rival.number != "number") { return 0; }
    const loot = wantsLoot(player) ? getLootWorth(player, rival) * 1.5 : 0;
    const haven = isInPirateHaven(player, rival) && getCluster(campaign.rumors.haven) == cluster ? 1 : 0;
    return loot + haven;
}

function canWinAtPeace(player, rival, cluster) {
    // With a Weapon: a battle there at good odds, with the ships it has there or a fleet one Move away
    return getSystemIds().some(id => {
        if (getCluster(id) != cluster || !hasTargetsIn(id, rival) || !canBattleIn(id, player.number, rival.number)) { return false; }
        if (getShips(id, player.number).fresh > 0 && isFavourableBattle(getBattleOdds(player, rival, id))) { return true; }
        const fleet = Math.max(0, ...getMoveSources(player, id).map(from => getShips(from, player.number).fresh));
        return fleet > 0 && isFavourableBattle(getBattleOdds(player, rival, id, fleet));
    });
}

function getPeaceBreaks(player) {
    // Each Peace worth breaking that it could break soon, best first: [{ cluster, rival, worth }]
    if (peaceBusy || player == null || player.isHuman || getPeacekeeper() == null || player === getPeacekeeper() || board.clusterTokens == null) { return []; }
    peaceBusy = true;
    try {
        return withPeaceView(player, true, () => getCeasefireClusters(true).map(cluster => ({ cluster: cluster, worth: getPeaceBreakWorth(player, cluster) }))
            .flatMap(item => players.filter(rival => rival !== player && typeof rival.number == "number").map(rival => ({ ...item, rival: rival, worth: item.worth + getPirateBreakWorth(player, rival, item.cluster) })))
            .filter(item => item.worth > 0 && canWinAtPeace(player, item.rival, item.cluster))
            .sort((a, b) => b.worth - a.worth || Number(b.rival === getPeacekeeper()) - Number(a.rival === getPeacekeeper())));
    } finally { peaceBusy = false; }
}

function getPeaceBreakText(item) { return "to break the Peace in Cluster " + item.cluster; }

registerCampaignHook("battleReason", (player, rival) => {
    // Reason enough to battle this Rival (boardbot.js getUsefulRivalBattle)
    if (getPeacekeeper() == null || getSpendable(player, "weapons") == 0) { return undefined; }
    const found = getPeaceBreaks(player).find(item => item.rival === rival);
    return found != null ? getPeaceBreakText(found) : undefined;
});

registerCampaignHook("battleSiteBonus", (player, rival, id) => {
    // Which system: the Peace worth breaking first, and last of all one it gains from (boardbot.js getBattleSystem)
    const cluster = getCluster(id);
    if (getPeacekeeper() == null || board.clusterTokens == null || !isPeaceCluster(cluster)) { return undefined; }
    return Math.max(-3, Math.min(getPeaceBreakWorth(player, cluster), 3));
});

function getPeaceTargetBonus(player, rival) {
    // Who to battle (empire.js battleTargetBonus)
    if (getPeacekeeper() == null || getSpendable(player, "weapons") == 0) { return 0; }
    const found = getPeaceBreaks(player).find(item => item.rival === rival);
    return found != null ? Math.min(found.worth, 3) : 0;
}

registerCampaignHook("resourceNeed", (player, resource, need) => {
    // A Weapon to break the Peace with, while it has none
    if (resource != "weapons" || player.isHuman || getPeacekeeper() == null || need >= 1 || getSpendable(player, "weapons") > 0) { return undefined; }
    return getPeaceBreaks(player).length > 0 ? 1 : undefined;
});

function wantsPeaceWeapon(player) {
    // A bot with no Weapon to spend, and a Peace worth breaking with one
    return !player.isHuman && getPeacekeeper() != null && getSpendable(player, "weapons") == 0 && getPeaceBreaks(player).length > 0;
}

registerCampaignHook("taxWanted", (player, resource) => {
    // With its slots full: worth a resource it needs less, as its only way to break a Peace worth breaking (turnplan.js)
    return resource == "weapons" && wantsPeaceWeapon(player) ? true : undefined;
});

registerCampaignHook("keepsResource", (player, resource) => {
    // Its last Weapon, while a Peace is worth breaking
    if (resource != "weapons" || player.isHuman || getPeacekeeper() == null || getSpendable(player, "weapons") != 1) { return undefined; }
    return getPeaceBreaks(player).length > 0 ? true : undefined;
});

registerCampaignHook("needsWeaponToBattle", player => {
    // Its only Weapon spent in the prelude, so its card can Battle, leaves none to battle at Peace (prelude.js)
    if (getPeacekeeper() == null || board.clusterTokens == null || getSpendable(player, "weapons") != 1) { return undefined; }
    return withPeaceView(player, false, () => players.some(other => other !== player && hasFavourableBattle(player, other))) ? undefined : true;
});

registerCampaignHook("planSteer", (player, action) => {
    // A Fate with its own steer for this action adds this itself (steering.js)
    // And cutting down a Hegemon's Banners (hegemon.js)
    const extra = getPeacePlan(player, action), banner = getBannerPlan(player, action);
    if (extra == null && banner == null) { return undefined; }
    return { add: (extra != null ? extra.add : 0) + (banner != null ? banner.add : 0), reason: extra != null ? extra.reason : banner.reason, tag: "", plan: true };
});

function getPeacePlan(player, action) {
    // { add, reason }: battling to break a Peace, or Taxing for the Weapon it takes. null for neither
    if (getPeacekeeper() == null || player.isHuman || !["battle", "tax"].includes(action)) { return null; }
    const armed = getSpendable(player, "weapons") > 0;
    if (action == "battle" ? !armed : armed) { return null; }
    const found = getPeaceBreaks(player)[0];
    if (found == null) { return null; }
    if (action == "battle") { return { add: Math.min(0.25 + found.worth * 0.15, 1), reason: getPeaceBreakText(found) }; }
    return getCitiesToTax(player)[0] == "weapons" ? { add: 0.5, reason: "a Weapon, " + getPeaceBreakText(found) } : null;
}

// What Peace Dividends are worth when the Edicts are resolved, and to the First Regent's Policy (endofround.js)

function getDividendTotal(player, policy = campaign.policy) {
    return getCeasefireClusters(true).reduce((total, cluster) => {
        const control = getPeaceControl(cluster)[player.number];
        return total + (control == null ? 0 : control.own + (policy == "peace" ? control.empire : 0));
    }, 0) * dividendPower;
}

function getDividendFactors(player) {
    // [{ value, text }] for choosing Crises or Edicts
    if (getPeacekeeper() == null) { return []; }
    const mine = getDividendTotal(player);
    return (mine > 0 ? [{ value: mine, text: "Peace Dividends would give it " + mine + " Power" }] : [])
        .concat(players.filter(other => other !== player && typeof other.number == "number" && getDividendTotal(other) > 0)
            .map(other => ({ value: -getDividendTotal(other) * getRivalWeight(player, other), text: "Peace Dividends would give Player " + other.number + " " + getDividendTotal(other) + " Power" })));
}

function getDividendPolicy(firstRegent, policy) {
    // { value, note } of a Policy to the First Regent, for its dividends and Empire Balks at Peace. null for neither
    const keeper = getPeacekeeper();
    if (keeper == null) { return null; }
    if (policy == "peace") {
        const more = getDividendTotal(firstRegent, "peace") - getDividendTotal(firstRegent, "war");
        return more > 0 ? { value: more, note: "Peace Dividends count the Empire's systems for it, " + more + " more Power" } : null;
    }
    if (policy != "war" || firstRegent === keeper || isRegent(keeper)) { return null; }
    const worth = Math.max(0, ...getBalkClusters().map(cluster => getPeaceBreakWorth(firstRegent, cluster)));
    return worth > 0 ? { value: worth, note: "Empire Balks at Peace lets it end a Peace" } : null;
}

// The Battle window: what a battle at Peace costs (the mock-up, 2026-12-17)

function getPeaceBattleNote() {
    if (getPeacekeeper() == null || board.clusterTokens == null || battle.attacker == null || battle.defender == null || battle.defender.campaignDefender == "blight") { return ""; }
    const note = (title, text) => "<div class=\"slotadvice w-100 text-start mt-1\"><b>" + title + "</b><div class=\"small\">" + text + "</div></div>";
    const attacker = battle.attacker, cluster = battle.boardSystem != null ? getCluster(battle.boardSystem) : null;
    const has = getSpendable(attacker, "weapons"), who = attacker.isHuman ? "You" : "Player " + attacker.number;
    if (cluster != null && isPeaceCluster(cluster) && has > 0) {
        return note("Cluster " + cluster + " is at Peace", "This battle costs " + who.replace("You", "you") + " <b>1 Weapon</b> (" + (attacker.isHuman ? "you have " : "it has ") + has + ") and flips the cluster to War. The app does both when you apply the results.");
    }
    // Nowhere, or only some places: the clusters a Weapon would open
    const closed = has > 0 ? [] : [...new Set(withPeaceView(attacker, true, () => getBattlePlacesFor(attacker, battle.defender)).map(getCluster).filter(isPeaceCluster))];
    if (closed.length == 0) { return ""; }
    return note("Cluster" + (closed.length == 1 ? " " : "s ") + closed.join(" and ") + (closed.length == 1 ? " is" : " are") + " at Peace", who + (attacker.isHuman ? " need" : " needs") + " <b>1 Weapon</b> to battle there, and " + (attacker.isHuman ? "have" : "has") + " none to spend.");
}

function getPeaceTurnNote(player) {
    // A human player's turn window: where a Weapon would let them battle (boardhuman.js). "" with one, or nowhere
    if (getPeacekeeper() == null || board.clusterTokens == null || getSpendable(player, "weapons") > 0) { return ""; }
    const closed = [...new Set(withPeaceView(player, true, () => getHumanBattlePlaces(player).map(place => place.system)).map(getCluster).filter(isPeaceCluster))];
    return closed.length == 0 ? "" : "Cluster" + (closed.length == 1 ? " " : "s ") + closed.join(" and ") + (closed.length == 1 ? " is" : " are") + " at Peace: you need 1 Weapon to battle there";
}
