// Blighted Reach campaign (#85): the Steward's Edicts and Court cards (Fate 1), as their cards say.
// - Imperial Quorum (Edict 02, Act II on): the First Regent collects the Demand; the Regent with the
//   most starports may take the Imperial Action; the Regent with the most cities may change the Policy
// - Govern with Authority (Edict 03, Act III): Outlaws with a city or Flagship the Empire controls pay the
//   Demand too, and the Imperial Actions are stronger (endofround.js asks governsWithAuthority)
// - Imperial Sponsor (Edict 05, Act III): the Sponsored token on an undeclared ambition, and what
//   declaring it gives
// - Tax Collectors (301), Hunter Squads (302) and Council Insiders (304)
// - where a bot Steward takes Imperial ships: new clusters in Act II, Outlaws' cities in Act III
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const quorumEdict = 2, sponsorEdict = 5;
const taxCollectorsNumber = 301, hunterSquadsNumber = 302, councilInsidersNumber = 304;

function hasQuorum() { return campaign != null && (campaign.edicts || []).includes(quorumEdict); }

function governsWithAuthority() { return campaign != null && campaign.act == 3 && (campaign.edicts || []).includes(sponsorEdict); }

function getGovernName() { return governsWithAuthority() ? "Govern with Authority" : "Govern the Imperial Reach"; }

// The Demand: who else pays, and which pieces count

function owesAsOutlaw(player) {
    // "each Outlaw with a Loyal city or Flagship controlled by the Empire"
    return governsWithAuthority() && !isRegent(player)
        && getSystemIds().some(id => isEmpireControlled(id) && (getBuildings(id, player.number, "city").length > 0 || hasFlagshipAt(id, player.number)));
}

function getPolicyDemandWords(policy) {
    const base = policyDemands[policy].words;
    return governsWithAuthority() ? base + ", and from each Outlaw with a city or Flagship the Empire controls" : base;
}

function getPolicyActionWords(policy) {
    if (!governsWithAuthority()) { return policyActions[policy]; }
    return {
        peace: "Celebrate Regency: each Regent gains <b>double</b> their bonus city Power on uncovered city slots.",
        escalation: "Requisition Ships: place <b>4</b> fresh Imperial ships in an Empire-controlled system (if none, at a Loyal starport).",
        war: "Distribute Arms: give 1 Weapon <b>and any 1 resource</b> to each Regent from the supply (if it's empty, from the Imperial Trust)."
    }[policy];
}

function getRequisitionCount() { return governsWithAuthority() ? 4 : 2; }

function getRegencyBonus(player) { return getCityBonus(player) * (governsWithAuthority() ? 2 : 1); }

function getWarPiece(player) {
    // A Policy of War takes a Trophy or Captive, "but not Imperial or Regent pieces". The app knows how many of
    // each player's pieces are out, not who holds them: { kind, ask } (ask: it can't tell), or null for none
    const others = players.filter(other => other !== player && typeof other.number == "number");
    const out = (list, keys) => list.reduce((total, other) => total + keys.reduce((sum, key) => sum + (other[key] || 0), 0), 0);
    const regents = others.filter(isRegent), outlaws = others.filter(other => !isRegent(other));
    const blight = getBlightTrophies(player);
    const kinds = [
        { kind: "trophies", bad: (campaign.imperialTrophies || 0) + out(regents, trophyOwnerKeys), good: blight + out(outlaws, trophyOwnerKeys), sure: blight > 0 },
        { kind: "captives", bad: out(regents, ["agentsCaptive"]), good: out(outlaws, ["agentsCaptive"]), sure: false }
    ].map(item => ({ kind: item.kind, count: getSpendable(player, item.kind), sure: item.sure || getSpendable(player, item.kind) > item.bad, maybe: item.good > 0 }))
        .filter(item => item.count > 0).sort((a, b) => b.count - a.count);
    const sure = kinds.find(item => item.sure), maybe = kinds.find(item => item.maybe);
    return sure != null ? { kind: sure.kind, ask: false } : maybe != null ? { kind: maybe.kind, ask: true } : null;
}

function getSegmentChoice(name, value, label, note, checked) {
    return "<input type=\"radio\" class=\"btn-check\" name=\"" + name + "\" id=\"" + name + "_" + value + "\" value=\"" + value + "\"" + (checked ? " checked" : "") + ">"
        + "<label class=\"btn btn-outline-secondary\" for=\"" + name + "_" + value + "\">" + label + (note != "" ? "<small>" + note + "</small>" : "") + "</label>";
}

function getCheckedValue(name) {
    const checked = document.querySelector("input[name=" + name + "]:checked");
    return checked != null ? checked.value : null;
}

function getWarPieceChoicesHtml(plan) {
    // Whose piece it is, when the app can't tell
    return plan.filter(item => item.ask).map(item => "<div class=\"turnsection\"><div class=\"turnlabel\">Player " + item.player.number + "'s " + getDemandWord(item.kind) + "</div>"
        + "<p class=\"small mb-2\">War doesn't take Imperial or Regent pieces. Does Player " + item.player.number + " have a " + getDemandWord(item.kind) + " that isn't one?</p><div class=\"brseg\">"
        + getSegmentChoice("warPiece" + item.player.number, "yes", "Yes", "Take 1", true) + getSegmentChoice("warPiece" + item.player.number, "no", "None", "1 agent as a Favor", false) + "</div></div>").join("");
}

function isWarPieceRefused(item) { return item.ask === true && getCheckedValue("warPiece" + item.player.number) == "no"; }

function getDemandStep(firstRegent, item) {
    // A line to tick off for what one player pays
    const boxes = item.kind == "trophies" || item.kind == "captives";
    return getTickStep(item.kind != null
        ? getStepLine(getGameIcon(item.kind), getPlayerTag(item.player) + " <b>gives 1 " + getDemandWord(item.kind) + "</b>" + (boxes ? " to Player " + firstRegent.number : " to the Imperial Trust") + (isRegent(item.player) ? "" : " (an Outlaw)"))
        : item.favor ? getStepLine("<i class=\"bi bi-person-fill\"></i>", getPlayerTag(item.player) + " has none: <b>1 agent</b> to Player " + firstRegent.number + " as a Favor")
        : getStepLine("<i class=\"bi bi-dash-circle\"></i>", getPlayerTag(item.player) + " (First Regent) has none to add"));
}

// The Imperial Action, for whoever takes it. What it does is worked out first, so a window can list it
// before it's carried out: [{ player, power } | { player, resource, from } | { system, count }]

function getArmsResource(player, left, trust) {
    // Distribute Arms with Authority: any 1 resource, the one it needs most
    return trustResources.filter(resource => left[resource] > 0 || trust[resource] > 0)
        .sort((a, b) => getResourceNeed(player, b) - getResourceNeed(player, a) || player[a + "Value"] - player[b + "Value"])[0] || null;
}

function getSupplyCounts() { return Object.fromEntries(trustResources.map(resource => [resource, getResourceSupply(resource)])); }

function getActionSteps(actor, policy = campaign.policy, choices = {}) {
    const regents = players.filter(isRegent);
    if (policy == "peace") { return regents.filter(player => getRegencyBonus(player) > 0).map(player => ({ player: player, power: getRegencyBonus(player) })); }
    if (policy == "war") {
        const left = getSupplyCounts(), trust = { ...campaign.trust }, steps = [];
        const give = (player, resource, open = false) => {
            const from = resource == null ? null : left[resource] > 0 ? left : trust[resource] > 0 ? trust : null;
            if (from == null) { return; }
            from[resource] -= 1;
            steps.push({ player: player, resource: resource, from: from === left ? "supply" : "trust", open: open });
        };
        regents.forEach(player => {
            give(player, "weapons");
            if (governsWithAuthority()) { give(player, choices[player.number] || getArmsResource(player, left, trust), player.isHuman && choices[player.number] == null); }
        });
        return steps;
    }
    // A human player's go where they choose, in a window after this one (system null)
    const places = getRequisitionPlaces(actor), count = Math.min(getRequisitionCount(), getImperialSupply());
    return count > 0 && places.length > 0 ? [{ system: actor.isHuman ? null : chooseRequisitionSystem(actor), count: count }] : [];
}

function getActionStepParts(step) {
    // [icon, html] of one thing the Imperial Action does
    if (step.power != null) { return [getGameIcon("power"), getPlayerTag(step.player) + " <b>gains " + step.power + " Power</b>"]; }
    // A human player's free resource, picked under the list (getArmsChoicesHtml)
    if (step.open) { return ["<i class=\"bi bi-plus-circle\"></i>", getPlayerTag(step.player) + " <b>gains 1 resource</b> you pick below"]; }
    if (step.resource != null) { return [getGameIcon(step.resource), getPlayerTag(step.player) + " <b>gains 1 " + preludeResourceNames[step.resource] + "</b> from the " + (step.from == "trust" ? "Imperial Trust" : "supply")]; }
    const ships = "<b>" + step.count + " fresh Imperial ship" + (step.count == 1 ? "" : "s") + "</b>";
    return [getGameIcon("imperial"), step.system == null ? ships + ": you choose where next" : ships + " at " + getSystemChip(step.system)];
}

function getNoActionText(policy = campaign.policy) {
    return { peace: "No Regent has an uncovered city slot with a bonus: no Power gained", war: "There are no Weapons left to give", escalation: getImperialSupply() == 0 ? "The Empire has no ships left to place" : "There's nowhere to place Imperial ships" }[policy];
}

function getActionTicks(actor) {
    const steps = getActionSteps(actor);
    return steps.length == 0 ? getTickStep(getStepLine("<i class=\"bi bi-dash-circle\"></i>", getNoActionText())) : steps.map(step => getTickStep(getStepLine(...getActionStepParts(step)))).join("");
}

function getArmsChoices() {
    // Human Regents' choices of resource (getArmsChoicesHtml)
    return Object.fromEntries(players.filter(player => player.isHuman && isRegent(player)).map(player => [player.number, getCheckedValue("armsGain" + player.number)]).filter(([, resource]) => resource != null));
}

function getArmsChoicesHtml() {
    // Distribute Arms with Authority: which resource each human Regent takes
    if (!governsWithAuthority() || campaign.policy != "war") { return ""; }
    const left = getSupplyCounts();
    return players.filter(player => player.isHuman && isRegent(player)).map(player => "<div class=\"turnsection\"><div class=\"turnlabel\">Distribute Arms</div><p class=\"small mb-2\">" + getPlayerTag(player) + " gains 1 Weapon and any 1 resource. Which one?</p>"
        + getResourceChoicesHtml("armsGain" + player.number, trustResources.filter(resource => left[resource] > 0 || campaign.trust[resource] > 0), getArmsResource(player, left, campaign.trust)) + "</div>").join("");
}

function getResourceChoicesHtml(name, resources, checked) {
    // Resources as icons with their names, one chosen
    return "<div class=\"stewardpick\">" + resources.map(resource => getSegmentChoice(name, resource, resource == "none" ? "<i class=\"bi bi-dash-circle\"></i>" : getGameIcon(resource), resource == "none" ? "None" : preludeResourceNames[resource], resource == checked)).join("") + "</div>";
}

function takeImperialAction(actor, notes, line) {
    // Carries it out. True if a human player chooses next where Imperial ships go
    const steps = getActionSteps(actor, campaign.policy, getArmsChoices());
    if (steps.length == 0) { line("<i class=\"bi bi-dash-circle\"></i>", getNoActionText()); notes.push(getNoActionText()); }
    steps.forEach(step => {
        if (step.power != null) {
            setPlayerPower(step.player, step.player.powerValue + step.power);
            notes.push("Player " + step.player.number + " gains " + step.power + " Power");
        } else if (step.resource != null) {
            if (step.from == "trust") { campaign.trust[step.resource] -= 1; }
            adjustCounter(step.player, step.resource, 1);
            notes.push("Player " + step.player.number + " gains 1 " + preludeResourceNames[step.resource] + (step.from == "trust" ? " from the Trust" : ""));
        } else if (step.system != null) {
            const imperial = getImperial(step.system);
            setImperial(step.system, imperial.fresh + step.count, imperial.damaged);
            notes.push("Player " + actor.number + " places " + step.count + " fresh Imperial ship" + (step.count == 1 ? "" : "s") + " at " + getSystemName(step.system) + (step.count < getRequisitionCount() ? ", all that's left" : ""));
            imperialShipsPlaced(step.count, "Requisition Ships");
        }
        line(...getActionStepParts(step));
    });
    // A bot with no room returns what it needs least (#167)
    [...new Set(steps.filter(step => step.resource != null).map(step => step.player))].forEach(player => {
        const room = returnOverCapacity(player);
        if (room != null) { notes.push(room); line("<i class=\"bi bi-arrow-return-left\"></i>", tagPlayerNames(room)); }
    });
    return steps.some(step => step.count != null && step.system == null);
}

function getActionWorth(player, policy) {
    // What the Imperial Action is worth to it, against the best a Rival Regent gains: { value, note }
    const w = policyWeights, rivals = players.filter(other => other !== player && isRegent(other));
    if (policy == "peace") {
        const mine = isRegent(player) ? getRegencyBonus(player) : 0, best = Math.max(0, ...rivals.map(getRegencyBonus));
        return { value: mine - best, note: mine == 0 && best == 0 ? "Celebrate Regency gives no one any Power yet (no uncovered city slots with a bonus)"
            : "Celebrate Regency gives it " + mine + " Power" + (rivals.length > 0 ? ", and its Rival Regents up to " + best : "") };
    }
    if (policy == "war") {
        const mine = w.weapon[getResourceNeed(player, "weapons")], best = Math.max(0, ...rivals.map(rival => w.weapon[getResourceNeed(rival, "weapons")]));
        return { value: mine - best, note: "Distribute Arms gives every Regent a Weapon" + (governsWithAuthority() ? " and any 1 resource" : "") + (getResourceNeed(player, "weapons") == 2 ? ", and it wants one" : "") };
    }
    // Imperial ships help a Regent most against Outlaws
    const outlaws = players.some(other => other !== player && !isRegent(other)), count = getRequisitionCount();
    return { value: (w.escalation + (outlaws ? w.escalationOutlaw : 0)) * count / 2, note: "Requisition Ships adds " + count + " Imperial ships" + (outlaws ? ", which defend it against Outlaws" : "") };
}

function getPolicyBox(policy = campaign.policy) {
    return "<div class=\"policy\"><b class=\"t\">" + policyNames[policy] + "</b><br><b>Demand:</b> " + getPolicyDemandWords(policy) + ".<br><b>Action:</b> " + getPolicyActionWords(policy) + "</div>";
}

// Imperial Quorum

function getBuiltCount(player, kind) {
    // On the map and on its Flagship board ("do include cities and starports on Flagship boards")
    const onFlagship = player.flagship == null ? 0 : Object.values(player.flagship.slots).reduce((total, slot) => total + ["armor", "upgrade"].filter(part => slot[part] != null && slot[part].kind == kind).length, 0);
    return getBoardBuildings(player.number, kind).length + onFlagship;
}

function getQuorumLeader(kind) {
    // { player, count, tied }: the Regent with the most built. player is null on a tie
    const regents = players.filter(isRegent).map(player => ({ player: player, count: getBuiltCount(player, kind) })).sort((a, b) => b.count - a.count);
    if (regents.length == 0) { return { player: null, count: 0, tied: [] }; }
    const tied = regents.filter(item => item.count == regents[0].count).map(item => item.player);
    return { player: tied.length == 1 ? tied[0] : null, count: regents[0].count, tied: tied };
}

function isActionTaken() {
    // For the bots' choices: with Quorum, no one takes the Imperial Action on a tie
    return !hasQuorum() || getQuorumLeader("starport").player != null;
}

function wantsQuorumAction(player) {
    // A bot takes it unless it helps a Rival Regent more
    const worth = getActionWorth(player, campaign.policy).value;
    return getActionSteps(player).length > 0 && (worth > 0 || (worth == 0 && campaign.policy == "war"));
}

function getPolicyWorthTo(player, policy) {
    // What a Policy is worth to any player: the First Regent's own reckoning, or what the Edicts do to the others
    if (isFirstRegent(player)) { return getPolicyValue(player, policy).value; }
    const before = campaign.policy;
    campaign.policy = policy;
    // What its Fate makes it worth too: the Steward's objective counts the Trust whoever is First Regent
    const fate = getSteerPolicyBonus(player, policy, getDemandPlan(policy));
    try { return getEdictsFactors(player).reduce((total, factor) => total + factor.value, 0) + (fate != null ? fate.value : 0); } finally { campaign.policy = before; }
}

function getQuorumPolicy(player) {
    // A bot's new Policy, or null to keep this one
    const options = Object.keys(policyNames).filter(policy => policy != campaign.policy && !(policy == "war" && hasOathOfPeace(player)))
        .map(policy => ({ policy: policy, value: getPolicyWorthTo(player, policy) })).sort((a, b) => b.value - a.value);
    return getPolicyFutureCount() > 0 && options[0].value > getPolicyWorthTo(player, campaign.policy) + policyWeights.changeMargin ? options[0].policy : null;
}

function getQuorum() {
    // Who does what. Oath of Peace: the Peacekeeper can't enforce War
    const first = getPlayer(campaign.firstRegent), starports = getQuorumLeader("starport"), cities = getQuorumLeader("city");
    const oath = player => player != null && campaign.policy == "war" && hasOathOfPeace(player);
    return { first: first, starports: starports, cities: cities, plan: oath(first) ? [] : getDemandPlan(), demandOath: oath(first),
        actor: oath(starports.player) ? null : starports.player, actorOath: oath(starports.player), chooser: cities.player };
}

function showQuorum() {
    const quorum = getQuorum(), first = quorum.first, actor = quorum.actor, chooser = quorum.chooser;
    const part = (title, who, html) => "<div class=\"turnsection\"><div class=\"turnlabel\">" + title + "</div><p class=\"mb-1\">" + who + "</p>" + html + "</div>";
    const name = player => getPlayerTag(player) + (player.isHuman ? "" : " (bot)");
    const tie = (leader, what) => leader.tied.map(getPlayerTag).join(" and ") + " tie for the most " + what + " (" + leader.count + " each): <b>skipped</b>.";
    let html = part("First: collect the Demand", name(first) + " is First Regent" + (quorum.demandOath ? ". <b>Oath of Peace:</b> it can't enforce War, so nothing is collected." : " and collects it:"),
        quorum.demandOath ? "" : quorum.plan.length == 0 ? "<p class=\"small mb-0\">No one has to pay.</p>" : quorum.plan.map(item => getDemandStep(first, item)).join(""))
        + getWarPieceChoicesHtml(quorum.plan) + getOutlawChoicesHtml(first, quorum.plan);
    const second = "Second: the Imperial Action";
    if (actor == null) {
        html += part(second, quorum.actorOath ? name(quorum.starports.player) + " has the most starports, but its <b>Oath of Peace</b> rules out War: <b>skipped</b>." : tie(quorum.starports, "starports"), "");
    } else {
        const who = name(actor) + " has the most starports (" + quorum.starports.count + ")";
        if (actor.isHuman) {
            html += part(second, who + " and <b>may</b> take it:", "<div class=\"brseg\">" + getSegmentChoice("quorumAction", "yes", "Take it", "", true) + getSegmentChoice("quorumAction", "no", "Skip it", "", false) + "</div>");
        } else if (wantsQuorumAction(actor)) { html += part(second, who + " and <b>takes it</b>:", getActionTicks(actor)); }
        else { html += part(second, who + " and <b>skips it</b>: " + (getActionSteps(actor).length == 0 ? getNoActionText() : getActionWorth(actor, campaign.policy).note) + ".", ""); }
        if (actor.isHuman || wantsQuorumAction(actor)) { html += getArmsChoicesHtml(); }
    }
    const third = "Third: change the Policy";
    roundEvent.quorumPolicy = null;
    if (chooser == null) { html += part(third, tie(quorum.cities, "cities"), ""); }
    else {
        const who = name(chooser) + " has the most cities (" + quorum.cities.count + ")";
        if (chooser.isHuman) {
            const allowed = Object.keys(policyNames).filter(policy => policy == campaign.policy || !(policy == "war" && hasOathOfPeace(chooser))).sort((a, b) => Number(b == campaign.policy) - Number(a == campaign.policy));
            html += part(third, who + " and <b>may</b> change it, for next time:", "<div class=\"brseg brseg3\">"
                + allowed.map(policy => getSegmentChoice("quorumPolicy", policy, capitalise(policy), policy == campaign.policy ? "Keep it" : "Change to it", policy == campaign.policy)).join("") + "</div>");
        } else {
            roundEvent.quorumPolicy = getQuorumPolicy(chooser);
            html += part(third, who + (roundEvent.quorumPolicy != null ? " and <b>changes</b> it:" : " and <b>keeps</b> this one."), roundEvent.quorumPolicy != null ? getTickStep(getStepLine(...getPolicyStepParts(roundEvent.quorumPolicy))) : "");
        }
    }
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">02 &middot; Imperial Quorum</div>" + getPolicyBox() + "<p class=\"small mt-2 mb-0\">It takes the place of Edict 03, " + getGovernName() + ".</p></div>" + html
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"quorumGo\" onclick=\"enforceQuorum()\">OK: carry it out</button>", first, true);
}

function getPolicyStepParts(policy) { return ["<i class=\"bi bi-arrow-repeat\"></i>", "Put <b>" + policyNames[policy] + "</b> on top, for next time"]; }

function enforceQuorum() {
    const quorum = getQuorum(), notes = [], lines = [];
    const line = (icon, html) => lines.push(getStepLine(icon, html));
    const acts = quorum.actor != null && (quorum.actor.isHuman ? getCheckedValue("quorumAction") != "no" : wantsQuorumAction(quorum.actor));
    const chosen = quorum.chooser == null ? null : quorum.chooser.isHuman ? getCheckedValue("quorumPolicy") : roundEvent.quorumPolicy;
    // Listed again once carried out when a human player chose something; the bots' part was listed before
    const humanChose = [quorum.first, quorum.actor, quorum.chooser].some(player => player != null && player.isHuman) || document.querySelector("#campaignBody input[type=radio]") != null;
    collectDemand(quorum.first, quorum.plan, notes, line);
    const placing = acts ? takeImperialAction(quorum.actor, notes, line) : false;
    if (chosen != null && chosen != campaign.policy) {
        campaign.policy = chosen;
        line(...getPolicyStepParts(chosen));
        notes.push(policyNames[chosen] + " goes on top");
    }
    roundEvent.quorumPolicy = null;
    players.forEach(showCampaignPanel);
    if (humanChose && lines.length > 0) {
        roundEvent.enforced = { lines: lines, requisition: placing, by: placing ? quorum.actor.number : null, quorum: true };
        showEnforced(roundEvent.enforced);
        return;
    }
    SaveAllSettings();
    if (notes.length > 0) { showMessageToast("Imperial Quorum", notes.join("<br>")); }
    afterGovern();
}

// Govern with Authority: the First Regent picks the Policy on top in the Act III setup

function chooseAuthorityPolicy(firstRegent) {
    return Object.keys(policyNames).filter(policy => !(policy == "war" && hasOathOfPeace(firstRegent)))
        .map(policy => ({ policy: policy, value: getPolicyValue(firstRegent, policy).value })).sort((a, b) => b.value - a.value)[0].policy;
}

function showAuthoritySetup(firstRegent) {
    const row = policy => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"authority_" + policy + "\" onclick=\"pickAuthorityPolicy('" + policy + "')\"" + (policy == "war" && hasOathOfPeace(firstRegent) ? " disabled" : "") + "><b>" + policyNames[policy] + "</b>"
        + "<small class=\"d-block\"><b>Demand:</b> " + policyDemands[policy].words + ".</small><small class=\"d-block\"><b>Action:</b> " + getPolicyActionWords(policy) + "</small></button>";
    showCampaignWindow("Edict: Govern with Authority", "<p class=\"mb-2\">" + getPlayerTag(firstRegent) + " is First Regent and picks the Policy that goes on top. <b>Outlaws</b> with a city or Flagship the Empire controls now pay the Demand too.</p>"
        + "<div class=\"d-grid gap-2\">" + Object.keys(policyNames).map(row).join("") + "</div>", firstRegent, true);
}

function pickAuthorityPolicy(policy) {
    campaign.policy = policy;
    showMessageToast("Govern with Authority", "Put " + policyNames[policy] + " on top.");
    closeCampaignWindow();
    whenWindowsClosed(finishSetupStep);
}

// Imperial Sponsor

function getSponsorWorth(player, ambition) {
    // How far ahead of its best Rival it is for this ambition: the one it's likeliest to declare itself
    const count = other => ambitionResources[ambition](other);
    return count(player) - Math.max(0, ...players.filter(other => other !== player).map(count));
}

function getSponsorGift(player) {
    // A bot First Regent adds a resource when its Fate wants the Trust full: the Steward's grand ambition
    // wants more there than the chapter, this one and the next. The one it needs least
    if (!hasFate(player, 1) || getTrustTotal() >= Math.min(roundNumber + 2, (chaptersInAct[3] || 4) + 1)) { return null; }
    return trustResources.filter(resource => getSpendable(player, resource) > 0)
        .sort((a, b) => getResourceNeed(player, a) - getResourceNeed(player, b) || getSpendable(player, b) - getSpendable(player, a))[0] || null;
}

function getSponsorSeal() { return "<span class=\"idealbadge sponsor\" title=\"Sponsored\"><i class=\"bi bi-award-fill\"></i></span>"; }

function showImperialSponsor() {
    const first = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    const intro = "<p class=\"small mb-2\">Whoever <b>declares</b> the Sponsored ambition takes 1 resource from the Imperial Trust and gains the Power for second place on its marker. An Outlaw who does becomes a Regent.</p>";
    if (first == null) { showEdictSteps("05", "Imperial Sponsor", "<p class=\"mb-0\">There's no First Regent, so no one sponsors an ambition.</p>", []); return; }
    const open = ambitions.filter(ambition => !declaredAmbitions.includes(ambition));
    const now = open.includes(campaign.sponsored) ? campaign.sponsored : null;
    if (first.isHuman && (roundEvent.edictResults || {})[sponsorEdict] == null) {
        const held = trustResources.filter(resource => getSpendable(first, resource) > 0);
        showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">05 &middot; Imperial Sponsor</div>" + intro
            + "<p class=\"mb-1\">" + getPlayerTag(first) + " is First Regent. Which undeclared ambition gets the <b>Sponsored token</b>?</p><div class=\"stewardpick\">"
            + open.map((ambition, index) => getSegmentChoice("sponsorAmbition", ambition, getGameIcon(ambition), capitalise(ambition) + (ambition == now ? " (now)" : ""), now != null ? ambition == now : index == 0)).join("") + "</div></div>"
            + "<div class=\"turnsection\"><div class=\"turnlabel\">You may add 1 resource to the Imperial Trust</div><p class=\"small mb-2\">The Trust holds " + getTrustTotal() + " now.</p>"
            + getResourceChoicesHtml("sponsorGift", ["none"].concat(held), "none") + "</div>"
            + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"sponsorGo\" onclick=\"applyHumanSponsor()\">OK: carry it out</button>", first, true);
        return;
    }
    const result = getEdictResult(sponsorEdict, () => {
        const ambition = open.slice().sort((a, b) => getSponsorWorth(first, b) - getSponsorWorth(first, a) || Number(b == now) - Number(a == now))[0];
        return applySponsor(first, ambition, getSponsorGift(first));
    });
    showEdictSteps("05", "Imperial Sponsor", intro + "<p class=\"mb-0\">" + getPlayerTag(first) + " is First Regent.</p>", getSponsorLines(first, result), first);
}

function applyHumanSponsor() {
    const first = getPlayer(campaign.firstRegent), ambition = getCheckedValue("sponsorAmbition"), gift = getCheckedValue("sponsorGift");
    getEdictResult(sponsorEdict, () => applySponsor(first, ambition, gift == "none" ? null : gift));
    showImperialSponsor();
}

function applySponsor(first, ambition, gift) {
    const kept = campaign.sponsored == ambition;
    campaign.sponsored = ambition;
    if (gift != null) { adjustCounter(first, gift, -1); campaign.trust[gift] += 1; }
    players.forEach(showCampaignPanel);
    updateAmbitionsDisplay();
    return { ambition: ambition, gift: gift, kept: kept };
}

function getSponsorLines(first, result) {
    return [getStepLine(getSponsorSeal(), "The <b>Sponsored token</b> " + (result.kept ? "stays on" : "goes on") + " <b>" + capitalise(result.ambition) + "</b>")]
        .concat(result.gift != null ? [getStepLine(getGameIcon(result.gift), getPlayerTag(first) + " adds <b>1 " + preludeResourceNames[result.gift] + "</b> to the Imperial Trust")] : []);
}

registerCampaignHook("ambitionsShown", () => {
    if (campaign == null || campaign.sponsored == null) { return undefined; }
    document.querySelectorAll("#ambitionTrack .ambitionchip[data-ambition=\"" + campaign.sponsored + "\"]").forEach(chip => chip.insertAdjacentHTML("beforeend", getSponsorSeal().replace("idealbadge", "idealbadge onchip")));
    return undefined;
});

registerCampaignHook("declareNote", ambition => campaign != null && campaign.sponsored == ambition ? getSponsorSeal() + " <b>Sponsored:</b> take 1 from the Imperial Trust, and gain " + (getNextAmbitionMarker() || [0, 0])[1] + " Power now" : undefined);

registerCampaignHook("declareBonus", (player, ambition) => campaign != null && campaign.sponsored == ambition ? 1 : undefined);

registerCampaignHook("ambitionDeclared", player => {
    const at = declaredAmbitions.length - 1;
    if (campaign.sponsored == null || declaredAmbitions[at] != campaign.sponsored) { return undefined; }
    const index = getAmbitionMarkerIndexes()[at], power = getRoundMarkers(roundNumber)[index][1];
    const paid = { ambition: campaign.sponsored, marker: index, player: player.number, power: power, regent: !isRegent(player), resource: null };
    campaign.sponsored = null;
    campaign.sponsorPaid = paid;
    setPlayerPower(player, player.powerValue + power);
    if (paid.regent) { applyTitle(player.number, "regent"); }
    const inTrust = trustResources.filter(resource => campaign.trust[resource] > 0)
        .sort((a, b) => getResourceNeed(player, b) - getResourceNeed(player, a) || campaign.trust[b] - campaign.trust[a]);
    const choosing = player.isHuman && inTrust.length > 1;
    if (inTrust.length > 0 && !choosing) { takeSponsorResource(inTrust[0]); }
    players.forEach(showCampaignPanel);
    updateAmbitionsDisplay();
    queueLeaderWindow(() => showSponsorDeclared(choosing ? inTrust : []));
    return undefined;
});

function takeSponsorResource(resource) {
    const paid = campaign.sponsorPaid, player = getPlayer(paid.player);
    campaign.trust[resource] -= 1;
    adjustCounter(player, resource, 1);
    paid.resource = resource;
    paid.returned = returnOverCapacity(player);
}

function showSponsorDeclared(choices) {
    const paid = campaign.sponsorPaid;
    if (paid == null) { return; }
    const player = getPlayer(paid.player), choosing = choices.length > 0 && paid.resource == null;
    const lines = [getStepLine(getGameIcon("power"), getPlayerTag(player) + " <b>gains " + paid.power + " Power</b>, for second place on its marker")];
    if (paid.resource != null) { lines.push(getStepLine(getGameIcon(paid.resource), getPlayerTag(player) + " takes <b>1 " + preludeResourceNames[paid.resource] + "</b> from the Imperial Trust")); }
    else if (!choosing) { lines.push(getStepLine("<i class=\"bi bi-dash-circle\"></i>", "The Imperial Trust is empty: no resource")); }
    if (paid.returned != null) { lines.push(getStepLine("<i class=\"bi bi-arrow-return-left\"></i>", tagPlayerNames(paid.returned))); }
    if (paid.regent) { lines.push(getStepLine("<i class=\"bi bi-person-check-fill\"></i>", getPlayerTag(player) + " was an Outlaw: <b>flip their title to Regent</b>")); }
    lines.push(getStepLine(getSponsorSeal(), "The <b>Sponsored token</b> goes back to the First Regent tile"));
    showCampaignWindow("Edict: Imperial Sponsor", "<p class=\"mb-2\">" + getPlayerTag(player) + " declared <b>" + capitalise(paid.ambition) + "</b>, the Sponsored ambition. The app has changed the panels. On the table:</p>" + lines.map(line => getTickStep(line)).join("")
        + (choosing ? "<div class=\"turnsection mt-2\"><div class=\"turnlabel\">Take 1 resource from the Imperial Trust</div>" + getResourceChoicesHtml("sponsorTake", choices, choices[0]) + "</div>" : "")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"sponsorDone\" onclick=\"finishSponsorDeclared()\">OK</button>", player, true);
}

function finishSponsorDeclared() {
    const resource = getCheckedValue("sponsorTake");
    if (resource != null && campaign.sponsorPaid != null && campaign.sponsorPaid.resource == null) { takeSponsorResource(resource); }
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    closeCampaignWindow();
}

registerCampaignHook("ambitionReturned", (ambition, index) => {
    // Declared by mistake, or its declare undone: the Sponsored token and what it gave go back
    const paid = campaign == null ? null : campaign.sponsorPaid;
    if (paid == null || paid.ambition != ambition || (index != null && paid.marker != index)) { return undefined; }
    const player = getPlayer(paid.player);
    setPlayerPower(player, player.powerValue - paid.power);
    if (paid.resource != null) { adjustCounter(player, paid.resource, -1); campaign.trust[paid.resource] += 1; }
    if (paid.regent) { applyTitle(player.number, "outlaw"); }
    campaign.sponsored = ambition;
    campaign.sponsorPaid = null;
    players.forEach(showCampaignPanel);
    updateAmbitionsDisplay();
    return undefined;
});

// Only this chapter's declares can be taken back
registerCampaignHook("ambitionsScored", () => { if (campaign != null) { campaign.sponsorPaid = null; } return undefined; });

function getSponsorNote() {
    return campaign.sponsored == null ? null : "<b>Sponsored: " + capitalise(campaign.sponsored) + ".</b> Declaring it gives 1 resource from the Imperial Trust and second place's Power. An Outlaw who does becomes a Regent.";
}

// Tax Collectors: "When you tax an Outlaw's city, you may take the resource from their player board"

function canTaxFromBoard(player, ownerNumber, resource) {
    const owner = typeof ownerNumber == "number" && ownerNumber != player.number ? getPlayer(ownerNumber) : null;
    return owner != null && (player.guildCards || []).includes(taxCollectorsNumber) && !isRegent(owner) && resource != null && getSpendable(owner, resource) > 0;
}

// A bot always does: its Rival loses it too
registerCampaignHook("taxFromOwner", (player, owner, resource) => canTaxFromBoard(player, owner, resource) ? true : undefined);

registerCampaignHook("taxOptions", (player, options) => options.flatMap(option => !option.slot && !option.ruthless && canTaxFromBoard(player, option.owner, option.resource) ? [{ ...option, fromOwner: true }, option] : [option]));

// Hunter Squads: "When attacking an Outlaw in battle, you may reroll assault dice up to your total Weapons
// resources and cards"

registerCampaignHook("assaultRerolls", (attacker, defender) => {
    if (attacker == null || defender == null || typeof attacker.number != "number" || typeof defender.number != "number") { return undefined; }
    return (attacker.guildCards || []).includes(hunterSquadsNumber) && !isRegent(defender) ? getWeaponIcons(attacker) : undefined;
});

function getHunterBattleNote() {
    // The Battle window, for a human attacker: they roll their own dice
    const count = battle.attacker != null && battle.attacker.isHuman ? runCampaignHook("assaultRerolls", battle.attacker, battle.defender) || 0 : 0;
    return count == 0 ? "" : "<div class=\"slotadvice w-100 text-start mt-1\"><b>Hunter Squads</b><div class=\"small\">Player " + battle.defender.number + " is an Outlaw: you may reroll up to <b>" + count + "</b> assault " + (count == 1 ? "die" : "dice") + " (your Weapon icons).</div></div>";
}

// Council Insiders: "When you secure a Guild card, you may flip the Imperial Council to In Session or you may
// influence the Imperial Council if it is already In Session"

registerCampaignHook("afterSecure", (player, card, secured) => {
    if (card.type != "guild" || card.number == councilInsidersNumber || !(player.guildCards || []).includes(councilInsidersNumber) || getCouncilEntry() == null) { return undefined; }
    const decided = isCouncilDecided(), left = getAgentsLeft(player);
    if (!decided && left != null && left <= 0) { return undefined; }
    if (player.isHuman) { queueLeaderWindow(() => showInsiders(player.number)); return undefined; }
    // A bot: flips it when it wants it back, and puts an agent on it while securing it is worth something
    if (decided ? !wouldPetition(player) : (runCampaignHook("marketValue", player, getCouncilEntry()) || 0) <= 0) { return undefined; }
    applyInsiders(player);
    if (secured != null) { secured.lines.push("<b>Council Insiders</b>: " + (decided ? "flip the Imperial Council to In Session" : "put 1 agent on the Imperial Council")); }
    return undefined;
});

function applyInsiders(player) {
    const entry = getCouncilEntry();
    if (isCouncilDecided()) { setCouncilInSession(); } else { entry.agents[player.number] = (entry.agents[player.number] || 0) + 1; }
    SaveAllSettings();
}

function showInsiders(number) {
    const player = getPlayer(number), decided = isCouncilDecided();
    showCampaignWindow("Council Insiders", "<p class=\"mb-2\">You secured a Guild card. The Imperial Council is <b>" + (decided ? "Decided" : "In Session") + "</b>, so you may " + (decided ? "flip it to In Session." : "influence it: put 1 of your agents on it.") + "</p>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mb-2\" id=\"insidersGo\" onclick=\"applyInsiders(getPlayer(" + number + ")); closeCampaignWindow()\">" + (decided ? "Flip it to In Session" : "Put 1 agent on it") + "</button>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary w-100\" id=\"insidersSkip\" onclick=\"closeCampaignWindow()\">Not now</button>", player, true);
}

// Where a bot Steward takes Imperial ships. One fresh Imperial ship gives the Empire control, and each of its
// own ships moving can take one along

function wantsQuorumCity(player) {
    // Act II: one more city gives it the most cities, or ties for the most, so it picks the Policy (or no Rival
    // does), and that fills the Imperial Trust. Not while it has hardly any ships to hold them with
    if (!hasFate(player, 1) || campaign.act != 2 || !hasQuorum() || !isRegent(player) || getBoardShips(player.number) < 3) { return false; }
    const most = Math.max(0, ...players.filter(other => other !== player && isRegent(other)).map(other => getBuiltCount(other, "city")));
    const own = getBuiltCount(player, "city");
    return own <= most && own + 1 >= most;
}

registerCampaignHook("wantsCity", player => wantsQuorumCity(player) ? "For its Fate: the most cities, to pick the Policy (Imperial Quorum)." : undefined);

function getStewardPlan(player) {
    // What its Fate adds to its turn's plan (steering.js): the Council, and a city for Imperial Quorum
    const plan = { influence: { add: 0.25 } };
    const build = wantsQuorumCity(player) ? chooseBoardBuild(player) : null;
    if (build != null && build.kind == "city") { plan.build = { add: 0.5, reason: "a city, to have the most and pick the Policy (Imperial Quorum)" }; }
    return plan;
}

function getStewardGoals(player) {
    // Act II: a system in each cluster the Empire holds nothing in (Expand the Empire counts for the First Regent
    // only). Act III: Outlaws' cities the Empire doesn't control (Entrench the Empire in the Reach)
    if (!hasFate(player, 1) || campaign.act < 2 || !canCommandEmpire(player.number)) { return []; }
    if (campaign.act == 3) {
        const outlaws = players.filter(other => !isRegent(other)).map(other => other.number);
        return getSystemIds().filter(id => !isEmpireControlled(id) && getBuildings(id, null, "city").some(city => outlaws.includes(city.owner)));
    }
    if (!isFirstRegent(player)) { return []; }
    return getSystemIds().filter(id => getSystem(id).imperial != null && getClustersInPlay().includes(Number(getCluster(id)))
        && !getSystemIds().some(other => getCluster(other) == getCluster(id) && isEmpireControlled(other)));
}

function getStewardTarget(player) {
    const goals = getStewardGoals(player);
    if (goals.length == 0) { return null; }
    return { flagship: false, yields: true, test: id => goals.includes(id), why: "", choose: (ok, canTake) => getStewardMove(player, goals, ok, canTake) };
}

function getStewardSpare(from) {
    // The fresh Imperial ships that can leave: not the last one holding what its objective already counts
    const fresh = getSystem(from).imperial != null ? getImperial(from).fresh : 0;
    const needed = campaign.act == 3 ? getBuildings(from, null, "city").some(city => typeof city.owner == "number" && !isRegent(getPlayer(city.owner)))
        : !getSystemIds().some(other => other != from && getCluster(other) == getCluster(from) && isEmpireControlled(other));
    return fresh == 0 ? 0 : needed ? fresh - 1 : fresh;
}

registerCampaignHook("leavesImperial", (player, where) => {
    // Any other Move of its ships leaves the last one there
    if (!hasFate(player, 1) || campaign.act < 2 || (campaign.act == 2 && !isFirstRegent(player))) { return undefined; }
    return Math.min((where.count || 0) + (where.damaged || 0), getImperial(where.from).fresh) > getStewardSpare(where.from) ? true : undefined;
});

function getStewardMove(player, goals, ok, canTake) {
    // { from, to, count, why }: with an Imperial ship it can spare, to the nearest goal; or ships to fetch one
    const n = player.number;
    const reason = id => campaign.act == 3 ? "for its Fate: to bring the Empire to an Outlaw's city at " + getSystemName(id) + " (Entrench the Empire)" : "for its Fate: to bring the Empire into cluster " + getCluster(id) + " (Expand the Empire)";
    const outlaws = players.filter(other => !isRegent(other)).map(other => other.number);
    const spare = from => getStewardSpare(from);
    // Outlaws can attack it there, whatever Imperial ships are with it
    const danger = id => outlaws.reduce((total, number) => total + getShips(id, number).fresh, 0);
    const goalFrom = id => goals.slice().sort((a, b) => getSystemDistance(id, a) - getSystemDistance(id, b) || danger(a) - danger(b))[0];
    const moves = (sources, wanted) => sources.flatMap(from => {
        const count = wanted(from);
        return count < 1 ? [] : getMoveDestinationsWithImperial(from, n, count).filter(to => ok(to) && !isFleetReturn(player, from, to)).map(to => ({ from: from, to: to, count: count }));
    });
    const own = getSystemsWithShips(n).filter(from => canTake(from) > 0);
    const best = moves(own, from => Math.min(canTake(from), spare(from), 2)).map(move => {
        const goal = goalFrom(move.from), after = Math.min(...goals.map(id => getSystemDistance(move.to, id)));
        return { ...move, after: after, gain: getSystemDistance(move.from, goal) - after };
    }).filter(move => move.gain > 0 && danger(move.to) <= move.count * 2).sort((a, b) => a.after - b.after || danger(a.to) - danger(b.to) || b.count - a.count)[0];
    if (best != null) { return { from: best.from, to: best.to, count: best.count, why: reason(goalFrom(best.to)) }; }
    const stores = getSystemIds().filter(id => spare(id) > 0 && getShips(id, n).fresh == 0);
    const fetch = moves(own.filter(from => spare(from) == 0), from => Math.min(canTake(from), 2)).filter(move => stores.includes(move.to) && danger(move.to) == 0)
        .sort((a, b) => getSystemDistance(a.to, goalFrom(a.to)) - getSystemDistance(b.to, goalFrom(b.to)))[0];
    return fetch != null ? { from: fetch.from, to: fetch.to, count: fetch.count, why: reason(goalFrom(fetch.to)) + ": collecting Imperial ships first" } : null;
}

function getStewardRequisition(player, places) {
    // Its Requisition Ships: where its own ships can take them on to a goal, the nearest first
    const goals = getStewardGoals(player);
    if (goals.length == 0) { return null; }
    const near = id => Math.min(...goals.map(goal => getSystemDistance(id, goal)));
    return places.filter(id => getShips(id, player.number).fresh > 0).sort((a, b) => near(a) - near(b))[0] || null;
}
