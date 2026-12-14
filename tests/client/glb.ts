// Lecture des vrais fichiers GLB dans les tests, sans navigateur ni WebGL.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Le faux navigateur ne décode pas les images : on les retire, seules les poses nous intéressent.
export function withoutTextures(bytes: Buffer): ArrayBuffer {
  const length = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + length)) as { materials?: { name?: string }[]; textures?: unknown; images?: unknown }
  // Les noms restent : les matériaux du jeu en dépendent.
  json.materials = json.materials?.map((material) => ({ name: material.name }))
  delete json.textures
  delete json.images
  const text = Buffer.from(JSON.stringify(json))
  const header = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')])
  const binary = bytes.subarray(20 + length)
  // Recopié dans un ArrayBuffer du faux navigateur : celui de Node n'y est pas reconnu comme tel.
  const data = new ArrayBuffer(20 + header.length + binary.length)
  const view = new DataView(data)
  const out = new Uint8Array(data)
  out.set(bytes.subarray(0, 12))
  view.setUint32(8, data.byteLength, true)
  view.setUint32(12, header.length, true)
  out.set(bytes.subarray(16, 20), 16)
  out.set(header, 20)
  out.set(binary, 20 + header.length)
  return data
}

// Un fichier de client/public, par son adresse (ex. /models/e-hero-mage.glb), textures retirées.
export const readModel = async (url: string): Promise<ArrayBuffer> => withoutTextures(readFileSync(join(__dirname, '../../client/public', url)))
