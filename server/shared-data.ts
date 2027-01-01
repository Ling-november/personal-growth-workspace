import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { accessSync, constants, readFileSync, statSync } from 'node:fs'

// Both OS installations must see the same, already provisioned local volume.
// Never initialise an empty database if the volume is missing or read-only.
export function sharedData(id: string, dir: string, volume?: string) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw Error('双系统工作台标识无效')
  if (process.platform === 'linux' && volume) {
    if (!/^[0-9A-F]{16}$/i.test(volume)) throw Error('共享分区标识无效')
    const device = '/dev/disk/by-uuid/' + volume
    const mount = () => {
      try {
        return execFileSync('/usr/bin/findmnt', ['-rn', '-S', device, '-o', 'TARGET'], {
          encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'],
        }).trim()
      } catch { return '' }
    }
    accessSync(device)
    if (!mount()) execFileSync('/usr/bin/udisksctl',
      ['mount', '--no-user-interaction', '-b', device, '-o', 'umask=0077'],
      { timeout: 15000, stdio: ['ignore', 'ignore', 'inherit'] })
    const root = mount()
    if (!root.startsWith('/') || root.includes('\n')) throw Error('没有找到唯一的 Data 分区')
    dir = join(root.replace(/\\x20/g, ' '), 'PersonalGrowthWorkspace', 'data')
  }
  if (readFileSync(join(dir, 'workspace.id'), 'utf8').trim() !== id)
    throw Error('共享工作台标识不匹配，未写入数据')
  const file = join(dir, 'workspace.sqlite')
  if (!statSync(file).isFile() || statSync(file).size < 512) throw Error('共享数据库缺失或为空')
  accessSync(dir, constants.W_OK)
  accessSync(file, constants.R_OK | constants.W_OK)
  return dir
}
