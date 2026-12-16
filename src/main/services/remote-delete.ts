import type { SftpEntry } from '../../shared/sftp'
import { appError } from './storage'

type DirectoryOperations = {
  list(path: string): Promise<Pick<SftpEntry, 'name' | 'type'>[]>
  unlink(path: string): Promise<unknown>
  rmdir(path: string): Promise<unknown>
  validatePath(path: string): string
}

export function assertRemoteDeleteTarget(path: string): void {
  if (path === '/') throw appError('REMOTE_DELETE_ROOT', 'Cannot delete the remote root directory')
}

export async function removeRemoteDirectory(path: string, operations: DirectoryOperations): Promise<void> {
  assertRemoteDeleteTarget(path)
  if (path.includes('\\')) throw appError('REMOTE_DELETE_PATH_INVALID', 'Remote folder path contains an unsupported separator')

  async function removeDirectory(directory: string, depth: number): Promise<void> {
    if (depth > 100) throw appError('REMOTE_DELETE_TOO_DEEP', 'Remote folder nesting exceeds 100 levels')
    const entries = await operations.list(directory)
    const children = entries.filter(({ name }) => name !== '.' && name !== '..').map(({ name, type }) => {
      if (!name || name.includes('/') || name.includes('\\') || name.includes('\0')) {
        throw appError('REMOTE_DELETE_PATH_INVALID', 'Remote folder contains an invalid entry name')
      }
      return { path: operations.validatePath(directory + '/' + name), type }
    })
    for (const child of children) {
      if (child.type === 'directory') await removeDirectory(child.path, depth + 1)
      else await operations.unlink(child.path)
    }
    await operations.rmdir(directory)
  }

  await removeDirectory(path, 0)
}
