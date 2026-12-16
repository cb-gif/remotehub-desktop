import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron'

let getTrustedContents: () => WebContents | null = () => null
let trustedPage = ''

export function configureIpcSecurity(contents: () => WebContents | null, page: string): void {
  getTrustedContents = contents
  trustedPage = page
}

function canonicalPageUrl(url: string): string {
  const page = new URL(url)
  page.hash = ''
  if (process.platform === 'win32' && page.protocol === 'file:' && !page.hostname) {
    // Chromium uppercases the drive letter of local Windows file URLs.
    page.pathname = page.pathname.replace(/^\/[a-z]:\//, (drive) => drive.toUpperCase())
  }
  return page.href
}

export function isTrustedPage(url: string, expected: string): boolean {
  try { return canonicalPageUrl(url) === canonicalPageUrl(expected) } catch { return false }
}

export function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const contents = getTrustedContents()
  if (!contents || contents.isDestroyed() || event.sender !== contents || !event.senderFrame || event.senderFrame !== contents.mainFrame || !isTrustedPage(event.senderFrame.url, trustedPage)) {
    throw new Error('IPC sender is not the trusted application page')
  }
}

export function handleIpc(channel: string, listener: Parameters<typeof ipcMain.handle>[1]): void {
  ipcMain.handle(channel, (event, ...args) => {
    assertTrustedSender(event)
    return listener(event, ...args)
  })
}
