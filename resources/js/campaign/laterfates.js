// Blighted Reach campaign (#85): the Fates in Acts II and III. Each "A" and "B" Fate has an Act II
// objective; in Act III "A" and "B" Fates have two grand ambitions, scored each chapter, and "C"
// Fates have a final objective. The app moves objectives where it can tell (the Imperial Trust,
// Guild cards, Weapons, ties for first...) and otherwise asks in the objectives window at the end
// of each chapter. What the app's board can count (Banners, Seats, Bunkers, Blight, control...) is counted
// there (campaign/fateboard.js).
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// laterFates[fate number]:
// act2  - { start (by player count), setup, text, auto: [{ reason, amount(player) }], ask: [{ text, per, when(player) }] }
// act3  - for "A" and "B" Fates: { setup, grand: name, conditions: [first, second] }
//         for "C" Fates: { start, setup, text, auto, ask }, a final objective
// per is the objective advance for each one counted, or a function of the player

const startAll = n => ({ 2: n, 3: n, 4: n });
const startByCount = (two, three, four) => ({ 2: two, 3: three, 4: four });
// The grand ambitions' Power on the Act III chapter track: [one fulfilled, both]
const grandAmbitionPower = { 1: [2, 4], 2: [3, 8], 3: [4, 14], 4: [5, 20] };

function countGuildSuits(player) {
    return new Set(getPlayerGuildCards(player).map(card => card.resource)).size;
}

function getAmbitionsWonThisChapter(player) {
    return getCampaignPlayer(player).ambitionsWon || 0;
}

const laterFates = {
    1: { act2: { start: startAll(22), setup: "Add Imperial Quorum (13) to the Edicts.",
            text: "<b>Expand the Empire:</b> at the end of a chapter, if First Regent, 1 for each cluster where the Empire controls any systems. <b>Ensure the Emperor's Tribute:</b> at the end of a chapter, 1 for each resource in the Imperial Trust.",
            // The clusters are counted from the board (campaign/fateboard.js)
            auto: [{ reason: "resources in the Imperial Trust (Ensure the Emperor's Tribute)", amount: () => trustResources.reduce((total, resource) => total + campaign.trust[resource], 0) },
                { reason: "clusters where the Empire controls systems (Expand the Empire)", amount: player => isFirstRegent(player) ? boardObjectiveCounts.empireClusters() : 0 }] },
        act3: { setup: "Add Imperial Sponsor (23); put the Sponsored token on the First Regent tile. Scrap Govern the Imperial Reach (03-05) and add Govern with Authority (24-26). The First Regent picks the one on top.",
            grand: "Entrench the Empire in the Reach", conditions: ["You're a Regent, and the Empire controls all Outlaw cities or there are no Outlaws.", "You're the First Regent, and the Imperial Trust has more resources than the current chapter."],
            count: player => boardGrandCounts.steward(player) } },
    2: { act2: { start: startByCount(12, 14, 16), setup: "Gain Founder of the Commonwealth (13) and the Commonwealth Ambition marker. Add Commonwealth Ambition (14) and Call for Armistice (15), with 2 Armistices (16-17) under it. Give a Member title (18-21) to each player, you too. Add Commonwealth Membership (22).",
            text: "<b>Distribute Power Fairly:</b> when the Commonwealth wins its ambition, 2 for each Member. <b>Protect Freedom:</b> at the end of a chapter, 1 for each Free city the Empire doesn't control.",
            auto: [{ reason: "Free cities the Empire doesn't control (Protect Freedom)", amount: () => boardObjectiveCounts.freeCitiesOutsideEmpire() }],
            // Distribute Power Fairly is moved when the Commonwealth wins (campaign/commonwealth.js)
        },
        act3: { setup: "Scrap Call for Armistice and add Mass Call for Armistice (26). Gain Freedom Fighters (27).",
            grand: "Secure Freedom for All", conditions: ["The Commonwealth won its ambition, and 3 Free cities aren't controlled by the Empire or a non-Member.", "The Commonwealth won its ambition, and 7 such Free cities."],
            // Counted from the Commonwealth's win and the board (campaign/commonwealth.js)
            count: player => countSecureFreedom(), why: player => getSecureFreedomWhy() } },
    3: { act2: { start: startAll(12), setup: "Put the 5 Monopoly cards (13-17) in the supply, each holding its resource's supply. Add Gain Monopolies (18), Monopoly Consent (19) and War Profiteering (20). Put the War Profiteer marker on Warlord.",
            text: "<b>Corner the Market:</b> 1 each time you gain a Monopoly from the supply. <b>...And Hold It:</b> at the end of a chapter, 1 for each Monopoly you have.",
            // The app tracks the Monopolies (campaign/monopolies.js): Corner the Market is counted in Gain Monopolies
            auto: [{ reason: "Monopolies held (...And Hold It)", amount: player => getPlayerMonopolies(player).length }] },
        act3: { setup: "Tuck the Economy card (26) under the map: Closed if you're a Regent, Open if an Outlaw. Add Closed & Open Economy (27). Put the War Profiteer marker on Warlord.",
            grand: "Escape the Reach, Content with Your Riches", conditions: ["Have any Monopolies.", "Have at least 2 Monopolies. (After scoring, scrap 1 of your Monopolies and all resources of its type.)"],
            // Counted from the tracked Monopolies; the scrap follows (campaign/monopolies.js)
            count: player => Math.min(getPlayerMonopolies(player).length, 2) } },
    4: { act2: { start: startAll(12), setup: "Add Advocate's Demand (13) and Guild Negotiations (14).",
            text: "<b>Connect with the Guilds:</b> at the end of a chapter, 1 for each different Guild suit you have. <b>Improve Your Standing:</b> at the end of a chapter, 1 for each Rival you have more Guild cards than.",
            auto: [{ reason: "different Guild suits (Connect with the Guilds)", amount: player => countGuildSuits(player) },
                { reason: "Rivals with fewer Guild cards (Improve Your Standing)", amount: player => players.filter(other => other !== player && (other.guildCards || []).length < (player.guildCards || []).length).length }] },
        act3: { setup: "Gain Guild Loyalty (24). Add Guild Supremacy (25), with its reminder (26) by the ambition boxes.",
            grand: "Consolidate Guild Supremacy", conditions: ["More different Guild suits than the current chapter.", "Guild cards (with any attached) are more than half the Court."],
            // Both checked by the app (fateboard.js); Guild Loyalty and Guild Supremacy too (acttwo.js)
            count: player => boardGrandCounts.advocate(player) } },
    5: { act2: { start: startByCount(7, 8, 9), setup: "Gain Librarians (13). Add Knowledge Set Free (14). Shuffle the extra Event card (15) into the action deck (the app adds it). Flip Sleeping Golems Awake.",
            text: "<b>Collect the Galaxy's Knowledge:</b> 2 for each lore card you secure, and 1 each time a Rival gives you a lore card in Negotiations. <b>Build the Largest Collection:</b> at the end of a chapter, 1 for each Rival you have more lore than.",
            // Lore it secures is counted as it happens (campaign/caretaker.js), and given ones (fatedeals.js)
            auto: [{ amount: player => countRivalsWithLessLore(player), reason: "for Rivals it has more Lore than (Build the Largest Collection)" }] },
        act3: { setup: "Add Golems Sate Their Appetite (21). Flip Sleeping Golems Awake.",
            grand: "Consume Dangerous Lore with the Golems, but Silence Them", conditions: ["At the end of the chapter, you have a Golem and choose to scrap 1 lore card (not Golem Hearth).", "At the end of the chapter, you choose to scrap 1 Golem."],
            // Chosen in a window of their own (campaign/caretaker.js showCaretakerScrap)
            skip: () => true } },
    6: { act2: { start: startByCount(18, 14, 12), setup: "Add Partisan Seizing (16) for everyone, with its reminder (03) by the card play area. Gain People's Hero (17).",
            text: "<b>Show Your Leadership:</b> 1 for each action card you play while you have the initiative. <b>Burnish Your Image:</b> when you clear Outrage with People's Hero, 1 for each Guild card you have.",
            // Both counted as they happen, for bots and human players (campaign/acttwo.js, #284)
        },
        act3: { setup: "Gain Sower of Division (25).",
            grand: "Form a Dominant Power Bloc", conditions: ["More Guild cards than each Rival.", "Have the initiative marker."],
            count: player => boardGrandCounts.partisan(player) } },
    7: { act2: { start: startAll(30), setup: "Shuffle Command Chaos (13) into the Court deck.",
            text: "<b>Expand the Navy's Holdings:</b> at the end of a chapter, if a Regent, 1 for each planet the Empire controls. <b>Crush the Empire's Foes:</b> while a Regent, 2 for each Outlaw piece taken as a Trophy in battle. <b>Dominate Rival Regents:</b> while a Regent, 2 for each Regent agent you capture.",
            auto: [{ reason: "planets the Empire controls (Expand the Navy's Holdings)", amount: player => isRegent(player) ? boardObjectiveCounts.empirePlanets() : 0 }],
            // Crush the Empire's Foes and Dominate Rival Regents: counted from battles and captures (campaign/acttwo.js, #284)
        },
        act3: { setup: "Add Martial Law (20), with its reminder (21) by the card play area.",
            grand: "Keep the Monopoly on Force", conditions: ["You're a Regent and control at least 9 planets.", "You're a Regent and have more Loyal ships on the map than each Rival."],
            // Checked from the board (campaign/fateboard.js)
            count: player => boardGrandCounts.admiral(player) } },
    8: { act2: { start: startByCount(20, 18, 16), setup: "Take the 5 Ideal markers. Add Set Doctrine (21). Tuck the Doctrine card (22) by the card play area: Zeal up if you have the initiative, otherwise Wisdom. Scrap Pluralistic Faith. Add Doctrinal Faith (23).",
            text: "<b>Develop the Ideals of Your Faith:</b> for each ambition you win that has an Ideal marker, 1 for each Power gained (with city bonus).",
            // The app tracks the Ideals (campaign/doctrine.js), and adds up the Power at scoring
            auto: [{ reason: "Power from ambitions won with an Ideal (Develop the Ideals of Your Faith)", amount: player => getCampaignPlayer(player).idealPower || 0 }] },
        act3: { setup: "Tuck Dominant Faith (30) in front of Doctrinal Faith. Add Breaking the Faith (31). Flip the Doctrine to the Ideal with more markers (a tie: Wisdom), and put the Ideal markers back as logged.",
            grand: "Guide the Flock", conditions: ["Two ambition markers on ambitions with Ideals.", "All three ambition markers on ambitions with Ideals."],
            // Counted at scoring from the tracked Ideals (campaign/doctrine.js)
            count: () => (campaign.flockMarkers || 0) >= 3 ? 2 : (campaign.flockMarkers || 0) >= 2 ? 1 : 0 } },

    9: { act2: { start: startAll(8), setup: "Gain a Flagship (a starport on Slipstream Drive and a city on Hull). Gain Uncovering Clues (02). The player to your right secretly writes down a planet (cluster and symbol); give them Clues to the Portal (03), the 6 Clue tokens and the Portal token.",
            text: "<b>Find the Portal:</b> 1 for each Check Clue placed (this can't complete it), and 8 when the Portal token is placed.",
            // Counted as each Clue is placed (campaign/fatehuman.js), unless two human players keep the secret between them
            ask: [{ text: "How many Check Clues were placed this chapter?", per: 1, when: player => isCluesOffTheApp(player) }, { text: "Was the Portal token placed this chapter? (1 for yes)", per: 8, when: player => isCluesOffTheApp(player) }] },
        act3: { setup: "Gain Pilgrims (08). Put 1 Seek the Portal (09) on top of the Court deck; tuck 10-11 under Pilgrims with the Portal card. Roll the event die and put a Pilgrim token on each planet of the rolled symbol.",
            grand: "See the Pilgrims Delivered", conditions: ["Control the Portal token.", "More Pilgrims on Pilgrims than the current chapter."],
            count: player => boardGrandCounts.pathfinder(player) } },
    10: { act2: { start: startAll(14), setup: "Gain a Flagship (fresh starports on Defense Array and Slipstream Drive). Make up 6 Loyal ships besides the Flagship, then scrap 4 Loyal ships. Gain Planting Banners (02), the 8 Banner tokens and Song of the Banner (04). Add Banners of Hegemony (03).",
            text: "<b>Plant Banners of the New Order:</b> at the end of a chapter, 1 for each Banner on the map, and 1 more for each if you won any ambitions.",
            auto: [{ reason: "for the Banners on the map (Plant Banners of the New Order)", amount: player => boardObjectiveCounts.banners() * (getAmbitionsWonThisChapter(player) > 0 ? 2 : 1) }] },
        act3: { setup: "Gain Happy Hosts (12).",
            grand: "Form One Body, One Mind", conditions: ["No Rival won Tyrant.", "More Banners on the map than the current chapter."],
            count: player => boardGrandCounts.hegemon(player) } },
    11: { act2: { start: startAll(12), setup: "Gain a Flagship (a fresh starport on Slipstream Drive). Gain Sycophants (02) and Hammer Fragments (03), with Planet Hammer (04) and 5 Refugees (05-09) under it. Roll the event die and put a Hammer Fragment on each planet of the rolled symbol.",
            text: "<b>Repair the Planet Hammer:</b> 1 for each Fragment taken from the map. <b>Crush a Planet into Dust:</b> 6 when you use Break World and flip a Hammer token.",
            // Counted as they're taken, by a bot or in a human player's Fate window (campaign/fateboard.js, fatehuman.js)
        },
        act3: { setup: "Put the pieces back on the Breaking Worlds. Remember: Broken World tokens make everyone Provoke Outrage.",
            grand: "Break the Worlds of the Reach", conditions: ["No Rival won Warlord, and every player has Outrage.", "No Rival won Warlord, and more buildings on Breaking Worlds than the current chapter, or no buildings on the map."],
            count: player => boardGrandCounts.planetBreaker(player) } },
    12: { act2: { start: startByCount(24, 21, 18), setup: "Gain a Flagship (fresh starports on Tractor Beam and Defense Array). Gain Pirate Hoard (02) and Pirate Fleet (03). Place 1 ship on the gate of each cluster with no Loyal ships.",
            text: "<b>Grow Your Hoard:</b> at the end of a chapter, 1 for each resource on the Hoard. <b>Embarrass Your Rivals:</b> at the end of a chapter, 2 for each resource type the Hoard has more of than each Rival.",
            // Both from the panels (cardstores.js, #304)
            auto: [{ reason: "for resources on the Hoard (Grow Your Hoard)", amount: player => getHoardCount(player) },
                { reason: "for types its Hoard has more of than each Rival (Embarrass Your Rivals with Riches)", amount: player => getHoardLeads(player).length * 2 }] },
        act3: { setup: "Shuffle 2 Rumors Spread (09-10) into the Court deck. Place 2 True and 2 False Rumor tokens face down (the True ones mark the Haven's cluster and planet symbol). Add Rumors of the Haven (11) and Sharing Rumors (12). At the end of Act III, Rivals guess the Haven's planet: a right guess is +10 for them and -10 for the Pirate; no right guess is +10 for the Pirate.",
            // Nothing to declare with fewer than 2 on the Hoard
            skip: player => getHoardCount(player) < 2,
            grand: "Laugh at Your Rivals' Folly", conditions: ["The Hoard has 2+ resources, and you truthfully declare no Rival pieces are in the Haven's system.", "The Hoard has 2+ resources, and you truthfully declare one of your pieces is there."],
            // null for a human Pirate, whose Haven the app doesn't know
            count: player => boardGrandCounts.pirate(player) } },
    13: { act2: { start: startByCount(18, 16, 14), setup: "Gain Spore Ships (02). Scrap 2 Loyal ships, then make up 8 Loyal ships on the map.",
            text: "<b>Contact an Ancient Intelligence:</b> for each ambition you win, 1 for each Blight in systems with your ships. <b>Spread the Spores:</b> 1 each time you place Blight with Spore Ships.",
            auto: [{ reason: "for Blight in systems with its ships (Contact an Ancient Intelligence)", amount: player => boardObjectiveCounts.blightWithShips(player) * getAmbitionsWonThisChapter(player) }],
            // Spawns are counted as they're placed, by a bot or in a human player's Fate window (campaign/fateboard.js, fatehuman.js)
        },
        act3: { setup: "Gain Blight Hunger (13).",
            grand: "Gorge the Blight with Bodies", conditions: ["No Rival wins Warlord.", "Blight Hunger has more pieces than the current chapter."],
            // Blight Hunger is filled by the app's Blight Crises (acttwo.js)
            count: player => boardGrandCounts.blightSpeaker(player) } },
    14: { act2: { start: startByCount(16, 14, 12), setup: "Clear all your Outrage. Gain Witnesses (02) and Well of Empathy (03). Put a Witness token on each Weapon planet (spyglass side up). Make up 8 Loyal ships.",
            text: "<b>Commit to Pacifism:</b> at the end of a chapter, 2 if you have no Trophies, and 1 if you have no Captives. <b>Spread Empathy:</b> 1 for each Psionic spent in your Prelude while Empath is declared.",
            auto: [{ reason: "no Trophies (Commit to Pacifism)", amount: player => player.trophiesValue == 0 ? 2 : 0 }, { reason: "no Captives (Commit to Pacifism)", amount: player => player.captivesValue == 0 ? 1 : 0 },
                { reason: "for Psionics spent in its Preludes while Empath was declared (Spread Empathy)", amount: player => getCampaignPlayer(player).psionicsSpent || 0 }],
            },
        act3: { setup: "Add Empathy for All (09), with its reminder (10) by the card play area. Add Reconcile with the Outraged (11) and Rebuke of the Empaths (12).",
            grand: "Demonstrate Nonviolence", conditions: ["No Trophies or Captives.", "Rivals together have more Psionics than you."],
            count: player => boardGrandCounts.pacifist(player) } },
    15: { act2: { start: startByCount(18, 16, 14), setup: "With 2 players, return the Weapons on Warlord. Clear all your Outrage, then Provoke Outrage of Weapons. Gain Oath of Peace (02) and Arsenal Keepers (03). Make up 8 Loyal ships.",
            text: "<b>Restrict the Weapons Supply:</b> at the end of a chapter, 1 for each Weapon you have. <b>Control the Arms Manufacturers:</b> at the end of a chapter, 1 for each Weapon planet you control.",
            auto: [{ reason: "Weapons held (Restrict the Weapons Supply)", amount: player => player.weaponsValue },
                { reason: "Weapon planets it controls (Control the Arms Manufacturers)", amount: player => boardObjectiveCounts.weaponPlanets(player) }] },
        act3: { setup: "Put a Ceasefire token in each cluster (Peace side up if you control any system there). With 2 players, return the Weapons on Warlord. Add Ceasefires (08), Empire Balks at Peace (09), Peace Dividends (10) and Peace Accords (11).",
            grand: "A Peaceful Reach", conditions: ["2 or more clusters at Peace.", "5 or more clusters at Peace."],
            count: () => boardGrandCounts.peacekeeper() } },
    16: { act2: { start: startAll(22), setup: "Take the 6 Seat tokens (1st-6th). Gain Claims of Nobility (02). Put the 6 Lord titles (03-08) in the supply. Add Seats & Fiefs (09) and Feudal Law (10). Make up 8 Loyal ships.",
            text: "<b>Control the Fiefs' Seats:</b> at the end of a chapter, 2 for each Seat you control. <b>Lord Over the Fiefs:</b> at the end of a chapter, 1 for each city in Fiefs you're Lord of.",
            // Both counted from the board now (campaign/fiefs.js, the user, 2026-11-28)
            auto: [{ reason: "for the Seats it controls (Control the Fiefs' Seats)", amount: player => boardObjectiveCounts.seats(player) * 2 },
                { reason: "for the cities in Fiefs it's Lord of (Lord Over the Fiefs)", amount: player => countFiefCities(player) }] },
        act3: { setup: "Put the 6 Court tokens (1st-6th) by the Court. Add Feudal Courts (18) and Lords Gain Power (19).",
            grand: "Return to the Old Ways", conditions: ["Lord of more Fiefs than each Rival.", "Control more Seats than the current chapter."],
            count: player => boardGrandCounts.warden(player) } },

    17: { act3: { start: startAll(20), setup: "With a Flagship, you may Resettle. Gain Sycophants (02). Add Reach Rejects Overlord (03). With no Outrage, you may Provoke Outrage once to place 2 ships at a planet of that type.",
            text: "<b>Rule by Fear Alone:</b> at the end of a chapter, 1 for each resource type you have that matches your Outrage. <b>Control by Fear Alone:</b> at the end of a chapter, 2 for each planet type you control that matches your Outrage.",
            auto: [{ reason: "resource types held that match its Outrage (Rule by Fear Alone)", amount: player => (player.outraged || []).filter(resource => player[resource + "Value"] > 0).length },
                { reason: "for planet types it controls that match its Outrage (Control by Fear Alone)", amount: player => boardObjectiveCounts.outragePlanetTypes(player) * 2 }] } },
    18: { act3: { start: startByCount(22, 18, 14), setup: "You may Resettle. Gain Vow of Survival (02), Building Bunkers (03) and the 9 Bunker tokens. Add Bunkers (04) and Captive Release (05).",
            text: "<b>Keep the People Safe:</b> for each ambition you win, 1 for each Captive or each Bunker, whichever is lower. <b>Protect Against the Blight:</b> 1 each time a Blight Crisis happens at a planet with a Bunker.",
            // Both counted as they happen (#292): at scoring, before Tyrant returns the Captives, and in the
            // app's Blight Crises (campaign/endofround.js)
            auto: [{ reason: "for the lower of its Captives and Bunkers, for each ambition won (Keep the People Safe)", amount: player => getCampaignPlayer(player).keepSafe || 0 },
                { reason: "Blight Crises at planets with a Bunker (Protect Against the Blight)", amount: player => getCampaignPlayer(player).bunkerCrises || 0 }] } },
    19: { act3: { start: startByCount(16, 14, 12), setup: "You may Resettle. Provoke Relic Outrage. Gain Ire of the Keepers (02). Add Rebuke of the Keepers (03). Put Relic Fence (04) on top of the Court deck. With 2 players, return the Relics on Keeper.",
            text: "<b>Subdue the Keepers:</b> after scoring, if you won Keeper or it wasn't declared, 3. <b>Shatter the Relics:</b> after scoring, if you won any ambitions, scrap any Relics you have, 2 for each.",
            auto: [{ reason: "won Keeper, or it wasn't declared (Subdue the Keepers)", amount: player => wonOrNotDeclared(player, "keeper") ? 3 : 0 },
                // A bot scraps all its Relics (#292): the app takes them off its panel
                { reason: "for the Relics it scrapped after winning an ambition (Shatter the Relics)", amount: player => scrapRedeemerRelics(player) * 2 }],
            // A human player says how many: the app takes them off the panel
            ask: [{ text: "You won an ambition: how many Relics do you scrap?", per: 2, when: player => player.isHuman && getAmbitionsWonThisChapter(player) > 0 && player.relicsValue > 0,
                reason: "Relics scrapped (Shatter the Relics)", max: player => player.relicsValue, apply: (player, answer) => setPlayerResource(player, "relics", Math.max(player.relicsValue - answer, 0)) }] } },
    20: { act3: { start: startByCount(20, 18, 16), setup: "You may Resettle. Provoke Outrage of Fuel and Material. With 2 players, return the Material and Fuel on the ambition boxes. Put the Edenguard ambition tile by Tycoon. Gain Green Vault (02) and Ire of the Tycoons (03). Add Edenguard Ambition (04).",
            text: "<b>Give Back to the Land:</b> at the end of a chapter, if you win Tyrant or it's not declared, 1 for each Material or Fuel in your Captives. <b>Guard the Reach's Splendor:</b> at the end of a chapter, if you win Edenguard or it's not declared, 1 for each Material and Fuel planet you control.",
            // Its planets from the board (#292). A bot's Green Vault the app keeps (cfates.js); a human player says
            auto: [{ reason: "Material and Fuel in its Captives, having won Tyrant or with it not declared (Give Back to the Land)",
                amount: player => !player.isHuman && wonOrNotDeclared(player, "tyrant") ? (getCampaignPlayer(player).greenVaultCounted || 0) : 0 }, { reason: "Material and Fuel planets it controls, having won Edenguard or with it not declared (Guard the Reach's Splendor)",
                amount: player => wonOrNotDeclared(player, "edenguard") ? getSystemsControlledBy(player.number).filter(id => isPlanet(id) && ["fuel", "materials"].includes(getPlanetResource(id))).length : 0 }],
            ask: [{ text: "You won Tyrant or it wasn't declared: how many Material and Fuel are in your Captives (Green Vault)?", per: 1, reason: "Material and Fuel in its Captives (Give Back to the Land)",
                when: player => player.isHuman && wonOrNotDeclared(player, "tyrant") }] } },
    21: { act3: { start: startByCount(18, 16, 14), setup: "You may Resettle. Gain Blight Society (02) and Spore Guides (03). Put the Blightkin ambition tile by Empath. Add Blightkin Ambition (04).",
            text: "<b>Live in the Garden:</b> at the end of a chapter, if you win Blightkin or it's not declared, 1 for each system you control with fresh Blight.",
            // From the board (#292), like the Guardian's planets
            auto: [{ reason: "systems it controls with fresh Blight, having won Blightkin or with it not declared (Live in the Garden)",
                amount: player => wonOrNotDeclared(player, "blightkin") ? getSystemsControlledBy(player.number).filter(id => getBlight(id).fresh > 0).length : 0 }] } },
    22: { act3: { start: startByCount(24, 21, 18), setup: "You may Resettle. Gain Catapult Overdrive (02) and Breaking Gates & Placing Passages (03). Put a Passage token on any gate (step 3 of card 03). Roll the event die and put it in the middle of the map. Place The Dead Live (04). Add Passages & the Twisted Passage (05). Put Passage Storms (06) on top of the Court deck.",
            text: "<b>Collapse the Gates:</b> for each ambition you win, 1 for each Passage token on the map. <b>Control the Twisted Passage:</b> at the end of a chapter, before scoring, 1 for each Passage token if you control the Twisted Passage.",
            // Control is checked from the board after the Crises, before the Dead Live's ships come back (campaign/gatewraith.js)
            auto: [{ reason: "for the Passages on the map (Collapse the Gates)", amount: player => boardObjectiveCounts.passages() * getAmbitionsWonThisChapter(player) },
                { reason: "for the Passages: it controls the Twisted Passage (Control the Twisted Passage)", amount: player => hasTwistedPassage() && getChapterController(twistedPassageId) == player.number ? boardObjectiveCounts.passages() : 0 }] } },
    23: { act3: { start: startByCount(12, 9, 6), setup: "You may Resettle. Gain Farseers (02), the 8 Conspiracy tokens (2 in each colour) and Conspiracies (03). Add Scoring Conspiracies (04) and Foiling Conspiracies (05).",
            text: "<b>Control the Proceedings:</b> when scoring, 1 for each correct revealed Conspiracy and each unrevealed one.",
            // A bot Conspirator's are counted by the app (grand.js)
            ask: [{ text: "How many Conspiracies were correct when revealed, or are unrevealed?", per: 1, when: player => player.isHuman },
                // Each wrong one moves the marker back 1 (Scoring Conspiracies; the Conspirator review, 2026-12-22)
                { text: "How many of your revealed Conspiracies were wrong?", per: 1, back: true, reason: "wrong Conspiracies (Scoring Conspiracies)", when: player => player.isHuman }] } },
    24: { act3: { start: startAll(6), setup: "You may Resettle. Gain Vow of Fairness (02), The Arbiter (03) and Judge's Chosen (04). Add Judge Sets Agenda (05).",
            text: "<b>Balance the Reach:</b> at the end of a chapter, 1 for each ambition where players are tied for first.",
            auto: [{ reason: "ambitions tied for first (Balance the Reach)", amount: () => campaign.tiesForFirst || 0 }] } }
};

function wonOrNotDeclared(player, ambition) {
    // This chapter: it won the ambition, or no one declared it (with no scoring, nothing was declared)
    return !(campaign.scoredAmbitions || []).includes(ambition) || (getCampaignPlayer(player).ambitionWins || []).includes(ambition);
}

function scrapRedeemerRelics(player) {
    // Shatter the Relics, for a bot that won an ambition: it scraps every Relic it has. How many
    if (player.isHuman || getAmbitionsWonThisChapter(player) == 0 || !(player.relicsValue > 0)) { return 0; }
    const count = player.relicsValue;
    setPlayerResource(player, "relics", 0);
    return count;
}

function getLaterFate(number, act) {
    const entry = laterFates[number];
    return entry == null ? null : entry["act" + act];
}

function getLaterObjectiveStart(fate, act) {
    // Act II: every "A" and "B" Fate. Act III: only "C" Fates, a final objective
    const data = getLaterFate(fate.number, act);
    return (data != null && data.start != null) ? data.start[players.length] : null;
}

function getFateSetupText(fate, act) {
    if (act == 1) { return fate.setup || ""; }
    const data = getLaterFate(fate.number, act);
    return data != null ? data.setup : "";
}

function getFateObjectiveText(fate, act) {
    if (act == 1) { return fate.objective != null ? fate.objective.text : ""; }
    const data = getLaterFate(fate.number, act);
    if (data == null) { return ""; }
    if (data.grand != null) { return "<b>Grand ambitions, " + data.grand + ":</b> (1) " + data.conditions[0] + " (2) " + data.conditions[1]; }
    return data.text;
}

// What happens during scoring, for the Act II and III objectives

registerCampaignHook("ambitionsScored", results => {
    if (campaign.act == 1) { return undefined; }
    // What was declared and who won what, for "if you won X or it wasn't declared" (the Redeemer's
    // Keeper, the Guardian's Tyrant and Edenguard, #292)
    campaign.scoredAmbitions = [...new Set(declaredAmbitions.concat(results.map(result => result.ambition)))];
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        state.ambitionsWon = (state.ambitionsWon || 0) + results.filter(result => result.player === player && result.place == 1).length;
        // Grand ambitions are scored with the ambitions, before Trophies and Captives go back (the Pacifist)
        state.nonviolent = (player.trophiesValue || 0) + (player.captivesValue || 0) == 0;
        state.ambitionWins = results.filter(result => result.player === player && result.place == 1).map(result => result.ambition);
        // The Survivalist's Keep the People Safe: now, before Tyrant returns the Captives (#292)
        if (hasFate(player, 18)) { state.keepSafe = (state.keepSafe || 0) + state.ambitionWins.length * Math.min(player.captivesValue || 0, getBunkerCount(player.number)); }
    });
    // The Judge: ambitions with a tie for first (no one placed first, and two or more placed second).
    // With 2 players the resources on the ambition boxes can tie with a player (the Judge's card, #292)
    const scored = [...new Set(results.map(result => result.ambition))];
    campaign.tiesForFirst = scored.filter(ambition => {
        const forAmbition = results.filter(result => result.ambition == ambition && (players.length == 2 || !result.player.isNeutral));
        const tied = forAmbition.filter(result => result.place == 2);
        return !forAmbition.some(result => result.place == 1) && tied.length >= 2 && tied.some(result => !result.player.isNeutral);
    }).length;
    return undefined;
});

registerCampaignHook("preludeSpent", (player, resource, count) => {
    // Spread Empathy (the Pacifist, Act II): "for each Psionic spent in your Prelude while Empath is declared"
    if (campaign == null || campaign.act != 2 || !hasFate(player, 14) || resource != "psionics" || !declaredAmbitions.includes("empath")) { return undefined; }
    const state = getCampaignPlayer(player);
    state.psionicsSpent = Math.max((state.psionicsSpent || 0) + count, 0);
    return undefined;
});

function getPortalSeekersCount(player) {
    return campaign.act == 3 && (player.guildCards || []).includes(321) && getPortalSystem() != null && getControllerFor(getPortalSystem(), player.number) == player.number ? 1 : 0;
}

function applyLaterAutoObjectives() {
    // At the end of a chapter in Acts II and III, what the app can count
    if (campaign.act == 1) { return; }
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        const data = getLaterFate(state.fate, campaign.act);
        // Act III grand ambitions the board can check (campaign/fateboard.js)
        // Portal Seekers: "In scoring, you fulfil a grand ambition if you control the Portal token"
        const seekers = getPortalSeekersCount(player);
        // The Caretaker's go with the ones it fulfils, in its own window, when it has a Golem
        if (campaign.act == 3 && hasFate(player, 5) && getGolems(player).length > 0) { return; }
        if (data != null && data.grand != null && data.count != null && data.count(player) != null) { applyGrandAmbitions(player, Math.min(data.count(player) + seekers, 2), data.why != null ? data.why(player) : null); return; }
        if (data == null || data.grand == null || hasFate(player, 5)) { applyGrandAmbitions(player, seekers); }
        if (data == null || state.objective == null || state.objective == 0) { return; }
        (data.auto || []).forEach(auto => {
            const amount = auto.amount(player);
            if (amount > 0) { advanceObjective(player, amount, amount + " " + auto.reason); }
        });
    });
}

function getLaterChapterQuestions() {
    if (campaign.act == 1) { return []; }
    const questions = [];
    players.forEach(player => {
        const state = getCampaignPlayer(player);
        const data = getLaterFate(state.fate, campaign.act);
        if (data == null) { return; }
        // Grand ambitions the board can check are scored without a question (applyLaterAutoObjectives)
        if (data.grand != null && ((data.count != null && data.count(player) != null) || (data.skip != null && data.skip(player)))) { return; }
        if (data.grand != null) {
            // Act III "A" and "B" Fates: their grand ambitions, scored with the ambitions
            const power = grandAmbitionPower[roundNumber] || grandAmbitionPower[4];
            questions.push({ player: player, grand: true, max: 2, text: "<b>" + data.grand + ":</b> how many grand ambitions did it fulfil? (1) " + data.conditions[0] + " (2) " + data.conditions[1]
                + " One is " + power[0] + " Power, both " + power[1] + ".", reason: "grand ambitions" });
            return;
        }
        if (state.objective == null || state.objective == 0) { return; }
        (data.ask || []).filter(ask => ask.when == null || ask.when(player)).forEach(ask => {
            const per = typeof ask.per == "function" ? ask.per(player) : ask.per;
            questions.push({ player: player, text: ask.text + (per != 1 ? " (" + per + " each)" : ""), reason: ask.reason || ask.text.replace(/\?.*$/, "").replace(/^.*: /, "").toLowerCase(), multiplier: per,
                max: ask.max != null ? ask.max(player) : undefined, apply: ask.apply, back: ask.back === true });
        });
    });
    return questions;
}

function applyGrandAmbitions(player, fulfilled, why = null) {
    // Every Act III grand ambition scored goes in the chapter's objectives window, 0 included (#319)
    const fate = campaign.players[player.number] != null ? getLaterFate(getCampaignPlayer(player).fate, 3) : null;
    if (campaign.act == 3 && (fulfilled > 0 || (fate != null && fate.grand != null))) {
        campaign.grandLog = (campaign.grandLog || []).filter(entry => entry.player != player.number);
        campaign.grandLog.push({ player: player.number, count: Math.min(fulfilled, 2), why: why });
    }
    if (fulfilled == 0) { return; }
    const power = (grandAmbitionPower[roundNumber] || grandAmbitionPower[4])[Math.min(fulfilled, 2) - 1];
    setPlayerPower(player, player.powerValue + power);
    showMessageToast("Player " + player.number + ": grand ambitions", (fulfilled == 1 ? "One" : "Both") + " fulfilled: +" + power + " Power");
}

function resetChapterCounts() {
    players.forEach(player => { const state = getCampaignPlayer(player); state.ambitionsWon = 0; state.ambitionWins = []; state.greenVaultCounted = 0; state.idealPower = 0; state.keepSafe = 0; state.bunkerCrises = 0; state.psionicsSpent = 0; });
    campaign.scoredAmbitions = [];
    campaign.tiesForFirst = 0;
    campaign.flockMarkers = 0;
    // Blight Hunger: after scoring, its pieces return
    campaign.blightHunger = 0;
    // Secure Freedom for All: the Commonwealth's win is for this chapter (commonwealth.js)
    campaign.commonwealthWon = false;
    campaign.commonwealthScored = null;
    campaign.grandLog = [];
}
