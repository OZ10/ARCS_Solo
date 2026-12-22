// Blighted Reach campaign (#85): bots playing towards their Act II and III objectives. Each Fate has
// a "steer" for each Act: what it changes in how the bot plays, through the levers the bot already
// has (what it needs, which actions it plans or rules out, where it moves, which ambition it leads
// with), a short list of it for its turn window, and, for Fates built around tokens the app can't
// see, what to do with them on the table. Act I is fatebots.js.
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html
//
// fateSteers[fate number][act]:
// name    - the Fate's name for the plan's tag
// notes   - "Playing towards it": what it changes, for the turn window
// keep    - { resource: need } it holds on to (2 like an ambition it's chasing, 1 a little)
// spend   - { resource: { while: ambition declared, why } } it spends in its prelude instead
// avoid   - actions it doesn't take ("battle")
// prefer  - ambitions it leads with to declare, while it holds any of what they count
// plan    - { action: { add, reason } }: more (or less) keen, and why
// move    - a reason to Move it puts first
// table   - what to do with its tokens on the table
// keepHoard - it doesn't spend or trade what's on its Pirate Hoard, and wants anything it can steal
// cannotDeclare - ambitions it can't declare
// avoidTargets  - the Free States ("free") or the Blight ("blight") it won't battle
// court(player, card, entry)     - { value, reason } a Court card is worth more (or null)
// policy(firstRegent, policy, plan) - { value, note } a Policy is worth more or less as First Regent
// target(player, rival)          - how much more it wants to battle that Rival
// extra(player)                  - a line for its turn window that depends on the game
// keep, prefer and notes can also be functions of the player

const fateSteers = {
    // The Steward (Act II): First Regent, the Empire's clusters and the Imperial Trust
    1: { 2: {
        name: "Steward",
        notes: ["<b>Wants to be First Regent</b>: the Imperial Council is worth more to it, and it stays a Regent.",
            "<b>As First Regent</b>, it enforces the Policy whose Demand fills the Imperial Trust (Ensure the Emperor's Tribute).",
            "<b>As First Regent</b>, it takes Imperial ships to clusters where the Empire controls nothing (Expand the Empire).",
            "<b>Wants the most cities</b>, to pick the Policy (Imperial Quorum)."],
        plan: player => getStewardPlan(player),
        policy: (firstRegent, policy, plan) => {
            const trust = plan.filter(item => item.kind != null && trustResources.includes(item.kind)).length;
            // Act II: each counts at the end of every chapter from now. Act III: until there's enough for its grand ambition
            const worth = campaign.act == 2 ? 1 : getTrustTotal() <= Math.min(roundNumber + 1, chaptersInAct[3]) ? 1.5 : 0.3;
            return trust > 0 ? { value: trust * worth, note: "Each resource into the Imperial Trust " + (campaign.act == 2 ? "advances its objective" : "counts for its grand ambition") } : null;
        } } },
    // The Founder (Act II): the Commonwealth, and Free cities the Empire doesn't control
    2: { 2: {
        name: "Founder",
        notes: ["<b>Won't battle the Free States</b>: each Free city the Empire doesn't control advances its objective (Protect Freedom).",
            "<b>Wants the Commonwealth to win its ambition</b>: 2 for each Member."],
        avoidTargets: ["free"],
        // Free cities of its own making (liberation.js)
        plan: player => { const free = chooseFreeBuild(player); return free != null ? { build: { add: 0.5, reason: "a Free city " + (campaign.act == 2 ? "advances its objective" : "counts for its grand ambitions") } } : {}; },
        table: "<b>Founder of the Commonwealth:</b> when it declares an ambition the Members together would win, it places the Commonwealth marker there. <b>Membership</b>, the Commonwealth Ambition's scoring and <b>Call for Armistice</b> (Edict 25) are carried out by the app; Members who are bots don't battle the Free States. <span class=\"text-secondary\">The app counts the Free cities and the Members.</span>" } },
    // The Magnate (Act II): Monopolies
    3: { 2: {
        name: "Magnate",
        notes: ["<b>Hoards the resource it holds most</b> whose Monopoly it doesn't have yet, to hold more than half of it in play and take its Monopoly (Gain Monopolies). It keeps a little of those it has.",
            "It trades the rest more readily in Summits."],
        keep: player => {
            const held = getPlayerMonopolies(player);
            const chase = getMonopolyChase(player);
            return Object.fromEntries(held.map(resource => [resource, 1]).concat(chase != null ? [[chase, 2]] : []));
        },
        extra: player => {
            const chase = getMonopolyChase(player);
            return chase != null ? "Hoarding " + getGameIcon(chase) + " " + preludeResourceNames[chase] + (getPlayerMonopolies(player).length > 0 ? ", for another Monopoly." : ".") : "";
        },
        table: "<b>Gain Monopolies</b> (Edict 20): a player with more than half of a resource type in play takes its Monopoly card from the supply. <span class=\"text-secondary\">The app works this out from the panels, and counts the Monopolies for its objective.</span>" } },
    // The Advocate (Act II): Guild suits and more Guild cards than Rivals
    4: { 2: {
        name: "Advocate",
        notes: ["<b>Wants Guild cards of suits it doesn't have</b> (Connect with the Guilds).",
            "<b>Secures and influences more</b>, to have more Guild cards than each Rival (Improve Your Standing)."],
        plan: { secure: { add: 0.5 }, influence: { add: 0.5 } },
        court: (player, card) => {
            if (card.type != "guild" || card.resource == null) { return null; }
            const suits = new Set(getPlayerGuildCards(player).map(own => own.resource));
            return suits.has(card.resource) ? null : { value: 0.5, reason: "it has no " + preludeResourceNames[card.resource] + " Guild card yet (Connect with the Guilds)" };
        },
        table: "<b>Advocate's Demand</b> (Edict 45): it demands the Guild card of a new suit it wants most; a bot Rival gives it when it's worth less than a Favor's swing. <b>Guild Negotiations:</b> Transfer Guild Support in Summit deals; it asks for Guild cards of suits it hasn't got, and consents to others' while it keeps more Guild cards. <span class=\"text-secondary\">The app carries out both.</span>" } },
    // The Caretaker (Act II): lore
    5: { 2: {
        name: "Caretaker",
        notes: ["<b>Wants lore cards</b> in the Court: each one it secures advances its objective 2 (Collect the Galaxy's Knowledge).",
            "<b>Influences and Secures more</b>: with Librarians, each card it secures brings a Lore card to the Court. It asks Rivals for lore cards in Summits."],
        // What the Court needs of it now (campaign/caretaker.js)
        plan: player => getLorePlan(player),
        table: "<b>Lore cards in the Court:</b> if one is in reach, it secures that before other cards. <b>Librarians:</b> after it secures a card, it always attaches a lore card to the card that refills the Court. <b>Knowledge Set Free:</b> Transfer Lore and Transfer Golem in Summit deals; it asks Rivals for their lore. <span class=\"text-secondary\">The app carries out both.</span>" } },
    // The Partisan (Act II): the initiative
    6: { 2: {
        name: "Partisan",
        notes: ["<b>Keen to keep or seize the initiative</b>: each card it plays while it has it advances its objective (Show Your Leadership).",
            "It seizes by Provoking Outrage of a resource it holds little of."],
        table: "<b>People's Hero:</b> when it declares an ambition, it clears 1 Outrage of a type it has more Guild cards of than each Rival. <span class=\"text-secondary\">The app carries it out.</span>" } },
    // The Admiral (Act II): a Regent, Outlaws' pieces as Trophies, Regent agents captured
    7: { 2: {
        name: "Admiral",
        notes: ["<b>Stays a Regent</b>, and battles Outlaws before Rival Regents (Crush the Empire's Foes).",
            "<b>Wants Court cards with Rival Regents' agents</b>, to capture them (Dominate Rival Regents)."],
        court: (player, card, entry) => {
            if (!isRegent(player)) { return null; }
            const agents = players.filter(other => other !== player && isRegent(other)).reduce((total, other) => total + (entry.agents[other.number] || 0), 0);
            return agents > 0 ? { value: Math.min(agents * 0.5, 1.5), reason: "it would capture " + agents + " Regent agent" + (agents == 1 ? "" : "s") + " (Dominate Rival Regents)" } : null;
        },
        table: "<b>Command Chaos</b> is in the Court deck. <span class=\"text-secondary\">The app counts the Empire's planets from its board, and asks about Trophies and captured agents at the end of the chapter.</span>" } },
    // The Believer (Act II): ambitions with Ideal markers
    8: { 2: {
        name: "Believer",
        notes: ["<b>Leads with the declared ambitions that have an Ideal marker</b>, and holds on to what they count (Develop the Ideals of Your Faith).",
            "<b>Wants Faithful cards</b> from the Court, and <b>leads with one</b> to declare an ambition it's likely to win: one with no Ideal gets the Doctrine's."],
        prefer: player => getIdealAmbitions(player),
        court: (player, card, entry) => hasFaithfulCourtCard(card, entry) ? { value: 0.75, reason: "a Faithful card for its hand, to declare ambitions with (the Ideals)" } : null,
        keep: player => Object.fromEntries(preludeResources.filter(resource => getIdealAmbitions(player).includes(preludeAmbitions[resource])).map(resource => [resource, 2])),
        extra: player => {
            const ideals = getIdealAmbitions(player);
            return ideals.length > 0 ? "Ideal markers on " + ideals.map(capitalise).join(" and ") + "." : "";
        },
        table: "<b>Set Doctrine</b> and <b>Doctrinal Faith:</b> the app tracks the Doctrine and the Ideal markers, and every player's Faithful cards follow them." } },
    // The Pathfinder (Act II): Clues to the Portal
    9: { 2: {
        name: "Pathfinder",
        notes: ["<b>Moves its Flagship</b> to planets with no Clue, to uncover the next one (Find the Portal)."],
        plan: { move: { add: 0.75 } },
        move: "its Flagship to a planet with no Clue, to uncover one there next turn",
        table: "<b>Uncovering Clues</b> (prelude): with its Flagship at a planet with no Clue, it spends 1 resource different from every planet type in that cluster. The player to its right places a Clue: a Check Clue if the cluster or the symbol is right." } },
    // The Hegemon (Act II): Banners on the map, double if it wins an ambition
    10: { 2: {
        name: "Hegemon",
        notes: ["<b>Moves its Flagship on</b>: each planet with no Banner and no Rival pieces can take one (Plant Banners).",
            "<b>Wants to win an ambition</b> this chapter: every Banner then counts double."],
        plan: { move: { add: 1 } },
        move: "its Flagship to a planet with no Banner and no Rival pieces, to plant a Banner there next turn",
        table: "<b>Planting Banners</b> (prelude): place a Banner at its Flagship's planet if there's no Banner and no Rival ships or buildings there. It can do this more than once. <span class=\"text-secondary\">The app plants them on its board and counts them at the end of the chapter.</span> <b>Song of the Banner:</b> it moves between planets with Banners as if adjacent, and once a turn each gains 2 resources there instead of a Tax, or places 2 ships there instead of a Build." } },
    // The Planet Breaker (Act II): the Planet Hammer
    11: { 2: {
        name: "Planet Breaker",
        notes: ["<b>Moves its Flagship</b> to planets with Hammer Fragments, to take them (Repair the Planet Hammer).",
            "With the Planet Hammer, it Prepares a planet it controls, then breaks it (Crush a Planet into Dust)."],
        plan: { move: { add: 0.75 }, repair: { add: 0.5 }, build: { add: 0.25 } },
        move: "its Flagship to a planet with a Hammer Fragment, to take it",
        table: "<b>Repair Hammer</b> (instead of a Repair): take a Fragment it controls and place 1 fresh ship. With all 6, it takes the Planet Hammer. <b>Prepare</b> (instead of a Build): a Hammer token at a planet it controls. <b>Break World</b> (instead of a Battle): flip a Hammer token." } },
    // The Pirate (Act II): the Hoard
    12: { 2: {
        name: "Pirate",
        notes: ["<b>Keeps its Hoard</b>: only those resources count for its objective, so it doesn't spend or trade them. It spends the ones in its slots as usual.",
            "<b>Raids more</b>, and battles Rivals holding resources first: what it steals goes on its Hoard (Grow Your Hoard)."],
        keepHoard: true,
        // Only when there's something to steal where it can fight
        plan: player => isLootInReach(player) ? { battle: { add: 0.5, reason: "Stolen resources go on its Hoard" } } : {},
        target: (player, rival) => getLootWorth(player, rival) * 1.5,
        table: "<b>Pirate Hoard:</b> resources it steals go on the Hoard, 2 keys each. <b>Pirate Fleet:</b> it can roll raid dice with no defending buildings, for resources only. <span class=\"text-secondary\">The app keeps the Hoard on its panel and counts it at the end of the chapter.</span>" } },
    // The Blight Speaker (Act II): Blight near its ships
    13: { 2: {
        name: "Blight Speaker",
        notes: ["<b>Won't battle the Blight</b>, and moves its ships to systems with Blight (Contact an Ancient Intelligence).",
            "<b>Wants to win ambitions</b>: each one counts the Blight with its ships, so enough of them stay to live through a Crisis.",
            "<b>Spawns</b> whenever its card can Build and it controls fresh Blight (Spread the Spores)."],
        avoidTargets: ["blight"],
        plan: player => isBlightSpeakerDone(player) ? {} : { move: { add: 0.5 }, build: getExtraActionUses(player, "build") > 0 ? { add: 0.75, reason: "Spawn: each Blight placed advances its objective" } : { add: 0.25 } },
        move: player => isBlightSpeakerDone(player) ? null : "ships to a system with Blight",
        table: "<b>Spore Ships:</b> its Catapults aren't ended by Blight. <b>Spawn</b> (instead of a Build): damage a fresh Blight it controls to place a damaged Blight. <span class=\"text-secondary\">The app places its Spawns on its board and counts the Blight at the end of the chapter.</span>" } },
    // The Pacifist (Act II): no Trophies or Captives; Psionics spent while Empath is declared
    14: { 2: {
        name: "Pacifist",
        notes: ["<b>No battles</b> that would take Trophies or Captives (Commit to Pacifism).",
            "<b>Keeps Psionics</b> until Empath is declared, then spends them in its prelude for an action from the lead card (Spread Empathy).",
            "<b>Leads with Empath</b> when it can, to declare it."],
        keep: { psionics: 2 },
        spend: { psionics: { while: "empath", why: "Spread Empathy: each Psionic spent in its prelude while Empath is declared advances its objective." } },
        avoid: ["battle"],
        prefer: ["empath"],
        plan: { secure: { add: 0.5 }, influence: { add: 0.5 } } } },
    // The Peacekeeper (Act II): Weapons and Weapon planets
    15: { 2: {
        name: "Peacekeeper",
        notes: ["<b>No battles</b>, and <b>can't declare Warlord</b> or enforce or change to War (Oath of Peace).",
            "<b>Keeps its Weapons</b> (Restrict the Weapons Supply), and moves to Weapon planets to control them."],
        keep: { weapons: 2 },
        avoid: ["battle"],
        cannotDeclare: ["warlord"],
        // A Tax that takes a Weapon counts every chapter it keeps it
        plan: player => ({ move: { add: 0.5 }, ...(getCitiesToTax(player)[0] == "weapons" ? { tax: { add: 0.5, reason: "a Weapon for its Fate (Restrict the Weapons Supply)" } } : { build: { add: 0.25 } }) }),
        move: "ships to a Weapon planet, to control it",
        policy: (firstRegent, policy) => policy == "war" ? { value: -10, note: "Its Oath of Peace: it can't enforce or change to War" } : null,
        table: "<b>Oath of Peace:</b> it returns any Trophies except Blight, and gains no Power from Warlord. <b>Arsenal Keepers:</b> the Weapons it takes go there, frozen, 2 keys each. <span class=\"text-secondary\">The app does both.</span>" } },
    // The Warden (Act II): Seats and Fiefs
    16: { 2: {
        name: "Warden",
        notes: ["<b>Moves to clusters with no Seat</b>, and Claims Fiefs over its Loyal cities (Control the Fiefs' Seats).",
            "<b>Builds cities</b> and taxes more: Claim Fief is instead of a Tax."],
        // While Claims of Nobility is in the Court or with a Rival, it can't claim: it goes after the card
        // it's attached to (campaign/warden.js)
        plan: player => isClaimsHolder(player)
            ? { tax: { add: getClaimPlaces(player).length > 0 ? 0.5 : 0.25, reason: "Claim Fief: a Seat above a Loyal city" }, build: { add: 0.25 }, move: { add: 0.25 } }
            : { ...(getClaimsHost() != null ? { influence: { add: 0.5, reason: "Claims of Nobility is in the Court" }, secure: { add: 0.75, reason: "Claims of Nobility is in the Court" } } : {}), build: { add: 0.25 }, move: { add: 0.25 } },
        move: "ships to a cluster with no Seat",
        table: "<b>Claim Fief</b> (instead of a Tax): place a Seat above one of its Loyal cities in a cluster with no Seat. <b>Seats &amp; Fiefs</b> and <b>Feudal Law:</b> <span class=\"text-secondary\">the app tracks the Fiefs and Vassals on its board, lets Lords tax any city in their Fiefs, and adds Feudal Law's Outrage after a battle.</span>" } },
};

// Act III: the "A" and "B" Fates' grand ambitions, and the "C" Fates' final objectives. Many carry
// on from Act II. deny is an ambition no Rival may win: it never declares it, and chases it once a
// Rival does. tieOnly (the Judge) stops adding to an ambition once it's tied for first
const actThreeSteers = {
    1: { ...fateSteers[1][2],
        notes: ["<b>Stays a Regent</b>, battles Outlaws above all, and takes Imperial ships to their cities (Entrench the Empire, 1).",
            "<b>Wants to be First Regent</b>, and enforces the Policy that fills the Imperial Trust (2)."],
        target: (player, rival) => isRegent(rival) ? 0 : 1 },
    2: { ...fateSteers[2][2],
        notes: ["<b>Won't battle the Free States</b>: Free cities count for both grand ambitions (Secure Freedom for All).",
            "<b>Wants the Commonwealth to win its ambition.</b>"],
        table: "<b>Freedom Fighters:</b> Incite Revolt (instead of a Battle) in a system with a fresh Free city. <b>Mass Call for Armistice</b> (Edict 26): the Member with the least Power, then the Founder, may attach an Armistice; a bot does when a Rival Member threatens its pieces or the Free cities. <span class=\"text-secondary\">The app carries it out, and counts both grand ambitions.</span>" },
    3: { ...fateSteers[3][2],
        notes: ["<b>Hoards the two resources it holds most</b>, to keep at least 2 Monopolies (Escape the Reach, 1 and 2).", "It trades the rest more readily in Summits."],
        keep: player => Object.fromEntries(preludeResources.filter(resource => player[resource + "Value"] > 0)
            .sort((a, b) => player[b + "Value"] - player[a + "Value"]).slice(0, 2).map(resource => [resource, 2])),
        extra: player => {
            const kept = Object.keys(actThreeSteers[3].keep(player));
            return kept.length > 0 ? "Hoarding " + kept.map(resource => getGameIcon(resource) + " " + preludeResourceNames[resource]).join(" and ") + "." : "";
        },
        table: "<b>The Economy card:</b> Closed while it's a Regent (other Regents can't tax cities the Empire controls without that Monopoly), Open as an Outlaw (Loyal cities can be taxed more than once a turn; the Magnate's Rival and Free ones too). <span class=\"text-secondary\">The app applies it to every Tax.</span>" },
    4: { ...fateSteers[4][2],
        notes: ["<b>Wants Guild cards of suits it doesn't have</b>, and more Guild cards than before (Consolidate Guild Supremacy).", "<b>Secures and influences more.</b>"],
        table: "<b>Guild Supremacy:</b> Guild cards count twice for ambitions, for everyone. <b>Guild Loyalty:</b> Provoking Outrage doesn't discard its Guild cards. <span class=\"text-secondary\">The app counts both, and checks its grand ambitions at the end of the chapter.</span>" },
    5: { ...fateSteers[5][2],
        notes: ["<b>Keeps its Golems</b>, to scrap at the ends of chapters: it only spends one that stays with it, or that it doesn't need (Silence Them).", "<b>Secures Lore cards</b>, to have one to scrap (Consume Dangerous Lore)."],
        table: "<b>Golems Sate Their Appetite</b> (Edict 10): each player scraps 1 Guild card for each Awake Golem they have. <b>At the end of a chapter</b> it may scrap 1 Lore card, and then 1 Golem. <span class=\"text-secondary\">The app carries out both.</span>" },
    6: { ...fateSteers[6][2],
        notes: ["<b>Wants Guild cards</b>: more than each Rival (Form a Dominant Power Bloc, 1).", "<b>Keen to hold the initiative at the end of a chapter</b> (2): on its last turn it seizes or surpasses for it."],
        plan: { secure: { add: 0.5 } },
        court: (player, card) => {
            if (card.type != "guild") { return null; }
            const count = other => getPlayerGuildCards(other).filter(own => own != null && own.type == "guild").length;
            const ahead = players.filter(other => other !== player && !other.isNeutral).every(other => count(other) < count(player));
            return { value: ahead ? 0.25 : 0.75, reason: "a Guild card, for more than each Rival (Form a Dominant Power Bloc)" };
        },
        table: "<b>Sower of Division:</b> when it takes the initiative by Surpassing, it puts an agent on the empty Outrage slot of the Rival leading on Power, the resource they need most. <span class=\"text-secondary\">The app carries it out.</span>" },
    7: { name: "Admiral",
        notes: ["<b>Stays a Regent</b>, and moves and builds to control more planets (Keep the Monopoly on Force, 1).",
            "<b>Builds ships, and battles Rival Regents less</b>, to have more Loyal ships than each Rival (2)."],
        plan: { build: { add: 0.5, reason: "More Loyal ships than each Rival" }, move: { add: 0.25 } },
        target: (player, rival) => isRegent(rival) ? -0.5 : 0,
        table: "<b>Martial Law:</b> Regents other than it, without Imperial Officers or Rogue Admirals, can't take actions with Imperial ships, and the Empire's gates end their Catapult moves. A First Regent among them doesn't control the Empire's systems for ambitions and objectives. <span class=\"text-secondary\">The app applies it on its board.</span>" },
    8: { ...fateSteers[8][2],
        notes: ["<b>Leads with the declared ambitions that have an Ideal marker</b>, to put its markers on them (Guide the Flock).",
            "<b>Leads with a Faithful card to declare</b> an ambition with an Ideal, or one that gets the Doctrine's, whatever it holds: the markers count, whoever wins.", "<b>Wants Faithful cards</b> from the Court."],
        table: "<b>Dominant Faith:</b> a non-Faithful card can't declare an ambition with an Ideal. <b>Breaking the Faith:</b> a Rival who destroys its Loyal city may take an Ideal off. <span class=\"text-secondary\">The app applies both.</span>" },
    9: { name: "Pathfinder",
        notes: ["<b>Asks each turn whether it controls the Portal.</b> If not, it moves its Flagship there (See the Pilgrims Delivered, 1).",
            "Once it does, <b>it moves to the Pilgrims</b>, to guide them onto Pilgrims (2)."],
        plan: { move: { add: 0.75 } },
        move: player => player.steerAnswers != null && player.steerAnswers.portal === true
            ? "ships to the Pilgrims, to guide them onto Pilgrims (its Flagship stays at the Portal)"
            : "its Flagship towards the Portal, to control it",
        table: "<b>Pilgrims:</b> it moves them a step at a time towards the Portal, then delivers them. <b>Seek the Portal</b> (Vox): whoever secures it scraps ships at the Portal for 2 Power each. <span class=\"text-secondary\">The app does both on its board.</span>" },
    10: { ...fateSteers[10][2], deny: "tyrant",
        notes: ["<b>Never declares Tyrant</b>, and chases it once a Rival does, so no Rival wins it (Form One Body, One Mind, 1).",
            "<b>Moves its Flagship on</b> to plant more Banners (2)."],
        table: "<b>Planting Banners</b> and <b>Song of the Banner:</b> as in Act II. <b>Happy Hosts:</b> instead of a Secure, it captures the damaged ships (not its own) where it controls." },
    11: { ...fateSteers[11][2], deny: "warlord",
        notes: ["<b>Never declares Warlord</b>, and chases it once a Rival does (Break the Worlds of the Reach, 1 and 2).",
            "<b>Moves its Flagship</b> to break more worlds, with the most Rival and Free buildings."],
        table: "<b>Prepare</b> (instead of a Build) and <b>Break World</b> (instead of a Battle) with its Planet Hammer, as in Act II. Rivals there may battle it first." },
    12: { ...fateSteers[12][2],
        notes: ["<b>Keeps its Hoard</b>, and spends the resources in its slots as usual (Laugh at Your Rivals' Folly, 1 and 2).",
            "<b>Raids</b> Rivals holding resources first."],
        table: "<b>Rumors of the Haven:</b> the Haven stays secret. Follow the cards.",
        // Robbing Rivals for its Hoard, and those with pieces in its Haven's system (not said on screen)
        target: (player, rival) => getLootWorth(player, rival) * 1.5 + (isInPirateHaven(player, rival) ? 1 : 0) },
    13: { ...fateSteers[13][2], deny: "warlord",
        notes: ["<b>Never declares Warlord</b>, and chases it once a Rival does (Gorge the Blight with Bodies, 1).",
            "<b>Feeds its Blight Hunger</b>: it moves ships to the Blight until the next Crises would destroy enough pieces, and prefers Crises to Edicts then (2). It won't battle the Blight.",
            "<b>Uses Blight Fury</b>: Anger instead of a Battle when its Crises would feed its Blight Hunger or hurt its Rivals most, and it moves and repairs Blight it controls to feed more."],
        plan: player => ({ ...(getHungerNeed() > 0 ? { move: { add: 0.5 } } : {}),
            ...(getExtraActionUses(player, "battle") > 0 ? { battle: { add: 0.75, reason: "Anger: Blight Crises in one cluster" } } : {}),
            ...(getDamagedBlightToRepair(player) > 0 ? { repair: { add: 0.5, reason: "fresh Blight deals 3 hits in a Crisis, for its Blight Hunger" } } : {}) }),
        move: () => getHungerNeed() > 0 ? "ships to the Blight, to feed its Blight Hunger" : null,
        table: "<b>Blight Hunger:</b> the pieces each Blight Crisis destroys go on it. <span class=\"text-secondary\">The app counts them in the Crises, and checks its grand ambitions at the end of the chapter.</span>" },
    14: { ...fateSteers[14][2],
        notes: ["<b>No battles</b> (Demonstrate Nonviolence, 1).", "<b>Spends its Psionics</b> in its prelude, so its Rivals hold more than it does (2)."],
        keep: {}, prefer: [],
        spend: { psionics: { why: "Demonstrate Nonviolence: its Rivals together should hold more Psionics than it does." } },
        table: "<b>Empathy for All:</b> whoever harms anything at a planet matching a resource they have Provokes Outrage of that type. <b>Rebuke of the Empaths</b> (Edict 60): with Empath declared, everyone discards resources matching their Outrage, and those with no Psionic Outrage gain 1 Psionic. <span class=\"text-secondary\">The app applies both.</span> <b>Reconcile with the Outraged:</b> Forgive in Summit deals; a bot that calls a Summit Forgives the Rival whose Favor is worth most, with a Psionic it can spare, and an Outraged bot asks to be Forgiven. <span class=\"text-secondary\">The app carries it out.</span>" },
    15: { ...fateSteers[15][2],
        notes: ["<b>No battles</b>, and <b>can't declare Warlord</b> or enforce or change to War (Oath of Peace).",
            "It keeps its ships spread over the clusters, to hold them at Peace (A Peaceful Reach)."],
        move: "ships to a cluster with none of its ships, to hold it at Peace",
        table: "<b>Ceasefires:</b> a Ceasefire token in each cluster, on the app's board. To battle in a cluster at Peace, a player spends 1 Weapon and flips it to War: bots only plan battles there with a Weapon, and the app flips it after the battle. <b>Broker Peace</b> (in Summits): it flips clusters to Peace where players with 2 or more systems agree, or for a Favor. <b>Peace Dividends</b> (Edict 35): 2 Power for each system controlled at Peace. <b>Empire Balks at Peace</b> (Edict 34): with the Policy at War, the First Regent may flip one to War. <span class=\"text-secondary\">The app carries out all of them.</span>" },
    16: { ...fateSteers[16][2],
        notes: ["<b>Moves to clusters with no Seat</b>, Claims Fiefs and builds cities, as in Act II (Return to the Old Ways)."],
        table: "<b>Feudal Courts:</b> when it influences an empty card, it places the Court token of its own Fief there (or one where it's a Vassal), so only that Fief's Lord and Vassals can contest it. <b>Lords Gain Power</b> (Edict 80): each Lord gains 3 Power, and a bot Lord secures the card with its Court token when it can, or else influences it if it wants it. <span class=\"text-secondary\">The app carries out both.</span>" },
    // "C" Fates: a final objective
    17: { name: "Overlord",
        notes: ["<b>Keeps resources of the types it's Outraged on</b> (Rule by Fear Alone).",
            "<b>Moves to planets of those types</b>, to control them (Control by Fear Alone).",
            "Reach Rejects Overlord costs it more Power for each Outrage."],
        keep: player => Object.fromEntries((player.outraged || []).map(resource => [resource, 2])),
        plan: { move: { add: 0.5 } },
        move: player => (player.outraged || []).length > 0
            ? "ships to a " + (player.outraged || []).map(resource => preludeResourceNames[resource].toLowerCase()).join(" or ") + " planet, to control it"
            : null },
    18: { name: "Survivalist", cannotDeclare: ["tyrant"],
        notes: ["<b>Can't declare Tyrant</b> (Vow of Survival).",
            "<b>Builds Bunkers</b> and raids for Captives: each ambition it wins counts the lower of the two (Keep the People Safe)."],
        plan: { build: { add: 0.5, reason: "Building Bunkers: scrap 1 agent, capture 1 from a Rival's supply" }, battle: { add: 0.25 } },
        table: "<b>Building Bunkers</b> (instead of a Build): scrap 1 agent and capture 1 from a Rival's supply. Bunkers are Tough and take no slot. <span class=\"text-secondary\">The app places its Bunkers on its board and counts them at the end of the chapter.</span>" },
    19: { name: "Redeemer", deny: "keeper",
        notes: ["<b>Can't declare Keeper</b>, and chases it once a Rival does (Subdue the Keepers).",
            "<b>Keeps Relics</b>, to scrap them after winning an ambition (Shatter the Relics)."],
        keep: { relics: 2 },
        table: "<b>Rebuke of the Keepers</b> (Edict 70): <span class=\"text-secondary\">the app resolves it with the Edicts.</span>" },
    20: { name: "Guardian", cannotDeclare: ["tycoon"], deny: "tyrant",
        notes: ["<b>Can't declare Tycoon</b>: with a Tycoon card it asks whether it controls the most Fuel and Material planets, and if so declares <b>Edenguard</b> (Guard the Reach's Splendor).",
            "<b>Moves to Fuel and Material planets</b>, and wants Fuel and Material: each it takes goes in its Captives (Green Vault), and counts at every chapter end while Tyrant isn't declared (Give Back to the Land).",
            "<b>Never declares Tyrant</b>, which would send them back to the supply, and chases it once a Rival does."],
        keep: { fuel: 2, materials: 2 },
        prefer: player => player.steerAnswers != null && player.steerAnswers.edenguard === true ? ["tycoon"] : [],
        plan: { move: { add: 0.5 } },
        move: "ships to a Fuel or Material planet, to control it",
        table: "<b>Green Vault:</b> each Material and Fuel it takes goes in its Captives; the app says when. They go back to the supply when Tyrant is scored." },
    // It keeps Psionic for Blight Society: without one, a Blight Crisis damages its ships in the systems with
    // fresh Blight it holds, and they no longer count for Live in the Garden (the Naturalist review, 2026-12-22)
    21: { name: "Naturalist", avoidTargets: ["blight"], keep: { psionics: 2 },
        notes: ["<b>Declares Blightkin</b> instead of Empath when it controls the most systems with fresh Blight (Live in the Garden).",
            "<b>Won't battle the Blight</b>, and moves its ships to systems with fresh Blight.",
            "<b>Keeps Psionic</b> for Blight Society, to stop the Blight Crises where its ships are."],
        prefer: player => player.steerAnswers != null && player.steerAnswers.blightkin === true ? ["empath"] : [],
        plan: player => ({ move: { add: 0.5 }, build: { add: 0.25 }, ...(getDamagedBlightToRepair(player) > 0 ? { repair: { add: 1, reason: "Blight Society: fresh Blight in a system it controls counts for its objective" } } : {}) }),
        move: "ships to a system with fresh Blight, to control it",
        table: "<b>Spore Guides:</b> Seed (instead of a Build) places a damaged Blight. <b>Blight Society:</b> it repairs and moves Blight it controls, and scraps 1 agent for each action that damages or destroys Blight. <span class=\"text-secondary\">The app carries out both.</span>" },
    22: { name: "Gate Wraith",
        notes: ["<b>Moves more</b>: it Catapults from a planet into its cluster's gate to collapse it (Collapse the Gates), while it has another starport, or with a Rival's starport it controls.",
            "<b>Moves to the Twisted Passage</b> to control it at the end of the chapter."],
        plan: { move: { add: 0.75 } },
        move: "ships to collapse a gate, or to the Twisted Passage",
        table: "<b>The app tracks the Twisted Passage:</b> Passages, the event die (rerolled when ships leave it) and The Dead Live's ships are on its board." },
    23: { name: "Conspirator",
        notes: ["<b>Places Conspiracies</b>: when it would declare, it places a face-down Conspiracy instead of a marker, for the player it predicts will come first. The app keeps who it's for secret.",
            "Each one still face down when scoring, or right when revealed, advances its objective."],
        extra: player => getConspiracyLine(player),
        table: "<b>Conspiracies:</b> place any Conspiracy token face down, without looking at its colour. <b>Foiling:</b> tap <b>Foil a Conspiracy</b> on its panel." },
    24: { name: "Judge", tieOnly: true, prefer: () => getJudgeTiesToDeclare(),
        extra: () => getJudgesChosen() != null ? "Judge's Chosen: Player " + getJudgesChosen().number + "." : "",
        notes: ["<b>Chases ties for first</b>: it stops adding to an ambition once it's tied for first, and spends what it has beyond that (Balance the Reach).",
            "<b>Declares ambitions where players are tied for first</b>, whoever they are, and no others."],
        table: "<b>The Arbiter:</b> at the start of scoring it may give resources to Rivals to make ties. <b>Judge's Chosen:</b> give it to the Rival with the least Power." }
};
Object.entries(actThreeSteers).forEach(([fate, steer]) => {
    fateSteers[fate] = fateSteers[fate] || {};
    fateSteers[fate][3] = steer;
});

// Act I: the "A" Fates. Their cards and powers are in fatebots.js; these steer the bot's everyday
// play towards the objective. drive is when its Fate pays for winning ambitions: it declares more
// readily and leads with the ambitions it would win (only those driveAmbition allows)
const driveNote = "<b>Keen to declare and win ambitions</b>";
const actOneSteers = {
    1: { name: "Steward", drive: player => isFirstRegent(player),
        notes: player => [isFirstRegent(player) ? driveNote + ": as First Regent, each ambition it wins advances its objective by the Power gained (Consolidate Your Imperial Power)."
            : "<b>Wants to be First Regent</b>: the Imperial Council is worth more to it. Only as First Regent do the ambitions it wins count.",
            "<b>Stays a Regent.</b>"],
        plan: player => isFirstRegent(player) ? {} : { influence: { add: 0.25 } } },
    // Keen as a Regent too: Parade Fleets makes it an Outlaw when it declares (#298)
    2: { name: "Founder", drive: player => !isRegent(player) || (player.guildCards || []).includes(207),
        notes: player => isRegent(player)
            ? ["<b>Wants to be an Outlaw</b>: Parade Fleets lets it leave the Empire when it declares an ambition."]
            : [driveNote + ": as an Outlaw, each one it wins advances its objective by 3 (Inspire Confidence in the Cause).",
                "<b>Moves to take systems</b>: at the end of a chapter each system it controls advances it 1 (Defy the Empire's Grip)."],
        plan: player => isRegent(player) ? {} : { move: { add: 0.5 } },
        move: player => isRegent(player) ? null : "ships to a system with no Rival or Imperial ships, to control it" },
    3: { name: "Magnate",
        notes: ["<b>Trades in Summits</b>: each resource or Favor a Rival gives it advances its objective by 2, so it calls a Summit for any good deal (Close Deals with Rivals).",
            "<b>Gathers resources</b> to trade, and exports 3 at a time when it can (Export to the Galactic Core)."],
        plan: { tax: { add: 0.25, reason: "Resources to trade in Summits and to export" } } },
    4: { name: "Advocate", drive: player => (player.guildCards || []).includes(205),
        notes: player => (player.guildCards || []).includes(205)
            ? [driveNote + ": with Guild Overseers it can only use Guild card actions while it's 1st or 2nd in a declared ambition.",
                "<b>Secures Guild cards</b> whose Prelude discards them: each one used advances its objective by 3 (Prove Yourself to the Overseers)."]
            : ["<b>Secures Guild cards</b>, for their Preludes."],
        plan: { secure: { add: 0.25 } } },
    5: { name: "Caretaker", drive: player => (getCampaignPlayer(player).golems || 0) > 0,
        notes: player => ((getCampaignPlayer(player).golems || 0) > 0 ? [driveNote + ": each one it wins advances its objective by 2 for each Golem it has (Find the Golems)."] : [])
            .concat("<b>Goes after the Golems</b>: it moves its ships to gates with Golems, and Awakens the ones it controls on the board.",
                "<b>Spends Golems</b> in its prelude when no Rival has room to take one, when that completes its objective, or at the end of the Act: each one advances it by 2 (Use the Golems)."),
        plan: { move: { add: 0.25 } },
        move: "ships to a gate with a Golem, to control it and Awaken it" },
    6: { name: "Partisan", drive: () => true, driveAmbition: (player, ambition) => !getAmbitionOutrage(player, ambition),
        notes: [driveNote + " where it has no Outrage of that ambition's resource: each one it wins advances its objective by 2 (Appeal to Your Supporters).",
            "<b>Keen to get the initiative</b>: each time advances its objective by 1 (Sow Division). It seizes by Provoking Outrage of a resource it holds little of."] },
    7: { name: "Admiral", drive: player => isRegent(player),
        notes: [driveNote + ": while it's winning one, each Imperial ship placed advances its objective (Prove Yourself as a New Admiral).",
            "<b>Battles alongside Imperial ships</b> as a Regent, Outlaws first: each Trophy advances its objective (Demonstrate the Navy's Might).",
            "<b>Stays a Regent</b>, and as First Regent likes Requisition Ships (2 more Imperial ships)."],
        plan: player => isRegent(player) ? { battle: { add: 0.5, reason: "Trophies taken alongside Imperial ships advance its objective" } } : {},
        policy: (firstRegent, policy) => policy == "escalation" ? { value: 1, note: "Imperial ships placed while it's winning an ambition advance its objective" } : null },
    8: { name: "Believer", drive: () => true,
        notes: [driveNote + ": each one it wins advances its objective by the action pips on its top Faithful card, or 10 with the stack empty (Spread the Good Word).",
            "<b>Teaches</b> instead of an Influence, for a lower Faithful card on top: it plays Influence more while it can."],
        plan: player => canTeachNow(player) ? { influence: { add: 0.75, reason: "Teach: a lower Faithful card on top advances its objective more" } } : {} }
};
Object.entries(actOneSteers).forEach(([fate, steer]) => {
    fateSteers[fate] = fateSteers[fate] || {};
    fateSteers[fate][1] = steer;
});

function getAmbitionOutrage(player, ambition) {
    // The Partisan: Outrage of a resource this ambition counts (fatebots.js ambitionOutrageResources)
    return (ambitionOutrageResources[ambition] || []).some(resource => (player.outraged || []).includes(resource));
}

// How much more likely (%) a driven bot is to declare an ambition it could place in
const driveDeclareBonus = 25;

function isDriven(player, ambition) {
    const steer = getSteer(player);
    if (steer == null || steer.drive == null || !steer.drive(player)) { return false; }
    return ambition == null || steer.driveAmbition == null || steer.driveAmbition(player, ambition);
}

registerCampaignHook("declareBonus", (player, ambition) => isDriven(player, ambition) ? driveDeclareBonus : undefined);

function getDrivePrefer(player) {
    // A driven bot leads with an ambition it would place in, best place first
    const steer = getSteer(player);
    const ambitionsNow = ["tycoon", "tyrant", "warlord", "keeper", "empath"].filter(ambition => isDriven(player, ambition));
    return ambitionsNow.map(ambition => ({ ambition: ambition, place: getAmbitionPlacePoints(player, ambition, ambitionResources[ambition](player)) }))
        .filter(item => item.place > 0).sort((a, b) => b.place - a.place).map(item => item.ambition);
}

// #298: how much each Fate cares about ambitions in Act II and III (resources/cards/BR_fate_focus.md).
// "keen" declares more readily, "low" only when likely first and chases only those, "contest" the
// same but chases it whoever declared it, "never" doesn't declare or chase it. Act I uses drive.
// Each steer's ambitions(player, ambition) says; without one an "A" or "B" Fate is "low", a "C" Fate
// "never". A bot that needs Power plays its ambitions as the base game
const fateAmbitionStances = {
    2: { 2: () => "normal", 3: () => "normal" },
    6: { 2: player => typeof getPeoplesHeroTypes == "function" && getPeoplesHeroTypes(player).length > 0 ? "keen" : "low" },
    8: { 2: (player, ambition) => getIdeal(ambition) != null || placesIdealNow(player, playedCardList[0], ambition) ? "keen" : "low",
        3: (player, ambition) => getIdeal(ambition) != null || placesIdealNow(player, playedCardList[0], ambition) ? "keen" : "low" },
    10: { 2: player => leadsDeclaredAmbition(player) ? "low" : "keen" },
    13: { 2: player => boardObjectiveCounts.blightWithShips(player) > 0 ? "keen" : "low" },
    14: { 2: (player, ambition) => ambition == "empath" ? "normal" : "low" },
    18: { 3: player => Math.min(player.captivesValue || 0, getBunkerCount(player.number)) > 0 ? "keen" : "never" },
    19: { 3: player => leadsDeclaredAmbition(player) ? "never" : "keen" },
    20: { 3: (player, ambition) => ["tyrant", "tycoon", "edenguard"].includes(ambition) ? "contest" : "never" },
    21: { 3: (player, ambition) => ["empath", "blightkin"].includes(ambition) ? "contest" : "never" },
    22: { 3: () => getPassageGates().length > 0 ? "keen" : "never" },
    23: { 3: () => "normal" },
    // The Judge: only where players are tied for first and it isn't declared yet (Balance the Reach)
    24: { 3: (player, ambition) => getJudgeTiesToDeclare().includes(ambition) ? "keen" : "never" }
};

function leadsDeclaredAmbition(player) {
    // It's likely to win an ambition already declared (the Hegemon and the Redeemer want just one)
    return declaredAmbitions.some(ambition => ambitionResources[ambition] != null && getAmbitionOutlook(player, ambition).likely == 2);
}

function isCFate(player) {
    return getFateNumber(player) >= 17;
}

function needsPower(player) {
    // Acts I and II: no (Power halves at each Intermission, and a C Fate only needs 1). Act III: a
    // C Fate close to losing the 1 Power it needs to win, counting what Reach Rejects Overlord will
    // take; an A or B Fate further behind the leader than the next first place would make up
    if (campaign.act != 3) { return false; }
    const power = player.powerValue || 0;
    if (isCFate(player)) {
        const loss = hasFate(player, 17) ? (overlordOutrageLoss[Math.min((player.outraged || []).length, 5)] || 0) : 0;
        return power - loss <= 2;
    }
    const leader = Math.max(...players.filter(other => other !== player).map(other => other.powerValue || 0));
    const markers = getNextMarkerValues();
    return leader - power > (markers != null ? markers[0] : 0);
}

function getAmbitionStance(player, ambition) {
    if (campaign == null || player.isHuman || campaign.act == 1) { return undefined; }
    const state = getCampaignPlayer(player);
    if (state == null || state.fate == null || needsPower(player)) { return undefined; }
    const own = (fateAmbitionStances[state.fate] || {})[campaign.act];
    const stance = own != null ? own(player, ambition) : (isCFate(player) ? "never" : "low");
    return stance == "normal" ? undefined : stance;
}

registerCampaignHook("ambitionStance", (player, ambition) => getAmbitionStance(player, ambition));

registerCampaignHook("skipChase", (player, ambition) => {
    // It doesn't chase one it doesn't care to win, nor (low) one it isn't likely to win; it always
    // chases one it denies its Rivals, or contests
    if (isDenying(player, ambition)) { return undefined; }
    const stance = getAmbitionStance(player, ambition);
    if (stance == "never") { return true; }
    if (stance == "low" && ambitionResources[ambition] != null && getAmbitionOutlook(player, ambition).likely < 2) { return true; }
    return undefined;
});

function getSteer(player) {
    // Its steer for this Act, or null. Act I's cards and powers are in fatebots.js
    if (campaign == null || player.isHuman) { return null; }
    const state = getCampaignPlayer(player);
    return state == null ? null : ((fateSteers[state.fate] || {})[campaign.act] || null);
}

function getSteerTag(steer) {
    return " <span class=\"steertag\">" + steer.name + "</span>";
}

function getSteerField(steer, field, player, empty) {
    // A field that may be a function of the player
    const value = steer[field];
    if (value == null) { return empty; }
    return typeof value == "function" ? (value(player) ?? empty) : value;
}

function avoidsBattle(player) {
    const steer = getSteer(player);
    return steer != null && (steer.avoid || []).includes("battle");
}

function getSteerAvoidTargets(player) {
    // The Free States or the Blight it won't battle (targets.js)
    const steer = getSteer(player);
    const own = steer == null ? [] : (steer.avoidTargets || []);
    // A Commonwealth Member keeps its Membership: no battles with the Free States (commonwealth.js)
    return typeof isCommonwealthMember == "function" && isCommonwealthMember(player.number) && !own.includes("free") ? own.concat("free")
        // Book of Liberation: it can't harm them (liberation.js)
        : cannotHarmFree(player) && !own.includes("free") ? own.concat("free") : own;
}

function getMonopolyChase(player) {
    // The Magnate's (Act II): the resource it holds most of whose Monopoly it doesn't have, if any
    const held = getPlayerMonopolies(player);
    const left = preludeResources.filter(resource => player[resource + "Value"] > 0 && !held.includes(resource) && !(campaign.monopolyScrapped || []).includes(resource))
        .sort((a, b) => player[b + "Value"] - player[a + "Value"] || preludeResources.indexOf(a) - preludeResources.indexOf(b));
    return left.length > 0 ? left[0] : null;
}

function getMostHeldResource(player) {
    // The Magnate's: the resource it holds most of, if any
    const held = preludeResources.filter(resource => player[resource + "Value"] > 0).sort((a, b) => player[b + "Value"] - player[a + "Value"]);
    return held.length > 0 ? held[0] : null;
}

function isSpending(steer, resource) {
    // Spent in its prelude: always (no "while"), or once its ambition is declared
    const spend = (steer.spend || {})[resource];
    return spend != null && (spend.while == null || declaredAmbitions.includes(spend.while));
}

function getKeep(steer, player, resource) {
    if (isSpending(steer, resource)) { return null; }
    // Chasing an ambition it denies its Rivals, such as the Redeemer's Relics for Keeper
    const deny = (steer.deny != null && declaredAmbitions.includes(steer.deny)) ? (denyKeeps[steer.deny] || {})[resource] : null;
    const keep = getSteerField(steer, "keep", player, {})[resource] ?? null;
    return deny != null ? Math.max(deny, keep || 0) : keep;
}

function isTiedOrAheadFirst(player, resource) {
    // The Judge: in a declared ambition this resource counts for, it has at least as many as each Rival
    const ambition = preludeAmbitions[resource];
    if (ambition == null || !declaredAmbitions.includes(ambition)) { return false; }
    const own = ambitionResources[ambition](player);
    return own > 0 && players.every(other => other === player || ambitionResources[ambition](other) <= own);
}

registerCampaignHook("resourceNeed", (player, resource, need) => {
    const steer = getSteer(player);
    if (steer == null) { return undefined; }
    // The Judge stops adding to an ambition once it's tied for first
    if (steer.tieOnly && isTiedOrAheadFirst(player, resource)) { return 0; }
    // Spent instead once its ambition is declared
    if (isSpending(steer, resource)) { return 0; }
    const keep = getKeep(steer, player, resource);
    return keep != null ? Math.max(need, keep) : undefined;
});

registerCampaignHook("keepsResource", (player, resource) => {
    // Never spared in its prelude: every resource for the Pirate, or one it keeps
    const steer = getSteer(player);
    if (steer == null) { return undefined; }
    return (getKeep(steer, player, resource) || 0) >= 2 ? true : undefined;
});

// The Pirate's Hoard (cardstores.js): a bot never spends or trades what's on it
registerCampaignHook("hoarded", (player, resource) => (getSteer(player) || {}).keepHoard ? getHoardCount(player, resource) : undefined);

registerCampaignHook("raidNeed", (player, rival, resource, need) => {
    // Anything it steals counts for its objective (Grow Your Hoard), most of all a type that puts its
    // Hoard ahead of every Rival (Embarrass Your Rivals with Riches)
    if (!(getSteer(player) || {}).keepHoard || !hasHoard(player) || rival == null || typeof rival.number != "number") { return undefined; }
    if (campaign.act == 2 && !getHoardLeads(player).includes(resource) && getHoardLeads(player, { rival: rival, resource: resource }).includes(resource)) {
        return { need: 2, note: "it puts its Hoard ahead of every Rival" };
    }
    return { need: Math.max(need, 1) };
});

registerCampaignHook("cannotDeclare", (player, ambition) => {
    const steer = getSteer(player);
    return (steer != null && getCannotDeclare(steer).includes(ambition)) ? true : undefined;
});

function getCannotDeclare(steer) {
    // Its own list, and an ambition it denies its Rivals (it never declares it)
    return (steer.cannotDeclare || []).concat(steer.deny != null ? [steer.deny] : []);
}

function isDenying(player, ambition) {
    // An ambition it denies its Rivals has been declared: it chases it
    const steer = getSteer(player);
    return steer != null && steer.deny == ambition && declaredAmbitions.includes(ambition);
}

// What it does to chase an ambition it denies once a Rival declares it
const denyPlans = {
    warlord: { battle: { add: 0.75, reason: "Warlord is declared: no Rival may win it" } },
    tyrant: { battle: { add: 0.75, reason: "Tyrant is declared: no Rival may win it (raid for Captives)" } }
};
const denyKeeps = { keeper: { relics: 2 } };

function getDenyPlan(player, steer, plan) {
    // Its plan, with what it does to chase an ambition it denies once it's declared
    if (steer.deny == null || !declaredAmbitions.includes(steer.deny)) { return plan; }
    return { ...plan, ...(denyPlans[steer.deny] || {}) };
}

function getSteerMarketBonus(player, entry) {
    // What its Fate makes a Court card worth this Act (fatebots.js getFateMarketBonus)
    const steer = getSteer(player);
    const card = getCourtCard(entry.number);
    if (steer == null || steer.court == null || card == null) { return null; }
    return steer.court(player, card, entry);
}

registerCampaignHook("marketReason", (player, entry) => {
    const bonus = getSteerMarketBonus(player, entry);
    return bonus != null ? bonus.reason : undefined;
});

function getSteerPolicyBonus(firstRegent, policy, plan) {
    // What its Fate makes a Policy worth to it as First Regent (endofround.js getPolicyValue)
    const steer = getSteer(firstRegent);
    if (steer == null || steer.policy == null) { return null; }
    return steer.policy(firstRegent, policy, plan);
}

function getSteerTargetBonus(player, rival) {
    // How much more it wants to battle a Rival (empire.js battleTargetBonus)
    const steer = getSteer(player);
    return (steer == null || steer.target == null) ? 0 : steer.target(player, rival);
}

// The questions a bot asks before choosing its card (the Believer's Ideals are tracked by the app,
// campaign/doctrine.js)
registerCampaignHook("botQuestions", (player, carryOn) => {
    // The Caretaker (Act I) first: whether it controls a Golem, so it can Awaken them (fatebots.js)
    if (getSteer(player) != null && campaign.act == 1 && hasFate(player, 5)) {
        player.steerAnswers = player.steerAnswers || {};
        // The app's board knows where the Golems are and who controls them (#85 stage 7d): no question
        if (player.steerAnswers.golem === undefined) {
            player.steerAnswers.golem = getSystemIds().some(id => getTokens(id).some(token => token.kind == "golem") && getControllerFor(id, player.number) == player.number);
        }
        if (player.steerAnswers.golem === undefined && getBotCards(player).some(card => card.actions.includes("influence"))) {
            askYesNo("INFLUENCE", "Do I control a Golem on the map? (My Fate, the Caretaker: Golem Beacon lets me Awaken it instead of an Influence.)", yes => {
                player.steerAnswers.golem = yes;
                SaveAllSettings();
                carryOn();
            });
            return true;
        }
        return undefined;
    }
    return undefined;
});

registerCampaignHook("spendWhy", (player, resource, lead) => {
    // Spent for an action from the lead card, one it can use (not a Battle it rules out)
    const steer = getSteer(player);
    if (steer == null || !isSpending(steer, resource)) { return undefined; }
    const useful = lead.actions.split(",").filter(action => !(steer.avoid || []).includes(action));
    return useful.length > 0 ? steer.spend[resource].why : undefined;
});

registerCampaignHook("avoidsAction", (player, action) => {
    const steer = getSteer(player);
    return (steer != null && (steer.avoid || []).includes(action)) ? true : undefined;
});

registerCampaignHook("planSteer", (player, action) => {
    const steer = getSteer(player);
    if (steer == null) { return undefined; }
    if ((steer.avoid || []).includes(action)) { return { avoid: true }; }
    const plan = getDenyPlan(player, steer, getSteerField(steer, "plan", player, {}))[action];
    if (plan == null) { return undefined; }
    // A Move's tag goes on the step with its Fate's reason only (see moveGoals)
    const move = getSteerField(steer, "move", player, null);
    // Acts I and II: its objective before Power, which is halved at the end of the Act (the campaign
    // guide, #259). Act III as it was: Power wins the campaign
    const weight = campaign.act < 3 ? objectiveActWeight : 1;
    // And breaking the Peace (peacekeeper.js), and cutting down Banners (hegemon.js)
    const peace = getPeacePlan(player, action), banner = getBannerPlan(player, action);
    return { add: (plan.add || 0) * weight + (peace != null ? peace.add : 0) + (banner != null ? banner.add : 0), reason: plan.reason || (peace != null ? peace.reason : banner != null ? banner.reason : null), tag: (action == "move" && move != null) ? "" : getSteerTag(steer) };
});

// How much more a Fate's steering counts in Acts I and II (#259)
const objectiveActWeight = 1.5;

registerCampaignHook("moveGoals", player => {
    const steer = getSteer(player);
    const move = steer == null ? null : getSteerField(steer, "move", player, null);
    return move != null ? [move + getSteerTag(steer)] : undefined;
});

registerCampaignHook("sortAmbitions", (player, standing) => {
    // An ambition it wants declared first, while it holds any of what it counts
    // One it can't declare goes last
    const steer = getSteer(player);
    const unwanted = standing.map(([ambition]) => ambition).filter(ambition => getAmbitionStance(player, ambition) == "never");
    if (steer == null || (steer.prefer == null && steer.drive == null && getCannotDeclare(steer).length == 0 && unwanted.length == 0)) { return undefined; }
    // Its Fate's own, then (driven) the ambitions it would place in
    const prefer = getSteerField(steer, "prefer", player, []).concat(steer.drive != null ? getDrivePrefer(player) : []);
    // and one it doesn't care to win (#298)
    const never = getCannotDeclare(steer).concat(unwanted).filter(ambition => !prefer.includes(ambition));
    // In the order it prefers them, not by how many it holds
    // The Judge leads with a tie for first whatever it holds of it
    const first = standing.filter(([ambition, count]) => prefer.includes(ambition) && (count > 0 || steer.tieOnly))
        .sort((a, b) => prefer.indexOf(a[0]) - prefer.indexOf(b[0]));
    const last = standing.filter(([ambition]) => never.includes(ambition));
    return first.concat(standing.filter(entry => !first.includes(entry) && !last.includes(entry)), last);
});

function getSteerHtml(player) {
    // "Playing towards it", and its tokens on the table, for its turn window. "" with no steer
    const steer = getSteer(player);
    if (steer == null) { return ""; }
    const extra = getSteerField(steer, "extra", player, "");
    return "<div class=\"steers\"><div class=\"lbl\">Playing towards it</div><ul>" + getSteerField(steer, "notes", player, []).map(note => "<li>" + note + "</li>").join("")
        + (extra != "" ? "<li>" + extra + "</li>" : "") + "</ul></div>"
        + (steer.table != null ? "<div class=\"tablenote\"><div class=\"lbl\">On the table: its tokens</div>" + steer.table + "</div>" : "");
}
