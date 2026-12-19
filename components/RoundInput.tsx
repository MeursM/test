import React, { useMemo, useState, useEffect } from 'react';
import { PlayerRoundData, ArmyData, ScoringRule, Edition, PlayerRole, ForceDisposition, SecondaryMode } from '../types';
import {
  DETACHMENT_STRATAGEMS,
  PRIMARY_SCORING,
  PRIMARY_MISSION_NOTES_11TH,
  getEditionRules,
  getPrimaryScoringRuleForRound,
  getEndOfBattlePrimaryRule,
  getSecondaryScoringRule,
  getPlayerRoundSecondaryRaw,
  capRoundPrimary,
  capRoundSecondary,
  parseDetachments
} from '../constants';
import { Input } from './ui/Input';
import { Select } from './ui/Select';
import { ChevronDown, ChevronRight, Check, Search, X } from 'lucide-react';

interface RoundInputProps {
  edition: Edition;
  playerRole: PlayerRole;
  secondaryMode?: SecondaryMode;
  battleReady?: boolean;
  playerData: PlayerRoundData;
  playerName: string;
  armyData?: ArmyData;
  detachmentName: string;
  roundNumber: number;
  primaryMission: string;
  forceDisposition?: ForceDisposition;
  opponentDisposition?: ForceDisposition;
  onChange: (newData: PlayerRoundData) => void;
  primaryEndOfBattle?: number;
  primaryEobSelections?: Record<string, number[]>;
  onPrimaryEndOfBattleChange?: (val: number, selections?: Record<string, number[]>) => void;
  isPlayer2?: boolean;
  startingCp: number;
  priorPrimary: number;
  priorSecondary: number;
  scoredSecondaries: string[];
}

type ActiveModal =
  | null
  | 'primary'
  | 'secondary1'
  | 'secondary2'
  | 'secondary3'
  | 'stratagems'
  | `carried:${number}`;

const ScoreControl: React.FC<{
  value: number;
  rule: ScoringRule;
  picks?: number[];
  additiveSelections?: Record<string, number[]>;
  onChange: (
    val: number,
    meta?: { picks?: number[]; additiveSelections?: Record<string, number[]> }
  ) => void;
}> = ({ value, rule, picks, additiveSelections, onChange }) => {
  const handleInc = (delta: number) => {
    const next = value + delta;
    if (next < 0) return;
    if (rule.max && next > rule.max) return;
    onChange(next);
  };

  const activeIndices = useMemo<Map<number, number[]>>(() => {
    if (rule.type !== 'additive') return new Map<number, number[]>();

    if (additiveSelections !== undefined) {
      const persisted = new Map<number, number[]>();
      Object.entries(additiveSelections).forEach(([k, v]) => {
        const idx = Number(k);
        if (!Number.isNaN(idx) && Array.isArray(v) && v.length > 0) {
          persisted.set(idx, v);
        }
      });
      return persisted;
    }

    if (value <= 0) return new Map<number, number[]>();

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
  }, [value, rule, additiveSelections]);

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
    if (currentGroupIndices.length > 0) {
      nextState.set(groupIndex, currentGroupIndices);
    } else {
      nextState.delete(groupIndex);
    }

    let totalScore = 0;
    const nextRecord: Record<string, number[]> = {};
    nextState.forEach((indices, gIdx) => {
      const grp = groups[gIdx];
      if (!grp) return;
      nextRecord[String(gIdx)] = indices;
      let groupSum = 0;
      indices.forEach(i => {
        if (grp.buttons[i] !== undefined) groupSum += grp.buttons[i];
      });
      if (grp.max && groupSum > grp.max) groupSum = grp.max;
      totalScore += groupSum;
    });

    if (rule.max && totalScore > rule.max) totalScore = rule.max;

    onChange(totalScore, { additiveSelections: nextRecord });
  };

  const renderGroups = rule.groups || (rule.buttons ? [{ buttons: rule.buttons }] : []);
  const quickPicks = picks || [];
  const quickPicksSum = quickPicks.reduce((sum, p) => sum + p, 0);
  const quickPicksCappedSum = rule.max !== undefined ? Math.min(rule.max, quickPicksSum) : quickPicksSum;
  const quickAdjustment = value - quickPicksCappedSum;

  const additiveSummaryItems = useMemo(() => {
    if (rule.type !== 'additive') return [];
    const items: { gIdx: number; bIdx: number; groupLabel?: string; pts: number }[] = [];
    renderGroups.forEach((grp, gIdx) => {
      const selected = activeIndices.get(gIdx) || [];
      selected.forEach(bIdx => {
        const pts = grp.buttons[bIdx];
        if (pts !== undefined) {
          items.push({ gIdx, bIdx, groupLabel: grp.label, pts });
        }
      });
    });
    return items;
  }, [rule.type, renderGroups, activeIndices]);

  const additiveSelectionsRecord = useMemo<Record<string, number[]>>(() => {
    const record: Record<string, number[]> = {};
    activeIndices.forEach((indices, gIdx) => {
      if (indices.length > 0) record[String(gIdx)] = indices;
    });
    return record;
  }, [activeIndices]);

  const additiveRawSum = useMemo(() => {
    if (rule.type !== 'additive') return 0;
    let sum = 0;
    activeIndices.forEach((indices, gIdx) => {
      const grp = renderGroups[gIdx];
      if (!grp) return;
      let grpSum = 0;
      indices.forEach(i => {
        if (grp.buttons[i] !== undefined) grpSum += grp.buttons[i];
      });
      if (grp.max && grpSum > grp.max) grpSum = grp.max;
      sum += grpSum;
    });
    return rule.max !== undefined ? Math.min(rule.max, sum) : sum;
  }, [rule.type, rule.max, renderGroups, activeIndices]);

  const additiveAdjustment = value - additiveRawSum;
  const isManualTier =
    (rule.type === 'tiered' || rule.type === 'fixed') &&
    Array.isArray(rule.options) &&
    !rule.options.includes(value);

  const selectedTierLabel = isManualTier
    ? `Manual adjustment (${value} VP)`
    : rule.optionLabels?.[value] || (value === 0 ? 'Condition not met (0 VP)' : `Score ${value} VP`);

  const handleManualAdjust = (delta: number) => {
    const next = Math.min(50, Math.max(0, value + delta));
    if (rule.type === 'additive') {
      onChange(next, { additiveSelections: additiveSelectionsRecord });
    } else if (rule.type === 'quick') {
      onChange(next, next === 0 ? { picks: [] } : { picks: quickPicks });
    } else {
      onChange(next);
    }
  };

  const handleClearPoints = () => {
    if (rule.type === 'additive') {
      onChange(0, { additiveSelections: {} });
    } else if (rule.type === 'quick') {
      onChange(0, { picks: [] });
    } else {
      onChange(0);
    }
  };

  return (
    <div className="flex flex-col gap-3 w-full">
      {(rule.type === 'tiered' || rule.type === 'fixed') && rule.options && (
        <div className="flex flex-col gap-2.5">
          <div
            className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-xs ${
              isManualTier
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                : value > 0
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-war-dark/60 border-white/10 text-slate-300'
            }`}
          >
            <span className="truncate">
              <strong className="font-semibold">{isManualTier ? 'Manual:' : 'Selected:'}</strong> {selectedTierLabel}
            </span>
            <span className="font-mono tabular-nums font-bold shrink-0">
              {value > 0 ? `+${value} VP` : '0 VP'}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {rule.options.map(opt => {
              const isSelected = value === opt;
              const explanation =
                rule.optionLabels?.[opt] || (opt === 0 ? 'Condition not met (0 VP)' : `Score ${opt} VP`);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChange(opt)}
                  className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors active:scale-[0.99] ${
                    isSelected
                      ? opt > 0
                        ? 'bg-emerald-600/15 border-emerald-500 text-white'
                        : 'bg-white/10 border-white/40 text-white'
                      : 'bg-war-surface border-white/10 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? opt > 0
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'bg-slate-200 border-slate-200 text-war-dark'
                          : 'border-white/25 text-transparent'
                      }`}
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                    <span className="text-xs sm:text-sm leading-snug">{explanation}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {isSelected && (
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                          opt > 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/15 text-slate-200'
                        }`}
                      >
                        Selected
                      </span>
                    )}
                    <span
                      className={`font-mono tabular-nums font-bold text-sm ${
                        isSelected ? 'text-white' : opt > 0 ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {opt > 0 ? `+${opt} VP` : '0 VP'}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {rule.type === 'additive' && (
        <div className="flex flex-col gap-3.5">
          {(additiveSummaryItems.length > 0 || value > 0) && (
            <div className="bg-emerald-500/10 border border-emerald-500/35 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-200">Pressed this round</span>
                <span className="font-mono tabular-nums text-emerald-300 font-bold">{value} VP</span>
              </div>
              {additiveSummaryItems.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {additiveSummaryItems.map(item => (
                    <button
                      key={`${item.gIdx}-${item.bIdx}`}
                      type="button"
                      onClick={() => handleAdditiveToggle(item.gIdx, item.bIdx, true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600/25 border border-emerald-500/50 text-xs text-white hover:bg-red-500/20 hover:border-red-400/50 transition-colors"
                      title="Tap to remove"
                    >
                      {item.groupLabel && (
                        <span className="text-emerald-200/80 max-w-[140px] truncate">{item.groupLabel}:</span>
                      )}
                      <span className="font-mono tabular-nums font-bold">+{item.pts} VP</span>
                      <X className="w-3 h-3 text-emerald-200" />
                    </button>
                  ))}
                  {additiveAdjustment !== 0 && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 font-mono tabular-nums text-xs text-amber-200">
                      {additiveAdjustment > 0 ? `+${additiveAdjustment}` : additiveAdjustment} VP manual
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-300 font-mono tabular-nums">
                  {additiveAdjustment !== 0 ? `Manual score: ${value} VP` : `Saved score: ${value} VP`} (tap options below or Clear)
                </div>
              )}
            </div>
          )}

          {renderGroups.length === 0 && (
            <div className="text-xs text-slate-400 bg-war-dark/50 border border-white/10 rounded-xl p-3.5 leading-relaxed">
              No round-specific scoring conditions are active this round.
            </div>
          )}

          {renderGroups.map((grp, gIdx) => (
            <div key={gIdx} className="bg-war-dark/50 border border-white/10 rounded-xl p-3 space-y-2.5">
              <div className="space-y-0.5">
                {grp.label && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{grp.label}</span>
                    {grp.max && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">Max {grp.max} VP</span>
                    )}
                  </div>
                )}
                {grp.timing && (
                  <div className="text-[11px] text-amber-300/85 font-medium">{grp.timing}</div>
                )}
                {grp.description && (
                  <p className="text-xs text-slate-400 leading-relaxed">{grp.description}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {grp.buttons.map((btn, bIdx) => {
                  const isActive = !!activeIndices.get(gIdx)?.includes(bIdx);
                  return (
                    <button
                      key={bIdx}
                      type="button"
                      onClick={() => handleAdditiveToggle(gIdx, bIdx, isActive)}
                      className={`min-w-[68px] min-h-[44px] px-3.5 rounded-lg font-mono tabular-nums font-semibold text-sm transition-colors active:scale-[0.97] border inline-flex items-center justify-center gap-1.5 ${
                        isActive
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-war-surface border-white/10 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>+{btn} VP</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {rule.type === 'cumulative' && (
        <div className="flex items-center gap-2 bg-war-surface rounded-xl border border-white/10 p-1.5">
          <button
            type="button"
            onClick={() => handleInc(-(rule.increment || 1))}
            className="w-11 h-11 bg-war-panel rounded-lg hover:bg-white/10 text-white font-bold"
          >
            -
          </button>
          <div className="flex-1 text-center font-mono tabular-nums font-bold text-white text-lg">
            {value} VP
          </div>
          <button
            type="button"
            onClick={() => handleInc(rule.increment || 1)}
            className="w-11 h-11 bg-war-panel rounded-lg hover:bg-white/10 text-white font-bold"
          >
            +
          </button>
        </div>
      )}

      {rule.type === 'quick' && (
        <div className="flex flex-col gap-2.5">
          {(quickPicks.length > 0 || value > 0) && (
            <div className="bg-emerald-500/10 border border-emerald-500/35 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-200">Pressed this round</span>
                <span className="font-mono tabular-nums text-emerald-300 font-bold">
                  {value}
                  {rule.max !== undefined ? `/${rule.max}` : ''} VP
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickPicks.map((p, idx) => (
                  <button
                    key={`${p}-${idx}`}
                    type="button"
                    onClick={() => {
                      const nextPicks = quickPicks.filter((_, i) => i !== idx);
                      const nextPicksSum = nextPicks.reduce((sum, item) => sum + item, 0);
                      const nextRaw =
                        nextPicks.length === 0
                          ? 0
                          : Math.max(0, nextPicksSum + quickAdjustment);
                      const nextVal =
                        rule.max !== undefined ? Math.min(rule.max, nextRaw) : nextRaw;
                      onChange(nextVal, { picks: nextPicks });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600/25 border border-emerald-500/50 font-mono tabular-nums text-xs font-semibold text-white hover:bg-red-500/20 hover:border-red-400/50 transition-colors"
                    title="Tap to remove this press"
                  >
                    <span>+{p} VP</span>
                    <X className="w-3 h-3 text-emerald-200" />
                  </button>
                ))}
                {quickAdjustment !== 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-war-dark/70 border border-white/15 font-mono tabular-nums text-xs text-slate-300">
                    {quickPicks.length > 0
                      ? `${quickAdjustment > 0 ? `+${quickAdjustment}` : quickAdjustment} VP adj`
                      : `Saved ${value} VP`}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {(rule.buttons || [1, 2, 3, 4, 5]).map(inc => {
              const isAtCap = rule.max !== undefined && value >= rule.max;
              const labelText = rule.optionLabels?.[inc] || `Add ${inc} VP`;
              const isPressed = quickPicks.includes(inc);
              const isDisabled = !isPressed && isAtCap;
              return (
                <button
                  key={inc}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    const nextPicks = isPressed
                      ? quickPicks.filter(p => p !== inc)
                      : [...quickPicks, inc];
                    const nextPicksSum = nextPicks.reduce((sum, item) => sum + item, 0);
                    const nextRaw = Math.max(0, nextPicksSum + quickAdjustment);
                    const nextVal =
                      rule.max !== undefined ? Math.min(rule.max, nextRaw) : nextRaw;
                    onChange(nextVal, { picks: nextPicks });
                  }}
                  className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors active:scale-[0.99] ${
                    isPressed
                      ? 'bg-emerald-600/15 border-emerald-500/70 text-white hover:bg-emerald-600/25'
                      : isAtCap
                        ? 'bg-war-surface/40 border-white/5 text-slate-600 cursor-not-allowed'
                        : 'bg-war-surface border-white/10 text-slate-200 hover:bg-white/10 hover:border-white/20'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                        isPressed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-white/20 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                    <span className="text-xs sm:text-sm leading-snug">{labelText}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {isPressed && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                        Selected
                      </span>
                    )}
                    <span
                      className={`font-mono tabular-nums font-bold text-sm ${
                        isPressed
                          ? 'text-emerald-300'
                          : isAtCap
                            ? 'text-slate-600'
                            : 'text-emerald-400'
                      }`}
                    >
                      +{inc} VP
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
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

      {/* Universal Manual ±1 VP Adjustment Bar (Available in every scoring popup) */}
      <div className="flex items-center justify-between gap-2 pt-2.5 mt-1 border-t border-white/10">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={value <= 0}
            onClick={() => handleManualAdjust(-1)}
            className={`min-h-[44px] px-3.5 rounded-lg font-mono tabular-nums font-semibold text-xs border transition-colors ${
              value <= 0
                ? 'bg-war-surface/40 border-white/5 text-slate-600 cursor-not-allowed'
                : 'bg-war-surface border-white/10 text-slate-200 hover:bg-white/10 active:scale-[0.98]'
            }`}
          >
            -1 VP
          </button>
          <button
            type="button"
            onClick={() => handleManualAdjust(1)}
            className="min-h-[44px] px-3.5 rounded-lg font-mono tabular-nums font-semibold text-xs border bg-war-surface border-white/10 text-slate-200 hover:bg-white/10 active:scale-[0.98] transition-colors"
          >
            +1 VP
          </button>
          {rule.max !== undefined && value > rule.max && (
            <span className="text-[11px] font-mono text-amber-300">
              Over {rule.max} VP card cap
            </span>
          )}
        </div>
        {(value > 0 || quickPicks.length > 0 || additiveSummaryItems.length > 0) && (
          <button
            type="button"
            onClick={handleClearPoints}
            className="min-h-[44px] px-3 rounded-lg text-xs text-slate-400 hover:text-war-red transition-colors"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
};

export const RoundInput: React.FC<RoundInputProps> = ({
  edition,
  playerRole,
  secondaryMode = 'Tactical',
  battleReady,
  playerData,
  playerName,
  armyData,
  detachmentName,
  primaryMission,
  forceDisposition,
  opponentDisposition,
  onChange,
  primaryEndOfBattle = 0,
  primaryEobSelections,
  onPrimaryEndOfBattleChange,
  isPlayer2,
  startingCp,
  priorPrimary,
  priorSecondary,
  roundNumber,
  scoredSecondaries
}) => {
  const rules = getEditionRules(edition);
  const isFixedMode = secondaryMode === 'Fixed';

  const [isCpOpen, setIsCpOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [stratagemFilter, setStratagemFilter] = useState('');

  useEffect(() => {
    if (!activeModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal]);

  const selectedDetachments = useMemo(() => {
    return parseDetachments(detachmentName);
  }, [detachmentName]);

  const stratagemCostMap = useMemo(() => {
    const map = new Map<string, number>();
    rules.coreStratagems.forEach(s => map.set(s.name, s.cost));
    selectedDetachments.forEach(det => {
      (DETACHMENT_STRATAGEMS[det] || []).forEach(s => map.set(s.name, s.cost));
    });
    return map;
  }, [rules.coreStratagems, selectedDetachments]);

  const filteredCoreStratagems = useMemo(() => {
    const q = stratagemFilter.trim().toLowerCase();
    if (!q) return rules.coreStratagems;
    return rules.coreStratagems.filter(s => s.name.toLowerCase().includes(q));
  }, [rules.coreStratagems, stratagemFilter]);

  const filteredDetachmentGroups = useMemo(() => {
    const q = stratagemFilter.trim().toLowerCase();
    return selectedDetachments
      .map(det => {
        const list = DETACHMENT_STRATAGEMS[det] || [];
        const stratagems = q ? list.filter(s => s.name.toLowerCase().includes(q)) : list;
        return { detachment: det, stratagems };
      })
      .filter(group => group.stratagems.length > 0);
  }, [selectedDetachments, stratagemFilter]);

  const carriedSecondaries = useMemo(() => {
    if (edition !== '11th' || isFixedMode) return [];
    return playerData.carriedSecondaries || [];
  }, [edition, isFixedMode, playerData.carriedSecondaries]);

  const getSecondarySelectOptions = (currentValue: string, otherSlotValue = '') => {
    if (isFixedMode) {
      return rules.fixedEligible.map(s => {
        const isRestrictedInR1 = roundNumber === 1 && rules.r1Restricted.includes(s);
        return {
          label: isRestrictedInR1 ? `(R1 N/A) ${s}` : s,
          value: s,
          disabled: s !== currentValue && isRestrictedInR1
        };
      });
    }

    return rules.secondaries.map(s => {
      const isRestrictedInR1 = roundNumber === 1 && rules.r1Restricted.includes(s);
      const isAlreadyScored = scoredSecondaries.includes(s);
      const isCarried = carriedSecondaries.some(c => c.name === s);
      const isOtherSlot = !!otherSlotValue && otherSlotValue === s;
      const prefix = isAlreadyScored
        ? '(Scored) '
        : isCarried
          ? '(In Hand) '
          : isOtherSlot
            ? '(Drawn) '
            : isRestrictedInR1
              ? '(R1 N/A) '
              : '';

      return {
        label: `${prefix}${s}`,
        value: s,
        disabled:
          s !== currentValue &&
          (isRestrictedInR1 || isAlreadyScored || isCarried || isOtherSlot)
      };
    });
  };

  const primaryRule =
    edition === '11th'
      ? getPrimaryScoringRuleForRound(edition, primaryMission, roundNumber)
      : PRIMARY_SCORING[primaryMission] || PRIMARY_SCORING['default'];

  const eobPrimaryRule =
    edition === '11th' ? getEndOfBattlePrimaryRule(edition, primaryMission) : null;

  const primaryNote =
    edition === '11th' && primaryMission
      ? PRIMARY_MISSION_NOTES_11TH[primaryMission] || primaryRule.description || ''
      : primaryRule.description || '';

  const getSecondaryRule = (name: string): ScoringRule => {
    return getSecondaryScoringRule(edition, name, secondaryMode);
  };

  const updateField = (field: keyof PlayerRoundData, value: any) => {
    onChange({ ...playerData, [field]: value });
  };

  const handleDrawCardChange = (slot: 1 | 2 | 3, nextName: string) => {
    if (slot === 1) {
      onChange({
        ...playerData,
        secondary1_name: nextName,
        secondary1_pts: 0,
        secondary1_discarded: false
      });
    } else if (slot === 2) {
      onChange({
        ...playerData,
        secondary2_name: nextName,
        secondary2_pts: 0,
        secondary2_discarded: false
      });
    } else {
      onChange({
        ...playerData,
        secondary3_name: nextName,
        secondary3_pts: 0
      });
    }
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

  const eobPts = edition === '11th' && eobPrimaryRule ? Math.max(0, Number(primaryEndOfBattle) || 0) : 0;
  const cappedRoundPrim = capRoundPrimary(playerData.primary, edition);
  const totalPrimary = priorPrimary + cappedRoundPrim + eobPts;
  const cappedPrimary = Math.min(rules.primaryCap, totalPrimary);

  const rawRoundSecondary = getPlayerRoundSecondaryRaw(playerData);
  const cappedRoundSec = capRoundSecondary(rawRoundSecondary, edition);
  const totalSecondary = priorSecondary + cappedRoundSec;
  const cappedSecondary = Math.min(rules.secondaryCap, totalSecondary);

  const isAttacker = playerRole === 'Attacker';
  const accentText = isAttacker ? 'text-red-400' : 'text-blue-400';

  const renderStratagemRow = (strat: { name: string; cost: number }, keyPrefix = 'core') => {
    const isSelected = playerData.stratagems.includes(strat.name);
    return (
      <button
        key={`${keyPrefix}-${strat.name}`}
        type="button"
        onClick={() => handleStratagemToggle(strat.name, strat.cost)}
        className={`w-full min-h-[46px] px-3.5 py-2 rounded-xl text-left text-xs sm:text-sm flex justify-between items-center gap-2 transition-colors border ${
          isSelected
            ? 'bg-war-red/20 border-war-red/70 text-white font-medium'
            : 'bg-war-surface border-white/10 text-slate-200 hover:bg-white/10'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
              isSelected ? 'bg-war-red border-war-red text-white' : 'border-white/25 text-transparent'
            }`}
          >
            <Check className="w-3 h-3" />
          </span>
          <span className="truncate">{strat.name}</span>
        </span>
        <span className="font-mono tabular-nums text-xs text-slate-300 shrink-0">
          {strat.cost} CP
        </span>
      </button>
    );
  };

  const renderSecondaryPointsBar = (
    name: string,
    pts: number,
    modalKey: 'secondary1' | 'secondary2' | 'secondary3' | `carried:${number}`
  ) => {
    if (!name) return null;
    const secRule = getSecondaryRule(name);
    const maxPts = secRule.max;
    const selectedLabel = secRule.optionLabels?.[pts];

    return (
      <button
        type="button"
        onClick={() => setActiveModal(modalKey)}
        className={`w-full min-h-[46px] px-3.5 py-2 rounded-lg border flex items-center justify-between gap-3 transition-colors text-left ${
          pts > 0
            ? 'bg-war-surface border-war-red/40 hover:border-war-red/70'
            : 'bg-war-surface/80 border-white/10 hover:border-white/25'
        }`}
      >
        <div className="min-w-0">
          <span className="text-xs font-medium text-slate-200 block">
            {pts > 0 ? 'Scored Condition' : 'Score Points'}
          </span>
          <span className="text-[11px] text-slate-400 truncate block">
            {selectedLabel || secRule.description || 'Tap to view scoring conditions'}
          </span>
        </div>
        <span className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-sm font-bold">
          <span className={pts > 0 ? 'text-emerald-400' : 'text-slate-300'}>
            {pts}
            {maxPts ? <span className="text-slate-500 font-normal">/{maxPts}</span> : ''} VP
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </span>
      </button>
    );
  };

  const activeSecondaryConfig = useMemo(() => {
    if (activeModal === 'secondary1') {
      return {
        slotLabel: edition === '11th' && !isFixedMode ? `Round ${roundNumber} Draw 1` : 'Secondary 1',
        name: playerData.secondary1_name,
        pts: playerData.secondary1_pts,
        field: 'secondary1_pts' as const,
        carriedIndex: null as number | null
      };
    }
    if (activeModal === 'secondary2') {
      return {
        slotLabel: edition === '11th' && !isFixedMode ? `Round ${roundNumber} Draw 2` : 'Secondary 2',
        name: playerData.secondary2_name,
        pts: playerData.secondary2_pts,
        field: 'secondary2_pts' as const,
        carriedIndex: null as number | null
      };
    }
    if (activeModal === 'secondary3') {
      return {
        slotLabel: 'Secondary 3 (Redraw)',
        name: playerData.secondary3_name,
        pts: playerData.secondary3_pts,
        field: 'secondary3_pts' as const,
        carriedIndex: null as number | null
      };
    }
    if (activeModal && activeModal.startsWith('carried:')) {
      const idx = Number(activeModal.split(':')[1]);
      const card = carriedSecondaries[idx];
      if (!card) return null;
      return {
        slotLabel: `Carried from Round ${card.fromRound}`,
        name: card.name,
        pts: card.pts,
        field: null,
        carriedIndex: idx
      };
    }
    return null;
  }, [activeModal, playerData, edition, isFixedMode, roundNumber, carriedSecondaries]);

  const activeSecondaryRule = activeSecondaryConfig?.name
    ? getSecondaryRule(activeSecondaryConfig.name)
    : null;

  return (
    <div className="bg-war-panel rounded-xl border border-white/10 p-3.5 sm:p-5 space-y-5 overflow-hidden">
      {/* Header Scoreboard Strip */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-white/10">
        <div className="min-w-0 max-w-full">
          <h3 className={`font-display text-xl font-bold tracking-wide leading-tight truncate ${accentText}`}>
            {playerName || (isPlayer2 ? 'Player 2' : 'Player 1')}
          </h3>
          <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
            <span>{edition === '11th' ? `${playerRole} Deck` : playerRole}</span>
            <span aria-hidden="true">·</span>
            <span>{secondaryMode}</span>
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

      {/* Primary Mission Clickable Bar */}
      <div className="space-y-2">
        {rules.roundPrimaryCap !== null && playerData.primary > rules.roundPrimaryCap && (
          <div className="text-xs font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Round primary capped at {rules.roundPrimaryCap} VP (raw: {playerData.primary} VP)
          </div>
        )}
        <button
          type="button"
          onClick={() => setActiveModal('primary')}
          className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors text-left ${
            playerData.primary > 0
              ? 'bg-war-dark/80 border-war-red/50 hover:border-war-red'
              : 'bg-war-dark/60 border-white/10 hover:border-white/25'
          }`}
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              Primary ·{' '}
              {primaryMission ||
                (edition === '11th' ? 'Select Dispositions in Setup' : 'No Mission Selected')}
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {primaryRule.type === 'quick' &&
              playerData.primaryPicks &&
              playerData.primaryPicks.length > 0
                ? `Pressed: ${playerData.primaryPicks.map(p => `+${p}`).join(', ')} · Tap to edit`
                : primaryRule.type === 'additive' &&
                    playerData.primaryAdditiveSelections &&
                    Object.values(playerData.primaryAdditiveSelections).some(arr => arr.length > 0)
                  ? `${Object.values(playerData.primaryAdditiveSelections).reduce((sum, arr) => sum + arr.length, 0)} condition(s) scored${roundNumber === 5 && eobPrimaryRule ? ' · EoB ready' : ''} · Tap to edit`
                  : roundNumber === 5 && eobPrimaryRule
                    ? 'Tap to score round & End of Battle VP'
                    : edition === '11th' && forceDisposition && opponentDisposition
                      ? `${forceDisposition} vs ${opponentDisposition} · Tap to score`
                      : 'Tap to score & view rules'}
            </div>
          </div>
          <span className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-sm font-bold">
            <span className="flex flex-col items-end leading-tight">
              <span className={playerData.primary > 0 ? 'text-emerald-400' : 'text-slate-300'}>
                {playerData.primary}
                {rules.roundPrimaryCap ? (
                  <span className="text-slate-500 font-normal">/{rules.roundPrimaryCap}</span>
                ) : primaryRule.max ? (
                  <span className="text-slate-500 font-normal">/{primaryRule.max}</span>
                ) : null}{' '}
                VP
              </span>
              {roundNumber === 5 && eobPrimaryRule && eobPts > 0 && (
                <span className="text-[10px] font-semibold text-amber-300">+{eobPts} EoB</span>
              )}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </span>
        </button>
      </div>

      {/* Secondary Objectives */}
      <div className="space-y-3 pt-2 border-t border-white/10">
        {rules.roundSecondaryCap !== null && rawRoundSecondary > rules.roundSecondaryCap && (
          <div className="text-xs font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Round secondary capped at {rules.roundSecondaryCap} VP (raw: {rawRoundSecondary} VP)
          </div>
        )}

        {/* Carried Over Secondaries (11th Edition Tactical) */}
        {edition === '11th' && !isFixedMode && carriedSecondaries.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">
                Carried Over Hand ({carriedSecondaries.length})
              </span>
              <span className="text-[11px] text-slate-400">
                From previous rounds
              </span>
            </div>
            {carriedSecondaries.map((card, idx) => (
              <div
                key={`${card.name}-${card.fromRound}`}
                className={`bg-war-dark/50 rounded-xl border p-3 sm:p-3.5 space-y-2.5 ${
                  card.discarded
                    ? 'border-white/5 opacity-70'
                    : card.pts > 0
                      ? 'border-emerald-500/35'
                      : 'border-amber-500/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{card.name}</div>
                    <div className="text-[11px] text-slate-400">
                      From Round {card.fromRound}
                      {card.discarded
                        ? ' · Discarded'
                        : card.pts > 0
                          ? ' · Scored'
                          : roundNumber < 5
                            ? ' · Transfers if unscored'
                            : ''}
                    </div>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer px-2.5 min-h-[44px] rounded-lg border border-white/10 bg-war-surface shrink-0">
                    <input
                      type="checkbox"
                      checked={!!card.discarded}
                      onChange={e => {
                        const isDiscarded = e.target.checked;
                        const nextCarried = carriedSecondaries.map((item, i) =>
                          i === idx
                            ? { ...item, discarded: isDiscarded, ...(isDiscarded ? { pts: 0 } : {}) }
                            : item
                        );
                        onChange({ ...playerData, carriedSecondaries: nextCarried });
                      }}
                      className="accent-war-red h-4 w-4"
                    />
                    <span className="whitespace-nowrap">Discard</span>
                  </label>
                </div>
                {!card.discarded &&
                  renderSecondaryPointsBar(card.name, card.pts, `carried:${idx}`)}
              </div>
            ))}
          </div>
        )}

        {edition === '11th' && !isFixedMode && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-300">
              Round {roundNumber} Draws (2 New Cards)
            </span>
            {roundNumber < 5 && (
              <span className="text-[11px] text-slate-400">
                Unscored cards carry over
              </span>
            )}
          </div>
        )}

        {/* Secondary 1 */}
        <div className="bg-war-dark/50 rounded-xl border border-white/5 p-3 sm:p-3.5 space-y-2.5">
          <div className="flex items-end gap-2 min-w-0">
            <div className="flex-1 min-w-0">
              <Select
                label={
                  isFixedMode
                    ? 'Fixed Secondary 1'
                    : edition === '11th'
                      ? `Round ${roundNumber} Draw 1`
                      : 'Secondary 1'
                }
                options={getSecondarySelectOptions(
                  playerData.secondary1_name,
                  playerData.secondary2_name
                )}
                placeholder={isFixedMode ? 'Select Fixed Secondary' : 'Select Secondary'}
                value={playerData.secondary1_name}
                onChange={e => handleDrawCardChange(1, e.target.value)}
              />
            </div>
            {!isFixedMode && (
              <label className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer px-2.5 min-h-[44px] rounded-lg border border-white/10 bg-war-surface shrink-0">
                <input
                  type="checkbox"
                  checked={playerData.secondary1_discarded || false}
                  onChange={e => {
                    const isDiscarded = e.target.checked;
                    if (edition === '11th') {
                      onChange({
                        ...playerData,
                        secondary1_discarded: isDiscarded,
                        ...(isDiscarded ? { secondary1_pts: 0 } : {})
                      });
                    } else {
                      const cpChange = isDiscarded ? 1 : -1;
                      onChange({
                        ...playerData,
                        secondary1_discarded: isDiscarded,
                        cpUsed: Math.max(0, playerData.cpUsed + cpChange)
                      });
                    }
                  }}
                  className="accent-war-red h-4 w-4"
                />
                <span className="whitespace-nowrap">Discard</span>
              </label>
            )}
          </div>
          {!playerData.secondary1_discarded &&
            renderSecondaryPointsBar(
              playerData.secondary1_name,
              playerData.secondary1_pts,
              'secondary1'
            )}
        </div>

        {/* Secondary 2 */}
        <div className="bg-war-dark/50 rounded-xl border border-white/5 p-3 sm:p-3.5 space-y-2.5">
          <div className="flex items-end gap-2 min-w-0">
            <div className="flex-1 min-w-0">
              <Select
                label={
                  isFixedMode
                    ? 'Fixed Secondary 2'
                    : edition === '11th'
                      ? `Round ${roundNumber} Draw 2`
                      : 'Secondary 2'
                }
                options={getSecondarySelectOptions(
                  playerData.secondary2_name,
                  playerData.secondary1_name
                )}
                placeholder={isFixedMode ? 'Select Fixed Secondary' : 'Select Secondary'}
                value={playerData.secondary2_name}
                onChange={e => handleDrawCardChange(2, e.target.value)}
              />
            </div>
            {!isFixedMode && (
              <label className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer px-2.5 min-h-[44px] rounded-lg border border-white/10 bg-war-surface shrink-0">
                <input
                  type="checkbox"
                  checked={playerData.secondary2_discarded || false}
                  onChange={e => {
                    const isDiscarded = e.target.checked;
                    if (edition === '11th') {
                      onChange({
                        ...playerData,
                        secondary2_discarded: isDiscarded,
                        ...(isDiscarded ? { secondary2_pts: 0 } : {})
                      });
                    } else {
                      const cpChange = isDiscarded ? 1 : -1;
                      onChange({
                        ...playerData,
                        secondary2_discarded: isDiscarded,
                        cpUsed: Math.max(0, playerData.cpUsed + cpChange)
                      });
                    }
                  }}
                  className="accent-war-red h-4 w-4"
                />
                <span className="whitespace-nowrap">Discard</span>
              </label>
            )}
          </div>
          {!playerData.secondary2_discarded &&
            renderSecondaryPointsBar(
              playerData.secondary2_name,
              playerData.secondary2_pts,
              'secondary2'
            )}
        </div>

        {/* Secondary 3 (Redraw - 10th Edition Tactical Only) */}
        {edition === '10th' &&
          !isFixedMode &&
          (playerData.secondary1_discarded || playerData.secondary2_discarded) && (
            <div className="bg-war-dark/50 rounded-xl border border-war-red/30 p-3 sm:p-3.5 space-y-2.5">
              <Select
                label="Secondary 3 (Redraw)"
                options={getSecondarySelectOptions(playerData.secondary3_name)}
                placeholder="Select Redrawn Secondary"
                value={playerData.secondary3_name}
                onChange={e => handleDrawCardChange(3, e.target.value)}
              />
              {renderSecondaryPointsBar(
                playerData.secondary3_name,
                playerData.secondary3_pts,
                'secondary3'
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

      {/* Collapsible Drawer: Command Points */}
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

      {/* Stratagems Trigger Bar (Opens Popup) */}
      <div className="border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={() => setActiveModal('stratagems')}
          className="w-full min-h-[50px] px-3.5 py-2.5 rounded-xl bg-war-dark/70 hover:bg-war-surface border border-white/10 flex items-center justify-between gap-3 transition-colors text-left"
        >
          <div className="min-w-0">
            <span className="text-sm font-medium text-slate-200 block">Stratagems Used</span>
            {playerData.stratagems.length > 0 && (
              <span className="text-[11px] text-slate-400 truncate block mt-0.5">
                {playerData.stratagems.join(', ')}
              </span>
            )}
          </div>
          <span className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-400 shrink-0">
            <span className={playerData.stratagems.length > 0 ? 'text-white font-semibold' : ''}>
              {playerData.stratagems.length} selected
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </span>
        </button>
      </div>

      {/* PRIMARY SCORING POPUP */}
      {activeModal === 'primary' && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-war-panel w-full sm:max-w-lg max-h-[88vh] rounded-t-2xl sm:rounded-xl border border-white/10 shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-white/10 flex items-start justify-between gap-3 bg-war-panel">
              <div className="min-w-0">
                <div className="text-xs text-slate-400 font-medium">
                  Round {roundNumber} · {playerName || (isPlayer2 ? 'Player 2' : 'Player 1')}
                </div>
                <h3 className="font-display text-lg font-bold text-white tracking-wide truncate mt-0.5">
                  Primary · {primaryMission || 'No Mission Selected'}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-base font-bold text-emerald-400">
                  {playerData.primary}
                  {rules.roundPrimaryCap
                    ? `/${rules.roundPrimaryCap}`
                    : primaryRule.max
                      ? `/${primaryRule.max}`
                      : ''}{' '}
                  VP
                </span>
                <button
                  type="button"
                  aria-label="Close Primary Scoring"
                  onClick={() => setActiveModal(null)}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {primaryNote && (
                <div className="text-xs text-slate-300 bg-war-dark/70 border border-white/10 rounded-xl p-3 leading-relaxed">
                  {edition === '11th' && forceDisposition && opponentDisposition && (
                    <div className="text-slate-400 font-medium mb-1">
                      {forceDisposition} vs {opponentDisposition}
                    </div>
                  )}
                  <p>{primaryNote}</p>
                </div>
              )}

              <ScoreControl
                value={playerData.primary}
                rule={primaryRule}
                picks={playerData.primaryPicks}
                additiveSelections={playerData.primaryAdditiveSelections}
                onChange={(val, meta) =>
                  onChange({
                    ...playerData,
                    primary: val,
                    ...(meta?.picks !== undefined ? { primaryPicks: meta.picks } : {}),
                    ...(meta?.additiveSelections !== undefined
                      ? { primaryAdditiveSelections: meta.additiveSelections }
                      : {})
                  })
                }
              />

              {roundNumber === 5 && eobPrimaryRule && onPrimaryEndOfBattleChange && (
                <div className="pt-4 mt-2 border-t border-white/10 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <h4 className="font-display text-sm font-bold uppercase tracking-wide text-amber-300">
                        End of the Battle Primary
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Exempt from 15 VP round cap · Counts toward 45 VP total Primary
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-amber-300 shrink-0">
                      {eobPts}
                      {eobPrimaryRule.max ? `/${eobPrimaryRule.max}` : ''} VP
                    </span>
                  </div>
                  <ScoreControl
                    value={eobPts}
                    rule={eobPrimaryRule}
                    additiveSelections={primaryEobSelections}
                    onChange={(val, meta) =>
                      onPrimaryEndOfBattleChange(val, meta?.additiveSelections)
                    }
                  />
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-white/10 bg-war-dark/60 flex items-center justify-between gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Match Total: <strong className="text-white">{cappedPrimary}</strong>/{rules.primaryCap} VP
                {eobPts > 0 ? <span className="text-amber-300"> (incl. +{eobPts} EoB)</span> : null}
              </span>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[42px] px-5 rounded-lg bg-war-red hover:bg-red-600 text-white text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECONDARY SCORING POPUP */}
      {activeSecondaryConfig && activeSecondaryRule && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-war-panel w-full sm:max-w-lg max-h-[88vh] rounded-t-2xl sm:rounded-xl border border-white/10 shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-white/10 flex items-start justify-between gap-3 bg-war-panel">
              <div className="min-w-0">
                <div className="text-xs text-slate-400 font-medium">
                  Round {roundNumber} · {activeSecondaryConfig.slotLabel} · {secondaryMode}
                </div>
                <h3 className="font-display text-lg font-bold text-white tracking-wide truncate mt-0.5">
                  {activeSecondaryConfig.name}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono tabular-nums text-base font-bold text-emerald-400">
                  {activeSecondaryConfig.pts}
                  {activeSecondaryRule.max ? `/${activeSecondaryRule.max}` : ''} VP
                </span>
                <button
                  type="button"
                  aria-label="Close Secondary Scoring"
                  onClick={() => setActiveModal(null)}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeSecondaryRule.description && (
                <div className="text-xs text-slate-300 bg-war-dark/70 border border-white/10 rounded-xl p-3 leading-relaxed">
                  {activeSecondaryRule.description}
                </div>
              )}

              <ScoreControl
                value={activeSecondaryConfig.pts}
                rule={activeSecondaryRule}
                onChange={val => {
                  if (activeSecondaryConfig.carriedIndex !== null) {
                    const idx = activeSecondaryConfig.carriedIndex;
                    const nextCarried = carriedSecondaries.map((c, i) =>
                      i === idx ? { ...c, pts: val, ...(val > 0 ? { discarded: false } : {}) } : c
                    );
                    onChange({ ...playerData, carriedSecondaries: nextCarried });
                  } else if (activeSecondaryConfig.field) {
                    const discardReset =
                      val > 0 && activeSecondaryConfig.field === 'secondary1_pts'
                        ? { secondary1_discarded: false }
                        : val > 0 && activeSecondaryConfig.field === 'secondary2_pts'
                          ? { secondary2_discarded: false }
                          : {};
                    onChange({
                      ...playerData,
                      [activeSecondaryConfig.field]: val,
                      ...discardReset
                    });
                  }
                }}
              />
            </div>

            <div className="px-4 py-3 border-t border-white/10 bg-war-dark/60 flex items-center justify-between gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Round Secondary: <strong className="text-white">{cappedRoundSec}</strong>
                {rules.roundSecondaryCap ? `/${rules.roundSecondaryCap}` : ''} VP
                {isFixedMode ? ' · Fixed (20 VP/card max)' : ''}
              </span>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[42px] px-5 rounded-lg bg-war-red hover:bg-red-600 text-white text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STRATAGEMS POPUP */}
      {activeModal === 'stratagems' && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="bg-war-panel w-full sm:max-w-lg max-h-[88vh] rounded-t-2xl sm:rounded-xl border border-white/10 shadow-2xl flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-white/10 flex items-start justify-between gap-3 bg-war-panel">
              <div className="min-w-0">
                <div className="text-xs text-slate-400 font-medium">
                  Round {roundNumber} · {playerName || (isPlayer2 ? 'Player 2' : 'Player 1')}
                </div>
                <h3 className="font-display text-lg font-bold text-white tracking-wide mt-0.5">
                  Stratagems Used
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`font-mono tabular-nums text-sm font-bold ${
                    currentCp < 0 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {currentCp} CP left
                </span>
                <button
                  type="button"
                  aria-label="Close Stratagems"
                  onClick={() => setActiveModal(null)}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-4 py-3 border-b border-white/10 bg-war-dark/40">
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
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {playerData.stratagems.length > 0 && (
                <div className="bg-war-red/10 border border-war-red/35 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">
                      Selected this round ({playerData.stratagems.length})
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {playerData.cpUsed} CP spent
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {playerData.stratagems.map(name => {
                      const cost = stratagemCostMap.get(name) ?? 1;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => handleStratagemToggle(name, cost)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-war-red/20 border border-war-red/50 text-xs text-white hover:bg-red-500/30 transition-colors"
                          title="Tap to remove"
                        >
                          <span className="truncate max-w-[180px]">{name}</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-300">
                            {cost} CP
                          </span>
                          <X className="w-3 h-3 text-slate-200 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredDetachmentGroups.map(group => (
                <div key={group.detachment} className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-400 block">
                    Detachment · {group.detachment}
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {group.stratagems.map(s => renderStratagemRow(s, group.detachment))}
                  </div>
                </div>
              ))}

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-400 block">
                  {edition === '11th' ? 'Core Stratagems (11th)' : 'Core Stratagems (10th)'}
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {filteredCoreStratagems.map(s => renderStratagemRow(s, 'core'))}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-white/10 bg-war-dark/60 flex items-center justify-between gap-3">
              <span className="text-xs font-mono tabular-nums text-slate-400">
                <strong className="text-white">{playerData.stratagems.length}</strong> selected ·{' '}
                <strong className="text-white">{playerData.cpUsed}</strong> CP spent
              </span>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="min-h-[42px] px-5 rounded-lg bg-war-red hover:bg-red-600 text-white text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
