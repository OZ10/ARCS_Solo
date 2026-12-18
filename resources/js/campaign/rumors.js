// Blighted Reach campaign (#85): the Pirate's Rumors of the Haven in Act III (the user's mock-ups,
// 2026-11-28). 4 Rumor tokens, 2 True (one marks the Haven's cluster, one its planet symbol). With a
// bot Pirate the app keeps the secret: the tokens on the table only mark the places, and the app says
// what each is when peeked at or flipped. With a human Pirate the real tokens are used, and when a bot
// peeks the Pirate tells the app True or False. At the end of Act III each Rival may guess the Haven's
// planet, if they control it: a right guess is +10 Power for them and -10 for the Pirate; no right
// guess is +10 for the Pirate.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// campaign.rumors = { mode: "app" | "table", pirate, haven, tokens: [{ system, truth, agents, up }],
// known: { playerNumber: [{ system, truth }] } }. truth: "cluster", "symbol" or false

function getPirate() {
    return players.find(player => hasFate(player, 12)) || null;
}

function getRumorPlanetLetter(id) {
    // Its symbol as a letter, to compare (not getPlanetSymbol in board.js, which draws the icon: #234)
    return id.slice(-1);
}

function getRumorPlanets() {
    return getSystemIds().filter(id => isPlanet(id) && isSystemInPlay(id));
}

function setUpRumors() {
    // Act III. Returns the setup line, or null with no Pirate
    const pirate = getPirate();
    if (pirate == null) { return null; }
    const pick = list => list[Math.floor(Math.random() * list.length)];
    if (pirate.isHuman) {
        campaign.rumors = { mode: "table", pirate: pirate.number, haven: null, tokens: [], known: {} };
        campaign.setupSteps = (campaign.setupSteps || []).concat({ kind: "rumors", player: pirate.number });
        return "You place them in the next window";
    }
    // A bot Pirate: the app chooses the Haven, and where the True and False Rumors go
    const planets = getRumorPlanets();
    // Any planet, but more often one where it has pieces, and no Rival has (Laugh at Your Rivals' Folly)
    const likely = id => !hasLoyalPiece(id, pirate.number) ? 1 : players.some(other => other !== pirate && hasLoyalPiece(id, other.number)) ? 2 : 4;
    const haven = pick(planets.flatMap(id => Array(likely(id)).fill(id)));
    const used = [haven];
    const take = list => { const choice = pick(list.filter(id => !used.includes(id))); if (choice != null) { used.push(choice); } return choice; };
    const tokens = [];
    const inCluster = take(planets.filter(id => getCluster(id) == getCluster(haven)));
    if (inCluster != null) { tokens.push({ system: inCluster, truth: "cluster" }); }
    const sameSymbol = take(planets.filter(id => getRumorPlanetLetter(id) == getRumorPlanetLetter(haven) && getCluster(id) != getCluster(haven)));
    if (sameSymbol != null) { tokens.push({ system: sameSymbol, truth: "symbol" }); }
    while (tokens.length < 4) {
        const other = take(planets.filter(id => getCluster(id) != getCluster(haven) && getRumorPlanetLetter(id) != getRumorPlanetLetter(haven)));
        if (other == null) { break; }
        tokens.push({ system: other, truth: false });
    }
    // Shuffled, so their order says nothing
    tokens.sort(() => Math.random() - 0.5).forEach(token => { token.agents = []; token.up = false; addToken(token.system, "rumor", null, 0); });
    campaign.rumors = { mode: "app", pirate: pirate.number, haven: haven, tokens: tokens, known: {} };
    return "4 Rumor tokens face down at " + tokens.map(token => getSystemChip(token.system)).join(" ") + " (any 4 tokens: the app keeps which are True)";
}

// A human Pirate places the real tokens: where?

let rumorPlacing = [];

function showRumorSetupWindow(player) {
    rumorPlacing = [];
    renderRumorSetup(player);
    bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show();
}

function renderRumorSetup(player) {
    document.getElementById("guildTitle").innerHTML = "Rumors of the Haven";
    const chip = id => "<button type=\"button\" class=\"btn btn-sm " + (rumorPlacing.includes(id) ? "btn-secondary" : "btn-outline-secondary") + " text-start movechip " + getSystemBarClass(id) + "\" style=\"min-width:96px\" onclick=\"toggleRumorPlace('" + id + "')\">" + getSystemShortName(id) + "</button>";
    document.getElementById("guildBody").innerHTML = "<p class=\"small mb-2\">Choose your Haven's planet and write it down. Place 2 True Rumors (one in its cluster, one on a planet of its symbol) and 2 False ones, face down. Then tap the 4 planets you put them on.</p>"
        + getMoveChipRows(getRumorPlanets(), chip)
        + "<button type=\"button\" class=\"btn btn-primary w-100\" id=\"rumorsPlaced\" onclick=\"confirmRumorSetup(" + player.number + ")\"" + (rumorPlacing.length == 4 ? "" : " disabled") + ">" + (rumorPlacing.length == 4 ? "They're placed" : rumorPlacing.length + " of 4 chosen") + "</button>";
}

function toggleRumorPlace(id) {
    rumorPlacing = rumorPlacing.includes(id) ? rumorPlacing.filter(other => other != id) : rumorPlacing.length < 4 ? rumorPlacing.concat(id) : rumorPlacing;
    renderRumorSetup(getPlayer(campaign.rumors.pirate));
}

function confirmRumorSetup(playerNumber) {
    if (rumorPlacing.length != 4) { return; }
    campaign.rumors.tokens = rumorPlacing.map(id => { addToken(id, "rumor", null, 0); return { system: id, truth: null, agents: [], up: false }; });
    SaveAllSettings();
    finishSetupStep();
}

// What a Rumor says, once known

function getRumorTruthText(token, truth) {
    if (truth === false) { return "<b>False</b>"; }
    if (truth == "cluster") { return "<b>True</b>: the Haven is in Cluster " + getCluster(token.system); }
    if (truth == "symbol") { return "<b>True</b>: the Haven's planet has this one's symbol (" + getSystemShortName(token.system).replace(/^\d+\s*/, "") + ")"; }
    return "<b>True</b>: the Haven is in this cluster or has this planet's symbol";
}

function learnRumor(playerNumber, index, truth) {
    const state = campaign.rumors;
    state.known[playerNumber] = (state.known[playerNumber] || []).filter(item => item.index != index).concat({ index: index, system: state.tokens[index].system, truth: truth });
}

// The Rumors window, from the Pirate's panel: agents on Rumors, peeks and flips

let rumorPeek = null;

function getRumorPanelHtml(player) {
    if (campaign == null || campaign.rumors == null || campaign.rumors.pirate != player.number) { return ""; }
    return "<div class=\"brstrip\"><button type=\"button\" class=\"brchip\" onclick=\"showRumorsWindow()\">Rumors of the Haven</button></div>";
}

function showRumorsWindow() {
    rumorPeek = null;
    renderRumorsWindow();
    bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show();
}

function renderRumorsWindow() {
    const state = campaign.rumors;
    const pirate = getPlayer(state.pirate);
    const rivals = players.filter(player => player !== pirate);
    document.getElementById("guildTitle").innerHTML = "Rumors of the Haven";
    const rows = state.tokens.map((token, index) => {
        const agents = rivals.map(rival => "<button type=\"button\" class=\"btn btn-sm " + (token.agents.includes(rival.number) ? "btn-dark" : "btn-outline-secondary") + "\" onclick=\"toggleRumorAgent(" + index + ", " + rival.number + ")\">"
            + (token.agents.includes(rival.number) ? "<i class=\"bi bi-check-lg\"></i> " : "") + getPlayerTag(rival) + "</button>").join("");
        const status = token.up ? getRumorTruthText(token, token.truth) : "Face down";
        const peekers = rivals.filter(rival => rival.isHuman && token.agents.includes(rival.number) && state.mode == "app");
        const peek = peekers.map(rival => "<button type=\"button\" class=\"btn btn-sm btn-outline-primary\" onclick=\"peekRumor(" + index + ", " + rival.number + ")\">Peek (" + getPlayerTag(rival) + ")</button>").join("");
        const shown = rumorPeek != null && rumorPeek.index == index ? "<div class=\"slotadvice small mt-1\">For " + getPlayerTag(getPlayer(rumorPeek.player)) + " only: " + getRumorTruthText(token, token.truth) + " <a href=\"#\" onclick=\"rumorPeek = null; renderRumorsWindow(); return false;\">Hide</a></div>" : "";
        // With the real tokens: the Pirate answers for a bot's peek
        const asks = state.mode == "table" ? rivals.filter(rival => !rival.isHuman && token.agents.includes(rival.number) && !(state.known[rival.number] || []).some(item => item.index == index)) : [];
        const ask = asks.map(rival => "<div class=\"small mt-1\">" + getPlayerTag(rival) + " peeks. Pirate, is it True? "
            + "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"answerRumor(" + index + ", " + rival.number + ", true)\">True</button> "
            + "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"answerRumor(" + index + ", " + rival.number + ", false)\">False</button></div>").join("");
        // With the real tokens, what it says once flipped
        const flip = token.up ? "" : state.mode == "app" ? "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"flipRumor(" + index + ")\">Flip face up</button>"
            : "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"flipRumor(" + index + ", true)\">Flipped: True</button><button type=\"button\" class=\"btn btn-sm btn-outline-secondary\" onclick=\"flipRumor(" + index + ", false)\">Flipped: False</button>";
        return "<div class=\"py-2 border-bottom " + getSystemBarClass(token.system) + "\" style=\"padding-left:8px;border-left:4px solid\"><div class=\"d-flex align-items-center gap-2\"><span class=\"flex-fill\">" + getSystemName(token.system) + "</span><span class=\"small text-secondary\">" + status + "</span></div>"
            + "<div class=\"d-flex flex-wrap gap-1 mt-1 align-items-center\"><span class=\"small text-secondary\">Agents</span>" + agents + peek + flip + "</div>" + ask + shown + "</div>";
    }).join("");
    document.getElementById("guildBody").innerHTML = tagPlayerNames("<p class=\"small mb-2\">" + (state.mode == "app" ? "The app keeps the Haven secret for " + getPlayerTag(pirate) + ". " : "") + "Mark the agents on each Rumor (Rumors Spread, Sharing Rumors, or stealing from the Pirate); a Rival with an agent there may peek. A Crisis flips them face up and returns the agents.</p>" + rows)
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" data-bs-dismiss=\"modal\">Done</button>";
}

function toggleRumorAgent(index, playerNumber) {
    const state = campaign.rumors;
    const token = state.tokens[index];
    token.agents = token.agents.includes(playerNumber) ? token.agents.filter(number => number != playerNumber) : token.agents.concat(playerNumber);
    // A bot peeks at once: the app knows what it says (with the real tokens, the Pirate answers)
    if (token.agents.includes(playerNumber) && !getPlayer(playerNumber).isHuman && state.mode == "app") { learnRumor(playerNumber, index, token.truth); }
    SaveAllSettings();
    renderRumorsWindow();
}

// Rumors Spread (Vox, F12 09): "When Secured: You may place an agent on a Rumor token in a system
// with Loyal pieces." A face-down Rumor without its agent yet. A bot picks one it hasn't learned
const rumorsSpreadNumber = 363;

function getRumorsSpreadChoices(player) {
    const state = typeof campaign != "undefined" && campaign != null ? campaign.rumors : null;
    if (state == null || state.pirate == player.number) { return []; }
    return state.tokens.map((token, index) => ({ token: token, index: index }))
        .filter(item => !item.token.up && !item.token.agents.includes(player.number) && hasLoyalPiece(item.token.system, player.number));
}

function placeRumorsSpreadAgent(player, index) {
    const state = campaign.rumors;
    const token = state.tokens[index];
    token.agents = token.agents.concat(player.number);
    // As toggleRumorAgent: a bot peeks at once when the app keeps the secret
    if (!player.isHuman && state.mode == "app") { learnRumor(player.number, index, token.truth); }
    return "Agent on the Rumor at " + getSystemName(token.system) + (player.isHuman && state.mode == "app" ? ". Peek at it from the Pirate's Rumors of the Haven" : "");
}

registerCampaignHook("voxCard", (player, card, choose, close) => {
    if (card.number != rumorsSpreadNumber) { return undefined; }
    const choices = getRumorsSpreadChoices(player);
    if (choices.length == 0) { choose(player.isHuman ? "No Rumor you can place an agent on" : "No Rumor it can place an agent on", "None face down in a system with " + (player.isHuman ? "your" : "its") + " Loyal pieces. Discard this card.", []); return true; }
    if (player.isHuman) {
        choose("Place an agent on a Rumor?", "In a system with your Loyal pieces. Discard this card.", choices.map(item => ({ label: getSystemShortName(item.token.system), run: () => finishVox(player, placeRumorsSpreadAgent(player, item.index)) })));
        return true;
    }
    const known = (campaign.rumors.known[player.number] || []).map(item => item.index);
    const pick = choices.find(item => !known.includes(item.index)) || choices[0];
    choose("Place an agent on the Rumor at " + getSystemShortName(pick.token.system), "It learns what the Rumor says. Discard this card.", [{ label: "OK", run: () => finishVox(player, placeRumorsSpreadAgent(player, pick.index)) }]);
    return true;
});

registerCampaignHook("voxUsable", (player, card) => card.number == rumorsSpreadNumber ? getRumorsSpreadChoices(player).length > 0 : undefined);

// Rumors of the Haven (F12 11): "In battle, if a player steals anything from the Pirate, they may also
// place 1 agent on a Rumor without a Loyal agent". Anywhere: no Loyal pieces needed there

function getOpenRumors(player) {
    const state = typeof campaign != "undefined" && campaign != null && campaign.act == 3 ? campaign.rumors : null;
    if (state == null || state.pirate == player.number) { return []; }
    return state.tokens.map((token, index) => ({ token: token, index: index })).filter(item => !item.token.up && !item.token.agents.includes(player.number));
}

function getUnknownRumor(player, items) {
    const known = ((campaign.rumors.known || {})[player.number] || []).map(item => item.index);
    return items.find(item => !known.includes(item.index)) || null;
}

registerCampaignHook("stoleInBattle", (attacker, defender) => {
    if (defender == null || typeof defender.number != "number" || attacker == null || campaign == null || campaign.rumors == null || defender.number != campaign.rumors.pirate) { return undefined; }
    const open = getOpenRumors(attacker);
    if (open.length == 0 || !hasAgentToGive(attacker)) { return undefined; }
    if (attacker.isHuman) { queueLeaderWindow(() => showStolenRumor(attacker.number)); return undefined; }
    const pick = getUnknownRumor(attacker, open);
    return pick == null ? undefined : "For stealing from the Pirate: " + placeRumorsSpreadAgent(attacker, pick.index) + ". Do the same on the table";
});

function showStolenRumor(number) {
    const player = getPlayer(number), open = getOpenRumors(player);
    if (open.length == 0) { closeLeaderWindow(); return; }
    showLeaderWindow(player, "Rumors of the Haven", "<p class=\"mb-2\">You stole from the Pirate, so you may place 1 agent on a Rumor. You may then peek at it.</p>"
        + "<div class=\"d-flex flex-wrap gap-1 mb-2\">" + open.map(item => "<button type=\"button\" class=\"btn btn-sm btn-outline-secondary text-start movechip " + getSystemBarClass(item.token.system) + "\" id=\"stolenRumor" + item.index + "\" onclick=\"placeStolenRumor(" + number + ", " + item.index + ")\">" + getSystemName(item.token.system) + "</button>").join("") + "</div>"
        + "<button type=\"button\" class=\"btn btn-link w-100\" id=\"stolenRumorNo\" onclick=\"closeLeaderWindow()\">Don't</button>");
}

function placeStolenRumor(number, index) {
    const player = getPlayer(number);
    const token = campaign.rumors.tokens[index], secret = campaign.rumors.mode == "app";
    placeRumorsSpreadAgent(player, index);
    SaveAllSettings();
    showLeaderWindow(player, "Rumors of the Haven", "<p class=\"mb-2\">Place 1 agent from your supply on the Rumor at " + getSystemName(token.system) + ".</p>"
        + (secret ? "<div id=\"stolenRumorSays\"><button type=\"button\" class=\"btn btn-outline-primary w-100\" id=\"stolenRumorPeek\" onclick=\"document.getElementById('stolenRumorSays').innerHTML = '<div class=&quot;slotadvice small&quot;>For you only: ' + getRumorTruthText(campaign.rumors.tokens[" + index + "], campaign.rumors.tokens[" + index + "].truth) + '</div>'\">Peek at it: only you look</button></div>"
            : "<p class=\"small text-secondary\">Now peek at the token on the table.</p>")
        + "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" id=\"stolenRumorDone\" onclick=\"closeLeaderWindow()\">Done</button>");
}

// Sharing Rumors (F12 12), a Negotiation action for the Pirate's Rivals: "A Rival places their Loyal agent
// on a Rumor token that has your Loyal agent". A part of a deal (fatedeals.js), "rumor:index"

const rumorDealValues = { get: 1.5, give: 0.5, giveLeader: 1 };

function getRumorPlainName(id) {
    // For a list, where icons can't be drawn
    return getCluster(id) + " " + { a: "\u25b2", c: "\u263e", h: "\u2b22" }[getRumorPlanetLetter(id)] + " " + preludeResourceNames[getPlanetResource(id)];
}

function getSharedRumors(owner, other) {
    // The Rumors with owner's agent that other could add theirs to
    const state = typeof campaign != "undefined" && campaign != null && campaign.act == 3 ? campaign.rumors : null;
    if (state == null || other == null || typeof other.number != "number" || [owner.number, other.number].includes(state.pirate) || !hasAgentToGive(other)) { return []; }
    return getOpenRumors(other).filter(item => item.token.agents.includes(owner.number));
}

function getRumorAgentCount(player) {
    // Its agents on Rumors, out of its supply
    return campaign == null || campaign.rumors == null ? 0 : campaign.rumors.tokens.filter(token => (token.agents || []).includes(player.number)).length;
}

// The Rumors Spread Crisis: "In the rolled cluster, flip all Rumor tokens face up and return all agents on
// them. If this flipped any Rumors, discard this card". With the real tokens, the Crises window asks what they say

function applyRumorsSpreadCrisis(dice) {
    // { line, leaving }
    const state = campaign.rumors;
    const found = state == null ? [] : state.tokens.map((token, index) => ({ token: token, index: index })).filter(item => !item.token.up && getCluster(item.token.system) == dice.cluster);
    if (found.length == 0) { return { line: "No Rumor is face down in cluster " + dice.cluster + ", so this card stays.", leaving: [] }; }
    found.forEach(item => flipRumorToken(item.index));
    const say = item => getSystemName(item.token.system) + (state.mode == "app" ? " is " + getRumorTruthText(item.token, item.token.truth).replace(/^<b>(True|False)<\/b>/, (all, word) => "<b>" + word + "</b>") : "");
    return { line: "Flip face up " + (found.length == 1 ? "the Rumor" : "the Rumors") + " in cluster " + dice.cluster + ", and return the agents on " + (found.length == 1 ? "it" : "them") + ": " + found.map(say).join("; ") + ". Discard this card.", leaving: [rumorsSpreadNumber] };
}

function getRumorsCrisisExtra() {
    // With the real tokens, what each one just flipped says
    const state = campaign.rumors;
    if (state == null) { return ""; }
    return state.tokens.map((token, index) => token.up && token.truth === null ? "<div class=\"small mt-1\" data-rumorsays=\"" + index + "\">" + getSystemName(token.system) + " says <label class=\"ms-2\"><input class=\"form-check-input\" type=\"radio\" name=\"rumorSays" + index + "\" value=\"true\"> True</label>"
        + "<label class=\"ms-2\"><input class=\"form-check-input\" type=\"radio\" name=\"rumorSays" + index + "\" value=\"false\"> False</label></div>" : "").join("");
}

function applyRumorsCrisisChoices() {
    // false if one isn't answered
    const rows = [...document.querySelectorAll("#campaignBody [data-rumorsays]")];
    const answers = rows.map(row => ({ index: Number(row.dataset.rumorsays), says: row.querySelector("input:checked") }));
    if (answers.some(answer => answer.says == null)) { showMessageToast("Rumors Spread", "Say whether each Rumor you flipped is True or False."); return false; }
    answers.forEach(answer => { campaign.rumors.tokens[answer.index].truth = answer.says.value == "true" ? "either" : false; players.forEach(player => learnRumor(player.number, answer.index, campaign.rumors.tokens[answer.index].truth)); });
    return true;
}

// The Seek the Portal Crisis (F9 09): "In turn order, each player must scrap 1 Loyal ship on the map"

function getShipToScrap(player) {
    // A damaged ship first, then one from its biggest group: the one it misses least
    return getSystemsWithShips(player.number).map(id => ({ id: id, ships: getShips(id, player.number) })).filter(item => item.ships.fresh + item.ships.damaged > 0)
        .sort((a, b) => Number(b.ships.damaged > 0) - Number(a.ships.damaged > 0) || (b.ships.fresh + b.ships.damaged) - (a.ships.fresh + a.ships.damaged))[0] || null;
}

function scrapOneShip(player, id, damaged) {
    const ships = getShips(id, player.number);
    setShips(id, player.number, ships.fresh - (damaged ? 0 : 1), ships.damaged - (damaged ? 1 : 0));
    player.scrappedShips = (player.scrappedShips || 0) + 1;
    syncPanelFromBoard(player);
    return "Player " + player.number + " scraps 1 " + (damaged ? "damaged" : "fresh") + " ship at " + getSystemName(id);
}

function applySeekPortalCrisis() {
    const lines = getTurnOrder().filter(player => !player.isHuman).map(player => { const pick = getShipToScrap(player); return pick == null ? "Player " + player.number + " has no ships on the map" : scrapOneShip(player, pick.id, pick.ships.damaged > 0); });
    return lines.length > 0 ? lines.join(". ") + "." : "Each player scraps 1 ship.";
}

function getSeekPortalCrisisExtra() {
    return players.filter(player => player.isHuman).map(player => {
        const options = getSystemsWithShips(player.number).flatMap(id => [["damaged", getShips(id, player.number).damaged], ["fresh", getShips(id, player.number).fresh]].filter(([, count]) => count > 0).map(([kind]) => ({ id: id, kind: kind })));
        if (options.length == 0) { return "<div class=\"small text-secondary\">Player " + player.number + " has no ships on the map.</div>"; }
        return "<div class=\"small mb-1\">" + tagPlayerNames("Player " + player.number) + ": choose the ship you scrap.</div>" + options.map((option, index) => "<label class=\"d-flex align-items-center gap-2 small mb-1\"><input class=\"form-check-input m-0\" type=\"radio\" name=\"portalCrisis" + player.number + "\" value=\"" + option.id + "|" + option.kind + "\"" + (index == 0 ? " checked" : "") + ">" + option.kind + " ship at " + getSystemName(option.id) + "</label>").join("");
    }).join("");
}

function applySeekPortalCrisisChoices() {
    players.filter(player => player.isHuman).forEach(player => {
        const chosen = document.querySelector("#campaignBody input[name=portalCrisis" + player.number + "]:checked");
        if (chosen == null) { return; }
        const [id, kind] = chosen.value.split("|");
        showMessageToast("Seek the Portal", scrapOneShip(player, id, kind == "damaged") + ". Do the same on the table.");
    });
}

function peekRumor(index, playerNumber) {
    rumorPeek = { index: index, player: playerNumber };
    renderRumorsWindow();
}

function answerRumor(index, playerNumber, isTrue) {
    // The human Pirate's answer for a bot: True ones count for either the cluster or the symbol
    learnRumor(playerNumber, index, isTrue ? "either" : false);
    SaveAllSettings();
    renderRumorsWindow();
}

function flipRumorToken(index) {
    // Face up, its agents back, and everyone knows what it says (with the real token, once that's been said)
    const token = campaign.rumors.tokens[index];
    token.up = true;
    token.agents = [];
    if (token.truth !== null) { players.forEach(player => learnRumor(player.number, index, token.truth)); }
    const placed = getTokens(token.system).find(item => item.kind == "rumor");
    if (placed != null) { placed.side = 1; }
}

function flipRumor(index, isTrue = null) {
    const state = campaign.rumors;
    const token = state.tokens[index];
    // The real token: what it says, from the button tapped
    if (state.mode == "table" && token.truth === null) { token.truth = isTrue ? "either" : false; }
    flipRumorToken(index);
    SaveAllSettings();
    renderRumorsWindow();
}

// The end of Act III: the guesses (mock-up R3)

let havenGuesses = null;

function getHavenMove(player) {
    // A bot Pirate with enough on its Hoard: one of its pieces in the Haven's system, and one that stays
    // (Laugh at Your Rivals' Folly, 2). Its reason on screen mustn't say it's the Haven
    const rumors = campaign.rumors;
    // All Act, not only once its Hoard has 2: its piece there has to be in place at the end of a chapter
    if (player.isHuman || rumors == null || rumors.mode != "app" || rumors.haven == null) { return null; }
    const haven = rumors.haven, others = getBuildings(haven, player.number).length > 0 || hasFlagshipAt(haven, player.number);
    return { flagship: false, test: id => id == haven && !hasLoyalPiece(id, player.number), hold: id => id == haven && !others ? 1 : 0, why: "to hold the planet there" };
}

function isInPirateHaven(pirate, rival) {
    // A Rival's piece in its Haven's system: Laugh at Your Rivals' Folly (1) needs none. Only a bot Pirate's,
    // whose Haven the app knows
    const rumors = campaign.rumors;
    return pirate != null && !pirate.isHuman && rumors != null && rumors.mode == "app" && rumors.haven != null && rumors.pirate == pirate.number && rival != null && typeof rival.number == "number" && hasLoyalPiece(rumors.haven, rival.number);
}

function needsHavenGuesses() {
    return typeof campaign != "undefined" && campaign != null && campaign.act == 3 && campaign.rumors != null && !campaign.rumors.done;
}

function getBotHavenGuess(player) {
    // A planet it controls that fits what it knows; null for none
    // What it peeked at, and the Rumors flipped face up for all to see
    const known = (campaign.rumors.known[player.number] || []).concat(campaign.rumors.tokens.filter(token => token.up).map(token => ({ system: token.system, truth: token.truth })));
    const fits = id => known.every(item => {
        const sameCluster = getCluster(id) == getCluster(item.system), sameSymbol = getRumorPlanetLetter(id) == getRumorPlanetLetter(item.system);
        if (item.truth === false) { return !sameCluster && !sameSymbol; }
        if (item.truth == "cluster") { return sameCluster; }
        if (item.truth == "symbol") { return sameSymbol; }
        return sameCluster || sameSymbol;
    });
    // A wrong guess costs nothing, so it always guesses: first where the Pirate has pieces, which anyone can see
    const pirate = getPlayer(campaign.rumors.pirate);
    const candidates = getRumorPlanets().filter(id => getControllerFor(id, player.number) == player.number && fits(id))
        .sort((a, b) => Number(pirate != null && hasLoyalPiece(b, pirate.number)) - Number(pirate != null && hasLoyalPiece(a, pirate.number)));
    return candidates[0] || null;
}

function showHavenGuesses(then) {
    const pirate = getPlayer(campaign.rumors.pirate);
    havenGuesses = { then: then, guesses: {}, haven: campaign.rumors.haven };
    players.filter(player => player !== pirate && !player.isHuman).forEach(player => { havenGuesses.guesses[player.number] = getBotHavenGuess(player); });
    renderHavenGuesses();
}

function renderHavenGuesses() {
    const state = campaign.rumors;
    const pirate = getPlayer(state.pirate);
    const humans = players.filter(player => player !== pirate && player.isHuman);
    const bots = players.filter(player => player !== pirate && !player.isHuman);
    const choice = (onclick, text, chosen) => "<button type=\"button\" class=\"btn btn-sm " + (chosen ? "btn-secondary" : "btn-outline-secondary") + "\" onclick=\"" + onclick + "\">" + text + "</button>";
    let html = "<p class=\"small mb-2\">End of Act III: each Rival may guess the Haven's planet, if they control a planet they think it is. A right guess is +10 Power for them and &minus;10 for " + getPlayerTag(pirate) + "; no right guess is +10 for " + getPlayerTag(pirate) + ".</p>";
    humans.forEach(player => {
        const controlled = getRumorPlanets().filter(id => getControllerFor(id, player.number) == player.number);
        html += "<div class=\"turnlabel\">" + getPlayerTag(player) + "'s guess</div><div class=\"d-flex flex-wrap gap-1 mb-2\">"
            + controlled.map(id => choice("setHavenGuess(" + player.number + ", '" + id + "')", getSystemShortName(id), havenGuesses.guesses[player.number] == id)).join("")
            + choice("setHavenGuess(" + player.number + ", null)", "No guess", havenGuesses.guesses[player.number] == null && (player.number in havenGuesses.guesses)) + "</div>";
    });
    bots.forEach(player => { const guess = havenGuesses.guesses[player.number]; html += "<div class=\"small mb-1\">" + getPlayerTag(player) + (guess != null ? " guesses " + getSystemName(guess) + ", from the Rumors it peeked at." : " makes no guess.") + "</div>"; });
    // With the real tokens, the Pirate says where the Haven is
    if (state.mode == "table") {
        html += "<div class=\"turnlabel mt-2\">" + getPlayerTag(pirate) + ": where is the Haven?</div><div class=\"d-flex flex-wrap gap-1 mb-2\">"
            + getRumorPlanets().map(id => choice("setHavenPlanet('" + id + "')", getSystemShortName(id), havenGuesses.haven == id)).join("") + "</div>";
    }
    const ready = humans.every(player => player.number in havenGuesses.guesses) && havenGuesses.haven != null;
    html += "<button type=\"button\" class=\"btn btn-primary w-100 mt-2\" onclick=\"revealHaven()\"" + (ready ? "" : " disabled") + ">Reveal the Haven</button>";
    showCampaignWindow("Find the Haven", tagPlayerNames(html), pirate, true);
}

function setHavenGuess(playerNumber, id) {
    havenGuesses.guesses[playerNumber] = id;
    renderHavenGuesses();
}

function setHavenPlanet(id) {
    havenGuesses.haven = id;
    renderHavenGuesses();
}

function revealHaven() {
    const state = campaign.rumors;
    const pirate = getPlayer(state.pirate);
    const haven = havenGuesses.haven;
    const right = Object.entries(havenGuesses.guesses).filter(([, id]) => id == haven).map(([number]) => getPlayer(Number(number)));
    right.forEach(player => { setPlayerPower(player, player.powerValue + 10); setPlayerPower(pirate, pirate.powerValue - 10); });
    if (right.length == 0) { setPlayerPower(pirate, pirate.powerValue + 10); }
    state.done = true;
    state.haven = haven;
    SaveAllSettings();
    showMessageToast("The Haven", "The Haven was " + getSystemName(haven) + ". " + (right.length > 0 ? right.map(player => "Player " + player.number).join(" and ") + " guessed it: +10 Power each, Player " + pirate.number + " &minus;" + (10 * right.length) + "." : "No one guessed it: Player " + pirate.number + " +10 Power."));
    const then = havenGuesses.then;
    havenGuesses = null;
    then();
}
