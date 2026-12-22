// Blighted Reach campaign (#85), Act III "C" Fates (#292, mock-ups M6-M9): the Survivalist's Captive
// Release (Edict 85), the Judge's Judge Sets Agenda (Edict 15), Judge's Chosen and The Arbiter, and the
// Naturalist's Blight Society in the Blight Crises. Also whose agents each player holds as Captives,
// which these need (agent colours are public on the table).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Whose agents a player holds as Captives: { owner number: count }, kept no larger than its Captives

function getCaptiveOwners(holder) {
    if (campaign == null || campaign.players[holder.number] == null) { return {}; }
    const state = campaign.players[holder.number];
    const owners = state.captiveOwners || {};
    // Captives returned by other means (Tyrant scored, Execute...): take the extra off the largest
    let extra = Object.values(owners).reduce((total, count) => total + count, 0) - (holder.captivesValue || 0);
    while (extra > 0) {
        const largest = Object.keys(owners).sort((a, b) => owners[b] - owners[a])[0];
        if (largest == null) { break; }
        owners[largest]--;
        if (owners[largest] <= 0) { delete owners[largest]; }
        extra--;
    }
    state.captiveOwners = owners;
    return owners;
}

function addCaptiveOwners(holder, byRival) {
    if (campaign == null || campaign.players[holder.number] == null) { return; }
    const state = campaign.players[holder.number];
    state.captiveOwners = state.captiveOwners || {};
    Object.entries(byRival).forEach(([owner, count]) => { if (count > 0) { state.captiveOwners[owner] = (state.captiveOwners[owner] || 0) + count; } });
}

function returnCaptivesTo(holder, owner, count) {
    // Captives back to their owner's supply: off the holder's panel and the owner's count of agents held
    const owners = getCaptiveOwners(holder);
    const returned = Math.min(count, owners[owner.number] || 0, holder.captivesValue || 0);
    if (returned <= 0) { return 0; }
    owners[owner.number] -= returned;
    if (owners[owner.number] <= 0) { delete owners[owner.number]; }
    setPlayerResource(holder, "captives", holder.captivesValue - returned);
    owner.agentsCaptive = Math.max((owner.agentsCaptive || 0) - returned, 0);
    return returned;
}

registerCampaignHook("agentsCaptured", (player, byRival) => {
    addCaptiveOwners(player, byRival);
    return undefined;
});

// Building Bunkers: capture 1 agent from a Rival's supply

function getBunkerRivals(player) {
    // Rivals with an agent in their supply (or the app can't tell)
    return players.filter(other => other !== player && getAgentsLeft(other) !== 0);
}

function pickBunkerRival(player) {
    // A bot takes it from the Rival with the least Power: Captive Release can't touch those Captives
    const rivals = getBunkerRivals(player);
    return rivals.length == 0 ? null : rivals.slice().sort((a, b) => a.powerValue - b.powerValue)[0].number;
}

const bunkerTokens = 9;

function canBuildBunker(player) {
    // An agent in its supply to scrap, and a Bunker token left
    return getAgentsLeft(player) !== 0 && player.agentsOut !== true && getBunkerCount(player.number) < bunkerTokens;
}

function captureForBunker(player, rivalNumber) {
    const state = getCampaignPlayer(player);
    state.agentsScrapped = (state.agentsScrapped || 0) + 1;
    const rival = rivalNumber != null ? getPlayer(rivalNumber) : null;
    if (rival == null) { return; }
    rival.agentsCaptive = (rival.agentsCaptive || 0) + 1;
    addCaptiveOwners(player, { [rival.number]: 1 });
}

// Edict 85, Captive Release (mock-up M6): in turn order, each player with more Power than the
// Survivalist whose agents it holds may choose a Bunker they control. The Survivalist returns those
// Captives or Provokes Outrage of that planet's type

function getBunkerSystems() {
    return getSystemIds().filter(id => (getTokens(id) || []).some(token => token.kind == "bunker"));
}

function getCaptiveReleaseState() {
    roundEvent.edictResults = roundEvent.edictResults || {};
    if (roundEvent.edictResults[85] == null) { roundEvent.edictResults[85] = { done: [], lines: [], notes: [] }; }
    return roundEvent.edictResults[85];
}

function showCaptiveRelease() {
    const survivalist = players.find(player => hasFate(player, 18));
    if (survivalist == null) { nextFateEdict(); return; }
    const state = getCaptiveReleaseState();
    const owners = getCaptiveOwners(survivalist);
    for (const rival of getTurnOrder()) {
        if (rival === survivalist || state.done.includes(rival.number)) { continue; }
        const held = owners[rival.number] || 0;
        const bunkers = getBunkerSystems().filter(id => getControllerFor(id, rival.number) == rival.number);
        if (rival.powerValue <= survivalist.powerValue || held == 0 || bunkers.length == 0) { state.done.push(rival.number); continue; }
        // A human player has the pending choice (saved, so a reload asks again)
        if (state.pending != null && state.pending.rival == rival.number) { showCaptiveReleaseAnswer(survivalist, rival, state.pending.system); return; }
        if (rival.isHuman) { showCaptiveReleaseChoice(survivalist, rival, held, bunkers); return; }
        // A bot chooses one: the type that costs the Survivalist most to Provoke
        const system = bunkers.slice().sort((a, b) => getOutrageTypeCount(survivalist, getPlanetResource(b)) - getOutrageTypeCount(survivalist, getPlanetResource(a)))[0];
        state.pending = { rival: rival.number, system: system };
        SaveAllSettings();
        showCaptiveReleaseAnswer(survivalist, rival, system);
        return;
    }
    const intro = "<p class=\"mb-0\">In turn order, each player with more Power than " + getPlayerTag(survivalist) + " (Survivalist) whose agents it holds as Captives may choose a Bunker they control.</p>"
        + (state.notes.length > 0 ? "<p class=\"mt-2 mb-0\">" + state.notes.join(" ") + "</p>" : (state.lines.length == 0 ? "<p class=\"mt-2 mb-0\">No one can: nothing happens.</p>" : ""));
    showEdictSteps(85, "Captive Release", intro, state.lines);
}

function showCaptiveReleaseChoice(survivalist, rival, held, bunkers) {
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">85 &middot; Captive Release</div>"
        + "<p class=\"mb-2\">" + getPlayerTag(rival) + " has more Power than " + getPlayerTag(survivalist) + " (Survivalist), who holds <b>" + held + " of your agent" + (held == 1 ? "" : "s") + "</b> as Captives. You may choose a Bunker <b>you control</b>: the Survivalist then returns those Captives or Provokes Outrage of that planet's type.</p>"
        + "<div class=\"d-grid gap-2\">" + bunkers.map(id => "<button type=\"button\" class=\"btn btn-outline-secondary text-start " + getSystemBarClass(id) + "\" id=\"captiveRelease_" + id + "\" onclick=\"chooseCaptiveRelease(" + rival.number + ", '" + id + "')\">"
            + getSystemName(id) + " &middot; " + getGameIcon(getPlanetResource(id)) + " " + preludeResourceNames[getPlanetResource(id)]
            + "<small class=\"d-block text-secondary\">Bunker &middot; " + tagPlayerNames(getPiecesText(id) || "") + "</small></button>").join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-2\" id=\"captiveReleaseSkip\" onclick=\"chooseCaptiveRelease(" + rival.number + ", null)\">Don't choose one</button></div>", rival, true);
}

function chooseCaptiveRelease(rivalNumber, system) {
    const state = getCaptiveReleaseState();
    if (system == null) {
        state.done.push(rivalNumber);
        state.notes.push("Player " + rivalNumber + " didn't choose a Bunker.");
        SaveAllSettings();
        showCaptiveRelease();
        return;
    }
    state.pending = { rival: rivalNumber, system: system };
    SaveAllSettings();
    showCaptiveRelease();
}

function getBotCaptiveReleaseAnswer(survivalist, resource) {
    // Provoke Outrage when it costs nothing (already Outraged, or nothing of that type); otherwise
    // return the Captives
    return (survivalist.outraged || []).includes(resource) || getOutrageTypeCount(survivalist, resource) == 0 ? "outrage" : "return";
}

function showCaptiveReleaseAnswer(survivalist, rival, system) {
    const resource = getPlanetResource(system);
    const held = getCaptiveOwners(survivalist)[rival.number] || 0;
    if (survivalist.isHuman) {
        showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">85 &middot; Captive Release</div>"
            + "<p class=\"mb-2\">" + getPlayerTag(rival) + " chose your Bunker at a <b>" + preludeResourceNames[resource] + "</b> planet, " + getSystemName(system) + ". You hold <b>" + held + "</b> of their agents as Captives. Either:</p>"
            + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" id=\"captiveReturn\" onclick=\"answerCaptiveRelease('return')\">Return " + held + " Captive" + (held == 1 ? "" : "s") + "<small>to Player " + rival.number + "</small></button>"
            + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"captiveOutrage\" onclick=\"answerCaptiveRelease('outrage')\">Provoke " + preludeResourceNames[resource] + " Outrage<small>discard your " + preludeResourceNames[resource] + " and its cards</small></button></div></div>", survivalist, true);
        return;
    }
    answerCaptiveRelease(getBotCaptiveReleaseAnswer(survivalist, resource));
}

function answerCaptiveRelease(answer) {
    const state = getCaptiveReleaseState();
    if (state.pending == null) { showCaptiveRelease(); return; }
    const survivalist = players.find(player => hasFate(player, 18));
    const rival = getPlayer(state.pending.rival);
    const resource = getPlanetResource(state.pending.system);
    const name = preludeResourceNames[resource];
    const chose = "Player " + rival.number + " chose the Bunker at " + getSystemName(state.pending.system) + " (" + name + ").";
    if (answer == "outrage") {
        const cost = getOutrageTypeCount(survivalist, resource);
        const already = (survivalist.outraged || []).includes(resource);
        // Its own window says what to do at the table
        provokeOutrage(survivalist, resource, false);
        state.notes.push(chose + " Player " + survivalist.number + " Provokes " + name + " Outrage" + (survivalist.isHuman ? "." : (already ? ": it already has it." : cost == 0 ? ": it has nothing of that type to lose." : ".")));
        state.lines.push(getStepLine(getGameIcon(resource), getPlayerTag(survivalist) + " <b>Provokes " + name + " Outrage</b>" + (cost > 0 ? ": discard its " + name + " and " + name + " Guild cards" : (already ? " (it has it already)" : ": nothing to discard"))));
    } else {
        const returned = returnCaptivesTo(survivalist, rival, getCaptiveOwners(survivalist)[rival.number] || 0);
        state.notes.push(chose + " Player " + survivalist.number + " returns their Captives.");
        state.lines.push(getStepLine(getGameIcon("captives"), getPlayerTag(survivalist) + " <b>returns " + returned + " Captive" + (returned == 1 ? "" : "s") + "</b> to " + getPlayerTag(rival) + "'s supply"));
    }
    state.done.push(rival.number);
    state.pending = null;
    showCampaignPanel(survivalist);
    showCampaignPanel(rival);
    SaveAllSettings();
    showCaptiveRelease();
}

// Edict 15, Judge Sets Agenda (mock-up M7): the Judge may declare any ambition with any unplaced
// marker, losing second place's Power on it. Then Judge's Chosen comes back, and the Judge gives it to
// any Rival

let agendaChoice = { ambition: null, marker: null, chosen: null };

function getUnplacedMarkerIndexes() {
    const placed = getAmbitionMarkerIndexes();
    return getRoundMarkers(roundNumber).map((marker, index) => index).filter(index => !placed.includes(index));
}

function getJudgeAmbitions() {
    return runCampaignHook("ambitionList") || ambitions;
}

function getFirstPlaceTie(ambition) {
    // The players tied for first on it now (2 or more with any), or []
    const counts = players.map(player => ({ player: player, count: ambitionResources[ambition](player) })).filter(item => item.count > 0);
    if (counts.length == 0) { return []; }
    const most = Math.max(...counts.map(item => item.count));
    const top = counts.filter(item => item.count == most);
    return top.length >= 2 ? top.map(item => item.player) : [];
}

function getJudgeTiesToDeclare() {
    // The Judge review (2026-12-21): ambitions not yet declared where players are tied for first now
    return getJudgeAmbitions().filter(ambition => ambitionResources[ambition] != null && !declaredAmbitions.includes(ambition) && getFirstPlaceTie(ambition).length >= 2);
}

registerCampaignHook("declareAnyway", (player, ambition) => {
    // A bot Judge declares a tie for first whatever it holds of it: only declared ambitions count
    if (campaign == null || campaign.act != 3 || player.isHuman || !hasFate(player, 24) || needsPower(player)) { return undefined; }
    return getJudgeTiesToDeclare().includes(ambition) ? true : undefined;
});

function getJudgesChosen() {
    return campaign != null && campaign.judgesChosen != null ? getPlayer(campaign.judgesChosen) : null;
}

function showJudgeSetsAgenda() {
    const judge = players.find(player => hasFate(player, 24));
    if (judge == null) { nextFateEdict(); return; }
    const done = (roundEvent.edictResults || {})[15];
    if (done != null) { showEdictSteps(15, "Judge Sets Agenda", "<p class=\"mb-0\">" + done.intro + "</p>", done.lines); return; }
    const rivals = players.filter(player => player !== judge);
    const markers = getUnplacedMarkerIndexes();
    if (!judge.isHuman) {
        // A bot declares where players are tied for first now and it isn't declared yet (one already declared
        // counts once), with the marker of least second place, if it keeps at least 1 Power (Judge review)
        const index = markers.slice().sort((a, b) => getRoundMarkers(roundNumber)[a][1] - getRoundMarkers(roundNumber)[b][1])[0];
        const affordable = index != null && (judge.powerValue || 0) - getRoundMarkers(roundNumber)[index][1] >= 1;
        const ambition = affordable ? getJudgeTiesToDeclare()[0] || null : null;
        const chosen = rivals.slice().sort((a, b) => a.powerValue - b.powerValue)[0];
        applyJudgeSetsAgenda(judge.number, ambition != null && index != null ? ambition : null, index, chosen.number);
        return;
    }
    if (agendaChoice.ambition == null) { agendaChoice.ambition = getJudgeAmbitions()[0]; }
    if (agendaChoice.marker == null || !markers.includes(agendaChoice.marker)) { agendaChoice.marker = markers.length > 0 ? markers[0] : null; }
    if (agendaChoice.chosen == null || agendaChoice.chosen == judge.number) { agendaChoice.chosen = rivals.slice().sort((a, b) => a.powerValue - b.powerValue)[0].number; }
    const all = getRoundMarkers(roundNumber);
    const ambitionButton = ambition => "<button type=\"button\" class=\"btn btn-outline-secondary" + (agendaChoice.ambition == ambition ? " active" : "") + "\" id=\"agendaAmbition_" + ambition + "\" onclick=\"pickAgenda('ambition', '" + ambition + "')\">" + getGameIcon(ambition) + " " + capitalise(ambition) + "</button>";
    const list = getJudgeAmbitions();
    const rows = [];
    for (let at = 0; at < list.length; at += 3) { rows.push("<div class=\"brseg brseg3" + (at > 0 ? " mt-1" : "") + "\">" + list.slice(at, at + 3).map(ambitionButton).join("") + "</div>"); }
    const marker = agendaChoice.marker != null ? all[agendaChoice.marker] : null;
    const declare = markers.length > 0
        ? "<div class=\"small text-secondary mb-1\">Ambition</div>" + rows.join("")
            + "<div class=\"small text-secondary mb-1 mt-2\">Marker</div><div class=\"brseg brseg3\">" + markers.map(index => "<button type=\"button\" class=\"btn btn-outline-secondary" + (agendaChoice.marker == index ? " active" : "") + "\" id=\"agendaMarker_" + index + "\" onclick=\"pickAgenda('marker', " + index + ")\"><b>" + all[index][0] + "</b>/" + all[index][1] + "</button>").join("") + "</div>"
            + "<p class=\"small mt-2 mb-0\">" + capitalise(agendaChoice.ambition) + " with the " + marker.join("/") + " marker: you lose <b>" + marker[1] + " Power</b>.</p>"
        : "<p class=\"small mb-0\">All the ambition markers are placed: you can't declare.</p>";
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">15 &middot; Judge Sets Agenda</div>"
        + "<p class=\"mb-2\">You may declare <b>any</b> ambition with <b>any</b> unplaced marker. If you do, you lose second place's Power on that marker.</p>" + declare + "</div>"
        + "<div class=\"turnsection\"><div class=\"turnlabel\">Then: Judge's Chosen comes back to you. Give it to</div><div class=\"brseg\">"
        + rivals.map(rival => "<button type=\"button\" class=\"btn btn-outline-secondary" + (agendaChoice.chosen == rival.number ? " active" : "") + "\" id=\"agendaChosen_" + rival.number + "\" onclick=\"pickAgenda('chosen', " + rival.number + ")\">Player " + rival.number + "<small>" + rival.powerValue + " Power</small></button>").join("") + "</div></div>"
        + "<div class=\"brseg mt-2\">" + (markers.length > 0 ? "<button type=\"button\" class=\"btn btn-primary\" id=\"agendaDeclare\" onclick=\"applyJudgeSetsAgenda(" + judge.number + ", agendaChoice.ambition, agendaChoice.marker, agendaChoice.chosen)\">Declare and give</button>" : "")
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"agendaGive\" onclick=\"applyJudgeSetsAgenda(" + judge.number + ", null, null, agendaChoice.chosen)\">Only give</button></div>", judge, true);
}

function pickAgenda(kind, value) {
    agendaChoice[kind] = value;
    showJudgeSetsAgenda();
}

function applyJudgeSetsAgenda(judgeNumber, ambition, markerIndex, chosenNumber) {
    const judge = getPlayer(judgeNumber);
    getEdictResult(15, () => {
        const lines = [];
        let intro;
        if (ambition != null && markerIndex != null) {
            const marker = getRoundMarkers(roundNumber)[markerIndex];
            // Any unplaced marker: this one, not the highest
            getAmbitionMarkerIndexes();
            declaredAmbitions.push(ambition);
            ambitionMarkerIndexes.push(markerIndex);
            updateAmbitionsDisplay();
            onAmbitionDeclared(judge);
            const before = judge.powerValue;
            setPlayerPower(judge, before - marker[1]);
            const tie = getFirstPlaceTie(ambition);
            intro = getPlayerTag(judge) + " (Judge) declares <b>" + capitalise(ambition) + "</b> with the <b>" + marker.join("/") + "</b> marker"
                + (!judge.isHuman && tie.length >= 2 ? ": " + tie.map(player => "Player " + player.number).join(" and ") + " are tied for first on it." : ".");
            lines.push(getStepLine(getGameIcon(ambition), "Place the <b>" + marker.join("/") + "</b> marker on <b>" + capitalise(ambition) + "</b>"));
            lines.push(getStepLine(getGameIcon("power"), getPlayerTag(judge) + " <b>loses " + marker[1] + " Power</b> (" + before + " &rarr; " + (before - marker[1]) + ")"));
        } else {
            intro = getPlayerTag(judge) + " (Judge) doesn't declare an ambition" + (judge.isHuman ? "." : ": no ambition has players tied for first.");
        }
        campaign.judgesChosen = chosenNumber;
        const chosen = getPlayer(chosenNumber);
        lines.push(getStepLine("<i class=\"bi bi-award\"></i>", "Judge's Chosen goes to " + getPlayerTag(chosen) + (judge.isHuman ? "" : " (least Power)")));
        players.forEach(showCampaignPanel);
        return { intro: intro, lines: lines };
    });
    agendaChoice = { ambition: null, marker: null, chosen: null };
    const result = roundEvent.edictResults[15];
    if (judge.isHuman) { nextFateEdict(); return; }
    showEdictSteps(15, "Judge Sets Agenda", "<p class=\"mb-0\">" + result.intro + "</p>", result.lines);
}

// Judge's Chosen (mock-ups M11a, M11b): its holder may take actions with the Judge's Loyal ships (not for
// control). Attacking anyone but the Judge, it may add the Judge's ships in the system; attacking the
// Judge, they defend as usual. A bot only adds them to its battles: it doesn't move them

function getChosenJudge(player) {
    // The Judge whose ships this player may use, or null
    if (campaign == null || campaign.act != 3 || player == null || typeof player.number != "number") { return null; }
    const judge = players.find(other => hasFate(other, 24));
    return judge != null && judge !== player && getJudgesChosen() === player ? judge : null;
}

function getChosenMoveSources(player) {
    // For a human player's Move window (boardhuman.js): the systems with the Judge's ships
    const judge = getChosenJudge(player);
    return judge == null ? null : { owner: judge.number, ids: sortSystemsInMapOrder(getSystemsWithShips(judge.number)) };
}

function getBattleExtras(system) {
    // In the Battle window: { judge: { owner, fresh, damaged } } for the Judge's ships that may join the
    // attack, and { bunker: { damaged } } for a Survivalist's Bunker defending
    const { attacker, defender } = battle;
    if (campaign == null || system == null || attacker == null || defender == null || typeof defender.number != "number") { return {}; }
    const extras = {};
    const judge = getChosenJudge(attacker);
    if (judge != null && judge !== defender) {
        const ships = getShips(system, judge.number);
        if (ships.fresh + ships.damaged > 0) { extras.judge = { owner: judge.number, fresh: ships.fresh, damaged: ships.damaged }; }
    }
    const bunker = getBunkerToken(system, defender);
    if (bunker != null) { extras.bunker = { damaged: bunker.damaged === true, kind: "bunker" }; }
    // Or the Hegemon's Banner, harmed like a building (campaign/hegemon.js)
    const banner = bunker == null ? getBannerToken(system, defender.number) : null;
    if (banner != null) { extras.bunker = { damaged: banner.damaged === true, kind: "banner" }; }
    return extras;
}

function getBunkerToken(system, player) {
    if (campaign == null || campaign.act != 3 || !hasFate(player, 18)) { return null; }
    return (getTokens(system) || []).find(token => token.kind == "bunker" && token.owner == player.number) || null;
}

registerCampaignHook("battleExtras", system => getBattleExtras(system));

function getBattleTileHtml(label, field, value, aria) {
    // A count with -/+ like the Battle window's own (index.html)
    return "<div class=\"resourcetile\"><div class=\"resourcelabel\">" + label + "</div><div class=\"resourcevalue\" id=\"battle" + capitalise(field) + "\">" + value + "</div><div class=\"d-flex gap-1\">"
        + "<button class=\"btn resourcebutton resourceminus\" type=\"button\" onclick=\"battleStep('" + field + "', -1)\" aria-label=\"One less " + aria + "\"><i class=\"bi bi-dash-lg\"></i></button>"
        + "<button class=\"btn resourcebutton resourceplus\" type=\"button\" onclick=\"battleStep('" + field + "', 1)\" aria-label=\"One more " + aria + "\"><i class=\"bi bi-plus-lg\"></i></button></div></div>";
}

registerCampaignHook("battleBoxes", () => {
    showLevyBattleBox();
    const judgeBox = document.getElementById("battleJudgeBox"), bunkerBox = document.getElementById("battleBunkerBox");
    if (judgeBox == null || bunkerBox == null) { return undefined; }
    const extras = getBattleExtras(battle.boardSystem);
    judgeBox.classList.toggle("d-none", extras.judge == null);
    if (extras.judge != null) {
        const owner = extras.judge.owner;
        judgeBox.innerHTML = "<div class=\"boardgrouplabel\">Attacker: Player " + owner + "'s ships <span class=\"small\">(Judge's Chosen)</span></div><div class=\"d-flex gap-1 justify-content-center\">"
            + getBattleTileHtml("Fresh", "judgeFresh", battle.judgeFresh || 0, "fresh attacking ship of Player " + owner + "'s")
            + getBattleTileHtml("Damaged", "judgeDamaged", battle.judgeDamaged || 0, "damaged attacking ship of Player " + owner + "'s") + "</div>"
            + "<div class=\"imperialnote\">" + tagPlayerNames("Player " + battle.attacker.number + " holds Judge's Chosen: the Judge's ships here may join its attack (" + (extras.judge.fresh + extras.judge.damaged) + " there). They roll dice, and hits it takes can go on them. Destroyed ones are Trophies for Player " + battle.defender.number + ".") + "</div>";
    }
    bunkerBox.classList.toggle("d-none", extras.bunker == null);
    if (extras.bunker != null) {
        const hits = battle.bunkerHits || 0;
        if (extras.bunker.kind == "banner") { bunkerBox.innerHTML = getBannerBoxHtml(hits); return undefined; }
        const state = hits >= 4 ? " Now: destroyed." : hits >= 2 ? " Now: damaged." : "";
        bunkerBox.innerHTML = "<div class=\"boardgrouplabel\">Defender Bunker <span class=\"small\">(Tough)</span></div><div class=\"d-flex gap-1 justify-content-center\">"
            + getBattleTileHtml("Hits on it", "bunkerHits", hits, "hit on the Bunker") + "</div>"
            + "<div class=\"imperialnote\">" + tagPlayerNames("Player " + battle.defender.number + "'s Bunker here takes 2 hits to damage and 2 more to destroy. Hits left over can go on it, like other buildings. It can't be raided. Destroyed: Player " + battle.defender.number + " scraps 1 Captive." + state) + "</div>";
    }
    return undefined;
});

registerCampaignHook("battleResultsHtml", losses => {
    const lines = [];
    const judge = getChosenJudge(battle.attacker);
    if (judge != null && losses.attackerJudge > 0) {
        lines.push(getPlayerTag(judge) + "'s ships with " + getPlayerTag(battle.attacker) + " (Judge's Chosen): " + losses.attackerJudge + " destroyed, taken by " + getPlayerTag(battle.defender) + " as trophies");
    }
    if (losses.bunkerDestroyed && battle.bunker.kind == "banner") { lines.push(getPlayerTag(battle.defender) + "'s Banner destroyed, taken by " + getPlayerTag(battle.attacker) + " as a trophy"); }
    else if (losses.bunkerDestroyed) { lines.push(getPlayerTag(battle.defender) + "'s Bunker destroyed: " + getPlayerTag(battle.defender) + " scraps 1 Captive"); }
    return lines.length > 0 ? lines.map(line => "<div class=\"mt-1\">" + line + "</div>").join("") : undefined;
});

let bunkerDestroyedResult = null;

registerCampaignHook("battleToBoard", (system, losses) => {
    const start = battle.start || {};
    // The Judge's ships that joined: as the window says now. Destroyed ones are the defender's Trophies
    const judge = getChosenJudge(battle.attacker);
    if (judge != null && (start.judgeFresh || 0) + (start.judgeDamaged || 0) > 0) {
        const was = { ...getShips(system, judge.number) };
        setShips(system, judge.number, Math.max(was.fresh - (start.judgeFresh || 0) + (battle.judgeFresh || 0), 0), Math.max(was.damaged - (start.judgeDamaged || 0) + (battle.judgeDamaged || 0), 0));
        noteDestroyedShips(judge.number, { before: was, after: getShips(system, judge.number) }, battle.defender.number);
        if (losses.attackerJudge > 0) {
            adjustCounter(battle.defender, "trophies", losses.attackerJudge);
            judge.shipsTrophy = (judge.shipsTrophy || 0) + losses.attackerJudge;
        }
        syncPanelFromBoard(judge);
    }
    // A Bunker: damaged at 2 hits; destroyed at 4, and the attacker scraps 1 of the Survivalist's Captives
    if (battle.bunker != null && battle.bunker.kind == "banner") { applyBannerHits(system, losses); return undefined; }
    const bunker = battle.bunker != null ? getBunkerToken(system, battle.defender) : null;
    if (bunker != null) {
        if (losses.bunkerDestroyed) {
            const tokens = getTokens(system);
            tokens.splice(tokens.indexOf(bunker), 1);
            const owner = scrapBunkerCaptive(battle.defender, battle.attacker);
            bunkerDestroyedResult = { attacker: battle.attacker.number, defender: battle.defender.number, system: system, owner: owner };
        } else {
            bunker.damaged = (battle.bunkerHits || 0) >= 2;
        }
    }
    return undefined;
});

function scrapBunkerCaptive(survivalist, attacker) {
    // Building Bunkers: a Rival destroying a Bunker scraps 1 of the Survivalist's Captives. It takes one of
    // another Rival's agents if it can. Returns whose agent it was (null: none, or not known)
    if ((survivalist.captivesValue || 0) == 0) { return null; }
    const owners = getCaptiveOwners(survivalist);
    const keys = Object.keys(owners).sort((a, b) => owners[b] - owners[a]);
    const pick = keys.find(owner => Number(owner) != attacker.number) || keys[0];
    if (pick != null) { owners[pick]--; if (owners[pick] <= 0) { delete owners[pick]; } }
    // Scrapped: the agent leaves the game, so it stays out of its owner's supply
    setPlayerResource(survivalist, "captives", survivalist.captivesValue - 1);
    showCampaignPanel(survivalist);
    return pick != null ? Number(pick) : null;
}

registerCampaignHook("afterBattle", () => {
    // The Bunker destroyed (mock-up M10b): once the Battle window has closed
    const result = bunkerDestroyedResult;
    bunkerDestroyedResult = null;
    if (result == null) { return undefined; }
    document.getElementById("battleModal").addEventListener('hidden.bs.modal', () => whenWindowsClosed(() => showBunkerDestroyed(result)), { once: true });
    return undefined;
});

function showBunkerDestroyed(result) {
    const attacker = getPlayer(result.attacker), defender = getPlayer(result.defender);
    showCampaignWindow("Battle results", "<p class=\"mb-1\">" + getPlayerTag(attacker) + " destroyed " + getPlayerTag(defender) + "'s Bunker. The app has changed the board and the panel. On the table:</p>"
        + getTickStep(getStepLine("<i class=\"bi bi-house-x\"></i>", "<b>Take the Bunker</b> off the map at " + getSystemName(result.system)))
        + getTickStep(getStepLine(getGameIcon("captives"), getPlayerTag(defender) + " <b>scraps 1 Captive</b>" + (result.owner != null ? " (Player " + result.owner + "'s agent)" : "") + " (Building Bunkers)"))
        + "<p class=\"small text-secondary mb-0\">No Trophy for a Bunker: it's a token, not a building piece.</p>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"bunkerDestroyedOk\" onclick=\"closeCampaignWindow()\">OK</button>", attacker, true);
}

// Green Vault (the Guardian, Act III): "When you take Material or Fuel, you may place it in your Captives.
// Material and Fuel in your Captives are frozen. They add to both Tyrant and Tycoon, and they return to the
// supply if Tyrant is scored." A bot always does: each counts for Give Back to the Land at every chapter end
// while Tyrant isn't declared (the Guardian review, 2026-12-21). Kept off its resource counts, so they're
// neither spent, raided nor in a slot. A human player keeps them on the table and is asked at the chapter end
let lastVaulted = null;

function hasGreenVault(player) {
    return campaign != null && campaign.act == 3 && !player.isHuman && typeof player.number == "number" && campaign.players[player.number] != null && hasFate(player, 20);
}

function getGreenVaultCount(player) {
    const state = campaign != null && campaign.players != null ? campaign.players[player.number] : null;
    return state != null && state.vault != null ? (state.vault.materials || 0) + (state.vault.fuel || 0) : 0;
}

registerCampaignHook("resourceChanged", (player, resource, before, returned = false) => {
    if ((resource != "materials" && resource != "fuel") || returned || !hasGreenVault(player)) { return undefined; }
    const gained = (player[resource + "Value"] || 0) - before;
    if (gained <= 0) { return undefined; }
    const state = getCampaignPlayer(player);
    player[resource + "Value"] = before;
    state.vault = { ...(state.vault || {}), [resource]: ((state.vault || {})[resource] || 0) + gained };
    lastVaulted = { player: player.number, resources: [...new Set(((lastVaulted || {}).player == player.number ? lastVaulted.resources : []).concat(resource))] };
    showCampaignPanel(player);
    return undefined;
});

registerCampaignHook("storedAdvice", (player, resources) => {
    const vaulted = lastVaulted;
    if (vaulted == null || vaulted.player != player.number || !resources.every(resource => vaulted.resources.includes(resource))) { return undefined; }
    lastVaulted = null;
    return "Put the " + vaulted.resources.map(resource => preludeResourceNames[resource]).join(" and ") + " in its <b>Captives</b>, not in a slot (Green Vault: " + getGreenVaultCount(player) + " there now).";
});

registerCampaignHook("ambitionsScored", results => {
    // Counted for Give Back to the Land now, then back to the supply if Tyrant was scored
    players.filter(player => hasGreenVault(player)).forEach(player => {
        const state = getCampaignPlayer(player);
        state.greenVaultCounted = getGreenVaultCount(player);
        if (results.some(result => result.ambition == "tyrant") && state.greenVaultCounted > 0) {
            state.vault = {};
            showMessageToast("Green Vault", "Tyrant was scored: Player " + player.number + "'s " + state.greenVaultCounted + " Material and Fuel in its Captives go back to the supply.");
        }
    });
    return undefined;
});

// Vow of Fairness (mock-up M12): the Judge's Trophies and Captives can be stolen, 1 key each. Stealing
// pieces Loyal to the thief returns them to its supply

function getPieceNeed(player, ambition) {
    return declaredAmbitions.includes(ambition) && isChasingAmbition(player, ambition) ? 2 : isAmbitionInPlay(ambition) ? 1 : 0;
}

function getFairnessRaidWants(attacker, defender) {
    if (campaign == null || campaign.act != 3 || attacker === defender || typeof defender.number != "number" || !hasFate(defender, 24)) { return []; }
    const wants = [];
    const trophies = defender.trophiesValue || 0;
    if (trophies > 0) {
        const need = getPieceNeed(attacker, "warlord");
        wants.push({ id: "fairness:trophies", icon: "trophies", name: "Trophy", plural: "Trophies", keys: 1, count: trophies, need: need,
            note: "Vow of Fairness" + (need == 2 ? ": it's chasing Warlord" : "") });
    }
    const captives = defender.captivesValue || 0;
    if (captives > 0) {
        const own = getCaptiveOwners(defender)[attacker.number] || 0;
        const need = own >= captives ? 1 : getPieceNeed(attacker, "tyrant");
        wants.push({ id: "fairness:captives", icon: "captives", name: "Captive", plural: "Captives", keys: 1, count: captives, need: need,
            note: "Vow of Fairness" + (own >= captives ? ": " + (captives == 1 ? "one of its own agents" : "its own agents") + ", back to its supply" : need == 2 ? ": it's chasing Tyrant" : "") });
    }
    return wants;
}

function stealFairnessPiece(judge, thief, type) {
    if (type == "trophies") {
        adjustCounter(judge, "trophies", -1);
        adjustCounter(thief, "trophies", 1);
        showMessageToast("Vow of Fairness", "Player " + thief.number + " stole a Trophy from Player " + judge.number + ". If it's one of Player " + thief.number + "'s own pieces, it goes back to their supply instead: take 1 off their Trophies.");
        return;
    }
    // A Captive: another Rival's agent if there is one, otherwise its own, back to its supply
    const owners = getCaptiveOwners(judge);
    const other = Object.keys(owners).filter(owner => Number(owner) != thief.number).sort((a, b) => owners[b] - owners[a])[0];
    if (other == null && (owners[thief.number] || 0) > 0) {
        returnCaptivesTo(judge, thief, 1);
    } else {
        if (other != null) { owners[other]--; if (owners[other] <= 0) { delete owners[other]; } addCaptiveOwners(thief, { [other]: 1 }); }
        adjustCounter(judge, "captives", -1);
        adjustCounter(thief, "captives", 1);
    }
    showCampaignPanel(judge);
    showCampaignPanel(thief);
}

// The Conspirator's refill (mock-ups M13a, M13b): when it secures a card, it may refill the Court with
// one of its Guild cards, to place a Conspiracy in an ambition box with no marker

let conspiracyRefill = { player: null, card: null, ambition: null };

function getRefillAmbitions() {
    return getJudgeAmbitions().filter(ambition => ambitionResources[ambition] != null && !declaredAmbitions.includes(ambition)
        && !(campaign.conspiracies || []).some(conspiracy => conspiracy.ambition == ambition));
}

function getRefillCards(player) {
    // Its Guild cards a Rival could secure: not protected, and not Farseers (its Fate's card)
    return getPlayerGuildCards(player).filter(card => !card.protected && card.number != 17);
}

registerCampaignHook("afterSecure", (player, card) => {
    if (campaign == null || campaign.act != 3 || !hasFate(player, 23) || getCourtCard(card.number) == null) { return undefined; }
    if (getRefillAmbitions().length == 0 || getRefillCards(player).length == 0) { return undefined; }
    if (player.isHuman) {
        // Asked in the Court window, which stays open to fill the gap
        conspiracyRefill = { player: player.number, card: null, ambition: null };
        return undefined;
    }
    // A bot: the Guild card it needs least, unless it needs them all for an ambition it's chasing
    const give = getRefillCards(player).sort((a, b) => getResourceNeed(player, a.resource) - getResourceNeed(player, b.resource))[0];
    if (!isBotConspirator(player) || getResourceNeed(player, give.resource) >= 2) { return undefined; }
    const ambition = getRefillAmbitions()[0];
    refillCourtWith(player, give.number);
    const pick = getConspiracyPick(player, ambition);
    campaign.conspiracies = (campaign.conspiracies || []).concat({ by: player.number, ambition: ambition, pick: pick.number });
    showCampaignPanel(player);
    showMessageToast("Player " + player.number + ": Conspiracy", "It secured " + card.name + ", and refills the Court with <b>" + give.name + "</b> from its Guild cards: put " + give.name + " in the empty Court slot. Then place a Conspiracy face down on <b>"
        + capitalise(ambition) + "</b> (no marker there). Take any Conspiracy token without looking at its colour: the app keeps who it's for secret.");
    return undefined;
});

function refillCourtWith(player, number) {
    player.guildCards = player.guildCards.filter(card => card != number);
    courtMarket.push({ number: number, agents: {} });
    showGuildCardsRow(player);
}

registerCampaignHook("courtWindowEnd", body => {
    // A human Conspirator who has just secured a card (mock-up M13b)
    if (conspiracyRefill.player == null || courtSetup) { return undefined; }
    const player = getPlayer(conspiracyRefill.player);
    const cards = getRefillCards(player), list = getRefillAmbitions();
    if (player == null || courtPlayer !== player || getMarketShortfall() == 0 || cards.length == 0 || list.length == 0) { conspiracyRefill = { player: null, card: null, ambition: null }; return undefined; }
    if (!cards.some(card => card.number == conspiracyRefill.card)) { conspiracyRefill.card = cards[0].number; }
    if (!list.includes(conspiracyRefill.ambition)) { conspiracyRefill.ambition = list[0]; }
    const rows = [];
    for (let at = 0; at < list.length; at += 3) {
        rows.push("<div class=\"brseg brseg3" + (at > 0 ? " mt-1" : "") + "\">" + list.slice(at, at + 3).map(ambition => "<button type=\"button\" class=\"btn btn-outline-secondary" + (conspiracyRefill.ambition == ambition ? " active" : "") + "\" id=\"refillAmbition_" + ambition + "\" onclick=\"pickConspiracyRefill('ambition', '" + ambition + "')\">"
            + getGameIcon(ambition) + " " + capitalise(ambition) + "</button>").join("") + "</div>");
    }
    body.insertAdjacentHTML("beforeend", "<div class=\"turnsection mt-2\" id=\"conspiracyRefill\"><div class=\"turnlabel\">Conspiracies</div>"
        + "<p class=\"small mb-2\">You secured a card. You may refill the Court with one of your Guild cards, to place a Conspiracy face down on an ambition with no marker.</p>"
        + "<div class=\"small text-secondary mb-1\">Refill with</div><div class=\"d-grid gap-2 mb-2\">" + cards.map(card => "<button type=\"button\" class=\"btn btn-outline-secondary text-start" + (conspiracyRefill.card == card.number ? " active" : "") + "\" id=\"refillCard_" + card.number + "\" onclick=\"pickConspiracyRefill('card', " + card.number + ")\">"
            + getGameIcon(card.resource) + " " + card.name + "</button>").join("") + "</div>"
        + "<div class=\"small text-secondary mb-1\">Conspiracy on</div>" + rows.join("")
        + "<div class=\"brseg mt-2\"><button type=\"button\" class=\"btn btn-primary\" id=\"refillPlace\" onclick=\"placeConspiracyRefill()\">Refill and place</button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"refillSkip\" onclick=\"conspiracyRefill = { player: null, card: null, ambition: null }; showCourtWindow()\">Don't</button></div></div>");
    return undefined;
});

function pickConspiracyRefill(kind, value) {
    conspiracyRefill[kind] = value;
    showCourtWindow();
}

function placeConspiracyRefill() {
    const player = getPlayer(conspiracyRefill.player);
    const card = getCourtCard(conspiracyRefill.card);
    const ambition = conspiracyRefill.ambition;
    conspiracyRefill = { player: null, card: null, ambition: null };
    if (player == null || card == null || ambition == null) { showCourtWindow(); return; }
    refillCourtWith(player, card.number);
    // Where it is, so the app knows the box has one (not who it's for)
    campaign.conspiracies = (campaign.conspiracies || []).concat({ by: player.number, ambition: ambition, pick: null });
    SaveAllSettings();
    refreshTurnSummary();
    showCourtWindow();
    showMessageToast("Player " + player.number + ": Conspiracy", card.name + " is in the Court. Place one of your Conspiracies face down on <b>" + capitalise(ambition) + "</b>.");
}

// Blight Society (mock-up M8): in Blight Crises, the Naturalist may spend 1 Psionic to prevent them in
// all systems with its Loyal ships

function getBlightSocietySystems(player) {
    return getSystemIds().filter(id => hasBlight(id) && !isProtectedFromBlight(id) && (getShips(id, player.number).fresh + getShips(id, player.number).damaged > 0
        || (getFlagships(id) || []).some(flagship => flagship.owner == player.number)));
}

function getBlightSocietyPlayer() {
    // The Naturalist that can use it now, or null
    if (campaign == null || campaign.act != 3) { return null; }
    const player = players.find(other => hasFate(other, 21));
    return player != null && player.psionicsValue > 0 && getBlightSocietySystems(player).length > 0 ? player : null;
}

function wantsBlightSociety(player, cluster = null) {
    // A bot spends it if the Crises would hit its own ships, unless it's chasing Empath with its Psionics
    return getBlightSocietySystems(player).some(id => (cluster == null || getCluster(id) == cluster) && getBlightHits(id) > 0) && !(declaredAmbitions.includes("empath") && isChasingAmbition(player, "empath"));
}

function getBlightSocietyChoice() {
    // Before the Blight Crises are dealt: null to ask a human Naturalist first, otherwise the systems
    // spared (none if it doesn't use it)
    const player = getBlightSocietyPlayer();
    if (player == null) { return { systems: [] }; }
    roundEvent.blightSociety = roundEvent.blightSociety || null;
    if (player.isHuman && roundEvent.blightSociety == null) { return null; }
    const spend = player.isHuman ? roundEvent.blightSociety.spend : wantsBlightSociety(player);
    if (!spend) { return { systems: [] }; }
    const systems = getBlightSocietySystems(player);
    setPlayerResource(player, "psionics", player.psionicsValue - 1);
    showCampaignPanel(player);
    return { player: player.number, systems: systems };
}

function showBlightSocietyChoice() {
    const player = getBlightSocietyPlayer();
    const systems = getBlightSocietySystems(player);
    showCampaignWindow("Crises", "<div class=\"turnsection\"><div class=\"turnlabel\">Before the Blight Crises &middot; Blight Society</div>"
        + "<p class=\"mb-2\">" + getPlayerTag(player) + ", you may spend <b>1 Psionic</b> to prevent the Blight Crises in all systems with your Loyal ships: " + systems.map(id => getStepChip(id)).join(" ") + "</p>"
        + "<div class=\"brseg\"><button type=\"button\" class=\"btn btn-outline-secondary\" id=\"blightSocietySpend\" onclick=\"answerBlightSociety(true)\">Spend 1 Psionic<small>you have " + player.psionicsValue + "</small></button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"blightSocietySkip\" onclick=\"answerBlightSociety(false)\">Don't<small>the Blight hits them</small></button></div></div>", player, true);
}

function answerBlightSociety(spend) {
    roundEvent.blightSociety = { spend: spend };
    SaveAllSettings();
    startCrises();
}

function getBlightSocietyStepHtml(doneStep) {
    const society = campaign.blightCrisis != null ? campaign.blightCrisis.society : null;
    if (society == null || society.player == null) { return ""; }
    return doneStep("Blight Society (Player " + society.player + ")", "Player " + society.player + " spends 1 Psionic: no Blight Crises in the systems with its Loyal ships ("
        + society.systems.map(getSystemName).join(", ") + "). Take 1 Psionic from its board.");
}

// The Arbiter (mock-up M9): at the start of scoring, its holder may give any of its Trophies, Captives
// and resources to Rivals, up to their empty resource slots. Pieces Loyal to that Rival go back to
// their supply

const arbiterTypes = ["materials", "fuel", "weapons", "relics", "psionics", "captives", "trophies"];
let arbiterGifts = {};

function getArbiterHolder() {
    if (campaign == null || campaign.act != 3) { return null; }
    const holder = getGuildCardHolder(222);
    return holder != null && campaign.arbiterDone != campaign.act + ":" + roundNumber ? holder : null;
}

function getArbiterGiven(rivalNumber) {
    return Object.values(arbiterGifts[rivalNumber] || {}).reduce((total, count) => total + count, 0);
}

function getArbiterLeft(holder, type) {
    return (holder[type + "Value"] || 0) - players.reduce((total, rival) => total + ((arbiterGifts[rival.number] || {})[type] || 0), 0);
}

registerCampaignHook("beforeScoringWindow", carryOn => {
    const holder = getArbiterHolder();
    if (holder == null || declaredAmbitions.length == 0) { return undefined; }
    if (holder.isHuman) { arbiterGifts = {}; arbiterCarryOn = carryOn; showArbiterWindow(); return true; }
    const gifts = getBotArbiterGifts(holder);
    campaign.arbiterDone = campaign.act + ":" + roundNumber;
    if (gifts.length == 0) { SaveAllSettings(); return undefined; }
    const lines = gifts.map(gift => applyArbiterGift(holder, getPlayer(gift.rival), gift.type, gift.count, gift.why));
    SaveAllSettings();
    arbiterCarryOn = carryOn;
    showCampaignWindow("The Arbiter", "<p class=\"mb-1\">" + getPlayerTag(holder) + " gives resources to Rivals before scoring, to make ties for first. The app has changed the panels. On the table:</p>"
        + lines.map(line => getTickStep(line)).join("")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"finishArbiter()\">Next: scoring</button>", holder, true);
    return true;
});

let arbiterCarryOn = null;

function finishArbiter() {
    closeCampaignWindow();
    const carryOn = arbiterCarryOn;
    arbiterCarryOn = null;
    whenWindowsClosed(() => { if (carryOn != null) { carryOn(); } });
}

function getBotArbiterGifts(holder) {
    // For each declared ambition a Rival could be tied up with the leader by what it gives: the
    // smallest gift that does it, one per ambition. Where it leads itself, half the gap (it has one fewer
    // for each it gives). Never what keeps it tied for first already (the Judge review, 2026-12-21)
    const gifts = [];
    const slots = {};
    players.forEach(rival => { slots[rival.number] = getEmptySlots(rival); });
    const typesFor = { tycoon: ["materials", "fuel"], keeper: ["relics"], empath: ["psionics"], tyrant: ["captives"], warlord: ["trophies"] };
    const scored = [...new Set(declaredAmbitions)].filter(ambition => typesFor[ambition] != null);
    const locked = scored.filter(ambition => { const tie = getFirstPlaceTie(ambition); return tie.length >= 2 && tie.includes(holder); }).flatMap(ambition => typesFor[ambition]);
    scored.forEach(ambition => {
        const types = typesFor[ambition].filter(type => !locked.includes(type));
        const count = player => ambitionResources[ambition](player);
        const most = Math.max(...players.map(count));
        const leaders = players.filter(player => count(player) == most);
        if (most == 0 || leaders.length != 1) { return; }
        const options = [];
        const selfLead = leaders[0] === holder;
        players.filter(rival => rival !== holder && rival !== leaders[0]).forEach(rival => types.forEach(type => {
            if (selfLead && ((most - count(rival)) % 2 != 0 || players.some(other => other !== holder && other !== rival && count(other) > most - (most - count(rival)) / 2))) { return; }
            const need = selfLead ? (most - count(rival)) / 2 : most - count(rival);
            const own = type == "captives" ? (holder.captivesValue || 0) - (getCaptiveOwners(holder)[rival.number] || 0) : (holder[type + "Value"] || 0);
            const given = gifts.filter(gift => gift.type == type).reduce((total, gift) => total + gift.count, 0);
            if (need > 0 && need <= own - given && need <= slots[rival.number]) { options.push({ rival: rival.number, type: type, count: need }); }
        }));
        const best = options.sort((a, b) => a.count - b.count)[0];
        if (best == null) { return; }
        best.why = "ties " + capitalise(ambition) + " with Player " + leaders[0].number;
        slots[best.rival] -= best.count;
        gifts.push(best);
    });
    return gifts;
}

function applyArbiterGift(holder, rival, type, count, why) {
    // Returns the line for the table
    const name = type == "captives" ? "Captive" : type == "trophies" ? "Trophy" : preludeResourceNames[type];
    const plural = count == 1 ? name : (type == "trophies" ? "Trophies" : type == "captives" ? "Captives" : ["fuel", "materials"].includes(type) ? name : name + "s");
    let back = 0;
    if (type == "captives") {
        // Its own agents go back to its supply rather than becoming its Captives
        back = returnCaptivesTo(holder, rival, count);
        const owners = getCaptiveOwners(holder);
        let moved = count - back;
        const byOwner = {};
        Object.keys(owners).forEach(owner => { const take = Math.min(owners[owner], moved); if (take > 0) { owners[owner] -= take; byOwner[owner] = take; moved -= take; } });
        setPlayerResource(holder, "captives", holder.captivesValue - (count - back));
        addCaptiveOwners(rival, byOwner);
        setPlayerResource(rival, "captives", (rival.captivesValue || 0) + count - back);
    } else {
        setPlayerResource(holder, type, holder[type + "Value"] - count);
        setPlayerResource(rival, type, (rival[type + "Value"] || 0) + count);
    }
    showCampaignPanel(holder);
    showCampaignPanel(rival);
    return getStepLine(getGameIcon(type), getPlayerTag(holder) + " <b>gives " + count + " " + plural + "</b> to " + getPlayerTag(rival) + (why ? " (" + why + ")" : "")
        + (back > 0 ? ": " + back + " of them " + (back == 1 ? "is" : "are") + " Player " + rival.number + "'s own agent" + (back == 1 ? "" : "s") + ", back to their supply" : "")
        + (type == "trophies" ? ". Any Trophies that are Player " + rival.number + "'s own pieces go back to their supply instead" : ""));
}

function showArbiterWindow() {
    const holder = getGuildCardHolder(222);
    const rivals = players.filter(player => player !== holder);
    const types = arbiterTypes.filter(type => (holder[type + "Value"] || 0) > 0);
    const label = type => type == "captives" ? "Captive" : type == "trophies" ? "Trophy" : preludeResourceNames[type];
    const row = (rival, type) => {
        const given = (arbiterGifts[rival.number] || {})[type] || 0;
        return "<div class=\"d-flex align-items-center gap-2 mb-1\"><span class=\"flex-fill\">" + getGameIcon(type) + " " + label(type) + "<small class=\"text-secondary\"> you have " + getArbiterLeft(holder, type) + "</small></span>"
            + "<button class=\"btn btn-sm btn-outline-secondary\" id=\"arbiterMinus_" + rival.number + "_" + type + "\" onclick=\"stepArbiter(" + rival.number + ", '" + type + "', -1)\"" + (given == 0 ? " disabled" : "") + ">&minus;</button><b>" + given + "</b>"
            + "<button class=\"btn btn-sm btn-outline-secondary\" id=\"arbiterPlus_" + rival.number + "_" + type + "\" onclick=\"stepArbiter(" + rival.number + ", '" + type + "', 1)\"" + (getArbiterLeft(holder, type) <= 0 || getArbiterGiven(rival.number) >= getEmptySlots(rival) ? " disabled" : "") + ">+</button></div>";
    };
    const ties = [...new Set(declaredAmbitions)].filter(ambition => ambitionResources[ambition] != null && getFirstPlaceTie(ambition).length >= 2);
    showCampaignWindow("The Arbiter", "<p class=\"mb-2\">Before scoring you may give any of your Trophies, Captives and resources to Rivals, up to their empty resource slots. Pieces Loyal to that Rival go back to their supply.</p>"
        + (types.length == 0 ? "<p class=\"small mb-0\">You have nothing to give.</p>" : rivals.map(rival => "<div class=\"turnsection\"><div class=\"turnlabel\">To " + getPlayerTag(rival) + " &middot; " + getEmptySlots(rival) + " empty slot" + (getEmptySlots(rival) == 1 ? "" : "s") + "</div>"
            + types.map(type => row(rival, type)).join("") + "</div>").join(""))
        + "<p class=\"small text-secondary mb-0\">Ties for first now: " + (ties.length > 0 ? ties.map(ambition => capitalise(ambition) + " (" + getFirstPlaceTie(ambition).map(player => getPlayerTag(player)).join(" and ") + ")").join(", ") : "none") + ".</p>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"arbiterGive\" onclick=\"giveArbiter()\">Give, then score</button><button type=\"button\" class=\"btn btn-outline-secondary w-100 mt-1\" id=\"arbiterNothing\" onclick=\"arbiterGifts = {}; giveArbiter()\">Give nothing</button>", holder, true);
}

function stepArbiter(rivalNumber, type, change) {
    arbiterGifts[rivalNumber] = arbiterGifts[rivalNumber] || {};
    arbiterGifts[rivalNumber][type] = Math.max((arbiterGifts[rivalNumber][type] || 0) + change, 0);
    showArbiterWindow();
}

function giveArbiter() {
    const holder = getGuildCardHolder(222);
    campaign.arbiterDone = campaign.act + ":" + roundNumber;
    const lines = [];
    Object.entries(arbiterGifts).forEach(([number, gifts]) => Object.entries(gifts).forEach(([type, count]) => {
        if (count > 0) { lines.push(applyArbiterGift(holder, getPlayer(Number(number)), type, count)); }
    }));
    arbiterGifts = {};
    SaveAllSettings();
    if (lines.length == 0) { finishArbiter(); return; }
    setCampaignWindow("The Arbiter", "<p class=\"mb-1\">The app has changed the panels. On the table:</p>" + lines.map(line => getTickStep(line)).join("")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"finishArbiter()\">Next: scoring</button>", holder);
}
// The Overlord (Act III, its review 2026-12-18): Rule by Fear Alone counts 1 for each resource type it holds that matches
// its Outrage, Control by Fear Alone 2 for each planet type it controls that does, at the end of each chapter. With one
// Outrage that's 3 a chapter at most, short of 20. A new Outrage comes from destroying a Rival's city, so it weighs that
// city's Outrage as a gain while the ones it has can't complete its objective in the chapters left, less what Reach
// Rejects Overlord (Edict 65) would take from it

const overlordFate = 17;
const overlordWeights = { step: 1, power: 0.25, planet: 2, tax: 1 };

function getOverlordChaptersLeft() {
    return Math.max(chaptersInAct[3] - roundNumber + 1, 0);
}

function getOverlordCeiling(player, types) {
    // The most the objective can still advance with these Outrage types: 3 for each, each chapter left
    return types.length * 3 * getOverlordChaptersLeft();
}

function getOverlordOutrageGain(player, resource) {
    // A new Outrage type to a bot Overlord, as building values (battle.js getBuildingValue). 0 when it doesn't need one
    if (campaign == null || campaign.act != 3 || player == null || player.isHuman || !hasFate(player, overlordFate)) { return 0; }
    const state = getCampaignPlayer(player), outraged = player.outraged || [];
    if (state == null || state.objective == null || state.objective <= 0 || outraged.includes(resource)) { return 0; }
    const left = getOverlordChaptersLeft(), short = state.objective - getOverlordCeiling(player, outraged);
    if (left == 0 || short <= 0) { return 0; }
    // Up to 3 a chapter: 1 for holding one, 2 for a planet of that type to control
    const planets = getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource).length;
    const steps = Math.min((1 + (planets > 0 ? 2 : 0)) * left, short);
    const loss = (overlordOutrageLoss[Math.min(outraged.length + 1, 5)] || 0) - (overlordOutrageLoss[Math.min(outraged.length, 5)] || 0);
    return Math.max(steps * overlordWeights.step - loss * left * overlordWeights.power, 0);
}

registerCampaignHook("outrageGain", (player, resource) => {
    const gain = getOverlordOutrageGain(player, resource);
    return gain > 0 ? gain : undefined;
});

function getOverlordCities(player, rival) {
    // A Rival's cities on planets of a type it would gain from being Outraged on, where it can battle them
    return getSystemIds().filter(id => isPlanet(id) && getBuildings(id, rival.number, "city").length > 0 && getOverlordOutrageGain(player, getPlanetResource(id)) > 0
        && canBattleIn(id, player.number, rival.number) && (getShips(id, player.number).fresh > 0 || getMoveSources(player, id).some(from => getShips(from, player.number).fresh > 0)));
}

registerCampaignHook("battleReason", (player, rival) => {
    // Reason enough to battle this Rival (boardbot.js getUsefulRivalBattle)
    if (!hasFate(player, overlordFate) || player.isHuman || campaign.act != 3 || typeof rival.number != "number") { return undefined; }
    const id = getOverlordCities(player, rival)[0];
    return id == null ? undefined : "to destroy Player " + rival.number + "'s city on a " + preludeResourceNames[getPlanetResource(id)] + " planet: that Outrage counts for its objective (Rule and Control by Fear Alone)";
});

registerCampaignHook("battleSiteBonus", (player, rival, id) => {
    // Which system: a city whose Outrage it wants (boardbot.js getBattleSystem)
    if (!hasFate(player, overlordFate) || player.isHuman || campaign.act != 3 || rival == null || typeof rival.number != "number") { return undefined; }
    if (!isPlanet(id) || getBuildings(id, rival.number, "city").length == 0) { return undefined; }
    const gain = getOverlordOutrageGain(player, getPlanetResource(id));
    return gain > 0 ? gain : undefined;
});

registerCampaignHook("battleSite", (player, rival) => {
    // A: the city to Move to for this battle, the one its Outrage is worth most (boardbot.js chooseBoardMoveAny)
    if (!hasFate(player, overlordFate) || player.isHuman || campaign.act != 3 || rival == null || typeof rival.number != "number") { return undefined; }
    const best = getOverlordCities(player, rival).sort((a, b) => getOverlordOutrageGain(player, getPlanetResource(b)) - getOverlordOutrageGain(player, getPlanetResource(a)))[0];
    return best != null ? best : undefined;
});

function getOverlordSetupType(player) {
    // The setup's one Outrage: a type it can count, so a planet of it to control and a city to tax for it, then
    // the type that costs it least, then the one with most planets
    const n = player.number, w = overlordWeights;
    const planets = resource => getSystemIds().filter(id => isPlanet(id) && getPlanetResource(id) == resource);
    const worth = resource => (planets(resource).some(id => getChapterController(id) == n) ? w.planet : 0)
        + (getTaxableCities(n).some(city => city.resource == resource && !city.slot) ? w.tax : 0) - getOutrageTypeCount(player, resource);
    return preludeResources.slice().sort((a, b) => worth(b) - worth(a) || planets(b).length - planets(a).length)[0];
}

