import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, posix } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ftpPath, FtpService } from '../src/main/services/ftp'

describe('FTP path validation', () => {
  it('normalizes paths and blocks FTP command injection', () => {
    expect(ftpPath('/files/../upload/report.txt')).toBe('/upload/report.txt')
    expect(() => ftpPath('/upload/report.txt\r\nDELE /important')).toThrow('line breaks')
  })
})

const destination = '/Projects/校准软件'
const locales = destination + '/locales'
const cn = locales + '/cn'
const en = locales + '/en'
const directory = (name: string) => ({ name, isDirectory: true })
const file = (name: string) => ({ name, isDirectory: false })
const ftpError = (message: string) => Object.assign(new Error('550 ' + message), { code: 550 })

function uploadFixture(contents: Record<string, ReturnType<typeof file>[]> = { [destination]: [] }) {
  const directories = new Map(Object.entries(contents))
  const list = vi.fn(async (path: string) => {
    const entries = directories.get(path)
    if (!entries) throw ftpError(path + " can't be listed")
    return entries
  })
  const send = vi.fn(async (command: string) => {
    if (!command.startsWith('MKD ')) throw new Error('Unexpected FTP command')
    const path = command.slice(4)
    const parent = directories.get(posix.dirname(path))
    if (!parent || directories.has(path)) throw ftpError('Cannot create ' + path)
    parent.push(directory(posix.basename(path)))
    directories.set(path, [])
  })
  const uploaded = new Map<string, string>()
  const uploadFrom = vi.fn(async (localPath: string, remotePath: string) => {
    if (!directories.has(posix.dirname(remotePath))) throw ftpError('Upload parent is missing')
    uploaded.set(remotePath, readFileSync(localPath, 'utf8'))
  })
  const service = new FtpService({} as never, {} as never, () => undefined)
  const sessionId = 'fixture'
  service['sessions'].set(sessionId, { operation: Promise.resolve(), client: { list, send } } as never)
  service['openClient'] = async () => ({
    uploadFrom, trackProgress: vi.fn(), sendIgnoringError: async () => undefined, close: vi.fn()
  }) as never
  return { service, sessionId, list, send, uploadFrom, uploaded }
}

describe('FTP folder uploads', () => {
  let temporary: string
  let source: string

  beforeEach(() => {
    temporary = mkdtempSync(join(tmpdir(), 'remotehub-ftp-upload-'))
    source = join(temporary, 'locales')
    mkdirSync(join(source, 'cn'), { recursive: true })
    mkdirSync(join(source, 'en'))
    mkdirSync(join(source, 'empty'))
    writeFileSync(join(source, 'cn', 'messages.json'), '中文')
    writeFileSync(join(source, 'cn', 'common.json'), 'common')
    writeFileSync(join(source, 'en', 'messages.json'), 'English')
  })
  afterEach(() => rmSync(temporary, { recursive: true, force: true }))

  it('uploads a new nested folder without listing directories that do not yet exist', async () => {
    const { service, sessionId, list, send, uploaded } = uploadFixture()
    const result = await service.enqueueUploads(sessionId, [source], destination, false)
    expect(result.conflicts).toEqual([])
    expect(result.transferIds).toHaveLength(3)
    expect(list.mock.calls).toEqual([[destination]])
    expect(send).toHaveBeenNthCalledWith(1, 'MKD ' + locales)
    expect(send).toHaveBeenCalledWith('MKD ' + locales + '/empty')
    await vi.waitFor(() => expect(service.listTransfers(sessionId).every((item) => item.status === 'completed')).toBe(true))
    expect(Object.fromEntries(uploaded)).toEqual({
      [cn + '/messages.json']: '中文',
      [cn + '/common.json']: 'common',
      [en + '/messages.json']: 'English'
    })
  })

  it('checks each existing directory once and waits for overwrite approval before changing anything', async () => {
    const { service, sessionId, list, send, uploadFrom } = uploadFixture({
      [destination]: [directory('locales')],
      [locales]: [directory('cn')],
      [cn]: [file('messages.json')]
    })
    const result = await service.enqueueUploads(sessionId, [source], destination, false)
    expect(result).toEqual({ transferIds: [], conflicts: [
      { direction: 'upload', path: cn + '/messages.json', name: 'locales/cn/messages.json' }
    ] })
    expect(list.mock.calls).toEqual([[destination], [locales], [cn]])
    expect(send).not.toHaveBeenCalled()
    expect(uploadFrom).not.toHaveBeenCalled()

    const confirmed = await service.enqueueUploads(sessionId, [source], destination, true)
    expect(confirmed.transferIds).toHaveLength(3)
    expect(send).toHaveBeenCalledWith('MKD ' + en)
    expect(send).not.toHaveBeenCalledWith('MKD ' + cn)
    await vi.waitFor(() => expect(service.listTransfers(sessionId).every((item) => item.status === 'completed')).toBe(true))
  })

  it('keeps a listing error for an existing directory instead of treating it as missing', async () => {
    const { service, sessionId, list, send, uploadFrom } = uploadFixture({
      [destination]: [directory('locales')],
      [locales]: [directory('cn')]
    })
    list.mockImplementation(async (path) => {
      if (path === destination) return [directory('locales')]
      if (path === locales) return [directory('cn')]
      throw ftpError('Permission denied: ' + path)
    })
    await expect(service.enqueueUploads(sessionId, [source], destination, false)).rejects.toThrow('550 Permission denied: ' + cn)
    expect(send).not.toHaveBeenCalled()
    expect(uploadFrom).not.toHaveBeenCalled()
  })

  it('does not queue files if the server refuses to create a missing directory', async () => {
    const { service, sessionId, send, uploadFrom } = uploadFixture()
    send.mockRejectedValueOnce(ftpError('Cannot create ' + locales))
    await expect(service.enqueueUploads(sessionId, [source], destination, false)).rejects.toThrow('550 Cannot create ' + locales)
    expect(service.listTransfers(sessionId)).toEqual([])
    expect(uploadFrom).not.toHaveBeenCalled()
  })
})
