// The turn window (#99): once a player has played, everything about their turn in one place, with
// the buttons beside the steps they're for. Back to board shrinks it to a bar above the footer so
// the tiles can be tapped, and slot advice (#96) stays above the bar until it's closed or the
// turn ends. A bot's has its plan. The human player's lists their card's actions (#112).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// Open the window again as soon as whatever window is in the way has closed
let returnToTurnWindow = false;

// Where to put resources just gained (see getSlotAdvice)
let slotAdvice = [];

// The buttons a turn can offer: the panel's icons, which still do the work
const turnTools = {
    battle: { name: "Battle", icon: "bi-crosshair", button: "battlebutton", run: showBattleModal },
    build: { name: "Build", icon: "bi-hammer", button: "buildbutton", run: showBuildModal },
    court: { name: "Court", icon: "bi-bank", button: "courtbutton", run: showCourtModal },
    draw: { name: "Draw", icon: "bi-file-plus", headerIcon: true }
};

// Which button goes with an action in the plan or prelude
const turnActionTools = { battle: "battle", build: "build", secure: "court", influence: "court" };

// The human player's actions: an icon, a reminder for those with no window, and the window
const humanActionIcons = { move: "bi-arrows-move", battle: "bi-crosshair", secure: "bi-bank", influence: "bi-bank", tax: "bi-coin", build: "bi-hammer", repair: "bi-wrench" };
const humanActionTools = { battle: "battle", secure: "court", influence: "court" };

function usesTurnWindow(player) {
    // Everyone's turn has the window (#112)
    return player != null;
}

function getTurnPlayer() {
    // The player whose turn window it is, or null
    const player = (awaitingDone != null) ? getPlayer(awaitingDone) : null;
    return (player != null && usesTurnWindow(player)) ? player : null;
}

function isAnyWindowOpen() {
    // Open or still closing. A window can't open until another has fully closed
    return document.querySelector(".modal-backdrop") != null
        || [...document.querySelectorAll(".modal")].some(modal => getComputedStyle(modal).display != "none");
}

function isTurnWindowOpen() {
    return document.getElementById("turnModal").classList.contains("show");
}

// Opening and closing

function openTurnWindow() {
    const player = getTurnPlayer();
    if (player == null) { return; }

    // The plan is set now, after its prelude and Guild actions. Securing a card or winning a
    // Battle can change what it's chasing, but the plan shouldn't reshuffle part way through (#105)
    if (player.turnPlan == null) {
        player.turnPlan = getTurnPlan(player);
        SaveAllSettings();
    }
    // Part way through, a Battle it planned may have nothing left to fight, whatever removed it (#308)
    else if (!player.isHuman && player.turnPlan.some(step => step.applied)) { rethinkBotBattles(player); }

    renderTurn(player);
    if (isTurnWindowOpen()) { return; }
    if (isAnyWindowOpen() || hasLeaderWindowsWaiting()) {
        returnToTurnWindow = true;
        return;
    }

    returnToTurnWindow = false;
    bootstrap.Modal.getOrCreateInstance(document.getElementById("turnModal")).show();
}

function closeTurnWindow(afterClosed) {
    const modal = document.getElementById("turnModal");
    if (afterClosed != null) { modal.addEventListener('hidden.bs.modal', afterClosed, { once: true }); }
    bootstrap.Modal.getOrCreateInstance(modal).hide();
}

// A bot's Battle from its prelude row (#231): the window opens before its card's actions
let battleFromPrelude = false;

function useTurnTool(name, fromPrelude = false) {
    // Close the window and open the tool's. The window comes back once that's finished
    const tool = turnTools[name];
    battleFromPrelude = fromPrelude === true;
    const number = awaitingDone;
    const run = () => {
        if (tool.headerIcon) {
            document.querySelector("#player" + number + " ." + tool.icon).click();
        } else {
            tool.run(document.getElementById(tool.button + number));
        }
    };

    returnToTurnWindow = true;
    closeTurnWindow(run);
}

function turnDone() {
    // A bot's Moves, Builds and Repairs go on the board (boardbot.js, #160)
    const player = getTurnPlayer();
    if (player != null && !player.isHuman) { applyBotPlanToBoard(player); }
    closeTurnWindow(doneClick);
}

document.addEventListener('hidden.bs.modal', event => {
    // A tool's window has closed. If it opened another, such as a Vox card, wait for that too
    if (returnToTurnWindow && event.target.id != "turnModal" && !isAnyWindowOpen()) { openTurnWindow(); }
});

// What it shows

function getToolButton(name, fromPrelude = false) {
    const tool = turnTools[name];
    return "<button type=\"button\" class=\"btn btn-primary btn-sm turnact\" id=\"turnTool_" + name + (fromPrelude ? "_prelude" : "") + "\" onclick=\"useTurnTool('" + name + "'" + (fromPrelude ? ", true" : "") + ")\"><i class=\"bi " + tool.icon + "\"></i> " + tool.name + "</button>";
}

function getTurnRow(marker, text, note, buttons) {
    return "<div class=\"turnstep\"><span class=\"turnmarker\">" + marker + "</span>"
        + "<div class=\"turnsteptext\">" + tagPlayerNames(text) + (note ? "<small>" + tagPlayerNames(note) + "</small>" : "") + "</div>"
        + (buttons || "") + "</div>";
}

function getTurnSection(label, html) {
    return "<div class=\"turnsection\"><div class=\"turnlabel\">" + label + "</div>" + html + "</div>";
}

// A section that starts collapsed, with a summary in its header (#242): a bot's Fate and Empire
// sections in a campaign. Opened or closed, it stays so for the session
const turnSectionsOpen = {};

function getCollapsibleTurnSection(key, label, chips, html) {
    const open = turnSectionsOpen[key] === true;
    return "<div class=\"turnsection turncollapsible" + (open ? " open" : "") + "\" id=\"turnSection_" + key + "\">"
        + "<div class=\"turnlabel turncollapsehead\" role=\"button\" onclick=\"toggleTurnSection('" + key + "')\"><span>" + label + "</span>"
        + "<span class=\"turnchips\">" + chips.map(chip => "<span class=\"turnchip\">" + chip + "</span>").join("") + "</span><i class=\"bi bi-chevron-down turnchevron\"></i></div>"
        + "<div class=\"turncollapsebody\">" + html + "</div></div>";
}

function toggleTurnSection(key) {
    turnSectionsOpen[key] = !turnSectionsOpen[key];
    const section = document.getElementById("turnSection_" + key);
    if (section != null) { section.classList.toggle("open", turnSectionsOpen[key]); }
}

function getStepChip(id) {
    // A system on its planet's resource colour, grey for a gate (#277, the user's mock-up choice: solid)
    const resource = isPlanet(id) ? getPlanetResource(id) : null;
    // A gate: a darker grey for each cluster, so two gates never look alike (the user)
    const gateShades = ["#a3a3a3", "#929292", "#818181", "#707070", "#606060", "#505050"];
    const cluster = getCluster(id);
    const shade = resource == null && isGate(id) && Number.isFinite(cluster) ? gateShades[Math.min(Math.max(cluster - 1, 0), gateShades.length - 1)] : null;
    return "<span class=\"stepchip" + (resource != null ? " system-" + resource : "") + "\"" + (shade != null ? " style=\"background:" + shade + "\"" : "") + ">" + getSystemName(id) + "</span>";
}

// A bot's step as instructions for whoever updates the table (#277, the user's mock-ups): the action
// with its icon, where (a system or Court card in its colour), then what to do, a line each
const stepIcons = { move: "bi-arrows-move", tax: "bi-cash-coin", build: "bi-hammer", repair: "bi-wrench", battle: "bi-crosshair", influence: "bi-person-plus", secure: "bi-check2-square" };

function getCardChip(number) {
    // A Court card on its Guild's resource colour, grey for a Vox card
    const card = getCourtCard(number);
    if (card == null) { return ""; }
    return "<span class=\"stepchip" + (card.resource != null ? " card-" + card.resource : "") + "\">" + (card.resource != null ? getGameIcon(card.resource) + " " : "") + card.name + "</span>";
}

function getTickStep(html, checked = false, id = null) {
    // A thing to do on the table, with a box to tick off as it's done (the user's mock-ups): it keeps
    // the place, nothing else
    return "<label class=\"turnstep tickstep\"><span class=\"tickmark\"><input class=\"form-check-input m-0\" type=\"checkbox\"" + (id != null ? " id=\"" + id + "\"" : "") + (checked ? " checked" : "") + "></span>"
        + "<div class=\"turnsteptext\">" + html + "</div></label>";
}

function getStepLine(icon, html) {
    return "<div class=\"stepline\"><span class=\"stepicon\">" + icon + "</span><span>" + html + "</span></div>";
}

function getStepBlockHtml(player, action, where, cardNumber = null) {
    // The step laid out, or null when it has nothing on the board or in the Court to show
    const head = word => "<div class=\"stephead\">" + word + " <i class=\"bi " + stepIcons[action] + "\"></i></div>";
    const chips = html => "<div class=\"stepchips\">" + html + "</div>";
    const icon = name => "<i class=\"bi " + name + "\"></i>";
    const lines = [];
    if (action == "move" && where != null && where.from != null && where.to != null) {
        const flagship = player.flagship != null && typeof hasFlagshipAt == "function" && hasFlagshipAt(where.from, player.number) && !where.noFlagship;
        // "1 fresh ship", "2 ships: 1 fresh, 1 damaged" (the user: it says ships)
        const describe = (fresh, damaged, kind) => {
            const total = fresh + damaged;
            if (total == 0) { return ""; }
            const noun = (kind ? kind + " ship" : "ship") + (total == 1 ? "" : "s");
            if (fresh > 0 && damaged > 0) { return total + " " + noun + ": " + fresh + " fresh, " + damaged + " damaged"; }
            return total + " " + (fresh > 0 ? "fresh" : "damaged") + " " + noun;
        };
        const own = describe(where.count || 0, where.damaged || 0, "");
        const escort = where.imperial;
        const imperial = escort == null ? "" : getGameIcon("imperial") + " " + describe(escort.fresh || 0, escort.damaged || 0, "Imperial");
        // Its Flagship with its own icon, then its ships with theirs
        const blight = where.blight == null ? "" : icon("bi-virus") + " " + [[where.blight.fresh, "fresh"], [where.blight.damaged, "damaged"]].filter(([count]) => count > 0).map(([count, word]) => count + " " + word).join(", ") + " Blight";
        if (blight != "" && own == "") { return head("MOVE") + chips(getStepChip(where.from) + " <i class=\"bi bi-arrow-right\"></i> " + getStepChip(where.to)) + getStepLine("", "<b>" + blight + "</b>"); }
        const fleet = [own, imperial, blight].filter(part => part != "").join(" + ");
        const ships = (flagship ? getFlagshipIconHtml() + " its Flagship" + (fleet != "" ? " + " : "") : "") + fleet;
        return head("MOVE") + chips(getStepChip(where.from) + " <i class=\"bi bi-arrow-right\"></i> " + getStepChip(where.to)) + (ships != "" ? getStepLine(fleet == "" ? "" : getGameIcon("ships"), "<b>" + ships + "</b>") : "");
    }
    if ((action == "influence" || action == "secure") && cardNumber != null) {
        const entry = courtMarket.find(item => item.number == cardNumber);
        if (action == "influence") { lines.push(getStepLine(icon("bi-person-fill"), "<b>Place 1 agent</b> on it")); }
        else {
            lines.push(getStepLine(icon("bi-box-arrow-in-down"), "<b>Take the card</b>"));
            // Rivals' agents there are captured: only when there are some
            const rivals = entry == null ? [] : players.filter(other => other !== player && getMarketAgents(entry, other) > 0);
            rivals.forEach(other => { const agents = getMarketAgents(entry, other); lines.push(getStepLine(getGameIcon("captives"), "<b>Capture " + agents + " agent" + (agents == 1 ? "" : "s") + "</b> from Player " + other.number)); });
        }
        return head(action.toUpperCase()) + chips(getCardChip(cardNumber)) + lines.join("");
    }
    if (where == null || where.system == null) { return null; }
    const at = chips(getStepChip(where.system));
    if (action == "tax" && where.tax) {
        const resource = where.resource || getPlanetResource(where.system);
        const name = resource != null ? preludeResourceNames[resource] : "resource";
        const own = where.owner == null || where.owner == player.number;
        const free = typeof freeOwner != "undefined" && where.owner == freeOwner;
        if (!own) { lines.push(getStepLine(getGameIcon("cities"), free ? "A Free city" : "Player " + where.owner + "'s city")); }
        const fromOwner = where.fromOwner === true || runCampaignHook("taxFromOwner", player, where.owner, resource) === true;
        lines.push(getStepLine(resource != null ? getGameIcon(resource) : "", fromOwner ? "<b>+1 " + name + "</b> from Player " + where.owner + "'s board (Tax Collectors)" : resource != null && getResourceSupply(resource) == 0 ? "No " + name + " left to gain" : "<b>+1 " + name + "</b>" + (own ? " from its city" : "")));
        if (!own && !free && !where.noCapture && typeof where.owner == "number") { lines.push(getStepLine(getGameIcon("captives"), "<b>Capture 1 agent</b> from Player " + where.owner)); }
        return head("TAX") + at + lines.join("");
    }
    if (action == "build" && ["city", "starport", "ship"].includes(where.kind)) {
        const what = where.kind == "ship" ? "<b>Place 1 ship</b> at its starport" : "<b>Place 1 " + where.kind + "</b>" + (where.damaged ? ", damaged" : "");
        return head("BUILD") + at + getStepLine(getGameIcon(where.kind == "ship" ? "ships" : where.kind == "city" ? "cities" : "starports"), what);
    }
    if (action == "repair" && where.piece != null) {
        const piece = where.piece.replace(/^a damaged /, "1 ").replace(/^its damaged /, "its ");
        const pieceIcon = where.building == "city" ? getGameIcon("cities") : where.building == "starport" ? getGameIcon("starports") : where.imperial ? getGameIcon("imperial") : where.blight ? icon("bi-virus") : /ship/.test(piece) ? getGameIcon("ships") : icon("bi-wrench");
        return head("REPAIR") + at + getStepLine(pieceIcon, "<b>Flip " + piece + "</b> to fresh");
    }
    if (action == "battle" && where.battle != null) {
        const who = typeof where.battle == "number" ? "Player " + where.battle : { blight: "the Blight", empire: "the Empire", free: "the Free States" }[where.battle] || where.battle;
        return head("BATTLE") + at + getStepLine(icon("bi-person-fill"), "<b>Attack " + who + "</b>");
    }
    return null;
}

function getSplitPlanStep(step, player, plain = false) {
    // "Battle (chasing Warlord)" is the step and its reason. A Battle also says who and where
    const parts = /^(.*?) \((.*)\)$/.exec(step.text);
    const split = parts == null ? { name: step.text, reason: "" } : { name: parts[1], reason: capitalise(parts[2]) };
    // Laid out from its place on the board or in the Court (#277)
    const block = plain || step.skip ? null : getStepBlockHtml(player, step.action, step.where, step.card);
    if (block != null && step.action != "battle") { return { name: block, reason: split.reason }; }
    // A Battle with nothing left to fight says so as it is (#228)
    const target = (step.action == "battle" && !step.skip) ? getBattleTarget(player) : null;
    if (target == null) { return block != null ? { name: block, reason: split.reason } : split; }
    // Where, from the board (boardbot.js, #160)
    // Once the board has chosen the system, the general advice on where to battle is left out
    const at = step.where != null && step.where.system != null ? " at " + getSystemName(step.where.system) : "";
    // Its Rival and why, for the system the board chose: raid dice only where they work (#228). A
    // later Battle may have moved on to another Rival once the first had nothing left there
    const rival = step.where != null && typeof step.where.battle == "number" && target.title == null ? getPlayer(step.where.battle) : null;
    const why = rival != null ? getBattleTargetReason(player, rival, step.where.system).why : target.why;
    const name = rival != null ? "Battle Player " + rival.number : (target.title || "Battle Player " + target.player.number);
    // Laid out (#277): its reason as before, without raid advice (the user)
    if (block != null) { return { name: block, reason: [split.reason ? split.reason + "." : "", rival != null ? why : target.why].filter(text => text != null && text != "").join(" ").replace(/\s*Raid dice[^.]*\./g, "").trim() }; }
    return { name: name + at, reason: [split.reason ? split.reason + "." : "", why, at == "" ? target.where : ""].filter(text => text != null && text != "").join(" ") };
}

function getOfferRows(offers, weaponStep = null) {
    // Prelude or Guild actions carried out. Their tiles have already been updated
    // A bot's prelude Move, Build or ship placement has a place on the board, and a Completed
    // button like its plan's steps (#197)
    // Its Lore actions with a place too (leaderrules.js)
    const player = getTurnPlayer() || {};
    const isPrelude = offers === getBotPreludeSpent(player), isGuild = !player.isHuman && offers === getBotGuildSpent(player);
    // A bot's prelude Battle opens before its card's actions (#231)
    // A Build on the board: Completed builds it, so no Build button too (the user)
    const tool = offer => turnActionTools[offer.action] != null && !(offer.action == "build" && (isPrelude || isGuild) && canCompleteBotStep(offer)) && !((isPrelude || isGuild) && canCompleteCourtStep(player, offer)) ? getToolButton(turnActionTools[offer.action], offer.action == "battle" && !offer.converts && isPrelude && !player.isHuman) : "";
    const complete = (offer, index) => (isPrelude || isGuild) && (canCompleteBotStep(offer) || canCompleteCourtStep(player, offer))
        ? (offer.applied ? "<span class=\"small text-secondary\">Done</span>" : "<button type=\"button\" class=\"btn btn-outline-primary btn-sm turnact\" id=\"" + (isGuild ? "completeGuild" : "completeOffer") + index + "\" onclick=\"" + (isGuild ? "completeBotGuildOffer" : "completeBotPreludeOffer") + "(" + index + ")\"><i class=\"bi bi-check-lg\"></i> Completed</button>") : "";
    // A tick only once it's done (#243): with a Completed button, when it's tapped; with an action still
    // to carry out at the table (a Build, a Battle), never, so its number shows instead
    const marker = (offer, index) => {
        // A prelude Secure or Influence is ticked once the Court window counts it (#260)
        const done = offer.applied === true || ((isPrelude || isGuild) && canCompleteBotStep(offer) ? false : turnActionTools[offer.action] == null);
        return done ? "<i class=\"bi bi-check-lg\"></i>" : String(index + 1);
    };
    return offers.map((offer, index) => {
        // A bot's Weapon: spent now, its Battle a step in the plan, with no button of its own (#262)
        if (isPrelude && offer.converts && !player.isHuman) {
            return getTurnRow("<i class=\"bi bi-check-lg\"></i>", offer.label, "One of its card's actions can Battle this turn" + (weaponStep != null ? ": step " + weaponStep + " below" : ""), "");
        }
        // A step from its prelude or a Guild card: laid out like the plan's (#277)
        const block = player.isHuman || !stepIcons[offer.action] ? null : getStepBlockHtml(player, offer.action, offer.where, offer.card);
        if (block != null) {
            const parts = /^(.*?) \((.*)\)$/.exec(offer.text || "");
            return getTurnRow(marker(offer, index), offer.label + "<div>" + block + "</div>", parts != null ? capitalise(parts[2]) : "", tool(offer) + complete(offer, index));
        }
        return getTurnRow(marker(offer, index), offer.label, capitalise(offer.text), tool(offer) + complete(offer, index));
    }).join("");
}

// A bot's play in its turn window (#278, the user's mock-ups): how it played, then its card on its
// suit's colour (face down when it Copies or seizes, so its hand stays hidden, #236), then the actions
// it gets and an ambition declared. A Surpass and a seize, which change who leads, stand out
const suitColours = { Administration: "#5f7a8a", Aggression: "#8a2323", Construction: "#c07a1e", Mobilisation: "#2f8fb0" };
// A Surpass that doesn't take the initiative (a higher card was played first, or it was seized) is a plain word (#300)
const playVerbs = { LEAD: "LED", DECLARE: "LED", SURPASS: "SURPASSED!", PIVOT: "PIVOTED", COPY: "COPIED" };

function getPlayCardChip(card) {
    // A card face up on its suit's colour, with its action pips. A Faithful card with its side (cards.js)
    const stars = "&#9733;".repeat(Math.max(Number(card.pips) || 0, 0));
    return "<span class=\"playcard" + (isFaithfulCard(card) ? " faithful" : "") + "\" style=\"background-color:" + (suitColours[card.name] || "#6c757d") + "\">" + String(card.name).toUpperCase()
        + (isFaithfulCard(card) && card.side != null ? "<span class=\"faithbadge " + card.side + "\">" + card.side.toUpperCase() + "</span>" : "") + " " + card.number + (stars ? " <span class=\"playstars\">" + stars + "</span>" : "") + "</span>";
}

function getBotPlayCardHtml(player) {
    // The Card played section's content, or null when it has played nothing yet. A human player's too
    // (#278, the user), without the reveal: their own copied card shows, noted as face down
    const cards = playedCardList.filter(card => card.playedByPlayerNumber == player.number);
    const main = cards.find(card => card.cardAction != "CLAIM");
    if (main == null) { return null; }
    const human = player.isHuman;
    const seized = cards.some(card => card.cardAction == "CLAIM");
    const faceDown = main.cardAction == "COPY" && !human;
    const verb = (word, big) => "<span class=\"playverb" + (big ? " playbadge" : "") + "\">" + (big ? "<i class=\"bi bi-lightning-charge-fill\"></i> " : "") + word + "</span>";
    const downs = faceDown ? 1 + (seized ? 1 : 0) : (seized ? 1 : 0);
    const down = count => "<span class=\"playcard playcarddown\"><i class=\"bi bi-eye-slash-fill\"></i> FACE DOWN" + (count > 1 ? " &times;" + count : "") + "</span>";
    const card = faceDown ? down(downs)
        : getPlayCardChip(main)
            + (human && main.cardAction == "COPY" ? "<span class=\"small text-secondary ms-1\"><i class=\"bi bi-eye-slash\"></i> face down</span>" : "")
            + (seized ? down(1) : "");
    const takesInitiative = main.cardAction == "SURPASS" && isHighestPlayed(main) && (!hasInitiativeBeenClaimedThisTurn || player.hasInitiative);
    const words = [verb(main.cardAction == "SURPASS" && !takesInitiative ? "SURPASSED" : playVerbs[main.cardAction] || String(main.cardAction || "played").toUpperCase(), takesInitiative)].concat(seized ? [verb("SEIZED", true)] : []);
    // The actions it gets: its own card's, or the lead card's for a Copy
    const line = (icon, html, hot) => "<div class=\"stepline" + (hot ? " playhot" : "") + "\"><span class=\"stepicon\"><i class=\"bi " + icon + "\"></i></span><span>" + html + "</span></div>";
    const lines = [];
    // Declared first, then its actions (the user)
    if (main.declared && declaredAmbitions.length > 0) { lines.push(line("bi-flag-fill", "Declared <b>" + declaredAmbitions[declaredAmbitions.length - 1].toUpperCase() + "</b>", true)); }
    // Faithful Disciples: one more action pip (campaign/fatebots.js)
    if (main.disciples) { lines.push(line("bi-plus-circle", "<b>Faithful Disciples:</b> " + (human ? "you" : "it") + " declared an ambition " + (human ? "you're" : "it's") + " winning: <b>1 more action pip</b>")); }
    const play = getBotPlay(player);
    if (play != null && play.count > 0) {
        const actions = String(play.actions).split(",").map(capitalise);
        const list = actions.length > 1 ? actions.slice(0, -1).join(", ") + " or " + actions[actions.length - 1] : actions[0];
        const lead = playedCardList[0];
        const whose = main.cardAction == "COPY" && lead != null ? ": the lead card's (" + lead.name + ")" : main.cardAction == "PIVOT" ? (human ? ": your card's actions" : ": its own card's action") : "";
        lines.push(line("bi-list-check", "<b>" + play.count + " action" + (play.count == 1 ? "" : "s") + "</b> &middot; " + list + whose));
    }
    if (seized) { lines.push(line("bi-lightning-charge-fill", "<b>Seized the initiative</b> with a second card face down: " + (human ? "you lead" : "it leads") + " next turn", true)); }
    else if (takesInitiative) { lines.push(line("bi-lightning-charge-fill", "<b>Takes the initiative</b>, unless someone plays higher or seizes it", true)); }
    return "<div class=\"playrow\">" + words.join("") + card + "</div>" + lines.join("");
}

function getCardHtml(player) {
    // A play laid out (#278): a bot's, and a human player's
    const play = getBotPlayCardHtml(player);
    if (play != null) { return play; }
    // What it played, then what that gives it. e.g. "Led with Aggression 5" and "2 actions (...)"
    const lines = describePlayerPlays(player).map(line => {
        const [played, actions] = line.split(": ");
        const declared = declaredAmbitions.length > 0 ? "declared " + capitalise(declaredAmbitions[declaredAmbitions.length - 1]) : "declared an ambition";
        return "<div><b>" + played.replace(/([A-Za-z])(\d)/, "$1 $2").replace("declared an ambition", declared) + "</b></div>"
            + (actions ? "<div class=\"small text-muted\">" + capitalise(actions) + "</div>" : "");
    });
    // (No "It could build, but..." note: the board answers that now, and it cluttered the window, #217)
    return lines.join("");
}

function getAlsoTools(player, planned) {
    // Anything else it could use: what its card allows but the plan doesn't list, and the rest
    // The Court always, to check its cards and agents (#301, the user)
    // In a campaign, not a Battle its Fate rules out (campaignhooks.js)
    const possible = { battle: canBotTakeAction(player, "battle") && runCampaignHook("avoidsAction", player, "battle") !== true, build: canBotTakeAction(player, "build"), court: true };
    return Object.keys(possible).filter(name => possible[name] && !planned.includes(name)).concat("draw");
}

function getNewsSection() {
    // What happened, at the top of the turn window (ui.js keeps it up to date)
    const html = getNewsHtml();
    return "<div class=\"turnsection" + (html == "" ? " d-none" : "") + "\" id=\"turnNewsSection\">" + html + "</div>";
}

function getSlotAdviceHtml() {
    // Where to put what was just gained, the first slot to try first
    return slotAdvice.map(advice => {
        const who = (advice.player !== getTurnPlayer()) ? getPlayerTag(advice.player) + " " : "";
        const slots = (advice.slots || []).map(slot => "<span class=\"slotchip\"><b>" + (typeof slot.slot == "number" ? "Slot " + slot.slot : slot.slot) + "</b><small>" + slot.keys + " key" + (slot.keys == 1 ? "" : "s") + "</small></span>").join("<i class=\"bi bi-arrow-right\"></i>");
        return "<div class=\"slotadvice\"><div class=\"d-flex align-items-start\"><b class=\"flex-fill\">" + who + advice.title + "</b>"
            + "<button type=\"button\" class=\"btn-close btn-sm\" aria-label=\"Close\" onclick=\"clearSlotAdvice()\"></button></div>"
            + (advice.why ? "<div class=\"small text-muted\">" + advice.why + "</div>" : "")
            + (slots ? "<div class=\"slotchips\">" + slots + "</div>" : "") + "</div>";
    }).join("");
}

function getAlsoButton(name) {
    const tool = turnTools[name];
    return "<button type=\"button\" class=\"btn btn-outline-secondary\" id=\"turnTool_" + name + "\" onclick=\"useTurnTool('" + name + "')\"><i class=\"bi " + tool.icon + "\"></i>" + tool.name + "</button>";
}

function getMarketShortfallSection(offered) {
    // A card has left the market: add its replacement. Always with the Court button, so it's found
    // even when no action of the card can use the Court (#263)
    const shortfall = getMarketShortfall();
    if (shortfall <= 0) { return ""; }
    return getTurnSection("The Court", getTurnRow("<i class=\"bi bi-exclamation-lg\"></i>", "The market is " + shortfall + " card" + (shortfall == 1 ? "" : "s") + " short", "Add " + (shortfall == 1 ? "the replacement" : "the replacements"), getToolButton("court")));
}

function isBotTurnDone(player) {
    // Each step it shows with a number has been ticked off: Completed, a Battle saved, or counted in
    // the Court window. Steps with nothing to do don't count. Not a turn Stone-Speakers ended, or
    // with nothing in its plan at all
    if (player.isHuman || player.turnPlan == null) { return false; }
    const steps = player.turnPlan.filter(step => step.action != "none" && !step.skip);
    const prelude = getBotPreludeSpent(player).filter(offer => !offer.converts && (canCompleteBotStep(offer) || offer.action == "secure" || offer.action == "influence" || offer.action == "battle"));
    const guild = getBotGuildSpent(player).filter(canCompleteBotStep);
    if (steps.length + prelude.length + guild.length == 0) { return false; }
    const done = item => item.applied === true || item.battleDone === true;
    return steps.every(done) && prelude.every(done) && guild.every(done);
}

function showTurnHtml(player, title, html) {
    const header = document.querySelector("#turnModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("turnTitle").innerHTML = title;
    document.getElementById("turnBody").innerHTML = html;

    const next = getNextPlayerToPlay(player);
    // Every action used: Done stands out, with a tick (#251)
    // A bot's: every step of its plan, prelude and Guild actions ticked (#261)
    const allUsed = player.isHuman ? typeof getHumanActionUse == "function" && getHumanActionUse(player).slots.length > 0 && getHumanActionUse(player).left.length == 0 : isBotTurnDone(player);
    document.getElementById("turnDone").innerHTML = (allUsed ? "<i class=\"bi bi-check-circle\"></i> " : "") + ((next == null) ? "Done: end of turn" : "Done &rarr; Player " + next.number);
    document.getElementById("turnDone").classList.toggle("turndoneready", allUsed);

    updateTurnDock();
}

function renderHumanTurn(player) {
    // The actions their card and prelude give them: what's done, with Undo, and how many are left,
    // each with its window. Battle and Court are always somewhere (boardhuman.js, #160)
    const offered = [];
    let html = getNewsSection();
    if (slotAdvice.length > 0) { html += getTurnSection("Resources gained", getSlotAdviceHtml()); }
    // Stone-Speakers ended the turn (campaign/fatebots.js)
    const ended = typeof getStoneSpeakersTurnHtml == "function" ? getStoneSpeakersTurnHtml(player) : null;
    if (ended != null) { showTurnHtml(player, isYou(player) ? "Your turn" : "Player " + player.number + "'s turn", html + getTurnSection("Card played", getCardHtml(player)) + ended); return; }
    // What your resources and Guild cards can do first (#127)
    const prelude = getPreludeHtml(player);
    if (prelude != "") { html += getTurnSection("Prelude: before your actions", prelude); }
    html += getTurnSection("Card played", getCardHtml(player));
    html += getHumanActionSections(player, offered);
    // A Blighted Reach Fate's own actions, each on the board (campaign/fatehuman.js)
    if (typeof getHumanFateSectionHtml == "function") { html += getHumanFateSectionHtml(player); }
    // Leaders & Lore: your Lore cards' own actions (lorehuman.js, #221)
    if (typeof getHumanLoreSectionHtml == "function") { html += getHumanLoreSectionHtml(player); }
    // Your Guild cards' actions instead of one of your card's (guildhuman.js, #232)
    if (typeof getHumanGuildSectionHtml == "function" && player.isHuman) { html += getHumanGuildSectionHtml(player); }
    const shortfall = getMarketShortfallSection(offered);
    if (shortfall != "") { html += shortfall; offered.push("court"); }
    html += getTurnSection("Also", "<div class=\"turntools\">" + ["battle", "court"].filter(name => !offered.includes(name)).concat("draw").map(getAlsoButton).join("") + "</div>");
    showTurnHtml(player, isYou(player) ? "Your turn" : "Player " + player.number + "'s turn", html);
}

function renderTurn(player) {
    if (player.isHuman) { renderHumanTurn(player); return; }
    // Stone-Speakers ended its turn (campaign/fatebots.js)
    const ended = typeof getStoneSpeakersTurnHtml == "function" ? getStoneSpeakersTurnHtml(player) : null;
    if (ended != null) { showTurnHtml(player, "Player " + player.number + "'s turn", getNewsSection() + getTurnSection("Card played", getCardHtml(player)) + ended); return; }
    // Its Moves where its ships will really stop, on the board as it is now (boardbot.js)
    if (player.turnPlan != null) { refreshBotMoveStops(player); }
    const plan = getTurnPlan(player).map(step => ({ ...step, ...getSplitPlanStep(step, player) }));
    const prelude = (player.prelude != null && player.prelude.spent != null) ? player.prelude.spent : [];
    const guild = (player.guildActions != null && player.guildActions.spent != null) ? player.guildActions.spent : [];
    // An Influence has its own Completed (#301), and so has a Secure (#306), so the Court is under Also unless a step needs it
    const planned = plan.filter(step => !canCompleteCourtStep(player, step)).map(step => turnActionTools[step.action]).filter(name => name != null);

    // Its prelude's or Guild actions' Court button
    if (prelude.concat(guild).some(offer => turnActionTools[offer.action] == "court" && !canCompleteCourtStep(player, offer))) { planned.push("court"); }

    // The window. A tool is offered once, against the first step that needs it
    const offered = [];
    // Its Guild and Lore actions come first, numbered with the plan: they were chosen on the board as
    // it is now, and are carried out before its card's actions (#262)
    const planRows = plan.map((step, index) => {
        // A Build Completed can do needs no Build button (below), so it doesn't use up the one offered
        // Nor does an Influence or a Secure, which Completed carries out (#301, #306)
        const name = (step.action == "build" && canCompleteBotStep(step)) || canCompleteCourtStep(player, step) ? null : turnActionTools[step.action];
        let button = (name != null && !offered.includes(name)) ? getToolButton(name) : "";
        if (name != null) { offered.push(name); }
        // Completed: the step goes on the board now, so the next one counts from it (#201)
        const marker = step.applied ? "<i class=\"bi bi-check-lg\"></i>" : guild.length + index + 1;
        if (canCompleteBotStep(step) || canCompleteCourtStep(player, step)) {
            // A Build on the board: Completed builds it, so no Build button too (the user: fewer taps)
            if (step.action == "build") { button = ""; }
            button = step.applied ? "<span class=\"small text-secondary\">Done</span>"
                : button + "<button type=\"button\" class=\"btn btn-outline-primary btn-sm turnact\" id=\"completeStep" + index + "\" onclick=\"completeBotStep(" + index + ")\"><i class=\"bi bi-check-lg\"></i> Completed</button>";
        }
        // A campaign Fate's tag, on a step its Fate shaped (steering.js)
        return getTurnRow(marker, step.name, step.reason + (step.tag || "") + getLeaderHintsHtml(step.hints), button);
    }).join("");

    let html = getNewsSection();
    if (slotAdvice.length > 0) { html += getTurnSection("Resources gained", getSlotAdviceHtml()); }
    // A Weapon's Battle is a step in the plan: which one (#262)
    const battleAt = guild.findIndex(offer => /instead of a Battle/.test(offer.label || ""));
    const planBattle = plan.findIndex(step => step.action == "battle");
    const weaponStep = battleAt >= 0 ? battleAt + 1 : planBattle >= 0 ? guild.length + planBattle + 1 : null;
    if (prelude.length > 0) { html += getTurnSection("Prelude: spend first", getOfferRows(prelude, weaponStep)); }
    html += "<div class=\"turnsection playsection\"><div class=\"turnlabel\">Card played</div>" + getCardHtml(player) + "</div>";
    // In a campaign, the Empire's laws for this plan (campaignhooks.js)
    html += runCampaignHook("turnSections", player, plan) || "";
    if ((player.leaderNotes || []).length > 0) {
        html += getTurnSection("Leader: " + getLeaderName(player), player.leaderNotes.map(note => getTurnRow("<i class=\"bi bi-check-lg\"></i>", note.title, note.note)).join(""));
    }
    if (player.farseersSwap != null) {
        html += getTurnSection("Farseers", getTurnRow("<i class=\"bi bi-arrow-left-right\"></i>", player.farseersSwap.title, player.farseersSwap.note));
    }
    if (guild.length > 0) { html += getTurnSection("Plan, in order", getOfferRows(guild) + planRows); }
    else if (planRows != "") { html += getTurnSection("Plan", planRows); }
    const shortfall = getMarketShortfallSection(offered);
    if (shortfall != "") { html += shortfall; planned.push("court"); }
    html += getTurnSection("Also", "<div class=\"turntools\">" + getAlsoTools(player, planned).map(getAlsoButton).join("") + "</div>");

    showTurnHtml(player, "Player " + player.number + "'s turn", html);
    revealBotTurn(player);
}

// The first time a bot's turn window opens each turn (#278, the user): only Card played, its play
// appearing a piece at a time (how it played, the card, then its actions). Everything else in the
// window waits in one closed panel, which slowly opens after a moment (or when tapped)
var turnRevealMs = 3000;
// The reveal under way: { key, number, timer }, or null
let turnReveal = null;

function canAnimateTurn() {
    return typeof Element.prototype.animate == "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function wrapTurnRest(body) {
    // The sections before and after Card played, each in a closed panel
    const play = body.querySelector(":scope > .playsection");
    if (play == null) { return false; }
    const wrap = (sections) => {
        if (sections.length == 0) { return; }
        const panel = document.createElement("div");
        panel.className = "turnrest";
        sections[0].before(panel);
        sections.forEach(section => panel.appendChild(section));
    };
    const siblings = [...body.children];
    const at = siblings.indexOf(play);
    wrap(siblings.slice(0, at));
    wrap(siblings.slice(at + 1));
    return true;
}

function finishTurnReveal(animate) {
    // The rest of the window opens: slowly, so the Plan presents itself (the user), or at once when
    // the window has closed. Then its sections are put back as they were
    if (turnReveal == null) { return; }
    clearTimeout(turnReveal.timer);
    turnReveal = null;
    const body = document.getElementById("turnBody");
    const content = document.querySelector("#turnModal .modal-content");
    body.removeEventListener("click", tapTurnReveal);
    body.querySelectorAll(".playsection").forEach(play => play.getAnimations({ subtree: true }).forEach(animation => animation.finish()));
    body.classList.remove("revealing");
    if (content != null) { content.classList.remove("revealing"); }
    const unwrap = panel => { if (panel.isConnected) { panel.replaceWith(...panel.childNodes); } };
    const panels = [...body.querySelectorAll(":scope > .turnrest")];
    if (!animate || !canAnimateTurn()) { panels.forEach(unwrap); return; }
    panels.forEach(panel => {
        const height = panel.getBoundingClientRect().height;
        const afterCard = panel.previousElementSibling != null && panel.previousElementSibling.classList.contains("playsection");
        panel.style.overflow = "hidden";
        panel.animate([{ height: "0px", opacity: 0 }, { height: height + "px", opacity: 1 }], { duration: afterCard ? 1400 : 450, easing: "ease-out" })
            .finished.catch(() => null).then(() => unwrap(panel));
    });
}

function tapTurnReveal() {
    finishTurnReveal(true);
}

document.addEventListener("DOMContentLoaded", () => {
    // It starts as the window opens: drawn while closed, it would be over before it was seen
    const modal = document.getElementById("turnModal");
    if (modal == null) { return; }
    modal.addEventListener("show.bs.modal", () => {
        const player = getTurnPlayer();
        if (player != null && !player.isHuman) { revealBotTurn(player, true); }
    });
    modal.addEventListener("hidden.bs.modal", () => finishTurnReveal(false));
    // Its prelude (or Guild actions) window opens first when it has one: the reveal is there, and
    // not again in the turn window (the user)
    const prelude = document.getElementById("preludeModal");
    if (prelude == null) { return; }
    prelude.addEventListener("show.bs.modal", () => { if (preludePlayer != null && !preludePlayer.isHuman) { revealInPrelude(preludePlayer); } });
    prelude.addEventListener("hidden.bs.modal", () => finishPreludeReveal(false));
});

// The prelude window's reveal under way: { timer }, or null
let preludeReveal = null;

function revealInPrelude(player) {
    const content = document.querySelector("#preludeModal .modal-content");
    const summary = document.getElementById("preludeSummary");
    const key = roundNumber + ":" + turnNumber;
    if (content == null || summary == null || !(turnRevealMs > 0) || player.revealedTurn == key || getBotPlayCardHtml(player) == null) { return; }
    finishPreludeReveal(false);
    player.revealedTurn = key;
    content.classList.add("revealing");
    const end = animateTurnCard(summary, 0);
    const openAt = end == null ? turnRevealMs : Math.max(turnRevealMs, end + 900);
    preludeReveal = { timer: setTimeout(() => finishPreludeReveal(true), openAt) };
    content.querySelector(".modal-body").addEventListener("click", tapPreludeReveal);
}

function tapPreludeReveal() {
    finishPreludeReveal(true);
}

function finishPreludeReveal(animate) {
    if (preludeReveal == null) { return; }
    clearTimeout(preludeReveal.timer);
    preludeReveal = null;
    const content = document.querySelector("#preludeModal .modal-content");
    content.querySelector(".modal-body").removeEventListener("click", tapPreludeReveal);
    const summary = document.getElementById("preludeSummary");
    if (summary != null) { summary.getAnimations({ subtree: true }).forEach(animation => animation.finish()); }
    content.classList.remove("revealing");
    if (!animate || !canAnimateTurn()) { return; }
    // Its plan and the offers open slowly
    content.querySelectorAll(".preluderest").forEach(element => {
        const height = element.getBoundingClientRect().height;
        if (height < 1) { return; }
        element.style.overflow = "hidden";
        element.animate([{ height: "0px", opacity: 0 }, { height: height + "px", opacity: 1 }], { duration: 900, easing: "ease-out" })
            .finished.catch(() => null).then(() => { element.style.overflow = ""; });
    });
}

function revealBotTurn(player, opening = false) {
    const body = document.getElementById("turnBody");
    const content = document.querySelector("#turnModal .modal-content");
    const key = roundNumber + ":" + turnNumber;
    if (body == null) { return; }
    // Redrawn while it's under way: the rest stays closed, and the card carries on from where it was
    if (turnReveal != null && turnReveal.key == key && turnReveal.number == player.number) {
        if (!body.querySelector(":scope > .turnrest")) { wrapTurnRest(body); }
        const play = body.querySelector(":scope > .playsection");
        if (play != null && play.getAnimations({ subtree: true }).length == 0) { animateTurnCard(play, performance.now() - turnReveal.started); }
        return;
    }
    if (!opening && !isTurnWindowOpen()) { return; }
    const play = body.querySelector(":scope > .playsection");
    if (play == null || !(turnRevealMs > 0) || player.revealedTurn == key || getBotPlayCardHtml(player) == null) { return; }
    finishTurnReveal(false);
    player.revealedTurn = key;
    wrapTurnRest(body);
    body.classList.add("revealing");
    if (content != null) { content.classList.add("revealing"); }
    const end = animateTurnCard(play, 0);
    const openAt = end == null ? turnRevealMs : Math.max(turnRevealMs, end + 900);
    turnReveal = { key: key, number: player.number, started: performance.now(), timer: setTimeout(() => finishTurnReveal(true), openAt) };
    body.addEventListener("click", tapTurnReveal);
}

function animateTurnCard(play, elapsed) {
    // LED > the card > Declared > its actions, each fading in (the user). Surpass, Seized and Declared
    // land like a stamp, with a gold flash. Started elapsed ms ago (when redrawn); returns when it ends,
    // or null with no animation
    if (canAnimateTurn()) {
        const fade = (element, delay, duration, from) => element.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration: duration, delay: delay - elapsed, easing: "ease-out", fill: "backwards" });
        const stamp = (element, delay, size) => {
            element.style.transformOrigin = element.classList.contains("stepline") ? "left center" : "center";
            element.animate([{ opacity: 0, transform: "scale(" + size + ")", filter: "blur(3px)" }, { opacity: 1, transform: "scale(0.94)", filter: "blur(0)", offset: 0.65 }, { opacity: 1, transform: "scale(1)", filter: "blur(0)" }],
                { duration: 650, delay: delay - elapsed, easing: "ease-in", fill: "backwards" });
            element.animate([{ boxShadow: "0 0 0 0 rgba(242, 201, 76, 0.95)" }, { boxShadow: "0 0 0 14px rgba(242, 201, 76, 0)" }], { duration: 900, delay: delay + 420 - elapsed, easing: "ease-out" });
        };
        let at = 150;
        play.querySelectorAll(".playrow > *, .stepline").forEach(element => {
            if (element.classList.contains("playbadge") || element.classList.contains("playhot")) {
                stamp(element, at, element.classList.contains("stepline") ? 1.6 : 2.4);
                at += 950;
            } else if (element.classList.contains("playcard")) {
                fade(element, at, 750, "translateX(-14px) scale(0.92)");
                at += 850;
            } else {
                fade(element, at, 550, "translateY(4px)");
                at += 600;
            }
        });
        return at;
    }
    return null;
}

function getBarPlan(player) {
    // The plan's steps, the same step twice in a row shown once with how many
    // In words, a Move too: the bar is one line (#277)
    const steps = getTurnPlan(player).map(step => getSplitPlanStep(step, player, true).name);
    if (steps.length == 0) { return "No actions"; }
    return steps.filter((step, index) => index == 0 || step != steps[index - 1])
        .map(step => { const count = steps.filter(other => other == step).length; return step + (count > 1 ? " &times;" + count : ""); }).join(" &rarr; ");
}

function updateTurnDock() {
    // The bar and the slot advice above the footer
    const player = getTurnPlayer();
    // And each player's cards in hand, in their banner (#206)
    updateCardCounts();
    const bar = document.getElementById("turnBar");
    if (player != null) {
        bar.className = "turnbar playerbanner" + getPlayerColour(player);
        // The human player's bar has the actions their card gives them
        const summary = !player.isHuman ? getBarPlan(player) : getHumanActionsLeftText(player);
        bar.innerHTML = "<div class=\"turnbarplan\"><b>" + (isYou(player) ? "Your turn" : "Player " + player.number + "'s turn") + "</b><div class=\"turnbarsteps\">" + summary + "</div></div>"
            + "<button type=\"button\" class=\"btn btn-light btn-sm\" id=\"turnBarOpen\" onclick=\"openTurnWindow()\"><i class=\"bi bi-chevron-up\"></i> Open</button>";
    }
    showHideElement([bar], player != null);

    const advice = document.getElementById("turnAdvice");
    advice.innerHTML = getSlotAdviceHtml();
    showHideElement([advice], slotAdvice.length > 0);
}

function setSlotAdvice(advice) {
    slotAdvice = advice;
    const player = getTurnPlayer();
    if (player != null) { renderTurn(player); } else { updateTurnDock(); }
}

function clearSlotAdvice() {
    setSlotAdvice([]);
}

function clearTurnDock() {
    // The turn is over
    returnToTurnWindow = false;
    slotAdvice = [];
    updateTurnDock();
}

// Room for the bar and advice under the page, as for the footer (see keepClearOfFooter)
document.addEventListener("DOMContentLoaded", () => {
    if (typeof ResizeObserver == "undefined") { return; }
    const dock = document.getElementById("turnDock");
    new ResizeObserver(() => {
        document.documentElement.style.setProperty("--turndock-height", dock.offsetHeight + "px");
    }).observe(dock);
});
