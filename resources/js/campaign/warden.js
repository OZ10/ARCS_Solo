// Blighted Reach campaign: the Warden's cards (F16).
// - Claims of Nobility (02), a Lore card that changes hands: "Crisis: The player holding this card must take
//   the Claim Fief action. Claim Fief (Tax): Attach this to a Court card. You may place a Seat token above a
//   Loyal city you control in a cluster with no Seat". Whoever secures that Court card takes it.
// - Warden's Levy (12), from a completed Act II: "Levy (Tax): Place 1 ship here from a Vassal's supply. This
//   can hold a max of 1 ship of a Vassal for each Fief where you are their Lord. When attacking in battle,
//   ships on this card must take hits first. Return ships here that are destroyed: they are not taken as
//   Trophies". Feudal Law doesn't count it as harming a Vassal.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const wardenFate = 16;
// As a Court card, while it's attached to one (or on its own there): numbered with the Fates' own cards
const claimsNumber = 230;
const claimsCard = { number: claimsNumber, name: "Claims of Nobility", type: "lore", resource: null, lore: null, text: "Claim Fief (Tax): Attach this to a Court card. You may place a Seat token above a Loyal city you control in a cluster with no Seat. Crisis: its holder must take the Claim Fief action." };

registerCampaignHook("courtCard", number => number == claimsNumber ? claimsCard : undefined);

// Who has it: campaign.claims = { act, holder } or { act, holder: null } while it's in the Court. null when
// it isn't in play

function getClaims() {
    if (typeof campaign == "undefined" || campaign == null || campaign.act < 2) { return null; }
    const warden = players.find(player => hasFate(player, wardenFate));
    // A Warden who failed Act II scraps it, and Act III's other Fates have no use for it
    if (warden == null) { return null; }
    if (campaign.claims == null) { campaign.claims = { act: campaign.act, holder: warden.number }; }
    const claims = campaign.claims;
    const host = courtMarket.find(entry => entry.number == claimsNumber || (entry.attached || []).includes(claimsNumber));
    if (claims.act != campaign.act) {
        // The Court was cleared in the Intermission: attached cards go into the Court deck (rulebook p.25)
        claims.act = campaign.act;
        claims.deck = claims.holder == null;
    }
    if (host != null) { claims.holder = null; claims.deck = false; }
    else if (claims.holder == null && !claims.deck && courtMarket.length > 0) {
        // Its Court card left the Court another way: it slides down and takes that card's place (rulebook p.27)
        courtMarket.push({ number: claimsNumber, agents: {} });
    }
    return claims;
}

function getClaimsHolder() {
    const claims = getClaims();
    return claims == null || claims.holder == null ? null : getPlayer(claims.holder);
}

function isClaimsHolder(player) {
    return player != null && getClaimsHolder() === player;
}

function getClaimsHost() {
    // The Court card it's attached to (or itself, on its own there), or null
    if (getClaims() == null) { return null; }
    return courtMarket.find(entry => entry.number == claimsNumber || (entry.attached || []).includes(claimsNumber)) || null;
}

function clearClaimsFromCourt() {
    // The Court is cleared in the Intermission, attached cards too: into the deck (intermission.js)
    if (getClaimsHost() != null) { campaign.claims.deck = true; }
}

function giveClaims(player) {
    campaign.claims = { act: campaign.act, holder: player.number };
}

registerCampaignHook("takeAttached", (player, entry) => {
    // Secured or ransacked with the card it's attached to (market.js takeAttachedCards)
    if (campaign == null || (entry.number != claimsNumber && !(entry.attached || []).includes(claimsNumber))) { return undefined; }
    entry.attached = (entry.attached || []).filter(number => number != claimsNumber);
    giveClaims(player);
    return entry.number == claimsNumber ? [] : [claimsCard.name];
});

registerCampaignHook("secureCard", entry => {
    // On its own in the Court: takeAttached has given it to them
    if (entry.number != claimsNumber) { return undefined; }
    courtMarket = courtMarket.filter(item => item !== entry);
    return true;
});

registerCampaignHook("attachedValue", (player, number) => {
    // What it's worth to a bot in the Court: a Fief it could claim, most of all to the Warden
    if (number != claimsNumber) { return undefined; }
    const seats = getClaimPlaces(player).length > 0;
    return hasFate(player, wardenFate) ? 3 : seats ? 1 : 0;
});

registerCampaignHook("marketReason", (player, entry) => entry.number == claimsNumber ? "it can Claim Fiefs with it" : undefined);

// Claim Fief

function getClaimPlaces(player) {
    // Its Loyal cities it controls in clusters with no Seat
    const n = player.number;
    const seated = new Set(getSystemIds().filter(id => getTokens(id).some(token => token.kind == "seat")).map(getCluster));
    return getSystemIds().filter(id => getBuildings(id, n, "city").length > 0 && getControllerFor(id, n) == n && !seated.has(getCluster(id)));
}

function getBestClaimPlace(player) {
    // The cluster with the most cities, which all count for its Fief
    const cities = id => getSystemIds().filter(other => getCluster(other) == getCluster(id) && getBuildings(other, null, "city").length > 0).length;
    return getClaimPlaces(player).sort((a, b) => cities(b) - cities(a))[0] || null;
}

function getClaimTargets() {
    // Court cards it can be attached to: with nothing attached yet, or any when there's none (rulebook p.27)
    const open = courtMarket.filter(entry => entry.number != claimsNumber && getCourtCard(entry.number) != null);
    const free = open.filter(entry => (entry.attached || []).length == 0);
    return free.length > 0 ? free : open;
}

function getBotClaimCard(player) {
    // The card it's likeliest to secure: where its agents lead by most, then what it wants
    const lead = entry => getMarketAgents(entry, player) - Math.max(0, ...players.filter(other => other !== player).map(other => getMarketAgents(entry, other)));
    const closed = entry => entry.number == councilNumber || isMarketCardClosed(entry) ? 1 : 0;
    return getClaimTargets().sort((a, b) => closed(a) - closed(b) || lead(b) - lead(a) || getMarketCardValue(player, b) - getMarketCardValue(player, a))[0] || null;
}

function applyClaimFief(player, system, number = null) {
    // The Seat, if any, and the card onto a Court card. number: the one chosen; otherwise a bot's choice
    const entry = courtMarket.find(item => item.number == number) || getBotClaimCard(player);
    if (system != null) { addToken(system, "seat", player.number); }
    if (entry != null) {
        entry.attached = (entry.attached || []).concat(claimsNumber);
        campaign.claims = { act: campaign.act, holder: null };
    }
    SaveAllSettings();
    return (system != null ? "a Seat above its city at " + getSystemName(system) + ", so it's Lord of cluster " + getCluster(system) + "; " : "") + (entry != null ? "Claims of Nobility goes on " + getCourtCard(entry.number).name + " in the Court" : "no Court card to attach Claims of Nobility to, so it keeps it");
}

function showClaimCardChoice(player, index) {
    // A human player: which Court card (fatehuman.js confirmFateAction)
    const option = fateWindowPlaces[index];
    showLeaderWindow(player, "Claim Fief", "<p class=\"mb-2\">A Seat above your city at " + option.label + ". Then attach <b>Claims of Nobility</b> to a Court card: whoever secures that card takes it. Which?</p>"
        + getClaimCardButtons(player, entry => "pickClaimCard(" + index + ", " + entry.number + ")")
        + "<button type=\"button\" class=\"btn btn-link w-100\" onclick=\"closeLeaderWindow()\">Don't</button>");
}

function getClaimCardNote(player, entry) {
    const mine = getMarketAgents(entry, player), others = players.filter(other => other !== player && getMarketAgents(entry, other) > 0);
    return [mine > 0 ? "you have " + mine + " agent" + (mine == 1 ? "" : "s") : null].concat(others.map(other => "Player " + other.number + " has " + getMarketAgents(entry, other))).filter(text => text != null).join(", ") || "no agents";
}

function getClaimCardButtons(player, action) {
    return "<div class=\"d-grid gap-2 mb-2\">" + getClaimTargets().map(entry => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"claimCard" + entry.number + "\" onclick=\"" + action(entry) + "\">" + getCourtCard(entry.number).name
        + "<small class=\"d-block text-secondary\">" + getClaimCardNote(player, entry) + "</small></button>").join("") + "</div>";
}

function pickClaimCard(index, number) {
    fateWindowPlaces[index].where.attach = number;
    confirmFateAction("seat", index);
}

// Its Crisis: the holder must take the Claim Fief action

function applyBotClaimsCrisis() {
    // Once, when the Crises start (endofround.js): { player, line } for a bot holder, or null
    const holder = getClaimsHolder();
    if (holder == null || holder.isHuman || getClaimTargets().length == 0) { return null; }
    return { player: holder.number, line: "Claim Fief: " + applyClaimFief(holder, getBestClaimPlace(holder)) + "." };
}

function getClaimsCrisisHtml(doneStep) {
    const done = campaign.blightCrisis != null ? campaign.blightCrisis.claims : null;
    if (done != null) { return doneStep("Claims of Nobility (Player " + done.player + ")", done.line + " Do the same on the table."); }
    const holder = getClaimsHolder();
    if (holder == null || !holder.isHuman || getClaimTargets().length == 0) { return ""; }
    const radio = (name, value, label, checked) => "<label class=\"d-flex align-items-center gap-2 small mb-1\"><input class=\"form-check-input m-0\" type=\"radio\" name=\"" + name + "\" value=\"" + value + "\"" + (checked ? " checked" : "") + "><span>" + label + "</span></label>";
    const places = getClaimPlaces(holder);
    const suggested = getBotClaimCard(holder);
    return "<div class=\"setstep\" data-claims=\"" + holder.number + "\"><span class=\"setnum\"><i class=\"bi bi-hand-index\"></i></span><span class=\"flex-fill\">" + tagPlayerNames("Claims of Nobility (Player " + holder.number + ")") + "<small>You must take the Claim Fief action.</small>"
        + "<div class=\"small text-secondary mt-1\">A Seat above your city at</div>" + (places.length == 0 ? "<div class=\"small\">None you control in a cluster with no Seat</div>" : places.map((id, index) => radio("claimsSeat", id, getSystemName(id), index == 0)).join("") + radio("claimsSeat", "", "No Seat", false))
        + "<div class=\"small text-secondary mt-1\">Attach it to</div>" + getClaimTargets().map(entry => radio("claimsCard", entry.number, getCourtCard(entry.number).name + " <span class=\"text-secondary\">(" + tagPlayerNames(getClaimCardNote(holder, entry)) + ")</span>", entry === suggested)).join("") + "</span></div>";
}

function applyHumanClaimsCrisis() {
    // At Done in the Crises window
    const step = document.querySelector("#campaignBody [data-claims]");
    if (step == null) { return; }
    const player = getPlayer(Number(step.dataset.claims));
    const card = step.querySelector("input[name=claimsCard]:checked"), seat = step.querySelector("input[name=claimsSeat]:checked");
    if (player == null || !isClaimsHolder(player) || card == null) { return; }
    showMessageToast("Claims of Nobility", "Player " + player.number + ": " + applyClaimFief(player, seat != null && seat.value != "" ? seat.value : null, Number(card.value)) + ". Do the same on the table.");
}

// Warden's Levy

function hasWardensLevy(player) {
    return campaign != null && campaign.act == 3 && player != null && typeof player.number == "number" && hasFate(player, wardenFate);
}

function getLevy(player) {
    // The ships on the card: [{ vassal, damaged }]
    const state = getCampaignPlayer(player);
    return state == null || !hasWardensLevy(player) ? [] : (state.levy = state.levy || []);
}

function getLevyChoices(player) {
    // Vassals it can take a ship from: one for each Fief where it's their Lord
    if (!hasWardensLevy(player)) { return []; }
    const own = getFiefs().filter(fief => fief.lord == player.number);
    return players.filter(other => other !== player).map(other => ({ vassal: other, fiefs: own.filter(fief => isVassalIn(other.number, fief.cluster)) }))
        .filter(item => getLevy(player).filter(ship => ship.vassal == item.vassal.number).length < item.fiefs.length && getShipSupply(item.vassal) > 0);
}

function getBotLevyChoice(player) {
    // Only with a Rival to go after: from the leader, who has fewest ships to spare last
    if (getHuntedRivals(player).length == 0 && !hasAttackFleet(player)) { return null; }
    return getLevyChoices(player).sort((a, b) => b.vassal.powerValue - a.vassal.powerValue)[0] || null;
}

function applyLevy(player, vassal) {
    getLevy(player).push({ vassal: vassal, damaged: false });
    showCampaignPanel(player);
    SaveAllSettings();
}

registerCampaignHook("shipsAway", player => {
    // Its ships on the Warden's Levy are out of its supply (boardbot.js getShipSupply)
    if (campaign == null || campaign.act != 3) { return undefined; }
    const count = players.reduce((total, other) => total + (hasWardensLevy(other) ? getLevy(other).filter(ship => ship.vassal == player.number).length : 0), 0);
    return count > 0 ? count : undefined;
});

function getLevyCounts(player) {
    const levy = getLevy(player);
    return { fresh: levy.filter(ship => !ship.damaged).length, damaged: levy.filter(ship => ship.damaged).length };
}

function showLevyBattleBox(player) {
    // The Battle window: the ships on the card, which take the attacker's hits first
    const box = document.getElementById("battleLevyBox");
    if (box == null) { return; }
    const counts = battle.attacker != null && hasWardensLevy(battle.attacker) ? getLevyCounts(battle.attacker) : { fresh: 0, damaged: 0 };
    if (battle.start == null) { battle.levyFresh = counts.fresh; battle.levyDamaged = counts.damaged; }
    box.classList.toggle("d-none", counts.fresh + counts.damaged == 0);
    if (counts.fresh + counts.damaged == 0) { box.innerHTML = ""; return; }
    box.innerHTML = "<div class=\"boardgrouplabel\">Warden's Levy</div><div class=\"d-flex gap-1 justify-content-center\">"
        + getBattleTileHtml("Fresh", "levyFresh", battle.levyFresh || 0, "fresh ship on Warden's Levy") + getBattleTileHtml("Damaged", "levyDamaged", battle.levyDamaged || 0, "damaged ship on Warden's Levy") + "</div>"
        + "<div class=\"imperialnote\">" + tagPlayerNames("These take the hits on Player " + battle.attacker.number + "'s ships first. They roll no dice. Destroyed ones go back to their owner's supply: no Trophies.") + "</div>";
}

registerCampaignHook("afterBattle", () => {
    // What the Battle window says is left on the card
    if (battle.attacker == null || battle.start == null || !hasWardensLevy(battle.attacker)) { return undefined; }
    const before = (battle.start.levyFresh || 0) + (battle.start.levyDamaged || 0), levy = getLevy(battle.attacker);
    if (before == 0) { return undefined; }
    // Damaged ones first, as they're destroyed first
    levy.sort((a, b) => Number(b.damaged) - Number(a.damaged));
    const left = (battle.levyFresh || 0) + (battle.levyDamaged || 0), gone = levy.splice(0, Math.max(levy.length - left, 0));
    levy.forEach((ship, index) => { ship.damaged = index < (battle.levyDamaged || 0); });
    if (gone.length > 0) { showMessageToast("Warden's Levy", gone.map(ship => "1 ship of Player " + ship.vassal + "'s").join(" and ") + " destroyed on the card: back to their supply, no Trophies."); }
    showCampaignPanel(battle.attacker);
    return undefined;
});

function getWardenPanelHtml(player) {
    // On the panels: who holds Claims of Nobility, and what's on the Levy
    const claims = getClaims();
    if (claims == null) { return ""; }
    const host = getClaimsHost(), lines = [];
    if (isClaimsHolder(player)) { lines.push("<b>Claims of Nobility:</b> " + (player.isHuman ? "you hold" : "holds") + " it"); }
    else if (hasFate(player, wardenFate)) {
        const holder = getClaimsHolder();
        lines.push("<b>Claims of Nobility:</b> " + (holder != null ? tagPlayerNames("Player " + holder.number) + " holds it" : host == null ? "in the Court deck" : host.number == claimsNumber ? "in the Court" : "on " + getCourtCard(host.number).name + " in the Court"));
    }
    if (hasWardensLevy(player)) {
        const levy = getLevy(player);
        lines.push("<b>Warden's Levy:</b> " + (levy.length == 0 ? "no ships" : levy.map(ship => "1 " + (ship.damaged ? "damaged" : "fresh") + " ship of " + tagPlayerNames("Player " + ship.vassal) + "'s").join(", ")));
    }
    return lines.length == 0 ? "" : "<div class=\"small mb-1\">" + lines.map(line => "<div>" + line + "</div>").join("") + "</div>";
}
