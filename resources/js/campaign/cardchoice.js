// Blighted Reach campaign (#299): which card a bot plays when it isn't chasing an ambition. It tries out
// each way to play each card it holds, and plays the one whose actions do most for it: its Fate's plan
// this Act, its ambitions and what the board lets it do (turnplan.js getActionPlanScore). Before, it
// followed with its lowest card and led for an ambition, whatever its Fate needed. Only its own hand, the
// lead card and the board (#288).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const cardChoiceWeights = {
    leastAction: 0.25,      // an action with a use, however small
    laterMove: 1.5,         // a second Move and on: only the first is for what it wants most
    initiative: 3,          // surpassing to declare an ambition it's likely to win, or to take the lead off the leader
    partisan: 2,            // the Partisan counts the cards it plays with the initiative
    faithfulDeclare: 1.5,   // the Believer, Acts II and III: a Faithful card it can declare with (doctrine.js)
    partisanLastTurn: 3,    // and in Act III holds it at the end of a chapter
    declareCard: 3,         // a card it's keeping to declare an ambition it's likely to win
    lastBattle: 2,          // a Fate that hunts keeps its only card to Battle with, when it has no Weapon
    number: 0.02            // following, a higher card is worth more kept
};

function canBattleWhereItIs(player) {
    // With no Move first: its campaign target, or a Rival
    const target = player.campaignTarget;
    if (target) { return target.system != null && getShips(target.system, player.number).fresh > 0; }
    return players.some(other => other !== player && canFightNow(player, other));
}

function getPlayValue(player, play) {
    // What this play's actions are worth to it, best first, as its turn plan would choose them
    const kept = { battleTargetNumber: player.battleTargetNumber, attackFleetSize: player.attackFleetSize, attackFleetMove: player.attackFleetMove };
    pretendPlay = { number: player.number, play: play };
    try {
        const actions = String(play.actions).split(",").filter((action, index, all) => turnPlanOrder.includes(action) && all.indexOf(action) == index);
        const uses = {}, scores = {}, limits = {};
        const fightsNow = canBattleWhereItIs(player);
        actions.forEach(action => {
            scores[action] = getActionPlanScore(player, action, "").score;
            limits[action] = action == "battle" ? play.count : action == "move" ? getUsefulMoveCount(player, play.count) : getActionUses(player, action, uses);
        });
        const repeats = actions.includes("battle") && hasRepeatableBattle(player);
        const taken = {};
        let left = play.count, total = 0;
        while (left > 0) {
            // A battle it has to Move to first takes two actions
            const cost = action => action == "battle" && !fightsNow && (taken.battle || 0) == 0 ? 2 : 1;
            const again = action => taken[action] || 0;
            const base = action => again(action) == 0 ? scores[action] : action == "move" ? Math.min(scores.move, cardChoiceWeights.laterMove) : action == "battle" && !repeats ? 0 : scores[action] - again(action) * turnPlanWeights.repeat;
            const worth = action => Math.max(base(action), cardChoiceWeights.leastAction) + (cost(action) == 2 && again("move") == 0 ? Math.max(Math.min(scores.move, scores.battle), 0) : 0);
            const best = actions.filter(action => scores[action] > planImpossible && (taken[action] || 0) < limits[action] && cost(action) <= left && (cost(action) == 1 || actions.includes("move")))
                .sort((a, b) => worth(b) / cost(b) - worth(a) / cost(a))[0];
            if (best == null) { break; }
            total += worth(best);
            const spent = cost(best);
            if (spent == 2) { taken.move = (taken.move || 0) + 1; }
            left -= spent;
            taken[best] = (taken[best] || 0) + 1;
        }
        return total;
    } finally {
        pretendPlay = null;
        Object.assign(player, kept);
    }
}

function getCardSides(card) {
    // The actions it gives played face up: a Faithful card, either side (cards.js)
    return isFaithfulCard(card) && card.side == null ? Object.values(faithfulSides) : [card.actions];
}

registerCampaignHook("leadsForPlan", (player, ambitionCards) => {
    // Leading: its Fate doesn't care for the ambition it would lead for, unless it's likely to win (that comes first)
    if (player.isHuman || ambitionCards.length == 0) { return undefined; }
    return ["low", "never"].includes(getAmbitionStance(player, ambitionCards[0].ambition)) ? true : undefined;
});

registerCampaignHook("planCard", (player, cards) => {
    // The card to lead: the most useful, then the highest
    if (player.isHuman || cards.length == 0) { return undefined; }
    // The Believer: a Faithful card to declare an ambition with (doctrine.js getFaithfulDeclares)
    const faith = card => getFaithfulDeclares(player, card).length > 0 ? cardChoiceWeights.faithfulDeclare : 0;
    const value = new Map(cards.map(card => [card, Math.max(...getCardSides(card).map(actions => getPlayValue(player, { actions: actions, count: card.pips, leading: true }))) + faith(card)]));
    const best = cards.slice().sort((a, b) => value.get(b) - value.get(a) || b.number - a.number)[0];
    return value.get(best) > 0 ? best : undefined;
});

function getFollowPlays(player, cards) {
    // Every way to follow, best first: [{ card, how, value }]. A card it's keeping to declare with only
    // for something worth more
    const lead = playedCardList[0];
    if (lead == null || lead.name == eventCardName || isFaithfulCard(lead) || typeof lead.actions != "string") { return []; }
    const keep = getDeclareKeepCards(player);
    const leader = getLeader(player);
    const denyLeader = leader != null && lead.playedByPlayerNumber == leader.number && !playedCardList.some(card => card.cardAction == "SURPASS");
    const copyValue = getPlayValue(player, { actions: lead.actions, count: 1, leading: false });
    const battleCards = cards.filter(card => card.actions.includes("battle"));
    const lastBattle = battleCards.length == 1 && cards.length > 1 && getBotSpendable(player, "weapons") == 0 && getPrey(player).length > 0 && !canBattleWhereItIs(player) ? battleCards[0] : null;
    const plays = [];
    cards.forEach(card => {
        const cost = card.number * cardChoiceWeights.number + (card === lastBattle ? cardChoiceWeights.lastBattle : 0) + (keep.includes(card) ? cardChoiceWeights.declareCard : 0);
        // Any card can be played face down to Copy
        plays.push({ card: card, how: "COPY", value: copyValue - cost });
        if (card.name != lead.name) {
            plays.push({ card: card, how: "PIVOT", value: Math.max(...getCardSides(card).map(actions => getPlayValue(player, { actions: actions, count: 1, leading: false }))) - cost });
        } else if (getCardValue(lead) < card.number) {
            plays.push({ card: card, how: "SURPASS", value: getPlayValue(player, { actions: card.actions, count: card.pips, leading: false }) - cost
                + (keep.length > 0 || denyLeader ? cardChoiceWeights.initiative : 0) + (hasFate(player, 6) ? cardChoiceWeights.partisan : 0)
                + (hasFate(player, 6) && campaign.act == 3 && isChapterLastTurn(player) ? cardChoiceWeights.partisanLastTurn : 0) });
        }
    });
    return plays.sort((a, b) => b.value - a.value);
}

registerCampaignHook("followForPlan", (player, cards) => {
    if (player.isHuman) { return undefined; }
    const plays = getFollowPlays(player, cards);
    if (plays.length == 0 || plays[0].value <= 0) { return undefined; }
    const best = plays[0];
    if (best.how == "SURPASS") {
        playCard(player, best.card, "ANY", "SURPASS");
        checkInitiative(player, best.card, false);
        return true;
    }
    // Seizing the initiative too, when it wants to: the card it seizes with, then this turn's card. A card
    // of another suit can't be copied with then, so its best Pivot
    const face = plays.find(play => play.how == "PIVOT" || (play.how == "COPY" && play.card.name == playedCardList[0].name));
    if (face != null && claim(player, [face.card], "ANY")) { return true; }
    playCard(player, best.card, "ANY", best.how);
    return true;
});
