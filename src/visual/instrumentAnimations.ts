import { animate } from 'animejs'
import type { MusicEvent } from '../domain/music'

const MOTION_BY_PRESET: Record<string, { translateX?: number[]; translateY?: number[]; rotate?: number[]; scale?: number[] }> = {
  'guzheng-string': { translateX: [-14, 3, 0], scale: [0.68, 1.08, 1] },
  'pipa-burst': { rotate: [-28, 8, -3, 0], scale: [0.38, 1.14, 0.96, 1] },
  'daruan-pulse': { translateY: [18, -4, 0], scale: [0.34, 1.1, 0.96, 1] },
  'sheng-cluster': { translateY: [34, -6, 0], scale: [0.58, 1.04, 1] },
  'xiao-breath': { translateX: [46, -8, 0], translateY: [12, -2, 0] },
  'qing-resonance': { rotate: [-12, 2, 0], scale: [0.2, 1.24, 0.92, 1] },
}

export function instrumentAnimationDuration(event: Pick<MusicEvent, 'duration'> & Partial<Pick<MusicEvent, 'phrase'>>) {
  // The event duration describes how long the sound is held. Attack motion must
  // stay short; otherwise a 30s held phrase would spend 30s scaling into view.
  return event.phrase
    ? Math.min(1_100, Math.max(420, Math.round(event.duration * 460)))
    : Math.max(520, Math.round(event.duration * 1_000))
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
