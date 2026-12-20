import { MatchState, HistoricalMatch, Tournament, HistoricalRoundData, Edition, PlayerRole, ForceDisposition, SecondaryMode } from '../types';
import {
  GOOGLE_SCRIPT_URL,
  getEditionRules,
  capRoundPrimary,
  capRoundSecondary,
  getTotalPrimaryScore,
  getPlayerRoundSecondaryRaw,
  FORCE_DISPOSITIONS,
  getPrimaryMissionForDisposition
} from '../constants';

const LEGACY_DEFAULT_SCRIPT_URLS = [
  'https://script.google.com/macros/s/AKfycbwM86L--KGE0u-Yn1a_7AGWWqz_S_z_otPsKadZVl7W5rCK306Isv7xFaOuktJI-58/exec',
  'https://script.google.com/macros/s/AKfycbyoPUgiARIII7Ee7YvNW0dQeJn77VqAJQ9-2aHOBQNK_h8ge1IidUCIeZnpPGvmEfJp/exec',
];
const SCRIPT_URL_MIGRATION_REV = '2026-12-16-11th-tab';

// Get the current configured Script URL or fallback to default
export const getGoogleScriptURL = (): string => {
  const url = localStorage.getItem('battleforge_google_script_url');
  if (url === null) {
    // On first load, we don't force a default to support "Demo Mode first",
    // but the user can easily paste one. We can return an empty string to mean Demo Mode,
    // or let's use the DEFAULT_URL as a fallback if they want to.
    // The instructions said "default to a demo version if they have not created there own sheet with the url".
    // So we default to returning empty (Demo Mode) unless they explicitly set one,
    // but we can offer the default one as a template!
    return '';
  }
  const trimmed = url.trim();
  const migratedRev = localStorage.getItem('battleforge_script_url_rev');
  if (
    trimmed &&
    (LEGACY_DEFAULT_SCRIPT_URLS.includes(trimmed) || migratedRev !== SCRIPT_URL_MIGRATION_REV)
  ) {
    localStorage.setItem('battleforge_google_script_url', GOOGLE_SCRIPT_URL);
    localStorage.setItem('battleforge_script_url_rev', SCRIPT_URL_MIGRATION_REV);
    return GOOGLE_SCRIPT_URL;
  }
  return trimmed;
};

export const setGoogleScriptURL = (url: string) => {
  localStorage.setItem('battleforge_google_script_url', url.trim());
  localStorage.setItem('battleforge_script_url_rev', SCRIPT_URL_MIGRATION_REV);
};

export const isDemoMode = (): boolean => {
  const url = getGoogleScriptURL();
  if (!url) return true;
  return localStorage.getItem('battleforge_use_demo_mode') === 'true';
};

export const setDemoMode = (demo: boolean) => {
  localStorage.setItem('battleforge_use_demo_mode', demo ? 'true' : 'false');
};

// Check if network is online
export const isOnline = (): boolean => {
  return navigator.onLine;
};

// --- Helper: Pack MatchState to flatData for Google Apps Script ---
const resolveMatchPrimaryLabels = (matchState: MatchState) => {
  const edition: Edition = matchState.edition || '10th';
  if (edition === '11th' && matchState.p1ForceDisposition && matchState.p2ForceDisposition) {
    const p1PrimaryMission = getPrimaryMissionForDisposition(
      matchState.p1ForceDisposition,
      matchState.p2ForceDisposition
    );
    const p2PrimaryMission = getPrimaryMissionForDisposition(
      matchState.p2ForceDisposition,
      matchState.p1ForceDisposition
    );
    const combinedMission =
      p1PrimaryMission === p2PrimaryMission
        ? p1PrimaryMission
        : `${p1PrimaryMission} / ${p2PrimaryMission}`;
    return { p1PrimaryMission, p2PrimaryMission, combinedMission };
  }
  return {
    p1PrimaryMission: matchState.primaryMission || '',
    p2PrimaryMission: matchState.primaryMission || '',
    combinedMission: matchState.primaryMission || ''
  };
};

const transformMatchToFlatData = (matchState: MatchState) => {
  const { combinedMission } = resolveMatchPrimaryLabels(matchState);
  const tags = [];
  if (matchState.tournamentId) {
    tags.push(`TID:${matchState.tournamentId}`);
    tags.push(`MID:${matchState.bracketMatchId || '0'}`);
    if (matchState.roundIndex !== undefined) tags.push(`RID:${matchState.roundIndex}`);
    if (matchState.bracketType) tags.push(`BT:${matchState.bracketType}`);
  }
  tags.push(`GM:${matchState.gameMode}`);
  tags.push(`ED:${matchState.edition || '10th'}`);
  if (matchState.p1Role) tags.push(`P1R:${matchState.p1Role}`);
  if (matchState.p2Role) tags.push(`P2R:${matchState.p2Role}`);
  if (matchState.p1ForceDisposition) tags.push(`P1FD:${matchState.p1ForceDisposition}`);
  if (matchState.p2ForceDisposition) tags.push(`P2FD:${matchState.p2ForceDisposition}`);
  if (matchState.p1BattleReady) tags.push(`BR1:1`);
  if (matchState.p2BattleReady) tags.push(`BR2:1`);
  if (matchState.p1SecondaryMode) tags.push(`P1SM:${matchState.p1SecondaryMode}`);
  if (matchState.p2SecondaryMode) tags.push(`P2SM:${matchState.p2SecondaryMode}`);
  if (matchState.terrainLayout) tags.push(`LYT:${matchState.terrainLayout}`);
  const missionField = `${combinedMission} [${tags.join('|')}]`.trim();

  const flatData: any = {
    points: matchState.points,
    player1: matchState.player1,
    player2: matchState.player2,
    army1: matchState.army1,
    army2: matchState.army2,
    detachmentP1: matchState.detachmentP1,
    detachmentP2: matchState.detachmentP2,
    primaryMission: missionField,
    missionLabel: combinedMission,
    gameMode: matchState.gameMode,
    edition: matchState.edition || '10th',
    p1Role: matchState.p1Role || 'Attacker',
    p2Role: matchState.p2Role || 'Defender',
    p1ForceDisposition: matchState.p1ForceDisposition || '',
    p2ForceDisposition: matchState.p2ForceDisposition || '',
    p1BattleReady: !!matchState.p1BattleReady,
    p2BattleReady: !!matchState.p2BattleReady,
    p1SecondaryMode: matchState.p1SecondaryMode || 'Tactical',
    p2SecondaryMode: matchState.p2SecondaryMode || 'Tactical',
    p1PrimaryEndOfBattle: Number(matchState.p1PrimaryEndOfBattle) || 0,
    p2PrimaryEndOfBattle: Number(matchState.p2PrimaryEndOfBattle) || 0,
    ...(matchState.photoKey ? { photoKey: matchState.photoKey } : {}),
    ...(matchState.terrainLayout ? { terrainLayout: matchState.terrainLayout } : {}),
    tournamentId: matchState.tournamentId,
    bracketMatchId: matchState.bracketMatchId,
    roundIndex: matchState.roundIndex,
    bracketType: matchState.bracketType,
  };

  matchState.rounds.forEach((round, index) => {
    const i = index + 1; // 1-based index for GAS
    const p1Carried = (round.p1.carriedSecondaries || []).map(c => ({
      name: c.name,
      pts: Number(c.pts) || 0,
      discarded: !!c.discarded,
      fromRound: Number(c.fromRound) || i
    }));
    const p2Carried = (round.p2.carriedSecondaries || []).map(c => ({
      name: c.name,
      pts: Number(c.pts) || 0,
      discarded: !!c.discarded,
      fromRound: Number(c.fromRound) || i
    }));
    
    // Player 1
    flatData[`p1_primary_${i}`] = round.p1.primary;
    flatData[`p1_secondary1_name_${i}`] = round.p1.secondary1_name;
    flatData[`p1_secondary1_pts_${i}`] = round.p1.secondary1_pts;
    flatData[`p1_secondary1_discarded_${i}`] = round.p1.secondary1_discarded;
    flatData[`p1_secondary2_name_${i}`] = round.p1.secondary2_name;
    flatData[`p1_secondary2_pts_${i}`] = round.p1.secondary2_pts;
    flatData[`p1_secondary2_discarded_${i}`] = round.p1.secondary2_discarded;
    flatData[`p1_secondary3_name_${i}`] = round.p1.secondary3_name;
    flatData[`p1_secondary3_pts_${i}`] = round.p1.secondary3_pts;
    flatData[`p1_carried_secondaries_${i}`] = p1Carried;
    flatData[`p1_secondary_${i}`] = getPlayerRoundSecondaryRaw(round.p1);
    flatData[`p1_challenger_${i}`] = round.p1.challenger;
    
    const p1CpFromTurn = (round.p1.cpEarnedTurn1 ? 1 : 0) + (round.p1.cpEarnedTurn2 ? 1 : 0);
    const p1CpFromGained = (round.p1.cpGainedTurn1 ? 1 : 0) + (round.p1.cpGainedTurn2 ? 1 : 0);
    const p1CpFromArmy = round.p1.cpEarnedArmy.reduce((sum, val) => sum + parseFloat(val || '0'), 0);
    flatData[`p1_cp_earned_${i}`] = p1CpFromTurn + p1CpFromGained + p1CpFromArmy;
    flatData[`p1_cp_used_${i}`] = round.p1.cpUsed;
    flatData[`p1_stratagems_${i}`] = round.p1.stratagems; 
    flatData[`p1_cp_army_${i}`] = round.p1.cpEarnedArmy; 

    // Player 2
    flatData[`p2_primary_${i}`] = round.p2.primary;
    flatData[`p2_secondary1_name_${i}`] = round.p2.secondary1_name;
    flatData[`p2_secondary1_pts_${i}`] = round.p2.secondary1_pts;
    flatData[`p2_secondary1_discarded_${i}`] = round.p2.secondary1_discarded;
    flatData[`p2_secondary2_name_${i}`] = round.p2.secondary2_name;
    flatData[`p2_secondary2_pts_${i}`] = round.p2.secondary2_pts;
    flatData[`p2_secondary2_discarded_${i}`] = round.p2.secondary2_discarded;
    flatData[`p2_secondary3_name_${i}`] = round.p2.secondary3_name;
    flatData[`p2_secondary3_pts_${i}`] = round.p2.secondary3_pts;
    flatData[`p2_carried_secondaries_${i}`] = p2Carried;
    flatData[`p2_secondary_${i}`] = getPlayerRoundSecondaryRaw(round.p2);
    flatData[`p2_challenger_${i}`] = round.p2.challenger;

    const p2CpFromTurn = (round.p2.cpEarnedTurn1 ? 1 : 0) + (round.p2.cpEarnedTurn2 ? 1 : 0);
    const p2CpFromGained = (round.p2.cpGainedTurn1 ? 1 : 0) + (round.p2.cpGainedTurn2 ? 1 : 0);
    const p2CpFromArmy = round.p2.cpEarnedArmy.reduce((sum, val) => sum + parseFloat(val || '0'), 0);
    flatData[`p2_cp_earned_${i}`] = p2CpFromTurn + p2CpFromGained + p2CpFromArmy;
    flatData[`p2_cp_used_${i}`] = round.p2.cpUsed;
    flatData[`p2_stratagems_${i}`] = round.p2.stratagems;
    flatData[`p2_cp_army_${i}`] = round.p2.cpEarnedArmy;
  });

  return flatData;
};

// --- Generate Local Historical Match Record ---
const makeHistoricalMatch = (matchState: MatchState): HistoricalMatch => {
  const edition: Edition = matchState.edition || '10th';
  const rules = getEditionRules(edition);
  let p1Sec = 0, p1Chal = 0;
  let p2Sec = 0, p2Chal = 0;

  const rawRounds: HistoricalRoundData[] = matchState.rounds.map(r => {
    const p1RawRoundSec = getPlayerRoundSecondaryRaw(r.p1);
    const p2RawRoundSec = getPlayerRoundSecondaryRaw(r.p2);
    const p1RoundPrim = capRoundPrimary(r.p1.primary, edition);
    const p2RoundPrim = capRoundPrimary(r.p2.primary, edition);
    const p1RoundSec = capRoundSecondary(p1RawRoundSec, edition);
    const p2RoundSec = capRoundSecondary(p2RawRoundSec, edition);

    p1Sec += p1RoundSec;
    p1Chal += r.p1.challenger;

    p2Sec += p2RoundSec;
    p2Chal += r.p2.challenger;

    const p1CpFromTurn = (r.p1.cpEarnedTurn1 ? 1 : 0) + (r.p1.cpEarnedTurn2 ? 1 : 0);
    const p1CpFromGained = (r.p1.cpGainedTurn1 ? 1 : 0) + (r.p1.cpGainedTurn2 ? 1 : 0);
    const p1CpFromArmy = r.p1.cpEarnedArmy.reduce((sum, val) => sum + parseFloat(val || '0'), 0);

    const p2CpFromTurn = (r.p2.cpEarnedTurn1 ? 1 : 0) + (r.p2.cpEarnedTurn2 ? 1 : 0);
    const p2CpFromGained = (r.p2.cpGainedTurn1 ? 1 : 0) + (r.p2.cpGainedTurn2 ? 1 : 0);
    const p2CpFromArmy = r.p2.cpEarnedArmy.reduce((sum, val) => sum + parseFloat(val || '0'), 0);

    return {
      round: r.roundNumber,
      p1: {
        primary: p1RoundPrim,
        secondary1Name: r.p1.secondary1_name,
        secondary1Pts: r.p1.secondary1_pts,
        secondary1Discarded: r.p1.secondary1_discarded,
        secondary2Name: r.p1.secondary2_name,
        secondary2Pts: r.p1.secondary2_pts,
        secondary2Discarded: r.p1.secondary2_discarded,
        secondary3Name: r.p1.secondary3_name,
        secondary3Pts: r.p1.secondary3_pts,
        carriedSecondaries: r.p1.carriedSecondaries,
        secondary: p1RoundSec,
        challenger: r.p1.challenger,
        cpEarned: p1CpFromTurn + p1CpFromGained + p1CpFromArmy,
        cpUsed: r.p1.cpUsed
      },
      p2: {
        primary: p2RoundPrim,
        secondary1Name: r.p2.secondary1_name,
        secondary1Pts: r.p2.secondary1_pts,
        secondary1Discarded: r.p2.secondary1_discarded,
        secondary2Name: r.p2.secondary2_name,
        secondary2Pts: r.p2.secondary2_pts,
        secondary2Discarded: r.p2.secondary2_discarded,
        secondary3Name: r.p2.secondary3_name,
        secondary3Pts: r.p2.secondary3_pts,
        carriedSecondaries: r.p2.carriedSecondaries,
        secondary: p2RoundSec,
        challenger: r.p2.challenger,
        cpEarned: p2CpFromTurn + p2CpFromGained + p2CpFromArmy,
        cpUsed: r.p2.cpUsed
      }
    };
  });

  const p1PrimaryEndOfBattle =
    edition === '11th' ? Math.max(0, Number(matchState.p1PrimaryEndOfBattle) || 0) : 0;
  const p2PrimaryEndOfBattle =
    edition === '11th' ? Math.max(0, Number(matchState.p2PrimaryEndOfBattle) || 0) : 0;
  const p1BattleReadyPts = rules.supportsBattleReady && matchState.p1BattleReady ? 10 : 0;
  const p2BattleReadyPts = rules.supportsBattleReady && matchState.p2BattleReady ? 10 : 0;

  const p1Score =
    getTotalPrimaryScore(
      matchState.rounds.map(r => r.p1.primary),
      edition,
      p1PrimaryEndOfBattle
    ) +
    Math.min(rules.secondaryCap, p1Sec) +
    p1Chal +
    p1BattleReadyPts;
  const p2Score =
    getTotalPrimaryScore(
      matchState.rounds.map(r => r.p2.primary),
      edition,
      p2PrimaryEndOfBattle
    ) +
    Math.min(rules.secondaryCap, p2Sec) +
    p2Chal +
    p2BattleReadyPts;

  const { p1PrimaryMission, p2PrimaryMission, combinedMission } = resolveMatchPrimaryLabels(matchState);

  return {
    id: 'local-' + Date.now(),
    date: new Date().toLocaleDateString('en-CA'), // YYYY-MM-DD local format
    edition,
    points: matchState.points,
    player1: matchState.player1,
    army1: matchState.army1,
    detachment1: matchState.detachmentP1 || '',
    p1ForceDisposition: matchState.p1ForceDisposition,
    p1PrimaryMission,
    p1Role: matchState.p1Role || 'Attacker',
    p1BattleReady: !!matchState.p1BattleReady,
    player2: matchState.player2,
    army2: matchState.army2,
    detachment2: matchState.detachmentP2 || '',
    p2ForceDisposition: matchState.p2ForceDisposition,
    p2PrimaryMission,
    p2Role: matchState.p2Role || 'Defender',
    p2BattleReady: !!matchState.p2BattleReady,
    p1SecondaryMode: matchState.p1SecondaryMode || 'Tactical',
    p2SecondaryMode: matchState.p2SecondaryMode || 'Tactical',
    p1PrimaryEndOfBattle,
    p2PrimaryEndOfBattle,
    ...(matchState.photoKey ? { photoKey: matchState.photoKey } : {}),
    ...(matchState.terrainLayout ? { terrainLayout: matchState.terrainLayout } : {}),
    mission: combinedMission,
    p1Score,
    p2Score,
    gameMode: matchState.gameMode,
    rawRounds,
    tournamentId: matchState.tournamentId,
    bracketMatchId: matchState.bracketMatchId,
    roundIndex: matchState.roundIndex,
    bracketType: matchState.bracketType
  };
};

// Save a local match to the device storage
export const saveLocalHistoricalMatch = (match: HistoricalMatch): void => {
  const localHistoryStr = localStorage.getItem('battleforge_local_history');
  const localHistory: HistoricalMatch[] = localHistoryStr ? JSON.parse(localHistoryStr) : [];
  
  // Prevent duplicate id
  const filtered = localHistory.filter(m => m.id !== match.id);
  filtered.push(match);
  localStorage.setItem('battleforge_local_history', JSON.stringify(filtered));
};

// Queue a match for online synchronization
export const queueMatchForSync = (matchState: MatchState): void => {
  const queueStr = localStorage.getItem('battleforge_sync_queue');
  const queue: MatchState[] = queueStr ? JSON.parse(queueStr) : [];
  queue.push(matchState);
  localStorage.setItem('battleforge_sync_queue', JSON.stringify(queue));
};

// Submit Match Data (supports offline queueing + demo mode)
export const submitMatchData = async (matchState: MatchState): Promise<boolean> => {
  const localMatchRecord = makeHistoricalMatch(matchState);
  
  // 1. In Demo style, only save locally
  if (isDemoMode()) {
    saveLocalHistoricalMatch(localMatchRecord);
    return true;
  }

  // 2. Custom Sheet Integration
  const url = getGoogleScriptURL();
  const flatData = transformMatchToFlatData(matchState);

  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors', 
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(flatData)
    });
    
    // Save locally as cached record too so it shows up in Match History logs
    saveLocalHistoricalMatch({ ...localMatchRecord, id: 'sheet-' + Date.now() });
    return true;
  } catch (error) {
    console.warn("Transmission failed. Saving match locally and adding to sync queue...", error);
    
    // Flag this item as "pending sync" in local match history view
    const pendingMatch: HistoricalMatch = {
      ...localMatchRecord,
      id: 'local-pending-' + Date.now(),
    };
    // Let's store this local state
    (pendingMatch as any).pendingSync = true;
    saveLocalHistoricalMatch(pendingMatch);
    
    // Queue it up for real sync later
    queueMatchForSync(matchState);
    throw new Error("offline");
  }
};

// --- History Fetching (supports offline history cache + local logs) ---
export const getMatchHistory = async (): Promise<HistoricalMatch[] | null> => {
  // If Demo Mode, read purely from local matches
  if (isDemoMode()) {
    const localHistoryStr = localStorage.getItem('battleforge_local_history');
    return localHistoryStr ? JSON.parse(localHistoryStr) : [];
  }

  const url = getGoogleScriptURL();
  try {
    const response = await fetch(`${url}?action=getHistory&t=${Date.now()}`, {
      method: 'GET',
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    if (!Array.isArray(data)) return [];

    // Parse incoming data
    const parsedMatches: HistoricalMatch[] = data.map((m: any, index: number) => {
      const parsedRoundIdx =
        m.roundIndex !== undefined && m.roundIndex !== null && m.roundIndex !== ''
          ? Number(m.roundIndex)
          : undefined;
      let tournamentId = m.tournamentId ? String(m.tournamentId) : undefined;
      let bracketMatchId = m.bracketMatchId ? String(m.bracketMatchId) : undefined;
      let roundIndex = Number.isFinite(parsedRoundIdx) ? parsedRoundIdx : undefined;
      let bracketType = m.bracketType || undefined;
      let gameMode: any = m.gameMode || 'Tournament';
      let edition: Edition = m.edition === '11th' ? '11th' : '10th';
      let p1Role: PlayerRole | undefined =
        m.p1Role === 'Attacker' || m.p1Role === 'Defender' ? m.p1Role : undefined;
      let p2Role: PlayerRole | undefined =
        m.p2Role === 'Attacker' || m.p2Role === 'Defender' ? m.p2Role : undefined;
      let p1ForceDisposition: ForceDisposition | undefined = FORCE_DISPOSITIONS.includes(m.p1ForceDisposition)
        ? m.p1ForceDisposition
        : undefined;
      let p2ForceDisposition: ForceDisposition | undefined = FORCE_DISPOSITIONS.includes(m.p2ForceDisposition)
        ? m.p2ForceDisposition
        : undefined;
      let p1BattleReady =
        m.p1BattleReady === true ||
        String(m.p1BattleReady ?? '').trim().toUpperCase() === 'YES' ||
        String(m.p1BattleReady ?? '').trim().toUpperCase() === 'TRUE';
      let p2BattleReady =
        m.p2BattleReady === true ||
        String(m.p2BattleReady ?? '').trim().toUpperCase() === 'YES' ||
        String(m.p2BattleReady ?? '').trim().toUpperCase() === 'TRUE';
      let p1SecondaryMode: SecondaryMode = m.p1SecondaryMode === 'Fixed' ? 'Fixed' : 'Tactical';
      let p2SecondaryMode: SecondaryMode = m.p2SecondaryMode === 'Fixed' ? 'Fixed' : 'Tactical';
      let terrainLayout: string | undefined = m.terrainLayout ? String(m.terrainLayout).trim() : undefined;
      let cleanMission = String(m.mission ?? '');

      const metaMatch = cleanMission.match(/\[(.*?)\]/);
      if (metaMatch) {
        const tagContent = metaMatch[1];
        const parts = tagContent.split('|');
        parts.forEach((part: string) => {
          if (part.startsWith('TID:')) tournamentId = part.replace('TID:', '');
          if (part.startsWith('MID:')) bracketMatchId = part.replace('MID:', '');
          if (part.startsWith('RID:')) roundIndex = parseInt(part.replace('RID:', ''));
          if (part.startsWith('BT:')) bracketType = part.replace('BT:', '') as any;
          if (part.startsWith('GM:')) gameMode = part.replace('GM:', '');
          if (part.startsWith('ED:')) {
            const edVal = part.replace('ED:', '');
            if (edVal === '10th' || edVal === '11th') edition = edVal;
          }
          if (part.startsWith('P1R:')) {
            const roleVal = part.replace('P1R:', '');
            if (roleVal === 'Attacker' || roleVal === 'Defender') p1Role = roleVal;
          }
          if (part.startsWith('P2R:')) {
            const roleVal = part.replace('P2R:', '');
            if (roleVal === 'Attacker' || roleVal === 'Defender') p2Role = roleVal;
          }
          if (part.startsWith('P1FD:')) {
            const fdVal = part.replace('P1FD:', '') as ForceDisposition;
            if (FORCE_DISPOSITIONS.includes(fdVal)) p1ForceDisposition = fdVal;
          }
          if (part.startsWith('P2FD:')) {
            const fdVal = part.replace('P2FD:', '') as ForceDisposition;
            if (FORCE_DISPOSITIONS.includes(fdVal)) p2ForceDisposition = fdVal;
          }
          if (part === 'BR1:1') p1BattleReady = true;
          if (part === 'BR2:1') p2BattleReady = true;
          if (part === 'P1SM:Fixed' || part === 'P1SM:Tactical') p1SecondaryMode = part.replace('P1SM:', '') as SecondaryMode;
          if (part === 'P2SM:Fixed' || part === 'P2SM:Tactical') p2SecondaryMode = part.replace('P2SM:', '') as SecondaryMode;
          if (part.startsWith('LYT:')) terrainLayout = part.replace('LYT:', '').trim() || undefined;
        });
        cleanMission = cleanMission.replace(/\[.*?\]/g, '').trim();
      }

      let p1PrimaryMission: string | undefined = undefined;
      let p2PrimaryMission: string | undefined = undefined;
      if (edition === '11th' && p1ForceDisposition && p2ForceDisposition) {
        p1PrimaryMission = getPrimaryMissionForDisposition(p1ForceDisposition, p2ForceDisposition);
        p2PrimaryMission = getPrimaryMissionForDisposition(p2ForceDisposition, p1ForceDisposition);
        if (!cleanMission) {
          cleanMission =
            p1PrimaryMission === p2PrimaryMission
              ? p1PrimaryMission
              : `${p1PrimaryMission} / ${p2PrimaryMission}`;
        }
      }

      const cleanSecondaryName = (val: any): string => {
        const s = String(val ?? '').trim();
        if (!s) return '';
        const upper = s.toUpperCase();
        if (upper === 'YES' || upper === 'NO' || upper === 'TRUE' || upper === 'FALSE') return '';
        return s;
      };

      const normalizeCarried = (rawList: any, fallbackRound: number) => {
        if (!Array.isArray(rawList)) return [];
        return rawList
          .map((c: any) => ({
            name: cleanSecondaryName(c?.name),
            pts: Number(c?.pts) || 0,
            discarded: !!c?.discarded,
            fromRound: Number(c?.fromRound) || fallbackRound
          }))
          .filter((c: any) => c.name);
      };

      const normalizedRawRounds: HistoricalRoundData[] | undefined = Array.isArray(m.rawRounds)
        ? m.rawRounds.map((r: any, rIdx: number) => {
            const roundNum = Number(r?.round) || rIdx + 1;
            const normalizePlayerRound = (pRaw: any) => {
              const carriedSecondaries = normalizeCarried(pRaw?.carriedSecondaries, roundNum);
              const carriedPts = carriedSecondaries.reduce((sum: number, c: any) => sum + (Number(c.pts) || 0), 0);
              const s1Pts = Number(pRaw?.secondary1Pts) || 0;
              const s2Pts = Number(pRaw?.secondary2Pts) || 0;
              const s3Pts = Number(pRaw?.secondary3Pts) || 0;
              const explicitSec = Number(pRaw?.secondary) || 0;
              return {
                primary: Number(pRaw?.primary) || 0,
                secondary1Name: cleanSecondaryName(pRaw?.secondary1Name),
                secondary1Pts: s1Pts,
                secondary1Discarded: !!pRaw?.secondary1Discarded,
                secondary2Name: cleanSecondaryName(pRaw?.secondary2Name),
                secondary2Pts: s2Pts,
                secondary2Discarded: !!pRaw?.secondary2Discarded,
                secondary3Name: cleanSecondaryName(pRaw?.secondary3Name),
                secondary3Pts: s3Pts,
                carriedSecondaries,
                secondary: Math.max(explicitSec, carriedPts + s1Pts + s2Pts + s3Pts),
                challenger: Number(pRaw?.challenger) || 0,
                cpEarned: Number(pRaw?.cpEarned) || 0,
                cpUsed: Number(pRaw?.cpUsed) || 0
              };
            };
            return {
              round: roundNum,
              p1: normalizePlayerRound(r?.p1),
              p2: normalizePlayerRound(r?.p2)
            };
          })
        : undefined;

      const rules = getEditionRules(edition);
      const parseSafeScore = (val: any) => {
        if (val === null || val === undefined || val === '') return 0;
        const n = Number(val);
        return Number.isFinite(n) ? n : 0;
      };
      const p1PrimaryEndOfBattle =
        edition === '11th' ? Math.max(0, Number(m.p1PrimaryEndOfBattle) || 0) : 0;
      const p2PrimaryEndOfBattle =
        edition === '11th' ? Math.max(0, Number(m.p2PrimaryEndOfBattle) || 0) : 0;
      let resolvedP1Score = parseSafeScore(m.p1Score);
      let resolvedP2Score = parseSafeScore(m.p2Score);
      if (normalizedRawRounds && normalizedRawRounds.length > 0) {
        const calcTotal = (pKey: 'p1' | 'p2', br: boolean, eob: number) => {
          const prim = getTotalPrimaryScore(
            normalizedRawRounds.map(rr => rr[pKey].primary),
            edition,
            eob
          );
          const sec = normalizedRawRounds.reduce(
            (sum, rr) => sum + capRoundSecondary(rr[pKey].secondary, edition),
            0
          );
          const chal = normalizedRawRounds.reduce((sum, rr) => sum + rr[pKey].challenger, 0);
          const brPts = rules.supportsBattleReady && br ? 10 : 0;
          return prim + Math.min(rules.secondaryCap, sec) + chal + brPts;
        };
        resolvedP1Score = calcTotal('p1', p1BattleReady, p1PrimaryEndOfBattle);
        resolvedP2Score = calcTotal('p2', p2BattleReady, p2PrimaryEndOfBattle);
      }

      return {
        ...m,
        id: m.id || `sheet-match-${index}`,
        edition,
        p1Role,
        p2Role,
        p1ForceDisposition,
        p2ForceDisposition,
        p1PrimaryMission,
        p2PrimaryMission,
        p1BattleReady,
        p2BattleReady,
        p1SecondaryMode,
        p2SecondaryMode,
        p1PrimaryEndOfBattle,
        p2PrimaryEndOfBattle,
        ...(m.photoKey ? { photoKey: String(m.photoKey) } : {}),
        ...(terrainLayout ? { terrainLayout } : {}),
        p1Score: resolvedP1Score,
        p2Score: resolvedP2Score,
        rawRounds: normalizedRawRounds,
        mission: cleanMission,
        tournamentId,
        bracketMatchId,
        roundIndex,
        bracketType,
        gameMode
      };
    });

    // Save fetched to offline history cache
    localStorage.setItem('battleforge_history_cache', JSON.stringify(parsedMatches));

    // Merge with any local offline matches that are pending sync
    const localHistoryStr = localStorage.getItem('battleforge_local_history');
    const localHistory: HistoricalMatch[] = localHistoryStr ? JSON.parse(localHistoryStr) : [];
    const pendingMatches = localHistory.filter(m => (m as any).pendingSync || String(m.id).startsWith('local-pending'));
    
    return [...parsedMatches, ...pendingMatches];
  } catch (error) {
    console.warn("Unable to fetch online history. Reading from offline cache...", error);
    
    const cacheStr = localStorage.getItem('battleforge_history_cache');
    const cached: HistoricalMatch[] = cacheStr ? JSON.parse(cacheStr) : [];
    
    const localHistoryStr = localStorage.getItem('battleforge_local_history');
    const localHistory: HistoricalMatch[] = localHistoryStr ? JSON.parse(localHistoryStr) : [];
    const pendingMatches = localHistory.filter(m => (m as any).pendingSync || String(m.id).startsWith('local-'));

    // Filter out potential duplicates
    const cachedIds = new Set(cached.map(c => String(c.id)));
    const uniquePending = pendingMatches.filter(p => !cachedIds.has(String(p.id)));

    return [...cached, ...uniquePending];
  }
};

// --- Tournament Persistence (supports offline tournaments cache + local tournaments) ---

export const getTournaments = async (): Promise<any[] | null> => {
  if (isDemoMode()) {
    const localTourneysStr = localStorage.getItem('battleforge_local_tournaments');
    const localTourneys = localTourneysStr ? JSON.parse(localTourneysStr) : [];
    return localTourneys.map((t: any) => ({
      id: t.id,
      data: t // Or wrapped
    }));
  }

  const url = getGoogleScriptURL();
  try {
    const response = await fetch(`${url}?action=getTournaments&t=${Date.now()}`, {
      method: 'GET',
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const data = await response.json();
    const fetchedTourneys = Array.isArray(data) ? data : [];
    
    // Cache tournaments locally
    localStorage.setItem('battleforge_tournaments_cache', JSON.stringify(fetchedTourneys));
    return fetchedTourneys;
  } catch (error) {
    console.warn("Unable to fetch online tournaments. Reading from offline cache...", error);
    
    const cacheStr = localStorage.getItem('battleforge_tournaments_cache');
    if (cacheStr) {
      return JSON.parse(cacheStr);
    }
    
    // Fallback to local tournaments
    const localTourneysStr = localStorage.getItem('battleforge_local_tournaments');
    const localTourneys = localTourneysStr ? JSON.parse(localTourneysStr) : [];
    return localTourneys.map((t: any) => ({
      id: t.id,
      data: t
    }));
  }
};

// Save a tournament locally
export const saveLocalTournament = (tournament: Tournament): void => {
  const localTourneysStr = localStorage.getItem('battleforge_local_tournaments');
  const localTourneys: Tournament[] = localTourneysStr ? JSON.parse(localTourneysStr) : [];
  
  const filtered = localTourneys.filter(t => t.id !== tournament.id);
  filtered.push(tournament);
  localStorage.setItem('battleforge_local_tournaments', JSON.stringify(filtered));
};

// Save tournament (online + local fallback)
export const saveTournament = async (tournament: Tournament): Promise<boolean> => {
  // Always update local storage representing our copy
  saveLocalTournament(tournament);

  if (isDemoMode()) {
    return true;
  }

  const url = getGoogleScriptURL();
  try {
    const payload = {
      action: 'saveTournament',
      tournamentId: tournament.id,
      data: JSON.stringify(tournament)
    };

    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    return true;
  } catch (error) {
    console.warn("Save tournament failed online. Saved locally; queuing for sync.", error);
    
    // Queue the save action
    const saveQueueStr = localStorage.getItem('battleforge_tournament_save_queue');
    const saveQueue: Tournament[] = saveQueueStr ? JSON.parse(saveQueueStr) : [];
    // Remove if already in queue to prevent redundency
    const filtered = saveQueue.filter(t => t.id !== tournament.id);
    filtered.push(tournament);
    localStorage.setItem('battleforge_tournament_save_queue', JSON.stringify(filtered));
    
    return false;
  }
};

// Delete local tournament
export const deleteLocalTournament = (tournamentId: string): void => {
  const localTourneysStr = localStorage.getItem('battleforge_local_tournaments');
  const localTourneys: Tournament[] = localTourneysStr ? JSON.parse(localTourneysStr) : [];
  const filtered = localTourneys.filter(t => t.id !== tournamentId);
  localStorage.setItem('battleforge_local_tournaments', JSON.stringify(filtered));
};

// Delete tournament from sheet (online + local sync queue)
export const deleteTournamentFromSheet = async (tournamentId: string): Promise<boolean> => {
  deleteLocalTournament(tournamentId);

  if (isDemoMode()) {
    return true;
  }

  const url = getGoogleScriptURL();
  try {
    const payload = {
      action: 'deleteTournament',
      tournamentId: tournamentId
    };

    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(payload)
    });
    return true;
  } catch (error) {
    console.warn("Delete tournament failed online. Deleted locally; queuing for sync.", error);
    
    // Queue delete operation
    const deleteQueueStr = localStorage.getItem('battleforge_tournament_delete_queue');
    const deleteQueue: string[] = deleteQueueStr ? JSON.parse(deleteQueueStr) : [];
    if (!deleteQueue.includes(tournamentId)) {
      deleteQueue.push(tournamentId);
      localStorage.setItem('battleforge_tournament_delete_queue', JSON.stringify(deleteQueue));
    }
    return false;
  }
};

// --- Sync Master Function ---
export interface SyncResult {
  matchesSynced: number;
  tournamentsSynced: number;
  tournamentsDeleted: number;
  success: boolean;
  error?: string;
}

export const syncAllData = async (): Promise<SyncResult> => {
  if (isDemoMode()) {
    return { matchesSynced: 0, tournamentsSynced: 0, tournamentsDeleted: 0, success: true };
  }

  const url = getGoogleScriptURL();
  if (!url) {
    return { matchesSynced: 0, tournamentsSynced: 0, tournamentsDeleted: 0, success: false, error: "No URL" };
  }

  let matchesSynced = 0;
  let tournamentsSynced = 0;
  let tournamentsDeleted = 0;

  try {
    // 1. Sync Deleted Tournaments
    const deleteStr = localStorage.getItem('battleforge_tournament_delete_queue');
    const deleteQueue: string[] = deleteStr ? JSON.parse(deleteStr) : [];
    if (deleteQueue.length > 0) {
      for (const id of deleteQueue) {
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ action: 'deleteTournament', tournamentId: id })
        });
        tournamentsDeleted++;
      }
      localStorage.setItem('battleforge_tournament_delete_queue', JSON.stringify([]));
    }

    // 2. Sync Saved Tournaments
    const saveStr = localStorage.getItem('battleforge_tournament_save_queue');
    const saveQueue: Tournament[] = saveStr ? JSON.parse(saveStr) : [];
    if (saveQueue.length > 0) {
      for (const t of saveQueue) {
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ action: 'saveTournament', tournamentId: t.id, data: JSON.stringify(t) })
        });
        tournamentsSynced++;
      }
      localStorage.setItem('battleforge_tournament_save_queue', JSON.stringify([]));
    }

    // 3. Sync Queued Matches
    const matchQueueStr = localStorage.getItem('battleforge_sync_queue');
    const matchQueue: MatchState[] = matchQueueStr ? JSON.parse(matchQueueStr) : [];
    if (matchQueue.length > 0) {
      for (const state of matchQueue) {
        const flatData = transformMatchToFlatData(state);
        await fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify(flatData)
        });
        matchesSynced++;
      }
      localStorage.setItem('battleforge_sync_queue', JSON.stringify([]));
      
      // Clean up local "pending sync" matches so that we can fetch latest from sheet
      const localHistoryStr = localStorage.getItem('battleforge_local_history');
      if (localHistoryStr) {
        const localHistory: HistoricalMatch[] = JSON.parse(localHistoryStr);
        const cleanedHistory = localHistory.filter(m => !(m as any).pendingSync && !String(m.id).startsWith('local-pending'));
        localStorage.setItem('battleforge_local_history', JSON.stringify(cleanedHistory));
      }
    }

    return {
      matchesSynced,
      tournamentsSynced,
      tournamentsDeleted,
      success: true
    };
  } catch (error: any) {
    console.error("Sync all data failed:", error);
    return {
      matchesSynced,
      tournamentsSynced,
      tournamentsDeleted,
      success: false,
      error: error?.message || "Sync failed due to networking issue"
    };
  }
};
