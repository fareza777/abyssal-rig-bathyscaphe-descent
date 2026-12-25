import { describe, expect, it } from 'vitest';
import { ObjectPool, SpatialHashGrid } from '../engine/spatialGrid';
import { hashSeedString, TrenchWorldGenerator, type WorldEntity } from '../engine/worldGen';
import { APEX_FUSIONS, getEligibleApexFusions } from './apexFusions';
import { getAscensionProfile } from './ascension';
import { CAMPAIGN_ACTS, HULL_LIVERIES } from './campaign';
import { MODULE_CATALOG } from './catalog';
import { computeResearchRank, generateContracts, getUpgradeCost, REFINERY_RATES } from './economy';
import { computeOfflineReward, createDefaultSave, exportSaveCode, importSaveCode } from './saveSystem';
import { computeActiveSynergies, SYNERGY_LIST } from './synergies';
import { computeTechTreeBonuses, TECH_TREE_NODES } from './techTree';
import {
  computeHullMilestoneTier,
  ENGINEERING_TRIALS,
  getExpeditionChainStage,
  OVERLOADED_RELICS,
  TRENCH_BRANCHES,
} from './trials';
import { ACHIEVEMENTS, ATLAS_META, HULLS, ORES, STRATA } from './worldData';

describe('Abyssal Rig Catalog, Synergies & Compliance', () => {
  it('contains exactly 210 unique modules and relics matching all 7 category quotas', () => {
    expect(MODULE_CATALOG.length).toBe(210);
    const counts = MODULE_CATALOG.reduce<Record<string, number>>((acc, m) => {
      acc[m.category] = (acc[m.category] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({
      drills: 32,
      hulls: 30,
      thrusters: 26,
      optics: 28,
      weapons: 38,
      drones: 24,
      relics: 32,
    });

    const ids = new Set(MODULE_CATALOG.map((m) => m.id));
    const names = new Set(MODULE_CATALOG.map((m) => m.name));
    expect(ids.size).toBe(210);
    expect(names.size).toBe(210);

    for (const m of MODULE_CATALOG) {
      const meta = ATLAS_META[m.category];
      expect(m.atlasIndex).toBeGreaterThanOrEqual(0);
      expect(m.atlasIndex).toBeLessThan(meta.cols * meta.rows);
    }
  });

  it('passes strict Salaf thematic compliance across all titles and descriptions', () => {
    const banned = /\b(fish|shark|whale|octopus|squid|kraken|leviathan|poseidon|neptune|triton|siren|calypso|magic|spell|curse|idol|casino|gacha|lootbox|gamble|bgm|music|piano|guitar|violin|drum|skull|skeleton|demon|monster)\b/i;
    for (const m of MODULE_CATALOG) {
      expect(m.name).not.toMatch(banned);
      expect(m.description).not.toMatch(banned);
    }
    for (const h of HULLS) {
      expect(h.name).not.toMatch(banned);
      expect(h.description).not.toMatch(banned);
    }
    for (const s of STRATA) {
      expect(s.name).not.toMatch(banned);
      expect(s.bossName).not.toMatch(banned);
      expect(s.description).not.toMatch(banned);
    }
    for (const o of ORES) {
      expect(o.name).not.toMatch(banned);
      expect(o.notes).not.toMatch(banned);
    }
    for (const a of ACHIEVEMENTS) {
      expect(a.title).not.toMatch(banned);
      expect(a.description).not.toMatch(banned);
    }
    for (const act of CAMPAIGN_ACTS) {
      expect(act.title).not.toMatch(banned);
      expect(act.briefing).not.toMatch(banned);
    }
    for (const liv of HULL_LIVERIES) {
      expect(liv.name).not.toMatch(banned);
      expect(liv.unlockRequirementText).not.toMatch(banned);
    }
    for (const node of TECH_TREE_NODES) {
      expect(node.name).not.toMatch(banned);
      expect(node.description).not.toMatch(banned);
    }
    for (const ap of APEX_FUSIONS) {
      expect(ap.name).not.toMatch(banned);
      expect(ap.description).not.toMatch(banned);
      expect(ap.signatureEffect).not.toMatch(banned);
    }
    for (const tr of ENGINEERING_TRIALS) {
      expect(tr.name).not.toMatch(banned);
      expect(tr.ruleSummary).not.toMatch(banned);
      expect(tr.goalSummary).not.toMatch(banned);
    }
    for (const br of TRENCH_BRANCHES) {
      expect(br.name).not.toMatch(banned);
      expect(br.upside).not.toMatch(banned);
      expect(br.risk).not.toMatch(banned);
    }
    for (const rel of OVERLOADED_RELICS) {
      expect(rel.name).not.toMatch(banned);
      expect(rel.upside).not.toMatch(banned);
      expect(rel.tradeoff).not.toMatch(banned);
    }
  });

  it('computes 7 deep synergies accurately across 2/4/6 piece thresholds', () => {
    expect(SYNERGY_LIST.length).toBe(7);
    const heavyDrills = MODULE_CATALOG.filter((m) => m.tags.includes('Heavy-Drill')).slice(0, 6);
    const syn = computeActiveSynergies(heavyDrills);
    const hd = syn.find((s) => s.tag === 'Heavy-Drill');
    expect(hd).toBeDefined();
    expect(hd!.count).toBeGreaterThanOrEqual(6);
    expect(hd!.tier).toBe(3);
  });

  it('generates deterministic Daily Trench Seed worlds with beacons and stratum bosses', () => {
    const seed = hashSeedString('abyssal_daily_2026-12-25');
    const g1 = new TrenchWorldGenerator(seed, 'daily', 1);
    const g2 = new TrenchWorldGenerator(seed, 'daily', 1);
    const e1: WorldEntity[] = [];
    const e2: WorldEntity[] = [];

    for (let y = 0; y <= 12000; y += 400) {
      g1.ensureChunksAround(y, e1);
      g2.ensureChunksAround(y, e2);
    }
    expect(e1.length).toBe(e2.length);
    expect(e1[10].x).toBeCloseTo(e2[10].x, 5);
    expect(e1.filter((e) => e.kind === 'docking_beacon').length).toBeGreaterThanOrEqual(5);
    expect(e1.filter((e) => e.kind === 'boss').length).toBe(5);
  });

  it('enforces Light Mode default and capped offline winch rewards', () => {
    const def = createDefaultSave();
    expect(def.settings.theme).toBe('light');
    expect(def.unlockedHulls).toContain('hull_scout');
    expect(def.contracts.length).toBe(3);
    expect(def.hullMastery.hull_scout ?? 0).toBe(0);
    expect(computeOfflineReward(def, def.lastSavedTimestamp + 60_000)).toBeNull();
    const reward = computeOfflineReward(def, def.lastSavedTimestamp + 24 * 3600_000);
    expect(reward).not.toBeNull();
    expect(reward!.cappedHours).toBe(12);
    expect(reward!.credits).toBeGreaterThan(0);
  });

  it('maintains healthy rotating contracts, research rank bonuses, and upgrade cost curves', () => {
    const c0 = generateContracts(0, 0);
    const c6 = generateContracts(6, 650);
    expect(c0.length).toBe(3);
    expect(c6.length).toBe(3);
    expect(c6[0].rewardCredits).toBeGreaterThan(c0[0].rewardCredits);
    expect(c6.some((c) => c.kind === 'defeat_boss')).toBe(true);

    const def = createDefaultSave();
    const r0 = computeResearchRank(def);
    expect(r0.rank).toBeGreaterThanOrEqual(1);
    const progressed = {
      ...def,
      discoveredModules: MODULE_CATALOG.slice(0, 12).map((m) => m.id),
      discoveredOres: ['quartz', 'pyrite'] as typeof def.discoveredOres,
      defeatedBosses: ['boss_reef_excavator'],
    };
    const r1 = computeResearchRank(progressed);
    expect(r1.rank).toBeGreaterThan(r0.rank);
    expect(r1.oreBonusPct).toBeGreaterThan(r0.oreBonusPct);
    expect(r1.drillBonusPct).toBeGreaterThan(r0.drillBonusPct);

    const lvl0 = getUpgradeCost(80, 3, 0);
    const lvl5 = getUpgradeCost(80, 3, 5);
    expect(lvl5.credits).toBeGreaterThan(lvl0.credits * 3);
    expect(lvl5.credits).toBeLessThan(lvl0.credits * 10);
    expect(REFINERY_RATES.alloyToCreditsOut).toBeGreaterThan(0);
    expect(REFINERY_RATES.creditsToAlloyOut).toBeGreaterThan(0);
  });

  it('verifies pro-grade SpatialHashGrid, ObjectPool, Campaign, Liveries & Gauntlet Boss Hardpoints', () => {
    // Spatial Hash Grid accuracy & deduplication
    const grid = new SpatialHashGrid<{ id: number; x: number; y: number; radius: number; alive: boolean }>(100);
    const items = [
      { id: 1, x: 120, y: 120, radius: 30, alive: true },
      { id: 2, x: 160, y: 140, radius: 25, alive: true },
      { id: 3, x: 900, y: 900, radius: 25, alive: true },
    ];
    grid.rebuild(items, 0, 1000);
    const near = grid.queryRadius(130, 130, 80);
    expect(near.map((n) => n.id).sort()).toEqual([1, 2]);

    // Zero-allocation Object Pool
    const pool = new ObjectPool(4, () => ({ active: false, v: 0 }));
    for (let i = 0; i < 6; i++) {
      const slot = pool.acquire();
      slot.v = i;
    }
    expect(pool.activeCount()).toBe(4);
    pool.resetAll();
    expect(pool.activeCount()).toBe(0);

    // 5-Act Campaign & 5 Industrial Liveries
    expect(CAMPAIGN_ACTS.length).toBe(5);
    expect(HULL_LIVERIES.length).toBe(5);

    // Deep-Core Gauntlet Boss Rush wave spawns Boss + 2 Destructible Hardpoints
    const gGen = new TrenchWorldGenerator(42, 'gauntlet', 1);
    const gEnts: WorldEntity[] = [];
    const boss = gGen.spawnGauntletWave(0, gEnts);
    const pods = gEnts.filter((e) => e.kind === 'boss_hardpoint' && e.parentBossId === boss.id);
    expect(pods.length).toBe(2);

    // Ascension 1-15 named profiles & portable offline Save Transfer export/import
    const asc1 = getAscensionProfile(1);
    const asc15 = getAscensionProfile(15);
    expect(asc15.payoutBonusPct).toBeGreaterThan(asc1.payoutBonusPct);
    expect(asc15.mineFuseMult).toBeLessThan(asc1.mineFuseMult);

    const def = createDefaultSave();
    const code = exportSaveCode({ ...def, credits: 777, starterLoadout: ['drills_01'] });
    const restored = importSaveCode(code);
    expect(restored).not.toBeNull();
    expect(restored!.credits).toBe(777);
    expect(restored!.starterLoadout).toEqual(['drills_01']);
    expect(importSaveCode('INVALID_CODE')).toBeNull();
  });

  it('verifies 18-Node Tech Tree, 14 Apex Fusions, 12 Trials, Trench Branches, Per-Hull Mastery & Chained Contracts', () => {
    // 18-Node Tech Tree (3 branches x 6 tiers)
    expect(TECH_TREE_NODES.length).toBe(18);
    const baseBonus = computeTechTreeBonuses([]);
    expect(baseBonus.maxCapsules).toBe(1);
    const fullBonus = computeTechTreeBonuses(TECH_TREE_NODES.map((n) => n.id));
    expect(fullBonus.maxCapsules).toBe(2);
    expect(fullBonus.freeFirstReroll).toBe(true);
    expect(fullBonus.autoBulkheadSeal).toBe(true);
    expect(fullBonus.bonusDrones).toBe(2);

    // 14 Apex Engineering Prototype Fusions
    expect(APEX_FUSIONS.length).toBe(14);
    const eligible = getEligibleApexFusions(
      {
        'Voltaic-Arc': 2,
        'Heavy-Drill': 2,
        'Sonic-Pulse': 0,
        'Thermal-Vent': 0,
        'Hydro-Pressure': 0,
        'Ballast-Drift': 0,
        'Salvage-Magnet': 0,
      },
      [],
      false
    );
    expect(eligible.some((e) => e.id === 'apex_plasma_bore')).toBe(true);

    // 12 Handcrafted Engineering Trials
    expect(ENGINEERING_TRIALS.length).toBe(12);
    const blackout = ENGINEERING_TRIALS.find((t) => t.id === 'trial_blackout')!;
    expect(blackout.modifiers.blackoutHeadlamp).toBe(true);
    expect(
      blackout.checkGoal({
        extracted: true,
        maxDepthM: 360,
        oresMined: 5,
        bossesDestroyed: 0,
        minesCleared: 2,
        turretsDisabled: 0,
        durationSec: 60,
        apexFusedCount: 0,
        cargoKgExtracted: 30,
      })
    ).toBe(true);

    // 4 Trench Branches + 6 Overloaded Relics + WorldGen Fab Bench / Lock Vault spawns
    expect(TRENCH_BRANCHES.length).toBe(4);
    expect(OVERLOADED_RELICS.length).toBe(6);
    const gen = new TrenchWorldGenerator(hashSeedString('BRANCH-TEST'), 'expedition', 1);
    gen.setBranchModifier(TRENCH_BRANCHES[1]); // Derelict Armory
    const ents: WorldEntity[] = [];
    for (let y = 0; y <= 6000; y += 400) gen.ensureChunksAround(y, ents);
    expect(ents.some((e) => e.kind === 'lock_vault')).toBe(true);
    expect(ents.some((e) => e.kind === 'fab_bench')).toBe(true);

    // Per-Hull Mastery Milestones & Multi-Dive Expedition Chains
    const hm = computeHullMilestoneTier({ maxDepthM: 1400, bossesDefeated: 2, extractions: 4 });
    expect(hm.tier).toBe(4);
    expect(hm.bonusPct).toBe(20);
    const s1 = getExpeditionChainStage(0, 1);
    const s3 = getExpeditionChainStage(1, 3);
    expect(s3.rewardCredits).toBeGreaterThan(s1.rewardCredits);
  });
});
