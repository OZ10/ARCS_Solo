// Collapsible panel sections (#152). Each player's Resources (with Outrage), Board and Guild cards
// sit under a header that can be tapped to open or close them; a closed header shows small counts.
// The hand and Play Card always show. Options chooses how they start (saved on the device):
// "open" (always open), "turn" (closed until the player has played, then open until the next
// player's turn) or "closed" (tap to open). A closed section the app changes (after a battle, a tax,
// a prelude or scoring) opens until the next player's turn.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const panelSectionModes = ["open", "turn", "closed"];
const defaultPanelSectionMode = "turn";
const panelSectionKeys = ["res", "board", "guild"];
const panelSectionTitles = { res: "Resources", board: "Board", guild: "Guild cards" };
let panelSectionMode = defaultPanelSectionMode;

// By player number: { manual: { key: open }, flash: { key: true }, seen: { key: signature } }
let panelSectionState = {};

function getPanelSectionState(player) {
    if (panelSectionState[player.number] == null) { panelSectionState[player.number] = { manual: {}, flash: {}, seen: {} }; }
    return panelSectionState[player.number];
}

function setUpPanelSections(player, playerPanel) {
    // Wrap the panel's sections in headers. Called on the panel copied from the template
    const number = player.number;
    const resourcesLabel = playerPanel.querySelector(":scope > .sectionlabel");
    const tiles = resourcesLabel.nextElementSibling;
    const outrage = playerPanel.querySelector(".outragerow");
    const board = playerPanel.querySelector(".boardsection");
    const guild = playerPanel.querySelector("#guildcards" + number);
    resourcesLabel.remove();
    const boardLabel = board.querySelector(":scope > .sectionlabel");
    if (boardLabel != null) { boardLabel.remove(); }

    const wrap = (key, elements) => {
        const header = document.createElement("button");
        header.type = "button";
        header.className = "secthead";
        header.id = "secthead_" + key + "_" + number;
        header.setAttribute("aria-controls", "sectbody_" + key + "_" + number);
        header.setAttribute("onclick", "togglePanelSection(" + number + ", '" + key + "')");
        header.innerHTML = "<span class=\"sectionlabel\">" + panelSectionTitles[key] + "</span><span class=\"sectmini\" id=\"sectmini_" + key + "_" + number + "\"></span><i class=\"sectchevron bi bi-chevron-down\" aria-hidden=\"true\"></i>";
        const body = document.createElement("div");
        body.className = "sectbody";
        body.id = "sectbody_" + key + "_" + number;
        elements[0].before(header);
        header.after(body);
        elements.forEach(element => body.appendChild(element));
    };
    wrap("res", [tiles, outrage]);
    wrap("board", [board]);
    wrap("guild", [guild]);
}

function getPanelSectionSignature(player, key) {
    // What the section shows, to tell when the app has changed it
    if (key == "res") { return preludeResources.concat(["captives", "trophies", "power"]).map(counter => player[counter + "Value"]).join() + "|" + (player.outraged || []).join(); }
    if (key == "board") { return ["shipsBoard", "starports"].concat(cityCounters).map(counter => player[counter + "Value"]).join(); }
    return (player.guildCards || []).join();
}

function isPanelSectionOpen(player, key) {
    const state = getPanelSectionState(player);
    if (state.manual[key] != null) { return state.manual[key]; }
    if (state.flash[key]) { return true; }
    if (panelSectionMode == "open") { return true; }
    if (panelSectionMode == "closed") { return false; }
    return player.hasPlayedACardThisTurn === true;
}

function getPanelSectionMini(player, key) {
    // The small counts on a closed header
    const item = (icon, value) => "<span>" + icon + value + "</span>";
    if (key == "res") {
        const outraged = (player.outraged || []).length;
        return preludeResources.filter(resource => player[resource + "Value"] > 0).map(resource => item(getGameIcon(resource), player[resource + "Value"])).join("")
            + ["captives", "trophies"].filter(counter => player[counter + "Value"] > 0).map(counter => item(getGameIcon(counter), player[counter + "Value"])).join("")
            + item(getGameIcon("power"), player.powerValue)
            + (outraged > 0 ? "<span class=\"sectoutrage\">Outrage " + outraged + "</span>" : "");
    }
    if (key == "board") {
        // Words or icons, as the Display option says (#264)
        return "<span>" + getPieceLabelHtml("ships", "Ships ", "Ships") + player.shipsBoardValue + "</span><span>" + getPieceLabelHtml("starports", "Starports ", "Starports") + (player.starportsValue || 0)
            + "</span><span>" + getPieceLabelHtml("cities", "Cities ", "Cities") + getCityCount(player) + "</span>";
    }
    return "<span>" + (player.guildCards || []).length + "</span>";
}

function refreshPanelSections(player) {
    // Show each section open or closed, with its counts. A closed section whose values changed
    // since it was last seen opens until the next player's turn
    if (player == null || document.getElementById("secthead_res_" + player.number) == null) { return; }
    const state = getPanelSectionState(player);
    panelSectionKeys.forEach(key => {
        const signature = getPanelSectionSignature(player, key);
        if (state.seen[key] != null && state.seen[key] != signature && !isPanelSectionOpen(player, key)) { state.flash[key] = true; }
        state.seen[key] = signature;
        const open = isPanelSectionOpen(player, key);
        const header = document.getElementById("secthead_" + key + "_" + player.number);
        header.classList.toggle("open", open);
        header.setAttribute("aria-expanded", open ? "true" : "false");
        header.querySelector(".sectchevron").className = "sectchevron bi bi-chevron-" + (open ? "up" : "down");
        document.getElementById("sectmini_" + key + "_" + player.number).innerHTML = getPanelSectionMini(player, key);
        slidePanelSection(document.getElementById("sectbody_" + key + "_" + player.number), open);
    });
    // In a campaign, what a panel shows besides its counts, such as a Monopoly (campaignhooks.js)
    runCampaignHook("panelRefreshed", player);
}

function slidePanelSection(body, open) {
    // Opens or closes sliding, like the player panels (the user); at once if it isn't on screen, or
    // the device asks for less motion
    const wasOpen = body.dataset.open != null ? body.dataset.open == "1" : !body.classList.contains("d-none");
    body.dataset.open = open ? "1" : "0";
    if (wasOpen == open) { if (body.getAnimations == null || body.getAnimations().length == 0) { body.classList.toggle("d-none", !open); } return; }
    const animate = typeof body.animate == "function" && body.parentElement != null && body.parentElement.offsetParent != null
        && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = body.classList.contains("d-none") ? 0 : body.getBoundingClientRect().height;
    body.getAnimations().forEach(animation => animation.cancel());
    body.classList.remove("d-none");
    if (!animate) { body.style.overflow = ""; body.classList.toggle("d-none", !open); return; }
    const to = open ? body.getBoundingClientRect().height : 0;
    body.style.overflow = "hidden";
    // (A slide cancelled by the next one leaves its clean-up to that one)
    body.animate([{ height: from + "px" }, { height: to + "px" }], { duration: 350, easing: "ease" }).finished
        .then(() => { body.style.overflow = ""; if (body.dataset.open != "1") { body.classList.add("d-none"); } })
        .catch(() => null);
}

function refreshAllPanelSections() {
    players.forEach(refreshPanelSections);
}

function resetPanelSections() {
    // A new player's turn: back to how the setting says, with nothing changed yet
    players.forEach(player => {
        const state = getPanelSectionState(player);
        state.manual = {};
        state.flash = {};
        panelSectionKeys.forEach(key => { state.seen[key] = getPanelSectionSignature(player, key); });
    });
    refreshAllPanelSections();
}

function togglePanelSection(playerNumber, key) {
    const player = getPlayer(playerNumber);
    getPanelSectionState(player).manual[key] = !isPanelSectionOpen(player, key);
    refreshPanelSections(player);
}

// The setting, in Options

function setPanelSectionMode(mode) {
    panelSectionMode = panelSectionModes.includes(mode) ? mode : defaultPanelSectionMode;
    saveSettingObject("panelSections", panelSectionMode);
    showPanelSectionMode();
    resetPanelSections();
}

function showPanelSectionMode() {
    const input = document.getElementById("panelSections_" + panelSectionMode);
    if (input != null) { input.checked = true; }
}

document.addEventListener("DOMContentLoaded", () => {
    let saved = null;
    try { saved = getSettingObject("panelSections"); } catch (error) { saved = null; }
    panelSectionMode = panelSectionModes.includes(saved) ? saved : defaultPanelSectionMode;
    showPanelSectionMode();
});

// Display (#249): the resource names beside icons in systems' names, on or off, saved on this device.
// Hidden by a class on the page (index.css). The planets' labels (1 ⬢) always show: their switch
// hid the whole name (the user, #249)
// Piece icons (#264): icons for ships, starports and cities on the panels, or the words (a class
// on the page when off)
const displayOptionClasses = { resourceNames: "hideresourcenames", pieceIcons: "piecewords" };

function getDisplayOptions() {
    let saved = null;
    try { saved = getSettingObject("displayOptions"); } catch (error) { saved = null; }
    return { resourceNames: true, pieceIcons: true, ...(saved || {}) };
}

function setDisplayOption(key, on) {
    const options = { ...getDisplayOptions(), [key]: on };
    saveSettingObject("displayOptions", options);
    applyDisplayOptions();
}

function applyDisplayOptions() {
    const options = getDisplayOptions();
    Object.entries(displayOptionClasses).forEach(([key, className]) => document.body.classList.toggle(className, options[key] === false));
    const names = document.getElementById("displayResourceNames");
    if (names != null) { names.checked = options.resourceNames !== false; }
    const pieces = document.getElementById("displayPieceIcons");
    if (pieces != null) { pieces.checked = options.pieceIcons !== false; }
    const list = document.getElementById("displayPieceIconList");
    if (list != null && list.innerHTML == "") { list.innerHTML = ["ships", "starports", "cities"].map(getGameIcon).join(" "); }
}

document.addEventListener("DOMContentLoaded", applyDisplayOptions);

// Windows (a battle, a prelude, scoring...) change the panels: show what changed once they close
document.addEventListener("hidden.bs.modal", () => refreshAllPanelSections());
