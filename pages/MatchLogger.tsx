import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ARMY_DATA,
  MISSIONS,
  PLAYERS,
  DETACHMENT_STRATAGEMS,
  FORCE_DISPOSITIONS,
  FORCE_DISPOSITION_DESCRIPTIONS,
  getPrimaryMissionForDisposition,
  getPreferredEdition,
  setPreferredEdition,
  getEditionRules,
  getSecondaryScoringRule,
  getPlayerRoundSecondaryRaw,
  getTotalPrimaryScore,
  capRoundPrimary,
  capRoundSecondary,
  parseDetachments,
  formatDetachments
} from '../constants';
import {
  MatchState,
  INITIAL_PLAYER_ROUND,
  Edition,
  PlayerRole,
  PlayerRoundData,
  RoundData,
  CarriedSecondary,
  ForceDisposition,
  SecondaryMode
} from '../types';
import { submitMatchData, isDemoMode } from '../services/sheetsService';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Button } from '../components/ui/Button';
import { EditionSwitch } from '../components/ui/EditionSwitch';
import { FullscreenButton } from '../components/ui/FullscreenButton';
import { RoundInput } from '../components/RoundInput';
import { MatchGraphs } from '../components/MatchGraphs';
import { SheetSettingsModal } from '../components/SheetSettingsModal';
import { PhotoSlot } from '../components/PhotoSlot';
import { LayoutPicker } from '../components/LayoutPicker';
import {
  getDraftPhotos,
  saveDraftPhoto,
  clearDraftPhotos,
  archiveDraftPhotos
} from '../services/photoStorage';
import { Settings, ArrowLeftRight, ChevronDown, BarChart3 } from 'lucide-react';

const buildInitialState = (edition?: Edition): MatchState => ({
  edition: edition || getPreferredEdition(),
  points: 2000,
  primaryMission: '',
  player1: '',
  player2: '',
  army1: '',
  army2: '',
  detachmentP1: '',
  detachmentP2: '',
  p1ForceDisposition: undefined,
  p2ForceDisposition: undefined,
  p1Role: 'Attacker',
  p2Role: 'Defender',
  p1BattleReady: false,
  p2BattleReady: false,
  p1SecondaryMode: 'Tactical',
  p2SecondaryMode: 'Tactical',
  p1PrimaryEndOfBattle: 0,
  p2PrimaryEndOfBattle: 0,
  p1PrimaryEobSelections: {},
  p2PrimaryEobSelections: {},
  terrainLayout: '',
  gameMode: 'Tournament',
  rounds: Array(5).fill(null).map((_, i) => ({
    roundNumber: i + 1,
    p1: { ...INITIAL_PLAYER_ROUND },
    p2: { ...INITIAL_PLAYER_ROUND }
  }))
});

const syncEleventhCarriedSecondaries = (
  rounds: RoundData[],
  player: 'p1' | 'p2',
  edition: Edition,
  mode: SecondaryMode
): RoundData[] => {
  if (edition !== '11th' || mode !== 'Tactical') {
    return rounds.map(r => {
      const p = r[player];
      if (!p.carriedSecondaries || p.carriedSecondaries.length === 0) return r;
      return { ...r, [player]: { ...p, carriedSecondaries: [] } };
    });
  }

  let pendingCarry: CarriedSecondary[] = [];

  return rounds.map((r, idx) => {
    const p = r[player];
    const existingByName = new Map<string, CarriedSecondary>();
    (p.carriedSecondaries || []).forEach(c => {
      if (c.name) existingByName.set(c.name, c);
    });

    const nextCarried: CarriedSecondary[] = pendingCarry.map(c => {
      const prevEntry = existingByName.get(c.name);
      return {
        name: c.name,
        pts: prevEntry ? Number(prevEntry.pts) || 0 : 0,
        discarded: prevEntry ? !!prevEntry.discarded : false,
        fromRound: c.fromRound
      };
    });

    const roundNumber = r.roundNumber || idx + 1;
    const nextPending: CarriedSecondary[] = [];
    const seenNames = new Set<string>();

    const pushCarryCandidate = (candidate: CarriedSecondary) => {
      if (!candidate.name || seenNames.has(candidate.name)) return;
      if ((candidate.pts || 0) === 0 && !candidate.discarded) {
        seenNames.add(candidate.name);
        nextPending.push({
          name: candidate.name,
          pts: 0,
          discarded: false,
          fromRound: candidate.fromRound
        });
      }
    };

    nextCarried.forEach(pushCarryCandidate);
    if (p.secondary1_name) {
      pushCarryCandidate({
        name: p.secondary1_name,
        pts: p.secondary1_pts,
        discarded: !!p.secondary1_discarded,
        fromRound: roundNumber
      });
    }
    if (p.secondary2_name) {
      pushCarryCandidate({
        name: p.secondary2_name,
        pts: p.secondary2_pts,
        discarded: !!p.secondary2_discarded,
        fromRound: roundNumber
      });
    }

    pendingCarry = nextPending;

    return {
      ...r,
      [player]: {
        ...p,
        carriedSecondaries: nextCarried
      }
    };
  });
};

const syncMatchCarryOvers = (state: MatchState): MatchState => {
  let rounds = syncEleventhCarriedSecondaries(
    state.rounds,
    'p1',
    state.edition,
    state.p1SecondaryMode || 'Tactical'
  );
  rounds = syncEleventhCarriedSecondaries(
    rounds,
    'p2',
    state.edition,
    state.p2SecondaryMode || 'Tactical'
  );
  return { ...state, rounds };
};

export const MatchLogger: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const incomingState = location.state as ({ editMatch?: any } & Partial<MatchState>) | undefined;

  const [globalEdition, setGlobalEdition] = useState<Edition>(() => getPreferredEdition());
  const [activeTab, setActiveTab] = useState<'setup' | 1 | 2 | 3 | 4 | 5>('setup');
  const [activePlayerFocus, setActivePlayerFocus] = useState<'p1' | 'p2'>('p1');
  const [showLiveCharts, setShowLiveCharts] = useState(false);
  const [editionSwitchNotice, setEditionSwitchNotice] = useState<string | null>(null);
  const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);

  const [matchData, setMatchData] = useState<MatchState>(() => {
    if (incomingState?.editMatch) {
      const m = incomingState.editMatch;
      const base = buildInitialState(m.edition || '10th');
      const rounds = m.rawRounds
        ? m.rawRounds.map((r: any) => ({
            roundNumber: r.round,
            p1: {
              ...INITIAL_PLAYER_ROUND,
              primary: Number(r.p1.primary) || 0,
              secondary1_name: r.p1.secondary1Name || '',
              secondary1_pts: Number(r.p1.secondary1Pts) || 0,
              secondary1_discarded: !!r.p1.secondary1Discarded,
              secondary2_name: r.p1.secondary2Name || '',
              secondary2_pts: Number(r.p1.secondary2Pts) || 0,
              secondary2_discarded: !!r.p1.secondary2Discarded,
              secondary3_name: r.p1.secondary3Name || '',
              secondary3_pts: Number(r.p1.secondary3Pts) || 0,
              carriedSecondaries: Array.isArray(r.p1.carriedSecondaries) ? r.p1.carriedSecondaries : [],
              challenger: Number(r.p1.challenger) || 0,
              cpUsed: Number(r.p1.cpUsed) || 0,
              cpEarnedArmy: [String(r.p1.cpEarned || 0)]
            },
            p2: {
              ...INITIAL_PLAYER_ROUND,
              primary: Number(r.p2.primary) || 0,
              secondary1_name: r.p2.secondary1Name || '',
              secondary1_pts: Number(r.p2.secondary1Pts) || 0,
              secondary1_discarded: !!r.p2.secondary1Discarded,
              secondary2_name: r.p2.secondary2Name || '',
              secondary2_pts: Number(r.p2.secondary2Pts) || 0,
              secondary2_discarded: !!r.p2.secondary2Discarded,
              secondary3_name: r.p2.secondary3Name || '',
              secondary3_pts: Number(r.p2.secondary3Pts) || 0,
              carriedSecondaries: Array.isArray(r.p2.carriedSecondaries) ? r.p2.carriedSecondaries : [],
              challenger: Number(r.p2.challenger) || 0,
              cpUsed: Number(r.p2.cpUsed) || 0,
              cpEarnedArmy: [String(r.p2.cpEarned || 0)]
            }
          }))
        : base.rounds;

      return syncMatchCarryOvers({
        ...base,
        edition: m.edition || '10th',
        player1: m.player1,
        player2: m.player2,
        army1: m.army1,
        army2: m.army2,
        detachmentP1: m.detachment1 || '',
        detachmentP2: m.detachment2 || '',
        p1ForceDisposition: m.p1ForceDisposition,
        p2ForceDisposition: m.p2ForceDisposition,
        p1Role: m.p1Role || 'Attacker',
        p2Role: m.p2Role || 'Defender',
        p1BattleReady: !!m.p1BattleReady,
        p2BattleReady: !!m.p2BattleReady,
        p1SecondaryMode: m.p1SecondaryMode || 'Tactical',
        p2SecondaryMode: m.p2SecondaryMode || 'Tactical',
        p1PrimaryEndOfBattle: Number(m.p1PrimaryEndOfBattle) || 0,
        p2PrimaryEndOfBattle: Number(m.p2PrimaryEndOfBattle) || 0,
        p1PrimaryEobSelections: {},
        p2PrimaryEobSelections: {},
        terrainLayout: m.terrainLayout || '',
        points: m.points || 2000,
        primaryMission: m.mission || '',
        gameMode: m.gameMode || 'Tournament',
        tournamentId: m.tournamentId,
        bracketMatchId: m.bracketMatchId,
        roundIndex: m.roundIndex,
        bracketType: m.bracketType,
        rounds
      });
    }

    if (incomingState) {
      const base = buildInitialState(incomingState.edition || getPreferredEdition());
      return syncMatchCarryOvers({ ...base, ...incomingState });
    }

    const saved = localStorage.getItem('battleforge_match_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      const base = buildInitialState(parsed.edition || '10th');
      return syncMatchCarryOvers({
        ...base,
        ...parsed,
        edition: parsed.edition || '10th',
        p1Role: parsed.p1Role || 'Attacker',
        p2Role: parsed.p2Role || 'Defender',
        p1SecondaryMode: parsed.p1SecondaryMode || 'Tactical',
        p2SecondaryMode: parsed.p2SecondaryMode || 'Tactical'
      });
    }
    return buildInitialState(getPreferredEdition());
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [, setReRenderTrigger] = useState(0);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [startPhoto, setStartPhoto] = useState<string | undefined>(undefined);
  const [endPhoto, setEndPhoto] = useState<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    getDraftPhotos().then(draft => {
      if (!active) return;
      setStartPhoto(draft.startPhoto);
      setEndPhoto(draft.endPhoto);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleDraftPhotoChange = async (slot: 'start' | 'end', dataUrl: string | null) => {
    await saveDraftPhoto(slot, dataUrl);
    if (slot === 'start') setStartPhoto(dataUrl || undefined);
    else setEndPhoto(dataUrl || undefined);
  };

  useEffect(() => {
    if (!incomingState) {
      localStorage.setItem('battleforge_match_v1', JSON.stringify(matchData));
    }
  }, [matchData, incomingState]);

  const hasRoundActivity = useMemo(() => {
    return matchData.rounds.some(r => {
      const checkPlayer = (p: PlayerRoundData) =>
        p.primary > 0 ||
        !!p.secondary1_name ||
        !!p.secondary2_name ||
        !!p.secondary3_name ||
        p.secondary1_pts > 0 ||
        p.secondary2_pts > 0 ||
        p.secondary3_pts > 0 ||
        (p.carriedSecondaries?.some(c => c.pts > 0 || c.discarded) ?? false) ||
        p.challenger > 0 ||
        p.cpUsed > 0 ||
        p.stratagems.length > 0;
      return checkPlayer(r.p1) || checkPlayer(r.p2);
    });
  }, [matchData.rounds]);

  const updateSetup = (field: keyof MatchState, value: any) => {
    setMatchData(prev => ({ ...prev, [field]: value }));
  };

  const applyMatchEdition = (nextEdition: Edition) => {
    if (matchData.edition === nextEdition) return;

    const targetRules = getEditionRules(nextEdition);
    const prevRules = getEditionRules(matchData.edition);
    const validSecondaries = new Set(targetRules.secondaries);
    const validCoreNames = new Set(targetRules.coreStratagems.map(s => s.name));
    const prevCoreCostMap = new Map(prevRules.coreStratagems.map(s => [s.name, s.cost]));

    let clearedItemsCount = 0;

    const sanitizePlayer = (p: PlayerRoundData, detachmentRaw: string): PlayerRoundData => {
      const detachmentNames = new Set<string>();
      const selectedDets =
        nextEdition === '10th'
          ? parseDetachments(detachmentRaw).slice(0, 1)
          : parseDetachments(detachmentRaw);
      selectedDets.forEach(det => {
        (DETACHMENT_STRATAGEMS[det] || []).forEach(s => detachmentNames.add(s.name));
      });
      const next = { ...p };

      if (next.secondary1_name && !validSecondaries.has(next.secondary1_name)) {
        next.secondary1_name = '';
        next.secondary1_pts = 0;
        clearedItemsCount++;
      }
      if (next.secondary2_name && !validSecondaries.has(next.secondary2_name)) {
        next.secondary2_name = '';
        next.secondary2_pts = 0;
        clearedItemsCount++;
      }
      if (next.secondary3_name && !validSecondaries.has(next.secondary3_name)) {
        next.secondary3_name = '';
        next.secondary3_pts = 0;
        clearedItemsCount++;
      }
      if (next.carriedSecondaries && next.carriedSecondaries.length > 0) {
        if (nextEdition === '10th') {
          next.carriedSecondaries = [];
        } else {
          next.carriedSecondaries = next.carriedSecondaries.filter(c => validSecondaries.has(c.name));
        }
      }

      if (next.stratagems.length > 0) {
        let refundedCp = 0;
        const keptStrats: string[] = [];
        next.stratagems.forEach(sName => {
          if (validCoreNames.has(sName) || detachmentNames.has(sName)) {
            keptStrats.push(sName);
          } else {
            clearedItemsCount++;
            refundedCp += prevCoreCostMap.get(sName) || 1;
          }
        });
        next.stratagems = keptStrats;
        next.cpUsed = Math.max(0, next.cpUsed - refundedCp);
      }

      return next;
    };

    setMatchData(prev => {
      const nextPrimaryMission =
        nextEdition === '10th'
          ? MISSIONS.includes(prev.primaryMission)
            ? prev.primaryMission
            : ''
          : prev.p1ForceDisposition && prev.p2ForceDisposition
            ? getPrimaryMissionForDisposition(prev.p1ForceDisposition, prev.p2ForceDisposition)
            : '';

      const sanitizedRounds = prev.rounds.map(r => ({
        ...r,
        p1: sanitizePlayer(r.p1, prev.detachmentP1),
        p2: sanitizePlayer(r.p2, prev.detachmentP2)
      }));

      return syncMatchCarryOvers({
        ...prev,
        edition: nextEdition,
        primaryMission: nextPrimaryMission,
        terrainLayout: '',
        ...(nextEdition === '10th'
          ? {
              p1PrimaryEndOfBattle: 0,
              p2PrimaryEndOfBattle: 0,
              p1PrimaryEobSelections: {},
              p2PrimaryEobSelections: {}
            }
          : {}),
        detachmentP1:
          nextEdition === '10th'
            ? formatDetachments(parseDetachments(prev.detachmentP1).slice(0, 1))
            : prev.detachmentP1,
        detachmentP2:
          nextEdition === '10th'
            ? formatDetachments(parseDetachments(prev.detachmentP2).slice(0, 1))
            : prev.detachmentP2,
        rounds: sanitizedRounds
      });
    });

    if (clearedItemsCount > 0) {
      setEditionSwitchNotice(
        `Switched match to ${nextEdition} Edition and cleared ${clearedItemsCount} edition-specific card/stratagem selection${clearedItemsCount > 1 ? 's' : ''}.`
      );
    } else {
      setEditionSwitchNotice(null);
    }
  };

  const handleHeaderEditionChange = (nextEdition: Edition) => {
    setPreferredEdition(nextEdition);
    setGlobalEdition(nextEdition);
    if (!hasRoundActivity) {
      applyMatchEdition(nextEdition);
    }
  };

  const handleSwapRoles = () => {
    setMatchData(prev => {
      const currentP1: PlayerRole = prev.p1Role || 'Attacker';
      const nextP1: PlayerRole = currentP1 === 'Attacker' ? 'Defender' : 'Attacker';
      const nextP2: PlayerRole = nextP1 === 'Attacker' ? 'Defender' : 'Attacker';
      return { ...prev, p1Role: nextP1, p2Role: nextP2 };
    });
  };

  const handleRoleSelect = (player: 'p1' | 'p2', role: PlayerRole) => {
    const opposite: PlayerRole = role === 'Attacker' ? 'Defender' : 'Attacker';
    setMatchData(prev => ({
      ...prev,
      p1Role: player === 'p1' ? role : opposite,
      p2Role: player === 'p2' ? role : opposite
    }));
  };

  const handleSecondaryModeChange = (player: 'p1' | 'p2', mode: SecondaryMode) => {
    setMatchData(prev => {
      const currentMode = player === 'p1' ? prev.p1SecondaryMode || 'Tactical' : prev.p2SecondaryMode || 'Tactical';
      if (currentMode === mode) return prev;

      const rules = getEditionRules(prev.edition);
      const fixedSet = new Set(rules.fixedEligible);

      const sanitizePts = (secName: string, pts: number): number => {
        if (!secName || pts <= 0) return 0;
        const rule = getSecondaryScoringRule(prev.edition, secName, mode);
        if (rule.options) {
          if (rule.options.includes(pts)) return pts;
          // Snap to closest valid option not exceeding pts, or 0
          const valid = rule.options.filter(o => o <= pts);
          return valid.length > 0 ? valid[valid.length - 1] : 0;
        }
        if (rule.max !== undefined && pts > rule.max) return rule.max;
        return pts;
      };

      const nextRounds = prev.rounds.map(r => {
        const p = { ...r[player] };
        if (mode === 'Fixed') {
          if (p.secondary1_name && !fixedSet.has(p.secondary1_name)) {
            p.secondary1_name = '';
            p.secondary1_pts = 0;
          } else {
            p.secondary1_pts = sanitizePts(p.secondary1_name, p.secondary1_pts);
          }
          if (p.secondary2_name && !fixedSet.has(p.secondary2_name)) {
            p.secondary2_name = '';
            p.secondary2_pts = 0;
          } else {
            p.secondary2_pts = sanitizePts(p.secondary2_name, p.secondary2_pts);
          }
          p.secondary1_discarded = false;
          p.secondary2_discarded = false;
          p.secondary3_name = '';
          p.secondary3_pts = 0;
          p.carriedSecondaries = [];
        } else {
          p.secondary1_pts = sanitizePts(p.secondary1_name, p.secondary1_pts);
          p.secondary2_pts = sanitizePts(p.secondary2_name, p.secondary2_pts);
        }
        return { ...r, [player]: p };
      });

      const syncedRounds = syncEleventhCarriedSecondaries(nextRounds, player, prev.edition, mode);

      return {
        ...prev,
        ...(player === 'p1' ? { p1SecondaryMode: mode } : { p2SecondaryMode: mode }),
        rounds: syncedRounds
      };
    });
  };

  const updateRound = (roundIdx: number, player: 'p1' | 'p2', data: PlayerRoundData) => {
    setMatchData(prev => {
      const mode: SecondaryMode =
        player === 'p1' ? prev.p1SecondaryMode || 'Tactical' : prev.p2SecondaryMode || 'Tactical';
      const prevRoundPlayer = prev.rounds[roundIdx][player];
      const newRounds = prev.rounds.map((r, idx) => {
        if (idx === roundIdx) {
          return { ...r, [player]: data };
        }
        if (mode === 'Fixed' && idx > roundIdx) {
          const updated = { ...r[player] };
          let changed = false;
          if (
            data.secondary1_name &&
            data.secondary1_name !== prevRoundPlayer.secondary1_name &&
            !updated.secondary1_name
          ) {
            updated.secondary1_name = data.secondary1_name;
            changed = true;
          }
          if (
            data.secondary2_name &&
            data.secondary2_name !== prevRoundPlayer.secondary2_name &&
            !updated.secondary2_name
          ) {
            updated.secondary2_name = data.secondary2_name;
            changed = true;
          }
          if (changed) return { ...r, [player]: updated };
        }
        return r;
      });
      const syncedRounds = syncEleventhCarriedSecondaries(newRounds, player, prev.edition, mode);
      return { ...prev, rounds: syncedRounds };
    });
  };

  const getStartCpForRound = (roundNum: number, player: 'p1' | 'p2'): number => {
    let cp = 0;
    for (let i = 0; i < roundNum - 1; i++) {
      const r = matchData.rounds[i][player];
      const earned =
        (r.cpEarnedTurn1 ? 1 : 0) +
        (r.cpEarnedTurn2 ? 1 : 0) +
        (r.cpGainedTurn1 ? 1 : 0) +
        (r.cpGainedTurn2 ? 1 : 0) +
        r.cpEarnedArmy.reduce((acc, val) => acc + Number(val), 0);
      cp += earned - r.cpUsed;
    }
    return Math.max(0, cp);
  };

  const getRoundCpBalance = (roundNum: number, player: 'p1' | 'p2'): number => {
    const start = getStartCpForRound(roundNum, player);
    const r = matchData.rounds[roundNum - 1][player];
    const earned =
      (r.cpEarnedTurn1 ? 1 : 0) +
      (r.cpEarnedTurn2 ? 1 : 0) +
      (r.cpGainedTurn1 ? 1 : 0) +
      (r.cpGainedTurn2 ? 1 : 0) +
      r.cpEarnedArmy.reduce((acc, val) => acc + Number(val), 0);
    return start + earned - r.cpUsed;
  };

  const getPriorScores = (roundNum: number, player: 'p1' | 'p2') => {
    let primary = 0;
    let secondary = 0;
    const scoredSecondaries = new Set<string>();

    for (let i = 0; i < roundNum - 1; i++) {
      const r = matchData.rounds[i][player];
      primary += capRoundPrimary(r.primary, matchData.edition);
      const rawRoundSec = getPlayerRoundSecondaryRaw(r);
      secondary += capRoundSecondary(rawRoundSec, matchData.edition);

      if (r.secondary1_name && (r.secondary1_pts > 0 || r.secondary1_discarded)) scoredSecondaries.add(r.secondary1_name);
      if (r.secondary2_name && (r.secondary2_pts > 0 || r.secondary2_discarded)) scoredSecondaries.add(r.secondary2_name);
      if (r.secondary3_name && r.secondary3_pts > 0) scoredSecondaries.add(r.secondary3_name);
      (r.carriedSecondaries || []).forEach(c => {
        if (c.name && (c.pts > 0 || c.discarded)) {
          scoredSecondaries.add(c.name);
        }
      });
    }
    return { primary, secondary, scoredSecondaries: Array.from(scoredSecondaries) };
  };

  const activeRules = getEditionRules(matchData.edition);

  const liveTotals = useMemo(() => {
    let p1Sec = 0, p1Chal = 0;
    let p2Sec = 0, p2Chal = 0;

    matchData.rounds.forEach(r => {
      p1Sec += capRoundSecondary(getPlayerRoundSecondaryRaw(r.p1), matchData.edition);
      p1Chal += r.p1.challenger;

      p2Sec += capRoundSecondary(getPlayerRoundSecondaryRaw(r.p2), matchData.edition);
      p2Chal += r.p2.challenger;
    });

    const p1Prim = getTotalPrimaryScore(
      matchData.rounds.map(r => r.p1.primary),
      matchData.edition,
      matchData.p1PrimaryEndOfBattle
    );
    const p2Prim = getTotalPrimaryScore(
      matchData.rounds.map(r => r.p2.primary),
      matchData.edition,
      matchData.p2PrimaryEndOfBattle
    );
    const p1Br = activeRules.supportsBattleReady && matchData.p1BattleReady ? 10 : 0;
    const p2Br = activeRules.supportsBattleReady && matchData.p2BattleReady ? 10 : 0;

    return {
      p1: p1Prim + Math.min(activeRules.secondaryCap, p1Sec) + p1Chal + p1Br,
      p2: p2Prim + Math.min(activeRules.secondaryCap, p2Sec) + p2Chal + p2Br
    };
  }, [matchData, activeRules]);

  const handleClear = () => {
    const fresh = buildInitialState(globalEdition);
    setMatchData(fresh);
    setEditionSwitchNotice(null);
    setStartPhoto(undefined);
    setEndPhoto(undefined);
    clearDraftPhotos();
    localStorage.removeItem('battleforge_match_v1');
    setActiveTab('setup');
    if (incomingState) {
      navigate(location.pathname, { replace: true, state: {} });
    }
    setShowResetConfirm(false);
  };

  const handleSubmit = async () => {
    if (!matchData.player1 || !matchData.player2) {
      alert('Please define players in setup.');
      setActiveTab('setup');
      return;
    }

    setIsSubmitting(true);
    try {
      const hasPhotos = !!(startPhoto || endPhoto);
      const photoKey = hasPhotos ? matchData.photoKey || `photo-${Date.now()}` : matchData.photoKey;
      const payloadToSubmit: MatchState = photoKey ? { ...matchData, photoKey } : matchData;

      await submitMatchData(payloadToSubmit);

      if (photoKey && hasPhotos) {
        await archiveDraftPhotos(photoKey, {
          player1: matchData.player1,
          player2: matchData.player2,
          date: new Date().toLocaleDateString('en-CA')
        });
        setStartPhoto(undefined);
        setEndPhoto(undefined);
      }

      const winner =
        liveTotals.p1 > liveTotals.p2
          ? matchData.player1
          : liveTotals.p2 > liveTotals.p1
            ? matchData.player2
            : null;

      alert('Match submitted successfully!' + (incomingState?.editMatch ? ' Note: Edits result in a new entry in the records.' : ''));

      if (incomingState?.tournamentId) {
        navigate('/tournament', {
          state: {
            completedMatchId: matchData.bracketMatchId,
            winner
          }
        });
      } else {
        setMatchData(buildInitialState(globalEdition));
        localStorage.removeItem('battleforge_match_v1');
        setActiveTab('setup');
        navigate('/history');
      }
    } catch (e) {
      alert('Failed to submit. Check internet connection.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const armyOptions = Object.keys(ARMY_DATA).map(k => ({ label: k, value: k }));
  const playerOptions = PLAYERS.map(p => ({ label: p, value: p }));
  const missionOptions = MISSIONS.map(m => ({ label: m, value: m }));
  const forceDispositionOptions = FORCE_DISPOSITIONS.map(fd => ({
    label: `${fd} — ${FORCE_DISPOSITION_DESCRIPTIONS[fd]}`,
    value: fd
  }));

  const getDetachments = (armyName: string) => {
    return (ARMY_DATA[armyName]?.detachments || []).map(d => ({ label: d, value: d }));
  };

  const handleFactionChange = (player: 'p1' | 'p2', army: string) => {
    const validDets = new Set(ARMY_DATA[army]?.detachments || []);
    setMatchData(prev => {
      const currentRaw = player === 'p1' ? prev.detachmentP1 : prev.detachmentP2;
      const kept = formatDetachments(parseDetachments(currentRaw).filter(d => validDets.has(d)));
      return player === 'p1'
        ? { ...prev, army1: army, detachmentP1: kept }
        : { ...prev, army2: army, detachmentP2: kept };
    });
  };

  const handleToggleDetachment = (player: 'p1' | 'p2', detName: string) => {
    setMatchData(prev => {
      const field = player === 'p1' ? 'detachmentP1' : 'detachmentP2';
      const current = parseDetachments(prev[field]);
      const exists = current.includes(detName);
      const next = exists ? current.filter(d => d !== detName) : [...current, detName];
      return { ...prev, [field]: formatDetachments(next) };
    });
  };

  const handleForceDispositionChange = (player: 'p1' | 'p2', val: string) => {
    const fd = (val || undefined) as ForceDisposition | undefined;
    setMatchData(prev => {
      const nextP1 = player === 'p1' ? fd : prev.p1ForceDisposition;
      const nextP2 = player === 'p2' ? fd : prev.p2ForceDisposition;
      const prevResolvedP1 = getPrimaryMissionForDisposition(prev.p1ForceDisposition, prev.p2ForceDisposition);
      const prevResolvedP2 = getPrimaryMissionForDisposition(prev.p2ForceDisposition, prev.p1ForceDisposition);
      const resolvedP1 = getPrimaryMissionForDisposition(nextP1, nextP2);
      const resolvedP2 = getPrimaryMissionForDisposition(nextP2, nextP1);
      const combined =
        resolvedP1 && resolvedP2
          ? resolvedP1 === resolvedP2
            ? resolvedP1
            : `${resolvedP1} / ${resolvedP2}`
          : '';
      return {
        ...prev,
        p1ForceDisposition: nextP1,
        p2ForceDisposition: nextP2,
        primaryMission: prev.edition === '11th' ? combined : prev.primaryMission,
        ...(prev.edition === '11th' && resolvedP1 !== prevResolvedP1
          ? { p1PrimaryEndOfBattle: 0, p1PrimaryEobSelections: {} }
          : {}),
        ...(prev.edition === '11th' && resolvedP2 !== prevResolvedP2
          ? { p2PrimaryEndOfBattle: 0, p2PrimaryEobSelections: {} }
          : {})
      };
    });
  };

  const p1PrimaryMission =
    matchData.edition === '11th'
      ? getPrimaryMissionForDisposition(matchData.p1ForceDisposition, matchData.p2ForceDisposition)
      : matchData.primaryMission;

  const p2PrimaryMission =
    matchData.edition === '11th'
      ? getPrimaryMissionForDisposition(matchData.p2ForceDisposition, matchData.p1ForceDisposition)
      : matchData.primaryMission;

  const roundHeaderMissionLabel =
    matchData.edition === '11th'
      ? p1PrimaryMission && p2PrimaryMission
        ? p1PrimaryMission === p2PrimaryMission
          ? p1PrimaryMission
          : `${p1PrimaryMission} / ${p2PrimaryMission}`
        : 'Select Force Dispositions'
      : matchData.primaryMission;

  const activeRoundNum = typeof activeTab === 'number' ? activeTab : 1;
  const p1Prior = getPriorScores(activeRoundNum, 'p1');
  const p2Prior = getPriorScores(activeRoundNum, 'p2');

  const isTournamentMode = !!matchData.tournamentId;
  const isEditMode = !!incomingState?.editMatch;
  const p1Role: PlayerRole = matchData.p1Role || 'Attacker';
  const p2Role: PlayerRole = matchData.p2Role || 'Defender';
  const p1SecondaryMode: SecondaryMode = matchData.p1SecondaryMode || 'Tactical';
  const p2SecondaryMode: SecondaryMode = matchData.p2SecondaryMode || 'Tactical';

  return (
    <div className="h-[100dvh] w-full bg-war-dark text-slate-100 flex flex-col overflow-hidden">
      {/* Compact Top Bar */}
      <header className="shrink-0 bg-war-dark/95 backdrop-blur-md border-b border-white/10 z-40">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 sm:py-0 sm:h-14 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
              Battle<span className="text-war-red">Forge</span>
            </h1>
            <span className="hidden sm:inline text-xs font-mono text-slate-400 whitespace-nowrap">
              · {isDemoMode() ? 'Demo' : 'Sheets'}
              {isTournamentMode ? ' · Tournament' : ''}
              {isEditMode ? ' · Edit' : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <EditionSwitch value={globalEdition} onChange={handleHeaderEditionChange} compact />
            {showResetConfirm ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1 min-h-[32px] rounded-md bg-war-red text-white text-xs font-semibold whitespace-nowrap"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="px-2 py-1 min-h-[32px] rounded-md bg-war-surface text-slate-300 text-xs font-medium whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="px-2 py-1 min-h-[34px] rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap"
                >
                  History
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/tournament')}
                  className="px-2 py-1 min-h-[34px] rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap"
                >
                  Brackets
                </button>
                <FullscreenButton onBlockedNotice={setFullscreenNotice} />
                <button
                  type="button"
                  aria-label="Sync & Storage Settings"
                  onClick={() => setIsSettingsOpen(true)}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(true)}
                  className="px-2 py-1 min-h-[34px] rounded-lg text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors whitespace-nowrap"
                >
                  Reset
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto overscroll-y-contain">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-4">
        {fullscreenNotice && (
          <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs flex justify-between items-center gap-3">
            <span>{fullscreenNotice}</span>
            <button
              type="button"
              onClick={() => setFullscreenNotice(null)}
              className="text-xs font-semibold text-amber-300 hover:text-white whitespace-nowrap px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        )}
        {/* Collapsed Live Match VP Charts Toggle */}
        {matchData.player1 && matchData.player2 && (
          <div>
            <button
              type="button"
              aria-expanded={showLiveCharts}
              onClick={() => setShowLiveCharts(prev => !prev)}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-war-panel border border-white/10 hover:border-white/20 flex items-center justify-between gap-3 transition-colors"
            >
              <span className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-300">
                <BarChart3 className="w-4 h-4 text-war-red shrink-0" />
                <span>Live Score Charts</span>
              </span>
              <span className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-400">
                <span className="text-white font-semibold">
                  {liveTotals.p1} – {liveTotals.p2}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-150 ${
                    showLiveCharts ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>
            {showLiveCharts && <MatchGraphs matchData={matchData} />}
          </div>
        )}

        {/* SETUP VIEW */}
        {activeTab === 'setup' && (
          <div className="space-y-4">
            <div className="bg-war-panel rounded-xl border border-white/10 p-4 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                    Match Setup
                  </h2>
                  <p className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
                    {activeRules.label} · Max {activeRules.primaryCap} Primary
                    {activeRules.roundPrimaryCap ? ` (${activeRules.roundPrimaryCap}/rnd)` : ''} /{' '}
                    {activeRules.secondaryCap} Secondary
                    {activeRules.roundSecondaryCap ? ` (${activeRules.roundSecondaryCap}/rnd)` : ''}
                    {activeRules.supportsBattleReady ? ' · +10 Battle Ready' : ''}
                  </p>
                </div>
                <EditionSwitch
                  label="Match Edition"
                  value={matchData.edition}
                  onChange={(ed: Edition) => applyMatchEdition(ed)}
                />
              </div>

              {editionSwitchNotice && (
                <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs flex justify-between items-center gap-3">
                  <span>{editionSwitchNotice}</span>
                  <button
                    type="button"
                    onClick={() => setEditionSwitchNotice(null)}
                    className="text-xs font-semibold text-amber-300 hover:text-white whitespace-nowrap px-2 py-1"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="Points Limit"
                  type="number"
                  value={matchData.points}
                  onChange={e => updateSetup('points', parseInt(e.target.value) || 0)}
                />
                {matchData.edition === '11th' ? (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-slate-400 text-xs font-medium tracking-wide">
                      Primary Missions (Force Matrix)
                    </label>
                    <div className="bg-war-surface/80 border border-white/10 rounded-lg px-3 py-2 min-h-[44px] flex flex-col justify-center text-xs">
                      {p1PrimaryMission && p2PrimaryMission ? (
                        <div className="space-y-0.5 leading-snug">
                          <div className="text-slate-200 truncate">
                            <span className="text-red-400 font-semibold">P1:</span> {p1PrimaryMission}
                          </div>
                          <div className="text-slate-200 truncate">
                            <span className="text-blue-400 font-semibold">P2:</span> {p2PrimaryMission}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500">Pick both Force Dispositions below</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <Select
                    label="Primary Mission"
                    options={missionOptions}
                    value={matchData.primaryMission}
                    onChange={e => updateSetup('primaryMission', e.target.value)}
                    placeholder="Select Mission"
                  />
                )}
                <Select
                  label="Game Mode"
                  options={[
                    { label: 'Tournament', value: 'Tournament' },
                    { label: 'Colosseum', value: 'Colosseum' }
                  ]}
                  value={matchData.gameMode}
                  onChange={e => updateSetup('gameMode', e.target.value)}
                />
              </div>

              <div className="border-t border-white/10 pt-5 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span className="text-xs font-medium text-slate-400">
                    Players &amp; {matchData.edition === '11th' ? 'Attacker / Defender Decks' : 'Sides'}
                  </span>
                  <button
                    type="button"
                    onClick={handleSwapRoles}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-white/10 bg-war-surface hover:border-war-red/60 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-war-red" />
                    Swap Attacker / Defender
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Player 1 Setup */}
                  <div className="space-y-3.5 p-4 rounded-xl bg-war-dark/60 border border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-white">Player 1</span>
                      <div className="inline-flex bg-war-panel p-0.5 rounded-lg border border-white/10">
                        {(['Attacker', 'Defender'] as PlayerRole[]).map(role => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => handleRoleSelect('p1', role)}
                            className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              p1Role === role
                                ? role === 'Attacker'
                                  ? 'bg-war-red text-white'
                                  : 'bg-blue-600 text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {role}
                          </button>
                        ))}
                      </div>
                    </div>
                    {isTournamentMode ? (
                      <div className="text-white font-semibold text-base border-b border-white/10 pb-2">
                        {matchData.player1}
                      </div>
                    ) : (
                      <Select
                        label="Player"
                        options={playerOptions}
                        value={matchData.player1}
                        onChange={e => updateSetup('player1', e.target.value)}
                        placeholder="Select Player"
                      />
                    )}
                    <Select
                      label="Faction"
                      options={armyOptions}
                      value={matchData.army1}
                      onChange={e => handleFactionChange('p1', e.target.value)}
                      placeholder="Select Faction"
                    />
                    {matchData.edition === '11th' ? (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-slate-400 text-xs font-medium tracking-wide">
                            Detachments (Multiple Allowed)
                          </label>
                          {parseDetachments(matchData.detachmentP1).length > 0 && (
                            <span className="text-[11px] font-mono tabular-nums text-slate-300">
                              {parseDetachments(matchData.detachmentP1).length} selected
                            </span>
                          )}
                        </div>
                        {!matchData.army1 ? (
                          <div className="bg-war-surface/50 border border-white/10 rounded-lg px-3 py-2.5 min-h-[44px] flex items-center text-xs text-slate-500">
                            Select a faction first
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-war-surface/60 border border-white/10 rounded-xl p-2 max-h-44 overflow-y-auto">
                            {(ARMY_DATA[matchData.army1]?.detachments || []).map(det => {
                              const selected = parseDetachments(matchData.detachmentP1).includes(det);
                              return (
                                <button
                                  key={det}
                                  type="button"
                                  onClick={() => handleToggleDetachment('p1', det)}
                                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium border transition-colors ${
                                    selected
                                      ? 'bg-war-red/20 border-war-red/70 text-white'
                                      : 'bg-war-panel border-white/10 text-slate-300 hover:text-white'
                                  }`}
                                >
                                  {det}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Select
                        label="Detachment"
                        options={getDetachments(matchData.army1)}
                        value={parseDetachments(matchData.detachmentP1)[0] || ''}
                        onChange={e => updateSetup('detachmentP1', e.target.value)}
                        placeholder="Select Detachment"
                        disabled={!matchData.army1}
                      />
                    )}
                    {matchData.edition === '11th' && (
                      <div className="space-y-1.5">
                        <Select
                          label="Force Disposition"
                          options={forceDispositionOptions}
                          value={matchData.p1ForceDisposition || ''}
                          onChange={e => handleForceDispositionChange('p1', e.target.value)}
                          placeholder="Select Force Disposition"
                        />
                        {p1PrimaryMission && (
                          <div className="text-xs text-slate-300 bg-war-panel border border-white/10 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                            <span className="text-slate-400">Primary Mission</span>
                            <span className="font-semibold text-white truncate">{p1PrimaryMission}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {activeRules.supportsBattleReady && (
                      <label className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 cursor-pointer min-h-[44px]">
                        <span className="text-xs font-medium text-slate-300">Battle Ready (+10 VP)</span>
                        <input
                          type="checkbox"
                          checked={!!matchData.p1BattleReady}
                          onChange={e => updateSetup('p1BattleReady', e.target.checked)}
                          className="accent-war-red h-4 w-4"
                        />
                      </label>
                    )}

                    <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-slate-400 text-xs font-medium tracking-wide">
                          Secondary Mode
                        </label>
                        <span className="text-[11px] text-slate-400">
                          {p1SecondaryMode === 'Fixed' ? '2 fixed cards (20 VP cap)' : 'Draw & discard from deck'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 bg-war-panel p-0.5 rounded-lg border border-white/10">
                        {(['Tactical', 'Fixed'] as SecondaryMode[]).map(mode => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => handleSecondaryModeChange('p1', mode)}
                            className={`px-3 py-1.5 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              p1SecondaryMode === mode
                                ? 'bg-war-red text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Player 2 Setup */}
                  <div className="space-y-3.5 p-4 rounded-xl bg-war-dark/60 border border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-white">Player 2</span>
                      <div className="inline-flex bg-war-panel p-0.5 rounded-lg border border-white/10">
                        {(['Attacker', 'Defender'] as PlayerRole[]).map(role => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => handleRoleSelect('p2', role)}
                            className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              p2Role === role
                                ? role === 'Attacker'
                                  ? 'bg-war-red text-white'
                                  : 'bg-blue-600 text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {role}
                          </button>
                        ))}
                      </div>
                    </div>
                    {isTournamentMode ? (
                      <div className="text-white font-semibold text-base border-b border-white/10 pb-2">
                        {matchData.player2}
                      </div>
                    ) : (
                      <Select
                        label="Player"
                        options={playerOptions}
                        value={matchData.player2}
                        onChange={e => updateSetup('player2', e.target.value)}
                        placeholder="Select Player"
                      />
                    )}
                    <Select
                      label="Faction"
                      options={armyOptions}
                      value={matchData.army2}
                      onChange={e => handleFactionChange('p2', e.target.value)}
                      placeholder="Select Faction"
                    />
                    {matchData.edition === '11th' ? (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-slate-400 text-xs font-medium tracking-wide">
                            Detachments (Multiple Allowed)
                          </label>
                          {parseDetachments(matchData.detachmentP2).length > 0 && (
                            <span className="text-[11px] font-mono tabular-nums text-slate-300">
                              {parseDetachments(matchData.detachmentP2).length} selected
                            </span>
                          )}
                        </div>
                        {!matchData.army2 ? (
                          <div className="bg-war-surface/50 border border-white/10 rounded-lg px-3 py-2.5 min-h-[44px] flex items-center text-xs text-slate-500">
                            Select a faction first
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-war-surface/60 border border-white/10 rounded-xl p-2 max-h-44 overflow-y-auto">
                            {(ARMY_DATA[matchData.army2]?.detachments || []).map(det => {
                              const selected = parseDetachments(matchData.detachmentP2).includes(det);
                              return (
                                <button
                                  key={det}
                                  type="button"
                                  onClick={() => handleToggleDetachment('p2', det)}
                                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium border transition-colors ${
                                    selected
                                      ? 'bg-blue-500/20 border-blue-500/70 text-white'
                                      : 'bg-war-panel border-white/10 text-slate-300 hover:text-white'
                                  }`}
                                >
                                  {det}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <Select
                        label="Detachment"
                        options={getDetachments(matchData.army2)}
                        value={parseDetachments(matchData.detachmentP2)[0] || ''}
                        onChange={e => updateSetup('detachmentP2', e.target.value)}
                        placeholder="Select Detachment"
                        disabled={!matchData.army2}
                      />
                    )}
                    {matchData.edition === '11th' && (
                      <div className="space-y-1.5">
                        <Select
                          label="Force Disposition"
                          options={forceDispositionOptions}
                          value={matchData.p2ForceDisposition || ''}
                          onChange={e => handleForceDispositionChange('p2', e.target.value)}
                          placeholder="Select Force Disposition"
                        />
                        {p2PrimaryMission && (
                          <div className="text-xs text-slate-300 bg-war-panel border border-white/10 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                            <span className="text-slate-400">Primary Mission</span>
                            <span className="font-semibold text-white truncate">{p2PrimaryMission}</span>
                          </div>
                        )}
                      </div>
                    )}
                    {activeRules.supportsBattleReady && (
                      <label className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 cursor-pointer min-h-[44px]">
                        <span className="text-xs font-medium text-slate-300">Battle Ready (+10 VP)</span>
                        <input
                          type="checkbox"
                          checked={!!matchData.p2BattleReady}
                          onChange={e => updateSetup('p2BattleReady', e.target.checked)}
                          className="accent-blue-500 h-4 w-4"
                        />
                      </label>
                    )}

                    <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-slate-400 text-xs font-medium tracking-wide">
                          Secondary Mode
                        </label>
                        <span className="text-[11px] text-slate-400">
                          {p2SecondaryMode === 'Fixed' ? '2 fixed cards (20 VP cap)' : 'Draw & discard from deck'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 bg-war-panel p-0.5 rounded-lg border border-white/10">
                        {(['Tactical', 'Fixed'] as SecondaryMode[]).map(mode => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => handleSecondaryModeChange('p2', mode)}
                            className={`px-3 py-1.5 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                              p2SecondaryMode === mode
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <LayoutPicker
              edition={matchData.edition}
              value={matchData.terrainLayout || ''}
              p1ForceDisposition={matchData.p1ForceDisposition}
              p2ForceDisposition={matchData.p2ForceDisposition}
              onChange={layout => updateSetup('terrainLayout', layout)}
            />

            <PhotoSlot
              label="Start of Game Photo"
              subtitle="Optional · Saved on this device and linked to this match in History"
              photo={startPhoto}
              onChange={url => handleDraftPhotoChange('start', url)}
            />

            <div className="flex justify-end">
              <Button onClick={() => setActiveTab(1)} className="w-full sm:w-auto min-h-[48px]">
                Start Round 1 &rarr;
              </Button>
            </div>
          </div>
        )}

        {/* ROUND VIEW */}
        {typeof activeTab === 'number' && (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2 px-1">
              <h2 className="font-display text-2xl font-bold tracking-wide text-white">
                Round {activeTab}
              </h2>
              <span className="text-xs font-mono text-slate-400 truncate">
                {matchData.edition} Edition{roundHeaderMissionLabel ? ` · ${roundHeaderMissionLabel}` : ''}
              </span>
            </div>

            {/* Phone-First P1 / P2 Scoreboard Switcher (< lg) */}
            <div className="grid grid-cols-2 gap-2 lg:hidden">
              {[
                {
                  id: 'p1' as const,
                  name: matchData.player1 || 'Player 1',
                  role: p1Role,
                  score: liveTotals.p1,
                  cp: getRoundCpBalance(activeTab, 'p1')
                },
                {
                  id: 'p2' as const,
                  name: matchData.player2 || 'Player 2',
                  role: p2Role,
                  score: liveTotals.p2,
                  cp: getRoundCpBalance(activeTab, 'p2')
                }
              ].map(card => {
                const isSelected = activePlayerFocus === card.id;
                const isAtk = card.role === 'Attacker';
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setActivePlayerFocus(card.id)}
                    className={`p-3 rounded-xl border text-left transition-colors min-h-[68px] ${
                      isSelected
                        ? isAtk
                          ? 'bg-war-panel border-war-red/60'
                          : 'bg-war-panel border-blue-500/60'
                        : 'bg-war-panel/40 border-white/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-white truncate">{card.name}</span>
                      <span className={`text-[10px] font-medium ${isAtk ? 'text-red-400' : 'text-blue-400'}`}>
                        {card.role}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between mt-1">
                      <span className="font-display text-2xl font-bold tabular-nums text-white leading-none">
                        {card.score} <span className="text-xs font-sans font-normal text-slate-400">VP</span>
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        CP {card.cp}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Responsive Player Panels: Single Focus on Mobile, 2 Columns on Desktop */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <div className={activePlayerFocus === 'p1' ? 'block' : 'hidden lg:block'}>
                <RoundInput
                  edition={matchData.edition}
                  playerRole={p1Role}
                  secondaryMode={p1SecondaryMode}
                  battleReady={!!matchData.p1BattleReady}
                  playerName={matchData.player1}
                  playerData={matchData.rounds[activeTab - 1].p1}
                  armyData={ARMY_DATA[matchData.army1]}
                  detachmentName={matchData.detachmentP1}
                  roundNumber={activeTab}
                  primaryMission={p1PrimaryMission}
                  forceDisposition={matchData.p1ForceDisposition}
                  opponentDisposition={matchData.p2ForceDisposition}
                  onChange={d => updateRound(activeTab - 1, 'p1', d)}
                  primaryEndOfBattle={matchData.p1PrimaryEndOfBattle || 0}
                  primaryEobSelections={matchData.p1PrimaryEobSelections}
                  onPrimaryEndOfBattleChange={(val, selections) =>
                    setMatchData(prev => ({
                      ...prev,
                      p1PrimaryEndOfBattle: val,
                      ...(selections !== undefined ? { p1PrimaryEobSelections: selections } : {})
                    }))
                  }
                  startingCp={getStartCpForRound(activeTab, 'p1')}
                  priorPrimary={p1Prior.primary}
                  priorSecondary={p1Prior.secondary}
                  scoredSecondaries={p1Prior.scoredSecondaries}
                />
              </div>

              <div className={activePlayerFocus === 'p2' ? 'block' : 'hidden lg:block'}>
                <RoundInput
                  isPlayer2
                  edition={matchData.edition}
                  playerRole={p2Role}
                  secondaryMode={p2SecondaryMode}
                  battleReady={!!matchData.p2BattleReady}
                  playerName={matchData.player2}
                  playerData={matchData.rounds[activeTab - 1].p2}
                  armyData={ARMY_DATA[matchData.army2]}
                  detachmentName={matchData.detachmentP2}
                  roundNumber={activeTab}
                  primaryMission={p2PrimaryMission}
                  forceDisposition={matchData.p2ForceDisposition}
                  opponentDisposition={matchData.p1ForceDisposition}
                  onChange={d => updateRound(activeTab - 1, 'p2', d)}
                  primaryEndOfBattle={matchData.p2PrimaryEndOfBattle || 0}
                  primaryEobSelections={matchData.p2PrimaryEobSelections}
                  onPrimaryEndOfBattleChange={(val, selections) =>
                    setMatchData(prev => ({
                      ...prev,
                      p2PrimaryEndOfBattle: val,
                      ...(selections !== undefined ? { p2PrimaryEobSelections: selections } : {})
                    }))
                  }
                  startingCp={getStartCpForRound(activeTab, 'p2')}
                  priorPrimary={p2Prior.primary}
                  priorSecondary={p2Prior.secondary}
                  scoredSecondaries={p2Prior.scoredSecondaries}
                />
              </div>
            </div>

            {activeTab === 5 && (
              <PhotoSlot
                label="End of Game Photo"
                subtitle="Optional · Saved on this device and linked to this match in History"
                photo={endPhoto}
                onChange={url => handleDraftPhotoChange('end', url)}
              />
            )}

            <div className="pt-2">
              {activeTab === 5 ? (
                <Button
                  onClick={handleSubmit}
                  className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Submitting Match...' : 'Finish & Save Match'}
                </Button>
              ) : (
                <Button
                  onClick={() => setActiveTab((activeTab + 1) as any)}
                  className="w-full min-h-[48px]"
                >
                  Next Round &rarr;
                </Button>
              )}
            </div>
          </div>
        )}
        </div>
      </main>

      {/* Compact Fixed Bottom Round Nav */}
      <nav className="shrink-0 h-14 bg-war-panel/95 backdrop-blur-md border-t border-white/10 z-40 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto h-full flex items-stretch">
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className={`flex-1 flex items-center justify-center text-xs font-semibold transition-colors border-t-2 ${
              activeTab === 'setup'
                ? 'text-white border-war-red bg-white/5'
                : 'text-slate-400 border-transparent hover:text-slate-200'
            }`}
          >
            Setup
          </button>
          {[1, 2, 3, 4, 5].map(r => (
            <button
              key={r}
              type="button"
              onClick={() => setActiveTab(r as any)}
              className={`flex-1 flex items-center justify-center font-mono tabular-nums text-xs font-semibold transition-colors border-t-2 ${
                activeTab === r
                  ? 'text-white border-war-red bg-white/5'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              R{r}
            </button>
          ))}
        </div>
      </nav>

      <SheetSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSettingsChanged={() => setReRenderTrigger(prev => prev + 1)}
      />
    </div>
  );
};
