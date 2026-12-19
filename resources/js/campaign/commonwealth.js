// Blighted Reach campaign: the Founder's Commonwealth (Fate 2, Acts II and III; mock-ups L1-L4,
// 2026-12-12). Commonwealth Membership: everyone starts as a Member; a Member who harms a Free city
// is Disgraced and can't become a Member again. The Commonwealth Ambition marker: the Founder may
// place it on an ambition it declares, which then scores for the Members together. Call for Armistice
// (Edict 25) and Mass Call for Armistice (Edict 26, Act III): an Armistice attached to a Court card
// stops Members harming each other and Free buildings. Members use Free buildings the Empire doesn't
// control as if Loyal (board.js canUseFreeIn, getTaxableCities, getBuildableSystems, isBuiltDamaged).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const armisticeNumber = 370;
const armisticeCard = new CourtCard(armisticeNumber, "Armistice", "vox", null, 0,
    "While this is in the Court, Members of the Commonwealth cannot harm each other or Free buildings. When Secured: You must place all agents from here and the card to which it's attached onto any other Court cards. Tuck this card behind Edict 25.",
    { code: "F2 16" });
registerCampaignHook("courtCard", number => number == armisticeNumber ? armisticeCard : undefined);

const armisticeCount = 2;
const callForArmisticeNumber = 25;
const massCallForArmisticeNumber = 26;

function isCommonwealthInPlay() {
    // With the Founder, or after it: a Founder who failed Act II takes a new Fate, and scraps only its title and
    // marker. The Membership Law and the Member titles stay (F2 23)
    if (typeof campaign == "undefined" || campaign == null || campaign.act < 2) { return false; }
    return players.some(player => !player.isNeutral && campaign.players[player.number] != null && hasFate(player, 2))
        || (campaign.commonwealth != null && campaign.commonwealth.members.length > 0);
}

function getFounder() {
    return players.find(player => !player.isNeutral && campaign.players[player.number] != null && hasFate(player, 2)) || null;
}

function getCommonwealth() {
    // { members, disgraced: { number: why }, tucked }. Everyone starts as a Member (the Act II setup);
    // a game saved before the app tracked it starts the same way
    if (!isCommonwealthInPlay()) { return null; }
    if (campaign.commonwealth == null) {
        campaign.commonwealth = { members: players.filter(player => !player.isNeutral && campaign.players[player.number] != null).map(player => player.number), disgraced: {}, tucked: armisticeCount };
    }
    return campaign.commonwealth;
}

function isCommonwealthMember(playerNumber) {
    const commonwealth = getCommonwealth();
    return commonwealth != null && typeof playerNumber == "number" && commonwealth.members.includes(playerNumber);
}

function hasSpiritOfFreedom(player) {
    // Act III. Only a Founder who completed Act II keeps the Fate (rulebook p.29); one who completed it and chose
    // a new Fate keeps the card
    if (campaign == null || campaign.act < 3 || player == null || typeof player.number != "number") { return false; }
    const state = getCampaignPlayer(player);
    if (state == null) { return false; }
    if (state.fate == founderFate) { return true; }
    return state.previousFate == founderFate && !(getCourtDeck().changes || []).some(change => change.from == getFate(founderFate).name + ", " + actNames[2] + " failed");
}

// "You may secure cards from the Court where you are tied for most agents (but not zero) with a Rival who is
// not a Commonwealth Member" (market.js canSecureEntry)
registerCampaignHook("secureTie", (entry, player) => {
    if (!hasSpiritOfFreedom(player)) { return undefined; }
    const own = getMarketAgents(entry, player);
    const tied = players.filter(other => other !== player && !other.isNeutral && getMarketAgents(entry, other) == own);
    return own > 0 && tied.length > 0 && tied.every(other => typeof other.number == "number" && !isCommonwealthMember(other.number)) ? true : undefined;
});

function getMembers() {
    const commonwealth = getCommonwealth();
    return commonwealth == null ? [] : commonwealth.members.map(getPlayer).filter(player => player != null);
}

function disgraceMember(playerNumber, why) {
    const commonwealth = getCommonwealth();
    if (commonwealth == null || !commonwealth.members.includes(playerNumber)) { return false; }
    commonwealth.members = commonwealth.members.filter(number => number != playerNumber);
    commonwealth.disgraced[playerNumber] = why;
    players.forEach(showCampaignPanel);
    SaveAllSettings();
    return true;
}

// Disgrace: "If a Member harms a Free city, they scrap their Member title." After a battle against the
// Free States, when their buildings were hit (battle.js, with Feudal Law and Empathy for All)
function applyCommonwealthDisgrace() {
    if (!isCommonwealthInPlay() || battle.attacker == null || battle.defender == null || battle.start == null) { return []; }
    if (battle.defender.campaignDefender != "free" || !isCommonwealthMember(battle.attacker.number)) { return []; }
    const harmed = (battle.freshBuildings || 0) < (battle.start.freshBuildings || 0) || (battle.damagedBuildings || 0) != (battle.start.damagedBuildings || 0);
    if (!harmed) { return []; }
    const where = battle.boardSystem != null ? " at " + getSystemShortName(battle.boardSystem) : "";
    disgraceMember(battle.attacker.number, "harmed a Free city in round " + roundNumber + " (battle" + where + ")");
    return ["Commonwealth: Player " + battle.attacker.number + " harmed a Free city and is Disgraced: scrap their Member title. They can't become a Member again."];
}

// The Armistice: while one is in the Court, Members can't harm each other or Free buildings (board.js canHarmIn)
function getArmisticeCourtCount() {
    // Attached to Court cards, or drawn from the Court deck onto its own
    return courtMarket.reduce((total, entry) => total + (getBaseCardNumber(entry.number) == armisticeNumber ? 1 : 0) + (entry.attached || []).filter(number => number == armisticeNumber).length, 0);
}

function isArmisticeInCourt() {
    return isCommonwealthInPlay() && getArmisticeCourtCount() > 0;
}

function getArmisticeDeckCount() {
    // Those not tucked behind the Edict nor in the Court: the Intermission put them in the Court deck with the
    // cards they were attached to (rulebook p.28)
    const commonwealth = getCommonwealth();
    return commonwealth == null ? 0 : Math.max(armisticeCount - commonwealth.tucked - getArmisticeCourtCount(), 0);
}

function isArmisticeBlocked(attackerNumber, defenderNumber) {
    if (!isArmisticeInCourt() || !isCommonwealthMember(attackerNumber)) { return false; }
    return defenderNumber == freeOwner || isCommonwealthMember(defenderNumber);
}

function getArmisticeBlocks(player) {
    // Where an Armistice in the Court stops this Member battling, and whom (#315): ["Player 3 at 5 Gate",
    // "the Free buildings at 4 Material"], from the systems its ships (or Flagship) are in
    if (player == null || typeof player.number != "number" || !isArmisticeInCourt() || !isCommonwealthMember(player.number)) { return []; }
    const systems = getAttackSystems(player);
    const rivals = players.filter(other => other !== player && typeof other.number == "number" && isCommonwealthMember(other.number))
        .map(other => ({ who: getPlayerTag(other), at: systems.filter(id => hasTargetsIn(id, other)) }));
    const free = { who: "the Free buildings", at: systems.filter(id => getBuildings(id, freeOwner).length > 0) };
    return rivals.concat([free]).filter(item => item.at.length > 0).map(item => item.who + " at " + item.at.map(getSystemName).join(" or "));
}

function getArmisticeHost() {
    // null when it's on its own in the Court
    const entry = courtMarket.find(item => (item.attached || []).includes(armisticeNumber));
    return entry == null ? null : getCourtCard(entry.number).name;
}

function getArmisticeBattleNote() {
    // The Battle window (the mock-up, #315): why a Member can't battle another Member, or Free buildings
    const attacker = battle.attacker;
    const blocks = getArmisticeBlocks(attacker);
    if (blocks.length == 0) { return ""; }
    const host = getArmisticeHost();
    return "<div class=\"slotadvice w-100 text-start mt-1\"><b>An Armistice is in the Court</b><div class=\"small\">" + (host != null ? "It's attached to " + host + ". " : "")
        + "While it's there, Members of the Commonwealth can't harm each other or Free buildings, so " + (attacker.isHuman ? "you" : getPlayerTag(attacker)) + " can't battle "
        + blocks.join(", or ") + ".</div></div>";
}

function getArmisticeTurnNote(player) {
    // A human player's turn window (boardhuman.js), "" with none
    const blocks = getArmisticeBlocks(player);
    return blocks.length == 0 ? "" : "An Armistice is in the Court: you can't battle " + blocks.join(", or ");
}

// The Commonwealth Ambition marker (mock-up L2): "When you declare an ambition, you may also place the
// Commonwealth Ambition marker from your Fate card onto the declared ambition box." Back on the Fate
// card once the round is scored. campaign.commonwealthAmbition: the ambition it's on

registerCampaignHook("ambitionDeclared", player => {
    if (!isCommonwealthInPlay() || !hasFate(player, 2) || campaign.commonwealthAmbition != null) { return undefined; }
    const ambition = declaredAmbitions[declaredAmbitions.length - 1];
    if (ambition == null || ambitionResources[ambition] == null) { return undefined; }
    if (player.isHuman) { queueLeaderWindow(() => showCommonwealthMarker(player, ambition, true)); return undefined; }
    if (wouldCommonwealthWin(ambition)) {
        campaign.commonwealthAmbition = ambition;
        SaveAllSettings();
        showMessageToast("Player " + player.number + " · Commonwealth Ambition", "Places the Commonwealth Ambition marker on " + capitalise(ambition) + ": the Members together lead it. Do the same on the table.");
    }
    return undefined;
});

function getCommonwealthTotal(ambition) {
    return getMembers().reduce((total, member) => total + ambitionResources[ambition](member), 0);
}

function wouldCommonwealthWin(ambition) {
    const total = getCommonwealthTotal(ambition);
    const best = Math.max(0, ...players.filter(player => !player.isNeutral && !isCommonwealthMember(player.number)).map(player => ambitionResources[ambition](player)));
    return total > 0 && total > best;
}

let commonwealthChoice = true;

function showCommonwealthMarker(player, ambition, place) {
    commonwealthChoice = place;
    const choice = (on, title, sub, id) => "<button type=\"button\" id=\"" + id + "\" class=\"btn " + (on ? "btn-secondary" : "btn-outline-secondary") + " text-start\" onclick=\"showCommonwealthMarker(getPlayer(" + player.number + "), '" + ambition + "', " + (id == "commonwealthPlace") + ")\">"
        + title + "<small class=\"d-block opacity-75\">" + sub + "</small></button>";
    showLeaderWindow(player, "Commonwealth Ambition", "<p class=\"mb-2\">You declared <b>" + capitalise(ambition) + "</b>. As the Founder you may also place the <b>Commonwealth Ambition marker</b> on it.</p>"
        + "<div class=\"d-grid gap-2\">" + choice(place, "<b>Place the Commonwealth marker</b>", capitalise(ambition) + " then scores as the Commonwealth ambition: Members combine their " + capitalise(ambition) + " values; only first place scores", "commonwealthPlace")
        + choice(!place, "Don't", capitalise(ambition) + " scores as usual", "commonwealthDont") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"commonwealthDone\" onclick=\"finishCommonwealthMarker('" + ambition + "')\">Done</button>");
}

function finishCommonwealthMarker(ambition) {
    if (commonwealthChoice) { campaign.commonwealthAmbition = ambition; }
    SaveAllSettings();
    updateAmbitionsDisplay();
    closeLeaderWindow();
}

// Scoring (mock-up L3; Commonwealth Ambition, F2 14): "This ambition only gives Power for winning it,
// getting first place with no tie. All Members combine ambition values into the Commonwealth to
// determine place for gaining Power. If the Commonwealth wins, evenly divide the total Power of first
// and second place among Members. Ignore bonus city Power and Power remainders. If a non-Member wins,
// they gain double the total Power of first and second place." rules.js scoreAmbition asks here first

function scoreCommonwealthAmbition(counts, markers, ambition) {
    if (!isCommonwealthInPlay() || campaign.commonwealthAmbition != ambition) { return null; }
    const pot = markers.reduce((sum, marker) => sum + marker[0] + marker[1], 0);
    const members = counts.filter(item => !item.player.isNeutral && isCommonwealthMember(item.player.number));
    const others = counts.filter(item => !members.includes(item));
    const total = members.reduce((sum, item) => sum + item.count, 0);
    const best = Math.max(0, ...others.map(item => item.count));
    if (members.length > 0 && total > 0 && total > best) {
        const share = Math.floor(pot / members.length);
        return members.map(item => ({ player: item.player, points: share, cityBonus: 0, place: 1, note: "Commonwealth: Members' total " + total }));
    }
    const top = others.filter(item => item.count == best && best > total && best > 0);
    if (top.length != 1) { return []; }
    return [{ player: top[0].player, points: top[0].player.isNeutral ? 0 : pot * 2, cityBonus: 0, place: 1, note: "beats the Commonwealth: double" }];
}

function showCommonwealthScoringNote(results) {
    // In the scoring window, under the ambition with the marker (scoring.js updateScoringPreview)
    if (!isCommonwealthInPlay() || campaign.commonwealthAmbition == null) { return; }
    const ambition = campaign.commonwealthAmbition;
    const section = document.querySelector("#scoringList .scoringambition[data-ambition=\"" + ambition + "\"]");
    if (section == null) { return; }
    let note = section.querySelector(".cwnote");
    if (note == null) {
        note = document.createElement("div");
        note.classList.add("cwnote", "small", "mb-1");
        section.querySelector(".scorehead").insertAdjacentElement("afterend", note);
    }
    const counts = [...section.querySelectorAll("input")].map(input => ({ number: Number(input.dataset.player), count: parseInt(input.value) || 0 }));
    const members = counts.filter(item => isCommonwealthMember(item.number));
    const total = members.reduce((sum, item) => sum + item.count, 0);
    const won = results.filter(result => result.ambition == ambition);
    const memberWin = won.length > 0 && isCommonwealthMember(won[0].player.number);
    note.innerHTML = "<b>Commonwealth Ambition:</b> Members combine their " + capitalise(ambition) + " values (" + members.map(item => "Player " + item.number + " " + item.count).join(" + ") + " = <b>" + total + "</b>); only first place gains Power, with no tie. "
        + (won.length == 0 ? "No one wins it outright." : memberWin ? "The Commonwealth wins: first and second place Power is split evenly among the " + members.length + " Members, with no city bonus." : "Player " + won[0].player.number + " beats the Commonwealth and gains double.");
}

registerCampaignHook("ambitionsScored", results => {
    // Distribute Power Fairly (the Founder, Act II): 2 for each Member when the Commonwealth wins.
    // Secure Freedom for All (Act III) needs it won this chapter. The marker goes back on the Fate card
    const ambition = isCommonwealthInPlay() ? campaign.commonwealthAmbition : null;
    if (ambition == null) { return undefined; }
    const won = results.filter(result => result.ambition == ambition && !result.player.isNeutral);
    const founder = getFounder();
    campaign.commonwealthScored = { ambition: ambition, won: won.length > 0 && isCommonwealthMember(won[0].player.number) };
    if (won.length > 0 && isCommonwealthMember(won[0].player.number)) {
        campaign.commonwealthWon = true;
        if (campaign.act == 2 && founder != null) { advanceObjective(founder, 2 * getMembers().length, "The Commonwealth won " + capitalise(ambition) + ": " + getMembers().length + " Members (Distribute Power Fairly)"); }
    }
    campaign.commonwealthAmbition = null;
    return undefined;
});

// Secure Freedom for All (Act III): Free cities neither controlled by the Empire nor by a player who is
// not a Member
function countFreeCitiesForAll() {
    return getSystemIds().reduce((total, id) => {
        const controller = getController(id);
        if (isEmpireControlled(id) || (typeof controller == "number" && !isCommonwealthMember(controller))) { return total; }
        return total + getBuildings(id, freeOwner, "city").length;
    }, 0);
}

function getSecureFreedomWhy() {
    // Why Secure Freedom for All scored what it did this chapter (#319)
    const scored = campaign.commonwealthScored;
    if (!isCommonwealthInPlay()) { return "There is no Commonwealth."; }
    if (scored == null) { return "The Commonwealth Ambition marker wasn't on an ambition this chapter, so the Commonwealth couldn't win one."; }
    if (!scored.won) { return "The Commonwealth didn't win " + capitalise(scored.ambition) + ", the ambition with its marker."; }
    const free = countFreeCitiesForAll();
    return "The Commonwealth won " + capitalise(scored.ambition) + ". " + free + " Free cit" + (free == 1 ? "y isn't" : "ies aren't") + " controlled by the Empire or a non-Member (3 for one, 7 for both).";
}

function countSecureFreedom() {
    if (!campaign.commonwealthWon) { return 0; }
    const free = countFreeCitiesForAll();
    return (free >= 3 ? 1 : 0) + (free >= 7 ? 1 : 0);
}

// The Commonwealth window, from the Founder's panel (mock-up L1)

function getCommonwealthPanelHtml(player) {
    if (!isCommonwealthInPlay() || !hasFate(player, 2)) { return ""; }
    const commonwealth = getCommonwealth();
    return "<div class=\"brstrip\"><button type=\"button\" class=\"brchip\" onclick=\"showCommonwealthWindow()\">Commonwealth &middot; " + commonwealth.members.length + " Member" + (commonwealth.members.length == 1 ? "" : "s")
        + (isArmisticeInCourt() ? " &middot; Armistice" : "") + (campaign.commonwealthAmbition != null ? " &middot; on " + capitalise(campaign.commonwealthAmbition) : "") + "</button></div>";
}

function showCommonwealthWindow() {
    const commonwealth = getCommonwealth();
    const founder = getFounder();
    const member = "<span class=\"stepchip\" style=\"background:#3b7bb5\"><i class=\"bi bi-people-fill\"></i> Member</span>";
    const row = player => {
        const isMember = commonwealth.members.includes(player.number);
        return "<div class=\"d-flex align-items-center gap-2 py-1 border-bottom\">" + getPlayerTag(player) + (isMember ? member : "<span class=\"stepchip\" style=\"background:#6c757d\">Disgraced</span>")
            + "<span class=\"small text-secondary ms-auto text-end\">" + (player === founder ? "Founder" : "") + (isMember ? "" : commonwealth.disgraced[player.number] || "") + "</span>"
            + (isMember ? "<button type=\"button\" class=\"btn btn-sm btn-link py-0\" id=\"disgrace_" + player.number + "\" onclick=\"markDisgraced(" + player.number + ")\">Disgrace</button>" : "") + "</div>";
    };
    showLeaderWindow(founder, "The Commonwealth", "<p class=\"mb-2\">Everyone starts as a Member. A Member who <b>harms a Free city</b> is Disgraced: they scrap their Member title and can't become a Member again. The app tracks it from battles on its board.</p>"
        + players.filter(player => !player.isNeutral && campaign.players[player.number] != null).map(row).join("")
        + "<div class=\"turnsection mt-2\"><div class=\"turnlabel\">What Members may do</div><ul class=\"small mb-0\"><li>Take actions with Free buildings the Empire doesn't control as if Loyal: tax Free cities, build ships and Catapult from Free starports, build at them, repair. Built pieces are fresh. Bots use these too.</li>"
        + "<li>Score the Commonwealth ambition together.</li><li>During Edicts, stop Members harming each other and Free cities (Call for Armistice)." + (isArmisticeInCourt() ? " <b>An Armistice is in the Court now.</b>" : "") + "</li></ul></div>"
        + "<p class=\"small text-secondary mt-2 mb-0\">Use Disgrace only for harm done on the table that the app didn't see.</p>");
}

function markDisgraced(playerNumber) {
    disgraceMember(playerNumber, "marked by hand in round " + roundNumber);
    showCommonwealthWindow();
}

// Call for Armistice (Edict 25, Act II) and Mass Call for Armistice (Edict 26, Act III; mock-up L4):
// "Scrap this if there are no Members of the Commonwealth. The Member of the Commonwealth with the
// least Power may untuck 1 Armistice card from here and attach it to a card in the Court. On a tie,
// skip this. [26: Then, the Founder may do the same.]"

function showCallForArmistice(number) {
    const commonwealth = getCommonwealth();
    const name = number == massCallForArmisticeNumber ? "Mass Call for Armistice" : "Call for Armistice";
    // Act III replaces Call for Armistice with Mass Call; with no Members, it's scrapped
    if (commonwealth == null || commonwealth.members.length == 0 || (number == callForArmisticeNumber && (campaign.edicts || []).includes(massCallForArmisticeNumber))) {
        campaign.edicts = (campaign.edicts || []).filter(edict => edict != number);
        SaveAllSettings();
        nextFateEdict();
        return;
    }
    roundEvent.edictResults = roundEvent.edictResults || {};
    if (roundEvent.edictResults[number] == null) {
        const members = getMembers();
        const least = Math.min(...members.map(member => member.powerValue));
        const lowest = members.filter(member => member.powerValue == least);
        const choosers = (lowest.length == 1 ? [lowest[0].number] : []).concat(number == massCallForArmisticeNumber && getFounder() != null ? [getFounder().number] : []);
        roundEvent.edictResults[number] = { tie: lowest.length > 1, steps: choosers.map((chooser, index) => ({ player: chooser, role: index == 0 && lowest.length == 1 ? "least" : "founder", card: null, done: false, why: null })) };
        SaveAllSettings();
    }
    const result = roundEvent.edictResults[number];
    let open = null;
    for (const step of result.steps) {
        if (step.done) { continue; }
        const player = getPlayer(step.player);
        if (commonwealth.tucked <= 0) { step.done = true; step.why = "No Armistice is left under the Edict."; continue; }
        if (!player.isHuman) { decideArmistice(step, player); continue; }
        open = step;
        break;
    }
    SaveAllSettings();
    const intro = "<p class=\"mb-2\">" + (result.tie ? "The Members with the least Power are tied, so they skip it. " : "") + "The Member with the least Power" + (number == massCallForArmisticeNumber ? ", then the Founder," : "")
        + " may untuck 1 Armistice and attach it to a card in the Court. While it's there, Members can't harm each other or Free buildings, and can't leave the Commonwealth.</p>";
    const lines = result.steps.filter(step => step.done).map(step => getStepLine("<i class=\"bi bi-shield-check\"></i>", getPlayerTag(getPlayer(step.player))
        + (step.card != null ? " <b>attaches an Armistice to " + getCourtCard(step.card).name + "</b>" : " attaches no Armistice") + (step.why != null ? ". " + step.why : "")));
    if (open == null) { showEdictSteps(number, name, intro, lines); return; }
    const player = getPlayer(open.player);
    const pick = armisticePick != null && courtMarket.some(entry => entry.number == armisticePick) ? armisticePick : getArmisticeCard(player);
    const choice = entry => "<button type=\"button\" class=\"btn " + (entry.number == pick ? "btn-secondary" : "btn-outline-secondary") + " text-start\" onclick=\"armisticePick = " + entry.number + "; showCallForArmistice(" + number + ")\">"
        + getCourtCard(entry.number).name + "<small class=\"d-block opacity-75\">" + (Object.values(entry.agents || {}).every(count => count == 0) ? "No agents on it" : Object.values(entry.agents).reduce((a, b) => a + b, 0) + " agents on it") + "</small></button>";
    showCampaignWindow("Edicts", "<div class=\"turnsection\"><div class=\"turnlabel\">" + number + " &middot; " + name + "</div>" + intro
        + lines.map(line => getTickStep(line)).join("")
        + "<p class=\"mb-1\">" + getPlayerTag(player) + (open.role == "least" ? " (the Member with the least Power)" : " (the Founder)") + " may attach one:</p>"
        + "<div class=\"d-grid gap-2\">" + courtMarket.map(choice).join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"armisticeAttach\" onclick=\"chooseArmistice(" + number + ", " + pick + ")\">Attach Armistice to " + getCourtCard(pick).name + "</button>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" id=\"armisticeDont\" onclick=\"chooseArmistice(" + number + ", null)\">Don't</button></div>"
        + "<p class=\"small text-secondary mt-2 mb-0\">" + commonwealth.tucked + " Armistice" + (commonwealth.tucked == 1 ? "" : "s") + " left under this Edict.</p>", player, true);
}

let armisticePick = null;

function getArmisticeCard(player) {
    // The card it's least likely to be secured from: the fewest agents, then the one Rivals want least
    const total = entry => Object.values(entry.agents || {}).reduce((sum, count) => sum + count, 0);
    return courtMarket.slice().sort((a, b) => total(a) - total(b) || getMarketCardValue(player, a) - getMarketCardValue(player, b))[0].number;
}

function isThreatenedByMembers(player) {
    // A Rival Member's fresh ships share a system with its pieces, or with a Free city
    const rivals = getMembers().filter(member => member !== player);
    return getSystemIds().some(id => {
        const mine = getShips(id, player.number).fresh + getShips(id, player.number).damaged > 0 || getBuildings(id, player.number).length > 0;
        const free = getBuildings(id, freeOwner).length > 0 && isCommonwealthMember(player.number);
        return (mine || free) && rivals.some(rival => getShips(id, rival.number).fresh > 0);
    });
}

function decideArmistice(step, player) {
    step.done = true;
    if (!isThreatenedByMembers(player)) { step.why = "No Rival Member threatens its pieces or the Free cities."; return; }
    step.card = getArmisticeCard(player);
    step.why = "A Rival Member's ships share a system with its pieces or a Free city; on the card it's least likely to be secured from.";
    attachArmistice(step.card);
}

function attachArmistice(number) {
    const entry = courtMarket.find(item => item.number == number);
    if (entry == null) { return; }
    entry.attached = (entry.attached || []).concat(armisticeNumber);
    getCommonwealth().tucked--;
    SaveAllSettings();
}

function chooseArmistice(number, card) {
    const step = roundEvent.edictResults[number].steps.find(item => !item.done);
    step.done = true;
    if (card != null) { step.card = card; attachArmistice(card); }
    armisticePick = null;
    showCallForArmistice(number);
}

// The Armistice When Secured: "You must place all agents from here and the card to which it's attached
// onto any other Court cards. Tuck this card behind Edict 25." Before anything is captured (market.js
// secureMarketCard, ransackMarketCard). The agents go where they do their owners least good, the
// securer's own where it wants them most. Returns a line, or null
function beforeArmisticeSecure(entry, player) {
    // Attached, or the Armistice itself (drawn from the Court deck)
    const count = (entry.attached || []).filter(number => number == armisticeNumber).length + (getBaseCardNumber(entry.number) == armisticeNumber ? 1 : 0);
    if (count == 0) { return null; }
    entry.attached = (entry.attached || []).filter(number => number != armisticeNumber);
    const commonwealth = getCommonwealth();
    if (commonwealth != null) { commonwealth.tucked = Math.min(commonwealth.tucked + count, armisticeCount); }
    const others = courtMarket.filter(item => item !== entry && !isMarketCardClosed(item));
    // A human player places them in a window (mock-up L5), once the Court has refilled
    const groups = Object.entries(entry.agents || {}).filter(([owner, agents]) => agents > 0 && getPlayer(Number(owner)) != null);
    if (player.isHuman && groups.length > 0 && others.length > 0) {
        campaign.armisticePlace = { player: player.number, card: entry.number, groups: Object.fromEntries(groups.map(([owner, agents]) => [owner, agents])), picks: {} };
        groups.forEach(([owner]) => { entry.agents[owner] = 0; });
        SaveAllSettings();
        queueLeaderWindow(showArmisticePlace);
        return "Armistice: tuck it back behind Edict 25. Then place the agents from " + getCourtCard(entry.number).name + " on other Court cards.";
    }
    const moved = [];
    Object.entries(entry.agents || {}).filter(([, agents]) => agents > 0).forEach(([owner, agents]) => {
        const who = getPlayer(Number(owner));
        if (others.length == 0 || who == null) { return; }
        const ranked = others.slice().sort((a, b) => getMarketCardValue(who, b) - getMarketCardValue(who, a));
        const target = Number(owner) == player.number ? ranked[0] : ranked[ranked.length - 1];
        target.agents[owner] = (target.agents[owner] || 0) + agents;
        moved.push(agents + " of Player " + owner + "'s to " + getCourtCard(target.number).name);
        entry.agents[owner] = 0;
    });
    SaveAllSettings();
    return "Armistice: tuck it back behind Edict 25, and move the agents on " + (getBaseCardNumber(entry.number) == armisticeNumber ? "it" : getCourtCard(entry.number).name) + (moved.length > 0 ? ": " + moved.join(", ") : "") + ".";
}

// Members' Free buildings: a Member uses Free buildings in systems the Empire doesn't control as if
// Loyal. It taxes Free cities there, builds ships at and Catapults from Free starports there, builds
// there and repairs them. Pieces it builds this way are fresh

function isMemberFreeSystem(id, playerNumber) {
    return isCommonwealthMember(playerNumber) && !isEmpireControlled(id);
}

registerCampaignHook("taxableType", (player, resource) => {
    // A bot plans its Tax with the Free cities it may tax too (turnplan.js getTaxTargets): a Member's, and
    // those in systems it controls (board.js getTaxableCities). The Pirate's only Weapon in Act III may be a
    // Free city's (the user, 2026-12-18: all bots should tax Free cities)
    if (player == null || typeof player.number != "number" || player.isNeutral) { return undefined; }
    return getTaxableCities(player.number).some(city => city.owner == freeOwner && !city.slot && city.resource == resource) ? true : undefined;
});

function addCommonwealthCities(playerNumber, cities) {
    if (!isCommonwealthMember(playerNumber)) { return cities; }
    const listed = city => cities.some(other => other.system == city.system && other.owner == city.owner && other.resource == city.resource);
    const more = getSystemIds().filter(id => !isEmpireControlled(id)).flatMap(id => getBuildings(id, freeOwner, "city")
        .flatMap(city => getCityTypes(id).map(resource => ({ system: id, owner: city.owner, resource: resource, gate: isGate(id) }))))
        .filter(city => !listed(city));
    return cities.concat(more);
}

// Placing the agents from a secured card with the Armistice (mock-up L5): the human player who secured it
// places every agent from it, theirs and their Rivals', on any other Court cards. campaign.armisticePlace:
// { player, card, groups: { owner: agents }, picks: { owner: { card: agents } } }

function getArmisticeTargets() {
    const place = campaign.armisticePlace;
    return courtMarket.filter(entry => entry.number != place.card && !isMarketCardClosed(entry));
}

function getArmisticeLeft(owner) {
    const place = campaign.armisticePlace;
    return place.groups[owner] - Object.values(place.picks[owner] || {}).reduce((sum, agents) => sum + agents, 0);
}

function showArmisticePlace() {
    const place = campaign.armisticePlace;
    if (place == null) { return; }
    const targets = getArmisticeTargets();
    const owners = Object.keys(place.groups);
    const step = (owner, entry) => {
        const value = (place.picks[owner] || {})[entry.number] || 0;
        return "<div class=\"d-flex align-items-center gap-2 py-1 border-bottom\"><span class=\"small flex-grow-1\">" + getCourtCard(entry.number).name + "</span>"
            + "<div class=\"btn-group btn-group-sm\"><button type=\"button\" class=\"btn btn-outline-secondary\" id=\"armMinus_" + owner + "_" + entry.number + "\"" + (value == 0 ? " disabled" : "") + " onclick=\"changeArmisticePick(" + owner + ", " + entry.number + ", -1)\">&minus;</button>"
            + "<span class=\"btn btn-outline-secondary disabled text-body\" style=\"min-width:2.2rem\">" + value + "</span>"
            + "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"armPlus_" + owner + "_" + entry.number + "\"" + (getArmisticeLeft(owner) == 0 ? " disabled" : "") + " onclick=\"changeArmisticePick(" + owner + ", " + entry.number + ", 1)\">+</button></div></div>";
    };
    const group = owner => {
        const left = getArmisticeLeft(owner);
        const total = place.groups[owner];
        return "<div class=\"turnsection mt-2\"><div class=\"turnlabel d-flex\"><span>" + getPlayerTag(getPlayer(Number(owner))) + " &middot; " + total + " agent" + (total == 1 ? "" : "s") + "</span><span class=\"ms-auto " + (left == 0 ? "text-success" : "text-danger") + "\">" + (left == 0 ? "all placed" : left + " left to place") + "</span></div>"
            + targets.map(entry => step(owner, entry)).join("") + "</div>";
    };
    const done = owners.every(owner => getArmisticeLeft(owner) == 0);
    showLeaderWindow(getPlayer(place.player), "Armistice", "<p class=\"mb-1\">You secured <b>" + getCourtCard(place.card).name + "</b>, which had the <b>Armistice</b> attached.</p>"
        + "<p class=\"small text-secondary mb-1\">Place all agents from it onto any other Court cards: yours and your Rivals'. The Armistice goes back behind Edict 25.</p>"
        + owners.map(group).join("")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"armisticeDone\"" + (done ? "" : " disabled") + " onclick=\"finishArmisticePlace()\">Done</button>");
}

function changeArmisticePick(owner, number, change) {
    const place = campaign.armisticePlace;
    const picks = place.picks[owner] = place.picks[owner] || {};
    if (change > 0 && getArmisticeLeft(owner) == 0) { return; }
    picks[number] = Math.max(0, (picks[number] || 0) + change);
    SaveAllSettings();
    showArmisticePlace();
}

function finishArmisticePlace() {
    const place = campaign.armisticePlace;
    if (place == null || Object.keys(place.groups).some(owner => getArmisticeLeft(owner) > 0)) { return; }
    Object.entries(place.picks).forEach(([owner, picks]) => Object.entries(picks).forEach(([number, agents]) => {
        const entry = courtMarket.find(item => item.number == Number(number));
        if (entry != null && agents > 0) { entry.agents[owner] = (entry.agents[owner] || 0) + agents; }
    }));
    campaign.armisticePlace = null;
    SaveAllSettings();
    closeLeaderWindow();
}

registerCampaignHook("courtWindowEnd", body => {
    // Closed before Done: the agents are still waiting to be placed
    if (courtSetup || campaign.armisticePlace == null) { return undefined; }
    const row = document.createElement("div");
    row.classList.add("mt-2");
    row.innerHTML = "<button type=\"button\" class=\"btn btn-sm btn-outline-danger w-100\" id=\"armisticeResume\" onclick=\"resumeArmisticePlace()\">Armistice: place the agents from " + getCourtCard(campaign.armisticePlace.card).name + "</button>";
    body.appendChild(row);
    return undefined;
});

function resumeArmisticePlace() {
    bootstrap.Modal.getOrCreateInstance(document.getElementById("courtModal")).hide();
    whenWindowsClosed(() => setTimeout(showArmisticePlace, 0));
}

// The campaign's laws on harm outside a battle (mock-up M2; board.js afterHarm): Empathy for All (the
// Pacifist's Law, acttwo.js) and the Commonwealth's Disgrace for harming a Free city. In battles,
// battle.js applies them

function getEmpathyResource(player, system) {
    // The planet's resource when Empathy for All applies to this player there, or null
    if (typeof isActThreeFateInPlay != "function" || !isActThreeFateInPlay(14) || player == null || player.isNeutral || !isPlanet(system)) { return null; }
    const resource = getPlanetResource(system);
    return resource != null && player[resource + "Value"] > 0 ? resource : null;
}

function harmsFreeCity(player, harmed) {
    return isCommonwealthInPlay() && isCommonwealthMember(player.number) && harmed.some(item => item.owner == freeOwner && item.kind == "city");
}

function applyHarmLaws(player, system, harmed) {
    if (typeof campaign == "undefined" || campaign == null || player == null || harmed.length == 0) { return []; }
    const lines = [];
    // At Peace: a Weapon, and the cluster flips to War (Ceasefires, fateboard.js)
    if (board.clusterTokens != null && harmed.some(item => item.owner != player.number && item.kind != "blight")) { applyCeasefireAfterBattle(system, player); }
    const resource = getEmpathyResource(player, system);
    if (resource != null) {
        provokeOutrage(player, resource, { card: "Empathy for All" });
        lines.push("Empathy for All: Player " + player.number + " harmed pieces at a " + preludeResourceNames[resource] + " planet while holding " + preludeResourceNames[resource] + ", and Provokes " + preludeResourceNames[resource] + " Outrage.");
    }
    if (harmsFreeCity(player, harmed)) {
        disgraceMember(player.number, "harmed a Free city in round " + roundNumber + " (at " + getSystemShortName(system) + ")");
        lines.push("Commonwealth: Player " + player.number + " harmed a Free city and is Disgraced: scrap their Member title.");
    }
    return lines;
}

function getHarmLawNotes(player, system, harmed) {
    if (typeof campaign == "undefined" || campaign == null || player == null) { return ""; }
    const resource = getEmpathyResource(player, system);
    const name = resource != null ? preludeResourceNames[resource] : "";
    return (resource != null ? "<div class=\"empirenote mb-2 small\"><b>Empathy for All:</b> this is a " + name + " planet and you have " + name + ". If this harms anything, you Provoke " + name + " Outrage. The app marks it when you apply.</div>" : "")
        + (harmsFreeCity(player, harmed) ? "<div class=\"empirenote mb-2 small\"><b>Commonwealth:</b> a hit on a Free city Disgraces you: you lose your Member title.</div>" : "");
}
