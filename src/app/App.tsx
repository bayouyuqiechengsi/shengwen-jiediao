import { useReducer } from 'react'
import { AiPlaceholder } from '../features/ai/AiPlaceholder'
import { appReducer, initialAppState } from './appReducer'

export function App() {
  const [state, dispatch] = useReducer(appReducer, initialAppState)

  if (!state.entered) {
    return (
      <main>
        <p>声音成为形状，时间成为空间</p>
        <h1>声纹解调</h1>
        <button type="button" onClick={() => dispatch({ type: 'enter' })}>进入体验</button>
      </main>
    )
  }

  return (
    <main>
      <h1>声纹解调</h1>
      <nav aria-label="模式选择">
        {(['play', 'analyze', 'ai'] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={state.mode === mode} onClick={() => dispatch({ type: 'select-mode', mode })}>
            {mode === 'play' ? 'PLAY' : mode === 'analyze' ? 'ANALYZE' : 'AI COMPOSE'}
          </button>
        ))}
      </nav>
      {state.mode === 'ai' && <AiPlaceholder />}
    </main>
  )
}
