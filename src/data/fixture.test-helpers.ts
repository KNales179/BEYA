import { EMPTY_EXTRAS, type Workspace } from './types'

/** A tiny workspace for tests: one class of three learners, two tasks, one score each. */
export function tinyWorkspace(): Workspace {
  return {
    teacher: { id: 't1', honorific: "Ma'am", firstName: 'Liza', lastName: 'Cruz', school: 'Test High School' },
    schoolYear: {
      id: 'sy1',
      label: '2026–2027',
      start: '2026-08-24',
      end: '2027-05-28',
      periods: [
        { index: 1, start: '2026-08-24', end: '2026-10-30' },
        { index: 2, start: '2026-11-02', end: '2027-01-08' },
        { index: 3, start: '2027-01-11', end: '2027-03-19' },
        { index: 4, start: '2027-03-22', end: '2027-05-28' },
      ],
    },
    sections: [{ id: 'sec1', gradeLevel: 10, name: 'Kamagong' }],
    learners: ['a', 'b', 'c'].map((id, i) => ({
      id,
      sectionId: 'sec1',
      lrn: `30541215000${i}`,
      lastName: ['Reyes', 'Santos', 'Garcia'][i],
      firstName: ['Paolo', 'Maria', 'Kevin'][i],
      middleName: 'Cruz',
      suffix: '',
      sex: i === 1 ? ('F' as const) : ('M' as const),
      birthDate: '2011-03-14',
      guardianName: 'Parent',
      guardianContact: '0917 000 0000',
      schoolIdNumber: '',
    })),
    classes: [
      {
        id: 'cls1',
        sectionId: 'sec1',
        subject: 'Mathematics',
        subjectGroup: 'math-science',
        schedule: [{ day: 1, start: '07:30', end: '08:30', room: 'Room 204' }],
        setup: {
          system: 'deped',
          method: 'raw',
          scale: 'deped',
          decimals: 2,
          categories: [
            { id: 'ww', name: 'Written Works', weight: 40 },
            { id: 'pt', name: 'Performance Tasks', weight: 40 },
            { id: 'qa', name: 'Quarterly Assessment', weight: 20 },
          ],
        },
      },
    ],
    tasks: [
      { id: 'q1', classId: 'cls1', period: 2, categoryId: 'ww', name: 'Quiz 1', max: 20, date: '2026-11-05' },
      { id: 'q2', classId: 'cls1', period: 2, categoryId: 'ww', name: 'Quiz 2', max: 25, date: '2026-11-12' },
    ],
    scores: {
      'q1:a': { id: 'q1:a', taskId: 'q1', learnerId: 'a', value: 18, exempt: false },
      'q2:a': { id: 'q2:a', taskId: 'q2', learnerId: 'a', value: 20, exempt: false },
    },
    attendance: {},
    note: '',
    ...EMPTY_EXTRAS(),
  }
}
