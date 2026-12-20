

import { ArmyData, Stratagem, ScoringRule, Edition, EditionRules, ForceDisposition, SecondaryMode, PlayerRoundData } from './types';

export const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw1ilEdxEBxRbNKsB_g0avlAUnkHNTsncufmMeUf7zKAwF1RZ3dqYbu_IlftmaG4SPT/exec';

export const PLAYERS = [
  "Dylan", "Michiel", "Stijn", "Maarten", "Sven", "Stef", "Steven","Sam"
];

export const MISSIONS = [
   "Burden of Trust", "Hidden Supplies", "Linchpin", "Purge the Foe",
  "Scorched Earth", "Supply Drop", "Take and Hold", "Terraform",
  "The Ritual", "Unexploded Ordnance"
];

// Default Rule: Additive 5s
const STANDARD_PRIMARY: ScoringRule = {
  type: 'additive',
  description: 'Score 5 VP per objective marker you control at the end of your Command phase (or end of turn in Battle Round 5), up to 15 VP per round.',
  groups: [
    {
      label: 'Objectives Controlled',
      description: 'Tap +5 for each objective marker you control (1+, 2+, or more than opponent depending on mission).',
      buttons: [5, 5, 5],
      max: 15
    }
  ],
  max: 15
};

export const PRIMARY_SCORING: Record<string, ScoringRule> = {
  "Burden of Trust": {
    type: 'additive',
    description: 'End of Command phase (or R5 end of turn): 4 VP per objective controlled (excluding home), plus 2 VP per guarded objective.',
    max: 26,
    groups: [
      { label: "Control Objectives", description: "+4 VP for each non-home objective you control (Max 16)", buttons: [4, 4, 4, 4], max: 16 },
      { label: "Guard Objectives", description: "+2 VP for each objective guarded by an eligible unit (Max 10)", buttons: [2, 2, 2, 2, 2], max: 10 }
    ]
  },
  "Hidden Supplies": {
    ...STANDARD_PRIMARY,
    description: 'End of Command phase (R2–5): 5 VP each for controlling 1+, 2+, or more objectives than your opponent (with extra NML markers).'
  },
  "Linchpin": {
    type: 'additive',
    description: 'Home objective matters: score 3 VP per objective if you do not hold home, or 3 VP for home + 5 VP per other objective if you hold home.',
    max: 15,
    groups: [
      { label: "Without Home Objective", description: "+3 VP per objective controlled when you do not control your home objective (Max 12)", buttons: [3, 3, 3, 3], max: 12 },
      { label: "With Home Objective", description: "+3 VP for your home objective, then +5 VP for each other objective controlled (Max 15)", buttons: [3, 5, 5, 5, 5], max: 15 }
    ]
  },
  "Purge the Foe": {
    type: 'additive',
    description: 'Score for destroying enemy units each round and controlling objectives (End of Battle Round / Command phase).',
    max: 16,
    groups: [
      { label: "1+ Enemy Unit Destroyed", description: "+4 VP if 1 or more enemy units were destroyed this round", buttons: [4], max: 4 },
      { label: "More Units Destroyed", description: "+4 VP if you destroyed more enemy units than your opponent", buttons: [4], max: 4 },
      { label: "Objective Control", description: "+4 VP for controlling 1+ objective, +4 VP for controlling more than opponent", buttons: [4, 4], max: 8 }
    ]
  },
  "Scorched Earth": {
    type: 'additive',
    description: 'Score 5 VP per controlled objective (up to 10 VP) and burn NML/opponent objectives for 5 or 10 VP.',
    max: 20,
    groups: [
      { label: "Burn Objectives", description: "+5 VP for burning NML objective, +10 VP for opponent's home objective (Max 10)", buttons: [5, 10], max: 10 },
      { label: "Control Objectives", description: "+5 VP per controlled objective (Max 10)", buttons: [5, 5], max: 10 }
    ]
  },
  "Supply Drop": {
    type: 'additive',
    description: 'No Man\'s Land objectives scale in value: 5 VP in R2–3, 8 VP in R4, and 15 VP for the final remaining objective in R5.',
    max: 16,
    groups: [
      { label: "Rounds 2 & 3", description: "+5 VP per No Man's Land objective controlled", buttons: [5, 5, 5], max: 15 },
      { label: "Round 4", description: "+8 VP per remaining No Man's Land objective controlled", buttons: [8, 8], max: 16 },
      { label: "Round 5", description: "+15 VP for controlling the final remaining No Man's Land objective", buttons: [15], max: 15 }
    ]
  },
  "Take and Hold": {
    ...STANDARD_PRIMARY,
    description: 'End of Command phase (R2–5): 5 VP for each objective marker you control, up to 15 VP per round.'
  },
  "Terraform": {
    type: 'additive',
    description: 'Control objectives for 4 VP each (Max 12 VP) plus 1 VP per terraformed objective you control/held.',
    max: 16,
    groups: [
      { label: "Terraformed Objectives", description: "+1 VP per terraformed objective (Max 4)", buttons: [1, 1, 1, 1], max: 4 },
      { label: "Control Objectives", description: "+4 VP per controlled objective (Max 12)", buttons: [4, 4, 4, 4], max: 12 }
    ]
  },
  "The Ritual": {
    ...STANDARD_PRIMARY,
    description: 'Spawn new NML objectives via The Ritual action; score 5 VP per objective controlled at Command phase (Max 15 VP).'
  },
  "Unexploded Ordnance": {
    type: 'additive',
    description: 'Push NML hazard markers forward; end-of-turn VP scales by distance to opponent deployment zone.',
    max: 24,
    groups: [
      { label: "In Opponent Deployment", description: "+8 VP per objective wholly within opponent's deployment zone", buttons: [8, 8, 8], max: 24 },
      { label: "Within 6\" of Opponent DZ", description: "+5 VP per objective within 6\" of opponent's deployment zone", buttons: [5, 5, 5], max: 15 },
      { label: "Within 12\" of Opponent DZ", description: "+2 VP per objective within 12\" of opponent's deployment zone", buttons: [2, 2, 2], max: 6 }
    ]
  },
  'default': STANDARD_PRIMARY
};

// --- 11th Edition (Chapter Approved 2026-27) Force Dispositions & 5x5 Primary Matrix ---
export const FORCE_DISPOSITIONS: ForceDisposition[] = [
  'Take and Hold',
  'Purge the Foe',
  'Disruption',
  'Reconnaissance',
  'Priority Assets'
];

export const FORCE_DISPOSITION_DESCRIPTIONS: Record<ForceDisposition, string> = {
  'Take and Hold': 'Objective control & holding territory',
  'Purge the Foe': 'Destroying enemy units & combat pressure',
  'Disruption': 'Denying opponent objectives & interference',
  'Reconnaissance': 'Forward scouting & board presence',
  'Priority Assets': 'Relic extraction & tactical objective actions'
};

// Row = your Force Disposition, Column = opponent's Force Disposition
export const FORCE_DISPOSITION_MATRIX: Record<ForceDisposition, Record<ForceDisposition, string>> = {
  'Take and Hold': {
    'Take and Hold': 'Battlefield Dominance',
    'Purge the Foe': 'Immovable Object',
    'Disruption': 'Determined Acquisition',
    'Reconnaissance': 'Purge and Secure',
    'Priority Assets': 'Inescapable Dominion'
  },
  'Purge the Foe': {
    'Take and Hold': 'Unstoppable Force',
    'Purge the Foe': 'Meatgrinder',
    'Disruption': 'Punishment',
    'Reconnaissance': 'Consecrate',
    'Priority Assets': "Destroyer's Wrath"
  },
  'Disruption': {
    'Take and Hold': 'Death Trap',
    'Purge the Foe': 'Delaying Action',
    'Disruption': 'Outmanoeuvre',
    'Reconnaissance': 'Smoke and Mirrors',
    'Priority Assets': 'Locate and Deny'
  },
  'Reconnaissance': {
    'Take and Hold': 'Reconnaissance Sweep',
    'Purge the Foe': 'Triangulation',
    'Disruption': 'Surveil the Foe',
    'Reconnaissance': 'Gather Intel',
    'Priority Assets': 'Search and Scour'
  },
  'Priority Assets': {
    'Take and Hold': 'Secure Asset',
    'Purge the Foe': 'Vital Link',
    'Disruption': 'Extract Relic',
    'Reconnaissance': 'Vanguard Operation',
    'Priority Assets': 'Sabotage'
  }
};

export const getPrimaryMissionForDisposition = (
  ownDisposition?: ForceDisposition,
  opponentDisposition?: ForceDisposition
): string => {
  if (!ownDisposition || !opponentDisposition) return '';
  return FORCE_DISPOSITION_MATRIX[ownDisposition]?.[opponentDisposition] || '';
};

export const PRIMARY_MISSION_NOTES_11TH: Record<string, string> = {
  'Battlefield Dominance': 'R1–2 End of Turn: +2 VP more objectives. R2+ Command / R5 Turn: +3 VP per objective (+2 VP non-home if you hold home).',
  'Immovable Object': 'Any round End of Turn: +3 VP for 1+ central obj. R2–4 Command / R5 Turn: +5 VP per non-home objective.',
  'Determined Acquisition': 'Any round End of Turn: +2 VP newly controlled non-home obj. R2+ Command / R5 Turn: +3 VP/non-home obj (+3 VP if enemy territory).',
  'Purge and Secure': 'Any round End of Turn: +3 VP kill near obj / from obj. R2+ Command / R5 Turn: +4 VP/non-home obj. R2+ Turn: +3 VP newly controlled.',
  'Inescapable Dominion': 'Any round End of Turn: +4 VP for 3+ obj. R2+ Command / R5 Turn: +5 VP for 2+ obj, +4 VP more than opp. End of Battle: +5 VP opp home.',
  'Unstoppable Force': 'Any round End of Turn: +3 VP kill. R2+ Command / R5 Turn: +4 VP/non-home obj. R2+ Turn: +3 VP newly controlled. End of Battle: +5 VP central.',
  'Meatgrinder': 'Any round End of Turn: +3 VP kill. R2+ Command / R5 Turn: +4 VP 1+ non-home obj. R2+ Turn: +5 VP out-kill prev turn, +5 VP opp home.',
  'Punishment': 'Any round End of a Turn: +5 VP condemned unit removed. R2+ Command / R5 Turn: +4 VP 1+ non-home obj, +5 VP more obj. End of Battle: +8 VP opp home.',
  'Consecrate': 'Any round End of Turn: 3 VP (1–2 consecrated) or 6 VP (3+). R2+ Command / R5 Turn: +4 VP 1+ non-home obj, +4 VP more obj. End of Battle: +5 VP opp home consecrated.',
  "Destroyer's Wrath": 'Any round End of Turn: +3 VP kill. R2+ Command / R5 Turn: +4 VP 1+ non-home obj, +6 VP more obj. R2+ Turn: +4 VP out-kill prev turn.',
  'Death Trap': 'Any round End of Turn: +2 VP/trapped area (+3 VP if obj), +3 VP kill in trapped area. R2+ Command / R5 Turn: +4 VP 1+ non-home obj.',
  'Delaying Action': 'Any round End of Turn: +2 VP per kill. R2+ Command / R5 Turn: +4 VP 1+ non-home obj. R2+ Turn: +3 VP central + expansion.',
  'Outmanoeuvre': 'Any round End of Turn: +10 VP opp home. R1 Turn: +4 VP/non-home obj. R2–3 Command: +5 VP/non-home obj. R4–5 Turn: +6 VP/non-home obj.',
  'Smoke and Mirrors': 'Any round End of Turn: +2 VP/decoyed obj (+2 VP enemy territory). R2+ Command / R5 Turn: +4 VP 1+ non-home obj. End of Battle: +10 VP 4+ decoyed.',
  'Locate and Deny': 'Any round End of Turn: +4 VP kill near obj, +4 VP last marker held. R2+ Command / R5 Turn: +4 VP 1+ non-home obj. End of Battle: +5 VP last marker held.',
  'Reconnaissance Sweep': 'Any round End of Turn: 3/6 VP (3/4 quarters), +1 VP/kill. R2+ Command / R5 Turn: +3 VP 1+ non-home obj.',
  'Triangulation': 'R2+ Command / R5 Turn: +4 VP 1+ non-home obj. R2+ Turn: 3/6/10 VP (1/2/3+ triangulated). End of Battle: +10 VP for 4+ obj.',
  'Surveil the Foe': 'Any round End of Turn: +4 VP surveil. R2+ Command / R5 Turn: +4 VP 1+ non-home obj, +4 VP more obj. R2+ Turn: +5 VP no opp markers.',
  'Gather Intel': 'R1 Turn: +6 VP central. R2+ Command / R5 Turn: +4 VP 1+ non-home obj. R2+ Turn: +7 VP/Extract Intel. End of Battle: +5 VP 3+ markers, +5 VP opp home.',
  'Search and Scour': 'Any round End of Turn: +3 VP central, +2 VP kill in terrain. R2+ Command / R5 Turn: +4 VP/non-home obj. End of Battle: +5 VP no enemy in territory.',
  'Secure Asset': 'Any round End of Turn: +4 VP Secure Asset action, +2 VP kill near central. R2+ Command / R5 Turn: +4 VP 1+ non-home obj, +4 VP 3+ obj.',
  'Vital Link': 'Any round End of Turn: +2 VP central (+1 VP per op marker). R2+ Command / R5 Turn: +4 VP 1+ non-home obj (+4 VP central). End of Battle: +10 VP opp home.',
  'Extract Relic': 'Any round End of Turn: +4 VP sensor sweep, +3 VP kill near obj, +4 VP last opp marker. R2+ Command / R5 Turn: +4 VP 1+ non-home obj. End of Battle: +5 VP last opp marker.',
  'Vanguard Operation': 'Any round End of Turn: +4 VP vanguard op, +2 VP kill. R2+ Command / R5 Turn: +4 VP 1+ non-home obj. End of Battle: +10 VP opp home.',
  'Sabotage': 'Any round End of Turn: +3 VP/sabotage (+2 VP enemy territory obj). R2+ Command / R5 Turn: +4 VP 1+ non-home obj.'
};

export const PRIMARY_SCORING_11TH: Record<string, ScoringRule> = {
  'Battlefield Dominance': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Battlefield Dominance'],
    max: 15,
    groups: [
      {
        label: 'Control More Objectives',
        description: 'You control more objectives than your opponent.',
        timing: 'R1–2 · End of your turn',
        minRound: 1,
        maxRound: 2,
        buttons: [2],
        max: 2
      },
      {
        label: 'Objectives Controlled',
        description: '+3 VP for each objective you control.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [3, 3, 3, 3, 3],
        max: 15
      },
      {
        label: 'Home Objective Bonus',
        description: '+2 VP per non-home objective if you control your home objective.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [2, 2, 2, 2],
        max: 8
      }
    ]
  },
  'Immovable Object': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Immovable Object'],
    max: 15,
    groups: [
      {
        label: 'Central Objective Control',
        description: 'You control one or more central objectives.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Non-Home Objectives Controlled',
        description: '+5 VP for each objective you control (excluding home objective).',
        timing: 'R2–4 · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [5, 5, 5, 5],
        max: 15
      }
    ]
  },
  'Determined Acquisition': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Determined Acquisition'],
    max: 15,
    groups: [
      {
        label: 'Newly Controlled Objective',
        description: 'Control 1+ non-home objective you did not control at the start of your turn.',
        timing: 'Any round · End of your turn',
        buttons: [2],
        max: 2
      },
      {
        label: 'Non-Home Objectives Controlled',
        description: '+3 VP for each objective you control (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [3, 3, 3, 3],
        max: 12
      },
      {
        label: 'Enemy Territory Bonus',
        description: '+3 VP for each of those objectives in your opponent\'s territory.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [3, 3],
        max: 6
      }
    ]
  },
  'Purge and Secure': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Purge and Secure'],
    max: 15,
    groups: [
      {
        label: 'Objective Kill Condition',
        description: 'Destroyed enemy unit from an objective OR enemy that started turn near an objective.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Non-Home Objectives Controlled',
        description: '+4 VP for each objective you control (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4, 4, 4, 4],
        max: 15
      },
      {
        label: 'Newly Controlled Objective',
        description: 'Control 1+ non-home objective you did not control at the start of your turn.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [3],
        max: 3
      }
    ]
  },
  'Inescapable Dominion': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Inescapable Dominion'],
    max: 15,
    groups: [
      {
        label: 'Hold 3+ Objectives',
        description: 'You control three or more objectives.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold 2+ / More Than Opponent',
        description: '+5 VP for 2+ objectives controlled · +4 VP for controlling more than opponent.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [5, 4],
        max: 9
      },
      {
        label: "Control Opponent's Home Objective",
        description: 'You control your opponent\'s home objective at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Unstoppable Force': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Unstoppable Force'],
    max: 15,
    groups: [
      {
        label: 'Enemy Unit Destroyed',
        description: 'One or more enemy units were destroyed this turn.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Non-Home Objectives Controlled',
        description: '+4 VP for each objective you control (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4, 4, 4, 4],
        max: 15
      },
      {
        label: 'Newly Controlled Objective',
        description: 'Control 1+ non-home objective you did not control at the start of your turn.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [3],
        max: 3
      },
      {
        label: 'Control 1+ Central Objective',
        description: 'You control one or more central objectives at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Meatgrinder': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Meatgrinder'],
    max: 15,
    groups: [
      {
        label: 'Enemy Unit Destroyed',
        description: 'One or more enemy units were destroyed this turn.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Out-Kill Previous Turn',
        description: 'More enemy units destroyed this turn than friendly units destroyed in the previous turn.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [5],
        max: 5
      },
      {
        label: "Control Opponent's Home Objective",
        description: 'You control your opponent\'s home objective.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Punishment': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Punishment'],
    max: 15,
    groups: [
      {
        label: 'Condemned Unit Removed',
        description: '1+ condemned enemy unit left the battlefield this turn (can score on either turn).',
        timing: 'Any round · End of a turn',
        buttons: [5, 5],
        max: 10
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold More Objectives',
        description: 'You control more objectives than your opponent.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [5],
        max: 5
      },
      {
        label: "Control Opponent's Home Objective",
        description: 'You control your opponent\'s home objective at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [8],
        max: 8
      }
    ]
  },
  'Consecrate': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Consecrate'],
    max: 15,
    groups: [
      {
        label: 'Consecrated Objectives',
        description: '3 VP for 1–2 consecrated objectives, OR 6 VP for 3+ (tap both for 6 VP).',
        timing: 'Any round · End of your turn',
        buttons: [3, 3],
        max: 6
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold More Objectives',
        description: 'You control more objectives than your opponent.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: "Opponent's Home Consecrated",
        description: 'Your opponent\'s home objective is consecrated at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5],
        max: 5
      }
    ]
  },
  "Destroyer's Wrath": {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH["Destroyer's Wrath"],
    max: 15,
    groups: [
      {
        label: 'Enemy Unit Destroyed',
        description: 'One or more enemy units were destroyed this turn.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold More Objectives',
        description: 'You control more objectives than your opponent.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [6],
        max: 6
      },
      {
        label: 'Out-Kill Previous Turn',
        description: 'More enemy units destroyed this turn than friendly units destroyed in the previous turn.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [4],
        max: 4
      }
    ]
  },
  'Death Trap': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Death Trap'],
    max: 15,
    groups: [
      {
        label: 'Terrain Areas Trapped',
        description: '+2 VP for each terrain area trapped this turn (Booby Trap action).',
        timing: 'Any round · End of your turn',
        buttons: [2, 2, 2, 2],
        max: 8
      },
      {
        label: 'Trapped Objective Bonus',
        description: '+3 VP cumulative for each trapped terrain area that is an objective.',
        timing: 'Any round · End of your turn',
        buttons: [3, 3, 3],
        max: 9
      },
      {
        label: 'Kill in Trapped Terrain',
        description: '1+ enemy unit that started turn within a terrain area destroyed (if area is trapped).',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      }
    ]
  },
  'Delaying Action': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Delaying Action'],
    max: 15,
    groups: [
      {
        label: 'Enemy Units Destroyed',
        description: '+2 VP for each enemy unit destroyed this turn.',
        timing: 'Any round · End of your turn',
        buttons: [2, 2, 2, 2, 2, 2],
        max: 12
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objectives).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Central + Expansion Control',
        description: 'You control 1+ central objective and 1+ expansion objective.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [3],
        max: 3
      }
    ]
  },
  'Outmanoeuvre': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Outmanoeuvre'],
    max: 15,
    groups: [
      {
        label: "Control Opponent's Home Objective",
        description: 'You control your opponent\'s home objective.',
        timing: 'Any round · End of your turn',
        buttons: [10],
        max: 10
      },
      {
        label: 'Non-Home Objectives (R1)',
        description: '+4 VP for each objective you control (excluding home objective).',
        timing: 'R1 · End of your turn',
        minRound: 1,
        maxRound: 1,
        buttons: [4, 4, 4, 4],
        max: 15
      },
      {
        label: 'Non-Home Objectives (R2–3)',
        description: '+5 VP for each objective you control (excluding home objective).',
        timing: 'R2–3 · End of Command phase',
        minRound: 2,
        maxRound: 3,
        buttons: [5, 5, 5, 5],
        max: 15
      },
      {
        label: 'Non-Home Objectives (R4–5)',
        description: '+6 VP for each objective you control (excluding home objective).',
        timing: 'R4–5 · End of your turn',
        minRound: 4,
        maxRound: 5,
        buttons: [6, 6, 6],
        max: 15
      }
    ]
  },
  'Smoke and Mirrors': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Smoke and Mirrors'],
    max: 15,
    groups: [
      {
        label: 'Decoyed Objectives',
        description: '+2 VP for each objective that is decoyed (Decoy action).',
        timing: 'Any round · End of your turn',
        buttons: [2, 2, 2, 2],
        max: 8
      },
      {
        label: 'Enemy Territory Decoy Bonus',
        description: '+2 VP cumulative for each decoyed objective in your opponent\'s territory.',
        timing: 'Any round · End of your turn',
        buttons: [2, 2],
        max: 4
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: '4+ Objectives Decoyed',
        description: 'Four or more objectives are decoyed at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [10],
        max: 10
      }
    ]
  },
  'Locate and Deny': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Locate and Deny'],
    max: 15,
    groups: [
      {
        label: 'Kill Near Objective',
        description: '1+ enemy unit that started turn within range of an objective was destroyed.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Final Operation Marker Held',
        description: 'Only 1 of your operation markers remains & your unit holds its terrain uncontested.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Final Operation Marker Held',
        description: 'Only 1 operation marker remains & your unit holds its terrain uncontested at end of battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Reconnaissance Sweep': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Reconnaissance Sweep'],
    max: 15,
    groups: [
      {
        label: 'Table Quarters Presence',
        description: '3 VP for 3 quarters (>6" from centre), OR 6 VP for all 4 quarters (tap both for 6 VP).',
        timing: 'Any round · End of your turn',
        buttons: [3, 3],
        max: 6
      },
      {
        label: 'Enemy Units Destroyed',
        description: '+1 VP for each enemy unit destroyed this turn.',
        timing: 'Any round · End of your turn',
        buttons: [1, 1, 1, 1, 1, 1],
        max: 6
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [3],
        max: 3
      }
    ]
  },
  'Triangulation': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Triangulation'],
    max: 15,
    groups: [
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Objectives Triangulated',
        description: '1 obj = 3 VP · 2 obj = 6 VP (3+3) · 3+ obj = 10 VP (3+3+4).',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [3, 3, 4],
        max: 10
      },
      {
        label: 'Control 4+ Objectives',
        description: 'You control four or more objectives at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [10],
        max: 10
      }
    ]
  },
  'Surveil the Foe': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Surveil the Foe'],
    max: 15,
    groups: [
      {
        label: 'Surveilled Enemy Unit',
        description: '1+ enemy unit surveilled this turn (not solely on marked objectives).',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold More Objectives',
        description: 'You control more objectives than your opponent.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'No Opponent Operation Markers',
        description: 'None of your opponent\'s operation markers are on the battlefield.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Gather Intel': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Gather Intel'],
    max: 15,
    groups: [
      {
        label: 'Central Objective Control',
        description: 'You control one or more central objectives.',
        timing: 'R1 · End of your turn',
        minRound: 1,
        maxRound: 1,
        buttons: [6],
        max: 6
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Extract Intelligence Action',
        description: '+7 VP for each friendly unit that completed Extract Intelligence this turn.',
        timing: 'R2+ · End of your turn',
        minRound: 2,
        buttons: [7, 7],
        max: 14
      },
      {
        label: 'Operation Markers (3+) / Opp Home',
        description: '+5 VP for 3+ operation markers on battlefield · +5 VP if 1 is on opponent\'s home objective.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5, 5],
        max: 10
      }
    ]
  },
  'Search and Scour': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Search and Scour'],
    max: 15,
    groups: [
      {
        label: 'Central Objective Control',
        description: 'You control one or more central objectives.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Kill Unit in Terrain Area',
        description: '1+ enemy unit that started the turn within a terrain area was destroyed.',
        timing: 'Any round · End of your turn',
        buttons: [2],
        max: 2
      },
      {
        label: 'Non-Home Objectives Controlled',
        description: '+4 VP for each objective you control (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4, 4, 4, 4],
        max: 15
      },
      {
        label: 'Territory Clear of Enemies',
        description: 'No enemy units are wholly within your territory at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Secure Asset': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Secure Asset'],
    max: 15,
    groups: [
      {
        label: 'Asset Secured',
        description: 'A friendly unit completed the Secure Asset action this turn.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Kill Near Central Objective',
        description: '1+ enemy unit that started turn within range of a central objective destroyed.',
        timing: 'Any round · End of your turn',
        buttons: [2],
        max: 2
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold 3+ Objectives',
        description: 'You control three or more objectives.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      }
    ]
  },
  'Vital Link': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Vital Link'],
    max: 15,
    groups: [
      {
        label: 'Central Objective Control',
        description: 'You control one or more central objectives.',
        timing: 'Any round · End of your turn',
        buttons: [2],
        max: 2
      },
      {
        label: 'Operation Markers on Central Obj',
        description: '+1 VP cumulative for each operation marker within controlled central objective(s).',
        timing: 'Any round · End of your turn',
        buttons: [1, 1, 1, 1, 1],
        max: 5
      },
      {
        label: 'Non-Home Objective (+ Central)',
        description: '+4 VP for 1+ non-home obj · +4 VP cumulative if 1+ is a central objective.',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4, 4],
        max: 8
      },
      {
        label: "Control Opponent's Home Objective",
        description: 'You control your opponent\'s home objective at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [10],
        max: 10
      }
    ]
  },
  'Extract Relic': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Extract Relic'],
    max: 15,
    groups: [
      {
        label: 'Sensor Sweep Action',
        description: 'A friendly unit performed a sensor sweep this turn.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Kill Near Objective',
        description: '1+ enemy unit that started turn within range of an objective was destroyed.',
        timing: 'Any round · End of your turn',
        buttons: [3],
        max: 3
      },
      {
        label: 'Final Opponent Marker Held',
        description: 'Only 1 opp operation marker remains & your unit holds its terrain uncontested.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: 'Final Opponent Marker Held',
        description: 'Only 1 opp operation marker remains & your unit holds its terrain uncontested at end of battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [5],
        max: 5
      }
    ]
  },
  'Vanguard Operation': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Vanguard Operation'],
    max: 15,
    groups: [
      {
        label: 'Vanguard Operation Action',
        description: 'A friendly unit performed a vanguard operation this turn.',
        timing: 'Any round · End of your turn',
        buttons: [4],
        max: 4
      },
      {
        label: 'Enemy Unit Destroyed',
        description: 'One or more enemy units were destroyed this turn.',
        timing: 'Any round · End of your turn',
        buttons: [2],
        max: 2
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      },
      {
        label: "Control Opponent's Home Objective",
        description: 'You control your opponent\'s home objective at the end of the battle.',
        timing: 'End of the battle (no 15/rd cap)',
        isEndOfBattle: true,
        buttons: [10],
        max: 10
      }
    ]
  },
  'Sabotage': {
    type: 'additive',
    description: PRIMARY_MISSION_NOTES_11TH['Sabotage'],
    max: 15,
    groups: [
      {
        label: 'Units Committing Sabotage',
        description: '+3 VP for each friendly unit that committed sabotage this turn.',
        timing: 'Any round · End of your turn',
        buttons: [3, 3, 3, 3],
        max: 12
      },
      {
        label: 'Enemy Territory Sabotage Bonus',
        description: '+2 VP cumulative for each unit sabotaging within range of an enemy territory objective.',
        timing: 'Any round · End of your turn',
        buttons: [2, 2],
        max: 4
      },
      {
        label: 'Hold 1+ Non-Home Objective',
        description: 'You control one or more objectives (excluding home objective).',
        timing: 'R2+ · Command phase (R5: End of turn)',
        minRound: 2,
        buttons: [4],
        max: 4
      }
    ]
  }
};

export const ELEVENTH_PRIMARY_RULE: ScoringRule = {
  type: 'quick',
  description: 'Select both Force Dispositions in Setup to unlock mission-specific VP buttons (max 15 VP/round, 45 VP total).',
  buttons: [1, 2, 3, 4, 5],
  optionLabels: {
    1: 'Minor bonus or single-point marker condition (+1 VP)',
    2: 'Early-turn objective / unit destruction condition (+2 VP)',
    3: 'Standard objective control or action condition (+3 VP)',
    4: 'Major control / end-of-turn threshold condition (+4 VP)',
    5: 'Primary hold or Round 5 objective reward (+5 VP)'
  },
  max: 15
};

export const SECONDARIES = [
    "A TEMPTING TARGET",
    "AREA DENIAL",
    "ASSASSINATION",
    "BEHIND ENEMY LINES",
    "BRING IT DOWN",
    "CLEANSE",
    "CULL THE HORDE",
    "DEFEND STRONGHOLD",
    "DISPLAY OF MIGHT",
    "ENGAGE ON ALL FRONTS",
    "ESTABLISH LOCUS",
    "EXTEND BATTLE LINES",
    "MARKED FOR DEATH",
    "NO PRISONERS",
    "OVERWHELMING FORCE",
    "RECOVER ASSETS",
    "SABOTAGE",
    "SECURE NO MAN'S LAND",
    "STORM HOSTILE OBJECTIVE"
];

export const SECONDARY_SCORING: Record<string, ScoringRule> = {
  "AREA DENIAL": {
    type: 'tiered',
    description: 'End of your turn: keep enemy units away from the centre of the battlefield.',
    options: [0, 2, 5],
    optionLabels: {
      0: 'Enemy units within 3" of centre (not scored)',
      2: 'No enemy units within 3" of centre, and 1+ friendly unit within 3"',
      5: 'No enemy units within 6" of centre, and 1+ friendly unit within 3"'
    },
    max: 5
  },
  "ASSASSINATION": {
    type: 'tiered',
    description: 'Tactical (End of either player\'s turn): Destroy 1+ enemy Character model this turn, or have all enemy Characters destroyed.',
    options: [0, 5],
    optionLabels: {
      0: 'No enemy Character models destroyed',
      5: '1+ enemy Character model destroyed this turn (or all destroyed)'
    },
    max: 5
  },
  "A TEMPTING TARGET": {
    type: 'tiered',
    description: 'Opponent picks a No Man\'s Land objective when drawn; score if you control it at end of turn.',
    options: [0, 5],
    optionLabels: {
      0: 'Do not control the chosen Tempting Target objective',
      5: 'Control the Tempting Target objective at end of your turn'
    },
    max: 5
  },
  "BEHIND ENEMY LINES": {
    type: 'tiered',
    description: 'End of your turn: have non-Aircraft, non-Battle-shocked units wholly in opponent\'s deployment zone.',
    options: [0, 3, 4],
    optionLabels: {
      0: 'No eligible units wholly in opponent\'s deployment zone',
      3: '1 eligible unit wholly within opponent\'s deployment zone',
      4: '2 or more eligible units wholly within opponent\'s deployment zone'
    },
    max: 4
  },
  "BRING IT DOWN": {
    type: 'tiered',
    description: 'End of turn: score for destroying enemy Monster or Vehicle units.',
    options: [0, 2, 4],
    optionLabels: {
      0: 'No enemy Monster or Vehicle units destroyed',
      2: '1 Monster/Vehicle destroyed (Wounds < 15)',
      4: 'Monster/Vehicle with 15+ Wounds or multiple destroyed'
    },
    max: 4
  },
  "CLEANSE": {
    type: 'tiered',
    description: 'Tactical (Shooting phase action on objectives outside your deployment zone).',
    options: [0, 2, 4],
    optionLabels: {
      0: 'Cleanse action not completed',
      2: '1 objective marker cleansed outside your DZ',
      4: '2 or more objective markers cleansed outside your DZ'
    },
    max: 4
  },
  "CULL THE HORDE": {
    type: 'tiered',
    description: 'End of turn: destroy an enemy unit with Starting Strength 20+ (or 25+ Wounds).',
    options: [0, 5],
    optionLabels: {
      0: 'No eligible Horde unit destroyed',
      5: 'Destroyed 1+ eligible enemy Horde unit (20+ models / 25+ Wounds)'
    },
    max: 5
  },
  "DEFEND STRONGHOLD": {
    type: 'tiered',
    description: 'End of opponent\'s turn (Battle Round 2+): control objective(s) in your deployment zone.',
    options: [0, 3],
    optionLabels: {
      0: 'Do not control an objective in your deployment zone',
      3: 'Control 1+ objective marker in your deployment zone'
    },
    max: 3
  },
  "DISPLAY OF MIGHT": {
    type: 'tiered',
    description: 'End of your turn (Battle Round 2+): outnumber enemy units in No Man\'s Land.',
    options: [0, 4],
    optionLabels: {
      0: 'Do not have more units in No Man\'s Land than opponent',
      4: 'More eligible friendly units in No Man\'s Land than opponent'
    },
    max: 4
  },
  "ENGAGE ON ALL FRONTS": {
    type: 'tiered',
    description: 'End of your turn: have non-Battle-shocked units wholly in different table quarters (>6" from center).',
    options: [0, 1, 2, 4],
    optionLabels: {
      0: 'Units in fewer than 2 table quarters',
      1: 'Units in 2 different table quarters',
      2: 'Units in 3 different table quarters',
      4: 'Units in all 4 table quarters'
    },
    max: 4
  },
  "ESTABLISH LOCUS": {
    type: 'tiered',
    description: 'Action completed at end of turn in No Man\'s Land or opponent\'s deployment zone.',
    options: [0, 2, 4],
    optionLabels: {
      0: 'Establish Locus action not completed',
      2: 'Action completed within No Man\'s Land',
      4: 'Action completed wholly within opponent\'s deployment zone'
    },
    max: 4
  },
  "EXTEND BATTLE LINES": {
    type: 'tiered',
    description: 'End of your turn: control your home objective and at least one No Man\'s Land objective.',
    options: [0, 2, 4],
    optionLabels: {
      0: 'Do not control any No Man\'s Land objective',
      2: 'Control 1+ No Man\'s Land objective (without controlling home)',
      4: 'Control 1+ home objective AND 1+ No Man\'s Land objective'
    },
    max: 4
  },
  "MARKED FOR DEATH": {
    type: 'tiered',
    description: 'Destroy one of the 3 enemy units marked by your opponent at the start of the turn.',
    options: [0, 2, 5],
    optionLabels: {
      0: 'No marked enemy unit destroyed',
      2: 'Gamma target (opponent\'s choice) destroyed',
      5: '1+ Alpha marked enemy unit destroyed'
    },
    max: 5
  },
  "NO PRISONERS": {
    type: 'tiered',
    description: 'End of turn: score 2 VP for each enemy unit destroyed (up to 5 VP).',
    options: [0, 2, 4, 5],
    optionLabels: {
      0: '0 enemy units destroyed',
      2: '1 enemy unit destroyed',
      4: '2 enemy units destroyed',
      5: '3 or more enemy units destroyed (5 VP max)'
    },
    max: 5
  },
  "OVERWHELMING FORCE": {
    type: 'tiered',
    description: 'Destroy enemy units that started the turn within range of an objective marker (3 VP each).',
    options: [0, 3, 5],
    optionLabels: {
      0: 'No enemy unit on an objective destroyed',
      3: '1 enemy unit within range of an objective destroyed',
      5: '2 or more enemy units on objectives destroyed (5 VP max)'
    },
    max: 5
  },
  "RECOVER ASSETS": {
    type: 'tiered',
    description: 'Action completed simultaneously across different areas of the battlefield.',
    options: [0, 3, 5],
    optionLabels: {
      0: 'Recover Assets action not completed by 2+ units',
      3: '2 units completed Recover Assets in different zones',
      5: '3 units completed Recover Assets in all 3 zones'
    },
    max: 5
  },
  "SABOTAGE": {
    type: 'tiered',
    description: 'Action completed within a terrain feature outside your deployment zone.',
    options: [0, 3, 6],
    optionLabels: {
      0: 'Sabotage action not completed',
      3: 'Completed on terrain not in opponent\'s deployment zone',
      6: 'Completed on terrain within opponent\'s deployment zone'
    },
    max: 6
  },
  "SECURE NO MAN'S LAND": {
    type: 'tiered',
    description: 'End of your turn: control objective markers in No Man\'s Land.',
    options: [0, 2, 5],
    optionLabels: {
      0: 'Control 0 No Man\'s Land objectives',
      2: 'Control 1 No Man\'s Land objective',
      5: 'Control 2 or more No Man\'s Land objectives'
    },
    max: 5
  },
  "STORM HOSTILE OBJECTIVE": {
    type: 'tiered',
    description: 'Tactical (End of your turn): control an objective your opponent controlled at the start of the turn.',
    options: [0, 5],
    optionLabels: {
      0: 'Did not take control of a hostile objective',
      5: 'Control 1+ objective marker controlled by opponent at turn start (Tactical: 5 VP)'
    },
    max: 5
  }
};

// --- 11th Edition (Chapter Approved 2026-27) Secondaries ---
export const SECONDARIES_11TH = [
  "A GRIEVOUS BLOW",
  "A TEMPTING TARGET",
  "ASSASSINATION",
  "BEACON",
  "BEHIND ENEMY LINES",
  "BRING IT DOWN",
  "BURDEN OF TRUST",
  "CENTRE GROUND",
  "CLEANSE",
  "DEFEND STRONGHOLD",
  "DISPLAY OF MIGHT",
  "ENGAGE ON ALL FRONTS",
  "FORWARD POSITION",
  "NO PRISONERS",
  "OUTFLANK",
  "OVERWHELMING FORCE",
  "PLUNDER",
  "SECURE NO MAN'S LAND"
];

export const SECONDARY_SCORING_11TH: Record<string, ScoringRule> = {
  "A GRIEVOUS BLOW": {
    type: 'tiered',
    description: 'End of a turn: Destroy 1+ enemy unit with a Starting Strength of 13+ models (up to 5 VP Tactical). Optional redraw if none exist.',
    options: [0, 5],
    optionLabels: {
      0: 'No enemy unit with 13+ starting strength destroyed',
      5: 'Destroyed 1+ enemy unit with 13+ starting strength (5 VP)'
    },
    max: 5
  },
  "A TEMPTING TARGET": {
    type: 'tiered',
    description: 'When drawn, opponent selects a No Man\'s Land objective (excluding home). End of your turn: control it.',
    options: [0, 5],
    optionLabels: {
      0: 'Do not control the chosen Tempting Target objective',
      5: 'Control the chosen Tempting Target objective (5 VP)'
    },
    max: 5
  },
  "ASSASSINATION": {
    type: 'tiered',
    description: 'End of a turn (Tactical): Destroy 1+ enemy Character model this turn, or have all enemy Characters destroyed.',
    options: [0, 5],
    optionLabels: {
      0: 'No enemy Character models destroyed',
      5: '1+ enemy Character destroyed this turn (or all destroyed) (5 VP)'
    },
    max: 5
  },
  "BEACON": {
    type: 'tiered',
    description: 'Pick a friendly beacon unit when drawn. End of opponent\'s turn or R5: keep it alive outside your DZ / territory.',
    options: [0, 3, 5],
    optionLabels: {
      0: 'Beacon unit destroyed or still in your deployment zone',
      3: 'Beacon unit alive outside your deployment zone (3 VP)',
      5: 'Beacon unit alive outside your territory (5 VP)'
    },
    max: 5
  },
  "BEHIND ENEMY LINES": {
    type: 'tiered',
    description: 'End of your turn: 3 VP per eligible friendly unit wholly within opponent\'s deployment zone (up to 5 VP). Optional redraw in R1.',
    options: [0, 3, 5],
    optionLabels: {
      0: 'No eligible units wholly in opponent\'s deployment zone',
      3: '1 eligible unit wholly within opponent\'s deployment zone (3 VP)',
      5: '2+ eligible units wholly within opponent\'s deployment zone (5 VP max)'
    },
    max: 5
  },
  "BRING IT DOWN": {
    type: 'tiered',
    description: 'End of a turn (Tactical): Destroy 1+ enemy model with W 10+ this turn (up to 5 VP). Optional redraw if none exist.',
    options: [0, 5],
    optionLabels: {
      0: 'No enemy model with W 10+ destroyed',
      5: '1+ enemy model with W 10+ destroyed this turn (5 VP)'
    },
    max: 5
  },
  "BURDEN OF TRUST": {
    type: 'tiered',
    description: 'End of opponent\'s turn or R5: 2 VP per guarded objective you control (up to 5 VP).',
    options: [0, 2, 4, 5],
    optionLabels: {
      0: 'No guarded objectives held',
      2: '1 objective guarded (2 VP)',
      4: '2 objectives guarded (4 VP)',
      5: '3+ objectives guarded (5 VP max)'
    },
    max: 5
  },
  "CENTRE GROUND": {
    type: 'tiered',
    description: 'End of your turn: 1+ eligible friendly unit within 3" of centre, with no enemy within 3" (3 VP) or 6" (5 VP).',
    options: [0, 3, 5],
    optionLabels: {
      0: 'Centre contested by enemy units or uncontrolled',
      3: 'No enemy within 3" of centre & friendly within 3" (3 VP)',
      5: 'No enemy within 6" of centre & friendly within 3" (5 VP)'
    },
    max: 5
  },
  "CLEANSE": {
    type: 'tiered',
    description: 'End of your turn: Complete the Cleanse action on non-home objectives (optional redraw if Plunder is active).',
    options: [0, 2, 5],
    optionLabels: {
      0: 'Cleanse action not completed',
      2: '1 objective cleansed this turn (2 VP)',
      5: '2 or more objectives cleansed this turn (5 VP)'
    },
    max: 5
  },
  "DEFEND STRONGHOLD": {
    type: 'additive',
    description: 'R2+, End of opponent\'s turn or R5 (mandatory redraw in R1): Control home objective (+3 VP) + no enemy in your DZ (+2 VP).',
    groups: [
      {
        label: 'Control Home Objective',
        description: 'You control your home objective.',
        timing: 'R2+ · End of opponent\'s turn / R5',
        minRound: 2,
        buttons: [3],
        max: 3
      },
      {
        label: 'Deployment Zone Clear Bonus',
        description: 'No enemy units are within your deployment zone (cumulative).',
        timing: 'R2+ · End of opponent\'s turn / R5',
        minRound: 2,
        buttons: [2],
        max: 2
      }
    ],
    max: 5
  },
  "DISPLAY OF MIGHT": {
    type: 'additive',
    description: 'Any battle round: Have more eligible friendly units than enemy units wholly within No Man\'s Land.',
    groups: [
      {
        label: 'End of Your Turn',
        description: 'More friendly units than enemy units wholly in No Man\'s Land.',
        timing: 'Any round · End of your turn',
        buttons: [2],
        max: 2
      },
      {
        label: "End of Opponent's Turn",
        description: 'More friendly units than enemy units wholly in No Man\'s Land.',
        timing: "Any round · End of opponent's turn",
        buttons: [5],
        max: 5
      }
    ],
    max: 7
  },
  "ENGAGE ON ALL FRONTS": {
    type: 'tiered',
    description: 'End of your turn (Tactical): Have eligible units wholly in 3 or 4 table quarters (>6" from centre).',
    options: [0, 3, 5],
    optionLabels: {
      0: 'Presence in fewer than 3 table quarters',
      3: 'Presence in 3 table quarters (Tactical: 3 VP)',
      5: 'Presence in all 4 table quarters (Tactical: 5 VP)'
    },
    max: 5
  },
  "FORWARD POSITION": {
    type: 'tiered',
    description: 'End of your turn: Control opponent\'s home objective and/or each expansion objective. Optional redraw in R1.',
    options: [0, 5],
    optionLabels: {
      0: 'Condition not met',
      5: 'Control opponent\'s home and/or each expansion objective (5 VP)'
    },
    max: 5
  },
  "NO PRISONERS": {
    type: 'tiered',
    description: 'End of a turn: 2 VP for each enemy unit destroyed this turn (up to 5 VP).',
    options: [0, 2, 4, 5],
    optionLabels: {
      0: '0 enemy units destroyed',
      2: '1 enemy unit destroyed (2 VP)',
      4: '2 enemy units destroyed (4 VP)',
      5: '3 or more enemy units destroyed (5 VP max)'
    },
    max: 5
  },
  "OUTFLANK": {
    type: 'tiered',
    description: 'End of your turn: Eligible units within 6" of battlefield edges outside your territory.',
    options: [0, 3, 5],
    optionLabels: {
      0: 'No eligible units within 6" of edge outside territory',
      3: '1+ unit within 6" of 1+ edge outside territory (3 VP)',
      5: '2+ units within 6" of opposite edges (1+ outside territory) (5 VP)'
    },
    max: 5
  },
  "OVERWHELMING FORCE": {
    type: 'tiered',
    description: 'End of a turn: 3 VP per enemy unit destroyed that started the turn within range of an objective (up to 5 VP).',
    options: [0, 3, 5],
    optionLabels: {
      0: 'No enemy unit on an objective destroyed',
      3: '1 enemy unit on an objective destroyed (3 VP)',
      5: '2 or more enemy units on objectives destroyed (5 VP max)'
    },
    max: 5
  },
  "PLUNDER": {
    type: 'tiered',
    description: 'End of your turn: Perform the Plunder action in a terrain area outside your territory (optional redraw if Cleanse is active).',
    options: [0, 5],
    optionLabels: {
      0: 'Plunder action not completed',
      5: 'Terrain area outside your territory plundered this turn (5 VP)'
    },
    max: 5
  },
  "SECURE NO MAN'S LAND": {
    type: 'tiered',
    description: 'End of your turn: Control two or more objectives within No Man\'s Land (excluding home objective).',
    options: [0, 5],
    optionLabels: {
      0: 'Fewer than 2 No Man\'s Land objectives controlled',
      5: 'Control 2+ objectives within No Man\'s Land (5 VP)'
    },
    max: 5
  }
};

export const GENERAL_STRATAGEMS: Stratagem[] = [
  { name: "COMMAND RE-ROLL(move)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(shoot)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(charge)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(fight)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(move)opponent", cost: 1 },
  { name: "COMMAND RE-ROLL(shoot)opponent", cost: 1 },
  { name: "COMMAND RE-ROLL(charge)opponent", cost: 1 },
  { name: "COMMAND RE-ROLL(fight)opponent", cost: 1 },
  { name: "COUNTER-OFFENSIVE", cost: 2 },
  { name: "EPIC CHALLENGE", cost: 1 },
  { name: "INSANE BRAVERY", cost: 1 },
  { name: "GRENADE", cost: 1 },
  { name: "TANK SHOCK", cost: 1 },
  { name: "RAPID INGRESS", cost: 1 },
  { name: "FIRE OVERWATCH", cost: 1 },
  { name: "GO TO GROUND", cost: 1 },
  { name: "SMOKESCREEN", cost: 1 },
  { name: "HEROIC INTERVENTION", cost: 1 }
];

// --- 11th Edition 10 Core Stratagems ---
// Replaces Grenade -> Explosives, Tank Shock -> Crushing Impact, removes Go to Ground,
// and supports Heroic Intervention 1 CP base or 2 CP with Into the Fray.
export const GENERAL_STRATAGEMS_11TH: Stratagem[] = [
  { name: "COMMAND RE-ROLL(move)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(shoot)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(charge)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(fight)Own", cost: 1 },
  { name: "COMMAND RE-ROLL(move)opponent", cost: 1 },
  { name: "COMMAND RE-ROLL(shoot)opponent", cost: 1 },
  { name: "COMMAND RE-ROLL(charge)opponent", cost: 1 },
  { name: "COMMAND RE-ROLL(fight)opponent", cost: 1 },
  { name: "COUNTER-OFFENSIVE", cost: 2 },
  { name: "EPIC CHALLENGE", cost: 1 },
  { name: "INSANE BRAVERY", cost: 1 },
  { name: "CRUSHING IMPACT", cost: 1 },
  { name: "EXPLOSIVES", cost: 1 },
  { name: "RAPID INGRESS", cost: 1 },
  { name: "FIRE OVERWATCH", cost: 1 },
  { name: "SMOKESCREEN", cost: 1 },
  { name: "HEROIC INTERVENTION", cost: 1 },
  { name: "HEROIC INTERVENTION (INTO THE FRAY)", cost: 2 }
];

// --- Fixed Mode Secondary Scoring Overrides (10th Edition Pariah Nexus) ---
export const SECONDARY_SCORING_FIXED_10TH: Record<string, ScoringRule> = {
  "ASSASSINATION": {
    type: 'tiered',
    description: 'Fixed (Max 20 VP game): Score 4 VP for each enemy Character model destroyed.',
    options: [0, 4, 8, 12, 16, 20],
    optionLabels: {
      0: '0 enemy Character models destroyed',
      4: '1 enemy Character destroyed (Fixed: 4 VP)',
      8: '2 enemy Characters destroyed (Fixed: 8 VP)',
      12: '3 enemy Characters destroyed (Fixed: 12 VP)',
      16: '4 enemy Characters destroyed (Fixed: 16 VP)',
      20: '5+ enemy Characters destroyed (Fixed: 20 VP cap)'
    },
    max: 20
  },
  "BEHIND ENEMY LINES": {
    type: 'tiered',
    description: 'Fixed (End of turn, max 20 VP game): Have eligible friendly units wholly in opponent\'s deployment zone.',
    options: [0, 3],
    optionLabels: {
      0: 'No eligible units wholly in opponent\'s deployment zone',
      3: '1+ eligible unit wholly within opponent\'s deployment zone (Fixed: 3 VP)'
    },
    max: 3
  },
  "BRING IT DOWN": {
    type: 'tiered',
    description: 'Fixed (Max 20 VP game): 2 VP per Monster/Vehicle destroyed (+extra VP for 15+ / 20+ Wounds).',
    options: [0, 2, 4, 6, 8],
    optionLabels: {
      0: 'No enemy Monster or Vehicle destroyed',
      2: '1 Monster/Vehicle destroyed (<15 Wounds, Fixed: 2 VP)',
      4: '15+ Wound target or 2 light vehicles destroyed (Fixed: 4 VP)',
      6: 'Multiple or 20+ Wound Monster/Vehicle destroyed (Fixed: 6 VP)',
      8: 'Multiple heavy/Titanic Monsters & Vehicles destroyed (Fixed: 8 VP)'
    },
    max: 8
  },
  "CLEANSE": {
    type: 'tiered',
    description: 'Fixed (Max 20 VP game): Complete Cleanse action on objectives outside your deployment zone.',
    options: [0, 2, 4],
    optionLabels: {
      0: 'Cleanse action not completed',
      2: '1 objective marker cleansed outside your DZ (Fixed: 2 VP)',
      4: '2 or more objective markers cleansed outside your DZ (Fixed: 4 VP)'
    },
    max: 4
  },
  "CULL THE HORDE": {
    type: 'tiered',
    description: 'Fixed (Max 20 VP game): Score 4 VP per enemy Horde unit (20+ models or 25+ Wounds) destroyed.',
    options: [0, 4, 8],
    optionLabels: {
      0: 'No eligible Horde unit destroyed',
      4: '1 Horde unit destroyed (Fixed: 4 VP)',
      8: '2 or more Horde units destroyed (Fixed: 8 VP)'
    },
    max: 8
  },
  "ENGAGE ON ALL FRONTS": {
    type: 'tiered',
    description: 'Fixed (End of turn, max 20 VP game): Occupy 2, 3, or 4 table quarters (>6" from centre).',
    options: [0, 1, 2, 4],
    optionLabels: {
      0: 'Units in fewer than 2 table quarters',
      1: 'Units in 2 different table quarters (Fixed: 1 VP)',
      2: 'Units in 3 different table quarters (Fixed: 2 VP)',
      4: 'Units in all 4 table quarters (Fixed: 4 VP)'
    },
    max: 4
  },
  "ESTABLISH LOCUS": {
    type: 'tiered',
    description: 'Fixed (Max 20 VP game): Perform Establish Locus action outside your deployment zone.',
    options: [0, 2, 4],
    optionLabels: {
      0: 'Establish Locus action not completed',
      2: 'Completed within No Man\'s Land (Fixed: 2 VP)',
      4: 'Completed wholly within opponent\'s deployment zone (Fixed: 4 VP)'
    },
    max: 4
  },
  "RECOVER ASSETS": {
    type: 'tiered',
    description: 'Fixed (Max 20 VP game): Complete Recover Assets action across multiple battlefield areas.',
    options: [0, 3, 5],
    optionLabels: {
      0: 'Recover Assets action not completed by 2+ units',
      3: '2 units completed Recover Assets in different zones (Fixed: 3 VP)',
      5: '3 units completed Recover Assets in all 3 zones (Fixed: 5 VP)'
    },
    max: 5
  },
  "STORM HOSTILE OBJECTIVE": {
    type: 'tiered',
    description: 'Fixed (End of turn, max 20 VP game): Take control of an objective your opponent controlled.',
    options: [0, 4],
    optionLabels: {
      0: 'Did not take control of a hostile objective',
      4: 'Control 1+ hostile objective at end of turn (Fixed: 4 VP)'
    },
    max: 4
  }
};

// --- Fixed Mode Secondary Scoring Overrides (11th Edition CA 2026-27: strictly 4 cards) ---
export const SECONDARY_SCORING_11TH_FIXED: Record<string, ScoringRule> = {
  "A GRIEVOUS BLOW": {
    type: 'cumulative',
    description: 'Fixed (Max 20 VP/card): 4 VP for each enemy unit with a starting strength of 13+ destroyed this turn.',
    increment: 4,
    max: 20
  },
  "ASSASSINATION": {
    type: 'additive',
    description: 'Fixed (Max 20 VP/card): 3 VP for each enemy Character model destroyed + 1 VP for each with W 4+.',
    groups: [
      {
        label: 'Characters Destroyed',
        description: '+3 VP per enemy Character model destroyed this turn.',
        buttons: [3, 3, 3, 3, 3],
        max: 15
      },
      {
        label: 'Wounds 4+ Bonus',
        description: '+1 VP cumulative for each destroyed Character with W 4+.',
        buttons: [1, 1, 1, 1, 1],
        max: 5
      }
    ],
    max: 20
  },
  "BRING IT DOWN": {
    type: 'cumulative',
    description: 'Fixed (Max 20 VP/card): 4 VP for each enemy model with W 10+ destroyed this turn.',
    increment: 4,
    max: 20
  },
  "ENGAGE ON ALL FRONTS": {
    type: 'tiered',
    description: 'Fixed (End of turn, max 20 VP/card): Presence in 3 or 4 table quarters (>6" from centre).',
    options: [0, 2, 4],
    optionLabels: {
      0: 'Presence in fewer than 3 table quarters',
      2: 'Presence in 3 table quarters (Fixed: 2 VP)',
      4: 'Presence in all 4 table quarters (Fixed: 4 VP)'
    },
    max: 4
  }
};

export const EDITION_RULES: Record<Edition, EditionRules> = {
  '10th': {
    edition: '10th',
    label: '10th Edition',
    primaryCap: 50,
    secondaryCap: 40,
    roundPrimaryCap: null,
    roundSecondaryCap: null,
    supportsBattleReady: false,
    secondaries: SECONDARIES,
    secondaryScoring: SECONDARY_SCORING,
    coreStratagems: GENERAL_STRATAGEMS,
    r1Restricted: ['DISPLAY OF MIGHT', 'DEFEND STRONGHOLD'],
    fixedEligible: [
      'ASSASSINATION',
      'BEHIND ENEMY LINES',
      'BRING IT DOWN',
      'CLEANSE',
      'CULL THE HORDE',
      'ENGAGE ON ALL FRONTS',
      'ESTABLISH LOCUS',
      'RECOVER ASSETS',
      'STORM HOSTILE OBJECTIVE'
    ]
  },
  '11th': {
    edition: '11th',
    label: '11th Edition (CA 2026–27)',
    primaryCap: 45,
    secondaryCap: 45,
    roundPrimaryCap: 15,
    roundSecondaryCap: 15,
    supportsBattleReady: true,
    secondaries: SECONDARIES_11TH,
    secondaryScoring: SECONDARY_SCORING_11TH,
    coreStratagems: GENERAL_STRATAGEMS_11TH,
    r1Restricted: ['DEFEND STRONGHOLD'],
    fixedEligible: [
      'A GRIEVOUS BLOW',
      'ASSASSINATION',
      'BRING IT DOWN',
      'ENGAGE ON ALL FRONTS'
    ]
  }
};

export const getPreferredEdition = (): Edition => {
  const saved = localStorage.getItem('battleforge_edition');
  return saved === '10th' || saved === '11th' ? saved : '11th';
};

export const setPreferredEdition = (edition: Edition): void => {
  localStorage.setItem('battleforge_edition', edition);
};

export const getEditionRules = (edition?: Edition): EditionRules => {
  return EDITION_RULES[edition === '11th' ? '11th' : '10th'];
};

export const getPrimaryScoringRuleForRound = (
  edition: Edition | undefined,
  primaryMission: string,
  roundNumber: number
): ScoringRule => {
  if (edition !== '11th') {
    return PRIMARY_SCORING[primaryMission] || PRIMARY_SCORING['default'];
  }
  const fullRule = PRIMARY_SCORING_11TH[primaryMission];
  if (!fullRule) return ELEVENTH_PRIMARY_RULE;
  const roundGroups = (fullRule.groups || []).filter(g => {
    if (g.isEndOfBattle) return false;
    if (g.minRound !== undefined && roundNumber < g.minRound) return false;
    if (g.maxRound !== undefined && roundNumber > g.maxRound) return false;
    return true;
  });
  return {
    ...fullRule,
    groups: roundGroups
  };
};

export const getEndOfBattlePrimaryRule = (
  edition: Edition | undefined,
  primaryMission: string
): ScoringRule | null => {
  if (edition !== '11th') return null;
  const fullRule = PRIMARY_SCORING_11TH[primaryMission];
  if (!fullRule) return null;
  const eobGroups = (fullRule.groups || []).filter(g => g.isEndOfBattle);
  if (eobGroups.length === 0) return null;
  const maxEob = eobGroups.reduce((sum, g) => sum + (g.max ?? g.buttons.reduce((a, b) => a + b, 0)), 0);
  return {
    type: 'additive',
    description: 'End of the Battle VP does not count toward the 15 VP per-round limit (still capped at 45 VP total Primary).',
    groups: eobGroups,
    max: maxEob
  };
};

export const getSecondaryScoringRule = (
  edition: Edition | undefined,
  secondaryName: string,
  secondaryMode: SecondaryMode = 'Tactical'
): ScoringRule => {
  const isEleventh = edition === '11th';
  if (secondaryMode === 'Fixed') {
    const fixedMap = isEleventh ? SECONDARY_SCORING_11TH_FIXED : SECONDARY_SCORING_FIXED_10TH;
    if (fixedMap[secondaryName]) return fixedMap[secondaryName];
  }
  const rules = getEditionRules(edition);
  return rules.secondaryScoring[secondaryName] || { type: 'manual' };
};

export const capRoundPrimary = (rawRoundPrimary: number, edition?: Edition): number => {
  const rules = getEditionRules(edition);
  return rules.roundPrimaryCap !== null
    ? Math.min(rules.roundPrimaryCap, rawRoundPrimary)
    : rawRoundPrimary;
};

export const capRoundSecondary = (rawRoundSecondary: number, edition?: Edition): number => {
  const rules = getEditionRules(edition);
  return rules.roundSecondaryCap !== null
    ? Math.min(rules.roundSecondaryCap, rawRoundSecondary)
    : rawRoundSecondary;
};

export const getTotalPrimaryScore = (
  rawRoundPrimaries: number[],
  edition?: Edition,
  endOfBattlePrimary = 0
): number => {
  const rules = getEditionRules(edition);
  const roundsTotal = rawRoundPrimaries.reduce(
    (sum, p) => sum + capRoundPrimary(Number(p) || 0, edition),
    0
  );
  const eob = edition === '11th' ? Math.max(0, Number(endOfBattlePrimary) || 0) : 0;
  return Math.min(rules.primaryCap, roundsTotal + eob);
};

export const getPlayerRoundSecondaryRaw = (p: PlayerRoundData): number => {
  const carried = (p.carriedSecondaries || []).reduce((sum, s) => sum + (s.pts || 0), 0);
  return carried + (p.secondary1_pts || 0) + (p.secondary2_pts || 0) + (p.secondary3_pts || 0);
};

export const DETACHMENT_STRATAGEMS: Record<string, Stratagem[]> = {

  //tau
  "Kauyon": [
    { "name": "A TEMPTING TRAP", "cost": 1 },
    { "name": "POINT-BLANK AMBUSH", "cost": 1 },
    { "name": "COORDINATE TO ENGAGE", "cost": 1 },
    { "name": "COMBAT EMBARKATION", "cost": 1 },
    { "name": "PHOTON GRENADES", "cost": 1 },
    { "name": "WALL OF MIRRORS", "cost": 1 }
  ],

  "Mont’ka": [
    { "name": "PINPOINT COUNTER-OFFENSIVE", "cost": 1 },
    { "name": "AGGRESSIVE MOBILITY", "cost": 1 },
    { "name": "FOCUSED FIRE", "cost": 1 },
    { "name": "COMBAT DEBARKATION", "cost": 1 },
    { "name": "PULSE ONSLAUGHT", "cost": 2 },
    { "name": "COUNTERFIRE DEFENCE SYSTEMS", "cost": 2 }
  ],

  "Retaliation Cadre": [
    { "name": "FAIL-SAFE DETONATOR", "cost": 2 },
    { "name": "STIMM INJECTORS", "cost": 1 },
    { "name": "THE SHORTENED BLADE", "cost": 2 },
    { "name": "THE ARRO’KON PROTOCOL", "cost": 1 },
    { "name": "THE TORCHSTAR GAMBIT", "cost": 1 },
    { "name": "GRAV-INHIBITOR FIELD", "cost": 1 }
  ],

  "Kroot Hunting Pack": [
    { "name": "JOIN THE HUNT", "cost": 2 },
    { "name": "A TRAP WELL LAID", "cost": 1 },
    { "name": "EMP GRENADES", "cost": 1 },
    { "name": "THE GRISLY FEAST", "cost": 1 },
    { "name": "GUERRILLA WARRIORS", "cost": 1 },
    { "name": "HIDDEN HUNTERS", "cost": 1 }
  ],

  "Auxiliary Cadre": [
    { "name": "EXPERIMENTAL MODIFICATIONS", "cost": 1 },
    { "name": "MULTISENSORY SCANNING", "cost": 1 },
    { "name": "INTERLOCKING MANOUEVRES", "cost": 1 },
    { "name": "PHEROMONE WAYPOINTS", "cost": 1 },
    { "name": "ALIEN EXPERTISE", "cost": 1 },
    { "name": "GUIDED FIRE", "cost": 1 }
  ],

  "Experimental Prototype Cadre": [
    { "name": "AUTOMATED REPAIR DRONES", "cost": 1 },
    { "name": "REACTIVE IMPACT DAMPENERS", "cost": 1 },
    { "name": "EXPERIMENTAL WEAPONRY", "cost": 1 },
    { "name": "EXPERIMENTAL AMMUNITION", "cost": 1 },
    { "name": "THREAT ASSESSMENT ANALYSER", "cost": 1 },
    { "name": "NEUROWEB SYSTEM JAMMER", "cost": 1 }
  ],
  //deathguard
  "Virulent Vectorium": [
    { "name": "PUTRID DETONATION", "cost": 1 },
    { "name": "DISGUSTINGLY RESILIENT", "cost": 2 },
    { "name": "PLAGUESURGE", "cost": 2 },
    { "name": "LEECHSPORE ERUPTION", "cost": 1 },
    { "name": "OVERWHELMING GENEROSITY", "cost": 1 },
    { "name": "CREEPING BLIGHT", "cost": 1 }
  ],

  "Mortarion’s Hammer": [
    { "name": "BLIGHTED LAND", "cost": 2 },
    { "name": "RELENTLESS GRIND", "cost": 1 },
    { "name": "DRAWN TO DESPAIR", "cost": 1 },
    { "name": "FONT OF FILTH", "cost": 1 },
    { "name": "EYESTINGER STORM", "cost": 1 },
    { "name": "STINKING MIRE", "cost": 1 }
  ],

  "Champions of Contagion": [
    { "name": "BLESSINGS OF FILTH", "cost": 1 },
    { "name": "MALIGNANCE MAGNIFIED", "cost": 2 },
    { "name": "GROTESQUE FORTITUDE", "cost": 1 },
    { "name": "RABID INFUSION", "cost": 1 },
    { "name": "MOBILE VECTOR", "cost": 1 },
    { "name": "DEATH’S HEADS", "cost": 1 }
  ],

  "Tallyband Summoners": [
    { "name": "PERSISTENT PESTS", "cost": 1 },
    { "name": "CLUTCHING CORRUPTION", "cost": 1 },
    { "name": "ALL IS ROT", "cost": 1 },
    { "name": "FLESHY AVALANCHE", "cost": 1 },
    { "name": "AVATARS OF DECAY", "cost": 1 },
    { "name": "MIRESLICK", "cost": 1 }
  ],

  "Shamblerot Vectorium": [
    { "name": "GRIP OF THE WALKING POX", "cost": 1 },
    { "name": "SMEARED WITH FILTH", "cost": 1 },
    { "name": "GNAWING HUNGER", "cost": 1 },
    { "name": "HIDDEN AMONGST THE DEAD", "cost": 1 },
    { "name": "SHOCK AND HORROR", "cost": 1 },
    { "name": "SHAMBLING WALL", "cost": 1 }
  ],

  "Death Lord’s Chosen": [
    { "name": "BLOOMING PESTILENCE", "cost": 1 },
    { "name": "GRIM REAPERS", "cost": 1 },
    { "name": "UNDYING SPITE", "cost": 1 },
    { "name": "SIGNAL POX", "cost": 1 },
    { "name": "MORTARION'S TEACHINGS", "cost": 1 },
    { "name": "SICKENING IMPACT", "cost": 1 }
  ],

  "Flyblown Host": [
    { "name": "NAUSEATING PAROXYSMS", "cost": 1 },
    { "name": "VERMIN CLOUD", "cost": 1 },
    { "name": "EYE OF THE SWARM", "cost": 1 },
    { "name": "DRONING HORROR", "cost": 1 },
    { "name": "ENERVATING ONSLAUGHT", "cost": 1 },
    { "name": "MYPHITIC INVIGORATION", "cost": 1 }
  ],
  //Tyranids
  "Invasion Fleet": [
    { "name": "RAPID REGENERATION", "cost": 1 },
    { "name": "ADRENAL SURGE", "cost": 2 },
    { "name": "DEATH FRENZY", "cost": 1 },
    { "name": "OVERRUN", "cost": 1 },
    { "name": "PREDATORY IMPERATIVE", "cost": 1 },
    { "name": "ENDLESS SWARM", "cost": 1 }
  ],

  "Crusher Stampede": [
    { "name": "CORROSIVE VISCERA", "cost": 1 },
    { "name": "RAMPAGING MONSTROSITIES", "cost": 1 },
    { "name": "SAVAGE ROAR", "cost": 1 },
    { "name": "UNTRAMMELLED FEROCITY", "cost": 1 },
    { "name": "SWARM-GUIDED SALVOES", "cost": 1 },
    { "name": "MASSIVE IMPACT", "cost": 1 }
  ],

  "Unending Swarm": [
    { "name": "SYNAPTIC GOADING", "cost": 1 },
    { "name": "UNENDING WAVES", "cost": 2 },
    { "name": "TEEMING MASSES", "cost": 1 },
    { "name": "SWARMING MASSES", "cost": 1 },
    { "name": "BOUNDING ADVANCE", "cost": 1 },
    { "name": "PRESERVATION IMPERATIVE", "cost": 1 }
  ],

  "Assimilation Swarm": [
    { "name": "BROODGUARD IMPULSE", "cost": 1 },
    { "name": "RECLAIM BIOMASS", "cost": 1 },
    { "name": "TYRANNOFORMED", "cost": 1 },
    { "name": "ABLATIVE CARAPACE", "cost": 2 },
    { "name": "SECURE BIOMASS", "cost": 1 },
    { "name": "RAPACIOUS HUNGER", "cost": 1 }
  ],

  "Vanguard Onslaught": [
    { "name": "SURPRISE ASSAULT", "cost": 1 },
    { "name": "ASSASSIN BEASTS", "cost": 1 },
    { "name": "SEEDED BROODS", "cost": 1 },
    { "name": "HYPERSENSORY SCILLIA", "cost": 2 },
    { "name": "UNSEEN LURKERS", "cost": 1 },
    { "name": "INVISIBLE HUNTER", "cost": 1 }
  ],

  "Synaptic Nexus": [
    { "name": "THE SMOTHERING SHADOW", "cost": 1 },
    { "name": "SYNAPTIC CHANNELLING", "cost": 1 },
    { "name": "IRRESISTIBLE WILL", "cost": 1 },
    { "name": "REINFORCED HIVE NODE", "cost": 1 },
    { "name": "IMPERATIVE DOMINANCE", "cost": 1 },
    { "name": "OVERRIDE INSTINCTS", "cost": 1 }
  ],

  "Subterranean Assault": [
    { "name": "ADAPTIVE OPTIMISATION", "cost": 1 },
    { "name": "REPLENISHING SWARMS", "cost": 1 },
    { "name": "ENFILADING EMERGENCE", "cost": 1 },
    { "name": "TUNNEL NETWORK", "cost": 1 },
    { "name": "SWARMING ASSAULT", "cost": 1 },
    { "name": "RETREAT BELOW", "cost": 1 }
  ],
  //goude mannen
  "Talons of the Emperor": [
    { "name": "HUNT AS ONE", "cost": 1 },
    { "name": "TALONS INTERLOCKED", "cost": 1 },
    { "name": "EMPYRIC SEVERANCE", "cost": 1 },
    { "name": "EMPEROR’S EXECUTIONERS", "cost": 2 },
    { "name": "TALONED PINCER", "cost": 1 },
    { "name": "SHIELD OF HONOUR", "cost": 1 }
  ],

  "Shield Host": [
    { "name": "ARCANE GENETIC ALCHEMY", "cost": 1 },
    { "name": "AVENGE THE FALLEN", "cost": 1 },
    { "name": "UNWAVERING SENTINELS", "cost": 1 },
    { "name": "MULTIPOTENTIALITY", "cost": 1 },
    { "name": "VIGILANCE ETERNAL", "cost": 1 },
    { "name": "ARCHEOTECH MUNITIONS", "cost": 1 }
  ],

  "Null Maiden Vigil": [
    { "name": "DESPERATION’S PRICE", "cost": 1 },
    { "name": "WITCH HUNTERS", "cost": 1 },
    { "name": "ANATHEMA BLADEMASTERY", "cost": 1 },
    { "name": "PSY-CHAFF VOLLEY", "cost": 1 },
    { "name": "PURGATION SWEEP", "cost": 1 },
    { "name": "PSYCHIC ABOMINATIONS", "cost": 1 }
  ],

  "Auric Champions": [
    { "name": "SLAYER OF CHAMPIONS", "cost": 1 },
    { "name": "SUPERHUMAN RESERVES", "cost": 2 },
    { "name": "THE EMPEROR’S AUSPICE", "cost": 1 },
    { "name": "EARNING OF A NAME", "cost": 1 },
    { "name": "VIGIL UNENDING", "cost": 2 },
    { "name": "SHOULDER THE MANTLE", "cost": 1 }
  ],

  "Solar Spearhead": [
    { "name": "FLAWLESS CONSTRUCTION", "cost": 1 },
    { "name": "EMPEROR’S VENGEANCE", "cost": 1 },
    { "name": "WRATHFUL ADVANCE", "cost": 1 },
    { "name": "UNSTOPPABLE", "cost": 1 },
    { "name": "RELENTLESS PERSECUTION", "cost": 1 },
    { "name": "PUNISHMENT INESCAPABLE", "cost": 1 }
  ],

  "Lions of the Emperor": [
    { "name": "GILDED CHAMPION", "cost": 1 },
    { "name": "DEFIANT TO THE LAST", "cost": 1 },
    { "name": "PEERLESS WARRIOR", "cost": 1 },
    { "name": "UNLEASH THE LIONS", "cost": 1 },
    { "name": "MANOEUVRE AND FIRE", "cost": 1 },
    { "name": "SWIFT AS THE EAGLE", "cost": 1 }
  ],
  //ork
  "War Horde": [
    { "name": "CAREEN!", "cost": 1 },
    { "name": "ORKS IS NEVER BEATEN", "cost": 2 },
    { "name": "UNBRIDLED CARNAGE", "cost": 1 },
    { "name": "’ARD AS NAILS", "cost": 1 },
    { "name": "MOB RULE", "cost": 1 },
    { "name": "ERE WE GO", "cost": 1 }
  ],

  "Da Big Hunt": [
    { "name": "DRAG IT DOWN", "cost": 1 },
    { "name": "UNSTOPPABLE MOMENTUM", "cost": 1 },
    { "name": "DAT ONE’S EVEN BIGGA!", "cost": 1 },
    { "name": "WHERE D’YA FINK YOU’RE GOING?", "cost": 1 },
    { "name": "STALKIN’ TAKTIKS", "cost": 1 },
    { "name": "INSTINCTIVE HUNTERS", "cost": 1 }
  ],

  "Kult of Speed": [
    { "name": "SPEEDIEST FREEKS", "cost": 1 },
    { "name": "SQUIG FLINGIN’", "cost": 1 },
    { "name": "DAKKASTORM", "cost": 1 },
    { "name": "BLITZA FIRE", "cost": 1 },
    { "name": "FULL THROTTLE!", "cost": 1 },
    { "name": "MORE GITZ OVER ’ERE!", "cost": 1 }
  ],

  "Dread Mob": [
    { "name": "KLANKIN’ KLAWS", "cost": 1 },
    { "name": "SUPERFUELLED BOILER", "cost": 1 },
    { "name": "BIGGER SHELLS FOR BIGGER GITZ", "cost": 1 },
    { "name": "DAKKA! DAKKA! DAKKA!", "cost": 1 },
    { "name": "CONNIVING RUNTS", "cost": 1 },
    { "name": "EXTRA GUBBINZ", "cost": 1 }
  ],

  "Green Tide": [
    { "name": "COMPETITIVE STREAK", "cost": 1 },
    { "name": "BULLDOZER BRUTALITY", "cost": 1 },
    { "name": "BRAGGIN’ RIGHTS", "cost": 1 },
    { "name": "COME ON LADZ!", "cost": 1 },
    { "name": "TIDE OF MUSCLE", "cost": 1 },
    { "name": "GO GET ’EM!", "cost": 1 }
  ],

  "Bully Boyz": [
    { "name": "ARMED TO DATEEF", "cost": 1 },
    { "name": "TOO ARROGANT TO DIE", "cost": 1 },
    { "name": "ALWAYS LOOKIN’ FER A FIGHT", "cost": 1 },
    { "name": "CRUSHING IMPACT", "cost": 1 },
    { "name": "CUT’EM DOWN", "cost": 1 },
    { "name": "HULKING BRUTES", "cost": 1 }
  ],

  "Taktikal Brigade": [
    { "name": "DAT’S OURS", "cost": 1 },
    { "name": "FIGHT PROPPA", "cost": 1 },
    { "name": "TAKTIKAL RETREAT", "cost": 1 },
    { "name": "KRUNCHIN’ DESCENT", "cost": 1 },
    { "name": "ON TO DA NEXT", "cost": 1 },
    { "name": "DED SNEAKY", "cost": 1 }
  ],

  "More Dakka!": [
    { "name": "ORKS IS STILL ORKS", "cost": 1 },
    { "name": "GET STUCK IN, LADZ!", "cost": 2 },
    { "name": "HUGE SHOW-OFFS", "cost": 1 },
    { "name": "LONG, UNCONTROLLED BURSTS", "cost": 1 },
    { "name": "SPESHUL SHELLS", "cost": 1 },
    { "name": "CALL DAT DAKKA?", "cost": 1 }
  ],

  "Freebooter Krew": [
    { "name": "BASH AND GRAB", "cost": 1 },
    { "name": "GRAB AND BASH", "cost": 1 },
    { "name": "BOARDIN’ RUSH", "cost": 1 },
    { "name": "DECK FRAGGERS", "cost": 1 },
    { "name": "ROLLING LOOT-HEAP", "cost": 1 },
    { "name": "KRUMP AND RUN", "cost": 1 }
  ],

  "Speedwaaagh!": [
    { "name": "ON DA MOVE", "cost": 1 },
    { "name": "MOBILE DAKKASTORM", "cost": 1 },
    { "name": "SPESHUL AMMO", "cost": 1 },
    { "name": "DED KILLY CONSTRUCTION", "cost": 1 },
    { "name": "DUST TRAILS", "cost": 1 },
    { "name": "EVASIVE MANOOVA", "cost": 1 }
  ],

  "Blitz Brigade": [
    { "name": "MOUNT UP, LADZ", "cost": 1 },
    { "name": "MEKANISED BRUTALITY", "cost": 1 },
    { "name": "RUN ’EM DOWN", "cost": 1 },
    { "name": "ARMOURED DUELLISTS", "cost": 1 },
    { "name": "IMPERVIOUS", "cost": 1 },
    { "name": "YOOZ IN TROUBLE NOW", "cost": 1 }
  ],
  //necorns
  "Awakened Dynasty": [
    { "name": "PROTOCOL OF THE ETERNAL REVENANT", "cost": 1 },
    { "name": "PROTOCOL OF THE UNDYING LEGIONS", "cost": 1 },
    { "name": "PROTOCOL OF THE HUNGRY VOID", "cost": 1 },
    { "name": "PROTOCOL OF THE SUDDEN STORM", "cost": 1 },
    { "name": "PROTOCOL OF THE CONQUERING TYRANT", "cost": 1 },
    { "name": "PROTOCOL OF THE VENGEFUL STARS", "cost": 2 }
  ],

  "Annihilation Legion": [
    { "name": "MASKS OF DEATH", "cost": 1 },
    { "name": "THE SPOOR OF FRAILTY", "cost": 1 },
    { "name": "MURDEROUS REANIMATION", "cost": 1 },
    { "name": "PITILESS HUNTERS", "cost": 1 },
    { "name": "BLOOD-FUELLED CRUELTY", "cost": 1 },
    { "name": "INSANITY’S IRE", "cost": 1 }
  ],

  "Canoptek Court": [
    { "name": "CURSE OF THE CRYPTEK", "cost": 1 },
    { "name": "CYNOSURE OF ERADICATION", "cost": 2 },
    { "name": "SOLAR PULSE", "cost": 1 },
    { "name": "REACTIVE SUBROUTINES", "cost": 1 },
    { "name": "COUNTERTEMPORAL SHIFT", "cost": 1 },
    { "name": "SUBOPTIMAL FACADE", "cost": 1 }
  ],

  "Obeisance Phalanx": [
    { "name": "YOUR TIME IS NIGH", "cost": 1 },
    { "name": "ENSLAVED ARTIFICE", "cost": 1 },
    { "name": "NANOASSEMBLY PROTOCOLS", "cost": 1 },
    { "name": "SENTINELS OF ETERNITY", "cost": 1 },
    { "name": "SUFFER NO RIVAL", "cost": 1 },
    { "name": "TERRITORIAL OBSESSION", "cost": 1 }
  ],

  "Hypercrypt Legion": [
    { "name": "HYPERPHASIC RECALL", "cost": 2 },
    { "name": "QUANTUM DEFLECTION", "cost": 1 },
    { "name": "REANIMATION CRYPTS", "cost": 1 },
    { "name": "COSMIC PRECISION", "cost": 1 },
    { "name": "DIMENSIONAL CORRIDOR", "cost": 2 },
    { "name": "ENTROPIC DAMPING", "cost": 1 }
  ],

  "Starshatter Arsenal": [
    { "name": "MERCILESS RECLAMATION", "cost": 2 },
    { "name": "UNYIELDING FORMS", "cost": 2 },
    { "name": "CHRONOSHIFT", "cost": 1 },
    { "name": "DIMENSIONAL TUNNEL", "cost": 1 },
    { "name": "ENDLESS SERVITUDE", "cost": 1 },
    { "name": "REACTIVE REPOSITION", "cost": 1 }
  ],

  "Cryptek Conclave": [
    { "name": "MOLECULAR TARGETING", "cost": 1 },
    { "name": "MICROSCARAB SWARM", "cost": 1 },
    { "name": "ANIMUS CURSE", "cost": 1 },
    { "name": "SYNERGISTIC EMPOWERMENT", "cost": 1 },
    { "name": "UNTAPPED POWER", "cost": 1 },
    { "name": "POTENTIALITY SYPHON", "cost": 1 }
  ],

  "Cursed Legion": [
    { "name": "METHODICAL MURDER", "cost": 1 },
    { "name": "IMAGE OF DEATH", "cost": 1 },
    { "name": "MORTIS PROTOCOLS", "cost": 1 },
    { "name": "DRIVEN TO BUTCHERY", "cost": 1 },
    { "name": "SPREADING MADNESS", "cost": 1 },
    { "name": "UNNATURAL AGGRESSION", "cost": 2 }
  ],

  "Pantheon of Woe": [
    { "name": "DISHARMONISATION CASCADE", "cost": 1 },
    { "name": "MOLECULAR EROSION", "cost": 1 },
    { "name": "MASS TRANSMOGRIFICATION", "cost": 1 },
    { "name": "ENTROPHASIC AURA TARGETING", "cost": 1 },
    { "name": "CHRONODISTORTION", "cost": 1 },
    { "name": "PHASE MELDING", "cost": 1 }
  ],
  //thousand suns
  "Grand Coven": [
    { "name": "PSYCHIC DOMINION", "cost": 1 },
    { "name": "DESTINED BY FATE", "cost": 1 },
    { "name": "EGOTISTICAL POWER", "cost": 1 },
    { "name": "DESECRATION OF WORLDS", "cost": 1 },
    { "name": "ARCANE FOCUS", "cost": 1 },
    { "name": "DEVASTATING SORCERY", "cost": 2 }
  ],

  "Changehost of Deceit": [
    { "name": "SULPHUROUS VEIL", "cost": 1 },
    { "name": "DECEPTIVE GLAMOUR", "cost": 2 },
    { "name": "ETHEREAL PHANTASM", "cost": 1 },
    { "name": "FRACTAL DISJUNCTION", "cost": 1 },
    { "name": "CHRONOSORCEROUS BLEED", "cost": 1 },
    { "name": "GLIMMERSHIFT PORTAL", "cost": 1 }
  ],

  "Warpmeld Pact": [
    { "name": "GIFT OF CHANGE", "cost": 1 },
    { "name": "WARPED VICISSITUDE", "cost": 1 },
    { "name": "DERANGED FEROCITY", "cost": 1 },
    { "name": "BLESSED TRANSMUTATIONS", "cost": 1 },
    { "name": "TOUCHED BY TZEENTCH", "cost": 1 },
    { "name": "TWISTED MIRAGE", "cost": 1 }
  ],

  "Rubricae Phalanx": [
    { "name": "ARDENT AUTOMATA", "cost": 1 },
    { "name": "INEXORABLE ADVANCE", "cost": 1 },
    { "name": "INFERNAL FUSILLADE", "cost": 2 },
    { "name": "REVENGE OF THE RUBRICAE", "cost": 1 },
    { "name": "IMPLACABLE GUARDIANS", "cost": 2 },
    { "name": "UNWAVERING PHALANX", "cost": 1 }
  ],

  "Warpforged Cabal": [
    { "name": "HEX-MARKED ARMOUR", "cost": 1 },
    { "name": "MUTATE LANDSCAPE", "cost": 1 },
    { "name": "CYBERSPIRIT MACHINATIONS", "cost": 1 },
    { "name": "MALEVOLENT ANIMUS", "cost": 1 },
    { "name": "ENSORCELLED INFUSION", "cost": 1 },
    { "name": "WARPFLAME GARGOYLES", "cost": 1 }
  ],

  "Hexwarp Thrallband": [
    { "name": "WARDING HEX", "cost": 1 },
    { "name": "WRATH OF THE DOOMED", "cost": 1 },
    { "name": "STRANDS OF TIME", "cost": 1 },
    { "name": "THROUGH THE VEIL", "cost": 1 },
    { "name": "SCOURING WARPFLAME", "cost": 1 },
    { "name": "KALEIDOSCOPIC TEMPEST", "cost": 1 }
  ],
  //death watch
  "Black Spear Task Force": [
    { "name": "ARMOUR OF CONTEMPT", "cost": 1 },
    { "name": "ADAPTIVE TACTICS", "cost": 1 },
    { "name": "HELLFIRE ROUNDS", "cost": 1 },
    { "name": "KRAKEN ROUNDS", "cost": 1 },
    { "name": "DRAGONFIRE ROUNDS", "cost": 1 },
    { "name": "SITE-TO-SITE TELEPORTATION", "cost": 1 }
  ]
  
};

export const ARMY_DATA: Record<string, ArmyData> = {
  "Adeptus Custodes": {
    name: "Adeptus Custodes",
    detachments: ["Auric Champions", "Lions of the Emperor", "Null Maiden Vigil", "Shield Host", "Solar Spearhead", "Talons of the Emperor"],
    cpEarners: [{ name: "SHIELD HOST TACTICS", cp: 1 }]
  },
  "Death Guard": {
    name: "Death Guard",
    detachments: ["Virulent Vectorium", "Mortarion’s Hammer", "Champions of Contagion", "Tallyband Summoners", "Shamblerot Vectorium", "Death Lord’s Chosen", "Flyblown Host"],
    cpEarners: [{ name: "INEXORABLE ADVANCE", cp: 1 }, { name: "OTHER1", cp: 1 }]
  },
  "Deathwatch": {
    name: "Deathwatch",
    detachments: ["1st Company Task Force", "Anvil Siege Force", "Black Spear Task Force", "Firestorm Assault Force", "Gladius Task Force", "Ironstorm Spearhead", "Librarius Conclave", "Stormlance Task Force", "Vanguard Spearhead"],
    cpEarners: [{ name: "Watch Master", cp: 1 }, { name: "Rites of Battle", cp: 1 }]
  },
  "Necrons": {
    name: "Necrons",
    detachments: ["Annihilation Legion", "Awakened Dynasty", "Canoptek Court", "Hypercrypt Legion", "Obeisance Phalanx", "Starshatter Arsenal", "Cryptek Conclave", "Cursed Legion", "Pantheon of Woe"],
    cpEarners: [{ name: "OTHER1", cp: 1 }]
  },
  "Orks": {
    name: "Orks",
    detachments: ["Bully Boyz", "Da Big Hunt", "Dread Mob", "Green Tide", "Kult of Speed", "More Dakka!", "Taktikal Brigade", "War Horde"],
    cpEarners: [{ name: "OTHER1", cp: 1 }]
  },

  "T'au Empire": {
    name: "Tau Empire",
    detachments: ["Kauyon", "Mont’ka", "Retaliation Cadre", "Kroot Hunting Pack", "Auxiliary Cadre", "Experimental Prototype Cadre"],
    cpEarners: [{ name: "ETHEREAL COMMAND", cp: 1 }, { name: "KAU'YON", cp: 1 }, { name: "OTHER1", cp: 1 }]
  },
  "Tyranids": {
    name: "Tyranids",
    detachments: ["Assimilation Swarm", "Crusher Stampede", "Invasion Fleet", "Subterranean Assault", "Synaptic Nexus", "Unending Swarm", "Vanguard Onslaught", "Warrior Bioform Onslaught"],
    cpEarners: [{ name: "OTHER1", cp: 1 }]
  },
  "Thousand Sons": {
    name: "Thousand Sons",
    detachments: ["Grand Coven","Changehost of Deceit","Warpmeld Pact","Rubricae Phalanx","Warpforged Cabal","Hexwarp Thrallband"],
    cpEarners: [{ name: "OTHER1", cp: 1 }]
  }
};

const OTHER_ARMIES = [
  "Agents of the Imperium", "Adeptus Mechanicus", "Adepta Sororitas", "Aeldari", 
  "Black Templars", "Blood Angels", "Chaos Daemons", "Chaos Knights", 
  "Chaos Space Marines", "Dark Angels", "Drukhari", "Genestealer Cults", 
  "Grey Knights", "Imperial Guard", "Imperial Knights", "Leagues of Votann", 
  "Space Marines", "Space Wolves", "Thousand Sons", "World Eaters"
];

OTHER_ARMIES.forEach(army => {
    if (!ARMY_DATA[army]) {
        ARMY_DATA[army] = {
            name: army,
            detachments: ["Index Detachment", "Special Task Force"],
            cpEarners: [{name: "General Ability", cp: 1}]
        }
    }
});

export const parseDetachments = (raw?: string): string[] => {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    )
  );
};

export const formatDetachments = (list: string[]): string => {
  return Array.from(new Set(list.map(s => s.trim()).filter(Boolean))).join(', ');
};

export const LAYOUTS_10TH = [
  'Layout 1',
  'Layout 2',
  'Layout 3',
  'Layout 4',
  'Layout 5',
  'Layout 6',
  'Layout 7',
  'Layout 8'
];

// Official Chapter Approved 2026-27 (11th Edition) Terrain Layouts bundled in public/layouts/11th/
// Uses relative './' paths so assets work both locally and on GitHub Pages subdirectories.
export const LAYOUTS_11TH_MAP: Record<string, Record<'A' | 'B' | 'C', string>> = {
  'Disruption|Disruption': {
    A: './layouts/11th/01_Disruption_vs_Disruption_Layout_A.webp',
    B: './layouts/11th/02_Disruption_vs_Disruption_Layout_B.webp',
    C: './layouts/11th/03_Disruption_vs_Disruption_Layout_C.webp'
  },
  'Disruption|PriorityAssets': {
    A: './layouts/11th/04_Disruption_vs_Priority_Assets_Layout_A.webp',
    B: './layouts/11th/05_Disruption_vs_Priority_Assets_Layout_B.webp',
    C: './layouts/11th/06_Disruption_vs_Priority_Assets_Layout_C.webp'
  },
  'Disruption|PurgeTheFoe': {
    A: './layouts/11th/13_Purge_the_Foe_vs_Disruption_Layout_A.webp',
    B: './layouts/11th/14_Purge_the_Foe_vs_Disruption_Layout_B.webp',
    C: './layouts/11th/15_Purge_the_Foe_vs_Disruption_Layout_C.webp'
  },
  'Disruption|Reconnaissance': {
    A: './layouts/11th/07_Disruption_vs_Reconnaissance_Layout_A.webp',
    B: './layouts/11th/08_Disruption_vs_Reconnaissance_Layout_B.webp',
    C: './layouts/11th/09_Disruption_vs_Reconnaissance_Layout_C.webp'
  },
  'Disruption|TakeAndHold': {
    A: './layouts/11th/31_Take_and_Hold_vs_Disruption_Layout_A.webp',
    B: './layouts/11th/32_Take_and_Hold_vs_Disruption_Layout_B.webp',
    C: './layouts/11th/33_Take_and_Hold_vs_Disruption_Layout_C.webp'
  },
  'PriorityAssets|PriorityAssets': {
    A: './layouts/11th/10_Priority_Assets_vs_Priority_Assets_Layout_A.webp',
    B: './layouts/11th/11_Priority_Assets_vs_Priority_Assets_Layout_B.webp',
    C: './layouts/11th/12_Priority_Assets_vs_Priority_Assets_Layout_C.webp'
  },
  'PriorityAssets|PurgeTheFoe': {
    A: './layouts/11th/16_Purge_the_Foe_vs_Priority_Assets_Layout_A.webp',
    B: './layouts/11th/17_Purge_the_Foe_vs_Priority_Assets_Layout_B.webp',
    C: './layouts/11th/18_Purge_the_Foe_vs_Priority_Assets_Layout_C.webp'
  },
  'PriorityAssets|Reconnaissance': {
    A: './layouts/11th/25_Reconnaissance_vs_Priority_Assets_Layout_A.webp',
    B: './layouts/11th/26_Reconnaissance_vs_Priority_Assets_Layout_B.webp',
    C: './layouts/11th/27_Reconnaissance_vs_Priority_Assets_Layout_C.webp'
  },
  'PriorityAssets|TakeAndHold': {
    A: './layouts/11th/34_Take_and_Hold_vs_Priority_Assets_Layout_A.webp',
    B: './layouts/11th/35_Take_and_Hold_vs_Priority_Assets_Layout_B.webp',
    C: './layouts/11th/36_Take_and_Hold_vs_Priority_Assets_Layout_C.webp'
  },
  'PurgeTheFoe|PurgeTheFoe': {
    A: './layouts/11th/19_Purge_the_Foe_vs_Purge_the_Foe_Layout_A.webp',
    B: './layouts/11th/20_Purge_the_Foe_vs_Purge_the_Foe_Layout_B.webp',
    C: './layouts/11th/21_Purge_the_Foe_vs_Purge_the_Foe_Layout_C.webp'
  },
  'PurgeTheFoe|Reconnaissance': {
    A: './layouts/11th/22_Purge_the_Foe_vs_Reconnaissance_Layout_A.webp',
    B: './layouts/11th/23_Purge_the_Foe_vs_Reconnaissance_Layout_B.webp',
    C: './layouts/11th/24_Purge_the_Foe_vs_Reconnaissance_Layout_C.webp'
  },
  'PurgeTheFoe|TakeAndHold': {
    A: './layouts/11th/37_Take_and_Hold_vs_Purge_the_Foe_Layout_A.webp',
    B: './layouts/11th/38_Take_and_Hold_vs_Purge_the_Foe_Layout_B.webp',
    C: './layouts/11th/39_Take_and_Hold_vs_Purge_the_Foe_Layout_C.webp'
  },
  'Reconnaissance|Reconnaissance': {
    A: './layouts/11th/28_Reconnaissance_vs_Reconnaissance_Layout_A.webp',
    B: './layouts/11th/29_Reconnaissance_vs_Reconnaissance_Layout_B.webp',
    C: './layouts/11th/30_Reconnaissance_vs_Reconnaissance_Layout_C.webp'
  },
  'Reconnaissance|TakeAndHold': {
    A: './layouts/11th/40_Take_and_Hold_vs_Reconnaissance_Layout_A.webp',
    B: './layouts/11th/41_Take_and_Hold_vs_Reconnaissance_Layout_B.webp',
    C: './layouts/11th/42_Take_and_Hold_vs_Reconnaissance_Layout_C.webp'
  },
  'TakeAndHold|TakeAndHold': {
    A: './layouts/11th/43_Take_and_Hold_vs_Take_and_Hold_Layout_A.webp',
    B: './layouts/11th/44_Take_and_Hold_vs_Take_and_Hold_Layout_B.webp',
    C: './layouts/11th/45_Take_and_Hold_vs_Take_and_Hold_Layout_C.webp'
  }
};

const normalizeDispositionKey = (fd?: ForceDisposition): string =>
  (fd || '')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');

export const getDispositionPairKey = (
  fd1?: ForceDisposition,
  fd2?: ForceDisposition
): string => {
  if (!fd1 || !fd2) return '';
  return [normalizeDispositionKey(fd1), normalizeDispositionKey(fd2)].sort().join('|');
};

export const getLayoutOptions11th = (
  fd1?: ForceDisposition,
  fd2?: ForceDisposition
): { id: 'A' | 'B' | 'C'; label: string; imageUrl: string }[] => {
  const key = getDispositionPairKey(fd1, fd2);
  const pack = LAYOUTS_11TH_MAP[key];
  if (!pack) return [];
  return (['A', 'B', 'C'] as const).map(letter => ({
    id: letter,
    label: `Layout ${letter}`,
    imageUrl: pack[letter]
  }));
};

export const getLayoutImagePath = (
  edition: Edition | undefined,
  terrainLayout?: string,
  fd1?: ForceDisposition,
  fd2?: ForceDisposition
): string | null => {
  if (!terrainLayout) return null;
  if (edition === '11th') {
    const clean = terrainLayout.trim().replace(/^Layout\s+/i, '').toUpperCase();
    const key = getDispositionPairKey(fd1, fd2);
    const pack = LAYOUTS_11TH_MAP[key];
    if (pack && (clean === 'A' || clean === 'B' || clean === 'C')) {
      return pack[clean];
    }
    // Allow direct filename or path fallback if saved explicitly
    if (terrainLayout.includes('.webp') || terrainLayout.includes('.png')) {
      return terrainLayout.startsWith('./') || terrainLayout.startsWith('http')
        ? terrainLayout
        : `./layouts/11th/${terrainLayout}`;
    }
  }
  return null;
};

export const formatLayoutLabel = (edition: Edition | undefined, terrainLayout?: string): string => {
  if (!terrainLayout) return '';
  const trimmed = terrainLayout.trim();
  if (edition === '11th') {
    const clean = trimmed.replace(/^Layout\s+/i, '').toUpperCase();
    if (clean === 'A' || clean === 'B' || clean === 'C') return `Layout ${clean}`;
  }
  return trimmed;
};