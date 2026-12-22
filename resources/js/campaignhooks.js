// Hook points for the Blighted Reach campaign (#85). The campaign's rules live in resources/js/campaign/
// and plug in here; the base game only ever calls runCampaignHook at a few fixed moments. Outside a
// campaign game every call does nothing and returns undefined, so the base game plays exactly as before.
//
// The hooks, where they're called and what an answer means:
//   extraActionUses(player, action) bot.js: how many times a Fate card lets it act instead of this action
//   afterSetup()                  game.js setupGame: the players are created and the cards dealt
//   buildActionDeck(cards)        game.js resetRound: change the action deck (cards) for this round
//   panelBuilt(player, panel)     panel.js clonePlayerNodeAndSetup: add to a player's panel
//   beforeScoring(carryOn)        game.js nextRound: true means the campaign will call carryOn() itself
//                                 once its end-of-round steps (Council, Events) are done
//   isGameOver()                  scoring.js isGameOver: true or false overrides the base rule
//                                 (Acts end after 3 or 4 chapters, not on Power)
//   save()                        storage.js SaveAllSettings: save the campaign's own state
//   load()                        game.js on start: load it again, before the players
//   preludeSpent(player, resource, count) prelude.js: resources spent in a prelude (or taken back, below 0)
//   startSetup(carryOn)           game.js setupGame: true means the campaign runs its own setup windows
//                                 and calls carryOn() (the opening Court) once they're done
//   markerRound(round)            rules.js getRoundMarkers: which round's ambition markers to use
//   roundShown()                  game.js updateRoundNumber: show the Act and chapters in the top bar
//   showGameOver()                scoring.js showGameOverModal: true means the campaign shows the end
//                                 of the Act itself
//   powerTarget()                 scoring.js: { target, text } in place of the Power that wins
//   ambitionExtra(player, ambition) rules.js ambitionResources: more to count for an ambition (frozen
//       resources: the Imperial Trust, Merchant League, Monopolies), for scoring and the bots' decisions
//   faithfulRules(player, card, isleading) cards.js, human.js: { side, note, declare } when the
//       Doctrine locks a Faithful card's side (campaign/doctrine.js)
//   declareBlocked(player, card, ambition) bot.js, game.js, human.js, panel.js: why the card can't
//       declare that ambition, or undefined
//   declareAnyway(player, ambition) bot.js declareAmbition: true to declare it whatever the bot holds of it
//   declareChoices(player, card)  panel.js showDeclareAmbitionModal: { rows, footer } for its rows
//   ambitionsShown()              scoring.js updateAmbitionsDisplay: add to the top bar
//   panelRefreshed(player)        sections.js refreshPanelSections: add to a panel's tiles
//   keptOnReturn(player, resource) scoring.js confirmScoring: how many Captives or Trophies the player
//                                 keeps when Tyrant or Warlord returns them (Vow of Survival)
//   beforeScoringWindow(carryOn)  game.js scoreRound: true means the campaign shows a window first and
//                                 calls carryOn() to open the scoring window (The Arbiter)
//   battleExtras(system)          battle.js, boardhuman.js: { judge, bunker } in the battle system
//                                 (the Judge's ships with Judge's Chosen, a Survivalist's Bunker)
//   battleBoxes()                 battle.js updateBattleCounts: fill the Battle window's campaign boxes
//   battleResultsHtml(losses)     battle.js showBattleResults: more result lines, as html
//   battleToBoard(system, losses) boardbot.js applyBattleToBoard: the campaign's pieces in the battle
//   discardPays(player)           prelude.js getPreludeOffers: true means a bot uses any Guild card Prelude that
//                                 discards itself, for its Fate (the Advocate)
//   guildPreludeUndone(player, number) prelude.js undoPrelude: a human player took one back
//   stoleInBattle(attacker, defender, count) battle.js applyBattleResults: it stole this many things. A line to show, or undefined
//   declareHuman(player, ambition, card, seven) game.js, panel.js: true when a human player's Fate places something
//                                 else instead of a marker (the Conspirator's Conspiracy), and its own window carries on
//   afterSecure(player, card, secured) market.js secureMarketCard: after a card is secured (the Conspirator). secured.lines:
//                                 more for the card secured window
//   noCityOutrage(attacker, defender, system) battle.js, boardhuman.js (player numbers): true when destroying the
//                                 city there doesn't Provoke Outrage (Feudal Law's Vassals)
//   wantsCity(player)             build.js getBuildChoice: why it wants another city, whatever the resource (Imperial Quorum)
//   declareNote(ambition)         panel.js showDeclareAmbitionModal: a line under an ambition (Imperial Sponsor)
//   ambitionReturned(ambition, marker) scoring.js, lorehuman.js: a declared ambition's marker was taken back
//   taxOptions(player, options)   boardhuman.js getHumanTaxOptions: the options a human player has (Tax Collectors)
//   taxAgain(player, city)        board.js canTaxAgain: true when a city taxed this turn may be taxed again (the Open Economy)
//   citySystems(player)           board.js getExtraCitySystems: planets it may build a city on without a Loyal piece (Prospectors)
//   taxFromOwner(player, owner, resource) boardbot.js, turnwindow.js: true when a bot takes the resource from the
//                                 city owner's board, not the supply
//   assaultRerolls(attacker, defender) battle.js: how many assault dice it may reroll (Hunter Squads)
//   battleReason(player, rival)   boardbot.js getUsefulRivalBattle: why to battle this Rival, or undefined
//   battleSiteBonus(player, rival, system) boardbot.js getBattleSystem: more (or less) that a system is worth
//   battleSite(player, rival)     boardbot.js chooseBoardMoveAny: the system its battle with this Rival should be in, to Move to
//   outrageGain(attacker, resource) battle.js getBuildingValue: what a new Outrage of this type is worth to its Fate
//   needsWeaponToBattle(player)   prelude.js: true when its only Weapon must be kept to battle with (Ceasefires)
//   takeAttached(player, entry)   market.js takeAttachedCards: a campaign card attached that isn't kept with the
//                                 Guild cards: its name in a list, once carried out (Claims of Nobility)
//   attachedValue(player, number) market.js getAttachedValue: more that an attached card is worth to a bot
//   shipsAway(player)             boardbot.js getShipSupply: ships off the map that aren't in its supply
//   raidFleet(player)             boardbot.js: the dice a bot gathers before it goes raiding, for a Fate that raids
//   attachedStays(player, entry, number) market.js takeAttachedCards: true if an attached card stays
//                                 in the Court and the campaign carries it out (Passage Storms)
//
// One runs in every game, so the campaign can tidy up after itself:
//   modeChanged()                 game.js setupGame and on start: a game has started or loaded,
//                                 campaign or not
//
// Part of the ARCS bot. Every file in resources/js shares the same global names, so
// they are loaded as plain scripts, in order, by index.html

// True only in a campaign game. Set when a game starts or loads
let campaignMode = false;

function isCampaignChosen() {
    // The New Game window's campaign switch, added by resources/js/campaign/campaign.js
    // Off while its options are hidden (main, for now: the campaign is tested on the BlightedReach branch)
    const campaignSwitch = document.getElementById("campaignSwitch");
    return campaignSwitch != null && campaignSwitch.checked && campaignSwitch.closest(".d-none") == null;
}

function notifyCampaignModeChanged() {
    // Runs in every game, campaign or not, so the campaign can take its things off the screen
    (campaignHooks.modeChanged || []).forEach(run => run());
}

// Each hook can have several handlers, from different campaign files. They run in the order they
// were registered, until one gives an answer (anything but undefined)
const campaignHooks = {};

function registerCampaignHook(name, run) {
    (campaignHooks[name] = campaignHooks[name] || []).push(run);
}

function runCampaignHook(name, ...args) {
    if (!campaignMode || campaignHooks[name] == null) { return undefined; }
    for (const run of campaignHooks[name]) {
        const answer = run(...args);
        if (answer !== undefined) { return answer; }
    }
    return undefined;
}
