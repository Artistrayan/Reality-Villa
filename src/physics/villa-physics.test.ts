import { describe, expect, it } from 'vitest';
import {
  VILLA_PHYSICS_CONFIG,
  VILLA_SURFACE_MATERIALS,
  estimateImpactEnergyJoules,
  shouldBreakOnImpact,
} from './villa-physics';

describe('villa physical material rules', () => {
  it('uses SI gravity and a deterministic fixed timestep', () => {
    expect(VILLA_PHYSICS_CONFIG.gravityMetersPerSecondSquared).toBe(-9.81);
    expect(VILLA_PHYSICS_CONFIG.fixedTimeStep).toBe(1 / 60);
  });

  it('gives carpet more impact absorption and friction than stone', () => {
    expect(VILLA_SURFACE_MATERIALS.carpet.impactAbsorption).toBeGreaterThan(VILLA_SURFACE_MATERIALS.stone.impactAbsorption);
    expect(VILLA_SURFACE_MATERIALS.carpet.friction).toBeGreaterThan(VILLA_SURFACE_MATERIALS.stone.friction);
  });

  it('calculates impact kinetic energy in joules', () => {
    expect(estimateImpactEnergyJoules(0.2, 3)).toBeCloseTo(0.9);
    expect(estimateImpactEnergyJoules(-1, 3)).toBe(0);
  });

  it('defines a glass break threshold without making carpet itself breakable', () => {
    expect(shouldBreakOnImpact('glass', 2)).toBe(true);
    expect(shouldBreakOnImpact('glass', 0.1)).toBe(false);
    expect(shouldBreakOnImpact('carpet', 100)).toBe(false);
  });
});
