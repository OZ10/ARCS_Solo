// Blighted Reach campaign (#285): the Court deck. The app keeps which cards are in it, so it can offer
// the right ones when the Court refills: the Campaign Court cards (courtcards.js), then the cards
// each Fate's Resolution adds or scraps at the Intermission, and the Court discard pile scrapped
// there. The "A" Fates' Act I and Act II Resolutions are known here; the rest are set by hand in the
// Court window.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// campaign.courtDeck:
// changes - [{ number, copies (+ added, - scrapped), from }], on top of the Campaign Court cards
// seen    - [{ number, why }], cards the app saw go to the Court discard pile this Act
// held    - { number: player }, the Guild cards held at the last save, to see which are discarded
// ticks   - { number: true/false }, the Intermission's discard pile list as ticked

// The Fates' own Court cards, numbered 301 and up. Cards "as base" keep the base game's numbers
const fateDeckCards = [
    new CourtCard(301, "Tax Collectors", "guild", "relics", 3,
        "Bury this if you're an Outlaw. When you tax an Outlaw's city, you may take the resource from their player board.",
        { code: "F1 06", buryIfOutlaw: true }),
    new CourtCard(302, "Hunter Squads", "guild", "weapons", 3,
        "When you attack an Outlaw, you may reroll a number of assault dice up to your total Weapon icons from resources and cards. Prelude: You may discard this to place 3 ships in a system you control.",
        { code: "F1 07", prelude: true, placesShips: true }),
    new CourtCard(303, "Lesser Regent", "guild", "psionics", 2,
        "Prelude: You may discard this to declare any ambition.",
        { code: "F1 10", prelude: true }),
    new CourtCard(304, "Council Insiders", "guild", "psionics", 2,
        "When you secure a Guild card, you may flip the Imperial Council to In Session, or influence it if it's In Session.",
        { code: "F1 16" }),
    new CourtCard(305, "Weapon Cartel", "guild", "weapons", 2,
        "You keep the Weapon supply on here. (You add it to Warlord but can't spend it.) After scoring, Rivals discard all Weapons. Prelude: You may discard this to steal 1 Weapon.",
        { code: "F3 09", prelude: true, holdsSupply: "weapons" }),
    new CourtCard(306, "Psionic Cartel", "guild", "psionics", 2,
        "You keep the Psionic supply on here. (You add it to Empath but can't spend it.) After scoring, Rivals discard all Psionics. Prelude: You may discard this to steal 1 Psionic.",
        { code: "F3 10", prelude: true, holdsSupply: "psionics" }),
    new CourtCard(307, "Relic Cartel", "guild", "relics", 2,
        "You keep the Relic supply on here. (You add it to Keeper but can't spend it.) After scoring, Rivals discard all Relics. Prelude: You may discard this to steal 1 Relic.",
        { code: "F3 11", prelude: true, holdsSupply: "relics" }),
    new CourtCard(308, "Material Liaisons", "guild", "materials", 2,
        "When you copy to Build, you may gain 1 Material. Prelude: You may attach this to a Court card with no agents to declare Tycoon.",
        { code: "F4 05", prelude: true }),
    new CourtCard(309, "Fuel Liaisons", "guild", "fuel", 2,
        "When you copy to Move, you may gain 1 Fuel. Prelude: You may attach this to a Court card with no agents to declare Tycoon.",
        { code: "F4 06", prelude: true }),
    new CourtCard(310, "Weapons Liaisons", "guild", "weapons", 2,
        "When you copy to Battle, you may gain 1 Weapon. Prelude: You may attach this to a Court card with no agents to declare Warlord.",
        { code: "F4 07", prelude: true }),
    new CourtCard(311, "Relic Liaisons", "guild", "relics", 2,
        "When you copy to Secure, you may gain 1 Relic. Prelude: You may attach this to a Court card with no agents to declare Keeper.",
        { code: "F4 08", prelude: true }),
    new CourtCard(312, "Psionic Liaisons", "guild", "psionics", 2,
        "When you copy to Influence, you may gain 1 Psionic. Prelude: You may attach this to a Court card with no agents to declare Empath.",
        { code: "F4 09", prelude: true }),
    new CourtCard(313, "Material Guildmasters", "guild", "materials", 3,
        "When you declare Tycoon, you may steal a Material Guild card.", { code: "F4 17" }),
    new CourtCard(314, "Fuel Guildmasters", "guild", "fuel", 3,
        "When you declare Tycoon, you may steal a Fuel Guild card.", { code: "F4 18" }),
    new CourtCard(315, "Weapons Guildmasters", "guild", "weapons", 3,
        "When you declare Warlord, you may steal a Weapon Guild card.", { code: "F4 19" }),
    new CourtCard(316, "Relic Guildmasters", "guild", "relics", 3,
        "When you declare Keeper, you may steal a Relic Guild card.", { code: "F4 20" }),
    new CourtCard(317, "Psionic Guildmasters", "guild", "psionics", 3,
        "When you declare Empath, you may steal a Psionic Guild card.", { code: "F4 21" }),
    new CourtCard(318, "Rogue Admirals", "guild", "weapons", 2,
        "Bury this if you're an Outlaw. You ignore the Presence, Movement and Truce Laws. Prelude: You may discard this to place 3 Imperial ships in a system you control.",
        // Its prelude places Imperial ships, chosen like Skirmishers' own ships (prelude.js, #297)
        { code: "F7 06", prelude: true, buryIfOutlaw: true, placesImperial: true }),
    new CourtCard(319, "The Prodigal One", "guild", "psionics", 1,
        "Prelude: You may discard 1 non-Event action card to place this next to a played Faithful card (even face down). When the round ends, draw that card into your hand and take this back.",
        { code: "F8 18", prelude: true }),
    new CourtCard(320, "The Young Light", "guild", "psionics", 3,
        "Prelude: You may discard 1 non-Event action card to place this next to a played Faithful card (even face down). When the round ends, draw that card into your hand and take this back.",
        { code: "F8 16", prelude: true }),

    // The "B" Fates' (#284)
    new CourtCard(321, "Portal Seekers", "guild", "relics", 2,
        "In scoring, you fulfil a grand ambition if you control the Portal token.", { code: "F9 06" }),
    new CourtCard(322, "Pirate Smugglers", "guild", "weapons", 2,
        "You may tax Rival cities where you have any Loyal ships, ignoring control. You don't capture an agent unless you control the city.", { code: "F12 05" }),
    new CourtCard(323, "Blight Hunters", "guild", "weapons", 2,
        "When attacking, you damage or destroy Blight with 1 hit instead of 2.", { code: "F13 05" }),
    new CourtCard(324, "Blight Reapers", "guild", "materials", 2,
        "Harvest (Tax): Destroy 1 damaged Blight in a system you control (no Trophy), and gain 1 resource of that planet (any resource at a gate).", { code: "F13 06" }),
    new CourtCard(364, "Forgeworld Refugees", "guild", "materials", 2,
        "Scrap this if you have the Planet Hammer. Resettle (Build): Build a Free city on a Material planet you control. Clear your Material Outrage and gain Material up to your number of empty resource slots. Tuck this card under the Breaking Worlds card.",
        { code: "F11 05", replacesActions: [{ name: "Resettle", replaces: "build" }] }),
    new CourtCard(365, "Blazeworld Refugees", "guild", "fuel", 2,
        "Scrap this if you have the Planet Hammer. Resettle (Build): Build a Free city on a Fuel planet you control. Clear your Fuel Outrage and gain Fuel up to your number of empty resource slots. Tuck this card under the Breaking Worlds card.",
        { code: "F11 06", replacesActions: [{ name: "Resettle", replaces: "build" }] }),
    new CourtCard(366, "Deadworld Refugees", "guild", "weapons", 2,
        "Scrap this if you have the Planet Hammer. Resettle (Build): Build a Free city on a Weapon planet you control. Clear your Weapon Outrage and gain Weapons up to your number of empty resource slots. Tuck this card under the Breaking Worlds card.",
        { code: "F11 07", replacesActions: [{ name: "Resettle", replaces: "build" }] }),
    new CourtCard(367, "Lostworld Refugees", "guild", "relics", 2,
        "Scrap this if you have the Planet Hammer. Resettle (Build): Build a Free city on a Relic planet you control. Clear your Relic Outrage and gain Relics up to your number of empty resource slots. Tuck this card under the Breaking Worlds card.",
        { code: "F11 08", replacesActions: [{ name: "Resettle", replaces: "build" }] }),
    new CourtCard(368, "Heartworld Refugees", "guild", "psionics", 2,
        "Scrap this if you have the Planet Hammer. Resettle (Build): Build a Free city on a Psionic planet you control. Clear your Psionic Outrage and gain Psionic up to your number of empty resource slots. Tuck this card under the Breaking Worlds card.",
        { code: "F11 09", replacesActions: [{ name: "Resettle", replaces: "build" }] }),
    new CourtCard(325, "Arms Interest", "guild", "weapons", 2,
        "Assemble (Build): Gain 1 Weapon. Prelude: You may discard this to gain Weapons up to your number of empty resource slots.",
        { code: "F15 05", prelude: true, replacesActions: [{ name: "Assemble", replaces: "build" }] }),

    new CourtCard(330, "Empire Falls", "vox", null, 0,
        "When Secured: You may move any of your Loyal agents from this card to other Court cards. Bury this card.",
        { code: "F1 09", crisis: "If &#9650; is rolled: all Regents become Outlaws, hit each Imperial ship, and discard this card." }),
    new CourtCard(331, "Political Intrigue", "vox", null, 0,
        "When Secured: Take 1 Favor from each Rival. Discard this card.",
        { code: "F2 05", crisis: "Each player gives Favors: &#9650; one to the player on their left, &#11042; one to the player on their right, &#9790; one to both. Bury this card." }),
    new CourtCard(332, "Navy Reprisal", "vox", null, 0,
        "When Secured: You may resolve the Crisis in one cluster you choose, or you may hit all Imperial ships in a cluster you choose. Bury this card.",
        { code: "F1 15", crisis: "Each Imperial ship hits 1 ship of each Outlaw in its system (fresh ships first). Bury this card." }),
    new CourtCard(333, "Imperial Defectors", "vox", null, 0,
        "When Secured: You may resolve the Crisis in a cluster of your choice. Bury or discard this card.",
        { code: "F7 10", crisis: "In the rolled cluster, replace all Imperial ships with ships of the earliest Outlaw in turn order. Bury this card." }),
    new CourtCard(334, "Extortion", "vox", null, 0,
        "When Secured: Steal 1 resource from a Rival. Discard this card.",
        { code: "F3 23", crisis: "For each resource type, the player with the most (all of them, if tied) discards 1 of it. Discard this card." }),
    new CourtCard(335, "Guild Fair", "vox", null, 0,
        "When Secured: Return the Rival agents on the Guild cards in the Court, then secure all the Guild cards you can. Bury this card.",
        { code: "F4 16", crisis: "Players secure all the Guild cards they can now. Bury this card." }),
    new CourtCard(336, "Guilds Withdraw", "vox", null, 0,
        "When Secured: Each Rival buries 1 Guild card. Bury this card.",
        { code: "F4 22", crisis: "If &#11042; or &#9650; is rolled, each player in turn order buries 1 Guild card. Bury this card." }),
    new CourtCard(337, "Unstable Harvester", "vox", null, 0,
        "Scrap this if the Harvester isn't in play. When Secured: Flip the Harvester Awake and take it. Discard this card.",
        { code: "F5 08", golem: "harvester", crisis: "Whoever holds the Harvester discards all their resources." }),
    new CourtCard(338, "Unstable Seeker", "vox", null, 0,
        "Scrap this if the Seeker isn't in play. When Secured: Flip the Seeker Awake and take it. Discard this card.",
        { code: "F5 09", golem: "seeker", crisis: "Whoever holds the Seeker moves their Loyal ships at planets of the rolled symbol to the gate of the rolled cluster." }),
    new CourtCard(339, "Unstable Protector", "vox", null, 0,
        "Scrap this if the Protector isn't in play. When Secured: Flip the Protector Awake and take it. Discard this card.",
        { code: "F5 10", golem: "protector", crisis: "Repair all ships except those of whoever holds the Protector." }),
    new CourtCard(340, "Unstable Warrior", "vox", null, 0,
        "Scrap this if the Warrior isn't in play. When Secured: Flip the Warrior Awake and take it. Discard this card.",
        { code: "F5 11", golem: "warrior", crisis: "Destroy all damaged Loyal ships of whoever holds the Warrior." }),
    new CourtCard(341, "Golem Worship", "vox", null, 0,
        "When Secured: Take any Golem and flip it Awake. Discard this card.",
        { code: "F5 17", crisis: "In turn order, each player with Golems returns 1 Loyal city to their player board. Bury this card." }),
    new CourtCard(342, "Terror Strike", "vox", null, 0,
        "When Secured: Resolve the Crisis, but don't destroy your Loyal pieces.",
        { code: "F6 20", crisis: "Destroy all damaged pieces at planets matching any player's Outrage. Shuffle this card into the Court deck." }),
    new CourtCard(343, "Command Chaos", "vox", null, 0,
        "When Secured: Influence once. You may become a Regent. Shuffle this card into the Court deck.",
        { code: "F7 13", crisis: "Attach Imperial Officers to this card. Shuffle all Rogue Admirals from the Court discard pile into the Court deck." }),
    new CourtCard(344, "Plot to Kidnap", "vox", null, 0,
        "When Secured: Search the action discard pile for the highest Faithful card and draw it, then shuffle the pile. Discard this card.",
        { code: "F8 17", crisis: "Attach The Young Light or The Prophet to this card. Each player discards their highest Faithful card." }),
    new CourtCard(345, "Call to Pilgrimage", "vox", null, 0,
        "When Secured: Choose the suit of a Guild card you have. Clockwise, each Rival discards all their Guild cards of that suit. Shuffle this card into the Court deck.",
        { code: "F9 05", crisis: "If &#9650; is rolled, each player discards 1 Guild card." }),
    new CourtCard(346, "Against Hegemony", "vox", null, 0,
        "Scrap this if there are no Banners on the map. When Secured: You may take any Banners you control as Trophies. Discard this card.",
        { code: "F10 09", crisis: "Bury this card." }),
    new CourtCard(347, "Planet-Eater Loose", "vox", null, 0,
        "When Secured: Roll 1 skirmish die for each agent on this card. With 3 or more hits, gain 3 Power, draw the bottom card of the action discard pile, and bury this card. Otherwise this card and its agents stay.",
        { code: "F11 11", crisis: "Roll the event die again. The same symbol: place a Broken World token on the rolled planet and resolve Breaking Worlds." }),
    new CourtCard(348, "Blight Purge", "vox", null, 0,
        "When Secured: Gain 2 Power for each Blight Trophy you have. Return your Rivals' Blight Trophies to the supply. Discard this card.",
        { code: "F13 07", crisis: "Each player gains 2 Power for each Blight Trophy they have. Bury this card." }),
    new CourtCard(349, "Blight Panic", "vox", null, 0,
        "When Secured: Destroy all damaged Blight in a cluster with your Loyal pieces, taking them as Trophies. Bury this card.",
        { code: "F13 10", crisis: "In turn order, each player returns 1 Loyal agent from the Court for each Blight at a Loyal building or Flagship of theirs. Bury this card." }),
    new CourtCard(350, "Itinerant Empaths", "vox", null, 0,
        "When Secured: Gain Psionics up to your number of empty resource slots. Discard this card.",
        { code: "F14 06", crisis: "The player with the least Power gains Psionics up to their number of empty resource slots. Discard this card." }),
    new CourtCard(360, "Feast Day", "vox", null, 0,
        "While this is in the Court, players can't harm each other in Fiefs. When Secured: You may replace 1 Rival city that has a Seat with a Loyal city. Bury this card.",
        { code: "F16 13", crisis: "Scrap this card and the agents on it." }),
    // Act III setups' Vox cards (#291)
    new CourtCard(361, "Seek the Portal", "vox", null, 0,
        "When Secured: If you control the Portal token, scrap any number of any ships in its system. Gain 2 Power per ship scrapped. Shuffle this card into the Court deck.",
        { code: "F9 09", crisis: "In turn order, each player must scrap 1 Loyal ship on the map." }),
    new CourtCard(362, "Passage Storms", "vox", null, 0,
        "When Drawn: The player with initiative attaches this to a card in the Court. When Secured: Move any number of times from the Twisted Passage to any planets. This card remains in the Court.",
        { code: "F22 06", crisis: "Hit each piece in the Twisted Passage. Place this under the top card of the Court deck." }),
    new CourtCard(363, "Rumors Spread", "vox", null, 0,
        "When Secured: You may place an agent on a Rumor token in a system with Loyal pieces. Discard this card.",
        { code: "F12 09", crisis: "In the rolled cluster, flip all Rumor tokens face up and return all agents on them. If this flipped any Rumors, discard this card." })
].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(number => new CourtCard(350 + number, "Faithful card " + number, "vox", null, 0,
    "A Faithful action card (Faithful Cards). When Secured: Draw it into your hand.", { code: "F8 " + String(number + 3).padStart(2, "0"), faithful: number })));

// How much a bot wants them in the market, like the other Vox cards
fateDeckCards.filter(card => card.type == "vox").forEach(card => { marketValues.vox[card.number] = card.faithful != null ? 1.5 : 1; });

// The base game's Vox cards a Fate adds have a Crisis in the campaign. .crisis is only read by
// the campaign's files, so the base game is untouched
courtCards.find(card => card.number == 26).crisis = "Destroy every damaged ship. Bury this card.";
courtCards.find(card => card.number == 30).crisis = "Each player gives 1 Guild card to the player on their left (not one they've just been given). Bury this card.";

registerCampaignHook("courtCard", number => fateDeckCards.find(card => card.number == number));

const liaisonFor = { materials: 308, fuel: 309, weapons: 310, relics: 311, psionics: 312 };
const unstableFor = { harvester: 337, seeker: 338, protector: 339, warrior: 340 };
const cartelNumbers = [3, 6, 305, 306, 307];
const guildmasterNumbers = [313, 314, 315, 316, 317];
const loyalNumbers = [1, 7, 15, 19, 21];

// Each "A" Fate's Resolutions: the cards added to the Court deck ([number, copies]), and the ones
// it scraps from its own set (shown, but never in the deck). keep: cards taken back from the Court
// discard pile into the deck. note: what the app can't tell
const resolutionDecks = {
    1: { 1: { completed: { add: [[102, 1], [301, 1], [302, 1]], scrap: [[330, 1], [303, 2]] },
            failed: { add: [[330, 1], [303, 2], [206, 1]], scrap: [[102, 1], [301, 1], [302, 1]] } },
        2: { completed: { add: [[332, 1], [304, 1], [25, 1]], scrap: [[333, 2], [303, 2]] },
            failed: { add: [[333, 2], [303, 2]], scrap: [[332, 1], [304, 1], [25, 1]] } } },
    2: { 1: { completed: { add: [[331, 3]], note: "2 Construction Union and 2 Admin Union wait behind the Act II Resolution." },
            failed: { add: [[5, 2], [4, 2]], scrap: [[331, 3]] } },
        2: { completed: { scrap: [[5, 2], [4, 2]] },
            failed: { add: [[5, 2], [4, 2]] } } },
    3: { 1: { completed: { add: [[23, 1], [24, 1], [12, 1]], keep: [2, 9], note: "The 5 Cartels wait behind the Act II Resolution." },
            failed: { add: cartelNumbers.map(number => [number, 1]), scrap: [[23, 1], [24, 1], [12, 1]] } },
        2: { completed: { keep: [2, 9], scrap: cartelNumbers.map(number => [number, 1]).concat([[334, 2]]) },
            // The Cartels matching the Monopolies no one holds; the rest scrapped (campaign/monopolies.js)
            failed: () => { const cartels = getMonopolyCartels(); return { add: [[334, 2]].concat(cartels.add), scrap: cartels.scrap }; } } },
    4: { 1: { completed: { add: [[205, 1]].concat(Object.values(liaisonFor).map(number => [number, 1]), [[103, 1]]), scrap: [[30, 1]] },
            failed: player => {
                // The Liaison of each Guild suit it has more of than each Rival
                const count = (who, resource) => getPlayerGuildCards(who).filter(card => card != null && card.resource == resource).length;
                const more = preludeResources.filter(resource => players.every(other => other === player || count(player, resource) > count(other, resource)));
                return { add: [[205, 1]].concat(more.map(resource => [liaisonFor[resource], 1]), [[30, 1]]),
                    scrap: preludeResources.filter(resource => !more.includes(resource)).map(resource => [liaisonFor[resource], 1]).concat([[103, 1]]) };
            } },
        2: { completed: { add: [[335, 1]].concat(guildmasterNumbers.map(number => [number, 1])), scrap: [[336, 1]] },
            failed: { add: [[336, 1]], scrap: [[335, 1]].concat(guildmasterNumbers.map(number => [number, 1])) } } },
    5: { 1: { completed: { add: Object.values(unstableFor).map(number => [number, 1]), note: "Shuffle 1 random lore card for each player into the Court deck too." },
            failed: () => {
                // The Unstable cards of the Golems still in play
                const held = new Set(players.flatMap(player => getGolems(player).map(golem => golem.type)).filter(type => type != null));
                const types = Object.keys(unstableFor);
                return { add: [[208, 1]].concat(types.filter(type => held.has(type)).map(type => [unstableFor[type], 1])),
                    scrap: types.filter(type => !held.has(type)).map(type => [unstableFor[type], 1]) };
            } },
        2: { completed: { add: [[341, 3]] },
            failed: { keep: Object.values(unstableFor), scrap: [[341, 3]] } } },
    6: { 1: { completed: { add: loyalNumbers.map(number => [number, 1]), scrap: [[10, 1], [11, 1], [28, 2]] },
            failed: { add: [[25, 1], [10, 1], [11, 1], [28, 2]], scrap: loyalNumbers.map(number => [number, 1]) } },
        2: { completed: { add: [[342, 2]], scrap: [[10, 1], [11, 1]] },
            failed: { add: [[10, 1], [11, 1]], scrap: [[342, 2]] } } },
    7: { 1: { completed: { add: [[318, 2], [14, 2]], scrap: [[333, 2]] },
            failed: { add: [[14, 2], [333, 2]], scrap: [[318, 2]] } },
        2: { completed: { add: [[26, 2]], scrap: [[333, 2]] },
            failed: { add: [[333, 2]], scrap: [[26, 2]] } } },
    8: { 1: { completed: player => ({ add: [[344, 1]].concat(getFaithfulLeft(player)), scrap: [[319, 1], [18, 1]] }),
            failed: player => ({ add: [[319, 1], [18, 1]].concat(getFaithfulLeft(player)), scrap: [[344, 1]] }) },
        2: { completed: { scrap: [[18, 1]] },
            failed: { add: [[18, 1]] } } },
    // The "B" Fates' Act II Resolutions (#284)
    9: { 2: { completed: { add: [[345, 1]], scrap: [[321, 1]] }, failed: { add: [[321, 1]], scrap: [[345, 1]] } } },
    10: { 2: { completed: { add: [[12, 2]], scrap: [[346, 2]] }, failed: { add: [[12, 2], [346, 2]] } } },
    11: { 2: { completed: { scrap: [[347, 1]] }, failed: { add: [[347, 1]] } } },
    12: { 2: { completed: { scrap: [[31, 1], [20, 1]] }, failed: { add: [[215, 1], [322, 1], [31, 1], [20, 1]] } } },
    13: { 2: { completed: { add: [[323, 1], [324, 1], [348, 3]], scrap: [[349, 1], [105, 1]] },
        failed: { add: [[348, 1], [349, 1], [105, 1]], scrap: [[323, 1], [324, 1], [348, 2]] } } },
    14: { 2: { completed: { scrap: [[312, 1], [350, 2]] }, failed: { add: [[312, 1], [350, 2]] } } },
    15: { 2: { completed: { add: [[325, 2]] }, failed: { add: [[216, 1]] } } },
    16: { 2: { completed: { add: [[360, 2]], scrap: [[13, 1], [22, 1]] }, failed: { add: [[13, 1], [22, 1]], scrap: [[360, 2]] } } }
};

// Cards a Fate's setup shuffles into the Court deck
// Act III (#291): the Pathfinder's first Seek the Portal and the Redeemer's Relic Fence and Gate Wraith's
// Passage Storms on top of the deck, the Pirate's 2 Rumors Spread shuffled in, and the Conspirator's own
// Farseers (held, so the Court's copy stays free)
const setupDecks = { 7: { 2: [[343, 1]] }, 9: { 3: [[361, 1]] }, 12: { 3: [[363, 2]] }, 19: { 3: [[24, 1]] }, 22: { 3: [[362, 1]] }, 23: { 3: [[17, 1]] } };
const seekThePortal = 361;

function addSeekThePortal() {
    // Use the Portal (the Pathfinder's Pilgrims): one of the 2 Seek the Portal cards tucked under Pilgrims
    // goes on top of the Court deck
    const deck = getCourtDeck();
    const added = deck.changes.filter(change => change.number == seekThePortal && change.from == "Use the Portal").length;
    if (added >= 2) { return; }
    deck.changes.push({ number: seekThePortal, copies: 1, from: "Use the Portal" });
    SaveAllSettings();
}

// The "A" Fates' Act II Resolution cards (Act I's are in fatebots.js fateRules)
const actTwoResolutions = {
    1: { completed: "Add Navy Reprisal (15), Council Insiders (16) and Galactic Bards (17) to the Court deck. Scrap Imperial Defectors (18-19) and the 2 Lesser Regents (20-21).",
        failed: "Scrap Navy Reprisal, Council Insiders and Galactic Bards (15-17). Add Imperial Defectors (18-19) and the 2 Lesser Regents (20-21) to the Court deck." },
    2: { completed: "Gain Spirit of Freedom (24). Scrap the 2 Construction Union and 2 Admin Union (08-11).",
        failed: "Scrap Spirit of Freedom (24), the Founder of the Commonwealth title and its marker. Add the 2 Construction Union and 2 Admin Union (08-11) to the Court deck." },
    3: { completed: "Gain Prospectors (22). Scrap the Cartels (07-11) and the 2 Extortion (23-24). If Mining or Shipping Interest is in the Court discard pile, add it to the Court deck.",
        failed: "Scrap Prospectors and the Monopolies no one holds. Add the Cartels matching those Monopolies to the Court deck, and scrap the rest. Add the 2 Extortion (23-24) to the Court deck.", gain: [211] },
    4: { completed: "Add Guild Fair (16) and the 5 Guildmasters (17-21) to the Court deck. Scrap Guilds Withdraw (22).",
        failed: "Scrap Guild Fair and the Guildmasters (16-21). Add Guilds Withdraw (22) to the Court deck. Scrap Advocate's Demand.", scrapEdicts: [45] },
    5: { completed: "Add the 3 Golem Worship (17-19) to the Court deck.",
        failed: "Scrap the 3 Golem Worship (17-19). Add all the Unstable cards in the Court discard pile to the Court deck." },
    6: { completed: "Add Guilds Decry Terror (19) to the rules booklet. Add the 2 Terror Strikes (20-21) to the Court deck. Scrap Spacing Union (22) and Arms Union (23).",
        failed: "Scrap Guilds Decry Terror and the 2 Terror Strikes (19-21). Add Spacing Union and Arms Union (22-23) to the Court deck.", addEdicts: [75] },
    7: { completed: "Scrap the 2 Imperial Defectors (15-16). Add the 2 Mass Uprisings (17-18) to the Court deck.",
        failed: "Add the 2 Imperial Defectors (15-16) to the Court deck. Scrap the 2 Mass Uprisings (17-18)." },
    8: { completed: "Record the Ideals on the log. If you have The Young Light, scrap it and gain The Prophet (25); otherwise scrap The Prophet. Scrap Secret Order (26), Set Lay Doctrine (27) and Repressed Faith (28).",
        failed: "Record the Ideals on the log. Scrap the Ideal markers not on ambitions, and The Prophet. Add Secret Order to the Court deck. Replace Set Doctrine and Doctrinal Faith with Set Lay Doctrine (27) and Repressed Faith (28).",
        swap: { from: 320, to: 213 } },
    // The "B" Fates' (#284)
    9: { completed: "Add Call to Pilgrimage (05) to the Court deck. Scrap Portal Seekers (06). Build 1 Upgrade or Armor anywhere.",
        failed: "Scrap Call to Pilgrimage. Add Portal Seekers (06) to the Court deck. Place the Portal token at the recorded system. Scrap the Clues and both Clue cards." },
    10: { completed: "Gain Mind Managers (06). Add the 2 Prison Wardens (07-08) to the Court deck. Scrap the 2 Against Hegemony (09-10).",
        failed: "Scrap Mind Managers. Add the 2 Prison Wardens (07-08) and the 2 Against Hegemony (09-10) to the Court deck. Scrap the Banners not on the map.", gain: [218] },
    11: { completed: "Scrap Planet-Eater Loose (11). Log the pieces on the Breaking Worlds: they stay for Act III.",
        failed: "Add Planet-Eater Loose (11) to the Court deck. Resolve the \"all 6 Fragments\" text if you haven't. Put Breaking Worlds and the 6 Hammer tokens in the supply. Scrap Planet Hammer." },
    12: { completed: "Gain Pirate Smugglers (05). Scrap Call to Action (06) and Silver-Tongues (07). You may spend the Fuel, Material and Relics on the Hoard for Preludes; move the Hoard's resources to your board.",
        failed: "Add Pirate Fleet (03), Pirate Smugglers (05), Call to Action (06) and Silver-Tongues (07) to the Court deck. Return the Hoard's resources.", gain: [322], loseOnFail: [215] },
    13: { completed: "Gain Blight Fury (04). Add Blight Hunters (05), Blight Reapers (06) and the 3 Blight Purge (07-09) to the Court deck. Scrap Blight Panic (10) and Blight Looms (11).",
        failed: "Scrap Blight Fury, Blight Hunters, Blight Reapers and 2 Blight Purge (04-08). Add 1 Blight Purge (09), Blight Panic (10) and Blight Looms (11) to the Court deck." },
    14: { completed: "Scrap Witnesses (02), Psionic Liaisons (05) and the 2 Itinerant Empaths (06-07). Flip the Witnesses on the map to Psionic and add them to the supply.",
        failed: "Scrap Witnesses. Add Psionic Liaisons (05) and the 2 Itinerant Empaths (06-07) to the Court deck. Scrap the Witness tokens on the map." },
    15: { completed: "Add the 2 Arms Interests (05-06) to the Court deck.",
        failed: "Scrap Oath of Peace. Add Arsenal Keepers (03) to the Court deck.", loseOnFail: [216] },
    16: { completed: "Gain Warden's Levy (12). Add the 2 Feast Days (13-14) to the Court deck. Scrap Skirmishers (15) and Sworn Guardians (16).",
        failed: "Scrap Claims of Nobility and the Seat tokens not on the map, with their Lord titles. Scrap Warden's Levy and the 2 Feast Days (12-14). Add Skirmishers (15) and Sworn Guardians (16) to the Court deck." }
};

function getResolutionRules(fate, act) {
    // The Resolution card for the Act just played: { completed, failed, gain, lose, ... }
    if (act == 1) { return fateRules[fate] != null ? fateRules[fate].resolution : null; }
    return act == 2 ? actTwoResolutions[fate] || null : null;
}

function getFaithfulLeft(player) {
    // The Believer's Faithful cards left in its stack, "1" at the bottom
    const top = getCampaignPlayer(player).faithfulTop || 0;
    return Array.from({ length: top }, (unused, index) => [351 + index, 1]);
}

function getCourtDeck() {
    if (campaign.courtDeck == null) { campaign.courtDeck = { changes: [], seen: [], held: {} }; }
    return campaign.courtDeck;
}

function getBaseDeckNumbers() {
    // The Campaign Court cards: its 10 Guild cards and 5 Vox cards (not the Imperial Council)
    return campaignGuildCards.concat(campaignCourtCards.filter(card => !card.council).map(card => card.number));
}

function getDeckCount(number) {
    // Copies of a card in the Court deck, the market and the Court discard pile together
    const base = getBaseDeckNumbers().includes(Number(number)) ? 1 : 0;
    return Math.max(base + getCourtDeck().changes.filter(change => change.number == number).reduce((total, change) => total + change.copies, 0), 0);
}

function getDeckNumbers() {
    const numbers = [...new Set(getBaseDeckNumbers().concat(getCourtDeck().changes.map(change => Number(change.number))))];
    return numbers.filter(number => getDeckCount(number) > 0 && getCourtCard(number) != null);
}

function getHeldCount(number) {
    return players.reduce((total, player) => total + (player.guildCards || []).filter(held => held == number).length, 0);
}

function isInCourt(number) {
    return getCourtCount(number) > 0;
}

function getCourtCount(number) {
    // Copies in the market, a second copy under its own number (#311), and attached ones
    const base = getBaseCardNumber(number);
    return courtMarket.reduce((total, entry) => total + (getBaseCardNumber(entry.number) == base ? 1 : 0) + (entry.attached || []).filter(held => getBaseCardNumber(held) == base).length, 0);
}

function getDeckOutOfPlay(number) {
    // Copies not held, not in the market: in the Court deck or its discard pile
    return Math.max(getDeckCount(number) - getHeldCount(number) - getCourtCount(number), 0);
}

registerCampaignHook("courtPool", () => getDeckNumbers().map(getCourtCard)
    // Claims of Nobility, put back into the deck with the card it was attached to (campaign/warden.js)
    .concat(getClaims() != null && getClaims().deck ? [claimsCard] : [])
    // Armistices returned with the cards they were attached to (campaign/commonwealth.js)
    .concat(typeof getArmisticeDeckCount == "function" && getArmisticeDeckCount() > 0 ? [armisticeCard] : [])
    // Lore cards no one holds (courtcards.js)
    .concat(loreCards.filter(lore => !(campaign.scrappedLore || []).includes(lore.number) && !players.some(player => (player.lore || []).includes(lore.number))).map(lore => getLoreCourtCard(loreCourtBase + lore.number))));

registerCampaignHook("courtCardUnheld", card => {
    // The + list on a player panel (panel.js): a copy in the Court deck that no one holds. Cards
    // outside the deck, such as a Fate's setup cards, are left to panel.js
    if (getDeckCount(card.number) == 0) { return undefined; }
    return getHeldCount(card.number) < getDeckCount(card.number);
});

registerCampaignHook("courtCardFree", card => {
    // A copy left to add to the market: not already there, and not all held (market.js)
    // A lore card attached by Librarians isn't free either (campaign/fatedeals.js)
    if (card.type == "lore") { return !courtMarket.some(entry => entry.number == card.number || (entry.attached || []).includes(card.number)); }
    if (getBaseCardNumber(card.number) == armisticeNumber) { return getArmisticeDeckCount() > 0; }
    // A second copy may join the first (#311)
    return getHeldCount(card.number) + getCourtCount(card.number) < getDeckCount(card.number);
});

// What the app sees discarded: Guild cards a player no longer holds, and Vox cards secured that say
// to discard them

function isTrackedDeckCard(number) {
    // Not the Fates' protected cards (200s) or Lore in the Court (500s)
    return Number(number) < 200 || (Number(number) >= 300 && Number(number) < 400);
}

function noteCourtDiscards() {
    // At each save (campaign.js)
    if (campaign == null || campaign.act == null) { return; }
    giveMissedSetupCards();
    const deck = getCourtDeck();
    const now = {};
    // A copy secured from the market is held as the card itself (#311)
    players.forEach(player => { if ((player.guildCards || []).some(number => Number(number) >= courtCopyStep)) { player.guildCards = player.guildCards.map(getBaseCardNumber); } });
    players.forEach(player => (player.guildCards || []).filter(isTrackedDeckCard).forEach(number => { now[number] = player.number; }));
    Object.keys(deck.held || {}).forEach(number => {
        if (now[number] != null || isInCourt(number)) { return; }
        const card = getCourtCard(number);
        const owner = getPlayer(deck.held[number]);
        if (card == null || owner == null) { return; }
        // Buried, not discarded
        if (card.buryIfOutlaw && !isRegent(owner)) { return; }
        deck.seen.push({ number: Number(number), why: "Discarded by Player " + owner.number });
    });
    deck.held = now;
}

function giveMissedSetupCards() {
    // Games set up in Act II or III before the app gave those setups' Fate Guild cards (Spore Ships, #284;
    // Sycophants and the Act III ones, #291), and their Court deck cards: once
    const act = campaign.act;
    // The Act III Fates' Edicts (#292), for games set up before: once. Not their setup Outrage, which
    // would discard what's been gained since
    // Checked once more when the app carries out more of them (Rebuke of the Empaths, 2026-12-11)
    if (act >= 2 && campaign.fatesApplied === act && (campaign.fateEdictsGiven !== act || campaign.fateEdictsRechecked !== laterFateEdictsVersion)) {
        campaign.fateEdictsGiven = act;
        campaign.fateEdictsRechecked = laterFateEdictsVersion;
        campaign.edicts = campaign.edicts || [];
        players.forEach(player => ((laterFateEdicts[act] || {})[getFateNumber(player)] || []).forEach(number => { if (!campaign.edicts.includes(number)) { campaign.edicts.push(number); } }));
    }
    // Act III games are checked once more (#291, 2026-12-11: an Overlord still lacked Sycophants)
    if (act < 2 || campaign.fatesApplied !== act || (campaign.setupCardsGiven === act && (act < 3 || campaign.setupCardsRechecked === act))) { return; }
    campaign.setupCardsGiven = act;
    campaign.setupCardsRechecked = act;
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        if (state == null) { return; }
        const missing = (setupCardsByAct[act][state.fate] || []).filter(number => !(player.guildCards || []).includes(number));
        if (missing.length == 0) { return; }
        player.guildCards = (player.guildCards || []).concat(missing);
        showGuildCardsRow(player);
    });
    applySetupDeck(act);
}

function noteSecuredVox(entry, player) {
    // A Vox card that says to discard it (not bury it, or shuffle it back into the Court deck)
    const card = getCourtCard(entry.number);
    if (card == null || card.type != "vox" || card.council || !/\bDiscard (this|it\b|[A-Z])/.test(card.text)) { return; }
    getCourtDeck().seen.push({ number: card.number, why: "Secured by Player " + player.number + ": it says to discard it" });
}

// The Resolutions' changes to the Court deck

function getResolutionDeck(player, fate, act, completed) {
    // { add, scrap, keep, note } for a Fate's Resolution, or null if the app doesn't know it
    const set = (resolutionDecks[fate] || {})[act];
    if (set == null) { return null; }
    const side = completed ? set.completed : set.failed;
    const result = typeof side == "function" ? side(player) : side;
    return { add: result.add || [], scrap: result.scrap || [], keep: result.keep || [], note: result.note || null };
}

function getDeckChipHtml(number, copies, scrapped) {
    const card = getCourtCard(number);
    if (card == null) { return ""; }
    const style = card.type == "vox" ? " guild-vox" : card.resource != null ? " guild-" + card.resource : "";
    return "<span class=\"guildchip deckchip" + style + (scrapped ? " deckscrap" : "") + "\">" + (scrapped ? "" : "<i class=\"bi bi-plus-lg\"></i> ") + card.name + (copies > 1 ? " &times;" + copies : "") + "</span>";
}

function getDiscardRows() {
    // The cards that could be in the Court discard pile, the ones the app saw first: [{ number, why, kept }]
    const deck = getCourtDeck();
    const keep = new Set(players.flatMap(player => {
        const state = getCampaignPlayer(player);
        const result = getResolutionDeck(player, state.fate, campaign.act, state.completed);
        return result != null ? result.keep : [];
    }));
    const numbers = getDeckNumbers().filter(number => getDeckOutOfPlay(number) > 0);
    const why = number => (deck.seen.slice().reverse().find(item => item.number == number) || {}).why || null;
    const rows = numbers.map(number => ({ number: number, why: why(number), kept: keep.has(number) }));
    return rows.sort((a, b) => (a.why == null) - (b.why == null) || byCardName(getCourtCard(a.number), getCourtCard(b.number)));
}

function isDiscardTicked(row) {
    const ticks = getCourtDeck().ticks || {};
    return !row.kept && (ticks[row.number] != null ? ticks[row.number] : row.why != null);
}

function setDiscardTick(number, ticked) {
    const deck = getCourtDeck();
    deck.ticks = deck.ticks || {};
    deck.ticks[number] = ticked;
    SaveAllSettings();
    showIntermission();
}

function getNextDeckSize() {
    // The Guild and Vox cards in the Court deck after the Intermission: the Resolutions' changes, less
    // the discard pile scrapped and the cards players keep
    const extra = {};
    const lose = {};
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        const result = getResolutionDeck(player, state.fate, campaign.act, state.completed);
        if (result != null) { result.add.forEach(([number, copies]) => { extra[number] = (extra[number] || 0) + copies; }); }
        const rules = getResolutionRules(state.fate, campaign.act) || {};
        (rules.lose || []).concat(state.completed ? [] : rules.loseOnFail || []).forEach(number => { lose[number] = (lose[number] || 0) + 1; });
    });
    const numbers = [...new Set(getDeckNumbers().concat(Object.keys(extra).map(Number)))];
    const scrapped = getDiscardRows().filter(isDiscardTicked).length;
    return numbers.reduce((total, number) => total + Math.max(getDeckCount(number) + (extra[number] || 0) - Math.max(getHeldCount(number) - (lose[number] || 0), 0), 0), 0) - scrapped;
}

function getIntermissionDeckHtml() {
    // B. The Court deck (the user's mock-up A): what each Resolution adds and scraps, then the
    // discard pile to scrap
    const act = campaign.act;
    const players_ = players.map(player => {
        const state = getCampaignPlayer(player);
        const result = getResolutionDeck(player, state.fate, act, state.completed);
        const head = "<div class=\"deckplayer\">Player " + player.number + " &middot; " + getFate(state.fate).name + " &middot; " + (state.completed ? "completed" : "failed") + "</div>";
        if (result == null) { return head + "<div class=\"small text-secondary mb-1\">Follow its Resolution card; add or scrap its cards in the Court window.</div>"; }
        const chips = result.add.map(([number, copies]) => getDeckChipHtml(number, copies, false)).join("") + result.scrap.map(([number, copies]) => getDeckChipHtml(number, copies, true)).join("");
        const kept = result.keep.length > 0 ? "<small class=\"d-block text-secondary\">Back from the Court discard pile, if there: " + result.keep.map(number => getCourtCard(number).name).join(" and ") + ".</small>" : "";
        return head + "<div class=\"deckchips\">" + (chips || "<span class=\"small text-secondary\">No change to the Court deck.</span>") + "</div>" + kept
            + (result.note ? "<small class=\"d-block text-secondary\">" + result.note + "</small>" : "");
    }).join("");
    const rows = getDiscardRows().map(row => {
        const chip = getDeckChipHtml(row.number, 1, false).replace("<i class=\"bi bi-plus-lg\"></i> ", "");
        const note = row.kept ? "Goes back into the Court deck (a Resolution)" : row.why;
        return "<label class=\"setstep\"><input class=\"form-check-input\" type=\"checkbox\" id=\"deckDiscard_" + row.number + "\"" + (isDiscardTicked(row) ? " checked" : "") + (row.kept ? " disabled" : "")
            + " onchange=\"setDiscardTick(" + row.number + ", this.checked)\"><span>" + chip + (note ? "<small>" + note + "</small>" : "") + "</span></label>";
    }).join("");
    return "<div class=\"turnsection\"><div class=\"turnlabel\">B &middot; The Court deck</div>"
        + "<div class=\"small text-secondary mb-1\">The app keeps the Court deck, so it can offer the right cards when the Court refills. The Resolutions change it:</div>"
        + players_ + "<small class=\"text-secondary d-block mt-1\">Changes with each objective set to Completed or Failed above.</small>"
        + "<div class=\"turnlabel mt-3\">Scrap the Court discard pile</div>"
        + "<div class=\"small text-secondary mb-1\">Which cards are in it? The app ticked the ones it saw discarded. Tick any others, then put them all back in the box.</div>"
        + (rows || "<div class=\"small text-secondary\">Every Court card is in the market or held.</div>")
        + "<div class=\"decktotal\"><span>Court deck for " + actNames[act + 1] + "</span><b>" + getNextDeckSize() + " cards</b></div></div>";
}

function applyCourtDeckIntermission() {
    // Once, with the rest of the Intermission (intermission.js applyIntermission)
    const deck = getCourtDeck();
    const act = campaign.act;
    const scrapped = getDiscardRows().filter(isDiscardTicked);
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        const result = getResolutionDeck(player, state.fate, act, state.completed);
        if (result == null) { return; }
        const from = getFate(state.fate).name + ", " + actNames[act] + " " + (state.completed ? "completed" : "failed");
        result.add.forEach(([number, copies]) => deck.changes.push({ number: number, copies: copies, from: from }));
    });
    scrapped.forEach(row => deck.changes.push({ number: row.number, copies: -1, from: "Court discard pile, end of " + actNames[act] }));
    deck.seen = [];
    deck.ticks = null;
    deck.held = {};
}

function applySetupDeck(act) {
    // Cards a Fate's setup shuffles into the Court deck (Command Chaos), once
    const deck = getCourtDeck();
    players.forEach(player => {
        const fate = getCampaignPlayer(player).fate;
        const from = getFate(fate).name + ", " + actNames[act] + " setup";
        ((setupDecks[fate] || {})[act] || []).forEach(([number, copies]) => {
            if (!deck.changes.some(change => change.number == number && change.from == from)) { deck.changes.push({ number: number, copies: copies, from: from }); }
        });
    });
}

// The Court window's Court deck section (the user's mock-up B)

let courtDeckOpen = false;
let courtDeckSetup = null;

registerCampaignHook("courtWindowEnd", body => {
    if (courtSetup || campaign == null) { return undefined; }
    body.insertAdjacentHTML("beforeend", getCourtDeckHtml());
    return undefined;
});

function getCourtDeckSize() {
    return getDeckNumbers().reduce((total, number) => total + getDeckOutOfPlay(number), 0);
}

function getCourtDeckHtml() {
    const chevron = "<i class=\"bi bi-chevron-" + (courtDeckOpen ? "up" : "down") + " ms-auto\"></i>";
    const head = "<button type=\"button\" class=\"courtdeckhead\" id=\"courtDeckToggle\" onclick=\"courtDeckOpen = !courtDeckOpen; showCourtWindow()\">Court deck &middot; " + getCourtDeckSize() + " cards" + chevron + "</button>";
    if (!courtDeckOpen) { return "<div class=\"courtdeck\">" + head + "</div>"; }
    const changes = getCourtDeck().changes;
    const row = (number, from) => "<div class=\"deckrow\"><div class=\"flex-fill\">" + getDeckChipHtml(number, getDeckCount(number), false).replace("<i class=\"bi bi-plus-lg\"></i> ", "")
        + (from ? "<small class=\"d-block text-secondary\">" + from + "</small>" : "") + "</div>"
        + "<button type=\"button\" class=\"btn btn-outline-secondary btn-sm\" id=\"deckScrap_" + number + "\" onclick=\"scrapDeckCard(" + number + ")\"><i class=\"bi bi-x-lg\"></i> Scrap</button></div>";
    const added = getDeckNumbers().filter(number => changes.some(change => change.number == number && change.copies > 0));
    const base = getDeckNumbers().filter(number => !added.includes(number));
    const fromText = number => [...new Set(changes.filter(change => change.number == number && change.copies > 0).map(change => change.from))].join("; ");
    const all = courtCards.concat(campaignCourtCards.filter(card => !card.council), fateDeckCards, [205, 206, 208].map(getCourtCard)).sort(byCardName);
    const option = card => "<option value=\"" + card.number + "\">" + card.name + (card.type == "vox" ? " (Vox)" : " (" + preludeResourceNames[card.resource] + ")") + "</option>";
    const add = "<select class=\"form-select form-select-sm mt-2\" id=\"deckAdd\" aria-label=\"Add a card to the Court deck\" onchange=\"if (this.value != '') { addDeckCard(this.value); }\">"
        + "<option value=\"\">Add a card to the Court deck&hellip;</option><optgroup label=\"Guild\">" + all.filter(card => card.type == "guild").map(option).join("")
        + "</optgroup><optgroup label=\"Vox\">" + all.filter(card => card.type == "vox").map(option).join("") + "</optgroup></select>";
    const setup = campaign.act >= 2 ? (courtDeckSetup != null ? getDeckSetupHtml()
        : "<button type=\"button\" class=\"btn btn-outline-secondary btn-sm w-100 mt-2\" id=\"deckSetUp\" onclick=\"startDeckSetup()\">Set up from the Act I Resolutions&hellip;</button>"
            + "<div class=\"small text-secondary mt-1\">For a game that reached " + actNames[campaign.act] + " before the app kept the deck: choose each player's Act I Fate and whether they completed it.</div>") : "";
    return "<div class=\"courtdeck\">" + head
        + "<div class=\"small text-secondary mb-2\">The cards that can come up when the Court refills: the Campaign Court cards, with each Fate's cards. Fix it here if it doesn't match the table.</div>"
        + (added.length > 0 ? "<div class=\"deckgroup\">Added by Fates</div>" + added.map(number => row(number, fromText(number))).join("") : "")
        + "<div class=\"deckgroup\">Campaign Court</div>" + base.map(number => row(number, null)).join("")
        + add + setup + "</div>";
}

function scrapDeckCard(number) {
    if (getDeckCount(number) == 0) { return; }
    getCourtDeck().changes.push({ number: number, copies: -1, from: "Scrapped by hand" });
    SaveAllSettings();
    showCourtWindow();
}

function addDeckCard(number) {
    getCourtDeck().changes.push({ number: parseInt(number), copies: 1, from: "Added by hand" });
    SaveAllSettings();
    showCourtWindow();
}

// Setting up from the Act I Resolutions, for a game that was already past Act I

function startDeckSetup() {
    // Each Act I Fate, as kept for Restart (campaign.js). Still the same Fate: it was kept, so it was
    // completed; an "A" Fate now can only have been kept from Act I
    courtDeckSetup = {};
    players.forEach(player => {
        const fate = getCampaignPlayer(player).fate;
        const first = (campaign.firstFates || {})[player.number];
        courtDeckSetup[player.number] = first != null ? { fate: first, completed: first == fate }
            : getFate(fate).set == "A" ? { fate: fate, completed: true } : { fate: null, completed: false };
    });
    showCourtWindow();
}

function getDeckSetupHtml() {
    const aFates = fates.filter(fate => fate.set == "A");
    const rows = players.map(player => {
        const pick = courtDeckSetup[player.number];
        const select = "<select class=\"form-select form-select-sm\" id=\"deckSetupFate_" + player.number + "\" aria-label=\"Player " + player.number + "'s Act I Fate\" onchange=\"courtDeckSetup[" + player.number + "].fate = this.value == '' ? null : parseInt(this.value); showCourtWindow()\">"
            + "<option value=\"\">Choose&hellip;</option>" + aFates.map(fate => "<option value=\"" + fate.number + "\"" + (pick.fate == fate.number ? " selected" : "") + ">" + fate.name + "</option>").join("") + "</select>";
        const side = (completed, label) => "<button type=\"button\" class=\"btn btn-outline-secondary btn-sm" + (pick.completed == completed ? " active" : "") + "\" onclick=\"courtDeckSetup[" + player.number + "].completed = " + completed + "; showCourtWindow()\">" + label + "</button>";
        return "<div class=\"decksetuprow\"><span>" + getPlayerTag(player) + "</span>" + select + "<div class=\"brseg\">" + side(true, "Completed") + side(false, "Failed") + "</div></div>";
    }).join("");
    const ready = players.every(player => courtDeckSetup[player.number].fate != null);
    return "<div class=\"decksetup\"><div class=\"deckgroup\">Act I Fates</div>" + rows
        + "<div class=\"d-flex gap-2 mt-2\"><button type=\"button\" class=\"btn btn-outline-secondary btn-sm flex-fill\" onclick=\"courtDeckSetup = null; showCourtWindow()\">Cancel</button>"
        + "<button type=\"button\" class=\"btn btn-primary btn-sm flex-fill\" id=\"deckSetupApply\"" + (ready ? "" : " disabled") + " onclick=\"applyDeckSetup()\">Set up the Court deck</button></div></div>";
}

function applyDeckSetup() {
    // The Act I Resolutions' cards, in place of any set up this way before, then this Act's setup cards
    const deck = getCourtDeck();
    deck.changes = deck.changes.filter(change => !change.byHand);
    players.forEach(player => {
        const pick = courtDeckSetup[player.number];
        const result = getResolutionDeck(player, pick.fate, 1, pick.completed);
        if (result == null) { return; }
        const from = getFate(pick.fate).name + ", " + actNames[1] + " " + (pick.completed ? "completed" : "failed");
        result.add.forEach(([number, copies]) => deck.changes.push({ number: number, copies: copies, from: from, byHand: true }));
        // The cards its Resolution sends back into the Court deck, as the Intermission does
        // (fatebots.js applyResolutions): Dealmakers when the Steward failed, Guild Overseers either way
        const rules = getResolutionRules(pick.fate, 1) || {};
        const going = (rules.lose || []).concat(pick.completed ? [] : rules.loseOnFail || []).filter(number => (player.guildCards || []).includes(number));
        if (going.length > 0) {
            player.guildCards = player.guildCards.filter(number => !going.includes(number));
            showGuildCardsRow(player);
            showMessageToast("Player " + player.number, going.map(number => getCourtCard(number).name).join(" and ") + " back into the Court deck (its " + getFate(pick.fate).name + " Resolution). Do the same on the table.");
        }
    });
    applySetupDeck(campaign.act);
    courtDeckSetup = null;
    SaveAllSettings();
    showCourtWindow();
}

// Seek the Portal (F9 09, mock-up H4): "When Secured: If you control the Portal token, scrap any
// number of any ships in its system. Gain 2 Power per ship scrapped. Shuffle this card into the Court
// deck." Each player's ships and the Imperial ships there (damaged first); not Flagships
let seekPortal = null;

function getPortalSystem() {
    return getSystemIds().find(id => getTokens(id).some(token => token.kind == "portal")) || null;
}

function getPortalShipGroups(id) {
    // [{ key, label, have }]: each player's ships, then the Imperial ships
    const groups = Object.keys(getSystem(id).ships).map(Number).filter(number => getPlayer(number) != null)
        .map(number => { const ships = getShips(id, number); return { key: String(number), owner: number, have: ships.fresh + ships.damaged }; });
    const imperial = getImperial(id);
    if (imperial != null && imperial.fresh + imperial.damaged > 0) { groups.push({ key: "imperial", owner: null, have: imperial.fresh + imperial.damaged }); }
    return groups.filter(group => group.have > 0);
}

function getBotPortalScrap(player, id) {
    // Every Rival and Imperial ship, and its own beyond 1 fresh one to keep control (the mock-up)
    const scrap = {};
    getPortalShipGroups(id).forEach(group => {
        if (group.owner == player.number) { const own = getShips(id, player.number); scrap[group.key] = own.damaged + Math.max(own.fresh - 1, 0); }
        else { scrap[group.key] = group.have; }
    });
    return scrap;
}

function applySeekPortal(player, id, scrap) {
    // Damaged ships first. Players' scrapped ships leave their supply for good
    let total = 0;
    const lines = [];
    Object.entries(scrap).forEach(([key, count]) => {
        if (!(count > 0)) { return; }
        const pieces = key == "imperial" ? getImperial(id) : getShips(id, Number(key));
        const damaged = Math.min(count, pieces.damaged), fresh = Math.min(count - damaged, pieces.fresh);
        if (key == "imperial") { setImperial(id, pieces.fresh - fresh, pieces.damaged - damaged); }
        else {
            const owner = getPlayer(Number(key));
            setShips(id, owner.number, pieces.fresh - fresh, pieces.damaged - damaged);
            owner.scrappedShips = (owner.scrappedShips || 0) + fresh + damaged;
            syncPanelFromBoard(owner);
        }
        total += fresh + damaged;
        lines.push((fresh + damaged) + " " + (key == "imperial" ? "Imperial" : (Number(key) == player.number ? (player.isHuman ? "of yours" : "of its own") : "of Player " + key + "'s")));
    });
    if (total > 0) { setPlayerPower(player, player.powerValue + 2 * total); }
    seekPortal = null;
    finishVox(player, total == 0 ? "Scrapped no ships. Seek the Portal is shuffled into the Court deck."
        : "Scrapped " + total + " ship" + (total == 1 ? "" : "s") + " at " + getSystemName(id) + " (" + lines.join(", ") + "): +" + 2 * total + " Power. Seek the Portal is shuffled into the Court deck.");
}

function renderSeekPortal() {
    const state = seekPortal;
    const player = getPlayer(state.player);
    const groups = getPortalShipGroups(state.system);
    const total = Object.values(state.scrap).reduce((sum, count) => sum + count, 0);
    const row = group => "<div class=\"d-flex align-items-center justify-content-between py-1 border-bottom\"><span>" + (group.key == "imperial" ? "Imperial" : group.owner == player.number ? "Yours" : getPlayerTag(getPlayer(group.owner)) + "'s")
        + " <small class=\"text-secondary\">" + group.have + " there</small></span>" + getMoveStepper(state.scrap[group.key] || 0, "stepSeekPortal('" + group.key + "', -1)", "stepSeekPortal('" + group.key + "', 1)") + "</div>";
    document.getElementById("guildBody").innerHTML = tagPlayerNames("<div class=\"small text-muted mb-2\">" + getCourtCard(seekThePortal).text + "</div>"
        + "<p class=\"mb-2\">You control the Portal at <b>" + getSystemName(state.system) + "</b>. Scrap any of the ships there (damaged first): <b>2 Power</b> each.</p>"
        + groups.map(row).join("")
        + "<div class=\"small mt-2 mb-2\">" + (total > 0 ? "Scrap " + total + " ship" + (total == 1 ? "" : "s") + ": <b>+" + 2 * total + " Power</b>." : "No ships chosen.") + " The card is shuffled into the Court deck.</div>"
        + "<div class=\"d-flex flex-wrap gap-2\"><button type=\"button\" class=\"btn btn-outline-secondary flex-fill\" onclick=\"applySeekPortal(getPlayer(" + player.number + "), '" + state.system + "', {})\">Don't</button>"
        + "<button type=\"button\" class=\"btn btn-primary flex-fill\" id=\"seekPortalDone\"" + (total > 0 ? "" : " disabled") + " onclick=\"applySeekPortal(getPlayer(" + player.number + "), '" + state.system + "', seekPortal.scrap)\">Scrap " + total + ", gain " + 2 * total + " Power</button></div>");
}

function stepSeekPortal(key, change) {
    const group = getPortalShipGroups(seekPortal.system).find(item => item.key == key);
    if (group == null) { return; }
    seekPortal.scrap[key] = Math.min(Math.max((seekPortal.scrap[key] || 0) + change, 0), group.have);
    renderSeekPortal();
}

registerCampaignHook("voxCard", (player, card, choose, close) => {
    if (card.number != seekThePortal) { return undefined; }
    const id = getPortalSystem();
    if (id == null || getControllerFor(id, player.number) != player.number || getPortalShipGroups(id).length == 0) {
        choose(player.isHuman ? "You can't scrap any ships" : "It can't scrap any ships", id == null ? "The Portal token isn't on the map." : getControllerFor(id, player.number) != player.number ? (player.isHuman ? "You don't" : "It doesn't") + " control the Portal at " + getSystemName(id) + "." : "No ships at the Portal. Shuffle this card into the Court deck.", []);
        return true;
    }
    if (player.isHuman) {
        seekPortal = { player: player.number, system: id, scrap: {} };
        choose("", "", []);
        renderSeekPortal();
        return true;
    }
    const scrap = getBotPortalScrap(player, id);
    const total = Object.values(scrap).reduce((sum, count) => sum + count, 0);
    if (total == 0) { choose("It scraps no ships", "Only its own fresh ship to keep control of the Portal. Shuffle this card into the Court deck.", []); return true; }
    mustChoose(choose, "Scrap " + total + " ship" + (total == 1 ? "" : "s") + " at " + getSystemName(id) + ", +" + 2 * total + " Power", "Every Rival and Imperial ship there, and its own beyond 1 fresh one to keep control. The app removes them.", [{ label: "Done", run: () => applySeekPortal(player, id, scrap) }]);
    return true;
});

registerCampaignHook("voxUsable", (player, card) => {
    if (card.number != seekThePortal) { return undefined; }
    const id = getPortalSystem();
    return id != null && getControllerFor(id, player.number) == player.number && Object.values(getBotPortalScrap(player, id)).some(count => count > 0);
});

// A Faithful card in the Court (the Believer's left in its stack, F8 03-11): When Secured, draw it
// into your hand. It stays in the action deck from now on, as one taken with Teach (market.js)
registerCampaignHook("voxCard", (player, card, choose, close) => {
    const faithful = (fateDeckCards.find(item => item.number == card.number) || {}).faithful;
    if (faithful == null) { return undefined; }
    mustChoose(choose, "Draw Faithful card " + faithful + " into " + (player.isHuman ? "your" : "its") + " hand", "", [{ label: "Done", run: () => {
        drawCardIntoHand(player, makeFaithfulCard(faithful));
        addFaithfulToDeck(faithful);
        finishVox(player, "Faithful card " + faithful + " into " + (player.isHuman ? "your" : "its") + " hand");
    } }]);
    return true;
});

// A new Vox card's When Secured: done on the table, for bots too (campvox.js has the ones the app does)
registerCampaignHook("voxCard", (player, card, choose, close) => {
    if (fateDeckCards.find(item => item.number == card.number) == null) { return undefined; }
    if (player.isHuman) { choose("Carry out its When Secured on the table", "", [{ label: "Done", run: close }]); return true; }
    choose("It carries out the When Secured", "Do it for it on the table, as best helps it.", []);
    return true;
});
