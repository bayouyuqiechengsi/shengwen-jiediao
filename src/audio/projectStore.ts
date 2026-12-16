import type { AnalysisResult } from './uploadAnalyzer'

const DATABASE_NAME = 'shengwen-jiediao'
const STORE_NAME = 'analysis-projects'
const FALLBACK_PREFIX = 'shengwen-project:'

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveProject(result: AnalysisResult) {
  const stored = {
    ...result,
    audioUrl: undefined,
    metadata: {
      ...result.metadata,
      reselectionRequired: result.metadata.reselectionRequired || Boolean(result.audioUrl),
    },
  }
  if (typeof indexedDB === 'undefined') {
    localStorage.setItem(`${FALLBACK_PREFIX}${result.id}`, JSON.stringify(stored))
    return
  }
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(stored)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
  database.close()
}

export async function loadProject(id: string): Promise<AnalysisResult | undefined> {
  if (typeof indexedDB === 'undefined') {
    const value = localStorage.getItem(`${FALLBACK_PREFIX}${id}`)
    return value ? JSON.parse(value) as AnalysisResult : undefined
  }
  const database = await openDatabase()
  const result = await new Promise<AnalysisResult | undefined>((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id)
    request.onsuccess = () => resolve(request.result as AnalysisResult | undefined)
    request.onerror = () => reject(request.error)
  })
  database.close()
  return result
}
