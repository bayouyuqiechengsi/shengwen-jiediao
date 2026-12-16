import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { MusicEvent, Score } from '../../src/domain/music'

const root = resolve(import.meta.dirname, '../..')

const instrumentFiles = [
  'guzheng-fs4.mp3',
  'pipa-fs4.mp3',
  'daruan-cs3.mp3',
  'sheng-fs4.mp3',
  'xiao-fs4.mp3',
  'qing-c5-placeholder.mp3',
]

function isFiniteEvent(event: MusicEvent, duration: number) {
  return Number.isFinite(event.startTime)
    && Number.isFinite(event.duration)
    && event.startTime >= 0
    && event.startTime <= duration
    && event.duration > 0
}

describe('prepared audio assets', () => {
  it('contains all six non-empty browser instrument samples', () => {
    for (const name of instrumentFiles) {
      const path = resolve(root, 'public/audio/instruments', name)
      expect(existsSync(path), `${name} should exist`).toBe(true)
      expect(statSync(path).size, `${name} should not be empty`).toBeGreaterThan(1000)
    }
  })

  it('contains an untouched web copy of the reference track', () => {
    const path = resolve(root, 'public/audio/reference/chunjiang-huayueye.mp3')
    expect(existsSync(path)).toBe(true)
    expect(statSync(path).size).toBeGreaterThan(1_000_000)
  })

  it('emits a sorted reference score with complete events', () => {
    const scorePath = resolve(root, 'public/data/reference-score.json')
    const score = JSON.parse(readFileSync(scorePath, 'utf8')) as Score
    const events = score.tracks.flatMap((track) => track.events)
    const times = events.map((event) => event.startTime)

    expect(score.mode).toBe('analyze')
    expect(score.scale).toBe('pentatonic')
    expect(score.duration).toBeGreaterThan(600)
    expect(events.length).toBeGreaterThan(100)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(events.every((event) => isFiniteEvent(event, score.duration))).toBe(true)

    for (const event of events) {
      expect(event).toEqual(expect.objectContaining({
        id: expect.any(String),
        source: 'analysis',
        instrument: expect.any(String),
        midi: expect.any(Number),
        pitch: expect.any(String),
        frequency: expect.any(Number),
        scaleDegree: expect.stringMatching(/^(gong|shang|jue|zhi|yu)$/),
        velocity: expect.any(Number),
        confidence: expect.any(Number),
        visualPreset: expect.any(String),
      }))
    }
  })
})
