import type { Think } from '../src/agents/state.ts'
/** A chat model on the CPU, standing in for WebGPU. Needs `npm i --no-save node-llama-cpp`. */
export async function loadModel(file: string): Promise<Think> {
  const lib: string = process.env.LLAMA ?? 'node-llama-cpp'
  const { getLlama, LlamaCompletion } = await import(lib)
  const grammars = new Map<string, unknown>()
  const llama = await getLlama({ gpu: false, logLevel: 'error' })
  const model = await llama.loadModel({ modelPath: file })
  const completion = new LlamaCompletion({
    contextSequence: (await model.createContext({ contextSize: 2048, threads: 2 })).getSequence(),
  })
  const noThink = /q3|Qwen3/i.test(file) ? '<think>\n\n</think>\n\n' : ''
  return async (system, messages, o = {}) => {
    const prompt = /llama/i.test(file)
      ? `<|start_header_id|>system<|end_header_id|>\n\n${system}<|eot_id|>${messages.map((m) => `<|start_header_id|>${m.role}<|end_header_id|>\n\n${m.content}<|eot_id|>`).join('')}<|start_header_id|>assistant<|end_header_id|>\n\n`
      : /gemma/i.test(file)
        ? `<start_of_turn>user\n${system}\n\n${messages.map((m, i) => `${i ? `<start_of_turn>${m.role === 'user' ? 'user' : 'model'}\n` : ''}${m.content}<end_of_turn>\n`).join('')}<start_of_turn>model\n`
        : `<|im_start|>system\n${system}<|im_end|>\n${messages.map((m) => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join('')}<|im_start|>assistant\n${noThink}`
    // The same constraint the browser uses: only JSON of the asked shape can come out.
    let grammar: unknown
    if (o.schema) {
      const k = JSON.stringify(o.schema)
      grammar = grammars.get(k) ?? (await llama.createGrammarForJsonSchema(o.schema))
      grammars.set(k, grammar)
    }
    return (
      await completion.generateCompletion(model.tokenize(prompt, true), {
        maxTokens: o.max ?? 60,
        temperature: o.temperature ?? 0.4,
        seed: 7,
        ...(grammar ? { grammar } : {}),
        customStopTriggers: ['<|im_end|>', '<|eot_id|>', '<end_of_turn>'],
      })
    ).trim()
  }
}
