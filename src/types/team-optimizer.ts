import type {
  ArtifactPiece,
  ArtifactSlot,
  Element,
  EquippedWeapon,
  OwnedCharacterProfile,
  OwnedWeapon,
  RecommendationExecutionContext,
  RecommendationReliability,
  StatKey,
  SynthesizedTeamRotation,
  WeaponType,
} from './genshin';

// ============================================================================
// M13.1 — Team-Aware Artifact Optimizer Domain Model & Contracts
// ============================================================================

export type OptimizationObjective =
  | 'balanced'
  | 'max_damage'
  | 'comfortable'
  | 'resin_efficiency';

export const OPTIMIZATION_OBJECTIVES: readonly OptimizationObjective[] = [
  'balanced',
  'max_damage',
  'comfortable',
  'resin_efficiency',
] as const;

export type EffectConfidence =
  | 'verified_data'
  | 'verified_formula'
  | 'simulation_backed'
  | 'community_reference'
  | 'derived'
  | 'approximation'
  | 'unsupported';

export const EFFECT_CONFIDENCE_ORDER: readonly EffectConfidence[] = [
  'verified_data',
  'verified_formula',
  'simulation_backed',
  'community_reference',
  'derived',
  'approximation',
  'unsupported',
] as const;

export type EffectRecipient =
  | 'self'
  | 'active_character'
  | 'team'
  | 'other_teammates'
  | 'enemy';

export type EffectSnapshotBehavior = 'snapshot_on_cast' | 'dynamic' | 'static';

export type EffectStackMode = 'additive' | 'multiplicative' | 'refresh' | 'unique_source' | 'max_only';

export type MechanicalEffectType =
  | 'hp'
  | 'hp_'
  | 'atk'
  | 'atk_'
  | 'def'
  | 'def_'
  | 'eleMas'
  | 'enerRech_'
  | 'critRate_'
  | 'critDMG_'
  | 'heal_'
  | 'dmgBonus_'
  | 'normal_dmg_'
  | 'charged_dmg_'
  | 'plunge_dmg_'
  | 'skill_dmg_'
  | 'burst_dmg_'
  | 'reaction_dmg_'
  | 'resShred_'
  | 'defReduction_'
  | 'defIgnore_'
  | 'shieldStrength_'
  | 'flatDamageAdd'
  | 'flatEnergyRefund'
  | 'quicken_flat_bonus';

export interface MechanicalEffectSource {
  kind: 'character_passive' | 'character_constellation' | 'weapon' | 'artifact_set' | 'resonance' | 'team_rule';
  id: string;
  name: string;
}

export interface MechanicalEffectCondition {
  trigger:
    | 'always'
    | 'on_field'
    | 'off_field'
    | 'skill_cast'
    | 'burst_cast'
    | 'normal_hit'
    | 'charged_hit'
    | 'plunge_hit'
    | 'reaction_triggered'
    | 'hp_change'
    | 'bol_change'
    | 'nightsoul_state'
    | 'moonsign_level'
    | 'element_restriction'
    | 'resonance_active';
  description: string;
  requiredElementCount?: Partial<Record<Element, number>>;
  exclusiveElements?: Element[];
  requiresNightsoul?: boolean;
  requiresHealer?: boolean;
  requiresShield?: boolean;
  minMoonsignLevel?: number;
}

export interface MechanicalEffectStackingRule {
  mode: EffectStackMode;
  maxStacks: number;
  stackKey: string;
}

export interface MechanicalEffect {
  id: string;
  source: MechanicalEffectSource;
  effectType: MechanicalEffectType;
  value: number;
  refinementValues?: [number, number, number, number, number];
  constellationRequired?: number;
  ascensionRequired?: number;
  recipient: EffectRecipient;
  targetElementFilter?: Element | 'Physical';
  targetElementFilters?: Array<Element | 'Physical'>;
  condition: MechanicalEffectCondition;
  durationSeconds: number;
  cooldownSeconds: number;
  stacking: MechanicalEffectStackingRule;
  snapshotBehavior: EffectSnapshotBehavior;
  /** Optional scaling rule (e.g., Nahida 25% highest EM up to 250, Emblem 25% ER up to 75%) */
  dynamicScaling?: {
    stat: 'hp' | 'atk' | 'def' | 'eleMas' | 'enerRech_' | 'baseAtk';
    ratio: number;
    maxValue?: number;
    thresholdMin?: number;
  };
  provenance: string;
  confidence: EffectConfidence;
  version: string;
}

export interface IndexedArtifactPiece extends ArtifactPiece {
  instanceId: string;
  normalizedSetKey: string;
  normalizedLocation?: string;
  isValid: boolean;
  validationErrors: string[];
}

export interface IndexedArtifactInventory {
  pieces: IndexedArtifactPiece[];
  bySlot: Record<ArtifactSlot, IndexedArtifactPiece[]>;
  equippedByCharacter: Record<string, Partial<Record<ArtifactSlot, IndexedArtifactPiece>>>;
  byInstanceId: Record<string, IndexedArtifactPiece>;
  rejectedCount: number;
  issues: string[];
}

export interface CharacterStatBreakdown {
  baseHp: number;
  baseAtk: number;
  baseDef: number;
  charBaseAtk: number;
  weaponBaseAtk: number;
  flatHp: number;
  flatAtk: number;
  flatDef: number;
  hpPct: number;
  atkPct: number;
  defPct: number;
  eleMas: number;
  enerRechPct: number;
  critRatePct: number;
  critDmgPct: number;
  healingBonusPct: number;
  shieldStrengthPct: number;
  elementalDmgPct: Partial<Record<Element | 'Physical', number>>;
  totalHp: number;
  totalAtk: number;
  totalDef: number;
}

export interface DataCompletenessReport {
  hasCompleteArtifacts: boolean;
  equippedSlotsCount: number;
  missingWeapon: boolean;
  weaponOrigin: 'request_override' | 'owned_bag' | 'profile_weapon' | 'missing';
  ascensionInferred: boolean;
  talentsInferred: boolean;
  isEnkaProfileIncomplete: boolean;
  notes: string[];
}

export interface HardConstraintViolation {
  code:
    | 'DUPLICATE_CHARACTER'
    | 'INVALID_TEAM_SIZE'
    | 'DUPLICATE_ARTIFACT_INSTANCE'
    | 'INVALID_ARTIFACT_SLOT'
    | 'INCOMPATIBLE_WEAPON_TYPE'
    | 'MISSING_WEAPON'
    | 'ER_DEFICIT'
    | 'UNSUPPORTED_CORE_MECHANIC';
  severity: 'error' | 'warning';
  characterId?: string;
  instanceId?: string;
  message: string;
}

export interface CharacterBuildInput {
  characterId: string;
  levelOverride?: number;
  ascensionOverride?: number;
  constellationOverride?: number;
  talentsOverride?: { auto: number; skill: number; burst: number };
  weaponOverride?: EquippedWeapon;
  artifactSlotsOverride?: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>;
}

export interface ResolvedCharacterBuild {
  characterId: string;
  name: string;
  element: Element;
  weaponType: WeaponType;
  rarity: 4 | 5;
  level: number;
  ascension: number;
  constellation: number;
  talents: { auto: number; skill: number; burst: number };
  burstEnergyCost: number;
  weapon: EquippedWeapon | null;
  weaponRarity: number;
  artifacts: Partial<Record<ArtifactSlot, IndexedArtifactPiece>>;
  active2pcSets: string[];
  active4pcSets: string[];
  baseStats: {
    hp: number;
    charAtk: number;
    weaponAtk: number;
    def: number;
    specializedStat: string;
    specializedValue: number;
  };
  staticStats: CharacterStatBreakdown;
  dataCompleteness: DataCompletenessReport;
  violations: HardConstraintViolation[];
  unresolvedMechanics: string[];
  confidence: EffectConfidence;
}

export interface TeamBuildSnapshot {
  members: ResolvedCharacterBuild[];
  activeResonances: Element[];
  violations: HardConstraintViolation[];
  hasBlockingErrors: boolean;
  dataCompletenessSummary: {
    allComplete: boolean;
    incompleteCharacterIds: string[];
  };
  unresolvedMechanics: string[];
  overallConfidence: EffectConfidence;
}

export interface CombatScenarioConfig {
  enemyLevel: number;
  enemyCount: number;
  baseResistances: Record<Element | 'Physical', number>;
  rotationDurationOverrideSec?: number;
  enemyParticlesPerSec: number;
  reactionAssumptions: {
    vaporizeUptime: number;
    meltUptime: number;
    quickenUptime: number;
    hyperbloomSeedsPerRotation: number;
    swirlEnabled: boolean;
    /** Optional transformative reaction proc overrides; derived from party elements when omitted. */
    overloadProcsPerRotation?: number;
    electroChargedProcsPerRotation?: number;
    bloomSeedsPerRotation?: number;
    burgeonSeedsPerRotation?: number;
    superconductProcsPerRotation?: number;
    swirlProcsPerElement?: number;
    /** Defaults to true when Nilou is in a pure Hydro/Dendro party. */
    bountifulCoreEnabled?: boolean;
  };
}

export const DEFAULT_COMBAT_SCENARIO: CombatScenarioConfig = {
  enemyLevel: 100,
  enemyCount: 1,
  baseResistances: {
    Pyro: 10,
    Hydro: 10,
    Anemo: 10,
    Electro: 10,
    Dendro: 10,
    Cryo: 10,
    Geo: 10,
    Physical: 10,
  },
  enemyParticlesPerSec: 0.4,
  reactionAssumptions: {
    vaporizeUptime: 0.85,
    meltUptime: 0.75,
    quickenUptime: 0.9,
    hyperbloomSeedsPerRotation: 12,
    swirlEnabled: true,
  },
};

export interface OptimizationConfig {
  objective: OptimizationObjective;
  targetDurationSeconds?: number;
  erSafetyMarginPct: number;
  allowStealingEquipped: boolean;
  lockEquippedCharacters: string[];
  includeInventoryOnly: boolean;
  maxCandidatesPerSlot: number;
  timeBudgetMs: number;
}

export const DEFAULT_OPTIMIZATION_CONFIG: OptimizationConfig = {
  objective: 'balanced',
  erSafetyMarginPct: 5,
  allowStealingEquipped: true,
  lockEquippedCharacters: [],
  includeInventoryOnly: false,
  maxCandidatesPerSlot: 6,
  timeBudgetMs: 2500,
};

export interface CharacterEnergyEvaluation {
  characterId: string;
  burstCost: number;
  flatEnergyRefund: number;
  particleEnergyAt100Er: number;
  requiredErPct: number;
  equippedErPct: number;
  erMarginPct: number;
  isSufficient: boolean;
  burstUptimeFactor: number;
  notes: string[];
}

export interface TeamEnergyEvaluation {
  byCharacter: Record<string, CharacterEnergyEvaluation>;
  allSufficient: boolean;
  deficitCharacterIds: string[];
  totalFavoniusProcsPerRotation: number;
  confidence: EffectConfidence;
}

export interface BuffUptimeEntry {
  effectId: string;
  sourceName: string;
  /** Party member ID (or `resonance:<Element>`) providing this effect; enables data-driven support ROI leverage. */
  sourceCharacterId?: string;
  effectType: MechanicalEffectType;
  magnitude: number;
  uptimeRatio: number;
  recipients: string[];
  snapshotMode: EffectSnapshotBehavior;
}

export interface CharacterCombatBreakdown {
  characterId: string;
  characterName: string;
  totalDamage: number;
  dps: number;
  damageSharePct: number;
  directDamage: number;
  reactionDamage: number;
  unbuffedStats: CharacterStatBreakdown;
  combatBuffedStats: CharacterStatBreakdown;
  activeBuffIds: string[];
  confidence: EffectConfidence;
}

export interface TeamCombatEvaluation {
  totalRotationDamage: number;
  theoreticalDps: number;
  practicalDps: number;
  effectiveRotationDurationSec: number;
  rotationSummary: string;
  synthesizedRotation: SynthesizedTeamRotation;
  byCharacter: Record<string, CharacterCombatBreakdown>;
  reactionTotals: Record<string, number>;
  buffUptimes: BuffUptimeEntry[];
  energy: TeamEnergyEvaluation;
  rotationReliabilityScore: number;
  comfortScore: number;
  confidence: EffectConfidence;
  unsupportedMechanics: string[];
  /** Transparent notes describing active reaction, Swirl, shred, and AoE scaling assumptions. */
  reactionModelNotes?: string[];
}

export interface StatTargetBand {
  stat: StatKey;
  label: string;
  currentUnbuffedValue: number;
  currentCombatBuffedValue: number;
  minimumRequirement: number;
  optimalTarget: number;
  diminishingReturnPoint: number;
  shortfallOrExcess: number;
  marginalTeamDpsPerRollPct: number;
  influencingTeamEffects: string[];
  explanation: string;
  confidence: EffectConfidence;
}

export interface CharacterStatTargetReport {
  characterId: string;
  characterName: string;
  targets: StatTargetBand[];
}

export interface ObjectiveScoreResult {
  objective: OptimizationObjective;
  totalScore: number;
  feasible: boolean;
  failedHardGates: HardConstraintViolation[];
  components: {
    damageD: number;
    reliabilityR: number;
    buildB: number;
    accountA: number;
  };
  tradeOffSummary: string;
  sacrifices: string[];
}

export interface CharacterArtifactAllocation {
  characterId: string;
  characterName: string;
  slots: Partial<Record<ArtifactSlot, IndexedArtifactPiece | null>>;
  active2pcSets: string[];
  active4pcSets: string[];
  swapCountFromCurrent: number;
  borrowedFromTeammates: Array<{
    slotKey: ArtifactSlot;
    instanceId: string;
    previousOwner: string;
  }>;
}

export interface CandidateSolutionSummary {
  id: string;
  label: string;
  objective: OptimizationObjective;
  allocations: Record<string, CharacterArtifactAllocation>;
  evaluation: TeamCombatEvaluation;
  objectiveScore: ObjectiveScoreResult;
  dpsGainPct: number;
  practicalDpsGainPct: number;
  totalSwaps: number;
  reasons: string[];
}

export interface CharacterResinRoi {
  characterId: string;
  characterName: string;
  currentTeamDpsContributionPct: number;
  expectedTeamDpsGainPer1kResinPct: number;
  priorityRank: number;
  primaryTargetSet: string;
  recommendedAction: 'STOP' | 'FARM_DOMAIN' | 'STRONGBOX_ONLY' | 'USE_ELIXIR' | 'USE_DUST' | 'GUARANTEED_UPGRADE';
  weakestSlot: ArtifactSlot | null;
  expectedMedianRuns: number | null;
  expectedMeanRuns: number | null;
  expectedResinDaysRange: string;
  reasons: string[];
}

export interface SharedDomainSynergy {
  domainName: string;
  benefitingCharacters: string[];
  targetSets: string[];
  combinedTeamDpsGainPer1kResinPct: number;
  guidance: string;
}

export interface TeamResinRoiReport {
  perCharacter: CharacterResinRoi[];
  rankedUpgrades: Array<{
    rank: number;
    characterId: string;
    category: 'main_stat' | 'er_threshold' | 'set_bonus' | 'substat' | 'guaranteed';
    title: string;
    expectedTeamDpsGainPct: number;
    expectedResinCost: number | null;
    isGuaranteed: boolean;
    rationale: string;
  }>;
  sharedDomains: SharedDomainSynergy[];
  shouldStopFarmingTeam: boolean;
  stopFarmingSummary: string;
  costAssumptionsDisclaimer: string;
}

export interface TeamOptimizationRequest {
  team: CharacterBuildInput[];
  rawArtifacts: readonly unknown[];
  profiles?: Record<string, OwnedCharacterProfile>;
  ownedWeapons?: OwnedWeapon[];
  scenario?: Partial<CombatScenarioConfig>;
  config?: Partial<OptimizationConfig>;
  executionContext?: RecommendationExecutionContext;
}

export interface TeamBuildEvaluationResponse {
  snapshot: TeamBuildSnapshot;
  evaluation: TeamCombatEvaluation;
  statTargets: Record<string, CharacterStatTargetReport>;
  reliability: RecommendationReliability;
}

export interface TeamOptimizationResponse {
  snapshot: TeamBuildSnapshot;
  baseline: TeamCombatEvaluation;
  statTargets: Record<string, CharacterStatTargetReport>;
  recommended: CandidateSolutionSummary;
  alternatives: CandidateSolutionSummary[];
  resinRoi: TeamResinRoiReport;
  searchMetadata: {
    mode: 'exhaustive' | 'beam_coordinate';
    evaluatedCount: number;
    totalPrunedCandidates: number;
    truncated: boolean;
    elapsedMs: number;
  };
  reliability: RecommendationReliability;
}

export interface StageCacheKeys {
  buildKey: string;
  effectsKey: string;
  combatKey: string;
  targetsKey: string;
  searchKey: string;
  roiKey: string;
}

export function createEmptyStageCacheKeys(): StageCacheKeys {
  return {
    buildKey: '',
    effectsKey: '',
    combatKey: '',
    targetsKey: '',
    searchKey: '',
    roiKey: '',
  };
}
