import { describe, expect, test } from 'vitest'
import type { NetworkInterfaceInfo } from 'node:os'
import { formatLanMessage, lanAddresses } from '../../scripts/lan-url.ts'

function iface(address: string, over: Partial<NetworkInterfaceInfo> = {}): NetworkInterfaceInfo {
  return { address, netmask: '255.255.255.0', family: 'IPv4', mac: '00:00:00:00:00:00', internal: false, cidr: `${address}/24`, ...over } as NetworkInterfaceInfo
}

describe('lanAddresses', () => {
  test('garde les IPv4 externes et écarte boucle locale, IPv6 et adresses auto-attribuées', () => {
    const result = lanAddresses({
      lo0: [iface('127.0.0.1', { internal: true })],
      en0: [iface('192.168.1.42'), iface('fe80::1', { family: 'IPv6' })],
      awdl0: [iface('169.254.10.10')],
    })
    expect(result).toEqual(['192.168.1.42'])
  })

  test('met les réseaux privés avant les autres', () => {
    const result = lanAddresses({
      utun0: [iface('100.64.0.5')],
      en0: [iface('10.0.0.8')],
      bridge0: [iface('172.20.0.1')],
      en1: [iface('172.40.0.1')],
    })
    expect(result).toEqual(['10.0.0.8', '172.20.0.1', '100.64.0.5', '172.40.0.1'])
  })

  test('aucune interface : liste vide', () => {
    expect(lanAddresses({})).toEqual([])
    expect(lanAddresses({ en0: undefined })).toEqual([])
  })
})

describe('formatLanMessage', () => {
  test('une URL par adresse', () => {
    const message = formatLanMessage(['192.168.1.42', '10.0.0.8'], 5190)
    expect(message).toContain('http://192.168.1.42:5190')
    expect(message).toContain('http://10.0.0.8:5190')
  })

  test('explique quand aucune adresse n’est trouvée', () => {
    expect(formatLanMessage([], 5190)).toContain('Aucune adresse réseau')
  })
})
