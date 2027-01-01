import { useEffect, useRef, useState } from 'react'
import { Mic, Square, LoaderCircle } from 'lucide-react'
import { api, useSpace } from './state'

type Props = {
  insert: (text: string) => void
  pending: (busy: boolean) => void
  target?: string
}

function encode(frames: Float32Array[], rate: number) {
  const length = frames.reduce((total, frame) => total + frame.length, 0)
  const audio = new Float32Array(length)
  let offset = 0
  for (const frame of frames) {
    audio.set(frame, offset)
    offset += frame.length
  }
  const ratio = rate / 16000
  const pcm = new Int16Array(Math.floor(length / ratio))
  for (let i = 0; i < pcm.length; i++) {
    const start = Math.floor(i * ratio)
    const end = Math.max(start + 1, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = start; j < end; j++) sum += audio[j]
    pcm[i] = Math.round(32767 * Math.max(-1, Math.min(1, sum / (end - start))))
  }
  const bytes = new Uint8Array(pcm.buffer)
  let raw = ''
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(raw)
}

let owner: symbol | undefined
export function Voice({ insert, pending, target = '' }: Props) {
  const w = useSpace()
  const [phase, setPhase] = useState('idle')
  const [seconds, setSeconds] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const actions = useRef<{ stop?: () => void; cancel?: () => void }>({})
  const disabled = w.runtime.remote
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.code !== 'Space' || !e.ctrlKey || !e.shiftKey || e.altKey || e.isComposing) return
      const el = button.current
      if (!el || el.closest('[role=dialog]') !== document.querySelector('[role=dialog]')) return
      e.preventDefault()
      if (!e.repeat) el.click()
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      actions.current.cancel?.()
    }
  }, [])
  if (disabled) return null

  async function start() {
    if (owner) return w.notify('请先结束另一处录音')
    if (!navigator.mediaDevices?.getUserMedia) return w.notify('请使用本机工作台地址并允许麦克风')
    const id = Symbol()
    owner = id
    pending(true)
    setPhase('opening')
    setSeconds(0)
    let stream: MediaStream | undefined
    let audio: AudioContext | undefined
    let timer: number | undefined
    let node: AudioWorkletNode | undefined
    const frames: Float32Array[] = []
    function release() {
      clearInterval(timer)
      stream?.getTracks().forEach(track => track.stop())
      node?.disconnect()
      if (audio && audio.state !== 'closed') void audio.close()
    }
    function finish() {
      release()
      if (owner !== id) return
      owner = undefined
      actions.current = {}
      pending(false)
      setPhase('idle')
    }
    actions.current.cancel = finish
    try {
      audio = new AudioContext()
      await audio.resume()
      if (owner !== id) return
      stream = await navigator.mediaDevices.getUserMedia({audio: { channelCount: 1, noiseSuppression: true }})
      if (owner !== id) return release()
      await audio.audioWorklet.addModule('/dictate.js')
      if (owner !== id) return release()
      const rate = audio.sampleRate
      node = new AudioWorkletNode(audio, 'dictation-input')
      node.port.onmessage = async event => {
        if (owner !== id) return
        if (event.data !== null) return frames.push(event.data)
        release()
        try {
          const result = await api<{text:string}>('voice', {pcm: encode(frames, rate)})
          if (owner === id) insert(result.text)
        } catch (error) {
          if (owner === id) alert((error as Error).message)
        } finally { finish() }
      }
      audio.createMediaStreamSource(stream).connect(node).connect(audio.destination)
      setPhase('recording')
      const started = Date.now()
      const stop = () => {
        if (!actions.current.stop || owner !== id) return
        actions.current.stop = undefined
        clearInterval(timer)
        setPhase('processing')
        node?.port.postMessage('flush')
        stream?.getTracks().forEach(track => track.stop())
      }
      actions.current.stop = stop
      stream.getAudioTracks()[0].onended = stop
      timer = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - started) / 1000)
        setSeconds(elapsed)
        if (elapsed >= 60) stop()
      }, 250)
    } catch (error) {
      if (owner !== id) return
      finish()
      alert((error as Error).name === 'NotAllowedError'
        ? '请在浏览器地址栏允许本机工作台使用麦克风，然后重试。'
        : '无法启动录音，请检查麦克风是否可用，或刷新后重试。')
    }
  }

  const recording = phase === 'recording'
  return <button type="button" ref={button} className={'voiceInput '+phase}
    title="本机中文听写 · Ctrl + Shift + 空格 · 每段最多 60 秒"
    aria-keyshortcuts="Control+Shift+Space"
    disabled={phase === 'processing' || w.busy}
    onClick={() => {
      if (phase === 'idle') void start()
      else if (phase === 'opening') actions.current.cancel?.()
      else actions.current.stop?.()
    }}>
    {recording ? <Square/> : phase === 'processing' ? <LoaderCircle/> : <Mic/>}
    {recording ? '停止 '+seconds+'秒' : phase === 'processing' ? '识别中…' :
      phase === 'opening' ? '取消等待' : '语音输入'+target}
  </button>
}
