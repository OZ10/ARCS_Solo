// Cards: the Card class, the action card deck and helpers for finding and describing cards.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

class Card {
    constructor(name, number, pips, played, ambition, actions) {
        this.name = name;
        this.number = number;
        this.pips = pips;
        this.played = played;
        this.ambition = ambition;
        this.actions = actions;
    }

    cardAction = '';
    playedAction = '';
    playedByPlayerNumber = 0;
    declared = false;
}

function getCardFullName(card) {
    return card.name + card.number;
}

function getCardValue(card) {
    // A card used to declare an ambition counts as 0 for surpassing and
    // initiative, but keeps its printed number so it can still be found by name
    return card.declared ? 0 : card.number;
}

const actioncards = [
    //new Card("Construction", 1, 4, false, "null", "build,repair"),
    new Card("Construction", 2, 4, false, "tycoon", "build,repair"),
    new Card("Construction", 3, 3, false, "tyrant", "build,repair"),
    new Card("Construction", 4, 3, false, "warlord", "build,repair"),
    new Card("Construction", 5, 2, false, "keeper", "build,repair"),
    new Card("Construction", 6, 2, false, "empath", "build,repair"),
    //new Card("Construction", 7, 1, false, "anything", "build,repair"),
    //new Card("Aggression", 1, 3, false, "null", "move,secure,battle"),
    new Card("Aggression", 2, 3, false, "tycoon", "move,secure,battle"),
    new Card("Aggression", 3, 2, false, "tyrant", "move,secure,battle"),
    new Card("Aggression", 4, 2, false, "warlord", "move,secure,battle"),
    new Card("Aggression", 5, 2, false, "keeper", "move,secure,battle"),
    new Card("Aggression", 6, 2, false, "empath", "move,secure,battle"),
    //new Card("Aggression", 7, 1, false, "anything", "move,secure,battle"),
    //new Card("Administration", 1, 4, false, "null", "influence,tax,repair"),
    new Card("Administration", 2, 4, false, "tycoon", "influence,tax,repair"),
    new Card("Administration", 3, 3, false, "tyrant", "influence,tax,repair"),
    new Card("Administration", 4, 3, false, "warlord", "influence,tax,repair"),
    new Card("Administration", 5, 3, false, "keeper", "influence,tax,repair"),
    new Card("Administration", 6, 2, false, "empath", "influence,tax,repair"),
    //new Card("Administration", 7, 1, false, "anything", "influence,tax,repair"),
    //new Card("Mobilisation", 1, 4, false, "null", "move,influence"),
    new Card("Mobilisation", 2, 4, false, "tycoon", "move,influence"),
    new Card("Mobilisation", 3, 3, false, "tyrant", "move,influence"),
    new Card("Mobilisation", 4, 3, false, "warlord", "move,influence"),
    new Card("Mobilisation", 5, 2, false, "keeper", "move,influence"),
    new Card("Mobilisation", 6, 2, false, "empath", "move,influence"),
    //new Card("Mobilisation", 7, 1, false, "anything", "move,influence"),
];

function removePlayedCard(cards, cardFullName) {
    const index = cards.findIndex(card => getCardFullName(card) == cardFullName && card.played);
    if (index >= 0) { cards.splice(index, 1); }
}

function isPlayedCardSameSuitAndHigher(playedCard, aiPlayedLeadCard) {
    return (getCardSuit(aiPlayedLeadCard) == getCardSuit(playedCard) && getCardValue(aiPlayedLeadCard) < playedCard.number) ? true : false;
}

// Faithful action cards (a campaign's Believer, the cards F8 04-12 and Faithful Cards, F8 13): a suit
// of its own, played on its Zeal or Wisdom side. To Surpass one, play on the same side; the other side
// is a Pivot. Surpassing with a Faithful 7 doesn't seize the initiative. Leading one may declare any
// ambition (Pluralistic Faith, F8 14). The pips by number, from the cards
const faithfulName = "Faithful";
const faithfulPips = [0, 4, 4, 3, 3, 3, 2, 2, 1, 1];
const faithfulSides = { zeal: "move,influence,battle,tax", wisdom: "build,repair,secure" };

function isFaithfulCard(card) {
    return card != null && card.name == faithfulName;
}

function makeFaithfulCard(number) {
    // In hand it can do either side's actions; its side is chosen when it's played
    return new Card(faithfulName, number, faithfulPips[number], false, "any", faithfulSides.zeal + "," + faithfulSides.wisdom);
}

function resetFaithfulCard(card) {
    // Back in a hand: no side, and its printed pips (Faithful Disciples' extra one gone)
    if (!isFaithfulCard(card)) { return; }
    card.side = null;
    card.disciples = false;
    card.pips = faithfulPips[card.number];
    card.actions = faithfulSides.zeal + "," + faithfulSides.wisdom;
}

function getCardSuit(card) {
    // A Faithful card's side is its suit
    return isFaithfulCard(card) && card.side != null ? faithfulName + " " + card.side : card.name;
}

function getOtherFaithfulSide(side) {
    return side == "zeal" ? "wisdom" : "zeal";
}

function getFaithfulSideFor(action) {
    return faithfulSides.zeal.split(",").includes(action) ? "zeal" : faithfulSides.wisdom.split(",").includes(action) ? "wisdom" : null;
}

function setFaithfulSide(card, side) {
    card.side = side;
    card.actions = faithfulSides[side];
}

function chooseFaithfulSide(card, actionToPlay, cardAction, player) {
    // When it's played (addPlayedCardToList): a side a human player chose stays. Following a Faithful
    // lead, a Surpass or Copy is on the lead's side and a Pivot on the other. Otherwise the side with
    // the action it played the card for, or a bot's most useful side
    if (!isFaithfulCard(card) || card.side != null) { return; }
    // In a campaign's Acts II and III, always on the Doctrine's side (campaign/doctrine.js)
    const doctrine = runCampaignHook("faithfulRules", player, card, false);
    if (doctrine != null) { setFaithfulSide(card, doctrine.side); return; }
    const lead = playedCardList[0];
    const action = String(actionToPlay || "").toLowerCase();
    if (isFaithfulCard(lead) && lead !== card && lead.side != null) {
        setFaithfulSide(card, cardAction == "PIVOT" ? getOtherFaithfulSide(lead.side) : lead.side);
        return;
    }
    const wanted = getFaithfulSideFor(action);
    if (wanted != null) { setFaithfulSide(card, wanted); return; }
    if (player != null && !player.isHuman && typeof getUsefulActionCount == "function") {
        const uses = {};
        const use = side => getUsefulActionCount(player, { pips: card.pips, actions: faithfulSides[side] }, uses);
        setFaithfulSide(card, use("wisdom") > use("zeal") ? "wisdom" : "zeal");
        return;
    }
    setFaithfulSide(card, "zeal");
}

function getActionsOnCard(card) {
    let actions;
    const cardActions = card.actions.split(",");
    cardActions.forEach(action => {
        if (actions == null) {
            actions = "<b>" + action + "</b>";
        } else {
            actions += " OR " + "<b>" + action + "</b>";
        }
    })

    return actions;
}

function getCardByNameAndNumber(hand, cardfullname, played) {
    let returnCard;
    hand.forEach(card => {
        if (getCardFullName(card) == cardfullname && card.played == played) {
            returnCard = card;
        }
    })

    return returnCard;
}

function getHighestCard(cards) {
    let highestCard;
    if (cards.length > 0) {
        cards.forEach(card => {
            if (highestCard == null) {
                highestCard = card;
            } else {
                if (highestCard.number < card.number) {
                    highestCard = card;
                }
            }
        })
    }

    return highestCard;
}

function getLowestCardtoPlay(cards) {
    // Find the lowest number card to play
    let lowestCard;
    cards.forEach(card => {
        if (lowestCard == null) {
            lowestCard = card;
        } else {
            if (lowestCard.number > card.number) {
                lowestCard = card;
            }
        }
    })

    return lowestCard;
}

function getNumberOfPips(card, action) {
    let pips = "  &#9733;";

    // Only add extra pips if the action is...
    if (action == "SURPASS" | action == "LEAD" | action == "DECLARE" | action == "PLAYER") {
        for (let index = 0; index < card.pips - 1; index++) {
            pips += "&#9733;";
        }
    }
    return pips;
}

function getUnplayedCards(cards) {
    let unplayedCards = [];
    cards.forEach(card => {
        if (card.played == false) {
            unplayedCards.push(card);
        }
    });

    return unplayedCards;
}

function getCardsWithAction(cards, action) {
    let cardsWithAction = [];
    cards.forEach(card => {
        if (card.actions.includes(action)) {
            cardsWithAction.push(card);
        }
    });

    return cardsWithAction;
}

function getCardsWithAmbition(cards, ambition) {
    let cardsWithAmbition = [];
    cards.forEach(card => {
        if (card.ambition == ambition) {
            cardsWithAmbition.push(card);
        }
    });

    return cardsWithAmbition;
}
