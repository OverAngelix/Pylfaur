import { networkInterfaces } from 'node:os'
import type { NetworkInterfaceInfo } from 'node:os'
import { pathToFileURL } from 'node:url'

// Port du client : le même que dans client/vite.config.ts.
const CLIENT_PORT = 5190

type Interfaces = Record<string, NetworkInterfaceInfo[] | undefined>

function isPrivate(address: string): boolean {
  const [a = 0, b = 0] = address.split('.').map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

// Adresses IPv4 joignables depuis un autre appareil du réseau, réseaux privés d'abord (Wi-Fi maison).
export function lanAddresses(interfaces: Interfaces = networkInterfaces()): string[] {
  const found = Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
    .map((i) => i.address)
  return [...found.filter(isPrivate), ...found.filter((a) => !isPrivate(a))]
}

export function formatLanMessage(addresses: string[], port: number): string {
  if (addresses.length === 0) {
    return 'Aucune adresse réseau trouvée : le Mac est-il connecté au Wi-Fi ? (test sur téléphone impossible)'
  }
  const urls = addresses.map((a) => `  http://${a}:${port}`).join('\n')
  return `Sur le téléphone (même Wi-Fi), ouvre :\n${urls}`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(formatLanMessage(lanAddresses(), CLIENT_PORT))
}
