// Blighted Reach campaign (#304): resources kept on a card instead of in slots, and the Act II cards
// that go with them.
//   Pirate Hoard (the Pirate): resources it steals. It can spend them and they count for ambitions, but
//     they take no slots, Outrage leaves them, and each costs 2 keys to raid
//   Arsenal Keepers (216, the Peacekeeper): Weapons it takes. Frozen (campaign rulebook p.27): they count,
//     but can't be spent or given away. 2 keys each, no slots
//   Pirate Fleet (215): raid dice with no defending buildings, for resources only, at most 1 for each
//     damaged defending ship
//   Oath of Peace (the Peacekeeper): its Trophies go back, except Blight, and no Power from Warlord
//   Well of Empathy (the Pacifist): defending, the Trophies it takes go back, and it gains 1 Psionic for each
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// A player's resource counts include what's on these cards, so ambitions, the supply and spending need
// nothing more. How many of each are on a card: state.hoard { resource: count } and state.arsenal. The
// slots empty first when one is spent.

const hoardName = "Pirate Hoard", arsenalName = "Arsenal Keepers", wellName = "Well of Empathy";
const storedKeys = 2;

function hasHoard(player) {
    return campaign != null && campaignMode && campaign.act >= 2 && hasFate(player, 12);
}

function hasArsenal(player) {
    return campaign != null && campaignMode && player != null && (player.guildCards || []).includes(216);
}

function getArsenalCount(player) {
    return hasArsenal(player) ? Math.min(getCampaignPlayer(player).arsenal || 0, player.weaponsValue || 0) : 0;
}

function getWellCount(player) {
    // The Psionic on Well of Empathy: they can be spent, and Outrage leaves them (the user, 2026-12-21)
    return hasWellOfEmpathy(player) ? Math.min(getCampaignPlayer(player).well || 0, player.psionicsValue || 0) : 0;
}

function getHoardCount(player, resource = null) {
    // Of one resource, or them all
    if (!hasHoard(player)) { return 0; }
    if (resource == null) { return preludeResources.reduce((total, other) => total + getHoardCount(player, other), 0); }
    const frozen = resource == "weapons" ? getArsenalCount(player) : 0;
    return Math.min((getCampaignPlayer(player).hoard || {})[resource] || 0, Math.max((player[resource + "Value"] || 0) - frozen, 0));
}

registerCampaignHook("storedResources", (player, resource) => {
    // [{ on, count }]: how many of its resources are on a card, not in slots (slots.js)
    if (player == null || typeof player.number != "number" || campaign == null || getCampaignPlayer(player) == null) { return undefined; }
    const stores = [{ on: hoardName, count: getHoardCount(player, resource) }, { on: arsenalName, count: resource == "weapons" ? getArsenalCount(player) : 0 }, { on: wellName, count: resource == "psionics" ? getWellCount(player) : 0 }];
    return stores.filter(store => store.count > 0);
});

registerCampaignHook("frozenResources", (player, resource) => resource == "weapons" ? getArsenalCount(player) : undefined);

// Outrage doesn't discard what's on the Hoard. Weapon Outrage discards Arsenal Keepers, a Weapon card
// Nor what's on Well of Empathy
registerCampaignHook("keptOnOutrage", (player, resource) => getHoardCount(player, resource) + (resource == "psionics" ? getWellCount(player) : 0));

// What was last put on a card, for the advice on where a gained resource goes (slots.js showSlotAdvice)
let lastStored = null;

registerCampaignHook("storedAdvice", (player, resources) => {
    const stored = lastStored;
    if (stored == null || stored.player != player.number || !resources.every(resource => resource == stored.resource)) { return undefined; }
    lastStored = null;
    return "Put the " + preludeResourceNames[stored.resource] + " on its <b>" + stored.on + "</b>, not in a slot.";
});

registerCampaignHook("resourceChanged", (player, counter, before, returned = false) => {
    // After a count changes: a Weapon taken goes on Arsenal Keepers, and no more are on a card than it has.
    // returned: one it had already, coming back (Undo)
    if (campaign == null || !preludeResources.includes(counter)) { return undefined; }
    const state = getCampaignPlayer(player);
    if (state == null) { return undefined; }
    const now = player[counter + "Value"] || 0;
    if (counter == "weapons" && hasArsenal(player)) {
        if (now > before && !returned) { lastStored = { player: player.number, resource: counter, on: arsenalName }; }
        state.arsenal = Math.min((state.arsenal || 0) + (returned ? 0 : Math.max(now - before, 0)), now);
    }
    // A Psionic gained goes on Well of Empathy
    if (counter == "psionics" && hasWellOfEmpathy(player)) {
        if (now > before && !returned) { lastStored = { player: player.number, resource: counter, on: wellName }; }
        state.well = Math.min((state.well || 0) + (returned ? 0 : Math.max(now - before, 0)), now);
    }
    if (hasHoard(player)) {
        // Only as it goes down: several stolen are added to the count one at a time, after storeStolen
        if (now <= before || returned) { state.hoard = { ...(state.hoard || {}), [counter]: getHoardCount(player, counter) }; }
        // One that came back and has no slot was on the Hoard
        const over = returned && now > before ? getUsedSlots(player) - getOpenSlots(player).length : 0;
        if (over > 0) { state.hoard[counter] += Math.min(over, now - before); state.hoard[counter] = getHoardCount(player, counter); }
    }
    if (hasHoard(player) || hasArsenal(player) || hasWellOfEmpathy(player)) { showCampaignPanel(player); }
    return undefined;
});

registerCampaignHook("storeStolen", (player, resource, count) => {
    // Just before a resource it stole is added to its count: onto the Hoard
    if (!hasHoard(player) || !preludeResources.includes(resource)) { return undefined; }
    const state = getCampaignPlayer(player);
    state.hoard = { ...(state.hoard || {}), [resource]: Math.max(getHoardCount(player, resource) + count, 0) };
    if (count > 0) { lastStored = { player: player.number, resource: resource, on: hoardName }; }
    return true;
});

registerCampaignHook("takeStored", (player, resource, on) => {
    // One raided off a card, before it's taken off the count
    const state = getCampaignPlayer(player);
    if (on == hoardName) { state.hoard = { ...(state.hoard || {}), [resource]: Math.max(getHoardCount(player, resource) - 1, 0) }; }
    if (on == arsenalName) { state.arsenal = Math.max(getArsenalCount(player) - 1, 0); }
    if (on == wellName) { state.well = Math.max(getWellCount(player) - 1, 0); }
    return true;
});

// A Weapon goes on Arsenal Keepers, so it needs no empty slot
// And a Psionic on Well of Empathy
registerCampaignHook("takesNoSlot", (player, resource) => (resource == "weapons" && hasArsenal(player)) || (resource == "psionics" && hasWellOfEmpathy(player)) ? true : undefined);

registerCampaignHook("hoards", player => hasHoard(player) ? hoardName : undefined);

// The panel: a row for each card, under the Fate's own (fatebots.js getFatePanelHtml)

function getCardStoresHtml(player) {
    const row = (name, kind, counts, note) => "<div class=\"favors leaguerow\"><span class=\"lbl\">" + name + "</span>" + (counts.length == 0 ? "<span class=\"small\">empty</span>" : counts.map(([resource, count]) =>
        "<span class=\"favorstep\"><button type=\"button\" onclick=\"stepCardStore(" + player.number + ", '" + kind + "', '" + resource + "', -1)\" aria-label=\"One " + preludeResourceNames[resource] + " fewer on " + name + "\"><i class=\"bi bi-dash\"></i></button>"
        + "<span class=\"leagueres\">" + getGameIcon(resource) + count + "</span>"
        + "<button type=\"button\" onclick=\"stepCardStore(" + player.number + ", '" + kind + "', '" + resource + "', 1)\" aria-label=\"One " + preludeResourceNames[resource] + " more on " + name + "\"><i class=\"bi bi-plus\"></i></button></span>").join("")) + "</div>"
        + "<div class=\"small text-center mx-3 mb-2\">" + note + " Included in the resource counts.</div>";
    let html = "";
    if (hasHoard(player)) {
        html += row(hoardName, "hoard", preludeResources.filter(resource => player[resource + "Value"] > 0).map(resource => [resource, getHoardCount(player, resource)]), "2 keys each. Can be spent, counts for ambitions, safe from Outrage.");
    }
    if (hasArsenal(player)) { html += row(arsenalName, "arsenal", player.weaponsValue > 0 ? [["weapons", getArsenalCount(player)]] : [], "2 keys each. Frozen: counts, but can't be spent."); }
    if (hasWellOfEmpathy(player)) { html += row(wellName, "well", player.psionicsValue > 0 ? [["psionics", getWellCount(player)]] : [], "Any number of Psionic, no slots. 2 keys each to raid. Can be spent, counts for ambitions."); }
    return html;
}

function getCardStoreRowsHtml(player) {
    // In a Fate's own section (campaign.js, #317): a stepper for each type it has, the help under an (i)
    const row = (name, kind, counts, note) => {
        const key = kind + player.number;
        return "<div class=\"fateline\"><span class=\"lbl\">" + name + "</span>" + getInfoTapHtml(key) + (counts.length == 0 ? "<span class=\"fatedim\">Empty</span>" : "") + "</div>"
            + (counts.length == 0 ? "" : "<div class=\"fateline fatesteps\">" + counts.map(([resource, count]) =>
                "<span class=\"fatestep\"><button type=\"button\" onclick=\"stepCardStore(" + player.number + ", '" + kind + "', '" + resource + "', -1)\" aria-label=\"One " + preludeResourceNames[resource] + " fewer on " + name + "\"><i class=\"bi bi-dash\"></i></button>"
                + "<b>" + getGameIcon(resource) + count + "</b>"
                + "<button type=\"button\" onclick=\"stepCardStore(" + player.number + ", '" + kind + "', '" + resource + "', 1)\" aria-label=\"One " + preludeResourceNames[resource] + " more on " + name + "\"><i class=\"bi bi-plus\"></i></button></span>").join("") + "</div>")
            + getInfoNoteHtml(key, "<b>" + name + ":</b> " + note + " Included in the resource counts.");
    };
    let html = "";
    if (hasHoard(player)) {
        html += row(hoardName, "hoard", preludeResources.filter(resource => player[resource + "Value"] > 0).map(resource => [resource, getHoardCount(player, resource)]), "2 keys each. Can be spent, counts for ambitions, safe from Outrage.");
    }
    if (hasArsenal(player)) { html += row(arsenalName, "arsenal", player.weaponsValue > 0 ? [["weapons", getArsenalCount(player)]] : [], "2 keys each. Frozen: counts, but can't be spent."); }
    if (hasWellOfEmpathy(player)) { html += row(wellName, "well", player.psionicsValue > 0 ? [["psionics", getWellCount(player)]] : [], "any number of Psionic, no slots. 2 keys each to raid. Can be spent, counts for ambitions."); }
    return html;
}

function stepCardStore(number, kind, resource, change) {
    // Between its slots and the card: the count itself stays
    const player = getPlayer(number), state = getCampaignPlayer(player);
    if (kind == "arsenal") { state.arsenal = Math.min(Math.max(getArsenalCount(player) + change, 0), player.weaponsValue); }
    else if (kind == "well") { state.well = Math.min(Math.max(getWellCount(player) + change, 0), player.psionicsValue); }
    else { state.hoard = { ...(state.hoard || {}), [resource]: Math.max(getHoardCount(player, resource) + change, 0) }; state.hoard[resource] = getHoardCount(player, resource); }
    showCampaignPanel(player);
    SaveAllSettings();
}

// The Pirate's Act II objective

function getHoardLeads(player, steal = null) {
    // The types its Hoard has more of than each Rival has in all, frozen ones too. Not Guild cards. With 2
    // players the resources on the ambition boxes count as a Rival (Embarrass Your Rivals with Riches).
    // steal: { rival, resource }, as if it had stolen one
    const stolen = (resource, rival = null) => steal != null && steal.resource == resource && (rival == null || steal.rival === rival) ? 1 : 0;
    const rivalCount = (rival, resource) => (rival[resource + "Value"] || 0) - stolen(resource, rival) + (isFirstRegent(rival) && campaign.trust != null ? campaign.trust[resource] || 0 : 0) + ((getCampaignPlayer(rival).league || {})[resource] || 0);
    return preludeResources.filter(resource => {
        const held = getHoardCount(player, resource) + stolen(resource);
        return held > 0 && players.filter(rival => rival !== player && !rival.isNeutral).every(rival => held > rivalCount(rival, resource))
            && (players.length != 2 || held > getOutOfPlay(resource));
    });
}

// The Intermission after Act II

function getStoresResolutionText(player) {
    // What becomes of the resources on its cards, for its Resolution. "" if none
    const state = getCampaignPlayer(player);
    const held = preludeResources.filter(resource => getHoardCount(player, resource) > 0).map(resource => getHoardCount(player, resource) + " " + preludeResourceNames[resource]);
    const lines = [];
    if (held.length > 0) { lines.push("The Hoard's " + held.join(", ") + (state.completed ? " go to " + (player.isHuman ? "your" : "its") + " board, as many as fit, and the rest to the supply." : " go back to the supply.")); }
    if (getArsenalCount(player) > 0) { lines.push("The " + getArsenalCount(player) + " Weapon" + (getArsenalCount(player) == 1 ? "" : "s") + " on Arsenal Keepers (frozen) go back to the supply."); }
    return lines.length == 0 ? "" : " <b>" + lines.join(" ") + "</b> The app does this on the panels.";
}

function applyStoresIntermission(player) {
    // Before the Resolution takes its cards. The Hoard: to its board if it completed its objective, otherwise
    // to the supply. Frozen Weapons always go back (campaign rulebook p.28)
    const state = getCampaignPlayer(player);
    const frozen = getArsenalCount(player);
    if (frozen > 0) { setPlayerResource(player, "weapons", player.weaponsValue - frozen); }
    state.arsenal = 0;
    if (campaign.act != 2 || !hasHoard(player)) { return; }
    const held = preludeResources.map(resource => [resource, getHoardCount(player, resource)]).filter(([, count]) => count > 0);
    state.hoard = {};
    if (held.length == 0) { return; }
    if (!state.completed) { held.forEach(([resource, count]) => setPlayerResource(player, resource, player[resource + "Value"] - count)); return; }
    if (player.isHuman) {
        const over = getUsedSlots(player) - getOpenSlots(player).length;
        if (over > 0) { showMessageToast("Player " + player.number + ": Pirate Hoard", "You have " + over + " more resource" + (over == 1 ? "" : "s") + " than slots: return what doesn't fit, and take it off your panel."); }
        return;
    }
    const returned = returnExtraResources(player);
    if (returned.length > 0) { showMessageToast("Player " + player.number + ": Pirate Hoard", "No room for all of it: return " + [...new Set(returned)].map(resource => returned.filter(other => other == resource).length + " " + preludeResourceNames[resource]).join(", ") + " to the supply."); }
}

// Pirate Fleet

registerCampaignHook("raidsShips", player => player != null && (player.guildCards || []).includes(215) ? true : undefined);

// Oath of Peace

function hasOathOfPeace(player) {
    return campaign != null && campaignMode && campaign.act >= 2 && player != null && typeof player.number == "number" && hasFate(player, 15);
}

registerCampaignHook("returnsTrophies", player => hasOathOfPeace(player) ? "Oath of Peace" : hasWellOfEmpathy(player) && battle != null && player === battle.defender ? "Well of Empathy: 1 Psionic for each" : undefined);

// Well of Empathy: a Lore card, so it stays with its player in Act III, whatever Fate they then have
const pacifistFate = 14;

function hasWellOfEmpathy(player) {
    if (campaign == null || !campaignMode || campaign.act < 2 || player == null || typeof player.number != "number" || campaign.players[player.number] == null) { return false; }
    return hasFate(player, pacifistFate) || (campaign.act == 3 && getCampaignPlayer(player).previousFate == pacifistFate);
}

// "You cannot gain Power from scoring it. (You can still prevent Rivals from scoring.)"
registerCampaignHook("noAmbitionPower", (player, ambition) => ambition == "warlord" && hasOathOfPeace(player) ? "Oath of Peace: no Power" : undefined);

// What each owner has out as Trophies, at the start of a battle's results (flagships.js applyBattleFlagshipHits)
const trophyOwnerKeys = ["shipsTrophy", "agentsTrophy", "citiesAsTrophies", "starportsTrophy"];
let oathSnapshot = null;

function noteOathTrophies() {
    oathSnapshot = players.some(player => hasOathOfPeace(player) || hasWellOfEmpathy(player)) ? players.map(player => Object.fromEntries(trophyOwnerKeys.map(key => [key, player[key] || 0]))) : null;
}

registerCampaignHook("afterBattle", losses => {
    // Trophies it took in this battle go back to whose they are, except Blight
    const before = oathSnapshot;
    oathSnapshot = null;
    if (before == null) { return undefined; }
    const { attacker, defender } = battle;
    const firstRegent = campaign.firstRegent != null ? getPlayer(campaign.firstRegent) : null;
    // Who takes the attacker's pieces: the defender, or the First Regent for the Empire
    const other = typeof defender.number == "number" ? defender : defender.campaignDefender == "empire" ? firstRegent : null;
    const giveBack = owner => trophyOwnerKeys.forEach(key => { owner[key] = before[players.indexOf(owner)][key]; });
    let imperial = 0;
    if (hasOathOfPeace(attacker)) {
        players.filter(player => player !== attacker).forEach(giveBack);
        imperial += (losses.defenderImperial || 0) + (defender.campaignDefender == "empire" ? losses.defenderShips : 0);
    }
    if (other != null && other !== attacker && hasOathOfPeace(other)) {
        giveBack(attacker);
        imperial += losses.attackerImperial || 0;
    } else if (typeof defender.number == "number" && defender !== attacker && hasWellOfEmpathy(defender)) {
        // Well of Empathy, defending: the attacker's pieces it took go back, and a Psionic for each, up to the supply and its empty slots
        const taken = trophyOwnerKeys.reduce((total, key) => total + Math.max((attacker[key] || 0) - before[players.indexOf(attacker)][key], 0), 0) + (losses.attackerImperial || 0);
        giveBack(attacker);
        imperial += losses.attackerImperial || 0;
        if (taken > 0) {
            setPlayerResource(defender, "trophies", Math.max((defender.trophiesValue || 0) - taken, 0));
            // On the Well itself: no slots needed
            const gain = Math.min(taken, getResourceSupply("psionics"));
            if (gain > 0) { setPlayerResource(defender, "psionics", (defender.psionicsValue || 0) + gain); }
            showMessageToast("Player " + defender.number + ": Well of Empathy", "Its " + taken + " Trophies go back" + (gain > 0 ? ", and it gains " + gain + " Psionic" : "") + (gain < taken ? " (" + (taken - gain) + " fewer: the supply ran out)" : "") + ".");
        }
    }
    campaign.imperialTrophies = Math.max((campaign.imperialTrophies || 0) - imperial, 0);
    players.filter(hasOathOfPeace).forEach(player => setPlayerResource(player, "trophies", getBlightTrophies(player)));
    return undefined;
});

registerCampaignHook("save", () => {
    // Trophies it got any other way (Ransacked agents, a Demand, a deal) go back too. Not halfway through a battle's results
    if (campaign == null || campaign.players == null || oathSnapshot != null) { return undefined; }
    let returned = false;
    players.filter(hasOathOfPeace).forEach(player => {
        let extra = (player.trophiesValue || 0) - getBlightTrophies(player);
        if (extra <= 0) { return; }
        returned = true;
        setPlayerResource(player, "trophies", getBlightTrophies(player));
        // The app doesn't know whose they were: agents first, then ships
        ["agentsTrophy", "shipsTrophy"].forEach(key => players.filter(owner => owner !== player).forEach(owner => {
            const count = Math.min(owner[key] || 0, extra);
            if (count > 0) { owner[key] -= count; extra -= count; }
        }));
        showMessageToast("Player " + player.number + ": Oath of Peace", "It returns its Trophies, except Blight.");
    });
    // The players were saved before this
    if (returned) { SaveAllSettings(); }
    return undefined;
});

// "You cannot declare Warlord." "You cannot change Imperial Policy to War or enforce Imperial War Policy"
registerCampaignHook("declareBlocked", (player, card, ambition) => ambition == "warlord" && hasOathOfPeace(player) ? "Oath of Peace" : undefined);
