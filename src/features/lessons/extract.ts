// Reading a module or textbook on the device (Plan/02 §18). Each library loads only when a file of its
// kind is opened. PDFs get "[[page N]]" markers so each lesson keeps its page numbers.

export type Progress = (message: string) => void

export async function extractText(file: File, progress: Progress = () => {}): Promise<string> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(file, progress)
  if (name.endsWith('.docx')) return readDocx(file)
  if (file.type.startsWith('image/')) return readImage(file, progress)
  if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) return file.text()
  throw new Error('unsupported')
}

async function readPdf(file: File, progress: Progress): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages: string[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    progress(`${n} / ${doc.numPages}`)
    const page = await doc.getPage(n)
    const content = await page.getTextContent()
    // Rebuild lines from the text items: a new line wherever the item says so or the baseline moves.
    let line = ''
    let lastY: number | null = null
    const lines: string[] = []
    for (const item of content.items) {
      if (!('str' in item)) continue
      const y = item.transform[5]
      if (lastY != null && Math.abs(y - lastY) > 2 && line.trim()) {
        lines.push(line.trim())
        line = ''
      }
      line += item.str + (item.hasEOL ? '\n' : '')
      lastY = y
    }
    if (line.trim()) lines.push(line.trim())
    pages.push(`[[page ${n}]]\n${lines.join('\n')}`)
  }
  return pages.join('\n')
}

async function readDocx(file: File): Promise<string> {
  const mammoth = await import('mammoth/mammoth.browser.js')
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
  return result.value
}

async function readImage(file: File, progress: Progress): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  progress('…')
  const worker = await createWorker(['eng', 'fil'], 1, {
    logger: (m: { status: string; progress: number }) => progress(`${m.status} ${Math.round(m.progress * 100)}%`),
  })
  try {
    const { data } = await worker.recognize(file)
    return data.text
  } finally {
    await worker.terminate()
  }
}
