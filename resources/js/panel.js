// Player panels: building them, resources +/-, and the panel icons (draw, seize, declare).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function getPowerBannerHtml(power) {
    // A player's Power in their banner: the Power icon and the number, to save space
    return "<i class=\"bi bi-lightning-charge-fill\" aria-hidden=\"true\"></i> " + power;
}

function updateCardCounts() {
    // How many cards each player holds, in their banner (#206). Greyed with none left
    players.forEach(player => {
        const element = document.getElementById("playercards" + player.number);
        if (element == null) { return; }
        const count = getUnplayedCards(player.cards || []).length;
        // Just the icon and the number, to save space
        element.innerHTML = "<i class=\"bi bi-file-earmark\" aria-hidden=\"true\"></i> " + count;
        element.setAttribute("aria-label", count + " card" + (count == 1 ? "" : "s") + " in hand");
        element.classList.toggle("opacity-50", count == 0);
    });
}

function onCollapse(playerNumber, isCollapsed) {
    const el = document.querySelectorAll("#playeroptions" + playerNumber);

    showHideElement(el, isCollapsed ? false : true);
}

function clonePlayerNodeAndSetup(player) {
    const playerNumber = player.number;
    const playertemplate = document.getElementById("playerTemplate").cloneNode(true);
    playertemplate.id = "player" + playerNumber.toString();
    playertemplate.classList.add("playerheader" + getPlayerColour(player));
    playertemplate.classList.remove("d-none");
    playertemplate.querySelector('#' + "playernumber").innerHTML = "Player " + playerNumber.toString();

    // DONT THINK WE NEED THIS ANYMORE. ONLY THE HUMAN PLAYER HAS A HAND NOW
    const hand = playertemplate.querySelector("#playerhand");
    hand.id = "playerhand" + playerNumber.toString();

    const a = playertemplate.querySelector("#playerancor");
    a.id = "playerancor" + playerNumber.toString();
    a.dataset.bsTarget = "#playerpanel" + playerNumber.toString();

    const playerPanel = playertemplate.querySelector('#playerpanel');
    playerPanel.id = "playerpanel" + playerNumber.toString();
    playerPanel.classList.add("playerpanel" + getPlayerColour(player));

    playerPanel.addEventListener('hidden.bs.collapse', function () {
        onCollapse(getPlayerNumberFromString(this.id), true);
    });

    playerPanel.addEventListener('show.bs.collapse', function () {
        onCollapse(getPlayerNumberFromString(this.id), false);
    });

    const playeroptions = playertemplate.querySelector('#playeroptions');
    playeroptions.id = "playeroptions" + playerNumber.toString();

    const playerinitiative = playertemplate.querySelector('#playerinitiative');
    playerinitiative.id = "playerinitiative" + playerNumber.toString();

    // Cards in hand, so everyone can see how many turns each player has left (#206)
    playertemplate.querySelector('#playercards').id = "playercards" + playerNumber.toString();

    const playerpower = playertemplate.querySelector('#playerpower');
    playerpower.id = "playerpower" + playerNumber.toString();
    playerpower.innerHTML = getPowerBannerHtml(player.powerValue);

    const playcardbutton = playertemplate.querySelector('#playcard');
    playcardbutton.id = "playcard" + playerNumber.toString();
    playcardbutton.disabled = true;

    // Each human player's hand and play buttons (#67: any human player, not just Player 1)
    if (player.isHuman) {
        playcardbutton.classList.add("d-none");

        const actiondiv = document.createElement("div");
        actiondiv.classList.add("mt-1", "sectionlabel", "text-center");
        actiondiv.id = "actionslabel" + playerNumber;
        actiondiv.innerHTML = "Actions"

        // One bar of the ways to play the card, each with what it gives; Claim on its own below
        // (the user)
        const actionbuttons = document.createElement("div");
        actionbuttons.classList.add("d-none", "actionwrap");
        actionbuttons.id = getActionId(player, "actionbuttons");
        const actionbar = document.createElement("div");
        actionbar.classList.add("actionbar");
        actionbuttons.appendChild(actionbar);

        ["LEAD", "DECLARE", "SURPASS", "COPY", "PIVOT"].forEach(action => showActionButtonLabel(createRadioButtons(action, actionbar, "actiontype", "btn-light", player, getActionId(player, action)), action));
        showClaimButtonLabel(createClaimButton("CLAIM", actionbuttons, "actionclaim", getActionId(player, "CLAIM")), "CLAIM");

        playerPanel.appendChild(actiondiv);
        playerPanel.appendChild(actionbuttons);
        // How Claim works, shown with it (the user, from a player who couldn't find how to seize)
        const claimHint = document.createElement("div");
        claimHint.classList.add("claimhint", "d-none");
        claimHint.id = getActionId(player, "claimhint");
        claimHint.innerHTML = "<b>Claim</b> seizes the initiative: tap it, then play your card, and choose a second card to play face down too (no actions for it). Not if you have the initiative, or someone has seized it this round."
            + " Cards that seize (such as Lattice Spies): use <b>Seize</b> at the top of your panel.";
        playerPanel.appendChild(claimHint);
        // Only while Claim is pressed (the user)
        const claimButton = actionbuttons.querySelector("[id='" + getActionId(player, "CLAIM") + "']");
        claimButton.addEventListener("click", () => claimHint.classList.toggle("d-none", !claimButton.classList.contains("active")));

        // Frosted glass over the hand when there's more than one human player (humans.js)
        const cover = document.createElement("div");
        cover.id = "handcover" + playerNumber;
        cover.classList.add("frosthand", "d-none");
        hand.before(cover);
    }

    // Only human players' hands are shown, so bots don't need the Cards heading either
    const cardslabel = playertemplate.querySelector("#cardslabel");
    cardslabel.id = "cardslabel" + playerNumber.toString();

    if (!player.isHuman) {
        hand.classList.add("d-none");
        cardslabel.classList.add("d-none");
    }

    // The Battle helper. For the human player, who chooses their own dice, it only keeps track
    const battlebutton = playertemplate.querySelector("#battlebutton");
    battlebutton.id = "battlebutton" + playerNumber.toString();
    // Hidden until the player has played a card (see updateActionButtons)
    battlebutton.classList.add("d-none");

    // Likewise the Court window (market.js)
    const courtbutton = playertemplate.querySelector("#courtbutton");
    courtbutton.id = "courtbutton" + playerNumber.toString();
    courtbutton.classList.add("d-none");

    // Likewise the Build helper
    const buildbutton = playertemplate.querySelector("#buildbutton");
    buildbutton.id = "buildbutton" + playerNumber.toString();
    buildbutton.classList.add("d-none");

    // Seizing is the human player's to do, as a bot does it itself (#82). Declaring is from the
    // top bar, for anyone (#174)
    if (!player.isHuman) {
        playertemplate.querySelector(".bi-exclamation-circle").closest("button").remove();
    }

    // Shown once the player has played their card: what they played, and Done to move
    // on (see finishPlay in game.js)
    const turndone = playertemplate.querySelector("#turndone");
    turndone.id = "turndone" + playerNumber.toString();
    playertemplate.querySelector("#turnsummary").id = "turnsummary" + playerNumber.toString();
    playertemplate.querySelector("#donebutton").id = "donebutton" + playerNumber.toString();
    // The human's actions are at the bottom of their panel, so Done goes after them
    if (player.isHuman) { playerPanel.appendChild(turndone); }

    // The resource and board tiles (see playerCounters in player.js)
    playerCounters.forEach(counter => setPlusMinusButtons(playertemplate, player, counter));

    const citiestotal = playertemplate.querySelector("#citiestotal");
    citiestotal.id = "citiestotal" + playerNumber.toString();
    citiestotal.innerHTML = getCityCount(player);

    playertemplate.querySelector("#guildcards").id = "guildcards" + playerNumber.toString();
    // Resources, Board and Guild cards under headers that open and close (#152, sections.js)
    setUpPanelSections(player, playerPanel);

    document.getElementById("playerslots").appendChild(playertemplate);
    showGuildCardsRow(player);
    // The campaign adds its title, Favors and objective (campaignhooks.js). Nothing outside a campaign
    runCampaignHook("panelBuilt", player, playertemplate);
    refreshPanelSections(player);
}

// A player's Guild cards: one line on their panel, with a window to add a card or to read
// and remove one. Guild icons count towards ambitions (see ambitionResources in rules.js)

function showOutrageRow(player) {
    // The resources this player is Outraged in (#119). Tapping one marks or clears it
    const row = document.querySelector("#player" + player.number + " .outragechips");
    if (row == null) { return; }
    // On the red panel the marks are white, so they don't blend in (#121)
    row.closest(".outragerow").classList.toggle("outragered", getPlayerColour(player) == 2);
    row.innerHTML = preludeResources.map(resource => {
        const outraged = (player.outraged || []).includes(resource);
        return "<button type=\"button\" class=\"outragechip" + (outraged ? " outraged" : "") + "\" id=\"outrage_" + resource + "_" + player.number + "\" aria-pressed=\"" + outraged + "\""
            + " onclick=\"toggleOutrage(" + player.number + ", '" + resource + "')\">" + (outraged ? "<i class=\"bi bi-exclamation-octagon-fill\"></i>" : "<span class=\"chipicon\">" + getGameIcon(resource) + "</span>") + preludeResourceNames[resource] + "</button>";
    }).join("");
    refreshPanelSections(player);
}

function toggleOutrage(playerNumber, resource) {
    const player = getPlayer(playerNumber);
    const outraged = !(player.outraged || []).includes(resource);
    player.outraged = outraged ? (player.outraged || []).concat(resource) : player.outraged.filter(held => held != resource);
    logManualChange({ type: "outrage", player: playerNumber, resource: resource, outraged: outraged });
    showOutrageRow(player);
    SaveAllSettings();
}

function showGuildCardsRow(player) {
    // A copy secured from the market is held as the card itself (#311)
    if ((player.guildCards || []).some(number => Number(number) >= courtCopyStep)) { player.guildCards = player.guildCards.map(getBaseCardNumber); }
    showLeaderRow(player);
    showOutrageRow(player);
    const row = document.getElementById("guildcards" + player.number);
    row.replaceChildren();

    const label = document.createElement("span");
    label.classList.add("boardgrouplabel", "mb-0", "me-1");
    label.innerHTML = "Guild";
    row.appendChild(label);

    getPlayerGuildCards(player).forEach(card => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.classList.add("guildchip", "guild-" + card.resource);
        chip.innerHTML = card.name;
        chip.onclick = () => showGuildCard(player, card);
        row.appendChild(chip);
    });

    const add = document.createElement("button");
    add.type = "button";
    add.classList.add("guildchip", "guildadd");
    add.setAttribute("aria-label", "Add a Guild card to Player " + player.number);
    add.innerHTML = "<i class=\"bi bi-plus-lg\"></i>";
    add.onclick = () => showAddGuildCard(player);
    row.appendChild(add);
    refreshPanelSections(player);
}

function showGuildCard(player, card) {
    // A card's text, with Remove (when it's lost, discarded or stolen)
    document.getElementById("guildTitle").innerHTML = card.name;
    setWindowBanner("guildModal", player);
    const body = document.getElementById("guildBody");
    // A campaign's Fate cards are protected and have their own code
    body.innerHTML = "<div class=\"small text-muted mb-2\">" + getPlayerTag(player) + " &middot; " + preludeResourceNames[card.resource]
        + " &middot; " + (card.protected ? "Protected" : card.keys + " key" + (card.keys == 1 ? "" : "s")) + " &middot; " + (card.code || "BC " + String(card.number).padStart(2, "0")) + "</div>"
        + "<p>" + card.text + "</p>";

    // Farseers' prelude, for the human player. A bot's is in its prelude window
    if (player.isHuman && card.number == farseersCard) {
        const use = document.createElement("button");
        use.type = "button";
        use.id = "farseersUse";
        use.classList.add("btn", "btn-primary", "w-100", "mb-2");
        use.innerHTML = "Use its prelude";
        use.onclick = () => showFarseersPrelude(player);
        body.appendChild(use);
    }

    // A campaign's Fate cards can have an action to record (campaignhooks.js)
    runCampaignHook("guildCardButtons", player, card, body);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.classList.add("btn", "btn-outline-secondary", "w-100");
    remove.innerHTML = "Remove from Player " + player.number;
    remove.onclick = () => {
        player.guildCards = player.guildCards.filter(number => number != card.number);
        logManualChange({ type: "guildRemove", player: player.number, number: card.number });
        showGuildCardsRow(player);
        SaveAllSettings();
        bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).hide();
    };
    body.appendChild(remove);

    bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show();
}

function showAddGuildCard(player) {
    // The Guild cards nobody holds, grouped by resource icon. For a bot, the Vox cards too, as
    // this is how it secures a Court card (the human player carries out their own)
    document.getElementById("guildTitle").innerHTML = (player.isHuman ? "Add a Guild card to Player " : "Add a Court card to Player ") + player.number;
    setWindowBanner("guildModal", player);
    const body = document.getElementById("guildBody");
    body.replaceChildren();

    // Every card in the Court: in a campaign its own deck (getCourtPool), plus its Fate's own Guild
    // cards, such as Sycophants (campaign/fatebots.js, #291)
    const extra = runCampaignHook("addableGuildCards", player) || [];
    const pool = getCourtPool().concat(extra).filter((card, index, all) => card != null && all.findIndex(other => other.number == card.number) == index);
    // A copy left that no one holds: a campaign's deck can have several (campaign/courtdeck.js)
    const isFree = card => runCampaignHook("courtCardUnheld", card) ?? getGuildCardHolder(card.number) == null;
    ["materials", "fuel", "weapons", "relics", "psionics"].forEach(resource => {
        const cards = pool.filter(card => card.type == "guild" && card.resource == resource && isFree(card)).sort(byCardName);
        if (cards.length == 0) { return; }

        const heading = document.createElement("div");
        heading.classList.add("boardgrouplabel", "text-start", "mt-2");
        heading.innerHTML = preludeResourceNames[resource];
        body.appendChild(heading);

        const group = document.createElement("div");
        group.classList.add("d-flex", "flex-wrap", "gap-1");
        cards.forEach(card => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.classList.add("guildchip", "guild-" + resource);
            chip.innerHTML = card.name;
            chip.onclick = () => {
                player.guildCards.push(card.number);
                removeFromMarket(card.number);
                logManualChange({ type: "guildAdd", player: player.number, number: card.number });
                logManualChange({ type: "marketRemove", number: card.number });
                refreshTurnSummary();
                showGuildCardsRow(player);
                SaveAllSettings();
                bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).hide();
            };
            group.appendChild(chip);
        });
        body.appendChild(group);
    });
    if (body.children.length == 0) { body.innerHTML = "<div class=\"text-muted\">Every Guild card is already held.</div>"; }

    if (!player.isHuman) {
        const heading = document.createElement("div");
        heading.classList.add("boardgrouplabel", "text-start", "mt-2");
        heading.innerHTML = "Vox";
        body.appendChild(heading);

        const group = document.createElement("div");
        group.classList.add("d-flex", "flex-wrap", "gap-1");
        pool.filter(card => card.type == "vox").sort(byCardName).forEach(card => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.classList.add("guildchip");
            chip.innerHTML = card.name;
            chip.onclick = () => { removeFromMarket(card.number); refreshTurnSummary(); showVoxCard(player, card); };
            group.appendChild(chip);
        });
        body.appendChild(group);
    }

    bootstrap.Modal.getOrCreateInstance(document.getElementById("guildModal")).show();
}

function setPlusMinusButtons(playertemplate, player, type) {
    let btn = playertemplate.querySelector("#minusButton_" + type);
    btn.id = "minusButton_" + type + "_" + player.number;
    btn = playertemplate.querySelector("#plusButton_" + type);
    btn.id = "plusButton_" + type + "_" + player.number;

    let input = playertemplate.querySelector("#" + type + "Value");
    input.id = type + "Value_" + player.number;
    input.value = player[type + "Value"];
}

function declareAmbitionClick(ambition) {
    if (declaredAmbitions.length >= 3) {
        return;
    }

    // If the player has triggered this after playing a 7 card
    // there are hidden elements for:
    //      - when a 7 has been played the element will be set to TRUE
    //      - the player number is in the title
    //      - the card that was played
    const seven = document.getElementById("playedSeven");

    // The declaring player's number is in the modal's title
    const title = document.getElementById("declareAmbitionModalTitle");
    const player = getPlayer(title.dataset.player);
    if (!canDeclareAmbition(player)) {
        showMessageToast("Feastbringer, Generous", "You need a Guild card to give before you can declare.");
        return;
    }
    // In a campaign, the Doctrine can rule out an ambition for this card (campaign/doctrine.js)
    const declaringCard = seven.innerHTML == "TRUE" ? getCardByNameAndNumber(player.cards, document.getElementById("playedCard").innerHTML, true) : null;
    const blocked = runCampaignHook("declareBlocked", player, declaringCard, ambition);
    if (blocked != null) {
        showMessageToast("Player " + player.number, "Can't declare " + capitalise(ambition) + ": " + blocked + ".");
        return;
    }

    // In a campaign, a Fate that places something else instead of a marker, such as the Conspirator's
    // Conspiracy: its own window carries on (campaign/grand.js)
    if (runCampaignHook("declareHuman", player, ambition, declaringCard, seven.innerHTML == "TRUE") === true) { return; }

    showMessageToast("Player " + player.number, getAmbitionDeclaredMessage(ambition));

    if (seven.innerHTML == "TRUE") {
        const playedCardFullName = document.getElementById("playedCard").innerHTML;
        const playedCard = getCardByNameAndNumber(player.cards, playedCardFullName, true);

        playedCard.declared = placesZeroMarker(player, ambition);

        // Reset the played card list and re-add the declared card
        // with a value of 0
        addPlayedCardToList(playedCard, "ANY", "DECLARE", true, player);

        seven.innerHTML = "";
    }

    declaredAmbitions.push(ambition);
    updateAmbitionsDisplay();
    onAmbitionDeclared(player);

    // Update what Done shows the player played (e.g. a 7 used to declare)
    if (awaitingDone == player.number) { showTurnDone(player); }

    SaveAllSettings();
}

// The only ambitions the Declare window offers, or null for all (a campaign's choice, such as Tycoon or Edenguard)
let declareOnly = null;

function showDeclareAmbitionModal(ele, hasPlayedASeven, player, playedCard, only = null) {
    declareOnly = only != null ? only.ambitions : null;
    let modal = bootstrap.Modal.getOrCreateInstance(document.getElementById("declareAmbitionModal"));
    const playerNumber = ele != null ? getPlayerNumberFromElement(ele) : player.number;
    const declaring = getPlayer(playerNumber);
    // In the player's colour, as the other windows (the user's mock-up D3, 2026-12-09)
    const title = document.getElementById("declareAmbitionModalTitle");
    title.innerHTML = "<i class=\"bi bi-flag-fill\"></i> Player " + playerNumber + " declares an ambition";
    title.dataset.player = playerNumber;
    const header = document.querySelector("#declareAmbitionModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    if (declaring != null) { header.classList.add("playerbanner" + getPlayerColour(declaring)); }

    // Each ambition: how it's won, or in a campaign its Ideal marker and whether the card can
    // declare it under the Doctrine (campaign/doctrine.js)
    const choices = runCampaignHook("declareChoices", declaring, playedCard) || null;
    document.getElementById("declareAmbitionList").innerHTML = ambitions.filter(ambition => declareOnly == null || declareOnly.includes(ambition)).map(ambition => {
        const row = choices != null ? choices.rows[ambition] : null;
        const lead = row != null ? row.badge : "<span class=\"ambpickicon\">" + getGameIcon(ambition) + "</span>";
        const note = row != null ? row.note : capitalise(ambitionConditions[ambition]);
        const extra = runCampaignHook("declareNote", ambition);
        const off = row != null && row.blocked;
        return "<button type=\"button\" class=\"btn ambpick" + (off ? " off" : "") + "\" onclick=\"declareAmbitionClick('" + ambition + "')\" data-bs-dismiss=\"modal\"" + (off ? " disabled" : "") + ">"
            + lead + "<span class=\"flex-fill\"><b>" + capitalise(ambition) + "</b><small>" + note + "</small>" + (extra != null ? "<small>" + extra + "</small>" : "") + "</span><i class=\"bi " + (off ? "bi-lock-fill" : "bi-chevron-right") + "\"></i></button>";
    }).join("");
    const note = document.getElementById("declareAmbitionNote");
    const footer = only != null ? only.note : (choices != null ? choices.footer : null);
    note.innerHTML = footer || "";
    note.classList.toggle("d-none", footer == null);

    // Always set the flag, so a 7 whose declare modal was closed without choosing
    // doesn't make a later declare (from the Declare icon) treat it as a 7
    const seven = document.getElementById("playedSeven");
    seven.innerHTML = hasPlayedASeven ? "TRUE" : "";

    if (hasPlayedASeven) {
        const card = document.getElementById("playedCard");
        card.innerHTML = getCardFullName(playedCard);
    }

    // In a campaign, new ambitions such as Edenguard (campaignhooks.js)
    document.querySelectorAll("#declareAmbitionModal .campaignambition").forEach(button => button.remove());
    runCampaignHook("declareButtons");

    modal.show();
}

function seizeInitiativeQuestion(ele) {
    if (hasInitiativeBeenClaimedThisTurn == true) {
        //alert("Initiative has already been claimed this turn");
        //showToast("messageToast", "messageToastHeader", "Initiative", "messageToastBody", "Initiative has already been claimed this turn!");
        showMessageToast("Initiative", "Initiative has already been claimed this turn!");
        return;
    } else if (getPlayer(getPlayerNumberFromElement(ele)).hasInitiative) {
        showMessageToast("Initiative", "The player with the initiative can't seize it");
        return;
    } else {
        const playerNumber = getPlayerNumberFromElement(ele);

        showToast("seizeToast", "seizeToastHeader", "Player " + playerNumber, "", "");
    }
}

function seizeInitiative() {
    const header = document.querySelector("#seizeToastHeader");
    const playerNumber = getPlayerNumberFromString(header.innerHTML);
    hasInitiativeBeenClaimedThisTurn = true;
    changeInitiative(getPlayer(playerNumber));
}


function setDrawingPlayer(ele) {
    // Remember whose panel the Draw icon was clicked on, as
    // it isn't necessarily the current player who is drawing
    drawingPlayer = getPlayer(getPlayerNumberFromElement(ele));
    // The pile window in their colour, as the card window after it (#280)
    const header = document.querySelector("#drawCardModal .modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    if (drawingPlayer != null) {
        header.classList.add("playerbanner" + getPlayerColour(drawingPlayer));
        document.getElementById("drawCardTitle").innerHTML = "<i class=\"bi bi-plus-square\"></i> Player " + drawingPlayer.number + " draws a card";
    }
}

function getDiscardedCards() {
    // The action discard pile, bottom card first, without the cards still in play this turn
    const inPlay = playedCardList.map(card => getCardFullName(card));
    return discardPile.filter(card => !inPlay.includes(getCardFullName(card)));
}

function drawACard(pileName) {
    const player = (drawingPlayer != null) ? drawingPlayer : currentPlayer;

    // The base game's Court cards draw either a face-up card played this turn (the Unions) or
    // from the bottom of the action discard pile (Farseers, Call to Action)
    let cards = [];
    switch (pileName) {
        case 'playedthisturn':
            // Not the cards played face down to copy or seize
            cards = playedCardList.filter(card => card.cardAction != "COPY" && card.cardAction != "CLAIM");
            if (cards.length > 0) {
                showCardModal(player, cards, "DRAW", "Cards played this turn", (cards.length == 1 ? "It goes into" : "Pick one to add to") + " Player " + player.number + "'s hand.");
            }
            break;

        case 'discardpile':
            // Only the bottom card: the earliest discarded this round. This turn's cards are
            // still in play, so they aren't in the discard pile yet
            cards = getDiscardedCards().slice(0, 1);
            if (cards.length > 0) {
                showCardModal(player, cards, "DRAW", "Bottom of the discard pile", "It goes into Player " + player.number + "'s hand.");
            }
            break;

        default:
            break;
    }
    if (cards.length == 0) { showMessageToast("Draw a card", "There's no card to draw there"); }

    SaveAllSettings();
}

function enableDisablePlayerPanels(playerNumber) {
    // A new player's turn: the panel sections go back to how Options says (#152)
    resetPanelSections();
    players.forEach(player => {
        let btn = document.querySelector("#playcard" + player.number);
        //btn.disabled = (player.number == playerNumber) ? false : true;

        if (player.number == playerNumber) {
            document.getElementById("player" + player.number).classList.add("playersTurn");
            btn.disabled = false;
        } else {
            document.getElementById("player" + player.number).classList.remove("playersTurn");
            btn.disabled = true;
        }

        // A player can only battle or build on their own turn, once they've played a card, so
        // the icons only show then. Hidden rather than disabled, which looked odd
        updateActionButtons(player);

        showHidePlayerPanel(player, playerNumber);

        if (player.isHuman) { enableDisableButtonsByPlayerNumber(player.number, (player.number == playerNumber) ? true : false) }
    })

    // A new player's turn covers any human player's hand that was showing (#67)
    onCurrentPlayerChanged(playerNumber);
}

function showHidePlayerPanel(player, playerNumber) {
    const playerPanel = document.querySelector('#playerpanel' + player.number);

    const collapse = bootstrap.Collapse.getOrCreateInstance(playerPanel, {
        toggle: false // Prevents initial toggle
    });

    if (player.number == playerNumber) {
        // On a phone the current player can be off screen, so bring them into view. For the
        // human player that's their row at the top. For a bot it's their Play Card button,
        // which is under the resources, just above the footer.
        // Wait for the panel to finish opening, as the page moves while it does
        const scrollToPlayer = () => {
            if (player.isHuman) {
                document.getElementById("player" + player.number).scrollIntoView({ block: "start", behavior: "smooth" });
            } else {
                document.getElementById("playcard" + player.number).scrollIntoView({ block: "end", behavior: "smooth" });
            }
        };

        if (playerPanel.classList.contains("show")) {
            scrollToPlayer();
        } else {
            playerPanel.addEventListener('shown.bs.collapse', scrollToPlayer, { once: true });
        }

        collapse.show();
    } else {
        collapse.hide();
    }
}

function hidePlayerPanels() {
    players.forEach(player => {
        showHidePlayerPanel(player, 99);
        // Between turns it's nobody's turn, so nobody can battle or build
        showHideElement([document.getElementById("battlebutton" + player.number)], false);
        showHideElement([document.getElementById("buildbutton" + player.number), document.getElementById("courtbutton" + player.number)], false);
    })
}

function enableDisableButtonsByPlayerNumber(playerNumber, enable) {
    document.querySelectorAll(".p" + playerNumber.toString()).forEach((btn) => {
        if (enable) {
            let card = getCardByNameAndNumber(getPlayer(playerNumber).cards, btn.id, false);
            if (card != null) {
                // Card is unplayed and button should be enabled
                btn.disabled = false;
            }
        } else {
            btn.disabled = true;
            btn.checked = false;
        }
    })
}

function plusMinusClicked(id, action, automatic = false) {
    // automatic is when the app changes a count itself, which Undo reverses. A tile tapped by
    // hand is kept (see undo.js)
    const value = (action == 'minus') ? -1 : 1

    const idsplit = id.split('_');
    const resourceName = idsplit[1];
    let resourceValue = 0;
    const playerNumber = idsplit[2];

    const player = getPlayer(playerNumber);

    // While the starting city isn't set, the first city tapped is that city, not another one,
    // whenever it's tapped. Building one through the Build window is a new city. Removing a
    // city when the tile is already at 0 means the starting city
    if (player.startingCity && cityCounters.includes(resourceName) && ((action == 'plus' && !automatic) || (action == 'minus' && player[resourceName + "Value"] == 0))) {
        // Some Leaders start with 2 cities
        player.startingCity = Number(player.startingCity) - 1;
        if (!automatic) { logManualChange({ type: "startingCity", player: player.number }); }
    }

    // Counts can't go below 0
    const before = player[resourceName + "Value"];
    const newValue = Math.max(0, before + value);
    if (!automatic && newValue != player[resourceName + "Value"]) {
        logManualChange({ type: "counter", player: player.number, counter: resourceName, amount: value });
    }

    if (resourceName == "power") {
        // Also updates the power shown in the player's header
        setPlayerPower(player, newValue);
    } else {
        player[resourceName + "Value"] = newValue;
    }
    resourceValue = player[resourceName + "Value"];
    // What a campaign card holds of it (campaign/cardstores.js)
    if (preludeResources.includes(resourceName)) { runCampaignHook("resourceChanged", player, resourceName, before); }

    // Keep the cities total in the Board section up to date
    if (cityCounters.includes(resourceName)) {
        document.getElementById("citiestotal" + playerNumber).innerHTML = getCityCount(player);
    }

    document.getElementById(resourceName + "Value_" + playerNumber).value = resourceValue;

    // A bot gaining a resource: where to put it. Losing a city covers a slot up again
    if (action == 'plus' && preludeResources.includes(resourceName)) {
        showSlotAdvice(player, [resourceName]);
    } else if (action == 'minus' && cityCounters.includes(resourceName)) {
        const overCapacity = getOverCapacityAdvice(player);
        if (overCapacity != null) { showMessageToast("Player " + player.number, overCapacity); }
    }

    refreshPanelSections(player);
    SaveAllSettings();
}
