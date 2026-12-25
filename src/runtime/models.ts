/** Everything that is downloaded, once, from Hugging Face. Sizes in MB. */
export const EARS = { id: 'onnx-community/moonshine-base-ONNX', mb: 67 }
export const VOICE = { id: 'onnx-community/Kokoro-82M-v1.0-ONNX', name: 'af_heart', mb: 93 }
export const BRAIN = { f16: 'Llama-3.2-3B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-3B-Instruct-q4f32_1-MLC', mb: 1810 }
/** Earlier versions of this app downloaded these. They are removed to free the space. */
export const OLD_BRAINS = ['Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC']
/** A different kind of model from EARS on purpose: when two unlike listeners agree, the words are probably right. */
export const CAREFUL = { id: 'onnx-community/whisper-base.en', mb: 78 }

export type Power = 'light' | 'full'
export type Part = 'ears' | 'voice' | 'brain' | 'careful'
export const PARTS: Record<Part, { name: string; model: string; what: string; mb: number }> = {
  ears: {
    name: 'Hears you',
    model: 'Moonshine, Silero VAD, Smart Turn',
    what: 'Turns speech into text, and notices when you’ve finished',
    mb: EARS.mb,
  },
  voice: {
    name: 'Speaks to you',
    model: 'Kokoro 82M',
    what: 'Your partner’s voice and your coach’s voice',
    mb: VOICE.mb,
  },
  brain: {
    name: 'Thinks',
    model: 'Llama 3.2 3B',
    what: 'Holds the conversation, and chooses what to practise next',
    mb: BRAIN.mb,
  },
  careful: {
    name: 'Listens twice',
    model: 'Whisper base',
    what: 'Double-checks your words before correcting them',
    mb: CAREFUL.mb,
  },
}
export const PARTS_FOR: Record<Power, Part[]> = { light: ['ears'], full: ['ears', 'voice', 'brain', 'careful'] }
export const downloadMB = (p: Power) => PARTS_FOR[p].reduce((n, k) => n + PARTS[k].mb, 0)
