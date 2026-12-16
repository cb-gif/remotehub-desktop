import { posix } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { FtpService } from '../src/main/services/ftp'
import { SftpService } from '../src/main/services/sftp'
import type { SftpEntryType } from '../src/shared/sftp'

const sessionId = 'test-session'
const modes = { directory: 0o040755, file: 0o100644, link: 0o120777 }

function remoteFixture(protocol: 'sftp' | 'ftp') {
  const entries = new Map<string, SftpEntryType>([
    ['/', 'directory'],
    ['/selected', 'directory'],
    ['/selected/.hidden', 'file'],
    ['/selected/nested', 'directory'],
    ['/selected/nested/empty', 'directory'],
    ['/selected/nested/data.txt', 'file'],
    ['/selected/shortcut', 'link'],
    ['/other', 'directory'],
    ['/other/keep.txt', 'file']
  ])
  const list = vi.fn((path: string) => {
    if (entries.get(path) !== 'directory') throw new Error('Not a directory')
    return [...entries].filter(([name]) => name !== path && posix.dirname(name) === path)
      .map(([name, type]) => ({ name: posix.basename(name), type }))
  })
  const unlink = vi.fn((path: string) => {
    if (!entries.has(path) || entries.get(path) === 'directory') throw new Error('Not a file or link')
    entries.delete(path)
  })
  const rmdir = vi.fn((path: string) => {
    if (entries.get(path) !== 'directory' || [...entries.keys()].some((name) => name.startsWith(path + '/'))) throw new Error('Directory is not empty')
    entries.delete(path)
  })
  if (protocol === 'ftp') {
    const service = new FtpService({} as never, {} as never, () => undefined)
    service['sessions'].set(sessionId, {
      operation: Promise.resolve(),
      client: {
        list: async (path: string) => list(path).map(({ name, type }) => ({ name, isDirectory: type === 'directory', isSymbolicLink: type === 'link' })),
        remove: async (path: string) => unlink(path),
        removeEmptyDir: async (path: string) => rmdir(path)
      }
    } as never)
    return { service, entries, list, unlink, rmdir }
  }
  const service = new SftpService({} as never, {} as never, () => undefined)
  service['sessions'].set(sessionId, {
    sftp: {
      lstat: (path: string, done: (error: Error | undefined, attrs?: { mode: number }) => void) => {
        const type = entries.get(path)
        if (type) done(undefined, { mode: modes[type] })
        else done(new Error('No such file'))
      },
      readdir: (path: string, done: (error: undefined, items: { filename: string; attrs: { mode: number } }[]) => void) => {
        done(undefined, list(path).map(({ name, type }) => ({ filename: name, attrs: { mode: modes[type] } })))
      },
      unlink: (path: string, done: (error?: Error) => void) => { unlink(path); done() },
      rmdir: (path: string, done: (error?: Error) => void) => { rmdir(path); done() }
    }
  } as never)
  return { service, entries, list, unlink, rmdir }
}

describe.each(['sftp', 'ftp'] as const)('%s remote folder deletion', (protocol) => {
  it('removes nested folders, hidden files, and links while leaving other folders alone', async () => {
    const { service, entries, list, unlink } = remoteFixture(protocol)
    await service.remove(sessionId, '/selected', 'directory')
    expect([...entries.keys()]).toEqual(['/', '/other', '/other/keep.txt'])
    expect(unlink).toHaveBeenCalledWith('/selected/shortcut')
    expect(list).not.toHaveBeenCalledWith('/selected/shortcut')
    expect(list).not.toHaveBeenCalledWith('/other')
  })

  it('rejects the root, including equivalent paths, before touching the server', async () => {
    const { service, list, unlink, rmdir } = remoteFixture(protocol)
    await expect(service.remove(sessionId, '/selected/..', 'directory')).rejects.toMatchObject({ code: 'REMOTE_DELETE_ROOT' })
    expect(list).not.toHaveBeenCalled()
    expect(unlink).not.toHaveBeenCalled()
    expect(rmdir).not.toHaveBeenCalled()
  })

  it('rejects a link that was selected as a folder and allows deleting the link itself', async () => {
    const { service, entries, list, unlink, rmdir } = remoteFixture(protocol)
    await expect(service.remove(sessionId, '/selected/shortcut', 'directory')).rejects.toMatchObject({ code: 'REMOTE_DELETE_TYPE_CHANGED' })
    expect(list).not.toHaveBeenCalledWith('/selected/shortcut')
    expect(unlink).not.toHaveBeenCalled()
    expect(rmdir).not.toHaveBeenCalled()
    await service.remove(sessionId, '/selected/shortcut', 'link')
    expect(entries.has('/selected/shortcut')).toBe(false)
    expect(entries.has('/other/keep.txt')).toBe(true)
  })

  it('rejects invalid child names before issuing any delete operations', async () => {
    const { service, list, unlink, rmdir } = remoteFixture(protocol)
    const listEntries = list.getMockImplementation()!
    list.mockImplementation((path) => path === '/selected'
      ? [...listEntries(path), { name: 'nested/invalid', type: 'file' }]
      : listEntries(path))
    await expect(service.remove(sessionId, '/selected', 'directory')).rejects.toMatchObject({ code: 'REMOTE_DELETE_PATH_INVALID' })
    expect(unlink).not.toHaveBeenCalled()
    expect(rmdir).not.toHaveBeenCalled()
  })

  it('reports a failed child removal and does not remove the enclosing folder', async () => {
    const { service, entries, unlink, rmdir } = remoteFixture(protocol)
    const removeFile = unlink.getMockImplementation()!
    unlink.mockImplementation((path) => {
      if (path === '/selected/nested/data.txt') throw new Error('Permission denied')
      removeFile(path)
    })
    await expect(service.remove(sessionId, '/selected', 'directory')).rejects.toThrow('Permission denied')
    expect(entries.has('/selected/nested/data.txt')).toBe(true)
    expect(rmdir).not.toHaveBeenCalledWith('/selected/nested')
    expect(rmdir).not.toHaveBeenCalledWith('/selected')
  })
})
