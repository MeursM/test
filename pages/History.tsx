
import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMatchHistory, isDemoMode } from '../services/sheetsService';
import { HistoricalMatch, Edition } from '../types';
import {
  getEditionRules,
  capRoundPrimary,
  capRoundSecondary,
  getTotalPrimaryScore,
  getPrimaryMissionForDisposition,
  getLayoutImagePath,
  formatLayoutLabel
} from '../constants';
import { Button } from '../components/ui/Button';
import { Select } from '../components/ui/Select';
import { EditionSwitch } from '../components/ui/EditionSwitch';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { SheetSettingsModal } from '../components/SheetSettingsModal';
import { PhotoSlot } from '../components/PhotoSlot';
import { ARTerrainOverlay } from '../components/ARTerrainOverlay';
import { getPhotosForMatch, saveMatchPhoto } from '../services/photoStorage';
import { FullscreenButton } from '../components/ui/FullscreenButton';
import { Settings, Expand, X, Camera } from 'lucide-react';

const getHistoricalRoundSecondaryRaw = (d: any): number => {
  if (!d) return 0;
  const carriedSum = Array.isArray(d.carriedSecondaries)
    ? d.carriedSecondaries.reduce((sum: number, c: any) => sum + (Number(c?.pts) || 0), 0)
    : 0;
  const cardSum =
    carriedSum +
    (Number(d.secondary1Pts) || 0) +
    (Number(d.secondary2Pts) || 0) +
    (Number(d.secondary3Pts) || 0);
  return Math.max(Number(d.secondary) || 0, cardSum);
};

const getScore = (m: HistoricalMatch, p: 'p1' | 'p2') => {
  const edition: Edition = m.edition || '10th';
  const rules = getEditionRules(edition);
  const brBonus = rules.supportsBattleReady && (p === 'p1' ? m.p1BattleReady : m.p2BattleReady) ? 10 : 0;

  if (m.rawRounds && m.rawRounds.length > 0) {
      const eob = edition === '11th' ? (p === 'p1' ? m.p1PrimaryEndOfBattle : m.p2PrimaryEndOfBattle) || 0 : 0;
      const prim = getTotalPrimaryScore(
        m.rawRounds.map(r => Number(r[p].primary) || 0),
        edition,
        eob
      );
      const sec = m.rawRounds.reduce((acc, r) => acc + capRoundSecondary(getHistoricalRoundSecondaryRaw(r[p]), edition), 0);
      const chal = m.rawRounds.reduce((acc, r) => acc + (Number(r[p].challenger)||0), 0);
      return prim + Math.min(rules.secondaryCap, sec) + chal + brBonus;
  }
  return p === 'p1' ? Number(m.p1Score) || 0 : Number(m.p2Score) || 0;
}

export const History: React.FC = () => {
  const navigate = useNavigate();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [reRenderTrigger, setReRenderTrigger] = useState(0);
  const [matches, setMatches] = useState<HistoricalMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'leaderboard' | 'tournaments' | 'matchups' | 'analysis' | 'game' | 'logs'>('leaderboard');
  
  // Filter State
  const [editionFilter, setEditionFilter] = useState<'all' | Edition>('all');
  const [winrateFilter, setWinrateFilter] = useState<'all' | '2000' | 'sub2000'>('all');
  const [gameModeFilter, setGameModeFilter] = useState<'all' | 'Tournament' | 'Colosseum'>('all');
  const [bracketViews, setBracketViews] = useState<Record<string, boolean>>({});

  // Analysis State
  const [selectedPlayer, setSelectedPlayer] = useState<string>('');
  const [selectedGameId, setSelectedGameId] = useState<string>('');
  
  // Scorecard Modal State
  const [selectedMatch, setSelectedMatch] = useState<HistoricalMatch | null>(null);
  const [matchupPlayer, setMatchupPlayer] = useState<string>('all');

  const loadData = () => {
    setLoading(true);
    setError(null);
    getMatchHistory().then(data => {
      if (data === null) {
        setError("Unable to connect to the database. Please check your internet connection or deployment settings.");
      } else {
        // Filter out any rows that are actually headers (e.g. "Player 1")
        const validMatches = data.filter(m => {
          const p1 = String(m.player1 ?? '').trim().toLowerCase();
          const p2 = String(m.player2 ?? '').trim().toLowerCase();
          if (!p1 || !p2) return false;
          // Check for common header values
          const invalidNames = ['player 1', 'player 2', 'name', 'player name', 'player', 'p1', 'p2'];
          if (invalidNames.includes(p1) || invalidNames.includes(p2)) return false;
          return true;
        });

        setMatches(validMatches.reverse());
      }
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, [reRenderTrigger]);

  const editionMatches = useMemo(() => {
    return matches.filter(m => editionFilter === 'all' || (m.edition || '10th') === editionFilter);
  }, [matches, editionFilter]);

  // --- Winrate Logic (Leaderboard) ---
  const winrates = useMemo(() => {
    const results: Record<string, { wins: number, losses: number, draws: number }> = {};
    
    // Filter matches based on criteria
    const filteredMatches = editionMatches.filter(m => {
      const pointsMatch = winrateFilter === 'all' || 
                         (winrateFilter === '2000' && m.points === 2000) || 
                         (winrateFilter === 'sub2000' && m.points < 2000);
      
      const modeMatch = gameModeFilter === 'all' || m.gameMode === gameModeFilter;
      
      return pointsMatch && modeMatch;
    });

    filteredMatches.forEach(m => {
       const key1 = `${m.player1} | ${m.army1}`;
       const key2 = `${m.player2} | ${m.army2}`;
       
       if (!results[key1]) results[key1] = { wins: 0, losses: 0, draws: 0 };
       if (!results[key2]) results[key2] = { wins: 0, losses: 0, draws: 0 };
       
       const p1 = getScore(m, 'p1');
       const p2 = getScore(m, 'p2');

       if (p1 > p2) {
         results[key1].wins++;
         results[key2].losses++;
       } else if (p1 < p2) {
         results[key1].losses++;
         results[key2].wins++;
       } else {
         results[key1].draws++;
         results[key2].draws++;
       }
    });

    return Object.entries(results).map(([key, stats]) => {
      const [player, army] = key.split(" | ");
      const total = stats.wins + stats.losses + stats.draws;
      const rate = total > 0 ? (stats.wins / total) * 100 : 0;
      return { player, army, total, ...stats, rate };
    }).sort((a, b) => b.rate - a.rate);
  }, [editionMatches, winrateFilter, gameModeFilter]); 

  // --- Tournament Grouping Logic ---
  const tournamentGroups = useMemo(() => {
    const groups: Record<string, HistoricalMatch[]> = {};
    editionMatches.forEach(m => {
      if (m.tournamentId) {
        if (!groups[m.tournamentId]) groups[m.tournamentId] = [];
        groups[m.tournamentId].push(m);
      }
    });
    return Object.entries(groups).map(([id, ms]) => ({ id, matches: ms }));
  }, [editionMatches]);

  // --- Matchup Logic ---
  const playerMatchups = useMemo(() => {
    const results: Record<string, Record<string, { wins: number, losses: number, draws: number, total: number }>> = {};
    
    // Filter matches based on criteria
    const filteredMatches = editionMatches.filter(m => {
      const pointsMatch = winrateFilter === 'all' || 
                         (winrateFilter === '2000' && m.points === 2000) || 
                         (winrateFilter === 'sub2000' && m.points < 2000);
      
      const modeMatch = gameModeFilter === 'all' || m.gameMode === gameModeFilter;
      
      return pointsMatch && modeMatch;
    });

    filteredMatches.forEach(m => {
      const p1 = m.player1;
      const p2 = m.player2;
      
      if (!results[p1]) results[p1] = {};
      if (!results[p2]) results[p2] = {};
      
      if (!results[p1][p2]) results[p1][p2] = { wins: 0, losses: 0, draws: 0, total: 0 };
      if (!results[p2][p1]) results[p2][p1] = { wins: 0, losses: 0, draws: 0, total: 0 };
      
      const s1 = getScore(m, 'p1');
      const s2 = getScore(m, 'p2');
      
      results[p1][p2].total++;
      results[p2][p1].total++;
      
      if (s1 > s2) {
        results[p1][p2].wins++;
        results[p2][p1].losses++;
      } else if (s1 < s2) {
        results[p1][p2].losses++;
        results[p2][p1].wins++;
      } else {
        results[p1][p2].draws++;
        results[p2][p1].draws++;
      }
    });
    return results;
  }, [editionMatches, winrateFilter, gameModeFilter]);

  const allPlayersList = useMemo(() => {
    const players = new Set<string>();
    editionMatches.forEach(m => {
      if (m.player1) players.add(m.player1);
      if (m.player2) players.add(m.player2);
    });
    return Array.from(players).sort();
  }, [editionMatches]);

  // --- Player Average Graph Logic ---
  const playerAverageData = useMemo(() => {
    if (!selectedPlayer) return [];
    
    const totals = Array(5).fill(0).map(() => ({ primary: 0, secondary: 0, challenger: 0 }));
    let gameCount = 0;

    editionMatches.forEach(m => {
      if ((m.player1 === selectedPlayer || m.player2 === selectedPlayer) && m.rawRounds) {
        gameCount++;
        m.rawRounds.forEach((r, idx) => {
          if (idx >= 5) return; 
          const isP1 = m.player1 === selectedPlayer;
          const pData = isP1 ? r.p1 : r.p2;
          totals[idx].primary += capRoundPrimary(Number(pData.primary) || 0, m.edition || '10th');
          totals[idx].secondary += capRoundSecondary(getHistoricalRoundSecondaryRaw(pData), m.edition || '10th');
          totals[idx].challenger += Number(pData.challenger) || 0;
        });
      }
    });

    if (gameCount === 0) return [];

    const activeCapRules = getEditionRules(editionFilter === '11th' ? '11th' : '10th');
    let cumPrimary = 0, cumSecondary = 0, cumChallenger = 0;
    
    return totals.map((t, idx) => {
      const avgPrim = t.primary / gameCount;
      const avgSec = t.secondary / gameCount;
      const avgChal = t.challenger / gameCount;
      
      cumPrimary += avgPrim;
      cumSecondary += avgSec;
      cumChallenger += avgChal;

      return {
        round: `R${idx + 1}`,
        Primary: parseFloat(Math.min(activeCapRules.primaryCap, cumPrimary).toFixed(1)),
        Secondary: parseFloat(Math.min(activeCapRules.secondaryCap, cumSecondary).toFixed(1)),
        Challenger: parseFloat(cumChallenger.toFixed(1)),
        Total: parseFloat((Math.min(activeCapRules.primaryCap, cumPrimary) + Math.min(activeCapRules.secondaryCap, cumSecondary) + cumChallenger).toFixed(1))
      };
    });
  }, [editionMatches, editionFilter, selectedPlayer]);

  // --- Single Game Graph Logic ---
  const singleGameData = useMemo(() => {
    if (!selectedGameId) return null;
    const m = editionMatches.find(match => String(match.id) === selectedGameId);
    if (!m || !m.rawRounds) return null;

    const rules = getEditionRules(m.edition);
    const p1Br = rules.supportsBattleReady && m.p1BattleReady ? 10 : 0;
    const p2Br = rules.supportsBattleReady && m.p2BattleReady ? 10 : 0;

    const p1Eob = m.edition === '11th' ? Math.max(0, Number(m.p1PrimaryEndOfBattle) || 0) : 0;
    const p2Eob = m.edition === '11th' ? Math.max(0, Number(m.p2PrimaryEndOfBattle) || 0) : 0;

    let p1PrimSum = 0, p1SecSum = 0, p1ChalSum = 0;
    let p2PrimSum = 0, p2SecSum = 0, p2ChalSum = 0;
    
    const data = m.rawRounds.map(r => {
       p1PrimSum += capRoundPrimary(Number(r.p1.primary)||0, m.edition) + (r.round === 5 ? p1Eob : 0);
       p1SecSum += capRoundSecondary(getHistoricalRoundSecondaryRaw(r.p1), m.edition);
       p1ChalSum += (Number(r.p1.challenger)||0);

       p2PrimSum += capRoundPrimary(Number(r.p2.primary)||0, m.edition) + (r.round === 5 ? p2Eob : 0);
       p2SecSum += capRoundSecondary(getHistoricalRoundSecondaryRaw(r.p2), m.edition);
       p2ChalSum += (Number(r.p2.challenger)||0);
       
       return {
         round: `R${r.round}`,
         [m.player1]: Math.min(rules.primaryCap, p1PrimSum) + Math.min(rules.secondaryCap, p1SecSum) + p1ChalSum + p1Br,
         [m.player2]: Math.min(rules.primaryCap, p2PrimSum) + Math.min(rules.secondaryCap, p2SecSum) + p2ChalSum + p2Br
       };
    });
    return { data, p1: m.player1, p2: m.player2 };
  }, [editionMatches, selectedGameId]);

  const allPlayers = Array.from(new Set(editionMatches.flatMap(m => [m.player1, m.player2]))).sort();
  const allGameOptions = editionMatches.map(m => {
    const dateLabel = m.date ? String(m.date).split('T')[0] : 'Unknown';
    return {
      label: `${dateLabel} [${m.edition || '10th'}]: ${m.player1} vs ${m.player2}`,
      value: String(m.id)
    };
  });

  // --- SCORECARD COMPONENT ---
  const ScorecardModal: React.FC<{ match: HistoricalMatch; onClose: () => void }> = ({ match, onClose }) => {
    const [matchPhotos, setMatchPhotos] = useState<{
      id: string;
      startPhoto?: string;
      endPhoto?: string;
    }>({ id: match.photoKey || String(match.id) });

    const [zoomedLayout, setZoomedLayout] = useState<{ label: string; imageUrl: string } | null>(null);
    const [arLayout, setArLayout] = useState<{ label: string; imageUrl: string } | null>(null);

    useEffect(() => {
      if (!zoomedLayout || arLayout) return;
      const handleKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setZoomedLayout(null);
      };
      window.addEventListener('keydown', handleKey);
      return () => window.removeEventListener('keydown', handleKey);
    }, [zoomedLayout, arLayout]);

    useEffect(() => {
      let active = true;
      getPhotosForMatch(match).then(rec => {
        if (!active) return;
        setMatchPhotos({
          id: rec?.id || match.photoKey || String(match.id),
          startPhoto: rec?.startPhoto,
          endPhoto: rec?.endPhoto
        });
      });
      return () => {
        active = false;
      };
    }, [match]);

    const handleScorecardPhotoChange = async (slot: 'start' | 'end', dataUrl: string | null) => {
      const targetId = matchPhotos.id || match.photoKey || String(match.id);
      await saveMatchPhoto(targetId, slot, dataUrl, {
        player1: match.player1,
        player2: match.player2,
        date: match.date
      });
      setMatchPhotos(prev => ({
        ...prev,
        id: targetId,
        ...(slot === 'start' ? { startPhoto: dataUrl || undefined } : { endPhoto: dataUrl || undefined })
      }));
    };

    if (!match.rawRounds) return null;

    const getUniqueSecondaries = (player: 'p1' | 'p2') => {
      const set = new Set<string>();
      let hasUnnamedPoints = false;
      match.rawRounds?.forEach(r => {
         const d = r[player];
         if (d.secondary1Name) set.add(d.secondary1Name);
         else if ((Number(d.secondary1Pts) || 0) > 0) hasUnnamedPoints = true;
         if (d.secondary2Name) set.add(d.secondary2Name);
         else if ((Number(d.secondary2Pts) || 0) > 0) hasUnnamedPoints = true;
         if (d.secondary3Name) set.add(d.secondary3Name);
         else if ((Number(d.secondary3Pts) || 0) > 0) hasUnnamedPoints = true;
         (d.carriedSecondaries || []).forEach(c => {
           if (c.name) set.add(c.name);
           else if ((Number(c.pts) || 0) > 0) hasUnnamedPoints = true;
         });
      });
      const list = Array.from(set);
      if (hasUnnamedPoints) {
         list.push("Legacy / Unknown Secondary");
      } else if (list.length === 0) {
         const totalSecPoints = match.rawRounds?.reduce((acc, r) => acc + getHistoricalRoundSecondaryRaw(r[player]), 0) || 0;
         if (totalSecPoints > 0) return ["Legacy / Unknown Secondary"];
      }
      return list;
    };

    const p1Secondaries = getUniqueSecondaries('p1');
    const p2Secondaries = getUniqueSecondaries('p2');

    const calculateCpFlow = (player: 'p1' | 'p2') => {
       let current = 0; 
       const flow = [];
       for(let i=0; i<5; i++) {
          const r = match.rawRounds![i];
          if(!r) { flow.push(0); continue; }
          const pData = r[player];
          const start = current;
          const end = start + Number(pData.cpEarned) - Number(pData.cpUsed);
          current = Math.max(0, end);
          flow.push(current);
       }
       return flow;
    };

    const p1Cp = calculateCpFlow('p1');
    const p2Cp = calculateCpFlow('p2');
    const s1Total = getScore(match, 'p1');
    const s2Total = getScore(match, 'p2');
    const winner = s1Total > s2Total ? match.player1 : (s2Total > s1Total ? match.player2 : "Draw");

    const ScoreRow: React.FC<{ label: string, data: any[], type: 'p1'|'p2', cappedTotal?: number }> = ({ label, data, cappedTotal }) => {
      const rawTotal = data.reduce((a,b) => a+b, 0);
      const total = cappedTotal !== undefined ? cappedTotal : rawTotal;
      return (
        <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs sm:text-sm border-b border-white/5 hover:bg-white/[0.03]">
           <div className="p-2.5 text-slate-300 truncate border-r border-white/5">{label}</div>
           {[0,1,2,3,4].map(idx => (
             <div key={idx} className="p-2.5 text-center font-mono tabular-nums text-slate-300 border-r border-white/5">
               {data[idx] > 0 ? data[idx] : <span className="text-slate-600">-</span>}
             </div>
           ))}
           <div className="p-2.5 text-center font-mono tabular-nums font-semibold text-white bg-white/[0.03]">{total}</div>
        </div>
      );
    };

    const SecondaryRow: React.FC<{ mission: string, type: 'p1'|'p2' }> = ({ mission, type }) => {
       const scores = [0,1,2,3,4].map(idx => {
          const r = match.rawRounds![idx];
          if (!r) return { pts: 0, discarded: false };
          const d = r[type];
          let pts = 0;
          let discarded = false;
          if (mission === "Legacy / Unknown Secondary") {
             if (!d.secondary1Name) {
               pts += Number(d.secondary1Pts) || 0;
               if (d.secondary1Discarded) discarded = true;
             }
             if (!d.secondary2Name) {
               pts += Number(d.secondary2Pts) || 0;
               if (d.secondary2Discarded) discarded = true;
             }
             if (!d.secondary3Name) {
               pts += Number(d.secondary3Pts) || 0;
             }
             (d.carriedSecondaries || []).forEach(c => {
               if (!c.name) {
                 pts += Number(c.pts) || 0;
                 if (c.discarded) discarded = true;
               }
             });
          } else {
             if (d.secondary1Name === mission) {
               pts += Number(d.secondary1Pts) || 0;
               if (d.secondary1Discarded) discarded = true;
             }
             if (d.secondary2Name === mission) {
               pts += Number(d.secondary2Pts) || 0;
               if (d.secondary2Discarded) discarded = true;
             }
             if (d.secondary3Name === mission) {
               pts += Number(d.secondary3Pts) || 0;
             }
             (d.carriedSecondaries || []).forEach(c => {
               if (c.name === mission) {
                 pts += Number(c.pts) || 0;
                 if (c.discarded) discarded = true;
               }
             });
          }
          return { pts, discarded };
       });

       const total = scores.reduce((a, b) => a + b.pts, 0);
       return (
         <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs sm:text-sm border-b border-white/5 hover:bg-white/[0.03]">
            <div className="p-2.5 text-slate-400 truncate border-r border-white/5">{mission}</div>
            {[0,1,2,3,4].map(idx => (
              <div key={idx} className="p-2.5 text-center font-mono tabular-nums text-slate-300 border-r border-white/5 relative">
                {scores[idx].pts > 0 ? (
                  <span className={scores[idx].discarded ? 'line-through text-slate-500 opacity-60' : ''}>{scores[idx].pts}</span>
                ) : (
                  <span className="text-slate-600">-</span>
                )}
                {scores[idx].discarded && (
                  <div className="absolute top-0.5 right-0.5" title="Discarded">
                    <span className="text-[9px] bg-red-500/15 text-red-400 px-1 rounded">X</span>
                  </div>
                )}
              </div>
            ))}
            <div className="p-2.5 text-center font-mono tabular-nums font-semibold text-white bg-white/[0.03]">{total}</div>
         </div>
       );
    };

    const renderPlayerSection = (player: string, army: string, detach: string | undefined, type: 'p1'|'p2', cpData: number[]) => {
       const rounds = match.rawRounds || [];
       const rules = getEditionRules(match.edition);
       const primaryScores = rounds.map(r => capRoundPrimary(Number(r[type].primary)||0, match.edition));
       const endOfBattlePrimary =
         match.edition === '11th'
           ? Math.max(0, Number(type === 'p1' ? match.p1PrimaryEndOfBattle : match.p2PrimaryEndOfBattle) || 0)
           : 0;
       const primaryRoundTotal = Math.min(rules.primaryCap, primaryScores.reduce((a, b) => a + b, 0));
       const primaryCappedTotal = getTotalPrimaryScore(
         rounds.map(r => Number(r[type].primary) || 0),
         match.edition,
         endOfBattlePrimary
       );
       const secondaryCappedPerRound = rounds.map(r => capRoundSecondary(getHistoricalRoundSecondaryRaw(r[type]), match.edition));
       const secondaryCappedTotal = Math.min(rules.secondaryCap, secondaryCappedPerRound.reduce((a, b) => a + b, 0));
       const challScores = rounds.map(r => Number(r[type].challenger)||0);
       const score = type === 'p1' ? s1Total : s2Total;
       const isWinner = winner === player;
       const role = type === 'p1' ? (match.p1Role || 'Attacker') : (match.p2Role || 'Defender');
       const ownFd = type === 'p1' ? match.p1ForceDisposition : match.p2ForceDisposition;
       const oppFd = type === 'p1' ? match.p2ForceDisposition : match.p1ForceDisposition;
       const playerPrimaryLabel =
         (type === 'p1' ? match.p1PrimaryMission : match.p2PrimaryMission) ||
         getPrimaryMissionForDisposition(ownFd, oppFd) ||
         match.mission;
       const isBr = rules.supportsBattleReady && (type === 'p1' ? match.p1BattleReady : match.p2BattleReady);
       const secondaryList = type === 'p1' ? p1Secondaries : p2Secondaries;

       return (
         <div className="mb-6 last:mb-0">
            <div className="flex justify-between items-end mb-3 border-b border-white/10 pb-2.5">
               <div>
                 <div className="text-xl font-display font-bold text-white tracking-wide">{player}</div>
                 <div className="text-xs text-slate-400">
                   {role} · {army}
                   {detach && ` · ${detach}`}
                   {ownFd && ` · ${ownFd}`}
                   {isBr && ' · Battle Ready +10'}
                 </div>
               </div>
               <div className={`text-3xl font-display font-bold tabular-nums ${isWinner ? 'text-emerald-400' : 'text-slate-400'}`}>
                 {score}
               </div>
            </div>
            <div className="bg-war-surface rounded-xl border border-white/10 overflow-hidden">
               <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] bg-war-dark/60 text-xs text-slate-400 font-medium border-b border-white/10">
                  <div className="p-2.5">Mission</div>
                  {[1,2,3,4,5].map(r => <div key={r} className="p-2.5 text-center font-mono">R{r}</div>)}
                  <div className="p-2.5 text-center">Total</div>
               </div>
               <ScoreRow label={playerPrimaryLabel} data={primaryScores} type={type} cappedTotal={primaryRoundTotal} />
               {endOfBattlePrimary > 0 && (
                 <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs sm:text-sm border-b border-white/5 bg-amber-500/[0.04]">
                   <div className="p-2.5 text-amber-300 border-r border-white/5 truncate">
                     End of Battle (Primary)
                   </div>
                   {[0,1,2,3,4].map(idx => (
                     <div key={idx} className="p-2.5 text-center font-mono text-slate-600 border-r border-white/5">-</div>
                   ))}
                   <div className="p-2.5 text-center font-mono tabular-nums font-semibold text-amber-300 bg-white/[0.03]" title={`Capped Primary Total: ${primaryCappedTotal}/${rules.primaryCap}`}>
                     +{endOfBattlePrimary}
                   </div>
                 </div>
               )}
               {endOfBattlePrimary > 0 && primaryRoundTotal + endOfBattlePrimary > rules.primaryCap && (
                 <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs border-b border-white/5 bg-white/[0.02]">
                   <div className="p-2 text-slate-400 border-r border-white/5 truncate">
                     Primary Total ({rules.primaryCap} max)
                   </div>
                   <div className="col-span-5 p-2 text-right font-mono text-amber-300/80 border-r border-white/5">
                     Raw {primaryRoundTotal + endOfBattlePrimary} → capped
                   </div>
                   <div className="p-2 text-center font-mono tabular-nums font-semibold text-white bg-white/[0.04]">
                     {primaryCappedTotal}
                   </div>
                 </div>
               )}
               {secondaryList.map(m => (
                  <SecondaryRow key={m} mission={m} type={type} />
               ))}
               {(match.edition === '11th' || secondaryList.length > 0) && (
                 <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs sm:text-sm border-b border-white/10 bg-white/[0.02]">
                   <div className="p-2.5 text-slate-300 font-medium border-r border-white/5 truncate">
                     {rules.roundSecondaryCap ? `Secondary (${rules.roundSecondaryCap}/rd, ${rules.secondaryCap} max)` : `Secondary (${rules.secondaryCap} max)`}
                   </div>
                   {[0,1,2,3,4].map(idx => (
                     <div key={idx} className="p-2.5 text-center font-mono tabular-nums text-slate-200 font-medium border-r border-white/5">
                       {secondaryCappedPerRound[idx] > 0 ? secondaryCappedPerRound[idx] : <span className="text-slate-600">-</span>}
                     </div>
                   ))}
                   <div className="p-2.5 text-center font-mono tabular-nums font-semibold text-white bg-white/[0.04]">{secondaryCappedTotal}</div>
                 </div>
               )}
               {challScores.some(s => s > 0) && (
                 <ScoreRow label="Challenger" data={challScores} type={type} />
               )}
               {isBr && (
                 <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs sm:text-sm border-b border-white/5">
                   <div className="p-2.5 text-slate-300 border-r border-white/5">Battle Ready</div>
                   {[0,1,2,3,4].map(idx => (
                     <div key={idx} className="p-2.5 text-center font-mono text-slate-600 border-r border-white/5">-</div>
                   ))}
                   <div className="p-2.5 text-center font-mono tabular-nums font-semibold text-emerald-400 bg-white/[0.03]">10</div>
                 </div>
               )}
               <div className="grid grid-cols-[3fr_repeat(5,1fr)_1.5fr] text-xs sm:text-sm border-t border-white/10 bg-white/[0.02]">
                  <div className="p-2.5 text-slate-400 font-medium border-r border-white/5">CP Remaining</div>
                  {cpData.map((cp, idx) => (
                    <div key={idx} className="p-2.5 text-center font-mono text-slate-300 border-r border-white/5 tabular-nums">{cp}</div>
                  ))}
                  <div className="p-2.5"></div>
               </div>
            </div>
         </div>
       );
    };

    const layoutLabel = formatLayoutLabel(match.edition, match.terrainLayout);
    const layoutImageUrl = getLayoutImagePath(
      match.edition,
      match.terrainLayout,
      match.p1ForceDisposition,
      match.p2ForceDisposition
    );

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
         <div className="bg-war-panel w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-white/10 shadow-2xl flex flex-col">
            <div className="p-4 border-b border-white/10 flex justify-between items-center bg-war-panel/95 sticky top-0 z-10 backdrop-blur">
               <div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    {new Date(match.date).toLocaleDateString()} · {match.edition || '10th'} Edition · {match.points} pts
                    {layoutLabel ? ` · ${layoutLabel}` : ''}
                  </div>
                  <div className="text-lg font-display tracking-wide text-white font-bold uppercase">Match Scorecard</div>
               </div>
               <button
                 type="button"
                 onClick={onClose}
                 className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 border border-white/10 transition-colors whitespace-nowrap"
               >
                 Close
               </button>
            </div>
            <div className="p-4 sm:p-6">
               <div className="flex justify-center items-center gap-6 mb-6 py-3 rounded-xl bg-war-surface border border-white/10 font-display font-bold">
                  <div className={`text-3xl tabular-nums ${s1Total > s2Total ? 'text-emerald-400' : s1Total < s2Total ? 'text-red-400' : 'text-slate-300'}`}>{s1Total}</div>
                  <div className="text-slate-500 text-xs font-sans uppercase tracking-wider">vs</div>
                  <div className={`text-3xl tabular-nums ${s2Total > s1Total ? 'text-emerald-400' : s2Total < s1Total ? 'text-red-400' : 'text-slate-300'}`}>{s2Total}</div>
               </div>
               {renderPlayerSection(match.player1, match.army1, match.detachment1, 'p1', p1Cp)}
               {renderPlayerSection(match.player2, match.army2, match.detachment2, 'p2', p2Cp)}

               {layoutLabel && (
                 <div className="mt-6 pt-5 border-t border-white/10 space-y-3">
                   <div>
                     <h3 className="font-display text-base font-bold text-white tracking-wide uppercase">
                       Terrain Layout · {layoutLabel}
                     </h3>
                     {match.p1ForceDisposition && match.p2ForceDisposition && (
                       <p className="text-[11px] text-slate-400">
                         {match.p1ForceDisposition} vs {match.p2ForceDisposition}
                       </p>
                     )}
                   </div>
                   {layoutImageUrl ? (
                     <div className="w-full max-w-sm space-y-2">
                       <button
                         type="button"
                         onClick={() => setZoomedLayout({ label: layoutLabel, imageUrl: layoutImageUrl })}
                         className="relative w-full rounded-xl border border-white/10 overflow-hidden bg-white block group"
                       >
                         <img
                           src={layoutImageUrl}
                           alt={layoutLabel}
                           className="w-full max-h-80 object-contain"
                         />
                         <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-black/75 text-[11px] font-medium text-white inline-flex items-center gap-1 backdrop-blur-sm">
                           <Expand className="w-3 h-3" />
                           Zoom
                         </span>
                       </button>
                       <button
                         type="button"
                         onClick={() => setArLayout({ label: layoutLabel, imageUrl: layoutImageUrl })}
                         className="min-h-[40px] w-full rounded-xl bg-war-red hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                       >
                         <Camera className="w-4 h-4 shrink-0" />
                         <span>Open AR Table Alignment</span>
                       </button>
                     </div>
                   ) : (
                     <div className="text-xs text-slate-300 bg-war-surface border border-white/10 rounded-lg px-3.5 py-2.5 inline-block">
                       {layoutLabel}
                     </div>
                   )}
                 </div>
               )}

               <div className="mt-6 pt-5 border-t border-white/10 space-y-3">
                 <div>
                   <h3 className="font-display text-base font-bold text-white tracking-wide uppercase">
                     Match Photos
                   </h3>
                   <p className="text-[11px] text-slate-400">
                     Stored locally on this device
                   </p>
                 </div>
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                   <PhotoSlot
                     label="Start of Game"
                     photo={matchPhotos.startPhoto}
                     onChange={url => handleScorecardPhotoChange('start', url)}
                     compact
                   />
                   <PhotoSlot
                     label="End of Game"
                     photo={matchPhotos.endPhoto}
                     onChange={url => handleScorecardPhotoChange('end', url)}
                     compact
                   />
                 </div>
               </div>
            </div>
         </div>
         {zoomedLayout && (
           <div
             className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
             onClick={() => setZoomedLayout(null)}
           >
             <div
               className="w-full max-w-3xl flex items-center justify-between gap-3 mb-3"
               onClick={e => e.stopPropagation()}
             >
               <span className="font-display text-lg font-bold text-white tracking-wide">
                 {zoomedLayout.label}
               </span>
               <div className="flex items-center gap-2 shrink-0">
                 <button
                   type="button"
                   onClick={() => {
                     const target = zoomedLayout;
                     setZoomedLayout(null);
                     setArLayout(target);
                   }}
                   className="min-h-[40px] px-3 rounded-lg bg-war-red hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                 >
                   <Camera className="w-4 h-4 shrink-0" />
                   <span>AR Align</span>
                 </button>
                 <button
                   type="button"
                   onClick={() => setZoomedLayout(null)}
                   aria-label="Close layout preview"
                   className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                 >
                   <X className="w-5 h-5" />
                 </button>
               </div>
             </div>
             <img
               src={zoomedLayout.imageUrl}
               alt={zoomedLayout.label}
               onClick={e => e.stopPropagation()}
               className="max-h-[82vh] max-w-full rounded-xl bg-white border border-white/15 object-contain shadow-2xl"
             />
           </div>
         )}
         {arLayout && (
           <ARTerrainOverlay
             isOpen
             label={arLayout.label}
             imageUrl={arLayout.imageUrl}
             subtitle={
               match.p1ForceDisposition && match.p2ForceDisposition
                 ? `${match.p1ForceDisposition} vs ${match.p2ForceDisposition}`
                 : undefined
             }
             onClose={() => setArLayout(null)}
           />
         )}
      </div>
    );
  };

  const toggleBracketView = (tourneyId: string) => {
    setBracketViews(prev => ({ ...prev, [tourneyId]: !prev[tourneyId] }));
  };

  const renderTournamentBracket = (matches: HistoricalMatch[]) => {
    const hasMetadata = matches.some(m => m.roundIndex !== undefined);
    if (!hasMetadata) return <div className="text-slate-400 text-xs">Metadata missing for this tournament. Bracket view unavailable.</div>;

    const renderSection = (title: string, sectionMatches: HistoricalMatch[]) => {
      if (sectionMatches.length === 0) return null;
      const rounds = Array.from(new Set(sectionMatches.map(m => m.roundIndex))).sort((a, b) => (a || 0) - (b || 0));
      
      return (
        <div className="mb-6 overflow-x-auto">
          <h3 className="text-white font-display text-sm font-bold uppercase tracking-wide mb-3 pb-1.5 border-b border-white/10">{title}</h3>
          <div className="flex gap-4 min-w-max pb-4">
            {rounds.map((roundIdx, displayIdx) => {
              const roundMatches = sectionMatches.filter(m => m.roundIndex === roundIdx);
              return (
                <div key={roundIdx} className="flex flex-col gap-3 w-52">
                  <div className="text-xs text-slate-400 font-medium text-center bg-war-surface py-1.5 rounded-lg border border-white/5">Round {displayIdx + 1}</div>
                  {roundMatches.map(m => {
                    const s1 = getScore(m, 'p1');
                    const s2 = getScore(m, 'p2');
                    return (
                      <div 
                        key={m.id} 
                        onClick={() => setSelectedMatch(m)}
                        className="bg-war-surface border border-white/10 p-3 rounded-xl hover:border-white/25 transition-colors cursor-pointer"
                      >
                        <div className={`text-xs flex justify-between items-center gap-2 ${s1 > s2 ? 'text-emerald-400 font-semibold' : 'text-slate-300'}`}>
                          <span className="truncate">{m.player1}</span>
                          <span className="font-mono tabular-nums">{s1}</span>
                        </div>
                        <div className="h-px bg-white/10 my-2"></div>
                        <div className={`text-xs flex justify-between items-center gap-2 ${s2 > s1 ? 'text-emerald-400 font-semibold' : 'text-slate-300'}`}>
                          <span className="truncate">{m.player2}</span>
                          <span className="font-mono tabular-nums">{s2}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      );
    };

    return (
      <div>
        {renderSection("Winners Bracket", matches.filter(m => m.bracketType === 'winner' || !m.bracketType))}
        {renderSection("Losers Bracket", matches.filter(m => m.bracketType === 'loser'))}
        {renderSection("Finals", matches.filter(m => m.bracketType === 'final'))}
      </div>
    );
  };

  return (
    <div className="h-[100dvh] w-full bg-war-dark text-slate-100 flex flex-col overflow-hidden">
      {selectedMatch && <ScorecardModal match={selectedMatch} onClose={() => setSelectedMatch(null)} />}

      <header className="shrink-0 bg-war-dark/95 backdrop-blur border-b border-white/10 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 sm:py-0 sm:h-14 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-wider uppercase text-white whitespace-nowrap">
              BATTLE<span className="text-war-red">LOGS</span>
            </h1>
            <span className="hidden sm:inline-block text-[11px] font-mono text-slate-500 whitespace-nowrap">
              {isDemoMode() ? 'DEMO' : 'SHEETS'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <EditionSwitch value={editionFilter} onChange={setEditionFilter} includeAll compact />
            <FullscreenButton />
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
              onClick={() => navigate('/')}
              className="px-2.5 py-1 min-h-[34px] rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap"
            >
              &larr; Match
            </button>
          </div>
        </div>
      </header>

      <div className="shrink-0 border-b border-white/10 bg-war-panel/60">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'leaderboard', label: 'Winrates' },
            { id: 'logs', label: 'History' },
            { id: 'matchups', label: 'Matchups' },
            { id: 'tournaments', label: 'Tournaments' },
            { id: 'analysis', label: 'Player Avg' },
            { id: 'game', label: 'Match Replay' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id as any)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                view === tab.id
                  ? 'bg-war-red text-white'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <main className="flex-1 overflow-y-auto overscroll-y-contain">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 pb-12">
      {loading ? (
        <div className="text-center text-slate-400 text-sm py-20">Loading match history...</div>
      ) : error ? (
        <div className="text-center mt-12 p-6 bg-war-panel border border-red-500/30 rounded-xl max-w-lg mx-auto space-y-3">
          <p className="text-red-400 font-display text-xl font-bold">Connection Failed</p>
          <p className="text-slate-400 text-sm">{error}</p>
          <Button onClick={loadData} variant="primary">Retry Connection</Button>
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* WINRATES VIEW */}
          {view === 'leaderboard' && (
              <div className="bg-war-panel border border-white/10 rounded-xl p-4 sm:p-6">
                 <div className="flex flex-col md:flex-row justify-between md:items-center mb-4 border-b border-white/10 pb-4 gap-3">
                   <h2 className="text-xl font-display font-bold tracking-wide text-white">
                     Leaderboard
                   </h2>
                   <div className="flex flex-wrap gap-2">
                     <div className="flex gap-1 bg-war-dark p-1 rounded-lg border border-white/10">
                       {['all', '2000', 'sub2000'].map(f => (
                         <button 
                            key={f}
                            type="button"
                            onClick={() => setWinrateFilter(f as any)} 
                            className={`text-xs min-h-[34px] px-2.5 rounded-md transition-colors font-medium whitespace-nowrap ${winrateFilter === f ? 'bg-war-red text-white' : 'text-slate-400 hover:text-white'}`}
                         >
                           {f === 'all' ? 'All Pts' : f === '2000' ? '2000' : '<2000'}
                         </button>
                       ))}
                     </div>
                     <div className="flex gap-1 bg-war-dark p-1 rounded-lg border border-white/10">
                       {['all', 'Tournament', 'Colosseum'].map(f => (
                         <button 
                            key={f}
                            type="button"
                            onClick={() => setGameModeFilter(f as any)} 
                            className={`text-xs min-h-[34px] px-2.5 rounded-md transition-colors font-medium whitespace-nowrap ${gameModeFilter === f ? 'bg-war-red text-white' : 'text-slate-400 hover:text-white'}`}
                         >
                           {f === 'all' ? 'All Modes' : f}
                         </button>
                       ))}
                     </div>
                   </div>
                 </div>

                 <div className="overflow-x-auto">
                   <table className="w-full text-left border-collapse">
                     <thead>
                       <tr className="text-slate-400 text-xs font-medium border-b border-white/10">
                         <th className="py-3 px-3">Player</th>
                         <th className="py-3 px-3">Army</th>
                         <th className="py-3 px-3 text-center">Games</th>
                         <th className="py-3 px-3 text-center">W / L / D</th>
                         <th className="py-3 px-3 text-right">Win %</th>
                       </tr>
                     </thead>
                     <tbody>
                       {winrates.length === 0 ? (
                         <tr><td colSpan={5} className="p-6 text-center text-slate-500 text-sm">No matches found for this category.</td></tr>
                       ) : winrates.map((stat, idx) => (
                         <tr key={idx} className="border-b border-white/5 hover:bg-white/[0.03] transition-colors text-sm text-slate-300">
                           <td className="py-3 px-3 font-semibold text-white">{stat.player}</td>
                           <td className="py-3 px-3 text-slate-400">{stat.army}</td>
                           <td className="py-3 px-3 text-center font-mono tabular-nums">{stat.total}</td>
                           <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-400">
                             <span className="text-emerald-400">{stat.wins}</span> / <span className="text-red-400">{stat.losses}</span> / {stat.draws}
                           </td>
                           <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-white">
                             {stat.rate.toFixed(1)}%
                           </td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                 </div>
              </div>
          )}

          {/* TOURNAMENTS VIEW */}
          {view === 'tournaments' && (
              <div className="space-y-4">
                 {tournamentGroups.length === 0 ? (
                    <div className="bg-war-panel border border-white/10 rounded-xl p-10 text-center text-slate-400 text-sm">No tournament games found.</div>
                 ) : (
                    tournamentGroups.map(group => {
                        const isBracketView = bracketViews[group.id];
                        return (
                        <div key={group.id} className="bg-war-panel border border-white/10 rounded-xl p-4 sm:p-6">
                           <div className="flex justify-between items-center mb-4 border-b border-white/10 pb-3 gap-2">
                              <h2 className="text-lg sm:text-xl font-display font-bold text-white truncate">
                                Tournament: <span className="text-war-red">{group.id.split('_')[0]}</span>
                              </h2>
                              <button 
                                type="button"
                                onClick={() => toggleBracketView(group.id)}
                                className={`text-xs min-h-[36px] px-3 rounded-lg font-medium transition-colors whitespace-nowrap ${isBracketView ? 'bg-war-red text-white' : 'bg-war-surface text-slate-300 border border-white/10 hover:text-white'}`}
                              >
                                {isBracketView ? 'List View' : 'Bracket View'}
                              </button>
                           </div>
                           
                           {isBracketView ? (
                             renderTournamentBracket(group.matches)
                           ) : (
                             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {group.matches.map(m => {
                                  const s1 = getScore(m, 'p1');
                                  const s2 = getScore(m, 'p2');
                                  return (
                                    <div key={m.id} className="bg-war-surface p-3.5 rounded-xl border border-white/10 hover:border-white/25 cursor-pointer transition-colors" onClick={() => setSelectedMatch(m)}>
                                       <div className="text-xs text-slate-400 mb-2 flex justify-between items-center font-mono tabular-nums">
                                          <span>{new Date(m.date).toLocaleDateString()}</span>
                                          {m.gameMode && (
                                            <span className="text-[11px] font-sans text-slate-300">
                                              {m.gameMode}
                                            </span>
                                          )}
                                       </div>
                                       <div className="flex justify-between items-center text-sm gap-2">
                                          <span className={`truncate ${s1 > s2 ? 'text-emerald-400 font-semibold' : 'text-slate-300'}`}>
                                            {m.player1} <span className="font-mono tabular-nums">({s1})</span>
                                          </span>
                                          <span className="text-slate-500 text-xs shrink-0">vs</span>
                                          <span className={`truncate text-right ${s2 > s1 ? 'text-emerald-400 font-semibold' : 'text-slate-300'}`}>
                                            {m.player2} <span className="font-mono tabular-nums">({s2})</span>
                                          </span>
                                       </div>
                                    </div>
                                  );
                                })}
                             </div>
                           )}
                        </div>
                      )})
                 )}
              </div>
          )}

          {/* MATCHUPS VIEW */}
          {view === 'matchups' && (
              <div className="space-y-4">
                 <div className="bg-war-panel border border-white/10 rounded-xl p-4 sm:p-6">
                    <div className="flex flex-col md:flex-row justify-between md:items-center gap-3 mb-6 border-b border-white/10 pb-4">
                       <h2 className="text-xl font-display font-bold text-white">Player Matchups</h2>
                       <div className="flex flex-wrap gap-2 items-center">
                          <div className="flex gap-1 bg-war-dark p-1 rounded-lg border border-white/10">
                            {['all', '2000', 'sub2000'].map(f => (
                              <button 
                                 key={f}
                                 type="button"
                                 onClick={() => setWinrateFilter(f as any)} 
                                 className={`text-xs min-h-[34px] px-2.5 rounded-md transition-colors font-medium whitespace-nowrap ${winrateFilter === f ? 'bg-war-red text-white' : 'text-slate-400 hover:text-white'}`}
                              >
                                {f === 'all' ? 'All Pts' : f === '2000' ? '2000' : '<2000'}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-1 bg-war-dark p-1 rounded-lg border border-white/10">
                            {['all', 'Tournament', 'Colosseum'].map(f => (
                              <button 
                                 key={f}
                                 type="button"
                                 onClick={() => setGameModeFilter(f as any)} 
                                 className={`text-xs min-h-[34px] px-2.5 rounded-md transition-colors font-medium whitespace-nowrap ${gameModeFilter === f ? 'bg-war-red text-white' : 'text-slate-400 hover:text-white'}`}
                              >
                                {f === 'all' ? 'All Modes' : f}
                              </button>
                            ))}
                          </div>
                          <select 
                            value={matchupPlayer}
                            onChange={(e) => setMatchupPlayer(e.target.value)}
                            className="bg-war-surface border border-white/10 text-white text-xs rounded-lg px-3 min-h-[40px] focus:outline-none focus:border-war-red"
                          >
                             <option value="all">All Players</option>
                             {allPlayersList.map(p => (
                               <option key={p} value={p}>{p}</option>
                             ))}
                          </select>
                       </div>
                    </div>

                    <div className="space-y-4">
                       {Object.keys(playerMatchups).length === 0 ? (
                         <div className="text-center text-slate-500 text-sm py-10">No matches recorded yet.</div>
                       ) : (
                         Object.entries(playerMatchups)
                           .filter(([player]) => matchupPlayer === 'all' || player === matchupPlayer)
                           .sort(([a], [b]) => a.localeCompare(b))
                           .map(([player, opponents]) => (
                             <div key={player} className="bg-war-surface rounded-xl border border-white/10 overflow-hidden">
                                <div className="bg-war-dark/50 px-4 py-2.5 border-b border-white/10 flex justify-between items-center">
                                   <h3 className="text-white font-display text-base font-bold tracking-wide">{player}</h3>
                                   <span className="text-xs text-slate-400">Head-to-Head</span>
                                </div>
                                <div className="overflow-x-auto">
                                   <table className="w-full text-left border-collapse">
                                      <thead>
                                         <tr className="text-slate-400 text-xs font-medium border-b border-white/10">
                                            <th className="py-2.5 px-3">Opponent</th>
                                            <th className="py-2.5 px-3 text-center">Played</th>
                                            <th className="py-2.5 px-3 text-center">W</th>
                                            <th className="py-2.5 px-3 text-center">D</th>
                                            <th className="py-2.5 px-3 text-center">L</th>
                                            <th className="py-2.5 px-3 text-right">Win %</th>
                                         </tr>
                                      </thead>
                                      <tbody>
                                         {Object.entries(opponents)
                                           .sort(([, a], [, b]) => b.total - a.total)
                                           .map(([opponent, stats]) => {
                                             const winRate = ((stats.wins / stats.total) * 100).toFixed(1);
                                             return (
                                               <tr key={opponent} className="border-b border-white/5 hover:bg-white/[0.03] transition-colors text-xs sm:text-sm text-slate-300">
                                                  <td className="py-2.5 px-3 font-medium text-white">{opponent}</td>
                                                  <td className="py-2.5 px-3 text-center font-mono tabular-nums">{stats.total}</td>
                                                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-emerald-400">{stats.wins}</td>
                                                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">{stats.draws}</td>
                                                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-red-400">{stats.losses}</td>
                                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-white">{winRate}%</td>
                                               </tr>
                                             );
                                           })}
                                      </tbody>
                                   </table>
                                </div>
                             </div>
                           ))
                       )}
                    </div>
                 </div>
              </div>
          )}

          {/* MATCH LOGS */}
          {view === 'logs' && (
              <div className="space-y-3">
                 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                   <h2 className="text-xl font-display font-bold text-white">Full Match History</h2>
                   <span className="text-xs font-mono text-slate-400 tabular-nums">
                     Showing {editionMatches.length} {editionFilter === 'all' ? 'total' : editionFilter} match{editionMatches.length === 1 ? '' : 'es'}
                   </span>
                 </div>
                 {editionMatches.length === 0 ? (
                   <div className="bg-war-panel border border-white/10 rounded-xl p-10 text-center text-slate-400 text-sm">No matches found.</div>
                 ) : (
                 editionMatches.map((m) => {
                   const s1 = getScore(m, 'p1');
                   const s2 = getScore(m, 'p2');
                   const canViewScorecard = m.rawRounds && m.rawRounds.length > 0;
                   const matchEdition = m.edition || '10th';
                   
                   return (
                   <div key={m.id} className="bg-war-panel border border-white/10 rounded-xl p-4 space-y-3 hover:border-white/20 transition-colors">
                      <div className="text-xs text-slate-400 flex flex-wrap justify-between gap-2">
                         <div className="flex gap-2 items-center font-mono tabular-nums">
                           <span>{new Date(m.date).toLocaleDateString()}</span>
                           <span aria-hidden="true">·</span>
                           <span className={matchEdition === '11th' ? 'text-war-red font-semibold' : 'text-slate-200 font-semibold'}>{matchEdition}</span>
                           {m.gameMode && (
                             <>
                               <span aria-hidden="true">·</span>
                               <span className="font-sans text-slate-300">{m.gameMode}</span>
                             </>
                           )}
                         </div>
                         <span className="font-medium text-white tabular-nums">
                           {m.mission} <span className="text-slate-400 font-mono text-[11px] ml-1">({m.points} pts)</span>
                         </span>
                      </div>
                      <div className="flex justify-between items-center bg-war-surface border border-white/5 p-3 rounded-xl gap-2">
                         <div className={`flex-1 text-center min-w-0 ${s1 > s2 ? 'text-emerald-400' : 'text-slate-300'}`}>
                            <div className="text-sm font-semibold truncate">{m.player1}</div>
                            <div className="text-xs text-slate-400 truncate mt-0.5">
                              {m.p1Role ? `${m.p1Role} · ` : ''}{m.army1}{m.p1ForceDisposition ? ` · ${m.p1ForceDisposition}` : ''}
                            </div>
                            <div className="text-2xl font-display font-bold tabular-nums mt-1">{s1}</div>
                         </div>
                         <div className="px-2 text-slate-500 text-xs uppercase font-medium shrink-0">vs</div>
                         <div className={`flex-1 text-center min-w-0 ${s2 > s1 ? 'text-emerald-400' : 'text-slate-300'}`}>
                            <div className="text-sm font-semibold truncate">{m.player2}</div>
                            <div className="text-xs text-slate-400 truncate mt-0.5">
                              {m.p2Role ? `${m.p2Role} · ` : ''}{m.army2}{m.p2ForceDisposition ? ` · ${m.p2ForceDisposition}` : ''}
                            </div>
                            <div className="text-2xl font-display font-bold tabular-nums mt-1">{s2}</div>
                         </div>
                      </div>
                      {canViewScorecard && (
                         <div className="flex justify-end gap-2">
                            <button 
                              type="button"
                              onClick={() => setSelectedMatch(m)}
                              className="min-h-[38px] text-xs font-medium text-slate-200 hover:text-white transition-colors px-3.5 bg-war-surface border border-white/10 hover:border-white/25 rounded-lg whitespace-nowrap"
                            >
                              View Scorecard
                            </button>
                            <button 
                              type="button"
                              onClick={() => navigate('/', { state: { editMatch: m } })}
                              className="min-h-[38px] text-xs font-medium text-red-400 hover:text-red-300 transition-colors px-3.5 bg-war-surface border border-white/10 hover:border-red-500/40 rounded-lg whitespace-nowrap"
                            >
                              Edit Match
                            </button>
                         </div>
                      )}
                   </div>
                 )}))}
              </div>
          )}

          {/* PLAYER AVERAGE ANALYSIS */}
          {view === 'analysis' && (
             <div className="bg-war-panel border border-white/10 rounded-xl p-4 sm:p-6 min-h-[460px]">
                <h2 className="text-xl font-display font-bold text-white mb-5">Player Average Performance</h2>
                <div className="mb-6 max-w-xs">
                   <Select 
                      options={allPlayers.map(p => ({ label: p, value: p }))} 
                      value={selectedPlayer}
                      onChange={e => setSelectedPlayer(e.target.value)}
                      placeholder="Select Player to Analyze"
                   />
                </div>
                
                {selectedPlayer && playerAverageData.length > 0 ? (
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={playerAverageData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="round" stroke="#94A3B8" tick={{ fontSize: 11 }} />
                        <YAxis stroke="#94A3B8" tick={{ fontSize: 11 }} label={{ value: 'VP (Cumulative)', angle: -90, position: 'insideLeft', fill:'#94A3B8', fontSize: 11 }}/>
                        <Tooltip contentStyle={{ backgroundColor: '#13161C', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Line type="monotone" dataKey="Total" stroke="#FFFFFF" strokeWidth={2.5} />
                        <Line type="monotone" dataKey="Primary" stroke="#EF4444" strokeWidth={2} />
                        <Line type="monotone" dataKey="Secondary" stroke="#3B82F6" strokeWidth={2} />
                        <Line type="monotone" dataKey="Challenger" stroke="#F59E0B" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                    <p className="text-center text-xs text-slate-400 mt-4">Cumulative Average VP over 5 rounds.</p>
                  </div>
                ) : (
                  <div className="text-center text-slate-500 text-sm mt-20">Select a player with recorded games to see analysis.</div>
                )}
             </div>
          )}

          {/* SINGLE GAME ANALYSIS */}
          {view === 'game' && (
             <div className="bg-war-panel border border-white/10 rounded-xl p-4 sm:p-6 min-h-[460px]">
                <h2 className="text-xl font-display font-bold text-white mb-5">Match Replay</h2>
                <div className="mb-6 max-w-md">
                   <Select 
                      options={allGameOptions} 
                      value={selectedGameId}
                      onChange={e => setSelectedGameId(e.target.value)}
                      placeholder="Select a Match"
                   />
                </div>
                
                {singleGameData ? (
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={singleGameData.data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="round" stroke="#94A3B8" tick={{ fontSize: 11 }} />
                        <YAxis stroke="#94A3B8" tick={{ fontSize: 11 }} label={{ value: 'VP', angle: -90, position: 'insideLeft', fill:'#94A3B8', fontSize: 11 }} />
                        <Tooltip contentStyle={{ backgroundColor: '#13161C', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', fontSize: '12px' }} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Line type="monotone" dataKey={singleGameData.p1} stroke="#EF4444" strokeWidth={2.5} dot={{r:5}} />
                        <Line type="monotone" dataKey={singleGameData.p2} stroke="#3B82F6" strokeWidth={2.5} dot={{r:5}} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="text-center text-slate-500 text-sm mt-20">Select a match to view the scoring timeline.</div>
                )}
             </div>
          )}

        </div>
      )}
        </div>
      </main>

      <SheetSettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        onSettingsChanged={() => setReRenderTrigger(prev => prev + 1)}
      />
    </div>
  );
};

