import type { AppMode } from '../domain/music'

export interface AppState {
  mode: AppMode
  entered: boolean
}

export type AppAction =
  | { type: 'enter' }
  | { type: 'select-mode'; mode: AppMode }

export const initialAppState: AppState = { mode: 'play', entered: false }

export function appReducer(state: AppState, action: AppAction): AppState {
  if (action.type === 'enter') return { ...state, entered: true }
  if (action.type === 'select-mode') return { ...state, mode: action.mode }
  return state
}
