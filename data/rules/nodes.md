# Nodes: every ascendancy notable and keystone

The rule-changer index's node file (amendment 8, D-401), written from the pinned Path of Building 2 (v0.25.0) game
text: one line per ascendancy notable (26 ascendancies, 260 notables) and keystone (38). A tree focus reads its
ascendancy's section and the keystones whole; the node's own lines come from a lookup, not from this file.

A line is `- <Name> (<node id>, <Ascendancy or keystone>) — <what it does>.` A node that changes how a standard
mechanic works is marked `[rule]`, says the rule it changes in plain words, and carries its tags: `creates:` and
`pays off on:`, words from `vocabulary.md` (or `none`), and `PoB models it:`, from `check_model_coverage` on the
node's lines (`yes` every line fully parsed, `no` none, `partly` some). A multiple-choice notable lists its options.
`rules-index.mjs check` checks every line; `pairs.md` joins the tags.

## Infernalist

- Altered Flesh (18348, Infernalist) — takes 15% of Physical damage as Fire and 20% of Lightning and Cold damage as Fire.
- Beidat's Gaze (36564, Infernalist) [rule] — reserves 33% of your Life and grants 1 maximum Mana per 6 maximum Life. creates: mana | pays off on: life | PoB models it: yes
- Beidat's Hand (24039, Infernalist) [rule] — reserves 33% of your Life and grants 1 maximum Energy Shield per 8 maximum Life. creates: energy-shield | pays off on: life | PoB models it: yes
- Beidat's Will (46644, Infernalist) [rule] — reserves 33% of your Life and grants 1 maximum Spirit per 25 maximum Life. creates: spirit | pays off on: life | PoB models it: yes
- Demonic Possession (25239, Infernalist) — grants the skill Demon Form.
- Infernal Covenant (18158, Infernalist) — choose one granted skill: Covenant of Beidat (Surrender to Beidat), Covenant of Ghorr (Surrender to Ghorr) or Covenant of K'Tash (Surrender to K'Tash).
- Loyal Hellhound (17754, Infernalist) — grants the skill Summon Infernal Hound.
- Loyal Pack (10694, Infernalist) — summons 2 additional Infernal Hounds.
- Mastered Darkness (61267, Infernalist) [rule] — Demon Form's Demonflame has no maximum, so it keeps stacking. creates: none | pays off on: stacking-buff | PoB models it: yes
- Pyromantic Pact (34419, Infernalist) — gain 5% of damage as extra Fire damage, and grants the skill Pyromantic Pact.
- Vassal of K'Tash (13174, Infernalist) — grants the skill Demon Magus.

## Blood Mage

- Blood Barbs (26282, Blood Mage) — grants the skill Exsanguinate.
- Crimson Power (31223, Blood Mage) [rule] — the Energy Shield on your equipped Body Armour also grants as much maximum Life. creates: life | pays off on: body-slot, energy-shield | PoB models it: yes
- Dominion of Blood (65518, Blood Mage) — grants the skill Dominate.
- Grasping Wounds (56162, Blood Mage) [rule] — a quarter of the Life a Hit would take is lost over 4 seconds instead of at once. creates: none | pays off on: life | PoB models it: yes
- Sanguimancy (8415, Blood Mage) [rule] — skills cost Life equal to their base Mana cost on top of it, and grants the skill Life Remnants. creates: remnant | pays off on: life | PoB models it: yes
- Sanguine Tides (52703, Blood Mage) [rule] — your Life Leech keeps recovering when your unreserved Life is full, and grants the skill Blood Reservoir. creates: none | pays off on: leech | PoB models it: partly
- Sunder the Flesh (26383, Blood Mage) [rule] — Spells' base Critical Hit chance is 15%, whatever the skill's own. creates: crit | pays off on: none | PoB models it: yes
- Vitality Siphon (23416, Blood Mage) — 20% of Spell damage Leeched as Life.
- Whispers of the Flesh (27667, Blood Mage) [rule] — targets you Curse have at least 15% of their Life Reserved and no Life Regeneration. creates: none | pays off on: curse | PoB models it: yes

## Lich

- Blackened Heart (2877, Lich) — 4% increased magnitude of Unholy Might you grant per 100 maximum Mana.
- Crystalline Phylactery (17788, Lich) [rule] — adds a socket for a non-unique basic Jewel, whose bonuses have 100% increased effect; skills cost 50% more Mana while you have no Energy Shield. creates: socket | pays off on: energy-shield | PoB models it: partly
- Eldritch Empowerment (58932, Lich) [rule] — casting a Spell sacrifices 5% of your Energy Shield, without interrupting its recharge, for 30% more Spell damage. creates: none | pays off on: energy-shield | PoB models it: partly
- Eternal Life (28431, Lich) [rule] — your Life can't change while you have Energy Shield. creates: none | pays off on: energy-shield | PoB models it: yes
- Incessant Cacophony (59, Lich) [rule] — your Curses never expire, and you can apply one more. creates: curse | pays off on: none | PoB models it: partly
- Necromantic Conduit (26085, Lich) [rule] — you and allies in your Presence have Unholy Might while you aren't on Low Mana, and you lose 5% of your Mana per second. creates: damage-conversion | pays off on: mana | PoB models it: yes
- Price of Power (2516, Lich) [rule] — Spells that don't already consume Power Charges consume one when they can, for 40% more damage. creates: none | pays off on: power-charge | PoB models it: no
- Rupture the Soul (23352, Lich) [rule] — Cursed enemies killed by you or your allies may explode for a quarter of their Life as Chaos damage. creates: area | pays off on: curse, on-kill | PoB models it: yes
- Soulless Form (33570, Lich) [rule] — no inherent Mana Regeneration; you regenerate Mana equal to 6% of maximum Life per second, and 10% of damage taken bypasses Energy Shield. creates: mana | pays off on: life | PoB models it: yes

## Deadeye

- Avidity (37336, Deadeye) — gaining a Frenzy Charge has a 50% chance to grant another.
- Bullseye (24226, Deadeye) — consuming a Mark on an enemy applies 10 Critical Weakness to it.
- Called Shots (59913, Deadeye) — grants the skill Called Shots.
- Endless Munitions (12033, Deadeye) — skills fire an additional Projectile.
- Gathering Winds (30, Deadeye) — gain Tailwind when you use a skill.
- Mirage Deadeye (5817, Deadeye) — grants the skill Mirage Deadeye.
- Projectile Proximity Specialisation (42416, Deadeye) — choose Point Blank (up to 20% more Projectile Hit damage close by) or Far Shot (up to 20% more far away).
- Thrilling Chase (23508, Deadeye) [rule] — the benefits of a skill consuming Frenzy Charges have a 50% chance to be doubled. creates: none | pays off on: frenzy-charge | PoB models it: yes

## Pathfinder

- Brew Concoction (57141, Pathfinder) — choose one Concoction skill: Bleeding, Shattering, Explosive, Fulminating or Acidic.
- Enduring Elixirs (41619, Pathfinder) [rule] — Life Flask effects keep running when your Life is full and no longer queue behind one another. creates: none | pays off on: flask | PoB models it: partly
- Overwhelming Toxicity (29074, Pathfinder) [rule] — doubles how many of your Poisons a target can have at once, for 50% less Poison duration. creates: none | pays off on: poison | PoB models it: yes
- Path Seeker (16433, Pathfinder) [rule] — choose to allocate passives from the Sorceress's or the Warrior's starting point as well, with 4 extra passive points. creates: passive-tree | pays off on: none | PoB models it: yes
- Relentless Pursuit (24868, Pathfinder) — Slows don't affect your speed.
- Running Assault (61991, Pathfinder) — you can't be Heavy Stunned while Sprinting, and using skills while moving slows you 40% less.
- Sustainable Practices (40, Pathfinder) [rule] — 60% of your Evasion Rating also grants Elemental damage reduction. creates: none | pays off on: evasion | PoB models it: yes
- Traveller's Wisdom (46454, Pathfinder) [rule] — Attribute passives can grant 5% increased Damage, defences or Cost Efficiency in place of an Attribute. creates: passive-tree | pays off on: none | PoB models it: no

## Master at Arms

- Avalanche (26959, Master at Arms) — Tempests your Projectiles destroy trigger Icy Slam under enemies within their radius.
- Deadly Current (2349, Master at Arms) — Brinerot Arc Chains one more time, and Conduit of the Stormy Seas creates two Conduits.
- Defensive Styles (57008, Master at Arms) [rule] — choose Restraint (each Rage prevents 0.5% of the Life a Hit would take, up to 50%, which you then lose over 4 seconds, for 30% less effect of Rage), Abundance (Life Leech can Overflow maximum Life, with 80% less Life Leeched on Full Life) or Bait and Switch (you Deflect Hits while you haven't Deflected Recently, and such a Deflection grants a Frenzy Charge). creates: frenzy-charge | pays off on: rage, leech, deflection | PoB models it: partly
- Forged in Pain (52449, Master at Arms) — Molten Eruptions grant Redblade-Forged on Hit.
- Formative Years (30726, Master at Arms) — choose one granted skill: Blades of the Blackguard (Blackguard Training), Blood of the Arena (Pit Fighter) or Sand of the Dunes (Slumborn Cunning).
- From the Ashes (29066, Master at Arms) — Ignites you inflict spread to other enemies that stay within 1.5 metres for 0.5 seconds.
- Heat Mirage (15479, Master at Arms) — consuming Redblade-Forged makes a Forged Mirage Echo the Strike.
- Lessons in War (635, Master at Arms) — choose one Warband skill, which enables that Warband's passives: Forge of the Molten One (Redblade), Tempest of the Snowy Peaks (Mutewind) or Conduit of the Stormy Seas (Brinerot).
- Lightning Strikes (5252, Master at Arms) — Conduit of the Stormy Seas also triggers Brinerot Arc when you use a Strike within its radius.
- Manifold Master (50042, Master at Arms) [rule] — one more Weapon Set, 6 passive points become Weapon Set points, one free Weapon Mastery per Weapon Set, and Martial Weapons have 20% reduced Attribute Requirements. creates: none | pays off on: weapon-slot | PoB models it: partly
- Molten Offering (15234, Master at Arms) — gain added Fire Attack damage equal to 30% of your thrown weapon's Fire damage.
- Mountain's Favour (38214, Master at Arms) — gain added Cold Attack damage equal to 30% of your thrown weapon's Cold damage.
- Myriad Flurry (40578, Master at Arms) — create 3 Tempests with 40% less Durability, and Tempests no longer copy Projectiles.
- One with Winter (54987, Master at Arms) — Freeze you inflict can be Consumed one more time before it is removed.
- The Storm Lord (9029, Master at Arms) [rule] — Lightning damage from Hits builds Electrocution instead of Shock chance, and targets you Electrocute are Shocked. creates: electrocute, shock | pays off on: none | PoB models it: no
- Traditions of Combat (34566, Master at Arms) [rule] — choose a culture: Vaal Artefacts (10% chance to Aggravate Bleeding with Attack Hits, Martial Weapons have 30% reduced Attribute Requirements, and Life Leech recovers from your Fire damage as well as Physical), Karui Artefacts (+200 maximum Life, Attacks gain added Physical damage equal to 15% of their Life Cost, and Mana Flasks grant Guard equal to their recovery for 4 seconds) or Maraketh Artefacts (Cold damage from Hits also counts toward Flammability and Ignite magnitude, Sand Disk Hits inflict a Wind Blade, and 15% increased Strength). creates: leech, ignite | pays off on: life | PoB models it: partly
- Tsoatha's Blessing (62321, Master at Arms) — gain added Lightning Attack damage equal to 30% of your thrown weapon's Lightning damage.
- Warband: Fighting (56149, Master at Arms) — select a Warband to reveal new passive skills.
- Warband: Introduction (65349, Master at Arms) — select a Warband to reveal new passive skills.
- Warband: Mastery (36093, Master at Arms) — select a Warband to reveal new passive skills.
- Warband: Training (2714, Master at Arms) — select a Warband to reveal new passive skills.
- Weapon Mastery: Bombardment (18378, Master at Arms) — Repeatable Attacks have a 20% chance to Repeat an additional time, Projectiles have 50% additional chance to Chain, and targets can have one more of your Poisons at once.
- Weapon Mastery: Consideration (18262, Master at Arms) — +15% to Block chance, 10% increased Spirit, and Fissures Branch an additional time.
- Weapon Mastery: Conviction (13437, Master at Arms) [rule] — your Physical damage with Hits is Lucky, Final Strikes can be performed twice in succession, and 20% of Blood Loss on enemies is Leeched as Life on a Killing Blow. creates: luck | pays off on: none | PoB models it: partly
- Weapon Mastery: Determination (46444, Master at Arms) — Intimidate enemies in your Presence on kill, the Parried debuff lasts 1 second longer, and your Strikes are Vampirically Boosted once every 6 seconds.
- Weapon Mastery: Malice (8478, Master at Arms) — Hits with Empowered Attacks Impale, Ambushing Hits inflict Corrupted Blood equal to 30% of their damage, and +5 to maximum Darkness.
- Weapon Mastery: Pinpoint (49122, Master at Arms) — 20% more Ignite duration, 20% increased Cooldown Recovery Rate, and 20% less Movement Speed penalty from using skills while moving.
- Weapon Mastery: Ruin (32805, Master at Arms) — Strikes deal Splash damage, gain 1 Glory when you kill an enemy, and Warcries Empower one more Attack.

## Knight

- Bannerlord (36189, Knight) — choose one granted Standard skill: Karui, Kalguuran, Vaal, Maraketh or Ezomyte Standard.
- Esteemed Mentor (52006, Knight) — grants the skill Summon Squire.
- Glorious Entrance (7040, Knight) — grants the skill Liberator's Chariot.
- Honourbound (39210, Knight) — gain 4 Valour every 2 seconds while a Rare or Unique monster is in your Presence and 4 Valour per 10 Glory consumed, and grants the skill Honourbound Blade.
- Lead the Crusade (52121, Knight) [rule] — skills that require Glory generate 3 Glory every 2 seconds on their own; choose Crusade of Faith (15% more damage while Surrounded, 15% less damage taken while a single Rare or Unique enemy is in your Presence) or Crusade of Justice (15% more damage while a single Rare or Unique enemy is in your Presence, 15% less damage taken while Surrounded). creates: glory | pays off on: none | PoB models it: partly
- Oathsworn (14460, Knight) — becoming Honourbound grants a random non-damaging Shrine buff for 20 seconds.
- Righteous Bastion (60095, Knight) — gain Guard equal to 25% of damage Blocked, for 4 seconds.

## Assassin

- Dark Fortune (63282, Assassin) — regenerate 3 Darkness per second, and Darkness Remnants you create also grant 5 Shadowcloak.
- First Blood (19530, Assassin) — grants the skill Bloodstalker.
- Into the Shadows (11312, Assassin) — grants the skill Into The Shadows; choose Elusive Shade (Deflect all Hits while in Stealth) or Veil of Night (Deflected Hits don't break Stealth).
- Lethal Venom (22050, Assassin) [rule] — your Poisons deal their damage 30% faster, but a non-Necrotic Poison can't be inflicted on a target that already has one, and an expiring one has a 50% chance to be re-inflicted as a Necrotic Poison lasting 16 seconds. creates: none | pays off on: poison | PoB models it: partly
- Marked for Death (20159, Assassin) — grants the skill Assassin's Mark.
- Prospero's Blade (1053, Assassin) — unlocks Soul Contracts, Unique Bosses drop Prospero's Coins when slain, and you can equip up to 2 Prospero's Coins.
- Reaper's Touch (12799, Assassin) — gain 1 Reaper's Touch per Power of slain Rare or Unique enemies, and 15% more damage against Rare and Unique enemies.
- Soul Collector (29307, Assassin) — gain 1 Killstreak per Power of slain enemies.

## Infiltrator

- Expert Planning (58418, Infiltrator) — non-Instant skills with Cooldowns have +1 Cooldown Use, and 30% increased Cooldown Recovery Rate.
- Leave No Trace (52001, Infiltrator) — non-Persistent Area Fire skills are Detonators, and skills Detonators detonate deal 20% more damage.
- Perfect Crime (1226, Infiltrator) [rule] — your nearest Shade takes 20% of the damage of Hits for you, and grants the skill Scapegoat. creates: none | pays off on: none | PoB models it: no
- Stolen Sight (27091, Infiltrator) — enemies you Blind have 30% reduced Critical Hit chance, and you have Stolen Sight while a Blinded enemy is in your Presence.
- Target: Cadigan's Forge (15622, Infiltrator) [rule] — Runeforging: your equipped Body Armour grants 1 maximum Runic Ward per 5 Armour and Evasion and 2 per 5 Energy Shield, and a chosen skill has 100% increased Runic Ward Cost Efficiency and no Reservation; choose one granted skill: Leylines, Remnants of Kalguur, Conductive Runes or Fragments Of The Past. creates: ward | pays off on: body-slot, armour, evasion, energy-shield | PoB models it: partly
- Target: Maligaro's Workshop (29322, Infiltrator) — the Black Venom: Impales you inflict are Spectral, and Chaos area damage dealt when Extracting Impales inflicts Neurotoxin.
- Target: The Lord's Labyrinth (38263, Infiltrator) — trigger Dart Traps when one of your Hazards detonates, and grants the skill Dart Traps.
- The Grand Heist (42151, Infiltrator) — choose one: the item Maligaro's Perfection, or the granted skill Izaro's Prototype or Cadigan's Masterwork.

## Titan

- Ancestral Empowerment (3762, Titan) — every second Slam you use yourself is Ancestrally Boosted.
- Colossal Capacity (60634, Titan) — carry a Chest with 20 more inventory slots.
- Crushing Impacts (59372, Titan) [rule] — every Hit you deal is a Crushing Blow, and you deal 25% more damage to Heavy Stunned enemies. creates: armour-break | pays off on: stun | PoB models it: partly
- Earthbreaker (42275, Titan) — Slams you use yourself have a 35% Surpassing chance to cause an Aftershock.
- Hulking Form (30115, Titan) — 50% increased effect of small passives.
- Mountain Splitter (59540, Titan) — every third Slam you use yourself that makes no Fissures causes 3 more Aftershocks ahead and to each side.
- Mysterious Lineage (12000, Titan) — 15% more maximum Life.
- Stone Skin (24807, Titan) — 50% more Armour from your equipped Body Armour.

## Warbringer

- Answered Call (39411, Warbringer) — one more Totem, and summoning a Totem triggers the granted skill Ancestral Spirits.
- Anvil's Weight (58704, Warbringer) [rule] — every Hit Breaks Armour equal to 10% of its damage. creates: armour-break | pays off on: on-hit | PoB models it: yes
- Imploding Impacts (36659, Warbringer) [rule] — Fully Broken Armour you inflict increases all damage the enemy takes from Hits instead, and you can Break Armour below zero. creates: none | pays off on: armour-break | PoB models it: yes
- Jade Heritage (6127, Warbringer) — gain a stack of Jade every second, and grants the skill Encase in Jade.
- Renly's Training (23005, Warbringer) [rule] — your equipped Shield grants 35% base Block chance in place of its own value. creates: block | pays off on: offhand-slot | PoB models it: yes
- Turtle Charm (52068, Warbringer) [rule] — your maximum Block chance is 75%, but you take 15% of the damage of Blocked Hits. creates: none | pays off on: block | PoB models it: yes
- Warcaller's Bellow (47097, Warbringer) [rule] — Warcries don't expend their cooldowns when used, and explode Corpses for a quarter of their Life as Physical damage. creates: area | pays off on: corpse, cooldown | PoB models it: partly
- Wooden Wall (40915, Warbringer) [rule] — your nearest Totem takes 30% of the damage of Hits for you. creates: none | pays off on: totem | PoB models it: yes

## Smith of Kitava

- Against the Anvil (60298, Smith of Kitava) — grants the skill Temper Weapon.
- Coal Stoker (57959, Smith of Kitava) [rule] — your Fire Resistance modifiers also grant Cold and Lightning Resistance at half their value. creates: resistance | pays off on: none | PoB models it: yes
- Dedication to Kitava (64962, Smith of Kitava) [rule] — your Body Armour makes all of your Armour also apply to Chaos damage. creates: none | pays off on: armour, body-slot | PoB models it: yes
- Flowing Metal (13772, Smith of Kitava) [rule] — your Body Armour makes half of your Armour also apply to Elemental damage. creates: none | pays off on: armour, body-slot | PoB models it: yes
- Forged in Flame (48537, Smith of Kitava) [rule] — your maximum Fire Resistance modifiers also grant maximum Cold and Lightning Resistance. creates: resistance | pays off on: none | PoB models it: yes
- Heat of the Forge (22541, Smith of Kitava) — grants the skill Fire Spell on Hit.
- Heatproofing (25438, Smith of Kitava) — your Body Armour makes you Unaffected by damaging Ailments.
- Internal Layer (110, Smith of Kitava) — your Body Armour removes the Critical Damage Bonus of Hits against you.
- Kitavan Engraving (60913, Smith of Kitava) — your Body Armour grants 15% increased maximum Life.
- Kitavan Imprint (16276, Smith of Kitava) — your Body Armour grants 60% increased Glory generation.
- Leather Bindings (8525, Smith of Kitava) — your Body Armour grants 3% Life Regeneration per second.
- Living Weapon (47184, Smith of Kitava) — grants the skill Manifest Weapon.
- Molten Symbol (9997, Smith of Kitava) — your Body Armour makes you take 25% of Physical damage from Hits as Fire.
- Smith's Masterwork (9988, Smith of Kitava) [rule] — you can use only a Normal (white) Body Armour, and you gain 200 Armour for each connected notable you allocate. creates: armour | pays off on: body-slot | PoB models it: partly
- Spiked Plates (20195, Smith of Kitava) — your Body Armour grants 100% increased Thorns damage.
- Support Straps (49340, Smith of Kitava) — your Body Armour grants 20% increased Strength.
- Tantalum Alloy (61039, Smith of Kitava) — your Body Armour grants +75% Fire Resistance.
- Tribute to Utula (22908, Smith of Kitava) — your Body Armour grants 30% increased Spirit.

## Stormweaver

- Constant Gale (8867, Stormweaver) — you always have Arcane Surge.
- Force of Will (39204, Stormweaver) [rule] — 20% of damage taken comes from Mana before Life, and Arcane Surge grows stronger the more Mana you are missing. creates: none | pays off on: mana | PoB models it: partly
- Heavy Snows (61985, Stormweaver) [rule] — targets can have two of your Chills at once, which can Slow up to 35%, for 25% less Chill magnitude. creates: none | pays off on: chill | PoB models it: yes
- Multiplying Squalls (38578, Stormweaver) — +2 to the Limit of Elemental skills.
- Refracted Infusion (42522, Stormweaver) [rule] — collecting an Elemental Infusion also grants a different Elemental Infusion. creates: infusion | pays off on: none | PoB models it: no
- Shaper of Storms (39640, Stormweaver) [rule] — all damage from Hits counts toward Shock chance, not only Lightning damage. creates: shock | pays off on: none | PoB models it: yes
- Shaper of Winter (18849, Stormweaver) [rule] — all damage from Hits counts toward Chill magnitude, not only Cold damage. creates: chill | pays off on: none | PoB models it: yes
- Storm's Recollection (49189, Stormweaver) [rule] — Remnants you create appear again once, 3 seconds after you collect them, and can be collected from further away. creates: remnant | pays off on: none | PoB models it: no
- Strike Twice (2857, Stormweaver) [rule] — targets can have two of your Shocks at once, for 25% less Shock magnitude. creates: none | pays off on: shock | PoB models it: yes
- Tempest Caller (12882, Stormweaver) — Critical Hits with Spells trigger the granted skill Elemental Storm.

## Chronomancer

- Apex of the Moment (49049, Chronomancer) — enemies in your Presence are Slowed by 20%.
- Footprints in the Sand (26638, Chronomancer) — grants the skill Temporal Rift.
- Inevitability (42035, Chronomancer) — grants the skill Inevitable Agony.
- Now and Again (10987, Chronomancer) — Cascadable Spells have a 20% chance to Echo and Repeatable Spells a 20% chance to Repeat an additional time.
- Phased Form (28153, Chronomancer) [rule] — you take 30% less damage, but 4 seconds after an enemy Hit you take 30% of its damage again. creates: none | pays off on: life | PoB models it: partly
- Quicksand Hourglass (10731, Chronomancer) — grants Sands of Time, which the pinned PoB doesn't define.
- Ultimate Command (58747, Chronomancer) — grants the skill Time Freeze.
- Unbound Encore (3605, Chronomancer) — grants the skill Time Snap.

## Disciple of Varashta

- Barya of Kelari (13289, Disciple of Varashta) — grants the skill Kelari, the Tainted Sands.
- Barya of Navira (32705, Disciple of Varashta) — grants the skill Navira, the Last Mirage.
- Barya of Ruzhan (34207, Disciple of Varashta) — grants the skill Ruzhan, the Blazing Sword.
- Baryanic Leylines (36891, Disciple of Varashta) — non-unique Time-Lost Jewels have 40% increased radius.
- Instruments of Power (20701, Disciple of Varashta) [rule] — you can equip a Focus while wielding a Staff, with 50% reduced bonuses from the Focus. creates: none | pays off on: weapon-slot, offhand-slot | PoB models it: yes
- Kelari's Deception (23265, Disciple of Varashta) — grants the skill Kelari's Deception.
- Kelari's Judgement (25653, Disciple of Varashta) — grants the skill Kelari's Judgement.
- Kelari's Malediction (36109, Disciple of Varashta) — grants the skill Kelari's Malediction.
- Navira's Fracturing (10561, Disciple of Varashta) — grants the skill Navira's Fracturing.
- Navira's Oasis (45602, Disciple of Varashta) — grants the skill Navira's Oasis.
- Navira's Well (43426, Disciple of Varashta) — grants the skill Navira's Well.
- Ruzhan's Fury (14131, Disciple of Varashta) — grants the skill Ruzhan's Fury.
- Ruzhan's Gambit (64591, Disciple of Varashta) — grants the skill Ruzhan's Gambit.
- Ruzhan's Reckoning (25683, Disciple of Varashta) — grants the skill Ruzhan's Reckoning.
- Sacred Rituals (56857, Disciple of Varashta) [rule] — 60% of your current Energy Shield counts as Armour for Physical damage reduction. creates: armour | pays off on: energy-shield | PoB models it: yes
- The Fourth Teaching (46091, Disciple of Varashta) — 1 second shorter Energy Shield recharge delay, and 40% more recharge rate on Low Energy Shield.
- Varashta's Intuition (2810, Disciple of Varashta) [rule] — all Elemental damage you take comes from Mana before Life. creates: none | pays off on: mana | PoB models it: yes

## Amazon

- Azmeri Brew (47312, Amazon) [rule] — Life Flasks also recover Mana, and Mana Flasks also recover Life. creates: recovery | pays off on: flask | PoB models it: no
- Critical Strike (9294, Amazon) [rule] — chance to Hit with Attacks can exceed 100%, and a quarter of the excess becomes Critical Hit chance. creates: crit | pays off on: none | PoB models it: yes
- Elemental Surge (7979, Amazon) — consuming a Charge triggers the granted skill Elemental Surge, for one Fire, one Cold and one Lightning Surge.
- In for the Kill (35187, Amazon) — 20% increased Movement Speed and 40% increased Skill Speed while an enemy with an Open Weakness is in your Presence.
- Mystic Harvest (3065, Amazon) [rule] — Life Leech recovers from your Elemental damage as well as Physical. creates: leech | pays off on: none | PoB models it: yes
- Penetrate (41008, Amazon) [rule] — Attacks with your Weapons gain added Physical damage equal to a quarter of the Weapon's Accuracy Rating. creates: none | pays off on: weapon-slot | PoB models it: yes
- Predatory Instinct (55796, Amazon) — reveals Weaknesses on Rare and Unique enemies, and 25% more damage against an enemy with an Open Weakness.
- Stalking Panther (63254, Amazon) [rule] — doubles the Evasion Rating of your Helmet, Gloves and Boots and halves your Body Armour's. creates: evasion | pays off on: helmet-slot, glove-slot, boot-slot | PoB models it: yes
- Surging Avatar (42441, Amazon) — consuming a Charge triggers Elemental Surge once more, for another Fire, Cold and Lightning Surge.

## Spirit Walker

- Idolatry (56489, Spirit Walker) — per Idol in your equipment, Companions deal more damage and skills reserve more efficiently; per other Augment, -4% to Elemental Resistances.
- Primal Bounty (46070, Spirit Walker) — gain an Owl Feather every 4 seconds, up to 3, and Dodging spends one to trigger the granted skill Primal Bounty.
- Sacred Unity (28254, Spirit Walker) — the Bear Spirit gains Embrace of the Wild, Vivid Stags leap toward enemies, and Feather-Empowered Projectiles leave Soaring Ground.
- The Catha's Guidance (27773, Spirit Walker) — Vivid Stampede's Stags deal more damage and Shock harder per leap, and leave a Vivid Wisp when it ends.
- The Mhacha's Gift (4367, Spirit Walker) — Dodging can spend up to 3 Owl Feathers for a stronger Primal Bounty, and Feathers come 50% faster.
- The Mórrigan's Balance (765, Spirit Walker) [rule] — Companions gain added Attack damage equal to 60% of your main hand Weapon's damage. creates: none | pays off on: companion, weapon-slot | PoB models it: yes
- The Natural Order (39887, Spirit Walker) [rule] — Tame Beast can capture Unique Beasts, and one Unique Tamed Beast can be summoned, possessed by changing Azmeri Spirits. creates: companion | pays off on: none | PoB models it: no
- Vivid Stampede (41401, Spirit Walker) — every 10 metres you move grants a Vivid Wisp, up to 3, and Attacking spends them to trigger the granted skill Vivid Stampede.
- Wild Protector (62743, Spirit Walker) — grants the skill Wild Protector.

## Ritualist

- As the Whispers Demand (30233, Ritualist) — grants the skill Ritual Sacrifice.
- Corrupted Lifeforce (37046, Ritualist) — grants the skill Blood Boil, and 15% more damage against enemies it affects.
- Devotion to the King (38813, Ritualist) — grants the skill Queen's Procession.
- Intricate Sigils (4891, Ritualist) [rule] — one more Charm slot, and 20% more Charm charges gained. creates: charm | pays off on: none | PoB models it: yes
- Mind Phylacteries (18280, Ritualist) [rule] — a Charm without enough charges can be triggered by spending 20% of your maximum Mana instead. creates: charm | pays off on: mana | PoB models it: no
- Mystic Attunement (7068, Ritualist) — 25% increased bonuses from your equipped Rings and Amulet.
- Unfurled Finger (34785, Ritualist) [rule] — one more Ring slot. creates: ring-slot | pays off on: none | PoB models it: yes
- Wildwood Persistence (62804, Ritualist) [rule] — Elemental damage also adds to Bleeding magnitude, you are Immune to Corrupted Blood, and 10% increased Life Recovery rate per 5% of your unreserved Life missing. creates: bleed | pays off on: none | PoB models it: partly

## Tactician

- A Solid Plan (15044, Tactician) — Persistent Buffs have 50% less Reservation.
- Cannons, Ready! (37523, Tactician) [rule] — Totems use their skills only when you fire an Attack Projectile, with 30% more skill speed, and one more Totem. creates: none | pays off on: totem, projectile | PoB models it: partly
- Polish That Gear (44371, Tactician) [rule] — gain Deflection Rating equal to 20% of your Armour, and your Evasion Rating as extra Ailment Threshold. creates: deflection | pays off on: armour, evasion | PoB models it: yes
- Right Where We Want Them (54838, Tactician) [rule] — Projectile damage builds Pin, and Pinned enemies can't act. creates: pin | pays off on: projectile | PoB models it: partly
- Stay Light, Use Cover (32637, Tactician) [rule] — you defend with double your Armour, and enemies lose Accuracy against you with distance, but your maximum Evade chance and Physical damage reduction are 50%. creates: none | pays off on: armour, evasion | PoB models it: yes
- Strategic Embankments (4086, Tactician) — Totems you place grant Embankment Auras.
- Suppressing Fire (44746, Tactician) — 40% more Immobilisation buildup.
- Unleash Hell! (1988, Tactician) — grants the skill Supporting Fire.
- Watch How I Do It (16249, Tactician) [rule] — allies in your Presence gain added Attack damage equal to a quarter of your main hand Weapon's damage. creates: none | pays off on: weapon-slot | PoB models it: yes
- Whoever Pays Best (10371, Tactician) [rule] — Banners gain 5 Glory per second, and skills can store up to double their maximum Glory. creates: glory | pays off on: none | PoB models it: no

## Witchhunter

- Ceremonial Ablution (6935, Witchhunter) — Sorcery Ward's Barrier also takes Physical and Chaos damage from Hits.
- Judge, Jury, and Executioner (17646, Witchhunter) — grants Decimating Strike, which the pinned PoB doesn't define.
- No Mercy (46535, Witchhunter) — up to 40% more damage against enemies by their missing Concentration.
- Obsessive Rituals (38601, Witchhunter) — grants the skill Sorcery Ward, for 50% less Armour and Evasion Rating.
- Pitiless Killer (61973, Witchhunter) — grants Culling Strike.
- Weapon Master (8272, Witchhunter) [rule] — 100 passive points become Weapon Set points, so each Weapon Set can have its own. creates: none | pays off on: weapon-slot | PoB models it: yes
- Witchbane (3704, Witchhunter) [rule] — enemies have Concentration equal to 30% of their Life; your Hits break it by the damage dealt, and it recovers after 5 seconds untouched. creates: none | pays off on: none | PoB models it: no
- Zealous Inquisition (37078, Witchhunter) [rule] — enemies you kill may explode for their maximum Life as Physical damage, twice as often for Undead and Demons. creates: area | pays off on: on-kill | PoB models it: partly

## Gemling Legionnaire

- Adaptive Capability (53108, Gemling Legionnaire) [rule] — your highest Attribute can meet any gem's Attribute requirements. creates: none | pays off on: attribute | PoB models it: yes
- Advanced Thaumaturgy (14429, Gemling Legionnaire) [rule] — Gem Quality grants socketed skills an additional effect. creates: none | pays off on: none | PoB models it: yes
- Enhanced Effectiveness (58591, Gemling Legionnaire) [rule] — 20% less Attributes, but the inherent bonuses from Attributes are doubled. creates: none | pays off on: attribute | PoB models it: yes
- Essence of Virtue (11641, Gemling Legionnaire) — grants the skill Virtuous Barrier.
- Gem Studded (30996, Gemling Legionnaire) [rule] — a bonus by the most numerous colour of your socketed Support Gems: red, Hits against you have no Critical Damage Bonus; blue, 30% less skill cost; green, 40% less Movement Speed penalty while using skills. creates: none | pays off on: support-gem | PoB models it: partly
- Implanted Gems (60287, Gemling Legionnaire) — choose +2 to the level of all skills with a Strength, an Intelligence or a Dexterity requirement.
- Integrated Efficiency (57819, Gemling Legionnaire) — skills gain damage, speed or Critical Hit chance per connected red, green or blue Support Gem.
- Thaumaturgical Infusion (36728, Gemling Legionnaire) — +1% to a maximum Resistance per 3 socketed Support Gems of its colour.

## Martial Artist

- Hollow Focus Technique (19370, Martial Artist) — grants the skill Hollow Focus.
- Hollow Form Technique (1739, Martial Artist) — grants the skill Hollow Form.
- Hollow Resonance Technique (17356, Martial Artist) — grants the skill Hollow Resonance.
- Martial Adept (41751, Martial Artist) — gaining Combo grants an extra Combo, and expending Combo shortens your Energy Shield recharge delay.
- Martial Master (61586, Martial Artist) [rule] — every Attack Hit builds Combo, and skills build and keep Combo whichever Weapon Set is in use. creates: combo | pays off on: none | PoB models it: no
- Runic Meridians (39552, Martial Artist) [rule] — tattooed Runes add Rune-only sockets: one each in Helmet, Gloves and Boots, and two in Body Armour. creates: socket | pays off on: none | PoB models it: partly
- Way of the Mountain (51546, Martial Artist) — Immobilising an enemy grants Mountain's Teachings, up to 30, lost when you are Hit or use an Attack they empower.
- Way of the Stonefist (39595, Martial Artist) [rule] — equipped gloves become Fists of Stone, with stronger related explicit modifiers, and gloves ignore Attribute requirements. creates: item-modifiers | pays off on: glove-slot | PoB models it: no

## Invoker

- ...and I Shall Rage (64031, Invoker) — grants the skill Unbound Avatar.
- ...and Protect me from Harm (65173, Invoker) [rule] — Physical damage reduction from Armour uses your Armour and Evasion Rating combined, for 25% less Evasion Rating. creates: armour | pays off on: evasion | PoB models it: yes
- ...and Scatter Them to the Winds (52448, Invoker) — Melee Critical Hits trigger the granted skill Elemental Expression.
- Faith is a Choice (12876, Invoker) — grants the skill Meditate.
- I am the Blizzard... (23587, Invoker) [rule] — Freezing an enemy creates Chilled Ground, and you gain 15% of damage as extra Cold damage. creates: chilled-ground | pays off on: freeze | PoB models it: yes
- I am the Thunder... (7621, Invoker) [rule] — Shocking an enemy may create Shocked Ground, and you gain 15% of damage as extra Lightning damage. creates: shocked-ground | pays off on: shock | PoB models it: yes
- Lead me through Grace... (8143, Invoker) [rule] — your Spirit comes from your Body Armour's Energy Shield and Evasion Rating, not from equipment's Spirit modifiers. creates: spirit | pays off on: body-slot, energy-shield, evasion | PoB models it: yes
- Sunder my Enemies... (63713, Invoker) [rule] — Critical Hits ignore enemy monsters' non-negative Elemental Resistances. creates: none | pays off on: crit | PoB models it: yes
- The Soul Springs Eternal (63236, Invoker) — Meta skills gain 35% more Energy and reserve 50% more efficiently.

## Acolyte of Chayula

- Archon of Chayula (34567, Acolyte of Chayula) — grants the skill Archon of Chayula.
- Chayula's Gift (59759, Acolyte of Chayula) [rule] — your Chaos Resistance is doubled, +10% to maximum Chaos Resistance, and you take 20% of Physical damage as Chaos. creates: resistance | pays off on: none | PoB models it: yes
- Grasp of the Void (31116, Acolyte of Chayula) — grants the skill Void Illusion.
- Herald of the Dreamer (34817, Acolyte of Chayula) — grants the skill Herald of Chayula.
- Lucid Dreaming (52395, Acolyte of Chayula) — your Remnants have 50% increased effect and range, and you choose the colour of the Flames of Chayula you manifest: Purple, Blue or Red.
- Order of the Keepers (18826, Acolyte of Chayula) — grants the skill Keeper of the Flame.
- Sap of Nightmares (25781, Acolyte of Chayula) [rule] — Leech recovers from your Chaos damage as well as Physical. creates: leech | pays off on: none | PoB models it: yes
- Shared Teachings (41076, Acolyte of Chayula) — your Melee Hits and your Keeper of the Flame's grant each other Flame Training, and grants the skill Dreamer's Path.
- Threads of Chaos (3781, Acolyte of Chayula) [rule] — choose Unravelling (your Chaos damage also builds Freeze, Ignite or Shock, switching among them, as PoB defines it) or a fixed Weaving: Chaos damage from Hits also counts toward Flammability and Ignite magnitude (Weaving Fire), Freeze buildup (Weaving Cold) or Shock chance (Weaving Lightning). creates: freeze, ignite, shock | pays off on: none | PoB models it: partly
- Waking Dream (50098, Acolyte of Chayula) — grants the skill Into the Breach.

## Oracle

- Converging Paths (4197, Oracle) — grants the skill Moment of Vulnerability.
- Entwined Realities (32905, Oracle) [rule] — non-keystone passives within a medium radius of an allocated keystone can be allocated without connecting them to your tree. creates: passive-tree | pays off on: none | PoB models it: yes
- Fateful Vision (37782, Oracle) — grants the skill Align Fate.
- Forced Outcome (55135, Oracle) [rule] — your Critical Hits are Inevitable: a failed Critical Hit roll is rolled again, up to three times, each later Critical Hit with a smaller Critical Damage Bonus (as PoB defines it). creates: crit | pays off on: none | PoB models it: yes
- Harmony Within (30904, Oracle) [rule] — while your Mana is higher than your Life, Hit damage is taken from Mana first, for 15% less maximum Life and Mana. creates: none | pays off on: mana | PoB models it: partly
- The Lesser Harm (34313, Oracle) [rule] — enemies' Critical Hit chance and Hit damage against you are Unlucky. creates: luck | pays off on: none | PoB models it: partly
- The Unseen Path (5571, Oracle) — grants Walk the Paths Not Taken, which the pinned PoB doesn't define.
- Unnamed Heartwood (52374, Oracle) [rule] — Totems die 6 seconds after their Life reaches zero, one more Totem, and Totems' skills have 50% increased Cost Efficiency. creates: none | pays off on: totem | PoB models it: partly

## Shaman

- Avatar of Evolution (61983, Shaman) — takes 5% of Physical damage as each Element, and Adaptations last 5 seconds with double effect.
- Bringer of the Apocalypse (28745, Shaman) — grants the skill Apocalypse.
- Druidic Champion (56933, Shaman) [rule] — Rage also empowers Spells: 1% more Spell damage per 2 Rage. creates: none | pays off on: rage | PoB models it: yes
- Furious Wellspring (35762, Shaman) [rule] — Rage no longer decays but regenerates (6% per second, scaled by Mana Regeneration modifiers), and skills cost 5 more Rage. creates: rage | pays off on: none | PoB models it: yes
- Reactive Growth (58646, Shaman) — 10% less Elemental damage taken, and you Adapt to each Hit's strongest Element for less damage of that Element.
- Sacred Flow (16204, Shaman) [rule] — each empty Charm slot grants 40 Spirit. creates: spirit | pays off on: charm | PoB models it: yes
- Turning of the Seasons (62523, Shaman) — enemies in your Presence have Exposure, and you gain 10% of damage as extra damage of a random Element.
- Wisdom of the Maji (42253, Shaman) [rule] — you gain the benefits of Bonded modifiers on your Runes and Idols. creates: none | pays off on: socket | PoB models it: yes

## Keystones

- Ancestral Bond (45202, keystone) [rule] — your Totem Limit is doubled and placing Totems needs no Charges, but each Totem reserves 75 Spirit. creates: totem | pays off on: spirit | PoB models it: partly
- Arcane Archery (55208, keystone) [rule] — you can equip a Wand while wielding a Bow, with 50% less bonuses from the Wand. creates: none | pays off on: weapon-slot, offhand-slot | PoB models it: yes
- Avatar of Fire (18684, keystone) [rule] — 75% of your damage is converted to Fire, and you deal no damage of other types. creates: damage-conversion | pays off on: none | PoB models it: yes
- Blackflame Covenant (42680, keystone) [rule] — Fire Spells convert all their Fire damage to Chaos, that Chaos damage still builds Flammability and Ignite, and their Ignites deal Chaos damage. creates: damage-conversion, ignite | pays off on: none | PoB models it: yes
- Blood Magic (51749, keystone) [rule] — you have no Mana, and skills cost Life instead. creates: none | pays off on: life | PoB models it: yes
- Bulwark (56605, keystone) [rule] — Dodge Roll no longer avoids damage; you take 30% less damage from Hits while Dodge Rolling instead. creates: none | pays off on: on-dodge | PoB models it: partly
- Chaos Inoculation (56349, keystone) [rule] — your maximum Life is 1, and you are immune to Chaos damage and Bleeding. creates: none | pays off on: energy-shield | PoB models it: yes
- Conduit (33979, keystone) [rule] — Charges you would gain go to allies in your Presence instead. creates: none | pays off on: endurance-charge, frenzy-charge, power-charge | PoB models it: no
- Crimson Assault (9085, keystone) [rule] — your Bleeding is Aggravated and lasts 1 second at base, with 50% more magnitude. creates: none | pays off on: bleed | PoB models it: yes
- Eldritch Battery (57513, keystone) [rule] — your maximum Energy Shield becomes maximum Mana, and Mana costs are doubled. creates: mana | pays off on: energy-shield | PoB models it: yes
- Elemental Equilibrium (46742, keystone) [rule] — you create the next Element's Infusion Remnants instead: Lightning in place of Fire, Cold in place of Lightning, Fire in place of Cold. creates: infusion, remnant | pays off on: none | PoB models it: no
- Embrace the Night (14793, keystone) [rule] — you have no Spirit; instead you have Nightguard (100, plus 10 per level), and damage that would take your Life or Energy Shield Reserves Nightguard instead when it can, for 5 seconds. creates: none | pays off on: none | PoB models it: partly
- Emergency Aid (33255, keystone) [rule] — your Companions use your Life Flasks when they reach Low Life. creates: none | pays off on: companion, flask | PoB models it: no
- Eternal Youth (33404, keystone) [rule] — your Life recharges instead of your Energy Shield, with 50% less Life recovery from Flasks. creates: none | pays off on: energy-shield, life | PoB models it: yes
- Giant's Blood (32349, keystone) [rule] — you can wield Two-Handed Axes, Maces and Swords in one hand, for triple Attribute requirements and half the Life from Strength. creates: none | pays off on: weapon-slot, offhand-slot | PoB models it: yes
- Glancing Blows (19288, keystone) [rule] — your chance to Evade is Unlucky and your chance to Deflect is Lucky. creates: none | pays off on: evasion, deflection | PoB models it: yes
- Heartstopper (34497, keystone) [rule] — you take 50% less damage over time from a source that started in the past second, and 50% more after that. creates: none | pays off on: none | PoB models it: no
- Hollow Palm Technique (64601, keystone) [rule] — with both hand slots empty you Attack as though wielding a Quarterstaff, its damage from the skill's level, with Attack speed from your armour's Evasion and Critical Hit chance from its Energy Shield. creates: none | pays off on: weapon-slot, evasion, energy-shield | PoB models it: yes
- Indomitable Will (16498, keystone) [rule] — modifiers that add a percentage of maximum Energy Shield to your Stun or Ailment Threshold add that percentage of maximum Mana instead. creates: none | pays off on: mana | PoB models it: no
- Iron Reflexes (28492, keystone) [rule] — all your Evasion Rating becomes Armour. creates: armour | pays off on: evasion | PoB models it: yes
- Lord of the Wilds (61942, keystone) [rule] — you can equip a non-unique Sceptre while wielding a Talisman, for 50% less Spirit and 50% less Reservation Efficiency of non-Minion skills. creates: none | pays off on: weapon-slot, offhand-slot | PoB models it: yes
- Mind Over Matter (45918, keystone) [rule] — all damage is taken from Mana before Life, with 50% less Mana recovery. creates: none | pays off on: mana | PoB models it: yes
- Necromantic Talisman (39935, keystone) [rule] — every bonus from your equipped Amulet applies to your Minions instead of you. creates: none | pays off on: amulet-slot | PoB models it: no
- Oasis (25100, keystone) [rule] — you can't use Charms, for 30% more recovery from Flasks. creates: none | pays off on: flask | PoB models it: yes
- Pain Attunement (55048, keystone) — 20% more damage for 8 seconds when an enemy Hits you on Low Life, and Hits against you have 50% more Critical Damage Bonus.
- Primal Hunger (37484, keystone) [rule] — Rage has no effect of its own, but its maximum doubles and it regenerates from Rage spent. creates: rage | pays off on: none | PoB models it: partly
- Resolute Technique (44017, keystone) [rule] — you never deal Critical Hits, and your Accuracy Rating is doubled. creates: accuracy | pays off on: none | PoB models it: yes
- Resonance (25520, keystone) [rule] — you gain the next Charge type instead: Power in place of Frenzy, Frenzy in place of Endurance, Endurance in place of Power. creates: endurance-charge, frenzy-charge, power-charge | pays off on: none | PoB models it: no
- Ritual Cadence (11230, keystone) [rule] — Invocation skills trigger their Spells every 2 seconds instead, gaining no Energy meanwhile, and the Spells cost 50% less Energy. creates: none | pays off on: energy | PoB models it: no
- Scarred Faith (49547, keystone) [rule] — Energy Shield neither recharges nor regenerates and can't exceed your Armour; instead it recoups part of the Physical damage you prevent, more per enemy Power. creates: energy-shield | pays off on: armour | PoB models it: partly
- Trarthan Ingenuity (33420, keystone) [rule] — you can use Grenade skills with any main hand Martial Weapon, and they consume 10 Mana Flask charges. creates: none | pays off on: weapon-slot, flask | PoB models it: partly
- Trusted Kinship (41861, keystone) [rule] — you can have two Companions of different types, and Companion skills reserve more efficiently while other skills reserve less. creates: companion, minion-count | pays off on: none | PoB models it: partly
- Unwavering Stance (14540, keystone) [rule] — you can't be Light Stunned, Hits taken while Sprinting cause only 35% Heavy Stun buildup, and Sprinting's Movement Speed bonus is halved. creates: none | pays off on: none | PoB models it: partly
- Vaal Pact (33369, keystone) [rule] — you recover Life only from Leech, which leeches 50% more but 67% more slowly and continues at full Life. creates: none | pays off on: leech | PoB models it: yes
- Whispers of Doom (47759, keystone) [rule] — you can apply one more Curse, and Curses take twice as long to activate. creates: curse | pays off on: none | PoB models it: yes
- Wildsurge Incantation (49363, keystone) — Storm and Plant Spells deal 50% more damage and cost 50% less, with 75% less duration.
- Withering Disintegration (59451, keystone) [rule] — Withered you inflict also increases the Chaos Hit damage enemies take, and you deal no damage over time. creates: none | pays off on: none | PoB models it: no
- Zealot's Oath (52, keystone) [rule] — Energy Shield doesn't recharge; instead excess Life Regeneration goes to Energy Shield. creates: energy-shield | pays off on: recovery | PoB models it: yes
