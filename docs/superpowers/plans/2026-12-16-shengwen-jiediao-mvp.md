# 声纹解调 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个电脑端优先、手机可打开的实时音乐可视化网站，完成用户键盘视听演奏、默认曲与上传音乐同步动画、识别结果环形图、录制回放、杂志卡片/原图导出，并为 AI 续写保留诚实的后期功能入口。

**Architecture:** 使用单页 React 应用和统一 `Score → MusicEvent → VisualEvent` 数据管线。人工按键、参考曲预分析数据、用户上传分析结果最终都进入同一事件调度器；Anime.js 驱动 SVG/DOM 的短时动画，CSS 透视和时间切片形成 Chronophase 式 2.5D 纵深。Tone.js 负责采样音色和统一音频时钟，Meyda/Web Audio 负责上传音乐的浏览器端基础分析。

**Tech Stack:** React 19.3.1、TypeScript、Vite 8.4.4、Anime.js 5.0.1、Tone.js 15.1.22、Meyda 5.6.3、Vitest 5.1.2、Playwright 1.66.0、SVG、Web Audio API、IndexedDB、Canvas 2D。

**Spec:** `设计文档/产品与交互设计规格.md`

## Global Constraints

- 产品名称固定为“声纹解调”。
- 三种入口为 `PLAY`、`ANALYZE`、`AI COMPOSE`；第一版的 `AI COMPOSE` 仅展示后期功能，不调用模型、不生成伪结果。
- 所有音乐画面必须是实时动画，不播放预渲染视频。
- 五声音级固定映射：宫/Do=三角形、商/Re=四边形、角/Mi=五边形、徵/Sol=六边形、羽/La=七边形。
- 六件乐器固定为古筝、琵琶、大阮、笙、洞箫、磬；大阮第一版允许用中阮素材降调近似，但必须在音频鸣谢中说明。
- 默认曲为用户提供的《春江花月夜》MP3，主奏层按古筝处理。
- 任意上传曲不承诺高精度逐乐器分离；识别信心不足时必须降级为旋律、低频、打击、持续音、纹理五通道。
- 声音卡片使用固定竖向杂志排版；另提供无界面元素的原图 PNG 导出。
- 桌面端提供完整键盘体验；移动端可播放、查看并用触摸按钮触发音符。
- 所有第三方音频都必须保留来源与许可；磬的石质风铃文件只作测试占位，不得在最终说明中标成真实磬。

## Review Focus

- 浏览器禁止自动播放时：应用必须等待用户点击“进入/播放”，不能出现无声但时间轴已运行的状态。
- 上传损坏文件、非音频或超大文件时：显示可恢复错误，不覆盖上一次成功分析结果。
- 10 分 29 秒默认曲播放时：DOM/SVG 活跃节点数必须有上限，历史事件应折叠为时间切片，避免内存持续增长。
- 暂停、拖动、重新播放时：音频时间、事件高亮和空间层位置必须重新对齐，不能重复触发已过去事件。
- 音频素材加载失败时：明确标出失败乐器并禁用对应按键，不能让整个舞台崩溃。

---

## File Structure

```text
OPC音乐可视化/
├── package.json
├── vite.config.ts
├── playwright.config.ts
├── public/
│   ├── audio/reference/chunjiang-huayueye.mp3
│   ├── audio/instruments/*.mp3
│   └── data/reference-score.json
├── scripts/
│   ├── prepare-instrument-samples.sh
│   └── analyze-reference.py
├── src/
│   ├── app/App.tsx
│   ├── app/appReducer.ts
│   ├── domain/music.ts
│   ├── domain/instruments.ts
│   ├── audio/audioEngine.ts
│   ├── audio/eventScheduler.ts
│   ├── audio/uploadAnalyzer.ts
│   ├── audio/projectStore.ts
│   ├── visual/VisualStage.tsx
│   ├── visual/noteGeometry.ts
│   ├── visual/instrumentAnimations.ts
│   ├── visual/timeSlices.ts
│   ├── features/play/PlayPanel.tsx
│   ├── features/play/usePerformanceRecorder.ts
│   ├── features/analyze/AnalyzePanel.tsx
│   ├── features/analyze/InstrumentDonut.tsx
│   ├── features/ai/AiPlaceholder.tsx
│   ├── features/export/ExportDialog.tsx
│   ├── features/export/renderExport.ts
│   ├── styles/tokens.css
│   ├── styles/app.css
│   └── main.tsx
├── tests/
│   ├── domain/music.test.ts
│   ├── audio/audioEngine.test.ts
│   ├── audio/eventScheduler.test.ts
│   ├── audio/uploadAnalyzer.test.ts
│   ├── visual/noteGeometry.test.ts
│   ├── visual/timeSlices.test.ts
│   ├── features/play.test.tsx
│   ├── features/analyze.test.tsx
│   ├── features/ai.test.tsx
│   └── features/export.test.ts
└── e2e/core-flows.spec.ts
```

### Task 1: Scaffold the App and Lock the Domain Contracts

**Files:**
- Create: `package.json`, `vite.config.ts`, `index.html`, `src/main.tsx`
- Create: `src/app/App.tsx`, `src/app/appReducer.ts`
- Create: `src/domain/music.ts`, `src/domain/instruments.ts`
- Create: `tests/domain/music.test.ts`

**Interfaces:**
- Produces: `InstrumentId`, `ScaleDegree`, `MusicEvent`, `MusicTrack`, `Score`, `AppMode`, `sortEvents(score: Score): MusicEvent[]`, `polygonSides(degree: ScaleDegree): 3 | 4 | 5 | 6 | 7`.

- [ ] **Step 1: Create the Vite/React/TypeScript package manifest**

Pin the versions in the plan header and add scripts `dev`, `build`, `test`, `test:run`, and `e2e`.

- [ ] **Step 2: Write failing domain tests**

Test that events from multiple tracks are globally sorted without dropping simultaneous events; test the five exact scale-degree polygon mappings; test that an unsupported scale degree is rejected by TypeScript rather than silently assigned a shape.

- [ ] **Step 3: Run the domain tests and verify failure**

Run: `npm test -- --run tests/domain/music.test.ts`  
Expected: FAIL because the domain modules do not exist.

- [ ] **Step 4: Implement the domain types and app mode reducer**

`AppMode` must be `'play' | 'analyze' | 'ai'`. `MusicEvent` must include `id`, `source`, `instrument`, `startTime`, `duration`, `midi`, `pitch`, `frequency`, `scaleDegree`, `velocity`, `confidence`, and `visualPreset`.

- [ ] **Step 5: Run tests and production build**

Run: `npm test -- --run tests/domain/music.test.ts && npm run build`  
Expected: PASS and Vite build completes without TypeScript errors.

- [ ] **Step 6: Initialize version control and commit**

Run: `git init`, then commit as `scaffold shengwen jiediao app`.

### Task 2: Prepare Licensed Instrument Assets and the Reference Track

**Files:**
- Create: `scripts/prepare-instrument-samples.sh`
- Create: `scripts/analyze-reference.py`
- Create: `public/audio/instruments/*.mp3`
- Create: `public/audio/reference/chunjiang-huayueye.mp3`
- Create: `public/data/reference-score.json`
- Modify: `设计文档/音频素材来源清单.md`

**Interfaces:**
- Produces: six browser-loadable sample URLs and one `Score` JSON matching Task 1.

- [ ] **Step 1: Copy the provided reference MP3 into the public reference folder**

Keep the original file untouched; use the ASCII web filename `chunjiang-huayueye.mp3`.

- [ ] **Step 2: Add the deterministic sample preparation script**

The script must use explicit source filenames and timestamps, output mono MP3 files normalized to a consistent peak, and never overwrite `assets/audio/source/`.

- [ ] **Step 3: Generate one playable base sample per instrument**

Outputs: `guzheng-fs4.mp3`, `pipa-fs4.mp3`, `daruan-cs3.mp3`, `sheng-fs4.mp3`, `xiao-fs4.mp3`, `qing-c5-placeholder.mp3`. Preserve the `placeholder` suffix for the non-authentic qing candidate.

- [ ] **Step 4: Generate the reference score**

`analyze-reference.py` must extract onset times and predominant pitch for the full song, map pitch classes to the F♯ pentatonic set, and emit all detected events in chronological order under the guzheng track. Additional low-frequency/percussive/sustained/texture events may be emitted as analysis channels, but must not be mislabeled as specifically recognized instruments.

- [ ] **Step 5: Validate every output**

Run `ffprobe` over all output audio and parse `reference-score.json` with a JSON validator. Expected: non-zero duration for every audio file, sorted finite event times within the reference duration, and no missing required `MusicEvent` fields.

- [ ] **Step 6: Commit**

Commit as `prepare licensed instrument and reference audio`.

### Task 3: Build the Shared Audio Clock and Event Scheduler

**Files:**
- Create: `src/audio/audioEngine.ts`
- Create: `src/audio/eventScheduler.ts`
- Create: `tests/audio/audioEngine.test.ts`
- Create: `tests/audio/eventScheduler.test.ts`

**Interfaces:**
- Consumes: `MusicEvent[]`, sample URLs from Task 2.
- Produces: `createAudioEngine(): AudioEngine`, `createEventScheduler(clock, events): EventScheduler`.
- `AudioEngine` exposes `unlock()`, `loadSamples()`, `playEvent(event)`, `playBuffer(url, offset)`, `pause()`, `seek(seconds)`, and `dispose()`.
- `EventScheduler` exposes `play(from)`, `pause()`, `seek(seconds)`, `stop()`, `subscribe(listener)`, and `currentTime()`.

- [ ] **Step 1: Write scheduler tests with a fake audio clock**

Cover chronological dispatch, simultaneous events, pause/resume, seek without replaying past events, stop/reset, a rejected pre-unlock play request, and a missing-sample event that reports an error without stopping other tracks.

- [ ] **Step 2: Run tests and verify failure**

Run: `npm test -- --run tests/audio/audioEngine.test.ts tests/audio/eventScheduler.test.ts`  
Expected: FAIL because scheduler modules do not exist.

- [ ] **Step 3: Implement the minimal scheduler and audio engine**

Use the audio-context clock as the source of truth. Schedule with a short look-ahead window; do not use DOM animation timestamps as the master clock.

- [ ] **Step 4: Add autoplay-lock behavior**

`unlock()` must be called from a pointer or keyboard gesture; transport actions remain disabled until it resolves.

- [ ] **Step 5: Run tests**

Run: `npm test -- --run tests/audio/audioEngine.test.ts tests/audio/eventScheduler.test.ts`  
Expected: PASS.

- [ ] **Step 6: Commit**

Commit as `add shared audio clock and score scheduler`.

### Task 4: Implement the Reusable 2.5D Visual Event Engine

**Files:**
- Create: `src/visual/VisualStage.tsx`
- Create: `src/visual/noteGeometry.ts`
- Create: `src/visual/instrumentAnimations.ts`
- Create: `src/visual/timeSlices.ts`
- Create: `tests/visual/noteGeometry.test.ts`
- Create: `tests/visual/timeSlices.test.ts`

**Interfaces:**
- Consumes: dispatched `MusicEvent` values from Task 3.
- Produces: `VisualStage`, `buildNoteGeometry(event)`, `animateInstrumentEvent(node, event)`, `TimeSliceManager`.

- [ ] **Step 1: Write geometry tests**

Assert exact polygon side counts, stable polygon vertices for snapshot export, pitch-to-Y mapping across octaves, velocity-to-size clamping, deterministic instrument color tokens, and compaction that never leaves more than 12 detailed slices or 400 live SVG nodes.

- [ ] **Step 2: Run tests and verify failure**

Run: `npm test -- --run tests/visual/noteGeometry.test.ts tests/visual/timeSlices.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement persistent note glyphs and transient attack rings**

The core polygon remains in its time slice; the attack ring expands and is removed after fading. Use Anime.js timelines, not CSS keyframes, so replay and seek can reconstruct state.

- [ ] **Step 4: Implement the six instrument motion presets**

Guzheng uses horizontal string drawing; pipa uses short line bursts; daruan uses slow low pulse; sheng uses staggered vertical clusters; xiao uses a curved breath path; qing uses layered resonance rings.

- [ ] **Step 5: Add bounded time slices**

Keep no more than 12 detailed slices and 400 live SVG nodes. Fold older slices into simplified aggregate layers so the 10-minute reference track remains stable.

- [ ] **Step 6: Add Front and Timeline views**

Both views must use the same event nodes; only the camera/perspective transform changes.

- [ ] **Step 7: Run tests and commit**

Run: `npm test -- --run tests/visual/noteGeometry.test.ts tests/visual/timeSlices.test.ts`; commit as `add realtime spatial music visual engine`.

### Task 5: Build PLAY Mode with Recording and Replay

**Files:**
- Create: `src/features/play/PlayPanel.tsx`
- Create: `src/features/play/usePerformanceRecorder.ts`
- Create: `tests/features/play.test.tsx`

**Interfaces:**
- Consumes: `AudioEngine`, `EventScheduler`, `MusicEvent`, six instrument definitions.
- Produces: `PlayPanel` and `usePerformanceRecorder(): PerformanceRecorder` with `start`, `record`, `stop`, `clear`, and `toScore`.

- [ ] **Step 1: Write interaction tests**

Test that Q/W/E/R/T produce the five polygon degrees; instrument-bank keys select or trigger the six instrument presets; repeated keydown events are ignored; recording preserves every press in time order; replay sends the saved score to the shared scheduler.

- [ ] **Step 2: Run tests and verify failure**

Run: `npm test -- --run tests/features/play.test.tsx`  
Expected: FAIL.

- [ ] **Step 3: Implement keyboard and touch controls**

Desktop uses keyboard; mobile renders five note pads plus an instrument selector. A key press must call the same `playEvent` and visual-dispatch path used by replay.

- [ ] **Step 4: Implement record, stop, clear, and replay**

Record relative start time and duration; replay must be deterministic and must not layer a new live performance unless recording is explicitly restarted.

- [ ] **Step 5: Add missing-sample UI state**

Disable only the affected instrument and show its name next to the error.

- [ ] **Step 6: Run tests and commit**

Run: `npm test -- --run tests/features/play.test.tsx`; commit as `add interactive performance recording and replay`.

### Task 6: Build ANALYZE Mode, Default Preset, and Instrument Donut

**Files:**
- Create: `src/audio/uploadAnalyzer.ts`
- Create: `src/audio/projectStore.ts`
- Create: `src/features/analyze/AnalyzePanel.tsx`
- Create: `src/features/analyze/InstrumentDonut.tsx`
- Create: `tests/audio/uploadAnalyzer.test.ts`
- Create: `tests/features/analyze.test.tsx`

**Interfaces:**
- Consumes: reference score, uploaded `File`, shared scheduler and visual stage.
- Produces: `analyzeUpload(file): Promise<AnalysisResult>`, `saveProject(result)`, `loadProject(id)`, `InstrumentDonut`.

- [ ] **Step 1: Write analyzer tests**

Test supported MP3/WAV, rejected non-audio, decode failure, explicit oversized-file handling, onset/channel event ordering, low-confidence five-channel fallback, and preservation of a prior successful result after a failed upload.

- [ ] **Step 2: Write donut tests**

Test that segment size uses activity share, not confidence; confidence affects opacity/outer ring; clicking a segment emits the selected instrument; all-zero input renders an explicit empty state.

- [ ] **Step 3: Run tests and verify failure**

Run: `npm test -- --run tests/audio/uploadAnalyzer.test.ts tests/features/analyze.test.tsx`  
Expected: FAIL.

- [ ] **Step 4: Implement the default Bank/preset behavior**

Selecting the reference Bank loads the full reference audio and score, then waits for a user gesture before synchronized playback.

- [ ] **Step 5: Implement browser-side upload analysis**

Use Meyda/Web Audio for loudness, low/mid/high energy, spectral centroid and onset-like transients. Pitch extraction may use a lightweight predominant-pitch function. Never label a five-channel fallback as confirmed guzheng/pipa/etc.

- [ ] **Step 6: Implement local persistence**

Store analysis JSON and audio metadata in IndexedDB. If the raw file exceeds the storage policy, retain analysis and request re-selection for future replay rather than silently failing.

- [ ] **Step 7: Synchronize seek and replay**

Seeking must clear transient nodes, reconstruct persistent nodes up to the seek time, and resume future dispatch from the new cursor.

- [ ] **Step 8: Run tests and commit**

Run: `npm test -- --run tests/audio/uploadAnalyzer.test.ts tests/features/analyze.test.tsx`; commit as `add uploaded music analysis and synchronized visualization`.

### Task 7: Add the AI Future-Feature Placeholder

**Files:**
- Create: `src/features/ai/AiPlaceholder.tsx`
- Modify: `src/app/App.tsx`
- Test: `tests/features/ai.test.tsx`

**Interfaces:**
- Produces: a non-functional but complete future-flow explanation.

- [ ] **Step 1: Write the placeholder test**

Assert that BPM, duration and rhythm-seed controls are visible as a preview; the main action is disabled; copy explicitly says the feature is in later development; no request is made to any AI endpoint.

- [ ] **Step 2: Implement the placeholder**

Show a short conceptual animation of neutral rhythm dots growing into colored instrument polygons. Do not offer fake output or randomized “generation”.

- [ ] **Step 3: Run the test and commit**

Run: `npm test -- --run tests/features/ai.test.tsx`; commit as `add honest ai compose roadmap placeholder`.

### Task 8: Implement Magazine Card and Raw Image Export

**Files:**
- Create: `src/features/export/ExportDialog.tsx`
- Create: `src/features/export/renderExport.ts`
- Create: `tests/features/export.test.ts`

**Interfaces:**
- Consumes: current stage SVG, project metadata, donut summary.
- Produces: `renderRawPng(input): Promise<Blob>` and `renderMagazineCard(input): Promise<Blob>`.

- [ ] **Step 1: Write export tests**

Test fixed portrait card dimensions, required title/metadata fields, donut inclusion only for Analyze mode, instrument legend inclusion for Play mode, and raw export exclusion of navigation and panels.

- [ ] **Step 2: Run tests and verify failure**

Run: `npm test -- --run tests/features/export.test.ts`  
Expected: FAIL.

- [ ] **Step 3: Implement deterministic SVG-to-canvas rendering**

Inline computed styles and fonts before drawing. Use the same stage bounds for both exports so the raw image matches the card crop.

- [ ] **Step 4: Implement the fixed magazine composition**

Use a 4:5 portrait canvas with one dominant artwork area, asymmetric title block, compact metadata line, and either donut or instrument legend. No freeform drag editor.

- [ ] **Step 5: Add download and error states**

Use PNG Blob downloads; if a browser blocks or cannot render the export, retain the current project and show a retry action.

- [ ] **Step 6: Run tests and commit**

Run: `npm test -- --run tests/features/export.test.ts`; commit as `add magazine card and raw artwork export`.

### Task 9: Apply the Final Visual System and Responsive Behavior

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/app.css`
- Modify: all feature components for semantic labels and focus states
- Create: `e2e/core-flows.spec.ts`

**Interfaces:**
- Consumes: all earlier components.
- Produces: final desktop and mobile presentation.

- [ ] **Step 1: Define the visual tokens**

Use near-black background, thin luminous strokes, restrained instrument colors, readable Chinese typography, 44px minimum touch targets, and reduced-motion fallbacks.

- [ ] **Step 2: Write Playwright core-flow tests**

Cover entering after audio unlock, one keyboard note, record/replay, default reference playback, upload error recovery, donut filtering, AI placeholder, magazine export, raw export, and a 390px mobile viewport.

- [ ] **Step 3: Implement responsive layouts**

Desktop keeps controls around the stage; mobile places the stage above a touch tray and hides nonessential panels behind a sheet without removing playback.

- [ ] **Step 4: Add reduced-motion and keyboard accessibility**

`prefers-reduced-motion` disables camera drift and replaces repeated particle bursts with opacity changes; all controls receive visible focus and accessible names.

- [ ] **Step 5: Run full verification**

Run: `npm test -- --run`, `npm run build`, and `npm run e2e`.  
Expected: all unit/component tests pass, production build succeeds, and every core flow passes in Chromium desktop and mobile emulation.

- [ ] **Step 6: Perform a manual 10-minute stability pass**

Play the full reference track at normal speed or a scripted accelerated clock; confirm live SVG nodes never exceed 400, event sync stays within the chosen tolerance, and memory does not grow continuously.

- [ ] **Step 7: Commit**

Commit as `finish responsive shengwen jiediao mvp`.

## Final Verification Checklist

- [ ] `npm test -- --run` passes.
- [ ] `npm run build` passes.
- [ ] `npm run e2e` passes.
- [ ] Default reference track cannot start before audio unlock.
- [ ] Pause, seek, replay and mode changes keep audio and visuals synchronized.
- [ ] PLAY recording preserves every note and replays through the shared scheduler.
- [ ] ANALYZE makes no unsupported claim of exact instrument separation for arbitrary uploads.
- [ ] AI COMPOSE visibly states that it is a future feature and performs no network call.
- [ ] Magazine card and raw artwork exports both produce downloadable PNG files.
- [ ] Audio credits list every non-CC0 asset and the qing placeholder is labeled accurately.
