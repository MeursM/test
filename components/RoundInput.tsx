import React, { useMemo, useState, useEffect } from 'react';
import { PlayerRoundData, ArmyData, ScoringRule, Edition, PlayerRole } from '../types';
import { DETACHMENT_STRATAGEMS, PRIMARY_SCORING, getEditionRules, capRoundSecondary } from '../constants';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import { ChevronDown, Check, Search } from 'lucide-react';

interface RoundInputProps {
  edition: Edition;
  playerRole: PlayerRole;
  battleReady?: boolean;
  playerData: PlayerRoundData;
  playerName: string;
  armyData?: ArmyData;
  detachmentName: string;
  roundNumber: number;
  primaryMission: string;
  onChange: (newData: PlayerRoundData) => void;
  isPlayer2?: boolean;
  startingCp: number;
  priorPrimary: number;
  priorSecondary: number;
  scoredSecondaries: string[];
}

const ScoreControl: React.FC<{
  label: string;
  value: number;
  rule: ScoringRule;
  onChange: (val: number) => void;
}> = ({ label, value, rule, onChange }) => {
  const [manualSelection, setManualSelection] = useState<Map<number, number[]> | null>(null);

  useEffect(() => {
    if (manualSelection) {
      let sum = 0;
      const groups = rule.groups || (rule.buttons ? [{ buttons: rule.buttons }] : []);
      manualSelection.forEach((indices, gIdx) => {
        if (groups[gIdx]) {
          let gSum = 0;
          indices.forEach(i => (gSum += groups[gIdx].buttons[i]));
          if (groups[gIdx].max && gSum > groups[gIdx].max!) gSum = groups[gIdx].max!;
          sum += gSum;
        }
      });
      if (rule.max && sum > rule.max) sum = rule.max;

      if (sum !== value) {
        setManualSelection(null);
      }
    }
  }, [value, rule, manualSelection]);

  const handleInc = (delta: number) => {
    const next = value + delta;
    if (next < 0) return;
    if (rule.max && next > rule.max) return;
    onChange(next);
  };

  const activeIndices = useMemo<Map<number, number[]>>(() => {
    if (manualSelection) return manualSelection;
    if (rule.type !== 'additive') return new Map<number, number[]>();

    const target = value;
    const groups = rule.groups || (rule.buttons ? [{ buttons: rule.buttons }] : []);

    const solve = (gIdx: number, currentScore: number, state: Map<number, number[]>): Map<number, number[]> | null => {
      if (currentScore === target) return state;
      if (gIdx >= groups.length) return null;

      const group = groups[gIdx];
      const buttons = group.buttons;
      const n = buttons.length;
      const combinations: { indices: number[]; sum: number }[] = [];

      for (let i = 0; i < 1 << n; i++) {
        const indices: number[] = [];
        let sum = 0;
        for (let j = 0; j < n; j++) {
          if ((i >> j) & 1) {
            indices.push(j);
            sum += buttons[j];
          }
        }
        if (group.max && sum > group.max) sum = group.max;
        combinations.push({ indices, sum });
      }

      combinations.sort((a, b) => b.sum - a.sum);

      for (const combo of combinations) {
        if (currentScore + combo.sum > target) continue;
        const newState = new Map(state);
        newState.set(gIdx, combo.indices);
        if (currentScore + combo.sum === target) return newState;
        const result = solve(gIdx + 1, currentScore + combo.sum, newState);
        if (result) return result;
      }

      return null;
    };

    return solve(0, 0, new Map()) || new Map();
  }, [value, rule, manualSelection]);

  const handleAdditiveToggle = (groupIndex: number, buttonIndex: number, isActive: boolean) => {
    const groups = rule.groups || (rule.buttons ? [{ buttons: rule.buttons }] : []);
    const nextState = new Map<number, number[]>(activeIndices);

    const currentGroupIndices = [...(nextState.get(groupIndex) || [])];
    if (isActive) {
      const idx = currentGroupIndices.indexOf(buttonIndex);
      if (idx > -1) currentGroupIndices.splice(idx, 1);
    } else {
      currentGroupIndices.push(buttonIndex);
    }
    nextState.set(groupIndex, currentGroupIndices);

    let totalScore = 0;
    nextState.forEach((indices, gIdx) => {
      const grp = groups[gIdx];
      let groupSum = 0;
      indices.forEach(i => (groupSum += grp.buttons[i]));
      if (grp.max && groupSum > grp.max) groupSum = grp.max;
      totalScore += groupSum;
    });

    if (rule.max && totalScore > rule.max) totalScore = rule.max;

    setManualSelection(nextState);
    onChange(totalScore);
  };

  const renderGroups = rule.groups || (rule.buttons ? [{ buttons: rule.buttons }] : []);

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex justify-between items-baseline">
        <span className="text-slate-300 text-xs font-medium">{label}</span>
        {rule.type === 'additive' && (
          <span className="text-white font-mono tabular-nums font-semibold text-sm">
            {value}
            {rule.max ? <span className="text-slate-500">/{rule.max}</span> : ''}
          </span>
        )}
      </div>

      {(rule.type === 'tiered' || rule.type === 'fixed') && rule.options && (
        <div className="flex gap-1.5 flex-wrap">
          {rule.options.map(opt => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`flex-1 py-2 px-2 rounded-lg text-sm font-mono tabular-nums font-semibold border transition-colors min-w-[44px] min-h-[44px] active:scale-[0.98] ${
                value === opt
                  ? 'bg-war-red border-war-red text-white'
                  : 'bg-war-surface border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      )}

      {rule.type === 'additive' && (
        <div className="flex flex-col gap-2.5">
          {renderGroups.map((grp, gIdx) => (
            <div key={gIdx} className="flex flex-col gap-1.5">
              {grp.label && (
                <span className="text-[11px] text-slate-400">
                  {grp.label} {grp.max ? `(Max ${grp.max})` : ''}
                </span>
              )}
              <div className="flex flex-wrap gap-1.5">
                {grp.buttons.map((btn, bIdx) => {
                  const isActive = activeIndices.get(gIdx)?.includes(bIdx);
                  return (
                    <button
                      key={bIdx}
                      type="button"
                      onClick={() => handleAdditiveToggle(gIdx, bIdx, !!isActive)}
                      className={`min-w-[44px] min-h-[44px] px-3 rounded-lg font-mono tabular-nums font-semibold text-sm transition-colors active:scale-[0.97] border ${
                        isActive
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-war-surface border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      +{btn}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {value > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setManualSelection(null);
                  onChange(0);
                }}
                className="text-xs text-slate-400 hover:text-war-red transition-colors py-1 px-2"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}

      {rule.type === 'cumulative' && (
        <div className="flex items-center gap-2 bg-war-surface rounded-lg border border-white/10 p-1">
          <button
            type="button"
            onClick={() => handleInc(-(rule.increment || 1))}
            className="w-11 h-11 bg-war-panel rounded-md hover:bg-white/10 text-white font-bold"
          >
            -
          </button>
          <div className="flex-1 text-center font-mono tabular-nums font-bold text-white text-lg">
            {value}
          </div>
          <button
            type="button"
            onClick={() => handleInc(rule.increment || 1)}
            className="w-11 h-11 bg-war-panel rounded-md hover:bg-white/10 text-white font-bold"
          >
            +
          </button>
        </div>
      )}

      {rule.type === 'manual' && (
        <input
          type="number"
          value={value}
          onChange={e => onChange(parseInt(e.target.value) || 0)}
          className="bg-war-surface border border-white/10 rounded-lg px-3 py-2.5 min-h-[44px] text-white font-mono tabular-nums w-full"
        />
      )}
    </div>
  );
};

export const RoundInput: React.FC<RoundInputProps> = ({
  edition,
  playerRole,
  battleReady,
  playerData,
  playerName,
  armyData,
  detachmentName,
  primaryMission,
  onChange,
  isPlayer2,
  startingCp,
  priorPrimary,
  priorSecondary,
  roundNumber,
  scoredSecondaries
}) => {
  const rules = getEditionRules(edition);

  const [isCpOpen, setIsCpOpen] = useState(false);
  const [isStratagemsOpen, setIsStratagemsOpen] = useState(false);
  const [stratagemFilter, setStratagemFilter] = useState('');

  const detachmentStratagems = useMemo(() => {
    return DETACHMENT_STRATAGEMS[detachmentName] || [];
  }, [detachmentName]);

  const filteredCoreStratagems = useMemo(() => {
    const q = stratagemFilter.trim().toLowerCase();
    if (!q) return rules.coreStratagems;
    return rules.coreStratagems.filter(s => s.name.toLowerCase().includes(q));
  }, [rules.coreStratagems, stratagemFilter]);

  const filteredDetachmentStratagems = useMemo(() => {
    const q = stratagemFilter.trim().toLowerCase();
    if (!q) return detachmentStratagems;
    return detachmentStratagems.filter(s => s.name.toLowerCase().includes(q));
  }, [detachmentStratagems, stratagemFilter]);

  const secondaryOptions = useMemo(() => {
    return rules.secondaries.map(s => {
      const isRestrictedInR1 = roundNumber === 1 && rules.r1Restricted.includes(s);
      const isAlreadyScored = scoredSecondaries.includes(s);

      return {
        label: isAlreadyScored ? `(Scored) ${s}` : isRestrictedInR1 ? `(R1 N/A) ${s}` : s,
        value: s,
        disabled: isRestrictedInR1 || isAlreadyScored
      };
    });
  }, [rules, roundNumber, scoredSecondaries]);

  const primaryRule = PRIMARY_SCORING[primaryMission] || PRIMARY_SCORING['default'];

  const getSecondaryRule = (name: string): ScoringRule => {
    return rules.secondaryScoring[name] || { type: 'manual' };
  };

  const updateField = (field: keyof PlayerRoundData, value: any) => {
    onChange({ ...playerData, [field]: value });
  };

  const handleStratagemToggle = (stratName: string, cost: number) => {
    let newStratagems = [...playerData.stratagems];
    let newCost = playerData.cpUsed;

    if (newStratagems.includes(stratName)) {
      newStratagems = newStratagems.filter(s => s !== stratName);
      newCost -= cost;
    } else {
      newStratagems.push(stratName);
      newCost += cost;
    }
    onChange({ ...playerData, stratagems: newStratagems, cpUsed: Math.max(0, newCost) });
  };

  const roundCpEarned =
    (playerData.cpEarnedTurn1 ? 1 : 0) +
    (playerData.cpEarnedTurn2 ? 1 : 0) +
    (playerData.cpGainedTurn1 ? 1 : 0) +
    (playerData.cpGainedTurn2 ? 1 : 0) +
    playerData.cpEarnedArmy.reduce((a, b) => a + parseFloat(b || '0'), 0);

  const currentCp = startingCp + roundCpEarned - playerData.cpUsed;

  const totalPrimary = priorPrimary + playerData.primary;
  const cappedPrimary = Math.min(rules.primaryCap, totalPrimary);

  const rawRoundSecondary = playerData.secondary1_pts + playerData.secondary2_pts + (playerData.secondary3_pts || 0);
  const cappedRoundSec = capRoundSecondary(rawRoundSecondary, edition);
  const totalSecondary = priorSecondary + cappedRoundSec;
  const cappedSecondary = Math.min(rules.secondaryCap, totalSecondary);

  const isAttacker = playerRole === 'Attacker';
  const accentText = isAttacker ? 'text-red-400' : 'text-blue-400';

  const renderStratagemRow = (strat: { name: string; cost: number }) => {
    const isSelected = playerData.stratagems.includes(strat.name);
    return (
      <button
        key={strat.name}
        type="button"
        onClick={() => handleStratagemToggle(strat.name, strat.cost)}
        className={`w-full min-h-[44px] px-3 py-2 rounded-lg text-left text-xs flex justify-between items-center gap-2 transition-colors border ${
          isSelected
            ? 'bg-war-red/20 border-war-red/60 text-white font-medium'
            : 'bg-war-dark/60 border-white/5 text-slate-300 hover:bg-white/5'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
              isSelected ? 'bg-war-red border-war-red text-white' : 'border-white/20 text-transparent'
            }`}
          >
            <Check className="w-3 h-3" />
          </span>
          <span className="truncate">{strat.name}</span>
        </span>
        <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
          {strat.cost} CP
        </span>
      </button>
    );
  };

  return (
    <div className="bg-war-panel rounded-xl border border-white/10 p-4 sm:p-5 space-y-5">
      {/* Header Scoreboard Strip */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
        <div className="min-w-0">
          <h3 className={`font-display text-xl font-bold tracking-wide leading-tight truncate ${accentText}`}>
            {playerName || (isPlayer2 ? 'Player 2' : 'Player 1')}
          </h3>
          <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
            <span>{edition === '11th' ? `${playerRole} Deck` : playerRole}</span>
            {detachmentName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{detachmentName}</span>
              </>
            )}
          </div>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-400 flex items-center gap-2.5 bg-war-dark/70 px-3 py-1.5 rounded-lg border border-white/5">
          <span>
            P <strong className="text-white">{cappedPrimary}</strong>/{rules.primaryCap}
          </span>
          <span className="text-white/15">·</span>
          <span>
            S <strong className="text-white">{cappedSecondary}</strong>/{rules.secondaryCap}
          </span>
          {rules.supportsBattleReady && battleReady && (
            <>
              <span className="text-white/15">·</span>
              <span className="text-emerald-400 font-semibold">+10</span>
            </>
          )}
          <span className="text-white/15">·</span>
          <span>
            CP{' '}
            <strong className={currentCp < 0 ? 'text-red-400' : 'text-emerald-400'}>
              {currentCp}
            </strong>
          </span>
        </div>
      </div>

      {/* Primary Mission Scoring */}
      <div>
        <ScoreControl
          label={`Primary · ${primaryMission || 'No Mission Selected'}`}
          value={playerData.primary}
          rule={primaryRule}
          onChange={val => updateField('primary', val)}
        />
      </div>

      {/* Secondary Objectives */}
      <div className="space-y-3 pt-2 border-t border-white/10">
        {rules.roundSecondaryCap !== null && rawRoundSecondary > rules.roundSecondaryCap && (
          <div className="text-xs font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Round secondary capped at {rules.roundSecondaryCap} VP (raw: {rawRoundSecondary} VP)
          </div>
        )}

        {/* Secondary 1 */}
        <div className="bg-war-dark/50 rounded-xl border border-white/5 p-3.5 space-y-3">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Select
                label="Secondary 1"
                options={secondaryOptions}
                placeholder="Select Secondary"
                value={playerData.secondary1_name}
                onChange={e => updateField('secondary1_name', e.target.value)}
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer px-2.5 min-h-[44px] rounded-lg border border-white/10 bg-war-surface shrink-0">
              <input
                type="checkbox"
                checked={playerData.secondary1_discarded || false}
                onChange={e => {
                  const isDiscarded = e.target.checked;
                  const cpChange = isDiscarded ? 1 : -1;
                  onChange({
                    ...playerData,
                    secondary1_discarded: isDiscarded,
                    cpUsed: Math.max(0, playerData.cpUsed + cpChange)
                  });
                }}
                className="accent-war-red h-4 w-4"
              />
              <span className="whitespace-nowrap">Discard</span>
            </label>
          </div>
          {playerData.secondary1_name && (
            <ScoreControl
              label="Points Scored"
              value={playerData.secondary1_pts}
              rule={getSecondaryRule(playerData.secondary1_name)}
              onChange={val => updateField('secondary1_pts', val)}
            />
          )}
        </div>

        {/* Secondary 2 */}
        <div className="bg-war-dark/50 rounded-xl border border-white/5 p-3.5 space-y-3">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Select
                label="Secondary 2"
                options={secondaryOptions}
                placeholder="Select Secondary"
                value={playerData.secondary2_name}
                onChange={e => updateField('secondary2_name', e.target.value)}
              />
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer px-2.5 min-h-[44px] rounded-lg border border-white/10 bg-war-surface shrink-0">
              <input
                type="checkbox"
                checked={playerData.secondary2_discarded || false}
                onChange={e => {
                  const isDiscarded = e.target.checked;
                  const cpChange = isDiscarded ? 1 : -1;
                  onChange({
                    ...playerData,
                    secondary2_discarded: isDiscarded,
                    cpUsed: Math.max(0, playerData.cpUsed + cpChange)
                  });
                }}
                className="accent-war-red h-4 w-4"
              />
              <span className="whitespace-nowrap">Discard</span>
            </label>
          </div>
          {playerData.secondary2_name && (
            <ScoreControl
              label="Points Scored"
              value={playerData.secondary2_pts}
              rule={getSecondaryRule(playerData.secondary2_name)}
              onChange={val => updateField('secondary2_pts', val)}
            />
          )}
        </div>

        {/* Secondary 3 (Redraw) */}
        {(playerData.secondary1_discarded || playerData.secondary2_discarded) && (
          <div className="bg-war-dark/50 rounded-xl border border-war-red/30 p-3.5 space-y-3">
            <Select
              label="Secondary 3 (Redraw)"
              options={secondaryOptions}
              placeholder="Select Redrawn Secondary"
              value={playerData.secondary3_name}
              onChange={e => updateField('secondary3_name', e.target.value)}
            />
            {playerData.secondary3_name && (
              <ScoreControl
                label="Points Scored"
                value={playerData.secondary3_pts}
                rule={getSecondaryRule(playerData.secondary3_name)}
                onChange={val => updateField('secondary3_pts', val)}
              />
            )}
          </div>
        )}

        {/* Challenger VP */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="text-xs text-slate-400 font-medium">Challenger VP</label>
          <input
            type="number"
            value={playerData.challenger}
            onChange={e => updateField('challenger', parseInt(e.target.value) || 0)}
            className="w-24 bg-war-surface border border-white/10 rounded-lg px-3 py-2 min-h-[40px] text-sm text-right font-mono tabular-nums text-white focus:border-war-red focus:outline-none"
          />
        </div>
      </div>

      {/* Collapsible Drawer 1: Command Points */}
      <div className="border-t border-white/10 pt-3">
        <button
          type="button"
          aria-expanded={isCpOpen}
          onClick={() => setIsCpOpen(prev => !prev)}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-war-dark/70 hover:bg-war-surface border border-white/10 flex items-center justify-between gap-3 transition-colors"
        >
          <span className="text-sm font-medium text-slate-200">Command Points</span>
          <span className="flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-400">
            <span>+{roundCpEarned}</span>
            <span aria-hidden="true">·</span>
            <span>-{playerData.cpUsed}</span>
            <span aria-hidden="true">·</span>
            <span className={currentCp < 0 ? 'text-red-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {currentCp} CP
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                isCpOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        {isCpOpen && (
          <div className="mt-3 space-y-4 px-1">
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'cpEarnedTurn1', label: 'Turn 1 (+1 CP)' },
                { key: 'cpEarnedTurn2', label: 'Turn 2 (+1 CP)' },
                { key: 'cpGainedTurn1', label: 'T1 Bonus (+1)' },
                { key: 'cpGainedTurn2', label: 'T2 Bonus (+1)' }
              ].map(item => {
                const checked = !!(playerData as any)[item.key];
                return (
                  <label
                    key={item.key}
                    className={`flex items-center gap-2.5 px-3 min-h-[44px] rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-war-red/15 border-war-red/50 text-white font-medium'
                        : 'bg-war-dark/50 border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => updateField(item.key as keyof PlayerRoundData, e.target.checked)}
                      className="accent-war-red h-4 w-4"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>

            {armyData?.cpEarners && armyData.cpEarners.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs text-slate-400 block">Army Abilities</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {armyData.cpEarners.map((cp, idx) => {
                    const val = `${cp.cp}|${cp.name}`;
                    const isSelected = playerData.cpEarnedArmy.includes(val);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          const next = isSelected
                            ? playerData.cpEarnedArmy.filter(v => v !== val)
                            : [...playerData.cpEarnedArmy, val];
                          updateField('cpEarnedArmy', next);
                        }}
                        className={`text-left px-3 min-h-[44px] rounded-lg border text-xs font-medium transition-colors flex justify-between items-center gap-2 ${
                          isSelected
                            ? 'bg-war-red/15 border-war-red/50 text-white'
                            : 'bg-war-dark/50 border-white/10 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span className="truncate">{cp.name}</span>
                        <span className={`font-mono tabular-nums shrink-0 ${isSelected ? 'text-war-red' : 'text-slate-500'}`}>
                          +{cp.cp} CP
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <Input
              label="Total CP Spent This Round"
              type="number"
              value={playerData.cpUsed}
              onChange={e => updateField('cpUsed', parseInt(e.target.value) || 0)}
            />
          </div>
        )}
      </div>

      {/* Collapsible Drawer 2: Stratagems Used */}
      <div className="border-t border-white/10 pt-3">
        <button
          type="button"
          aria-expanded={isStratagemsOpen}
          onClick={() => setIsStratagemsOpen(prev => !prev)}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-war-dark/70 hover:bg-war-surface border border-white/10 flex items-center justify-between gap-3 transition-colors"
        >
          <span className="text-sm font-medium text-slate-200">Stratagems Used</span>
          <span className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-400">
            <span className={playerData.stratagems.length > 0 ? 'text-white font-semibold' : ''}>
              {playerData.stratagems.length} selected
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                isStratagemsOpen ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        {isStratagemsOpen && (
          <div className="mt-3 space-y-3 px-1">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={stratagemFilter}
                onChange={e => setStratagemFilter(e.target.value)}
                placeholder="Filter stratagems..."
                className="w-full bg-war-dark border border-white/10 rounded-lg pl-9 pr-3 py-2 min-h-[40px] text-xs text-slate-200 placeholder:text-slate-500 focus:border-war-red focus:outline-none"
              />
            </div>

            {filteredDetachmentStratagems.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-slate-400 block">
                  Detachment · {detachmentName}
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {filteredDetachmentStratagems.map(renderStratagemRow)}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-400 block">
                {edition === '11th' ? 'Core Stratagems (11th)' : 'Core Stratagems (10th)'}
              </span>
              <div className="grid grid-cols-1 gap-1.5">
                {filteredCoreStratagems.map(renderStratagemRow)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
