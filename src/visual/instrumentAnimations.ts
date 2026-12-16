import { animate } from 'animejs'
import type { MusicEvent } from '../domain/music'

const MOTION_BY_PRESET: Record<string, { translateX?: number[]; translateY?: number[]; rotate?: number[]; scale?: number[] }> = {
  'guzheng-string': { translateX: [-18, 0], scale: [0.72, 1] },
  'pipa-burst': { rotate: [-18, 0], scale: [0.55, 1] },
  'daruan-pulse': { scale: [0.42, 1] },
  'sheng-cluster': { translateY: [24, 0], scale: [0.7, 1] },
  'xiao-breath': { translateX: [30, 0], translateY: [8, 0] },
  'qing-resonance': { scale: [0.28, 1] },
}

export function instrumentAnimationDuration(event: Pick<MusicEvent, 'duration'>) {
  return Math.max(520, Math.round(event.duration * 1_000))
}

export function animateInstrumentEvent(node: SVGElement, event: MusicEvent) {
  const motion = MOTION_BY_PRESET[event.visualPreset] ?? { scale: [0.65, 1] }
  return animate(node, {
    opacity: [0.2, Math.max(0.4, event.confidence)],
    duration: instrumentAnimationDuration(event),
    ease: 'outExpo',
    ...motion,
  })
}

export function animateAttackRing(node: SVGElement, event: MusicEvent) {
  return animate(node, {
    opacity: [Math.max(0.35, event.velocity), 0],
    scale: [0.35, 2.6],
    duration: 760,
    ease: 'outQuart',
  })
}
