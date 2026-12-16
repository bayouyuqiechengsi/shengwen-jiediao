#!/usr/bin/env python3
"""Build the deterministic reference score used by the browser demo."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

os.environ.setdefault("NUMBA_CACHE_DIR", "/tmp/shengwen-numba-cache")

import numpy as np
import scipy.signal

scipy.signal.hann = scipy.signal.windows.hann

import librosa


PENTATONIC = {
    6: "gong",   # F#
    8: "shang",  # G#
    10: "jue",   # A#
    1: "zhi",    # C#
    3: "yu",     # D#
}


def nearest_pentatonic_midi(midi_value: float) -> int:
    candidates = [midi for midi in range(24, 109) if midi % 12 in PENTATONIC]
    return min(candidates, key=lambda midi: abs(midi - midi_value))


def analyze(input_path: Path) -> dict:
    signal, sample_rate = librosa.load(input_path, sr=22050, mono=True)
    duration = len(signal) / sample_rate
    onset_times = librosa.onset.onset_detect(
        y=signal,
        sr=sample_rate,
        units="time",
        backtrack=True,
    )
    tempo, _ = librosa.beat.beat_track(y=signal, sr=sample_rate)
    bpm = float(np.asarray(tempo).reshape(-1)[0])
    if bpm > 100:
        bpm /= 2

    events = []
    for index, start in enumerate(onset_times):
        start = float(start)
        end = float(onset_times[index + 1]) if index + 1 < len(onset_times) else duration
        event_duration = max(0.08, min(2.5, end - start))
        sample_start = int(start * sample_rate)
        sample_end = min(len(signal), sample_start + int(min(0.35, event_duration) * sample_rate))
        segment = signal[sample_start:sample_end]
        if len(segment) < 32:
            continue

        raw_pitch = librosa.yin(segment, fmin=80, fmax=1500, sr=sample_rate)
        finite_pitch = raw_pitch[np.isfinite(raw_pitch)]
        frequency = float(np.median(finite_pitch)) if len(finite_pitch) else 369.99
        midi = nearest_pentatonic_midi(float(librosa.hz_to_midi(frequency)))
        mapped_frequency = float(librosa.midi_to_hz(midi))
        rms = float(np.sqrt(np.mean(np.square(segment))))
        velocity = float(np.clip(rms * 14, 0.18, 1.0))
        semitone_error = abs(float(librosa.hz_to_midi(frequency)) - midi)
        confidence = float(np.clip(1 - semitone_error / 3, 0.35, 0.98))

        events.append({
            "id": f"reference-guzheng-{index + 1:04d}",
            "source": "analysis",
            "instrument": "guzheng",
            "startTime": round(start, 4),
            "duration": round(event_duration, 4),
            "midi": midi,
            "pitch": librosa.midi_to_note(midi, unicode=False),
            "frequency": round(mapped_frequency, 3),
            "scaleDegree": PENTATONIC[midi % 12],
            "velocity": round(velocity, 4),
            "confidence": round(confidence, 4),
            "visualPreset": "guzheng-string",
        })

    return {
        "id": "chunjiang-huayueye-reference",
        "title": "春江花月夜",
        "mode": "analyze",
        "duration": round(duration, 4),
        "bpm": round(bpm, 2),
        "root": "F#",
        "scale": "pentatonic",
        "audioUrl": "/audio/reference/chunjiang-huayueye.mp3",
        "tracks": [{"instrument": "guzheng", "events": events}],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    score = analyze(args.input)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(score, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {len(score['tracks'][0]['events'])} events to {args.output}")


if __name__ == "__main__":
    main()
