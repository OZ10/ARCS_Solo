// Restart this game (#257, the user's mock-up): the same players, colours and bots, their Leader and
// Lore cards, or in a Blighted Reach campaign their Act I Fates, from the start. For testing (the
// user: "will probably be removed in the future"). A campaign always restarts from Act I.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// What a restart hands out instead of the draft or the Fate choice, used once (leaders.js, campaign.js)
let restartLeaders = null;
let restartFates = null;

function recordRestartLeaders() {
    // Each player's Leader and Lore cards, once the draft (and the Archivist's extra Lore) is done
    saveSettingObject("restartLeaders", players.map(player => ({ number: player.number, leader: player.leader, lore: (player.lore || []).slice() })));
}

function getRestartLeaders() {
    // As dealt at the start, or for a game started before they were kept, what each holds now
    if (!leadersAndLore) { return null; }
    const saved = getSettingObject("restartLeaders");
    if (Array.isArray(saved) && saved.length == players.length) { return saved; }
    return players.every(player => player.leader != null) ? players.map(player => ({ number: player.number, leader: player.leader, lore: (player.lore || []).slice() })) : null;
}

function getRestartFates() {
    // The Act I Fates (campaign.firstFates, kept when they're revealed). An older campaign still in
    // Act I: the Fates now. Otherwise unknown, so they're chosen again
    if (!campaignMode || campaign == null) { return null; }
    if (campaign.firstFates != null) { return campaign.firstFates; }
    if (campaign.act == 1 && players.every(player => campaign.players[player.number] != null && campaign.players[player.number].fate != null)) {
        const fates = {};
        players.forEach(player => { fates[player.number] = campaign.players[player.number].fate; });
        return fates;
    }
    return null;
}

function showRestartTile() {
    // Only with a game in progress
    const tile = document.getElementById("restartGameButton");
    if (tile != null) { tile.classList.toggle("d-none", !isGameInProgress()); }
    const card = document.getElementById("restartGameCard");
    if (card != null && !isGameInProgress()) { card.classList.add("d-none"); }
}

function toggleRestartCard() {
    const card = document.getElementById("restartGameCard");
    if (card == null) { return; }
    const opening = card.classList.contains("d-none");
    if (opening) { card.innerHTML = getRestartCardHtml(); }
    card.classList.toggle("d-none", !opening);
    // The New Game card closes, as only one of them is open at a time
    if (opening) { bootstrap.Collapse.getOrCreateInstance(document.getElementById("newGamePlayers"), { toggle: false }).hide(); }
}

function getRestartCardHtml() {
    const leaders = getRestartLeaders();
    const fates = getRestartFates();
    const row = (player, what) => "<div class=\"d-flex justify-content-between align-items-center gap-2 py-1 border-bottom\"><span>" + getPlayerTag(player) + "</span><span class=\"small text-secondary text-end\">" + what + "</span></div>";
    const who = player => player.isHuman ? (isMultiHuman() ? "Human player" : "You") : "Bot (" + getDifficulty().name + ")";
    const rows = players.map(player => {
        const parts = [who(player)];
        const held = leaders != null ? leaders.find(item => item.number == player.number) : null;
        if (held != null) { parts.push(getLeaderCard(held.leader).name, ...(held.lore || []).map(number => getLoreCard(number).name)); }
        if (fates != null && fates[player.number] != null) { parts.push(getFate(fates[player.number]).name); }
        return row(player, parts.join(" &middot; "));
    }).join("");
    const kind = campaignMode ? " (Blighted Reach, Act I)" : leadersAndLore ? " (Leaders &amp; Lore)" : "";
    const starts = campaignMode
        ? "Act I set up again: the Blighted Reach map, new hands, Power, resources, Guild cards, the Court and each Fate's setup. "
            + (fates != null ? "No Fate choice: each keeps theirs." + (Object.values(fates).some(fate => getFate(fate).name == "Steward") ? " The First Regent goes to the Steward again." : "") : "The Act I Fates weren't kept for this campaign, so they're chosen again.")
        : "The board set up again from the setup card, new hands, Power, resources, Guild cards and the Court." + (leaders != null ? " No Leader or Lore draft: each keeps theirs." : "");
    return "<div class=\"optcardhead\">Restart this game</div>"
        + "<div class=\"optrow\"><div class=\"optlabel\">Keeps" + kind + "</div>" + rows + "</div>"
        + "<div class=\"optrow\"><div class=\"optlabel\">Starts again</div><div class=\"small text-secondary\">" + starts + "</div></div>"
        + "<div class=\"optrow\"><div class=\"small mb-2\">This game's progress is lost. Save it first if you want to come back to it.</div>"
        + "<div class=\"d-flex gap-2\"><button type=\"button\" class=\"btn btn-secondary flex-fill\" onclick=\"toggleRestartCard()\">Cancel</button>"
        + "<button type=\"button\" class=\"btn btn-primary flex-fill\" id=\"restartGameConfirm\" onclick=\"restartGame()\"><i class=\"bi bi-arrow-repeat\"></i> Restart</button></div></div>";
}

function restartGame() {
    // The New Game choices set to this game's, then a new game, handing out the same Leaders or Fates
    const count = players.length;
    const humans = players.filter(player => player.isHuman);
    const colours = humans.map(player => getPlayerColour(player));
    const fateMode = campaignMode && campaign != null && campaign.fateMode != null ? campaign.fateMode : null;
    const wasCampaign = campaignMode;
    const wasLeaders = leadersAndLore;
    restartLeaders = wasLeaders ? getRestartLeaders() : null;
    restartFates = wasCampaign ? getRestartFates() : null;

    setHumanCount(Math.max(humans.length, 1));
    colours.forEach((colour, index) => {
        const input = document.getElementById(index == 0 ? "humanColour" + colour : "humanColour" + (index + 1) + "_" + colour);
        if (input != null) { input.checked = true; }
    });
    document.getElementById("leadersAndLoreSwitch").checked = wasLeaders;
    const campaignSwitch = document.getElementById("campaignSwitch");
    if (campaignSwitch != null) { campaignSwitch.checked = wasCampaign; showCampaignOptions(); }
    if (fateMode != null) {
        ["humans", "bots"].forEach(key => {
            const input = document.getElementById((key == "humans" ? "humanFates" : "botFates") + (fateMode[key] == "pick" ? "Pick" : "Deal"));
            if (input != null) { input.checked = true; }
        });
    }
    showLeadersRowsChoice();
    document.getElementById("restartGameCard").classList.add("d-none");
    // As New Game does once a game is in progress, but without asking again: Restart was the answer
    setupGame(count);
    bootstrap.Modal.getOrCreateInstance(document.getElementById("numberOfPlayersModal")).hide();
}

document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("numberOfPlayersModal");
    if (modal != null) { modal.addEventListener("show.bs.modal", showRestartTile); }
    // Opening New Game closes the Restart card
    const newGame = document.getElementById("newGamePlayers");
    if (newGame != null) { newGame.addEventListener("show.bs.collapse", () => { const card = document.getElementById("restartGameCard"); if (card != null) { card.classList.add("d-none"); } }); }
});
