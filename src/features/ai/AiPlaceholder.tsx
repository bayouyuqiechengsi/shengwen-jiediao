import { useState } from 'react'

export function AiPlaceholder() {
  const [bpm, setBpm] = useState(84)
  const [duration, setDuration] = useState(30)
  const [taps, setTaps] = useState<number[]>([])

  return (
    <section className="ai-placeholder" aria-labelledby="ai-compose-title">
      <div className="ai-placeholder__copy">
        <small>AI COMPOSE · FUTURE FLOW</small>
        <h2 id="ai-compose-title">从一小段节奏，续写新的器乐声纹</h2>
        <p>
          该功能将在后期开发：用户先用统一敲击键输入节奏种子，再由模型以古筝、琵琶、大阮、笙、洞箫与磬的音色库创作全新段落。
        </p>
        <p>当前版本只展示交互流程，不调用模型，也不会生成伪结果。</p>
      </div>

      <div className="ai-placeholder__preview" aria-label="未来生成流程预览">
        <div className="rhythm-seed" aria-label="节奏种子">
          {taps.length > 0 && <i key={taps.length} data-testid="tap-ripple" aria-hidden="true" />}
          {Array.from({ length: Math.max(6, taps.length) }, (_, index) => (
            <span key={index} className={index < taps.length ? 'is-recorded' : ''} />
          ))}
        </div>
        <div className="ai-placeholder__morph" aria-hidden="true">
          {[3, 4, 5, 6, 7].map((sides) => <span key={sides} data-sides={sides}>{sides}</span>)}
        </div>
      </div>

      <div className="ai-placeholder__controls">
        <label>
          <span>速度 BPM</span>
          <input
            aria-label="速度 BPM"
            type="range" min="48" max="160" value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
          />
          <output>{bpm}</output>
        </label>
        <label>
          <span>生成时长</span>
          <select
            aria-label="生成时长"
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value))}
          >
            <option value="15">15 秒</option>
            <option value="30">30 秒</option>
            <option value="60">60 秒</option>
          </select>
        </label>
        <button
          type="button"
          aria-label="敲击节奏种子"
          onClick={() => setTaps((current) => [...current, performance.now()])}
        >
          统一敲击键
        </button>
        <span aria-live="polite">已记录 {taps.length} 次敲击</span>
        <button type="button" disabled aria-label="AI 续写功能开发中">
          AI 续写 · 后期开放
        </button>
      </div>
    </section>
  )
}
