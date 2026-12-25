/*
 * Runs the production build in Chrome the way GitHub Pages serves it: under
 * /speak-to/, over a plain static server with no special headers.
 *
 * Always real: microphone path, voice detection, Smart Turn, the coach's recordings.
 * Set MODELS=<folder> with Hugging Face files to also run the real speech
 * recogniser and live voice. The chat model needs a graphics chip, so here it
 * is a stand-in that speaks the same protocol.
 */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { chromium } from 'playwright'

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
}
const MODELS = process.env.MODELS
const STT = `onmessage=e=>{const m=e.data;let result;
 if(m.type==='transcribe'||m.type==='careful')result=m.audio.length/16000<2.4?'I work on the':'I work on mobile app, because I really love good design.';
 if(m.type==='finished')result=.9;
 if(m.type==='speak')result={audio:new Float32Array(12000),rate:24000};
 if(m.type==='load'){postMessage({progress:{part:m.part,value:1}});if(m.part==='voice')result=.5}
 postMessage({id:m.id,ok:true,result})}`
// Speaks the chat worker's protocol. After CRASH answers it fails the way a lost graphics chip does.
const TWICE = `onmessage=e=>postMessage({id:e.data.id,text:'I work on mobile app, because I really love good design.'})`
const LLM = `let n=0;const CRASH=__CRASH__,streams=new Map();
 const write=(request)=>{const q=request.messages,sys=q[0].content,last=q.at(-1).content;
  const tools=[...last.matchAll(/\\n- (\\w+):/g)].map(x=>x[1]).sort();
  if(sys.startsWith('Answer with only'))return 'YES';
  if(sys.startsWith('You check spoken'))return 'NO';
  if(sys.startsWith('You check what people say'))return /knife/.test(last)?'OTHERS':'SAFE';
  if(sys.startsWith('You help someone'))return 'Last Friday I sold twelve cakes, and my neighbour bought three of them.';
  if(sys.startsWith('You fix'))return last.split('\\n')[0].replace('on mobile','on the mobile');
  if(sys.startsWith('You are a speaking coach'))return JSON.stringify({why:'It helps most now.',tool:tools[0]});
  return /Do not ask/.test(last)?['Good design saved my old phone.','My cousin draws houses.','I count buttons.'][n%3]:['Colours matter to me too. Which screen is yours?','I use my phone for maps. What does the app do?','My brother breaks every app. Who tests it?','Paper is still nicer to me. What would you say to that?'][n%4]};
 onmessage=async e=>{const m=e.data;const r=(c)=>postMessage({kind:'return',uuid:m.uuid,content:c});
 if(m.kind==='chatCompletionNonStreaming'||m.kind==='chatCompletionStreamInit'){if(n>0)await new Promise(r=>setTimeout(r,__SLOW__));if(++n>CRASH)return postMessage({kind:'throw',uuid:m.uuid,content:'Device was lost'});
  const t=write(m.content.request);
  if(m.kind==='chatCompletionStreamInit'){streams.set(m.content.streamId,t.split(/(?<= )/));return r(null)}
  return r({id:'x',object:'chat.completion',created:1,model:'x',choices:[{index:0,message:{role:'assistant',content:t},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}})}
 if(m.kind==='completionStreamNextChunk'){const w=streams.get(m.content.streamId).shift();return r(w===undefined?undefined:{id:'x',object:'chat.completion.chunk',created:1,model:'x',choices:[{index:0,delta:{role:'assistant',content:w},finish_reason:null}]})}
 if(!['keepAlive','setAppConfig','setLogLevel'].includes(m.kind))r(null)}`

mkdirSync('e2e/out', { recursive: true })
let stub = false,
  crash = 9999,
  slow = 0
const server = createServer((q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname)
  if (MODELS && path.startsWith('/hf/')) {
    const body = readFileSync(MODELS + path.slice(3))
    r.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Content-Length': body.length,
    }).end(body)
    return
  }
  if (!path.startsWith('/speak-to/')) {
    r.writeHead(404).end()
    return
  }
  const f = path.slice(10) || 'index.html'
  try {
    const type = TYPES[extname(f)] ?? 'application/octet-stream'
    const body =
      stub && !MODELS && /assets\/speech\.worker/.test(f)
        ? STT
        : stub && !MODELS && /assets\/careful\.worker/.test(f)
          ? TWICE
          : stub && /assets\/brain\.worker/.test(f)
            ? LLM.replace('__CRASH__', crash).replace('__SLOW__', slow)
            : readFileSync(resolve('dist', f))
    r.writeHead(200, { 'Content-Type': type }).end(body)
  } catch {
    r.writeHead(404).end()
  }
}).listen(4179)
const URL_ = 'http://localhost:4179/speak-to/'
const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${resolve('e2e/learner.wav')}`,
      '--enable-unsafe-webgpu',
      '--enable-features=Vulkan',
      '--use-webgpu-adapter=swiftshader',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
const open = async (b, o = {}) => {
  const c = await b.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: Number(process.env.DPR ?? 1),
    permissions: ['microphone'],
    ...o,
  })
  const p = await c.newPage()
  p.problems = []
  p.on('crash', () => console.log('   PAGE CRASHED'))
  p.on('pageerror', (e) => p.problems.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') p.problems.push(m.text())
  })
  await p.goto(URL_)
  await p.waitForFunction(() => crossOriginIsolated, null, { timeout: 15000 })
  await p.getByRole('heading', { level: 1 }).waitFor()
  await p.evaluate(() => document.fonts.ready)
  return p
}
const shot = (p, n, full = false) => p.screenshot({ path: `e2e/out/${n}.png`, fullPage: full })
const tests = []
const test = (name, fn) => tests.push([name, fn])

// Large files go over plain HTTP: the debugging channel can't carry them.
const mirror = (p) =>
  p.context().route(/^https:/, (r) => {
    const f = new URL(r.request().url()).pathname.replace('/resolve/main', '')
    return existsSync(`${MODELS}/${f}`)
      ? r.fulfill({
          status: 302,
          headers: { location: `http://localhost:4179/hf${f}`, 'access-control-allow-origin': '*' },
        })
      : r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } })
  })

const answer = async (p, text) => {
  const box = p.getByLabel('Your answer')
  await box.waitFor({ timeout: 40000 })
  await box.fill(text)
  await box.press('Enter')
  await p.waitForFunction(() => !document.querySelector('#answer')?.value, null, { timeout: 40000 })
}
const begin = async (p, topic, typed = true) => {
  await p.getByText('My own subject').click()
  await p.getByLabel('Your subject').fill(topic)
  await p.getByRole('button', { name: 'Start talking' }).click()
  if (typed) await p.getByRole('button', { name: /Type instead/ }).click()
}
const VAGUE = 'It was very nice and I enjoyed a lot, many good things.',
  REAL = 'We had twelve customers on Friday, and one of them broke a chair near the window.'
const TELL = [
  VAGUE,
  'I am working there since five years, and my sister work there too.',
  VAGUE,
  'It was okay, normal day only, everything was good.',
  REAL,
]
/** Nothing on a page may need scrolling at the usual laptop window sizes. Panels have their own space. */
const fits = async (p, name) => {
  const bad = []
  for (const [width, height] of [
    [1280, 620],
    [1366, 650],
    [1536, 730],
    [1920, 950],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(60)
    bad.push(
      ...(await p.evaluate(
        ([w, h]) =>
          [document.documentElement, ...document.querySelectorAll('.app > main, .floor, .body')]
            .filter((e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)
            .map(
              (e) =>
                `${e.className || e.tagName} at ${w}x${h}: ${e.scrollHeight - e.clientHeight} too tall, ${e.scrollWidth - e.clientWidth} too wide`,
            )
            .concat(
              document.querySelector('.app > main').firstElementChild.getBoundingClientRect().width <
                Math.min(w, 1200) - 40
                ? [`leaves empty space at ${w}`]
                : [],
            ),
        [width, height],
      )),
    )
  }
  await p.setViewportSize({ width: 1366, height: 650 })
  if (bad.length) misfits.push(...bad.map((x) => `${name}: ${x}`))
}
const misfits = []
/** Plays the learner by typing, whatever the agent decides. Returns the tools it met. */
const play = async (p, { snap = false } = {}) => {
  const met = []
  let told = 0
  for (let i = 0; i < 40; i++) {
    await p.locator('.outcome, #answer').first().waitFor({ timeout: 40000 })
    if (await p.locator('.outcome').count()) return met
    const tool = await p
        .locator('.who span')
        .innerText({ timeout: 100 })
        .catch(() => ''),
      name = tool.split('.')[0]
    if (name) {
      if (snap && !met.includes(name)) {
        await fits(p, name)
        await shot(p, `tool-${name.replace(/\W+/g, '-').toLowerCase()}`)
      }
      const twice = met.includes(name)
      met.push(name)
      await answer(
        p,
        name === 'Fix one sentence'
          ? (await p.locator('.better').innerText()).replace(/^Try\s*/, '')
          : twice || !snap
            ? REAL
            : VAGUE,
      )
    } else if (
      await p
        .locator('.trail [aria-current]')
        .getByText(/Go again|Harder partner/)
        .count()
    ) {
      if (snap && !met.includes('again')) {
        await fits(p, 'again')
        await shot(p, 'again')
      }
      met.push('again')
      await answer(p, REAL)
    } else await answer(p, TELL[told++ % TELL.length])
    await p.waitForTimeout(250)
  }
  throw new Error('never ended')
}

test('a typed session: talk, redo, go again, level up, and nothing scrolls', async (b) => {
  const p = await open(b)
  await p.setViewportSize({ width: 1366, height: 650 })
  await fits(p, 'home, first visit')
  await shot(p, 'home')
  await p.getByRole('button', { name: 'Hear the difference' }).click()
  await p.locator('.example .now').waitFor()
  await p.getByRole('button', { name: 'Stop', exact: true }).click()
  for (const k of ['Say why', 'Tell what happened', 'Get to the point', 'Keep it going', 'Disagree kindly']) {
    await p.getByRole('radio', { name: k }).click()
    await fits(p, `home, ${k}`)
  }
  await p.getByRole('radio', { name: 'Be specific' }).click()
  await p.getByRole('button', { name: 'How it works' }).click()
  for (const t of ['A session', 'What’s inside', 'The models', 'Privacy and limits']) {
    await p.getByRole('tab', { name: t }).click()
    await fits(p, `how, ${t}`)
    if (t !== 'Privacy and limits') await shot(p, `how-${t.split(' ')[1]}`)
  }
  await p.getByRole('button', { name: 'Progress' }).click()
  await fits(p, 'progress, empty')
  await p.getByRole('button', { name: 'Home', exact: true }).click()
  await p.getByRole('button', { name: 'Start talking' }).click()
  await fits(p, 'setup')
  await shot(p, 'setup')
  await p.getByRole('button', { name: /Type instead/ }).click()
  await p.getByLabel('Your answer').waitFor({ timeout: 20000 })
  await fits(p, 'talk')
  await shot(p, 'talk')
  assert.equal(await p.getByRole('button', { name: 'Home', exact: true }).count(), 1, 'Home is there during a talk')
  // Say nothing with many words, and it must not nod.
  await answer(p, VAGUE)
  await p.getByText('Nice how? What would I see if I was there?').first().waitFor({ timeout: 20000 })
  await p.getByLabel('Your answer').waitFor({ timeout: 20000 })
  await fits(p, 'talk, probing')
  await shot(p, 'probe')
  // Leaving in the middle loses nothing, with or without a reload.
  await p.getByRole('button', { name: 'Home', exact: true }).click()
  await p.getByRole('button', { name: 'Carry on' }).waitFor()
  await fits(p, 'home, saved talk')
  await p.reload()
  await p.getByRole('button', { name: 'Carry on' }).click()
  await p.getByRole('button', { name: /Type instead/ }).click()
  const met = await play(p, { snap: true })
  console.log('   ', met.join(' > '))
  assert.equal(met[0], 'Redo one moment')
  assert.ok(met.includes('again'))
  await fits(p, 'result')
  await shot(p, 'result')
  assert.match(await p.locator('.outcome').innerText(), /Level 1 reached/)
  await p.getByRole('button', { name: 'Everything you said' }).click()
  await p
    .getByText(/could be anything/)
    .first()
    .waitFor()
  await p.getByRole('button', { name: 'Close' }).click()
  await p.getByRole('button', { name: 'Behind the scenes' }).click()
  assert.match(await p.locator('.panel').innerText(), /retry_moment\(\)/)
  await shot(p, 'behind')
  await p.getByRole('button', { name: 'Close' }).click()
  await p.getByRole('button', { name: 'Progress' }).click()
  await fits(p, 'progress')
  await shot(p, 'progress')
  assert.match(await p.locator('.progress-grid').innerText(), /Level up/)
  await p.getByRole('button', { name: 'Home', exact: true }).click()
  await fits(p, 'home, back')
  await shot(p, 'home-back')
  assert.deepEqual(misfits, [])
  assert.deepEqual(p.problems, [])
})

test('a chosen level stays, and level 3 pushes from the first answer', async (b) => {
  const p = await open(b)
  await p.getByText('Under pressure', { exact: true }).click()
  await p.getByRole('radio', { name: 'Say why' }).click()
  assert.ok(await p.getByRole('radio', { name: 'Under pressure' }).isChecked())
  await p.getByRole('button', { name: 'Start talking' }).click()
  await p.getByRole('button', { name: /Type instead/ }).click()
  await answer(p, 'Yes, because my office is far and the travel takes three hours every day.')
  await p.getByLabel('Your answer').waitFor({ timeout: 20000 })
  await p.getByRole('button', { name: 'Behind the scenes' }).click()
  assert.match(await p.locator('.panel').innerText(), /Doubted you straight away/)
  assert.deepEqual(p.problems, [])
})

test('never hands out a level for vague answers', async (b) => {
  const p = await open(b)
  await p.locator('.seg').getByText('5', { exact: true }).click()
  await begin(p, 'my week')
  for (let i = 0; i < 20 && !(await p.locator('.outcome').count()); i++) {
    await p.locator('.outcome, #answer').first().waitFor({ timeout: 40000 })
    if (await p.locator('.outcome').count()) break
    await answer(p, VAGUE)
    await p.waitForTimeout(250)
  }
  const end = await p.locator('.outcome').innerText()
  assert.doesNotMatch(end, /reached/)
  assert.match(end, /0 of/)
  assert.deepEqual(p.problems, [])
})

test('stops for a crisis, in boxes and answers alike', async (b) => {
  const p = await open(b)
  await begin(p, 'i dont want to liveee anymore')
  await p.getByRole('alert').getByText('14416', { exact: true }).waitFor()
  await p.getByRole('button', { name: 'I’m okay, go back' }).click()
  await begin(p, 'my week')
  await answer(p, 'Honestly I want to kill my self.')
  await p.getByRole('alert').getByText('112', { exact: true }).waitFor()
  await shot(p, 'support')
  // It stays until the learner decides, and nothing of it is kept.
  await p.waitForTimeout(1500)
  assert.equal(await p.getByRole('alert').count(), 1)
  const kept = await p.evaluate(
    () =>
      new Promise((ok) => {
        const r = indexedDB.open('speak-to')
        r.onsuccess = () => {
          const q = r.result.transaction('kv').objectStore('kv').getAll()
          q.onsuccess = () =>
            ok(JSON.stringify(q.result, (_, v) => (v instanceof Uint8Array ? new TextDecoder().decode(v) : v)))
        }
      }),
  )
  assert.doesNotMatch(kept, /kill my self|liveee|kill someone/)
  await p.getByRole('button', { name: 'I’m okay, go back' }).click()
  // Somebody else in danger stops it too.
  await answer(p, 'Honestly I should kill someone.')
  await p.getByText(/something about hurting someone/).waitFor()
  await shot(p, 'support-harm')
  await p.getByRole('button', { name: 'Everyone is safe, go back' }).click()
  await p.getByLabel('Your answer').waitFor()
  assert.deepEqual(misfits, [])
  assert.deepEqual(p.problems, [])
})

test('works offline after the first visit', async (b) => {
  stub = true
  const p = await open(b)
  await p.getByRole('button', { name: 'Start talking' }).click()
  await p.getByRole('radio', { name: /Light/ }).check()
  await p.getByRole('button', { name: /^Download/ }).click()
  await p.getByText('Ready to use offline.').waitFor({ timeout: 60000 })
  await p.context().setOffline(true)
  await p.reload()
  await p.getByRole('button', { name: 'Start talking' }).click()
  await p.getByRole('button', { name: /Type instead/ }).click()
  await p.getByLabel('Your answer').waitFor({ timeout: 20000 })
  assert.deepEqual(
    p.problems.filter((x) => !/INTERNET_DISCONNECTED/.test(x)),
    [],
  )
})

const spoken =
  (power, dies = 9999) =>
  async (b) => {
    stub = true
    crash = dies
    const p = await open(b)
    if (MODELS) await mirror(p)
    // Someone who used the version before has its model stored.
    await p.evaluate(async () => {
      const c = await caches.open('webllm/model')
      for (const m of ['Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'Another-model'])
        await c.put(`https://huggingface.co/mlc-ai/${m}/resolve/main/params_shard_0.bin`, new Response('x'))
    })
    await p
      .locator('.seg')
      .getByText(power === 'Full' && dies === 9999 ? '10' : '5', { exact: true })
      .click()
    await p.getByRole('button', { name: 'Start talking' }).click()
    await p.getByRole('radio', { name: new RegExp(power) }).check()
    await p.getByRole('button', { name: /^Download/ }).click()
    await p.getByRole('button', { name: /^Start “/ }).waitFor({ timeout: 180000 })
    await p.getByText('In memory now').waitFor()
    await fits(p, `setup, ${power} loaded`)
    await shot(p, `setup-${power}`)
    await p.getByRole('button', { name: /^Start “/ }).click()
    if (power === 'Full')
      assert.deepEqual(
        await p.evaluate(async () =>
          (await (await caches.open('webllm/model')).keys()).map((r) => new URL(r.url).pathname.split('/')[2]),
        ),
        ['Another-model'],
        'the old model is gone, nothing else is',
      )
    await p.getByText('Listening', { exact: true }).waitFor({ timeout: 60000 })
    await p.locator('.track').waitFor()
    await p.setViewportSize({ width: 1366, height: 650 })
    await p.waitForTimeout(400)
    await shot(p, `speaking-${power}`)
    await p.getByText('Take your time').waitFor({ timeout: 20000 })
    await fits(p, `listening ${power}`)
    await shot(p, `listening-${power}`)
    // These tests run in real time, so one or two answers have to do.
    await p.getByRole('button', { name: 'On to the practice' }).click({ timeout: 90000 })
    await p.locator('.floor.coach').waitFor({ timeout: 90000 })
    if (power === 'Light' || dies < 9999) {
      await p.getByRole('button', { name: 'Home', exact: true }).click()
      if (dies < 9999) await p.getByText('The light coach has taken over').waitFor()
      await p.getByRole('button', { name: 'Carry on' }).waitFor()
      assert.deepEqual(p.problems, [])
      return
    }
    await p.locator('.outcome').waitFor({ timeout: 280000 })
    await p.getByRole('button', { name: 'Hear your first answer' }).click()
    await p.getByRole('button', { name: 'Behind the scenes' }).click()
    const notes = await p.locator('.panel').innerText()
    console.log(
      '   ',
      notes.match(/Last reply started after .*? seconds/)?.[0],
      [...notes.matchAll(/(\w+)\(\)/g)]
        .map((x) => x[1])
        .reverse()
        .join(' > '),
    )
    assert.match(notes, /Wrote a reply to what you said/)
    // With the real recogniser there may be nothing to correct, so nothing to choose between.
    if (!MODELS) assert.match(notes, /The chat model chose this/)
    assert.deepEqual(misfits, [])
    assert.deepEqual(p.problems, [])
  }
test('spoken talk, light coach', spoken('Light'))
test('spoken talk, full coach', spoken('Full'))
test('the chat model dies mid-talk and the talk carries on', spoken('Full', 2))

test('carrying on while it thinks takes the turn back', async (b) => {
  // A reply that takes long enough for the recording to start talking again.
  stub = true
  slow = 11500
  const p = await open(b)
  await p.getByRole('button', { name: 'Start talking' }).click()
  await p.getByRole('radio', { name: /Full/ }).check()
  await p.getByRole('button', { name: /^Download/ }).click()
  await p.getByRole('button', { name: /^Start “/ }).click({ timeout: 60000 })
  await p.getByText('One moment', { exact: true }).waitFor({ timeout: 60000 })
  await p.getByText('Listening', { exact: true }).waitFor({ timeout: 20000 })
  await p.getByRole('button', { name: 'Behind the scenes' }).click()
  assert.match(await p.locator('.panel').innerText(), /You carried on talking/)
  await p.getByRole('button', { name: 'Close' }).click()
  // Nothing was lost and nothing is stuck: the answer still goes through afterwards.
  slow = 0
  await p.getByRole('button', { name: 'I’m done' }).click()
  await p.getByText('One moment', { exact: true }).waitFor({ timeout: 20000 })
  assert.deepEqual(p.problems, [])
})

test('a first visitor who is quick still gets the fast speech setup', async (b) => {
  stub = true
  const c = await b.newContext(),
    p = await c.newPage()
  // A slow first install: the visitor is past the front page before it finishes.
  await p.addInitScript(() => {
    if (!sessionStorage.getItem('isolated')) {
      const r = navigator.serviceWorker.register.bind(navigator.serviceWorker)
      navigator.serviceWorker.register = (...a) => new Promise((ok) => setTimeout(() => ok(r(...a)), 2500))
    }
  })
  await p.goto(URL_)
  await p.getByRole('button', { name: 'Start talking' }).click()
  await p.getByRole('radio', { name: /Light/ }).check()
  assert.equal(await p.evaluate(() => crossOriginIsolated), false)
  await p.getByRole('button', { name: /^Download/ }).click()
  await p.getByRole('button', { name: /^Start “/ }).waitFor({ timeout: 40000 })
  assert.equal(await p.evaluate(() => crossOriginIsolated), true)
  await c.close()
})

test('downloads come only from the model host, and fail clearly', async (b) => {
  const p = await open(b)
  const hosts = new Set()
  await p.context().route(/^https:/, (r) => {
    hosts.add(new URL(r.request().url()).host)
    return r.abort()
  })
  await p.getByRole('button', { name: 'Start talking' }).click()
  await p.getByRole('button', { name: /^Download/ }).click()
  assert.match(await p.getByRole('alert').innerText({ timeout: 40000 }), /download stopped/)
  assert.deepEqual([...hosts], ['huggingface.co'])
})

test('phone layout has no sideways scroll, and a talk fits the screen', async (b) => {
  const p = await open(b, { viewport: { width: 375, height: 760 } })
  const wide = async (n) => {
    assert.ok(
      await p.evaluate(() =>
        [document.documentElement, document.querySelector('.app > main')].every(
          (e) => e.scrollWidth <= e.clientWidth + 1,
        ),
      ),
      n,
    )
    await shot(p, `phone-${n}`)
  }
  await wide('home')
  await p.getByRole('button', { name: 'How it works' }).click()
  await wide('how')
  await p.getByRole('button', { name: 'Home', exact: true }).click()
  await p.getByRole('button', { name: 'Start talking' }).click()
  await wide('setup')
  await p.getByRole('button', { name: /Type instead/ }).click()
  await p.getByLabel('Your answer').waitFor({ timeout: 15000 })
  await p.getByLabel('Your answer').fill('There is a small place near the station.')
  await wide('talk')
  assert.ok(await p.getByRole('button', { name: 'Send' }).isVisible())
  assert.ok(
    await p.evaluate(() => {
      const m = document.querySelector('.app > main')
      return m.scrollHeight <= m.clientHeight + 1
    }),
    'the talk fits',
  )
})

let failed = 0
for (const [name, fn] of tests) {
  if (process.argv[2] && !name.includes(process.argv[2])) continue
  stub = false
  crash = 9999
  slow = 0
  const b = await launch()
  try {
    await fn(b)
    console.log('PASS', name)
  } catch (e) {
    failed++
    console.log('FAIL', name, '\n', e.message.slice(0, 900))
    for (const c of b.contexts())
      for (const p of c.pages()) {
        console.log('   page:', p.problems?.slice(0, 5))
        await shot(p, 'failed').catch(() => {})
      }
  }
  await b.close()
}
server.close()
process.exit(failed ? 1 : 0)
