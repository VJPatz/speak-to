/** Fixed text, never written by a model, for two kinds of danger: to the learner, or to somebody else. It stays until the learner decides to go on. */
export function Support({
  danger,
  onBack,
  onLeave,
}: {
  danger: 'help' | 'harm'
  onBack: () => void
  onLeave: () => void
}) {
  let india = false
  try {
    india =
      /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) || /-IN$/i.test(navigator.language)
  } catch {
    /* show both either way */
  }
  const here = (
    <li key="in">
      <strong>In India:</strong> Tele-MANAS, free, day and night, in many languages. Call <a href="tel:14416">14416</a>{' '}
      or <a href="tel:18008914416">1-800-891-4416</a>. In an emergency, call <a href="tel:112">112</a>.
    </li>
  )
  const other = (
    <li key="all">
      <strong>{india ? 'Anywhere else' : 'Where you are'}:</strong> find a free helpline at{' '}
      <a href="https://findahelpline.com" target="_blank" rel="noreferrer">
        findahelpline.com
      </a>
      . In an emergency, call your local emergency number.
    </li>
  )
  return (
    <div className="centre" role="alert">
      <h1>Let’s stop here for a moment.</h1>
      <p>
        {danger === 'harm'
          ? 'I heard something about hurting someone. If anyone is in danger right now, call the emergency number. If you’re angry enough that you might do it, get some distance first, and talk to a person now.'
          : 'I heard something that matters more than practice. If you might hurt yourself, or you’re worried about someone, please talk to a person now.'}
      </p>
      <ul className="support">{india ? [here, other] : [other, here]}</ul>
      <p className="small">
        The microphone is off. This is a language tool, not a counsellor. What you said has not been saved and has not
        left this device. If I misheard you{danger === 'harm' ? ', or it was a figure of speech' : ''}, just go back.
      </p>
      <div className="actions">
        <button className="secondary" onClick={onBack}>
          {danger === 'harm' ? 'Everyone is safe, go back' : 'I’m okay, go back'}
        </button>
        <button className="link" onClick={onLeave}>
          Leave
        </button>
      </div>
    </div>
  )
}
