import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { tinyWorkspace } from '../data/fixture.test-helpers'
import {
  deleteScores,
  deleteTask,
  getSession,
  loadWorkspace,
  putAttendance,
  putClass,
  putNote,
  putScore,
  putTask,
  saveWorkspace,
  setSession,
  wipeDevice,
} from './database'

afterEach(async () => {
  await wipeDevice()
})

describe('the device database', () => {
  it('has nothing before a sign-in', async () => {
    expect(await loadWorkspace()).toBeNull()
    expect(await getSession()).toBeNull()
  })

  it('gives back the workspace it saved', async () => {
    await saveWorkspace(tinyWorkspace())
    expect(await loadWorkspace()).toEqual(tinyWorkspace())
  })

  it('keeps single changes across a reload', async () => {
    const ws = tinyWorkspace()
    await saveWorkspace(ws)
    await putScore({ id: 'q1:b', taskId: 'q1', learnerId: 'b', value: 11, exempt: false })
    await putTask({ ...ws.tasks[1], name: 'Quiz 2 (long)' })
    await putClass({ ...ws.classes[0], subject: 'Math' })
    await putAttendance({ id: 'cls1:2026-11-09', classId: 'cls1', date: '2026-11-09', records: { a: { status: 'late', note: '' } } })
    await putNote('Check Quiz 2')

    const back = await loadWorkspace()
    expect(back?.scores['q1:b'].value).toBe(11)
    expect(back?.tasks.find((t) => t.id === 'q2')?.name).toBe('Quiz 2 (long)')
    expect(back?.classes[0].subject).toBe('Math')
    expect(back?.attendance['cls1:2026-11-09'].records.a.status).toBe('late')
    expect(back?.note).toBe('Check Quiz 2')
  })

  it('deletes a task and its scores', async () => {
    await saveWorkspace(tinyWorkspace())
    await deleteTask('q1')
    await deleteScores(['q1:a'])
    const back = await loadWorkspace()
    expect(back?.tasks.map((t) => t.id)).toEqual(['q2'])
    expect(back?.scores['q1:a']).toBeUndefined()
  })

  it('remembers the session', async () => {
    await setSession({ teacherId: 't1', demo: true, signedInAt: '2026-12-01T08:00:00.000Z' })
    expect(await getSession()).toEqual({ teacherId: 't1', demo: true, signedInAt: '2026-12-01T08:00:00.000Z' })
  })

  it('signing out leaves nothing on the device', async () => {
    await saveWorkspace(tinyWorkspace())
    await setSession({ teacherId: 't1', demo: true, signedInAt: '2026-12-01T08:00:00.000Z' })
    await wipeDevice()
    expect(await loadWorkspace()).toBeNull()
    expect(await getSession()).toBeNull()
  })
})
