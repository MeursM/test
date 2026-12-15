import { MatchState, HistoricalMatch, Tournament, HistoricalRoundData, Edition, PlayerRole, ForceDisposition, SecondaryMode } from '../types';
import {
  getEditionRules,
  capRoundPrimary,
  capRoundSecondary,
  FORCE_DISPOSITIONS,
  getPrimaryMissionForDisposition
} from '../constants';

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
  return url.trim();
};

export const setGoogleScriptURL = (url: string) => {
  localStorage.setItem('battleforge_google_script_url', url.trim());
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
    gameMode: matchState.gameMode,
    edition: matchState.edition || '10th',
  };

  matchState.rounds.forEach((round, index) => {
    const i = index + 1; // 1-based index for GAS
    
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
    flatData[`p1_secondary_${i}`] = round.p1.secondary1_pts + round.p1.secondary2_pts + (round.p1.secondary3_pts || 0);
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
    flatData[`p2_secondary_${i}`] = round.p2.secondary1_pts + round.p2.secondary2_pts + (round.p2.secondary3_pts || 0);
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
  let p1Prim = 0, p1Sec = 0, p1Chal = 0;
  let p2Prim = 0, p2Sec = 0, p2Chal = 0;

  const rawRounds: HistoricalRoundData[] = matchState.rounds.map(r => {
    const p1RawRoundSec = r.p1.secondary1_pts + r.p1.secondary2_pts + (r.p1.secondary3_pts || 0);
    const p2RawRoundSec = r.p2.secondary1_pts + r.p2.secondary2_pts + (r.p2.secondary3_pts || 0);
    const p1RoundPrim = capRoundPrimary(r.p1.primary, edition);
    const p2RoundPrim = capRoundPrimary(r.p2.primary, edition);
    const p1RoundSec = capRoundSecondary(p1RawRoundSec, edition);
    const p2RoundSec = capRoundSecondary(p2RawRoundSec, edition);

    p1Prim += p1RoundPrim;
    p1Sec += p1RoundSec;
    p1Chal += r.p1.challenger;

    p2Prim += p2RoundPrim;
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
        secondary: p2RoundSec,
        challenger: r.p2.challenger,
        cpEarned: p2CpFromTurn + p2CpFromGained + p2CpFromArmy,
        cpUsed: r.p2.cpUsed
      }
    };
  });

  const p1BattleReadyPts = rules.supportsBattleReady && matchState.p1BattleReady ? 10 : 0;
  const p2BattleReadyPts = rules.supportsBattleReady && matchState.p2BattleReady ? 10 : 0;

  const p1Score = Math.min(rules.primaryCap, p1Prim) + Math.min(rules.secondaryCap, p1Sec) + p1Chal + p1BattleReadyPts;
  const p2Score = Math.min(rules.primaryCap, p2Prim) + Math.min(rules.secondaryCap, p2Sec) + p2Chal + p2BattleReadyPts;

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
      let tournamentId = undefined;
      let bracketMatchId = undefined;
      let roundIndex = undefined;
      let bracketType = undefined;
      let gameMode: any = m.gameMode || 'Tournament';
      let edition: Edition = m.edition === '11th' ? '11th' : '10th';
      let p1Role: PlayerRole | undefined = undefined;
      let p2Role: PlayerRole | undefined = undefined;
      let p1ForceDisposition: ForceDisposition | undefined = undefined;
      let p2ForceDisposition: ForceDisposition | undefined = undefined;
      let p1BattleReady = false;
      let p2BattleReady = false;
      let p1SecondaryMode: SecondaryMode = 'Tactical';
      let p2SecondaryMode: SecondaryMode = 'Tactical';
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
        });
        cleanMission = cleanMission.replace(/\[.*?\]/, '').trim();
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
