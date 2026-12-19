import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { MatchState } from '../types';
import { getEditionRules, capRoundPrimary, capRoundSecondary, getPlayerRoundSecondaryRaw } from '../constants';

interface MatchGraphsProps {
  matchData: MatchState;
}

export const MatchGraphs: React.FC<MatchGraphsProps> = ({ matchData }) => {
  const rules = getEditionRules(matchData.edition);
  const p1BattleReady = rules.supportsBattleReady && matchData.p1BattleReady ? 10 : 0;
  const p2BattleReady = rules.supportsBattleReady && matchData.p2BattleReady ? 10 : 0;

  let p1PrimarySum = 0;
  let p1SecondarySum = 0;
  let p1ChallengerSum = 0;
  let p2PrimarySum = 0;
  let p2SecondarySum = 0;
  let p2ChallengerSum = 0;

  const p1Eob = matchData.edition === '11th' ? Math.max(0, Number(matchData.p1PrimaryEndOfBattle) || 0) : 0;
  const p2Eob = matchData.edition === '11th' ? Math.max(0, Number(matchData.p2PrimaryEndOfBattle) || 0) : 0;

  const data = matchData.rounds.map(r => {
    const p1RoundPrim = capRoundPrimary(r.p1.primary, matchData.edition);
    const p2RoundPrim = capRoundPrimary(r.p2.primary, matchData.edition);
    const p1RoundEob = r.roundNumber === 5 ? p1Eob : 0;
    const p2RoundEob = r.roundNumber === 5 ? p2Eob : 0;
    const p1RoundSec = capRoundSecondary(
      getPlayerRoundSecondaryRaw(r.p1),
      matchData.edition
    );
    const p2RoundSec = capRoundSecondary(
      getPlayerRoundSecondaryRaw(r.p2),
      matchData.edition
    );

    const p1RoundTotal = p1RoundPrim + p1RoundEob + p1RoundSec + r.p1.challenger;
    const p2RoundTotal = p2RoundPrim + p2RoundEob + p2RoundSec + r.p2.challenger;

    p1PrimarySum += p1RoundPrim + p1RoundEob;
    p1SecondarySum += p1RoundSec;
    p1ChallengerSum += r.p1.challenger;

    p2PrimarySum += p2RoundPrim + p2RoundEob;
    p2SecondarySum += p2RoundSec;
    p2ChallengerSum += r.p2.challenger;

    return {
      round: `R${r.roundNumber}`,
      [matchData.player1 || 'P1']: p1RoundTotal,
      [matchData.player2 || 'P2']: p2RoundTotal,
      p1Cum: Math.min(rules.primaryCap, p1PrimarySum) + Math.min(rules.secondaryCap, p1SecondarySum) + p1ChallengerSum + p1BattleReady,
      p2Cum: Math.min(rules.primaryCap, p2PrimarySum) + Math.min(rules.secondaryCap, p2SecondarySum) + p2ChallengerSum + p2BattleReady
    };
  });

  const p1Name = matchData.player1 || 'Player 1';
  const p2Name = matchData.player2 || 'Player 2';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3">
      <div className="bg-war-panel p-4 rounded-xl border border-white/10">
        <h3 className="text-slate-300 font-display text-sm font-semibold tracking-wide uppercase mb-3">
          Total Victory Points
        </h3>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <defs>
                <linearGradient id="colorP1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EF4444" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorP2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="round" stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#13161C', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                itemStyle={{ color: '#F1F5F9', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="p1Cum"
                name={p1Name}
                stroke="#EF4444"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorP1)"
              />
              <Area
                type="monotone"
                dataKey="p2Cum"
                name={p2Name}
                stroke="#3B82F6"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorP2)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-war-panel p-4 rounded-xl border border-white/10">
        <h3 className="text-slate-300 font-display text-sm font-semibold tracking-wide uppercase mb-3">
          Points Per Round
        </h3>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="round" stroke="#64748B" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#13161C', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                itemStyle={{ color: '#F1F5F9', fontSize: '12px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line type="monotone" dataKey={p1Name} stroke="#EF4444" strokeWidth={2} dot={{ r: 3.5 }} />
              <Line type="monotone" dataKey={p2Name} stroke="#3B82F6" strokeWidth={2} dot={{ r: 3.5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};