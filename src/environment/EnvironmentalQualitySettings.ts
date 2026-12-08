import type { Quality } from '../engine/save'

export type EnvironmentQualityProfile = {
  quality: Quality
  rainCount: number
  snowCount: number
  windParticleCount: number
  waterRipples: number
  birdCount: number
  butterflyCount: number
  headlightsSpotlight: boolean
  wetReflections: boolean
  snowAccumulation: boolean
}

export const ENV_QUALITY_PROFILES: Record<Quality, EnvironmentQualityProfile> = {
  low: {
    quality: 'low',
    rainCount: 220,
    snowCount: 160,
    windParticleCount: 40,
    waterRipples: 6,
    birdCount: 4,
    butterflyCount: 4,
    headlightsSpotlight: false,
    wetReflections: true,
    snowAccumulation: false,
  },
  medium: {
    quality: 'medium',
    rainCount: 520,
    snowCount: 380,
    windParticleCount: 80,
    waterRipples: 12,
    birdCount: 8,
    butterflyCount: 8,
    headlightsSpotlight: false,
    wetReflections: true,
    snowAccumulation: true,
  },
  high: {
    quality: 'high',
    rainCount: 950,
    snowCount: 680,
    windParticleCount: 140,
    waterRipples: 20,
    birdCount: 14,
    butterflyCount: 14,
    headlightsSpotlight: true,
    wetReflections: true,
    snowAccumulation: true,
  },
  ultra: {
    quality: 'ultra',
    rainCount: 1450,
    snowCount: 980,
    windParticleCount: 200,
    waterRipples: 28,
    birdCount: 20,
    butterflyCount: 20,
    headlightsSpotlight: true,
    wetReflections: true,
    snowAccumulation: true,
  },
}

export function getEnvironmentQualityProfile(quality: Quality): EnvironmentQualityProfile {
  return ENV_QUALITY_PROFILES[quality] ?? ENV_QUALITY_PROFILES.high
}
