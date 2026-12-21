// Rules: ambitions, ambition markers, the bots' declare odds, win conditions and how ambitions are scored.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

const ambitions = [
    "tycoon",
    "tyrant",
    "warlord",
    "keeper",
    "empath"
];

// The three ambition markers for each round as [first place, second place].
// When an ambition is declared it takes the highest remaining marker (see getRoundMarkers)
const ambitionMarkerValues = {
    1: [[5, 3], [3, 2], [2, 0]],
    2: [[5, 3], [3, 2], [4, 2]],
    3: [[5, 3], [6, 3], [4, 2]],
    4: [[9, 4], [6, 3], [4, 2]],
    5: [[9, 4], [6, 3], [4, 2]]
};

// What each ambition counts when it's scored: resources, plus the matching icons on the
// player's Guild cards (getGuildIconCount in court.js). In a campaign, frozen resources in their play
// area too: the First Regent's Imperial Trust, Merchant League's (ambitionExtra, campaign rulebook p.27)
const ambitionResources = {
    tycoon: player => player.fuelValue + player.materialsValue + getGuildIconCount(player, "fuel") + getGuildIconCount(player, "materials") + getCartelSupply(player, "fuel") + getCartelSupply(player, "materials") + getAmbitionExtra(player, "tycoon"),
    // In a campaign, the Guardian's Green Vault adds Material and Fuel (ambitionExtra)
    tyrant: player => player.captivesValue + getAmbitionExtra(player, "tyrant"),
    // In a campaign, War Profiteering adds Weapons (ambitionExtra)
    warlord: player => player.trophiesValue + getAmbitionExtra(player, "warlord"),
    keeper: player => player.relicsValue + getGuildIconCount(player, "relics") + getCartelSupply(player, "relics") + getAmbitionExtra(player, "keeper"),
    empath: player => player.psionicsValue + getGuildIconCount(player, "psionics") + getCartelSupply(player, "psionics") + getAmbitionExtra(player, "empath")
};

function getAmbitionExtra(player, ambition) {
    return player == null || player.isNeutral ? 0 : (runCampaignHook("ambitionExtra", player, ambition) || 0);
}

function getCartelSupply(player, resource) {
    // A Cartel keeps that resource's supply on it, counting for its holder's ambition (#248)
    return getPlayerGuildCards(player).some(card => card.holdsSupply == resource) ? getResourceSupply(resource) : 0;
}

// Chance (%) of a bot declaring the ambition on the card it leads with: a base chance for
// the round, plus more for each resource it has towards that ambition, up to a maximum.
// A bot with none of the ambition's resources never declares it. Tune after play testing
const declareChanceByRound = { 1: 20, 2: 30, 3: 30, 4: 40, 5: 40 };
// Declaring when not likely to come first (#200, the user): close to first (one more would do it),
// or likely second when whoever is likely to come first isn't leading on Power. Below Hard only
// for the second; Hard declares when close and not when only second
const declareCloseChance = 0.6;
// The leader (#200): the endgame is when the leader is within this much Power of the target, and
// how much more a bot goes after them (each threat point, see getLeaderThreat)
const leaderEndgameGap = 6;
const leaderWeights = { battle: 2, raid: 1.5, capture: 1, blocking: 1.5, secureDeny: 1 };
const declareSecondChance = 0.3;
const declareChancePerResource = 10;
const declareChanceMax = 90;

// How each ambition is won, shown to the players
const ambitionConditions = {
    tycoon: "most fuel and materials",
    tyrant: "most captives",
    warlord: "most trophies",
    keeper: "most relics",
    empath: "most psionics"
};

function getAmbitionDeclaredMessage(ambition) {
    // e.g. "Warlord declared (most trophies)"
    return ambition.charAt(0).toUpperCase() + ambition.slice(1) + " declared (" + ambitionConditions[ambition] + ")";
}

// A player reaching this much power at the end of a round ends the game
const powerToWin = { 2: 33, 3: 30, 4: 27 };

// Battle dice, one entry per face. hits are hits on the defender, damage is damage to the
// attacker's own ships, and ambush means the defender hits first with all its fresh ships
// (on the raid die this is the intercept symbol). keys are for stealing, and buildingHits go
// straight to the defender's buildings
const skirmishDieFaces = [
    { hits: 1 }, { hits: 1 }, { hits: 1 },
    {}, {}, {}
];
const raidDieFaces = [
    { ambush: true },
    { ambush: true, keys: 2 },
    { damage: 1, buildingHits: 1 }, { damage: 1, buildingHits: 1 },
    { damage: 1, keys: 1 },
    { buildingHits: 1, keys: 1 }
];
const assaultDieFaces = [
    {},
    { hits: 1, damage: 1 }, { hits: 1, damage: 1 },
    { hits: 2 },
    { hits: 2, damage: 1 },
    { hits: 1, ambush: true }
];

// An attacker rolls up to one die per ship, but no more than this many of each type
const maxDicePerType = 6;

// How bots make decisions. The aim is for a bot to feel like a person guessing and sometimes
// taking a risk, not a calculator. Bot personalities (#71) can later give each bot its own values.
// riskWeight: how much damage to its own ships matters compared with damage it deals
//             (1 = the same, lower is braver)
// moodSwing:  how much riskWeight varies from one decision to the next, so some battles it
//             feels bold and others careful (0.5 = up to half as much or half as much again)
// randomness: how loosely it picks between options. Higher means it more often goes with
//             something other than the best, though clearly bad options stay rare
//             (0 = always the best)
// buildingWeight: how much what it would gain or lose by destroying the defender's buildings
//             matters (see buildingValues). They take any hits left over once every defending
//             ship is destroyed (1 = as buildingValues says, 0 = doesn't mind)
// raidWeight: how much stealing something it wants matters, in hits on ships
// (randomness was 0.6, which made it nearly random between raids that scored about the same, #113)
const defaultBotPersonality = { riskWeight: 1, moodSwing: 0.5, randomness: 0.3, buildingWeight: 1, raidWeight: 3 };

// Bot difficulty (#71), chosen in Options. Level 3 is how the bots have always played; the others
// scale how loosely they choose (see difficulty.js):
// randomness, moodSwing: times the battle personality's (0 = always its best dice, the same each battle)
// planVariation: times the random variation in its turn plan (0 = none)
// chance: times each chance of doing something on a whim: a prelude or Guild action offer, declaring,
//         seizing the initiative (0 = never on a whim)
// decides: it decides some prelude and Guild spends itself, pre-ticked with why. Otherwise all are your call
// smart: declaring and seizing by working out the scores: "none", "also" (as well as the chance) or "only"
const defaultDifficulty = 3;
const difficultyLevels = {
    // slip: how often it misses what the ambition model says (#200); whim: how often it does something
    // the model wouldn't. Hard always follows the model
    // preludeEach: the most of each resource it spends in one prelude, one per useful action (#203)
    1: { name: "Easy", text: "Makes plenty of mistakes and takes big gambles.", randomness: 2, moodSwing: 1.6, planVariation: 2, chance: 0.6, decides: false, smart: "none", slip: 0.3, whim: 0.2, preludeEach: 1 },
    2: { name: "Relaxed", text: "Makes the odd mistake, and plays a little loosely.", randomness: 1.5, moodSwing: 1.3, planVariation: 1.5, chance: 0.8, decides: true, smart: "none", slip: 0.2, whim: 0.12, preludeEach: 1 },
    3: { name: "Normal", text: "Plays well, with some surprises. (As it plays now.)", randomness: 1, moodSwing: 1, planVariation: 1, chance: 1, decides: true, smart: "none", slip: 0.1, whim: 0.06, preludeEach: 2 },
    4: { name: "Tough", text: "Rarely strays from its best move.", randomness: 0.5, moodSwing: 0.5, planVariation: 0.5, chance: 1, decides: true, smart: "also", slip: 0.05, whim: 0.03, preludeEach: 2 },
    5: { name: "Hard", text: "Always takes the best move it can work out.", randomness: 0, moodSwing: 0, planVariation: 0, chance: 0, decides: true, smart: "only", slip: 0, whim: 0, preludeEach: 3 }
};

// What destroying a building is worth to the attacker, in hits on ships (see getBuildingValue).
// resourceLost and guildCardLost are for each one Outrage discards, by how much it needs that
// resource (getResourceNeed). These could also become part of the bot personalities (#71)
const buildingValues = {
    trophy: 1,              // + the building as a Trophy
    trophyWarlord: 2,       // + instead, when chasing Warlord
    ransackFactor: 0.5,     // + this much of the market value of the best card it could Ransack
    ransackUnknown: 1,      // + instead, when the market hasn't been entered, so there might be one
    resourceLost: [0.5, 1, 2],
    guildCardLost: [1, 2, 3],
    preludeLost: 1.5,       // - no longer being able to spend that resource for its Prelude action
    starportDenied: 0.5,    // + a starport: the defender can't build ships there or Catapult from it (#138)
    lastStarport: 0.5,      // + more, when it's their last one
    cityDenied: 0.25        // + a city: one fewer for them to tax, and it covers a resource slot (#138)
};

// How much more or less it values stealing something, by how much it needs it (getResourceNeed):
// nothing it's after, an ambition that could still be declared, an ambition it's chasing
const raidNeedFactor = [0.5, 1, 1.5];

// Prelude (#72): before its card's actions a bot may spend resources for extra actions.
// What each resource gives, and the ambition it counts towards (weapons count towards none)
const preludeResources = ["materials", "fuel", "relics", "weapons", "psionics"];
const preludeResourceNames = { materials: "Material", fuel: "Fuel", relics: "Relic", weapons: "Weapon", psionics: "Psionic" };
const preludeAmbitions = { materials: "tycoon", fuel: "tycoon", relics: "keeper", psionics: "empath" };

// Each prelude offer spends one resource. A bot can make several offers of the same type (#203),
// at most this many of each a turn, and only while it can spare them
const maxPreludePerResource = 1;
const preludeMost = { builds: 3, moves: 3, psionics: 3 };
// With every resource slot full, a bot spends what it holds beyond what keeps its place in the
// ambition the resource counts for, or what no ambition needs (the user, 2026-12-11, #293)
const preludeFullSlots = { spendSurplus: true };

// A bot keeps a resource it could use to chase an ambition: when spending one would cost it a
// place, or this many more would gain it one
const preludeReachGap = 2;

// In the first few turns of a round an undeclared ambition doesn't hold a bot back from
// spending. After that it might still be declared, so the bot keeps what it could chase it with
const preludeEarlyTurns = 2;

// How many ships each player starts with on the board (rulebook p.5): 3 + 3 + 2, or another 2
// with 2 players
const startingShips = { 2: 10, 3: 8, 4: 8 };

// A bot with this many ships on the board is keen to battle
const manyShipsOnBoard = 10;

// Build (#75): a bot with fewer ships than this on the board might build a ship (or a
// starport to build them at) rather than a building it doesn't need
const fewShipsOnBoard = 5;

// A bot aims for about this many ships per building, cities and starports (#125)
const shipsPerBuilding = 3;

// How many starports a bot wants, more from this round on (#142)
const starportsWanted = { early: 2, later: 3 };
const starportsLaterFrom = 3;

// A bot battles just because it can with this many ships: fewer with more Battle actions this
// turn to fight with (the play tester's rule, #125)
const attackFleet = { manyActions: 4, oneAction: 6 };

// With fewer ships than this on the board, a bot that could declare Warlord asks whether it has
// run out of ships to build (#129)
const outOfShipsBelow = 6;

// The chance (%) of a bot offering each prelude action. These could become part of the bot
// personalities (#71)
// When a bot decides a prelude spend itself, rather than leaving it to the player (see prelude.js)
const preludeDecision = {
    relicCost: [0, 1.5, 3],   // what spending a Relic to Secure costs it, by how much it needs relics (getResourceNeed)
    rivalCaptives: 3            // a Rival with this many Captives makes Tyrant worth thinking about
};

const preludeChance = {
    spare: 60,              // a material, fuel or relic it can spare
    weaponsHavoc: 10,       // a weapon, just to cause some havoc
    weaponsWarlord: 70,     // + chasing Warlord
    weaponsManyShips: 40,   // + lots of ships on the board
    weaponsSaveTrophies: 15,// + lots of ships and Warlord could still be declared, so trophies now could count later
    psionicsFollowing: 40,  // a psionic for an action from the lead card, when it didn't lead
    psionicsBattle: 20,     // + the lead card battles and the bot is keen to battle
    psionicsWarlord: 45,    // when it led: an extra battle, chasing Warlord
    psionicsManyShips: 35,  // when it led: an extra battle, lots of ships on the board
    // The bot's own Guild cards (see court.js)
    seize: 30,              // Lattice Spies: seize the initiative
    gateShips: 25,          // Gatekeepers: a ship in each gate, when keen to battle
    placeShips: 20,         // Prison Wardens, Skirmishers, Court Enforcers, Loyal Marines: 3 ships, when keen to battle
    gainSupply: 50,         // Mining or Shipping Interest: fill empty slots, when chasing Tycoon
    elderBroker: 40,        // Elder Broker: a material, fuel and weapon, when it can spare the relic icon
    relicFence: 50,         // Relic Fence: a spare resource for a relic, when chasing Keeper
    steal: 25,              // Silver-Tongues: steal a Guild card or resource
    union: 60,              // Admin, Construction, Spacing or Arms Union: draw a played card
    songOfFreedom: 40,      // Song of Freedom: return one of its own cities to seize the initiative
    farseers: 40,           // Farseers: discard cards to draw from the bottom of the discard pile
    galacticBards: 70,      // Galactic Bards: declare the ambition on the card it surpassed or pivoted with
    cartelSteal: 15,        // Material or Fuel Cartel: give up the supply to steal 1, when chasing Tycoon
    max: 90
};

// Turn plan (see turnplan.js): how much a bot wants each action on its card. These could also
// become part of the bot personalities (#71)
const turnPlanWeights = {
    // What each action starts at
    move: 1, battle: 1, secure: 2, influence: 1.5, tax: 1, build: 1.5, repair: 0.5,
    focus: 5,               // + what the player said it can do, in the Yes/No questions
    battleWarlord: 3,       // + chasing Warlord
    battleTyrant: 2,        // + chasing Tyrant
    battleManyShips: 1.5,   // + lots of ships on the board
    battleFleet: 1.5,       // + enough ships to attack just because it can: attackFleet (#125)
    battleLastCard: 1,      // + its last card this round (#125)
    secureLastCard: 1,      // + its last card, so its last chance this round
    secureWanted: 1,        // + there's a resource it wants a card for
    influenceWanted: 0.5,   // + there's a resource it wants a card for
    taxTyrant: 2,           // + chasing Tyrant, as taxing a Rival's city captures
    taxPerNeed: 1.5,        // + for each level of need for the resource it would tax (getResourceNeed)
    buildFewShips: 1.5,     // + short of ships, by shipsPerBuilding
    buildNearBonus: 1,      // + 1 or 2 cities short of a city bonus
    repairFewShips: 1,      // + short of ships
    repairManyShips: 1,     // - lots of ships on the board
    repairWarlord: 1,       // + Warlord is declared, as damaged ships are easy Trophies
    moveForBattle: 1.5,     // + a first Move, when it's also going to Battle
    moveGoal: 1.5,          // + a Move with a goal: a Rival to tax or raid, or a slot for a city it wants
    // #200 phase 3: from the board
    moveUseful: 1.5,        // + the board's best Move has a purpose: battle, defend, a Rival's city, build, spread
    buildSlots: 1.5,        // + a city when its resource slots are full or nearly (a city opens one)
    buildDefend: 1,         // + ships when Rivals have clearly more ships on the board
    battleExposed: 1,       // + a Rival's building in reach with no ships guarding it (stop them expanding)
    battleClearBlight: 2,   // + early in each campaign Act, or on its buildings, Blight in reach to clear (the user, 2026-11-27)
    taxForPlan: 1.5,        // + a resource whose prelude action it has a use for and its hand lacks (#293)
    repeat: 1.5,            // - for each time the action is already in the plan
    variation: 1            // + up to this much at random per action, set once a turn
};
const planImpossible = -100;

// #294 (the user's Action Priority Review): among the actions it can and should take, in this order.
// 1: anything that brings an ambition place (first or second) or its Fate's objective closer; then
// Secure; Battle at good odds; Tax with room and a use for the resource; Move with a purpose; Influence
// last. Build between Tax and Move, Repair just before Influence (the user, 2026-12-11)
const actionPriority = {
    on: true,
    order: { secure: 4, battle: 3, tax: 2, build: 1.5, move: 1, repair: 0.5, influence: 0 },
    ambition: 3,            // + it brings an ambition place or its Fate's objective closer
    useless: -2,            // + a Tax with no use for the resource, a Move with no purpose
    // + a Build or Repair the board calls for (the user): short of ships, resource slots full or
    // nearly (a city), near the city bonus, Warlord declared with its pieces damaged (easy Trophies)
    situation: 2,
    // The situations added after the first measurement (the user, 2026-12-11)
    extras: true,
    // An Aggression card's Battle, on top (the user: Aggression cards are for being aggressive)
    aggression: 4
};

// Who a bot would rather Battle (see getBattleTarget). These could also become part of the bot
// personalities (#71)
const battleTargetWeights = {
    holding: 2,             // + each resource or Guild card they hold of what it's chasing, to raid
    leader: 2,              // + they're ahead of everyone on Power
    power: 0.1,             // + each Power they have
    ship: 0.1,              // + each ship they have on the board
    shipWarlord: 0.5,       // + each ship they have on the board instead, when chasing Warlord
    variation: 1            // + up to this much at random per Rival, set once a turn
};

// The order to take the actions in, whichever are chosen
const turnPlanOrder = ["move", "battle", "influence", "secure", "tax", "build", "repair"];

// 2 players: the player without the initiative may swap their hand for 6 new cards (rulebook
// p.19). A bot does if the average number on its cards is below this
const mulliganBelow = 3.5;

// Farseers' swap (see getCardWorth): what a card in a Rival's hand is worth to a bot. It swaps if
// the best is worth this much more than its least useful card. These could also become part of
// the bot personalities (#71)
const farseersWeights = {
    ambition: 3,            // + the ambition on it, if it's chasing that one and could still declare it
    action: 2,              // + an action it needs (Battle for Warlord, Tax, Secure or Influence, Build)
    number: 0.2,            // + each point of its number, which wins the initiative
    gain: 1                 // how much better the card it takes must be
};

// Farseers: a bot swaps cards with this number or lower
const farseersLowCard = 3;

// The resource slots on a player board: the keys it takes to steal from each, and how many
// cities must be built to uncover it. Slots 5 and 6 are uncovered by the same city
const resourceSlots = [
    { slot: 1, keys: 3, cities: 0 },
    { slot: 2, keys: 1, cities: 0 },
    { slot: 3, keys: 1, cities: 1 },
    { slot: 4, keys: 2, cities: 2 },
    { slot: 5, keys: 1, cities: 3 },
    { slot: 6, keys: 3, cities: 3 }
];

// How many cards are in the Court market, by number of players (rulebook p.4)
const openingCourtCards = { 2: 3, 3: 4, 4: 4 };

// How much a bot wants a card in the Court market (see market.js). Generic values by card type,
// rather than each card's text. These could also become part of the bot personalities (#71)
const marketValues = {
    base: 1,
    perNeed: 1.5,           // + a Guild card, for each level of need for its icon (getResourceNeed)
    captive: 0.5,           // + each Rival agent it would capture (raised from 0.25: #200 phase 4)
    blocking: 1.5,          // + an agent that stops a Rival securing a card worth a lot to them (#200 phase 4)
    captiveTyrant: 1.5,     // + each Rival agent it would capture, when chasing Tyrant
    // + a Vox card, by what it does: Mass Uprising, Populist Demands, Outrage Spreads,
    // Song of Freedom, Guild Struggle, Call to Action
    vox: { 26: 1.5, 27: 2, 28: 0.5, 29: 1, 30: 1.5, 31: 1 }
};

// Influence (#286, the user): an agent goes where the bot can win the card, where it evens the count
// against a Rival who'd secure a card worth a lot to them, or on an empty card. Not on a crowded card
// it's unlikely to win, where the agent would only become a Rival's Captive
const influenceWeights = {
    needChance: [1, 1, 0.6, 0.3, 0.1],  // its chance of winning the card by agents it still needs to lead (0-4+)
    perRival: 0.75,         // x for each Rival with agents on it, who may add more
    noSecure: 0.4,          // x with no card in hand that can Secure (a Copy of an Aggression lead still might)
    lossCost: 0.5,          // - the agent a Rival captures if it loses the card, by how likely that is
    block: 0.5              // + of what the card is worth to a Rival who could secure it now, when one agent evens the count
};

// The chance (%) a turn that a bot wants a city on a resource it has no city on, when no declared
// ambition calls for it (#92). This could also become part of the bot personalities (#71)
const newCityChance = 40;

// The chance (%) of a bot offering each Guild card action (see guildactions.js). These could
// also become part of the bot personalities (#71)
const guildActionChance = {
    abduct: 50,             // Abduct instead of a Battle
    abductTyrant: 40,       // + chasing Tyrant
    execute: 25,            // Execute instead of an Influence
    executeWarlord: 45,     // + chasing Warlord
    pressgang: 50,          // Pressgang instead of a Build
    gainResource: 40,       // Manufacture or Synthesize instead of a Build
    gainResourceTycoon: 30, // + chasing Tycoon
    trade: 40               // Trade instead of a Tax
};

// City bonus: the outright winner of an ambition (first place, not tied) gains extra power
// for the city slots uncovered on their player board: 2 with four cities, or 5 with all
// five (not both). Only cities count, not starports (rulebook p.18)
const cityBonus = { 4: 2, 5: 5 };

function getCityBonus(player) {
    // Players without city counts (e.g. in older saved games) get no bonus
    const cities = getUncoveredCities(player) || 0;
    if (cities >= 5) { return cityBonus[5]; }
    if (cities >= 4) { return cityBonus[4]; }
    return 0;
}

// After scoring, everyone returns these when that ambition was scored (rulebook p.19)
const scoredAmbitionReturns = { warlord: "trophies", tyrant: "captives" };

// Each player has this many agents (#123)
const agentsPerPlayer = 10;

// With this many of a bot's agents known to be in use and the Court not entered, it asks whether
// it has any left before Influencing (#123)
const agentsAskAt = 7;

// 2 players: the 6 resources from the out-of-play planets sit on the matching ambition boxes
// (fuel and material on Tycoon, weapons on Warlord as trophies, relics on Keeper, psionics
// on Empath) and are scored as a third player who gains no power (rulebook p.4, p.19)
const neutralAmbitions = ["tycoon", "warlord", "keeper", "empath"];
const neutralPlayer = { number: "neutral", isNeutral: true };

function getRoundMarkers(round) {
    // Highest marker first, ranked by its first place value. A campaign's later Acts start with
    // markers already flipped (campaignhooks.js)
    const markerRound = runCampaignHook("markerRound", round) ?? round;
    return ambitionMarkerValues[markerRound].slice().sort((a, b) => b[0] - a[0]);
}

function scoreAmbition(counts, markers, ambition) {
    // counts is [{ player, count }]. Returns [{ player, points, cityBonus }] for each player who scores
    // - A player needs at least one matching resource to score
    // - Most scores first place, second most scores second place
    // - A tie for first: all tied players score second place and nobody else scores
    // - A tie for second: the tied players don't place and nobody scores second
    // - An outright first place also scores the city bonus (see cityBonus), once per ambition
    // - The 2 player neutral (neutralPlayer) places like anyone else, but its points aren't added
    // Several markers on one ambition are scored together
    // A campaign's Commonwealth Ambition scores the Members together (campaign/commonwealth.js)
    const commonwealth = typeof scoreCommonwealthAmbition == "function" ? scoreCommonwealthAmbition(counts, markers, ambition) : null;
    if (commonwealth != null) { return commonwealth; }
    const firstPlacePoints = markers.reduce((sum, marker) => sum + marker[0], 0);
    const secondPlacePoints = markers.reduce((sum, marker) => sum + marker[1], 0);

    const eligible = counts.filter(c => c.count > 0);
    if (eligible.length == 0) { return []; }

    const highest = Math.max(...eligible.map(c => c.count));
    const first = eligible.filter(c => c.count == highest);

    if (first.length > 1) {
        return applyLeaderScoring(first.map(c => ({ player: c.player, points: secondPlacePoints, cityBonus: 0, place: 2 })), ambition, secondPlacePoints);
    }

    const bonus = first[0].player.isNeutral ? 0 : getCityBonus(first[0].player);
    let results = [{ player: first[0].player, points: firstPlacePoints + bonus, cityBonus: bonus, place: 1 }];

    const rest = eligible.filter(c => c.count < highest);
    if (rest.length > 0) {
        const secondHighest = Math.max(...rest.map(c => c.count));
        const second = rest.filter(c => c.count == secondHighest);
        if (second.length == 1) {
            results.push({ player: second[0].player, points: secondPlacePoints, cityBonus: 0, place: 2 });
        }
    }

    // Some Leaders change what they score (leaderrules.js)
    return applyLeaderScoring(results, ambition, secondPlacePoints);
}

// The action each Yes/No question asks about, in the order the questions are asked.
// Question 1 is the first entry. The question text is in focus_tycoon, focus_tyrant etc.
// How many tokens of each resource there are (rulebook p.4)
const resourceTokens = 5;

// The resources each ambition's Tax question is about (Tyrant's is any Rival's city)
const ambitionTaxResources = { TYCOON: ["materials", "fuel"], KEEPER: ["relics"], EMPATH: ["psionics"] };

// The questions for each ambition, in order. reachTax, reachRaid and reachBattle ask if it can
// move into position for that, straight after a No to doing it now (#102)
const ambitionQuestionActions = {
    // materials and fuel: tax, secure, influence, raid
    TYCOON: ["tax", "reachTax", "secure", "influence", "battle", "reachRaid"],
    // capture: tax a rival city, secure a card with rival agents, ransack the court
    TYRANT: ["tax", "reachTax", "secure", "battle"],
    // fight: battle, secure a weapons card, influence a weapons card
    WARLORD: ["battle", "reachBattle", "secure", "influence"],
    // relics: tax, secure, influence, raid
    KEEPER: ["tax", "reachTax", "secure", "influence", "battle", "reachRaid"],
    // psionics: tax, secure, influence, raid
    EMPATH: ["tax", "reachTax", "secure", "influence", "battle", "reachRaid"]
};

// What each question says. The reach questions depend on the game (see getReachQuestion). A raid can be at a
// city or a starport, or at ships when the rival has no buildings (#141). A battle worth fighting is one the bot
// outnumbers (#143)
const ambitionQuestionText = {
    TYCOON: {
        tax: "Can I tax a city for materials or fuel?",
        secure: "Is there a materials or fuel card in the market I can secure?",
        influence: "Is there a materials or fuel card in the market I can influence?",
        battle: "Can I raid a rival for materials or fuel? (at their city or starport, or their ships if they have no buildings)"
    },
    TYRANT: {
        tax: "Can I tax a rival's city to capture?",
        secure: "Is there a card in the market with rival agents on it that I can secure?",
        battle: "Can I destroy a city to ransack the court?"
    },
    WARLORD: {
        battle: "Is there a system where my ships outnumber a rival's?",
        secure: "Is there a weapons card in the market I can secure?",
        influence: "Is there a weapons card in the market I can influence?"
    },
    KEEPER: {
        tax: "Can I tax a city for a relic?",
        secure: "Is there a relic card in the market I can secure?",
        influence: "Is there a relic card in the market I can influence?",
        battle: "Can I raid a rival for a relic? (at their city or starport, or their ships if they have no buildings)"
    },
    EMPATH: {
        tax: "Can I tax a city for a psionic?",
        secure: "Is there a psionic card in the market I can secure?",
        influence: "Is there a psionic card in the market I can influence?",
        battle: "Can I raid a rival for a psionic? (at their city or starport, or their ships if they have no buildings)"
    }
};

// "it has one, and fuel is left": why it's taxing its own city without asking (#104)
const resourceLeftWords = { fuel: "fuel is left", materials: "materials are left", relics: "relics are left", psionics: "psionics are left", weapons: "weapons are left" };

// How each ambition's resources read in a sentence
const ambitionResourceWords = { TYCOON: "materials or fuel", KEEPER: "relics", EMPATH: "psionics" };
