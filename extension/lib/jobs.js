// Runs one analysis at a time. Starting or cancelling makes older results stale.
export function createJobs(spawn) {
  let jobId = 0, worker = null
  const stop = () => { worker?.terminate(); worker = null }
  return {
    start({sourceVersion, ...work}, {onProgress = () => {}, onDone, onError}) {
      stop()
      const id = ++jobId, mine = worker = spawn()
      const current = data => id === jobId && worker === mine && data?.jobId === id && data.sourceVersion === sourceVersion
      mine.onmessage = ({data}) => {
        if (!current(data)) return
        if (data.type === 'progress') return onProgress(data)
        stop()
        if (data.type === 'done') onDone(data)
        else onError(Error(data.message))
      }
      mine.onerror = event => {
        event.preventDefault?.()
        if (id !== jobId || worker !== mine) return
        stop()
        onError(Error('Analysis stopped unexpectedly. Try again.'))
      }
      mine.postMessage({...work, jobId: id, sourceVersion})
      return id
    },
    cancel() { jobId++; stop() },
    get running() { return worker !== null },
  }
}
