// The ambition track in the top bar, end of round scoring and the end of the game.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Which marker each declared ambition holds: an index into getRoundMarkers, highest first, one for
// each entry of declaredAmbitions. A declared ambition takes the highest marker still Available. A
// marker can be returned to Available (Populist Demands' Crisis, #258), so it isn't always the nth
// highest for the nth declared. Kept in step lazily, so every place that declares needn't know
let ambitionMarkerIndexes = [];

function getFreeMarkerIndex() {
    let index = 0;
    while (ambitionMarkerIndexes.includes(index)) { index++; }
    return index;
}

function getAmbitionMarkerIndexes() {
    if (ambitionMarkerIndexes.length > declaredAmbitions.length) { ambitionMarkerIndexes.length = declaredAmbitions.length; }
    while (ambitionMarkerIndexes.length < declaredAmbitions.length) { ambitionMarkerIndexes.push(getFreeMarkerIndex()); }
    return ambitionMarkerIndexes;
}

function getNextAmbitionMarker() {
    // [first, second] for the next ambition declared: the highest marker still Available, or null
    getAmbitionMarkerIndexes();
    const markers = getRoundMarkers(roundNumber);
    const index = getFreeMarkerIndex();
    return index < markers.length ? markers[index] : null;
}

function returnHighestDeclaredMarker() {
    // Populist Demands' Crisis: "Return the declared ambition marker of highest Power to Available
    // Ambitions." { ambition, marker, stillDeclared }, or null with none declared
    const indexes = getAmbitionMarkerIndexes();
    if (indexes.length == 0) { return null; }
    const at = indexes.indexOf(Math.min(...indexes));
    const ambition = declaredAmbitions[at];
    const index = indexes[at];
    returnAmbitionMarker(ambition, index);
    return { ambition: ambition, marker: getRoundMarkers(roundNumber)[index], stillDeclared: declaredAmbitions.includes(ambition) };
}

function getDeclaredAmbitionMarkers() {
    // The markers each declared ambition holds, grouped by ambition, in the order first declared
    const markers = getRoundMarkers(roundNumber);
    const indexes = getAmbitionMarkerIndexes();
    let grouped = [];

    declaredAmbitions.forEach((ambition, index) => {
        // There are only three markers
        if (indexes[index] >= markers.length) { return; }

        let group = grouped.find(g => g.ambition == ambition);
        if (group == null) {
            group = { ambition: ambition, markers: [] };
            grouped.push(group);
        }
        group.markers.push(markers[indexes[index]]);
    });

    return grouped;
}

// How many markers each ambition had when the top bar was last shown, so a newly declared one
// can flip over (null until first shown, so nothing flips on loading)
let shownAmbitionMarkers = null;

function updateAmbitionsDisplay() {
    // Show every ambition in the top bar, with the markers on any that have been
    // declared, followed by the marker the next declared ambition will take
    const track = document.getElementById("ambitionTrack");
    disposeTooltips(track);
    track.replaceChildren();

    const declared = getDeclaredAmbitionMarkers();
    const before = shownAmbitionMarkers;
    shownAmbitionMarkers = {};
    declared.forEach(group => { shownAmbitionMarkers[group.ambition] = group.markers.length; });

    // In a campaign, new ambitions such as Edenguard come after the one they replace (campaignhooks.js)
    (runCampaignHook("ambitionList") || ambitions).forEach(ambition => {
        const group = declared.find(g => g.ambition == ambition);
        const points = (group == null) ? "&ndash;" : group.markers.map(m => m[0] + "/" + m[1]).join(" + ");

        // Tapping the chip shows how the ambition is won and, once declared, what it's worth
        let info = "<b>" + ambition.toUpperCase() + "</b><br>" + ambitionConditions[ambition];
        if (group != null) {
            const first = group.markers.reduce((sum, m) => sum + m[0], 0);
            const second = group.markers.reduce((sum, m) => sum + m[1], 0);
            info += "<br>1st: " + first + " &middot; 2nd: " + second;
        }

        // Tapping it opens the Declare window for it, for any player (#174)
        const chip = createAmbitionChip(ambition.toUpperCase(), points, (group == null) ? "" : "ambitiondeclared", info, () => showAmbitionWindow(ambition));
        chip.dataset.ambition = ambition;
        // Just declared: it flips over, like turning over the marker
        if (before != null && group != null && group.markers.length > (before[ambition] || 0)) { chip.classList.add("ambitionflip"); }
        track.appendChild(chip);
    });

    const nextMarker = getNextAmbitionMarker();
    const next = nextMarker != null ? nextMarker.join("/") : "none";
    track.appendChild(createAmbitionChip("NEXT", next, "ambitionnext", "The marker the next declared ambition will take"));

    // In a campaign, the Doctrine and Ideal markers, and Monopolies (campaignhooks.js)
    runCampaignHook("ambitionsShown");
    refreshTooltips();
}

function createAmbitionChip(name, points, style, info, onTap = null) {
    // A button so it can be tapped on a device. An ambition opens its Declare window (#174); the
    // NEXT chip's tooltip shows when tapped and hides when anything else is tapped (focus trigger)
    const chip = document.createElement("button");
    chip.type = "button";
    chip.classList.add("ambitionchip");
    if (style != "") { chip.classList.add(style); }

    if (onTap != null) {
        chip.onclick = onTap;
        chip.setAttribute('aria-label', name + ": declare");
    } else {
        chip.setAttribute('data-bs-toggle', 'tooltip');
        chip.setAttribute('data-bs-trigger', 'focus');
        chip.setAttribute('data-bs-html', 'true');
        chip.setAttribute('data-bs-placement', 'bottom');
        chip.setAttribute('data-bs-custom-class', 'custom-tooltip');
        chip.setAttribute('title', info);
    }

    const nameDiv = document.createElement("div");
    nameDiv.classList.add("ambitionname");
    // Its icon above the word (#132)
    const icon = getGameIcon(name);
    nameDiv.innerHTML = (icon != "" ? "<span class=\"chipicon\">" + icon + "</span>" : "") + name;

    const pointsDiv = document.createElement("div");
    pointsDiv.classList.add("ambitionpoints");
    pointsDiv.innerHTML = points;

    chip.append(nameDiv, pointsDiv);
    return chip;
}

function getAmbitionMarkerChoices(ambition) {
    // The markers this ambition holds, as [{ index, marker }], highest first
    const markers = getRoundMarkers(roundNumber);
    const indexes = getAmbitionMarkerIndexes();
    return declaredAmbitions.map((declared, at) => declared == ambition && indexes[at] < markers.length ? { index: indexes[at], marker: markers[indexes[at]] } : null)
        .filter(choice => choice != null).sort((a, b) => a.index - b.index);
}

function getReturnMarkerHtml(ambition, confirming) {
    // Declared by mistake: return a marker to Available Ambitions, asked first (the user's mock-up)
    const choices = getAmbitionMarkerChoices(ambition);
    if (choices.length == 0) { return ""; }
    const name = capitalise(ambition);
    const chosen = choices.find(choice => choice.index === confirming);
    if (chosen != null) {
        const other = choices.find(choice => choice !== chosen);
        return "<div class=\"turnsection mt-3\" id=\"ambitionReturnConfirm\"><div class=\"turnlabel\">Return a marker</div>"
            + "<p class=\"small mb-2\">Return " + name + "'s <b>" + chosen.marker.join("/") + "</b> marker to Available Ambitions? "
            + (other != null ? name + " keeps its " + other.marker.join("/") + " marker." : name + " is no longer declared.") + " The next ambition declared takes the " + chosen.marker.join("/") + ".</p>"
            + "<div class=\"d-flex gap-2\"><button type=\"button\" class=\"btn btn-secondary flex-fill\" onclick=\"showAmbitionWindow('" + ambition + "')\">Cancel</button>"
            + "<button type=\"button\" class=\"btn btn-primary flex-fill\" id=\"ambitionReturnDone\" onclick=\"confirmReturnMarker('" + ambition + "', " + chosen.index + ")\">Return the " + chosen.marker.join("/") + "</button></div></div>";
    }
    return "<div class=\"turnsection mt-3\"><div class=\"turnlabel\">Declared by mistake?</div><div class=\"d-grid gap-2\">"
        + choices.map(choice => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" id=\"ambitionReturn_" + choice.index + "\" onclick=\"showAmbitionWindow('" + ambition + "', " + choice.index + ")\">"
            + "<i class=\"bi bi-arrow-counterclockwise\"></i> Return its " + choice.marker.join("/") + " marker"
            + "<small class=\"d-block text-secondary\">" + (choices.length > 1 ? name + " keeps its other marker" : name + " is no longer declared") + "</small></button>").join("") + "</div></div>";
}

function returnAmbitionMarker(ambition, markerIndex) {
    // That marker back to Available Ambitions: the others keep theirs, and the next declared takes it
    const indexes = getAmbitionMarkerIndexes();
    const at = declaredAmbitions.findIndex((declared, position) => declared == ambition && indexes[position] == markerIndex);
    if (at < 0) { return false; }
    declaredAmbitions.splice(at, 1);
    ambitionMarkerIndexes.splice(at, 1);
    runCampaignHook("ambitionReturned", ambition, markerIndex);
    updateAmbitionsDisplay();
    SaveAllSettings();
    return true;
}

function confirmReturnMarker(ambition, markerIndex) {
    const marker = getRoundMarkers(roundNumber)[markerIndex];
    bootstrap.Modal.getOrCreateInstance(document.getElementById("ambitionWindow")).hide();
    if (!returnAmbitionMarker(ambition, markerIndex)) { return; }
    showMessageToast(capitalise(ambition), "Its " + marker.join("/") + " marker is back in Available Ambitions." + (declaredAmbitions.includes(ambition) ? "" : " " + capitalise(ambition) + " is no longer declared."));
    // A turn's summary follows what's declared
    if (awaitingDone != null && getPlayer(awaitingDone) != null) { showTurnDone(getPlayer(awaitingDone)); }
}

function showAmbitionWindow(ambition, confirming = null) {
    // How it's won, what it's worth, and a button for each player to declare it: on a turn, or
    // outside one, such as with Populist Demands (#174). Once declared, its markers can be returned
    const group = getDeclaredAmbitionMarkers().find(g => g.ambition == ambition);
    const next = getNextAmbitionMarker();
    const name = capitalise(ambition);
    let html = "<p class=\"mb-1\"><b>" + capitalise(ambitionConditions[ambition]) + ".</b>"
        + (group != null ? " Declared: " + group.markers.reduce((sum, m) => sum + m[0], 0) + " for 1st, " + group.markers.reduce((sum, m) => sum + m[1], 0) + " for 2nd." : "") + "</p>";
    if (next == null) {
        html += "<p class=\"small text-secondary mb-0\">All the ambition markers are placed this round.</p>";
    } else {
        html += "<p class=\"small text-secondary mb-2\">Declared now, it takes the next marker: <b>" + next[0] + "</b> for 1st, <b>" + next[1] + "</b> for 2nd. Who declares it?</p>"
            + "<div class=\"d-grid gap-2\">" + players.map(player => "<button type=\"button\" class=\"btn btn-outline-secondary text-start\" onclick=\"declareFromTopBar('" + ambition + "', " + player.number + ")\">"
                + getPlayerTag(player) + " declares " + name + "</button>").join("") + "</div>";
    }
    html += getReturnMarkerHtml(ambition, confirming);
    // In a campaign, its Ideal marker (campaignhooks.js)
    html += runCampaignHook("ambitionWindowExtra", ambition) || "";
    document.getElementById("ambitionWindowTitle").innerHTML = (getGameIcon(ambition) != "" ? getGameIcon(ambition) + " " : "") + name;
    document.getElementById("ambitionWindowBody").innerHTML = html;
    bootstrap.Modal.getOrCreateInstance(document.getElementById("ambitionWindow")).show();
}

function declareFromTopBar(ambition, playerNumber) {
    const player = getPlayer(playerNumber);
    bootstrap.Modal.getOrCreateInstance(document.getElementById("ambitionWindow")).hide();
    if (declaredAmbitions.length >= getRoundMarkers(roundNumber).length) { return; }
    if (!canDeclareAmbition(player)) {
        showMessageToast("Feastbringer, Generous", "Player " + player.number + " needs a Guild card to give before they can declare.");
        return;
    }
    showMessageToast("Player " + player.number, getAmbitionDeclaredMessage(ambition));
    declaredAmbitions.push(ambition);
    updateAmbitionsDisplay();
    onAmbitionDeclared(player);
    if (awaitingDone == player.number) { showTurnDone(player); }
    SaveAllSettings();
}

function showScoringModal() {
    // Each declared ambition as a card with its 1st and 2nd place Power, a row for each player with
    // their count, place and Power, then everyone's Power after scoring
    const list = document.getElementById("scoringList");
    list.replaceChildren();

    document.getElementById("scoringModalTitle").innerHTML = "Round " + roundNumber + "<small>Scoring</small>";
    document.getElementById("scoringNeutralNote").classList.toggle("d-none", players.length != 2);

    getDeclaredAmbitionMarkers().forEach(group => {
        const section = document.createElement("div");
        section.classList.add("scoringambition", "scorecard");
        section.dataset.ambition = group.ambition;
        section.dataset.markers = JSON.stringify(group.markers);

        const first = group.markers.reduce((sum, marker) => sum + marker[0], 0);
        const second = group.markers.reduce((sum, marker) => sum + marker[1], 0);
        const header = document.createElement("div");
        header.classList.add("scorehead");
        header.innerHTML = "<div><div class=\"scorename\">" + capitalise(group.ambition) + "</div><div class=\"scorecond\">" + ambitionConditions[group.ambition] + "</div></div>"
            + "<div class=\"medals\"><span class=\"medal gold\">" + first + "<small>1st</small></span><span class=\"medal silver\">" + second + "<small>2nd</small></span></div>";
        section.appendChild(header);

        // With 2 players the neutral resources on the ambition box score like a third player
        let scorers = players.slice();
        if (players.length == 2 && neutralAmbitions.includes(group.ambition)) { scorers.push(neutralPlayer); }

        scorers.forEach((player, index) => {
            const row = document.createElement("div");
            row.classList.add("scorerow");
            const id = group.ambition + "_" + player.number;
            row.id = "scoreRow_" + id;
            // The rows appear one after another
            row.style.animationDelay = (index * 0.08) + "s";

            const label = document.createElement("label");
            label.classList.add("scorewho");
            label.htmlFor = "scoreCount_" + id;
            // On the player's colour (#107)
            label.innerHTML = player.isNeutral ? "Neutral" : getPlayerTag(player);

            // Filled in from the resources being tracked, but can be changed
            const step = document.createElement("div");
            step.classList.add("scorestep");
            const stepButton = (change, icon) => {
                const button = document.createElement("button");
                button.type = "button";
                button.innerHTML = "<i class=\"bi " + icon + "\"></i>";
                button.setAttribute("aria-label", (change > 0 ? "One more for " : "One fewer for ") + (player.isNeutral ? "Neutral" : "Player " + player.number));
                button.onclick = () => { input.value = Math.max((parseInt(input.value) || 0) + change, 0); updateScoringPreview(); };
                return button;
            };
            const input = document.createElement("input");
            input.type = "number";
            input.min = "0";
            input.id = "scoreCount_" + id;
            input.dataset.player = player.number;
            // The neutral count is remembered from the last time it was scored
            input.value = player.isNeutral ? (neutralCounts[group.ambition] || 0)
                : ambitionResources[group.ambition](player);
            input.oninput = updateScoringPreview;

            step.append(stepButton(-1, "bi-dash"), input, stepButton(1, "bi-plus"));

            const place = document.createElement("span");
            place.classList.add("scoreplace");
            place.id = "scorePlace_" + id;

            const points = document.createElement("span");
            points.classList.add("scorepoints");
            points.id = "scorePoints_" + id;

            row.append(label, step, place, points);
            section.appendChild(row);
        });

        list.appendChild(section);
    });

    // Everyone's Power after scoring, against the Power that wins
    const power = document.createElement("div");
    power.classList.add("powersummary");
    power.id = "scoringPower";
    power.innerHTML = "<div class=\"sectionlabel\">Power after scoring</div>" + players.map(player =>
        "<div class=\"powerline\">" + getPlayerTag(player) + "<div class=\"powerbar\"><div class=\"now playerbanner" + getPlayerColour(player) + "\" id=\"powerNow_" + player.number + "\"></div>"
        + "<div class=\"gain playerbanner" + getPlayerColour(player) + "\" id=\"powerGain_" + player.number + "\"></div></div>"
        + "<span class=\"powernum\" id=\"powerNum_" + player.number + "\"></span></div>").join("")
        + "<div class=\"powertarget\">" + getPowerTarget().text + "</div>";
    list.appendChild(power);

    updateScoringPreview();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("scoringModal")).show();
}

function getScoringResults() {
    // Work out the points for each declared ambition from the counts in the scoring modal
    let results = [];

    document.querySelectorAll("#scoringList .scoringambition").forEach(section => {
        const counts = [...section.querySelectorAll("input")].map(input => ({
            player: (input.dataset.player == neutralPlayer.number) ? neutralPlayer : getPlayer(input.dataset.player),
            count: parseInt(input.value) || 0
        }));

        scoreAmbition(counts, JSON.parse(section.dataset.markers), section.dataset.ambition).forEach(result => {
            // A campaign card can stop its holder gaining the Power, but not its place (Oath of Peace)
            const noPower = result.player.isNeutral ? null : runCampaignHook("noAmbitionPower", result.player, section.dataset.ambition);
            results.push({ ambition: section.dataset.ambition, player: result.player, points: noPower != null ? 0 : result.points, cityBonus: noPower != null ? 0 : result.cityBonus, note: noPower != null ? noPower : result.note, place: result.place });
        });
    });

    return results;
}

function updateScoringPreview() {
    document.querySelectorAll("#scoringList .scorepoints").forEach(span => { span.innerHTML = "&ndash;"; span.classList.add("zero"); });
    document.querySelectorAll("#scoringList .scoreplace").forEach(span => { span.innerHTML = ""; span.classList.remove("first", "second"); });
    document.querySelectorAll("#scoringList .scorerow").forEach(row => row.classList.remove("winner"));

    const results = getScoringResults();
    // A campaign's Commonwealth Ambition, explained under its ambition (campaign/commonwealth.js)
    if (typeof showCommonwealthScoringNote == "function") { showCommonwealthScoringNote(results); }
    results.forEach(result => {
        const id = result.ambition + "_" + result.player.number;
        // The points include any city bonus, which is shown underneath, with any Leader's note
        const bonus = (result.cityBonus > 0) ? "<span class=\"scorebonus\">incl. " + result.cityBonus + " city bonus</span>" : "";
        const note = (result.note != null) ? "<span class=\"scorebonus\">" + result.note + "</span>" : "";
        const span = document.getElementById("scorePoints_" + id);
        span.classList.toggle("zero", !(result.points > 0) && !result.player.isNeutral);
        // The neutral takes a place from the players but gains no power
        span.innerHTML = result.player.isNeutral ? "<span class=\"scorebonus\">places (no power)</span>" : (result.points > 0 ? "+" + result.points : "0") + bonus + note;
        const place = document.getElementById("scorePlace_" + id);
        if (result.place == 1) { place.innerHTML = "1st"; place.classList.add("first"); document.getElementById("scoreRow_" + id).classList.add("winner"); }
        else if (result.place == 2) { place.innerHTML = "2nd"; place.classList.add("second"); }
    });

    // Power after scoring: now, and striped, what this round adds
    const target = getPowerTarget().target;
    const width = value => Math.min(value / target * 100, 100) + "%";
    players.forEach(player => {
        const gain = results.filter(result => result.player === player).reduce((total, result) => total + result.points, 0);
        const now = document.getElementById("powerNow_" + player.number);
        if (now == null) { return; }
        now.style.width = width(player.powerValue);
        const bar = document.getElementById("powerGain_" + player.number);
        bar.style.left = width(player.powerValue);
        bar.style.width = width(Math.min(gain, Math.max(target - player.powerValue, 0)));
        document.getElementById("powerNum_" + player.number).innerHTML = "<b>" + (player.powerValue + gain) + "</b>" + (gain > 0 ? " <span class=\"text-success\">+" + gain + "</span>" : "");
    });
}

function confirmScoring() {
    let summary = [];
    const powerBefore = {};
    players.forEach(player => { powerBefore[player.number] = player.powerValue; });

    // A campaign's objectives can advance for ambitions won (campaignhooks.js)
    // Worked out once: a hook may change what a later count would give (the Commonwealth marker goes back)
    const results = getScoringResults();
    runCampaignHook("ambitionsScored", results);
    results.filter(result => !result.player.isNeutral).forEach(result => {
        setPlayerPower(result.player, result.player.powerValue + result.points);
        if (result.points > 0) {
            summary.push("Player " + result.player.number + " +" + result.points + " (" + result.ambition
                + (result.cityBonus > 0 ? ", incl. " + result.cityBonus + " city bonus" : "") + ")");
        }
    });

    // Remember the neutral counts for the next time those ambitions are scored. The neutral's
    // weapons on Warlord stay, as they aren't trophies taken in battle
    document.querySelectorAll("#scoringList input[data-player=\"" + neutralPlayer.number + "\"]").forEach(input => {
        neutralCounts[input.closest(".scoringambition").dataset.ambition] = parseInt(input.value) || 0;
    });

    // Once Warlord has been scored everyone's trophies go back, and likewise captives for Tyrant
    let returned = [];
    const scored = [...document.querySelectorAll("#scoringList .scoringambition")].map(section => section.dataset.ambition);
    Object.entries(scoredAmbitionReturns).forEach(([ambition, resource]) => {
        if (!scored.includes(ambition)) { return; }
        // A campaign Fate may keep some (the Survivalist's Vow of Survival: 1 Captive per Bunker)
        const kept = {};
        players.forEach(player => { kept[player.number] = runCampaignHook("keptOnReturn", player, resource) || 0; });
        players.forEach(player => {
            player[resource + "Value"] = kept[player.number];
            const input = document.getElementById(resource + "Value_" + player.number);
            if (input != null) { input.value = kept[player.number]; }
        });
        returned.push("All " + resource + " returned" + players.filter(player => kept[player.number] > 0).map(player => ", except Player " + player.number + " keeps " + kept[player.number] + " (" + (runCampaignHook("keptOnReturnBy", player) || "Vow of Survival") + ")").join(""));
        // Agents held as Captives or Trophies go back to their owners (#123)
        // (counted on their owners). Any kept stay held: the app doesn't know whose, so it takes them from the owners in turn
        let stillHeld = Object.values(kept).reduce((total, count) => total + count, 0);
        const key = resource == "captives" ? "agentsCaptive" : "agentsTrophy";
        players.forEach(player => { const held = kept[player.number] > 0 ? 0 : Math.min(player[key] || 0, stillHeld); stillHeld -= held; player[key] = held; });

        // Cities held as Trophies go back on their owners' boards, which can cover slots again
        if (resource == "trophies") {
            if (typeof campaign != "undefined" && campaign != null) { campaign.imperialTrophies = 0; if (typeof returnBlightTrophies == "function") { returnBlightTrophies(kept); } }
            players.forEach(player => {
                player.citiesAsTrophies = 0;
                // And ships to their owners' supplies (#160)
                player.shipsTrophy = 0;
                player.starportsTrophy = 0;
                const overCapacity = getOverCapacityAdvice(player);
                if (overCapacity != null) { returned.push("Player " + player.number + ": " + overCapacity); }
            });
        }
    });

    // A Cartel's holder keeps that resource's supply, and after scoring their Rivals discard
    // all of it (Material Cartel, Fuel Cartel, and a campaign's other Cartels)
    players.flatMap(getPlayerGuildCards).filter(card => card != null && card.holdsSupply != null).forEach(card => {
        const holder = getGuildCardHolder(card.number);
        if (holder == null) { return; }
        players.filter(player => player !== holder).forEach(player => {
            player[card.holdsSupply + "Value"] = 0;
            const input = document.getElementById(card.holdsSupply + "Value_" + player.number);
            if (input != null) { input.value = 0; }
        });
        returned.push("Rivals of Player " + holder.number + " discard all " + preludeResourceNames[card.holdsSupply].toLowerCase() + " (" + card.name + ")");
    });

    // Fuel-Drinker (Lavish)
    returned = returned.concat(applyLeaderAfterScoring(scored));

    // The ambitions have been scored, so clear them to stop them being scored again
    declaredAmbitions = [];
    updateAmbitionsDisplay();
    SaveAllSettings();

    showMessageToast("Round " + roundNumber + " Scores", (summary.length > 0 ? summary : ["Nobody scored"]).concat(returned).join("<br>"));
    players.forEach(player => { if (player.powerValue > powerBefore[player.number]) { animatePower(player, powerBefore[player.number]); } });

    // Carry on once the scoring modal has closed, as the game over
    // modal can't open while another modal is still closing
    document.getElementById("scoringModal").addEventListener('hidden.bs.modal', () => {
        startNextRound();
    }, { once: true });
}

function getPowerTarget() {
    // The Power that wins, for the bars in the scoring window. A campaign Act has none (campaignhooks.js)
    return runCampaignHook("powerTarget") || { target: powerToWin[players.length], text: powerToWin[players.length] + " Power wins" };
}

function setPlayerPower(player, power) {
    player.powerValue = power;

    const input = document.getElementById("powerValue_" + player.number);
    if (input != null) { input.value = power; }

    const header = document.getElementById("playerpower" + player.number);
    if (header != null) { header.innerHTML = getPowerBannerHtml(power); }
    refreshPanelSections(player);
}

function isGameOver() {
    // A campaign Act ends by its own rule (campaignhooks.js)
    const campaignOver = runCampaignHook("isGameOver");
    if (campaignOver !== undefined) { return campaignOver; }
    return roundNumber >= 5 || players.some(player => player.powerValue >= powerToWin[players.length]);
}

function getTurnOrderPosition(player) {
    // 0 for the player with the initiative, then 1, 2... going round the table
    const leader = getPlayerWithInitiative();
    return (player.number - leader.number + players.length) % players.length;
}

function showGameOverModal() {
    // Any message still showing (such as the scores) would cover who won (#121)
    document.querySelectorAll(".toast.show").forEach(toast => bootstrap.Toast.getOrCreateInstance(toast).hide());
    // A campaign Act ends with the Intermission, or the campaign's own winner (campaignhooks.js)
    if (runCampaignHook("showGameOver") === true) { return; }
    // Most power wins. A tie goes to whoever is earliest in turn order (rulebook p.19)
    const standings = players.slice().sort((a, b) => (b.powerValue - a.powerValue) || (getTurnOrderPosition(a) - getTurnOrderPosition(b)));
    const winner = standings[0];
    const tied = standings.filter(player => player.powerValue == winner.powerValue);
    const target = powerToWin[players.length];
    const reachedTarget = standings.filter(player => player.powerValue >= target);

    document.getElementById("gameOverReason").innerHTML = "<div class=\"gameoverwinner playerbanner" + getPlayerColour(winner) + "\"><div class=\"gameovertitle\">Player " + winner.number + " wins</div></div>"
        + ((reachedTarget.length > 0)
        ? reachedTarget.map(getPlayerTag).join(" and ") + " reached " + target + " power"
        : "The end of round 5")
        + (tied.length > 1 ? "<br><small class=\"text-muted\">Tied on power: the earliest in turn order wins</small>" : "");

    const list = document.getElementById("gameOverList");
    list.replaceChildren();

    standings.forEach(player => {
        const row = document.createElement("div");
        row.classList.add("fs-5");
        if (player === winner) { row.classList.add("fw-bold"); }
        row.innerHTML = getPlayerTag(player) + ": " + player.powerValue + " power";
        list.appendChild(row);
    });

    bootstrap.Modal.getOrCreateInstance(document.getElementById("gameOverModal")).show();
}
