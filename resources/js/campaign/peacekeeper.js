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
    const buttons = humans.map(player => "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-2 text-start summitaction\" id=\"brokerPeace" + player.number + "\" onclick=\"showBrokerPeace(" + player.number + ", '" + back + "')\"><b>Broker Peace</b>" + (humans.length > 1 ? " (Player " + player.number + ")" : "")
        + "<small>Flip a cluster to Peace, if players with 2 or more systems there agree</small></button>").join("");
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
