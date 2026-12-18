// Blighted Reach campaign (#299): a character for each Fate. steering.js says what a Fate wants; this
// says how a bot goes about it: how bold it is, whom it picks on, how it uses the Court and its deals.
// It only tips close choices: the rules, its Fate's objective and the action priorities (#294) come
// first, and it never stops a bot acting. The same character in every Act its Fate is played.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// fateCharacters[fate number]:
// name     - its character, for the label on the Fate row of its turn window
// text     - what that means, in a sentence, once the row is opened
// risk     - times how much damage to its own ships matters in a battle (lower is braver)
// nerve    - the ships it may be short of and still call it good odds (below 0: it wants that many more)
// steady   - times how loosely it picks its dice and how much its mood swings (lower is more disciplined)
// spare    - times what destroying a building is worth to it while there are ships to hit (lower spares them)
// roams    - it goes out to open space before it guards a city no Rival fleet threatens to take
// spite    - times what stopping a Rival securing a Court card is worth to it
// target(player, rival) - how much more it wants to battle that Rival
// hunts(player, rival)  - why it goes after that Rival from more than one Move away, or null
// huntsFirst - it goes after those Rivals before it builds or taxes
// deal(bot, other)      - { required, reason }: how much less (below 0) or more it asks for in a deal

const fateCharacters = {
    // The Founder: an idealist rebel
    2: { name: "Idealist rebel", text: "bold in battle, goes after Regents outside the Commonwealth once it's an Outlaw, spares buildings and heads for open space.",
        risk: 0.7, nerve: 1, spare: 0.5, roams: true,
        target: (player, rival) => !isRegent(player) && isRegent(rival) && !areFellowMembers(player, rival) ? 1.5 : 0,
        hunts: (player, rival) => !isRegent(player) && isRegent(rival) && !areFellowMembers(player, rival) ? "a Regent" : null,
        deal: (bot, other) => isCommonwealthMember(bot.number) && isCommonwealthMember(other.number)
            ? { required: -0.75, reason: "As the Founder, it's generous to Members of the Commonwealth." } : null },
    // The Advocate: a lobbyist
    4: { name: "Lobbyist", text: "avoids even fights, blocks Rivals in the Court, and goes after Guild cards it can raid.",
        risk: 1.4, nerve: -1, spite: 2,
        target: (player, rival) => canRaidSomewhere(player, rival) ? Math.min(getStealableGuildCount(rival) * 0.75, 2) : 0 },
    // The Admiral: a career officer. Outlaws first is already in empire.js (battleTargetBonus)
    7: { name: "Career officer", text: "bold in battle but disciplined, and hunts Outlaws before it builds or taxes.",
        risk: 0.7, nerve: 1, steady: 0.5, huntsFirst: true,
        hunts: (player, rival) => isRegent(player) && !isRegent(rival) ? "an Outlaw" : null },
    // The Pirate: an opportunist. The richest Rival it can raid, and the least guarded
    12: { name: "Opportunist", text: "gathers a fleet, then travels to rob whoever has the most to steal and the fewest ships guarding it, before it builds or taxes, spares buildings to raid them again, and drives a hard bargain.",
        spare: 0.5, roams: true,
        huntsFirst: player => wantsLoot(player),
        hunts: (player, rival) => wantsLoot(player) && getLootWorth(player, rival) > 0 ? "with " + getStealableCount(rival) + " resource" + (getStealableCount(rival) == 1 ? "" : "s") + " to steal for its Hoard" : null,
        target: (player, rival) => {
            const held = getStealableCount(rival);
            // While it fills its Hoard, the loot decides: one with nothing to take hardly counts
            if (wantsLoot(player)) { return canRaidSomewhere(player, rival) ? getLootWorth(player, rival) * 3 - (held == 0 ? 3 : 0) : -3; }
            if (held == 0 || !canRaidSomewhere(player, rival)) { return 0; }
            const others = players.filter(other => other !== player && other !== rival);
            return (others.every(other => held >= getStealableCount(other)) ? 1 : 0) + (others.every(other => getLightestGuard(player, rival) <= getLightestGuard(player, other)) ? 0.75 : 0);
        },
        deal: () => ({ required: 0.5, reason: "As the Pirate, it drives a hard bargain." }) },
    // The Peacekeeper: a referee. It never battles, so its character is in the Court and the Summits.
    // Blocking already counts more against the leader (market.js getInfluenceBlockValue)
    15: { name: "Stern referee", text: "blocks Rivals in the Court, the Power leader most of all, and deals fairly with everyone else.",
        spite: 2,
        deal: (bot, other) => getLeader(bot) === other ? { required: 0.75, reason: "As the Peacekeeper, it asks more of the Power leader." } : { required: -0.25, reason: "As the Peacekeeper, it deals fairly." } }
};

function areFellowMembers(player, rival) {
    // Both in the Commonwealth: each Member counts for the Founder's objective
    return isCommonwealthMember(player.number) && isCommonwealthMember(rival.number);
}

function getStealableCount(player) {
    return preludeResources.reduce((total, resource) => total + (player[resource + "Value"] || 0), 0);
}

function getLightestGuard(player, rival) {
    // The fewest ships that Rival has in a system where it could raid them
    return Math.min(...getSystemIds().filter(id => (hasShipsOrBuildings(id, rival.number) || hasFlagshipAt(id, rival.number)) && canRaidIn(id, rival, player))
        .map(id => getShips(id, rival.number).fresh + getShips(id, rival.number).damaged));
}

// A bold bot only takes on a bigger fleet with at least this many ships of its own
const nerveShips = 3;

// Hard always takes the best move it can work out: its character counts for half, and never for the odds
const hardCharacter = 0.5;

function getCharacter(player) {
    // Its Fate's character, or null: none for a human player, outside a campaign or not written yet
    if (campaign == null || !campaignMode || player == null || player.isHuman) { return null; }
    const state = getCampaignPlayer(player);
    return state == null ? null : fateCharacters[state.fate] || null;
}

function getCharacterStrength() {
    return getDifficulty().smart == "only" ? hardCharacter : 1;
}

function scaleCharacter(times) {
    // A "times" setting at this difficulty: 1 when it has none
    return times == null ? 1 : 1 + (times - 1) * getCharacterStrength();
}

function getStealableGuildCount(rival) {
    return preludeResources.reduce((total, resource) => total + getStealableIconCount(rival, resource), 0);
}

function getCharacterHtml(player) {
    // Its character in a sentence, for the Fate section of its turn window. "" with none
    const character = getCharacter(player);
    return character == null ? "" : "<div class=\"empirenote\"><b>" + character.name + ":</b> " + character.text + "</div>";
}

function getCharacterTargetBonus(player, rival) {
    // Who it picks on (empire.js battleTargetBonus)
    const character = getCharacter(player);
    return character == null || character.target == null ? 0 : character.target(player, rival) * getCharacterStrength();
}

registerCampaignHook("hunts", (player, rival) => {
    // Why it goes after this Rival from further away (boardbot.js getHuntedRivals)
    const character = getCharacter(player);
    return (character != null && character.hunts != null && character.hunts(player, rival)) || undefined;
});

registerCampaignHook("huntsFirst", player => {
    const first = (getCharacter(player) || {}).huntsFirst;
    return first === true || (typeof first == "function" && first(player)) ? true : undefined;
});

// The Pirate's loot. Act II: every resource on its Hoard counts each chapter, and 2 more for each type it
// has more of than every Rival. Act III: its grand ambitions need 2 on the Hoard
function wantsLoot(player) {
    return hasHoard(player) && (campaign.act == 2 || (campaign.act == 3 && getHoardCount(player) < 2));
}

function getLootWorth(player, rival) {
    // What robbing this Rival is worth to its Hoard, 0 to 2: how much they have, and the types that would put it ahead
    if (rival == null || typeof rival.number != "number" || getStealableCount(rival) == 0 || !hasHoard(player)) { return 0; }
    // Sworn Guardians: nothing else can be stolen until that card has been
    if ((rival.guildCards || []).includes(22)) { return 0; }
    const leads = getHoardLeads(player);
    const ahead = preludeResources.filter(resource => rival[resource + "Value"] > 0 && !leads.includes(resource) && getHoardLeads(player, { rival: rival, resource: resource }).includes(resource)).length;
    return Math.min(getStealableCount(rival), 4) * 0.25 + Math.min(ahead, 2) * 0.5;
}

function isLootInReach(player) {
    // A Rival it could rob this turn, or the Free building it's after
    if (player.campaignTarget) { return player.campaignTarget.reason == "hoard"; }
    return wantsLoot(player) && players.some(rival => rival !== player && getLootWorth(player, rival) > 0 && canRaidSomewhere(player, rival));
}

registerCampaignHook("huntWorth", (player, rival) => hasHoard(player) && wantsLoot(player) ? getLootWorth(player, rival) : undefined);

function getCharacterDeal(bot, other) {
    // What it asks for in a Summit deal (negotiation.js getDealReasons), or null
    const character = getCharacter(bot);
    return character == null || character.deal == null ? null : character.deal(bot, other);
}

registerCampaignHook("battlePersonality", (player, personality) => {
    const character = getCharacter(player);
    if (character == null) { return undefined; }
    return { ...personality, riskWeight: personality.riskWeight * scaleCharacter(character.risk), randomness: personality.randomness * scaleCharacter(character.steady),
        moodSwing: personality.moodSwing * scaleCharacter(character.steady), spareBuildings: scaleCharacter(character.spare) };
});

// The dice (ships and its Flagship's) the Pirate gathers before it goes raiding, and the fewest it fights
// fresh ships with: one die rarely rolls the keys (the user, 2026-12-17)
const raidFleetDice = 4, raidFewestDice = 2;

function isLoneCity(odds) {
    // Only cities of theirs there, with no ships or Flagship, and no ambition or Loyal card to destroy them for
    if (odds.system == null || odds.rival == null || typeof odds.rival.number != "number") { return false; }
    const n = odds.rival.number, buildings = getBuildings(odds.system, n), ships = getShips(odds.system, n);
    return buildings.length > 0 && buildings.every(building => building.kind == "city") && ships.fresh + ships.damaged == 0 && !hasFlagshipAt(odds.system, n)
        && !["warlord", "tyrant"].some(ambition => declaredAmbitions.includes(ambition) && isChasingAmbition(odds.player, ambition)) && getLoyalCities(odds.player, odds.rival).length == 0;
}

function wouldRefuseBattle(player, rival, id, mine) {
    // The Battle window would say "Don't attack" here (battle.js): only buildings of theirs, each costing more
    // in Outrage than it gains, and no raid worth it. So a bot plans no Battle there
    if (player == null || player.isHuman || rival == null || typeof rival.number != "number" || id == null || !(mine > 0)) { return false; }
    const n = rival.number, ships = getShips(id, n), imperial = getImperial(id);
    const buildings = getBuildings(id, n);
    if (buildings.length == 0 || ships.fresh + ships.damaged > 0 || isFlagshipTarget(id, rival) || runCampaignHook("tokenTargets", id, rival) === true) { return false; }
    if (isOutlawNumber(player.number) && isRegentNumber(n) && imperial.fresh + imperial.damaged > 0) { return false; }
    // A city is worth what its least welcome type is, on a gate
    const worth = buildings.map(building => ({ hits: building.damaged ? 1 : 2, value: building.kind == "starport" ? getBuildingValue(player, rival, "starport").value
        : Math.min(...getCityTypes(id).map(resource => getBuildingValue(player, rival, resource).value)) }));
    if (worth.some(item => item.value >= 0)) { return false; }
    const wants = canRaidIn(id, rival, player) ? getRaidWants(player, rival) : [];
    if (wants.length == 0) { return true; }
    // The raid it would weigh up, with raid dice alone. A resource's keys are its slot's, which the app doesn't
    // track (the human player enters them in the Battle window): it guesses the average of their open slots
    const open = getOpenSlots(rival).map(slot => slot.keys);
    const guess = open.length > 0 ? Math.ceil(open.reduce((total, keys) => total + keys, 0) / open.length) : 1;
    const rows = wants.flatMap(want => Array.from({ length: want.resource != null ? Math.max(want.held, 1) : 1 }, () => want));
    const going = rows.some(want => want.need > 0) ? rows.filter(want => want.need > 0) : rows.slice(0, 1);
    const items = going.map((want, index) => ({ keys: want.keys || guess, value: defaultBotPersonality.raidWeight * raidNeedFactor[want.need] }));
    const raid = { keys: items.reduce((total, item) => total + item.keys, 0), value: items.reduce((total, item) => total + item.value, 0), items: items, buildingsAreTarget: false };
    const options = getDiceOptions(mine, 0, 0, worth.reduce((total, item) => total + item.hits, 0), defaultBotPersonality, raid, 0, getBuildingScores(worth), { raidOnly: true });
    return Math.max(...options.map(option => option.score)) < 0;
}

// Which system: never one it would refuse to fight in, if there's another (boardbot.js getBattleSystem)
registerCampaignHook("battleSiteBonus", (player, rival, id) => wouldRefuseBattle(player, rival, id, getShips(id, player.number).fresh + getShips(id, player.number).damaged) ? -20 : undefined);

registerCampaignHook("raidFleet", player => !player.isHuman && wantsLoot(player) ? raidFleetDice : undefined);

registerCampaignHook("goodOdds", odds => {
    // Good odds to it, where that isn't as many ships as theirs. undefined: as every bot sees them
    const character = getCharacter(odds.player);
    if (wouldRefuseBattle(odds.player, odds.rival, odds.system, odds.mine)) { return false; }
    // Nor a city on its own: it would spare it, so the Battle window says not to attack
    if (odds.mine > 0 && odds.player != null && !odds.player.isHuman && wantsLoot(odds.player) && isLoneCity(odds)) { return false; }
    if (odds.mine > 0 && odds.mine < raidFewestDice && odds.theirFresh > 0 && !odds.player.isHuman && wantsLoot(odds.player)) { return false; }
    if (character == null || !character.nerve || getCharacterStrength() < 1 || odds.mine == 0 || odds.theirFresh == 0) { return undefined; }
    if (character.nerve > 0 && odds.mine < nerveShips) { return undefined; }
    return odds.mine + character.nerve >= odds.theirs;
});

registerCampaignHook("roams", player => (getCharacter(player) || {}).roams === true ? true : undefined);

registerCampaignHook("courtSpite", player => scaleCharacter((getCharacter(player) || {}).spite));
