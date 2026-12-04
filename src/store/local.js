// Single write path for the browser data that cloud sync carries to your Google account.
// Every write records when the key changed (qa.sync.meta) and tells listeners, so the sync engine
// knows what to upload — even for changes made offline or before sync finished loading.

// Keys that go into a backup file and are saved to the account.
// The Guidewire lab (public/practice-site/insurecore) is a separate page: it writes its own keys straight to
// localStorage, never through writeLocal, so the sync engine finds its changes by comparing values (EXTERNAL_KEYS).
// insurecore.user (who is logged in to the lab) stays per browser.
export const EXTERNAL_KEYS = [
  'insurecore.lab.solved', // lab tickets finished
  'insurecore.lab', // the ticket in progress and its ticked steps
  'insurecore.db', // the lab's policies, claims and bills, which the ticket steps check
  'insurecore.clock', // Test Lab time travel
  'insurecore.defects', // seeded defects switched on
]
export const BACKUP_KEYS = ['qa.progress', 'qa.mock.history', 'qa.settings', 'qa.lessons', ...EXTERNAL_KEYS]
export const SYNCED_KEYS = BACKUP_KEYS

const META_KEY = 'qa.sync.meta'
const listeners = new Set()

export function readMeta() {
  try {
    const meta = JSON.parse(localStorage.getItem(META_KEY))
    return meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {}
  } catch {
    return {}
  }
}

export function writeMeta(meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  } catch {
    // storage blocked: sync falls back to comparing values on the next run
  }
}

// value is a string, or null to remove the key.
export function writeLocal(key, value) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Storage full or blocked; the in-memory copy still works for this visit.
  }
  if (SYNCED_KEYS.includes(key)) writeMeta({ ...readMeta(), [key]: Date.now() })
  listeners.forEach((l) => l(key))
}

export function onLocalChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
