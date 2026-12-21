// A human player choosing a card and an action. Any human player (#67): their buttons are named for
// them (see getActionId), Player 1's as they always were.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

function createRadioButtons(btntext, group, groupname, btnstyle, player = null, id = btntext) {
    let input = document.createElement("input");
    input.type = "radio";
    input.classList.add("btn-check");
    input.name = groupname;
    input.id = id;
    input.autocomplete = "off";
    //input.setAttribute("data-bs-toggle","button");

    let l = document.createElement("label");
    // No id on the label, as the input already uses btntext and ids must be unique.
    // Find the label with label[for="..."] instead
    l.classList.add("btn", btnstyle, "m-1");
    l.htmlFor = id;
    l.textContent = btntext.toUpperCase();

    if (groupname == "actiontype") {
        input.onclick = function () {
            // The player as they are now, not as they were when the button was made
            humanSelectedAction(btntext, player == null ? undefined : getPlayer(player.number));

            // Reset checked on all action type buttons
            document.querySelectorAll('input[name=actiontype]').forEach(input => { input.checked = false });
        };
    }

    group.appendChild(input);
    group.appendChild(l);

    return input;
}

function createClaimButton(btntext, group, groupname, id = btntext) {
    let input = document.createElement("button");
    input.type = "button";
    // Light so it shows on any player colour. claimbutton styles the toggled on (active) state
    input.classList.add("btn", "btn-light", "claimbutton", "m-1");
    input.name = groupname;
    input.id = id;
    input.innerHTML = btntext;
    input.setAttribute("data-bs-toggle", "button");

    group.appendChild(input);

    return input;
}

// The ways to play a card, each with an icon and what it gives (the user)
const actionButtonIcons = { LEAD: "bi-play-fill", DECLARE: "bi-flag-fill", SURPASS: "bi-lightning-charge-fill", COPY: "bi-files", PIVOT: "bi-arrow-repeat", EVENT: "bi-stars", CLAIM: "bi-hand-index-thumb-fill" };

function getActionButtonHint(action, card) {
    const pips = card != null ? Math.max(Number(card.pips) || 0, 1) : null;
    const actions = count => count + " action" + (count == 1 ? "" : "s");
    switch (action) {
        case "LEAD": return pips != null ? actions(pips) : "its actions";
        case "DECLARE": return "Lead + ambition";
        // Not the initiative when a higher card was played first, or it's been seized (#300)
        case "SURPASS": return (pips != null ? actions(pips) : "its actions") + (card == null || (isHighestPlayed(card) && !hasInitiativeBeenClaimedThisTurn) ? ", initiative" : "");
        case "COPY": return "1 action, face down";
        case "PIVOT": return "1 own action";
        case "EVENT": return "like the lead card";
        default: return "";
    }
}

function showActionButtonLabel(input, action, card = null) {
    // The label of a way to play: icon, word, and what it gives
    const label = input == null ? null : input.nextElementSibling;
    if (label == null || label.tagName != "LABEL") { return; }
    label.classList.remove("m-1");
    label.classList.add("actionchoice");
    label.innerHTML = "<i class=\"bi " + (actionButtonIcons[action] || "bi-circle") + "\"></i><b>" + action + "</b><small>" + getActionButtonHint(action, card) + "</small>";
}

function showClaimButtonLabel(button, word, hint = null) {
    if (button == null) { return; }
    button.classList.remove("m-1");
    button.classList.add("claimbar");
    button.innerHTML = "<i class=\"bi " + actionButtonIcons.CLAIM + "\"></i> <b>" + word + "</b> <small>" + (hint || "seize the initiative with a 2nd card face down") + "</small>";
}

function getActionButtonElements(action, player = players[0]) {
    // The action's input (or CLAIM button) and the label that displays it, for this human player
    const id = getActionId(player, action);
    return document.querySelectorAll('#' + id + ', label[for="' + id + '"]');
}

function showHideActionButtons(isleading, card, player = players[0]) {
    // What each gives with this card
    ["LEAD", "DECLARE", "SURPASS", "COPY", "PIVOT", "EVENT"].forEach(action => {
        const input = document.getElementById(getActionId(player, action));
        if (input != null) { showActionButtonLabel(input, action, card); }
    });
    // A Faithful card: its side first (the user's mock-ups A and B, 2026-12-04)
    const side = showFaithSide(player, card, isleading);
    // A campaign's Event cards have a button of their own (campaignhooks.js)
    if (runCampaignHook("actionButtons", isleading, card, player) === true) { return; }
    if (isleading) {
        showHideElement(getActionButtonElements('LEAD', player), true);
        // Pluralistic Faith: leading a Faithful card may declare any ambition, even with a 1
        // In a campaign, the Doctrine can rule out the card's own ambition (campaign/doctrine.js)
        // A card that can declare any ambition: blocked when every one left is (Repressed Faith with no Ideals)
        const blockedFor = ambition => runCampaignHook("declareBlocked", player, card, ambition) != null;
        const blocked = card.ambition != "any" ? blockedFor(card.ambition) : ambitions.filter(ambition => !declaredAmbitions.includes(ambition)).every(blockedFor);
        showHideElement(getActionButtonElements('DECLARE', player), ((card.number != 1 || side != null) && declaredAmbitions.length < 3 && !blocked) ? true : false);
        showHideElement(getActionButtonElements('SURPASS', player), false);
        showHideElement(getActionButtonElements('COPY', player), false);
        showHideElement(getActionButtonElements('PIVOT', player), false);
        showHideElement(getActionButtonElements('CLAIM', player), false);
        const leadHint = document.getElementById(getActionId(player, "claimhint"));
        if (leadHint != null) { leadHint.classList.add("d-none"); }
        return;
    }

    const aiPlayedLeadCard = playedCardList[0];

    // Hide the CLAIM button by default
    showHideElement(getActionButtonElements('CLAIM', player), false);

    // Only show the claim button if the initiative hasn't been seized this round, the player doesn't
    // have it, and they have a second card to play face down: two or more cards (rulebook p.10)
    const canClaim = hasInitiativeBeenClaimedThisTurn == false && !player.hasInitiative && getUnplayedCards(player.cards).length >= 2;
    if (canClaim) { showHideElement(getActionButtonElements('CLAIM', player), true); }
    // Its explanation shows only once Claim is pressed (panel.js)
    const claimHint = document.getElementById(getActionId(player, "claimhint"));
    const claimOn = document.getElementById(getActionId(player, "CLAIM"));
    if (claimHint != null) { claimHint.classList.toggle("d-none", !(canClaim && claimOn != null && claimOn.classList.contains("active"))); }
    //(getUnplayedCards(players[0].cards).length < 2) ? showHideElement(getActionButtonElements('CLAIM', player), false) : showHideElement(getActionButtonElements('CLAIM', player), true)

    // Not leading so cannot Lead or Declare
    showHideElement(getActionButtonElements('LEAD', player), false);
    showHideElement(getActionButtonElements('DECLARE', player), false);

    // Following a Faithful lead with a Faithful card, the side decides: the same side is the lead's
    // suit, the other a Pivot
    const sameSuit = side != null && isFaithfulCard(aiPlayedLeadCard) ? side == aiPlayedLeadCard.side : card.name == aiPlayedLeadCard.name;
    if (sameSuit) {
        if (card.number > getCardValue(aiPlayedLeadCard)) {
            // Played the same suit and the number is higher so can Surpass.
            // Any card can be played face down to Copy
            showHideElement(getActionButtonElements('SURPASS', player), true);
            showHideElement(getActionButtonElements('COPY', player), true);
            showHideElement(getActionButtonElements('PIVOT', player), false);
        } else {
            // card is the same suit but not higher so can only COPY
            showHideElement(getActionButtonElements('SURPASS', player), false);
            showHideElement(getActionButtonElements('COPY', player), true);
            showHideElement(getActionButtonElements('PIVOT', player), false);
        }
    } else {
        // played a different suit so can Copy or Pivot
        showHideElement(getActionButtonElements('SURPASS', player), false);
        showHideElement(getActionButtonElements('COPY', player), true);
        showHideElement(getActionButtonElements('PIVOT', player), true);
    }
    // In a campaign, a Fate can seize another way (campaignhooks.js)
    runCampaignHook("afterActionButtons", card, player);
}

// A Faithful card's side, by player number, while their card is picked
const humanFaithSides = {};

function showFaithSide(player, card, isleading) {
    // Zeal or Wisdom above the ways to play, for a Faithful card (cards.js); hidden for any other.
    // Returns the side, or null. Following a Faithful lead it starts on the lead's side
    const wrap = document.getElementById(getActionId(player, "actionbuttons"));
    if (wrap == null) { return null; }
    let box = wrap.querySelector(".faithsidebox");
    if (!isFaithfulCard(card)) { if (box != null) { box.remove(); } return null; }
    const lead = isleading ? null : playedCardList[0];
    const faithfulLead = isFaithfulCard(lead) && lead.side != null;
    // In a campaign's Acts II and III, the Doctrine locks the side (campaign/doctrine.js, mock-up D2)
    const doctrine = runCampaignHook("faithfulRules", player, card, isleading);
    if (doctrine != null) { humanFaithSides[player.number] = doctrine.side; }
    if (humanFaithSides[player.number] == null) { humanFaithSides[player.number] = faithfulLead ? lead.side : "zeal"; }
    const side = humanFaithSides[player.number];
    const locked = which => doctrine != null && which != doctrine.side;
    const sub = which => locked(which) ? "Locked by the Doctrine" : faithfulLead ? (which == lead.side ? "Surpass or Copy" : "Pivot or Copy") : faithfulSides[which].split(",").map(capitalise).join(" &middot; ");
    const button = which => "<button type=\"button\" class=\"btn " + which + (side == which ? " on" : "") + (locked(which) ? " locked" : "") + "\" id=\"" + getActionId(player, "faith" + which) + "\" aria-pressed=\"" + (side == which) + "\""
        + (locked(which) ? " disabled" : "") + " onclick=\"chooseHumanFaithSide(" + player.number + ", '" + which + "')\"><b>" + which.toUpperCase() + "</b><small>" + sub(which) + "</small></button>";
    const followNote = faithfulLead ? "To Surpass a Faithful card, play yours on the <b>same side</b>." + (doctrine != null ? "" : " The other side is a Pivot (1 action).") + (card.number == 7 ? " Surpassing with a Faithful 7 doesn't seize the initiative." : "")
        : (doctrine != null ? "It's a Pivot here (1 action)." : "Either side is a Pivot here (1 action).");
    const note = doctrine != null ? doctrine.note + (isleading ? "" : " " + followNote)
        : isleading ? "Pluralistic Faith: leading a Faithful card, you may declare <b>any</b> ambition." : followNote;
    if (box == null) { box = document.createElement("div"); box.className = "faithsidebox"; wrap.prepend(box); }
    box.innerHTML = "<div class=\"faithside\">" + button("zeal") + button("wisdom") + "</div><div class=\"faithnote\">" + note + "</div>";
    // What Declare and Surpass give with it
    const declare = document.querySelector("label[for=\"" + getActionId(player, "DECLARE") + "\"] small");
    if (declare != null) { declare.textContent = doctrine != null && doctrine.declare != null ? doctrine.declare : "Lead + any ambition"; }
    const surpass = document.querySelector("label[for=\"" + getActionId(player, "SURPASS") + "\"] small");
    if (surpass != null && card.number == 7) { surpass.textContent = card.pips + " actions, no seize (a 7)"; }
    return side;
}

function chooseHumanFaithSide(playerNumber, side) {
    const player = getPlayer(playerNumber);
    // The Doctrine's side can't be changed (campaign/doctrine.js)
    const doctrine = runCampaignHook("faithfulRules", player, null, false);
    if (doctrine != null && side != doctrine.side) { return; }
    humanFaithSides[playerNumber] = side;
    const picked = document.querySelector("input.p" + playerNumber + ":checked");
    const card = picked != null ? getCardByNameAndNumber(player.cards, picked.id, false) : null;
    if (card != null) { showHideActionButtons(isLeadingThisTurn(), card, player); }
}

function humanSelectedAction(cardAction, player = players[0]) {

    // Save the game first so the card can be undone
    saveUndoPoint(player.number);

    const btnSelected = document.querySelector('input.p' + player.number + ':checked');

    const playedCard = getCardByNameAndNumber(player.cards, btnSelected.id, false);
    enableDisableButton(getCardFullName(playedCard), true);
    // The side chosen for a Faithful card (showFaithSide)
    if (isFaithfulCard(playedCard)) { setFaithfulSide(playedCard, humanFaithSides[player.number] || "zeal"); delete humanFaithSides[player.number]; }
    const sideBox = document.querySelector("#" + getActionId(player, "actionbuttons") + " .faithsidebox");
    if (sideBox != null) { sideBox.remove(); }

    if (isLeadingThisTurn()) {
        playCard(player, playedCard, "ANY", cardAction, false);
        showHideElement(document.querySelectorAll("#" + getActionId(player, "actionbuttons")), false);

    } else {

        player.hasPlayedACardThisTurn = true;
        addPlayedCardToList(playedCard, "ANY", cardAction, false, player);
        // Your panel sections open once you've played, with the "Turn" setting (#152)
        refreshPanelSections(player);

        const aiPlayedLeadCard = playedCardList[0];

        const hasPlayerClaimed = document.getElementById(getActionId(player, "CLAIM")).className.includes("active") ? true : false;

        // In a campaign, the Partisan seizes by Provoking Outrage, then carries on itself (campaignhooks.js)
        if (hasPlayerClaimed && runCampaignHook("seizeByOutrage", player) === true) {
            SaveAllSettings();
            return;
        }
        if (hasPlayerClaimed) {
            hasInitiativeBeenClaimedThisTurn = true;
            changeInitiative(player);

            showCardModal(player, player.cards, "CLAIM");

        } else if (cardAction == "SURPASS" && isPlayedCardSameSuitAndHigher(playedCard, aiPlayedLeadCard)) {
            // Only a face up SURPASS can take the initiative. A higher card
            // played face down as a COPY doesn't count
            checkInitiative(player, playedCard, false);
        }

        // Stay with the human while their actions are carried out. Done moves on
        finishPlay(player);
    }

    SaveAllSettings();
}

// The card window (#280): the card tapped, and whether it may close without one (a Claim)
let cardPick = null;

function showCardModal(player, cards, action, label = "", note = "") {
    // The user's mock-up B (#280): the cards as the hand's tiles; tap one, then the button names it.
    // A Claim shows the whole hand with the card already played greyed, and can't be closed without
    // a second card: Undo takes back the card and the Claim. A Draw can be cancelled
    const claim = action == "CLAIM";
    const element = document.getElementById("cardsModal");
    const modal = bootstrap.Modal.getOrCreateInstance(element);
    if (element.dataset.pickReady == null) {
        element.dataset.pickReady = "1";
        element.addEventListener("hide.bs.modal", event => { if (cardPick != null && cardPick.locked && !cardPick.done) { event.preventDefault(); } });
    }
    cardPick = { card: null, locked: claim, done: false };

    const header = element.querySelector(".modal-header");
    header.classList.remove("playerbanner1", "playerbanner2", "playerbanner3", "playerbanner4");
    header.classList.add("playerbanner" + getPlayerColour(player));
    document.getElementById("cardsModalTitle").innerHTML = "<i class=\"bi " + (claim ? actionButtonIcons.CLAIM : "bi-plus-square") + "\"></i> Player " + player.number + (claim ? " claims the initiative" : " draws a card");

    // A Claim: the card already played, as the turn window shows it
    const played = document.getElementById("cardsModalPlayed");
    const main = claim ? playedCardList.find(card => card.playedByPlayerNumber == player.number && card.cardAction != "CLAIM") : null;
    played.classList.toggle("d-none", main == null);
    played.innerHTML = main == null ? "" : "<div class=\"turnlabel\">Card played</div><div class=\"playrow\"><span class=\"playverb\">" + (playVerbs[main.cardAction] || String(main.cardAction).toUpperCase()) + "</span>" + getPlayCardChip(main) + "</div>";

    document.getElementById("cardsModalLabel").innerHTML = claim ? "Second card, face down" : label;
    document.getElementById("cardsModalPrompt").innerHTML = claim ? "You take the initiative. This card gives <b>no actions</b>." : tagPlayerNames(note);

    const confirm = document.getElementById("cardsModalConfirm");
    const showConfirm = () => {
        const card = cardPick.card;
        confirm.disabled = card == null;
        confirm.innerHTML = card == null ? "Pick a card" : "<i class=\"bi " + (claim ? actionButtonIcons.CLAIM : "bi-plus-square") + "\"></i> " + (claim ? "Claim with " : "Draw ") + card.name + " " + card.number;
    };

    // In order, as in the hand: by suit, then number
    const unplayed = claim ? getUnplayedCards(player.cards) : cards;
    const list = document.getElementById("cardsModalList");
    list.replaceChildren();
    [...cards].sort((a, b) => String(a.name).localeCompare(String(b.name)) || a.number - b.number).forEach((card, index) => {
        const input = document.createElement("input");
        input.type = "radio";
        input.className = "btn-check";
        input.name = "cardpick";
        input.id = "cardpick" + index;
        input.autocomplete = "off";
        input.disabled = !unplayed.includes(card);
        input.onchange = () => { cardPick.card = card; showConfirm(); };
        const tile = document.createElement("label");
        tile.className = "btn";
        tile.htmlFor = input.id;
        showHandCardTile(card, tile);
        if (input.disabled) { tile.querySelector(".handamb").outerHTML = "<span class=\"handamb\">PLAYED</span>"; }
        if (claim) { tile.insertAdjacentHTML("beforeend", "<i class=\"bi bi-eye-slash-fill cardpickdown\"></i>"); }
        list.append(input, tile);
    });
    // Only one to draw (the bottom of the discard pile): picked already
    if (!claim && cards.length == 1) { list.querySelector("input").checked = true; cardPick.card = cards[0]; }
    showConfirm();

    confirm.onclick = () => {
        const card = cardPick.card;
        if (card == null) { return; }
        cardPick.done = true;
        modal.hide();
        if (claim) {
            addPlayedCardToList(card, "ANY", "CLAIM", false, player);
            createCardButtonsForHumanPlayer();
            // Update what Done shows the human played
            finishPlay(player);
        } else {
            // The card shown, played or not: the bottom of the discard pile can be a card nobody
            // was dealt (#117)
            drawCardIntoHand(player, card);
        }
    };

    // A Claim's Undo takes back the card played and the Claim (undo.js); a Draw just closes
    const cancel = document.getElementById("cardsModalCancel");
    cancel.classList.toggle("d-none", claim && getUndoPoint() == null);
    cancel.innerHTML = claim ? "<i class=\"bi bi-arrow-counterclockwise\"></i> Undo" : "Cancel";
    cancel.onclick = () => { if (claim) { undoLastCard(); } else { modal.hide(); } };

    modal.show();
}

function createCardButtonsForHumanPlayer() {
    // Every human player's hand, then whether each is covered (#67)
    players.filter(player => player.isHuman).forEach(createCardButtonsFor);
    updateHandCovers();
}

function showHandCardTile(card, label) {
    // A card in hand as a square tile in its suit's colour (the user): its number and the actions it
    // gives when it leads (stars), its suit, and the ambition it can declare. Events are black
    if (label == null || label.tagName != "LABEL") { return; }
    const event = typeof isEventCard == "function" && isEventCard(card);
    const pips = event ? 0 : Math.max(Number(card.pips) || 0, 0);
    const ambition = String(card.ambition || "").toLowerCase();
    const declares = event || ambition == "" || ambition == "null" ? "<span class=\"handamb handnone\">NO AMBITION</span>"
        : ambition == "any" || ambition == "anything" ? "<span class=\"handamb\"><i class=\"bi bi-asterisk\"></i> ANY</span>"
        : "<span class=\"handamb\">" + getGameIcon(ambition) + " " + ambition.toUpperCase() + "</span>";
    label.classList.remove("btn-dark");
    label.classList.add("handcard");
    // A Faithful card: Zeal red over Wisdom blue, as on the card
    label.classList.toggle("faithful", isFaithfulCard(card));
    label.style.setProperty("--suit", event ? "#111" : (suitColours[card.name] || "#3d4451"));
    label.setAttribute("aria-label", card.name + " " + card.number);
    label.innerHTML = "<span class=\"handtop\"><span class=\"handnum\">" + card.number + "</span>" + (pips > 0 ? "<span class=\"handstars\">" + "&#9733;".repeat(pips) + "</span>" : "") + "</span>"
        + "<span class=\"handsuit\">" + String(card.name).toUpperCase() + "</span>" + declares;
}

function createCardButtonsFor(player) {
    const playerhandDiv = document.getElementById("playerhand" + player.number);
    if (playerhandDiv == null) { return; }
    disposeTooltips(playerhandDiv);
    playerhandDiv.replaceChildren();

    // In order: by suit, then number (the user)
    [...player.cards].sort((a, b) => String(a.name).localeCompare(String(b.name)) || a.number - b.number).forEach(card => {

        let btn = createRadioButtons(getCardFullName(card), playerhandDiv, "cards" + (player.number == 1 ? "" : player.number), "btn-dark");

        btn.classList.add("p" + player.number);
        btn.value = card.number;
        showHandCardTile(card, btn.nextElementSibling);

        // Add tooltip which displays the number of pips and ambition
        createTooltip('label[for="' + btn.id + '"]',getNumberOfPips(card, "LEAD") + "<br>" + card.ambition.toUpperCase() + "<br>" + getActionsOnCard(card));

        // Cards can only be played on the human's turn, before they've played this turn
        const canPlayNow = currentPlayer != null && currentPlayer.number == player.number && awaitingDone != player.number;
        if (card.played || !canPlayNow) { btn.disabled = true; }

        btn.onclick = function () {
            const actionButtons = getActionId(player, "actionbuttons");
            showHideElement(document.querySelectorAll("#" + actionButtons), true);

            // On a small screen the actions can be off screen, so bring them into view
            document.getElementById(actionButtons).scrollIntoView({ block: "nearest", behavior: "smooth" });
            document.getElementById(getActionId(player, "CLAIM")).classList.remove("active");
            // A Faithful card's side is chosen again for each card picked
            delete humanFaithSides[player.number];
            if (isLeadingThisTurn()) {
                showHideActionButtons(true, getCardByNameAndNumber(player.cards, this.id, false), player);
            } else {
                const playedCard = getCardByNameAndNumber(player.cards, btn.id, false);
                showHideActionButtons(false, playedCard, player);
            }
        };

    });
}
