class DictationInput extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(2048)
    this.offset = 0
    this.port.onmessage = () => {
      this.port.postMessage(this.frame.slice(0, this.offset))
      this.port.postMessage(null)
    }
  }
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (samples) {
      for (const value of samples) {
        this.frame[this.offset++] = value
        if (this.offset === this.frame.length) {
          this.port.postMessage(this.frame)
          this.offset = 0
        }
      }
    }
    return true
  }
}
registerProcessor('dictation-input', DictationInput)
