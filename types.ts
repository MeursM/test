export type Edition = '10th' | '11th';
export type PlayerRole = 'Attacker' | 'Defender';
export type SecondaryMode = 'Tactical' | 'Fixed';
export type ForceDisposition =
  | 'Take and Hold'
  | 'Purge the Foe'
  | 'Disruption'
  | 'Reconnaissance'
  | 'Priority Assets';

export interface Stratagem {
  name: string;
  cost: number;
}

export interface ArmyData {
  name: string;
  detachments: string[];
  cpEarners?: { name: string; cp: number }[];
}

export interface CarriedSecondary {
  name: string;
  pts: number;
  discarded: boolean;
  fromRound: number;
}

export interface PlayerRoundData {
  primary: number;
  primaryPicks?: number[];
  primaryAdditiveSelections?: Record<string, number[]>;
  secondary1_name: string;
  secondary1_pts: number;
  secondary1_discarded: boolean;
  secondary2_name: string;
  secondary2_pts: number;
  secondary2_discarded: boolean;
  secondary3_name: string;
  secondary3_pts: number;
  carriedSecondaries?: CarriedSecondary[];
  challenger: number;
  cpEarnedTurn1: boolean; // T1 checkbox
  cpGainedTurn1: boolean; // T1 Gained CP (e.g. discard secondary)
  cpEarnedTurn2: boolean; // T2 checkbox
  cpGainedTurn2: boolean; // T2 Gained CP
  cpEarnedArmy: string[]; // List of CP amounts from army abilities
  cpUsed: number;
  stratagems: string[];
}

export interface RoundData {
  roundNumber: number;
  p1: PlayerRoundData;
  p2: PlayerRoundData;
}

export type GameMode = 'Tournament' | 'Colosseum';

export interface MatchSetup {
  edition: Edition;
  points: number;
  primaryMission: string;
  player1: string;
  player2: string;
  army1: string;
  army2: string;
  detachmentP1: string;
  detachmentP2: string;
  p1ForceDisposition?: ForceDisposition;
  p2ForceDisposition?: ForceDisposition;
  p1Role?: PlayerRole;
  p2Role?: PlayerRole;
  p1BattleReady?: boolean;
  p2BattleReady?: boolean;
  p1SecondaryMode?: SecondaryMode;
  p2SecondaryMode?: SecondaryMode;
  p1PrimaryEndOfBattle?: number;
  p2PrimaryEndOfBattle?: number;
  p1PrimaryEobSelections?: Record<string, number[]>;
  p2PrimaryEobSelections?: Record<string, number[]>;
  photoKey?: string;
  terrainLayout?: string;
  gameMode: GameMode;
  // Tournament Metadata
  tournamentId?: string;
  bracketMatchId?: string;
  roundIndex?: number;
  bracketType?: 'winner' | 'loser' | 'final';
}

export interface MatchState extends MatchSetup {
  rounds: RoundData[];
}

// Data structure received from Google Apps Script
export interface HistoricalRoundData {
  round: number;
  p1: { 
    primary: number; 
    secondary1Name: string;
    secondary1Pts: number;
    secondary1Discarded?: boolean;
    secondary2Name: string;
    secondary2Pts: number;
    secondary2Discarded?: boolean;
    secondary3Name?: string;
    secondary3Pts?: number;
    carriedSecondaries?: CarriedSecondary[];
    secondary: number; 
    challenger: number; 
    cpEarned: number; 
    cpUsed: number; 
  };
  p2: { 
    primary: number; 
    secondary1Name: string;
    secondary1Pts: number;
    secondary1Discarded?: boolean;
    secondary2Name: string;
    secondary2Pts: number;
    secondary2Discarded?: boolean;
    secondary3Name?: string;
    secondary3Pts?: number;
    carriedSecondaries?: CarriedSecondary[];
    secondary: number; 
    challenger: number; 
    cpEarned: number; 
    cpUsed: number; 
  };
}

export interface HistoricalMatch {
  id: string | number;
  date: string;
  edition?: Edition;
  points: number;
  player1: string;
  army1: string;
  detachment1?: string;
  p1ForceDisposition?: ForceDisposition;
  p1PrimaryMission?: string;
  p1Role?: PlayerRole;
  p1BattleReady?: boolean;
  player2: string;
  army2: string;
  detachment2?: string;
  p2ForceDisposition?: ForceDisposition;
  p2PrimaryMission?: string;
  p2Role?: PlayerRole;
  p2BattleReady?: boolean;
  p1SecondaryMode?: SecondaryMode;
  p2SecondaryMode?: SecondaryMode;
  p1PrimaryEndOfBattle?: number;
  p2PrimaryEndOfBattle?: number;
  photoKey?: string;
  terrainLayout?: string;
  mission: string;
  p1Score: number;
  p2Score: number;
  gameMode?: GameMode;
  rawRounds?: HistoricalRoundData[];
  // Hydrated metadata
  tournamentId?: string;
  bracketMatchId?: string;
  roundIndex?: number;
  bracketType?: 'winner' | 'loser' | 'final';
}

export interface ScoringGroup {
  label?: string;
  description?: string;
  buttons: number[]; // e.g. [5, 10]
  max?: number; // e.g. 10
  minRound?: number;
  maxRound?: number;
  timing?: string;
  isEndOfBattle?: boolean;
}

export interface ScoringRule {
  type: 'fixed' | 'tiered' | 'cumulative' | 'manual' | 'additive' | 'quick';
  description?: string;
  options?: number[]; // For tiered/fixed, e.g. [0, 2, 5]
  optionLabels?: Record<number, string>;
  increment?: number; // For cumulative, e.g. 4 for Assassination
  buttons?: number[]; // For additive or quick, e.g. [1, 2, 3, 4, 5]
  groups?: ScoringGroup[]; // For complex grouped additive
  max?: number;
}

export interface EditionRules {
  edition: Edition;
  label: string;
  primaryCap: number;
  secondaryCap: number;
  roundPrimaryCap: number | null;
  roundSecondaryCap: number | null;
  supportsBattleReady: boolean;
  secondaries: string[];
  secondaryScoring: Record<string, ScoringRule>;
  coreStratagems: Stratagem[];
  r1Restricted: string[];
  fixedEligible: string[];
}

// Tournament Types
export interface TournamentMatch {
  id: string;
  roundIndex: number; // 0 = Ro16, 1 = QF, etc.
  player1: string | null; // Null if waiting for previous match
  player2: string | null;
  winner: string | null;
  nextMatchId?: string; // ID of the match the winner advances to
  loserNextMatchId?: string; // For double elimination
  status: 'pending' | 'ready' | 'completed';
  bracketType?: 'winner' | 'loser' | 'final';
}

export interface Tournament {
  id: string;
  name: string;
  type: 'single' | 'double';
  participants: string[];
  matches: TournamentMatch[];
  rounds: number; // Total number of rounds
  status: 'active' | 'completed';
  dateCreated: string;
}

export const INITIAL_PLAYER_ROUND: PlayerRoundData = {
  primary: 0,
  secondary1_name: '',
  secondary1_pts: 0,
  secondary1_discarded: false,
  secondary2_name: '',
  secondary2_pts: 0,
  secondary2_discarded: false,
  secondary3_name: '',
  secondary3_pts: 0,
  challenger: 0,
  cpEarnedTurn1: false,
  cpGainedTurn1: false,
  cpEarnedTurn2: false,
  cpGainedTurn2: false,
  cpEarnedArmy: [],
  cpUsed: 0,
  stratagems: []
};
