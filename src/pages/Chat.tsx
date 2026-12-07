import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatedStamp } from '../components/brand/AnimatedStamp'
import { IconSend } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { useWorkspace } from '../data/AppData'
import { answer, type Reply } from '../domain/assistant'
import { t } from '../lib/i18n'

interface Turn {
  id: number
  question: string
  reply: Reply
}

/**
 * Ask BEYA (Stage 4, layer 1): questions answered from the teacher's own records, on this device. It
 * reads, never changes, and nothing is sent anywhere. The conversation is not saved.
 */
export default function Chat() {
  const { ws } = useWorkspace()
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(1)
  const welcome = answer(ws, 'help', new Date())

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [turns])

  const ask = (question: string) => {
    const q = question.trim()
    if (!q) return
    setTurns((list) => [...list, { id: nextId.current++, question: q, reply: answer(ws, q, new Date()) }])
    setText('')
  }

  const replyView = (r: Reply, onPick?: (q: string) => void) => (
    <div className="flex flex-col gap-2">
      <p>{r.text}</p>
      {r.items && r.items.length > 0 && (
        <ul className={onPick ? 'flex flex-wrap gap-2' : 'flex flex-col gap-1 text-sm'}>
          {r.items.map((item) =>
            onPick ? (
              <li key={item}>
                <button type="button" className="chip hover:ring-1 hover:ring-brand" onClick={() => onPick(item)}>
                  {item}
                </button>
              </li>
            ) : (
              <li key={item} className="rounded-lg bg-surface-2 px-3 py-1.5">
                {item}
              </li>
            ),
          )}
        </ul>
      )}
      {r.link && (
        <Link to={r.link.to} className="link self-start text-sm">
          {r.link.label} →
        </Link>
      )}
    </div>
  )

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <PageHeader title={t.chat.title} eyebrow={t.chat.eyebrow} />
      <div className="flex flex-col gap-4 pb-32">
        <div className="flex gap-3">
          <AnimatedStamp className="h-9 w-9 flex-none" label={t.app.name} />
          <div className="card flex-1 p-4">{replyView(welcome, ask)}</div>
        </div>
        {turns.map((turn) => (
          <div key={turn.id} className="flex flex-col gap-3">
            <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2 font-semibold text-brand-ink">{turn.question}</p>
            <div className="flex gap-3">
              <AnimatedStamp className="h-9 w-9 flex-none" label={t.app.name} />
              <div className="card flex-1 p-4" role="status">
                {replyView(turn.reply, turn.reply.intent === 'unknown' ? ask : undefined)}
              </div>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form
        className="fixed inset-x-0 bottom-[4.5rem] z-10 mx-auto flex w-full max-w-3xl gap-2 px-4 lg:bottom-6 lg:pl-[16rem]"
        onSubmit={(e) => {
          e.preventDefault()
          ask(text)
        }}
      >
        <input className="input flex-1 shadow-lg" value={text} onChange={(e) => setText(e.target.value)} placeholder={t.chat.placeholder} aria-label={t.chat.placeholder} autoFocus />
        <button type="submit" className="btn btn-primary shadow-lg" disabled={!text.trim()} aria-label={t.chat.send}>
          <IconSend size={16} />
        </button>
      </form>
      <p className="fixed inset-x-0 bottom-[2.6rem] mx-auto hidden max-w-3xl px-4 text-center text-[0.68rem] text-muted lg:bottom-1 lg:block lg:pl-[16rem]">{t.chat.privacy}</p>
    </div>
  )
}
