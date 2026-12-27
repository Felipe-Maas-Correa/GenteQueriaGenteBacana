import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore"

import { isStoredImage } from "@/features/news/image-source"
import { getDb, getFirebase, getFirebaseAuth } from "@/lib/firebase/client"
import { firestoreErrorMessage, withTimeout } from "@/lib/firebase/firestore-helpers"
import { actionError, type ActionResult } from "@/lib/utils/action-result"

/**
 * Edições do jornal (PDF ou Word) sem Firebase Storage, que é pago.
 *
 * O arquivo é cortado em partes de até 900 KB, guardadas em
 * edicoes/{id}/partes/{0000…}, e remontado no navegador de quem lê. O
 * documento principal tem só a ficha (título, data, capa). As regras do banco
 * liberam as partes para a equipe e, se for exclusiva, para assinantes.
 */
export type EditionFormat = "pdf" | "word"
export type EditionAccess = "public" | "subscribers"

export type Edition = {
  id: string
  title: string
  /** AAAA-MM-DD */
  date: string
  format: EditionFormat
  access: EditionAccess
  /** Capa ("/api/imagens/…") ou "". */
  cover: string
  file_name: string
  size: number
  parts: number
  /** false enquanto o envio não termina: o site só mostra as prontas. */
  ready: boolean
}

const PART_BYTES = 900_000
/** Limite do arquivo: o plano gratuito tem 1 GB no banco todo. */
export const MAX_EDITION_BYTES = 20 * 1024 * 1024

const editions = () => collection(getDb(), "edicoes")
const partId = (index: number) => String(index).padStart(4, "0")

function mapEdition(id: string, data: Record<string, unknown>): Edition {
  const str = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : "")
  const num = (key: string) => (typeof data[key] === "number" ? (data[key] as number) : 0)
  return {
    id,
    title: str("title"),
    date: str("date"),
    format: data.format === "word" ? "word" : "pdf",
    access: data.access === "public" ? "public" : "subscribers",
    cover: str("cover"),
    file_name: str("file_name"),
    size: num("size"),
    parts: num("parts"),
    ready: data.ready === true,
  }
}

const byNewest = (a: Edition, b: Edition) => b.date.localeCompare(a.date) || b.title.localeCompare(a.title)

/** Edições prontas, da mais nova para a mais antiga (site). */
export async function listEditions(): Promise<Edition[]> {
  if (!getFirebase()) return []
  const snapshot = await withTimeout(getDocs(query(editions(), where("ready", "==", true))))
  return snapshot.docs.map((d) => mapEdition(d.id, d.data())).sort(byNewest)
}

/** Todas, inclusive envios que não terminaram (painel). */
export async function listAllEditions(): Promise<Edition[]> {
  const snapshot = await getDocs(editions())
  return snapshot.docs.map((d) => mapEdition(d.id, d.data())).sort(byNewest)
}

export async function getEdition(id: string): Promise<Edition | null> {
  if (!getFirebase() || !/^[A-Za-z0-9]{1,64}$/.test(id)) return null
  try {
    const snapshot = await withTimeout(getDoc(doc(editions(), id)))
    const data = snapshot.data()
    return data ? mapEdition(snapshot.id, data) : null
  } catch (error) {
    // Edição inexistente ou ainda não pronta: as regras negam a leitura.
    if ((error as { code?: string }).code === "permission-denied") return null
    throw error
  }
}

/** Baixa as partes (4 por vez) e remonta o arquivo. */
export async function downloadEdition(
  edition: Edition,
  onProgress?: (share: number) => void
): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = new Array(edition.parts)
  let next = 0
  let done = 0
  const worker = async () => {
    while (next < edition.parts) {
      const index = next++
      const snapshot = await getDoc(doc(editions(), edition.id, "partes", partId(index)))
      const data = snapshot.data()?.data
      if (!(data instanceof Bytes)) throw new Error("Parte da edição não encontrada")
      parts[index] = data.toUint8Array()
      onProgress?.(++done / edition.parts)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, edition.parts) }, worker))
  const file = new Uint8Array(edition.size)
  let offset = 0
  for (const part of parts) {
    file.set(part, offset)
    offset += part.length
  }
  return file
}

export type NewEdition = {
  title: string
  date: string
  access: EditionAccess
  format: EditionFormat
  cover: string
  file: File
}

export async function createEdition(
  input: NewEdition,
  onProgress: (share: number) => void
): Promise<ActionResult> {
  const user = getFirebaseAuth().currentUser
  if (!user) return actionError("Entre de novo no painel para enviar a edição.")
  const bytes = new Uint8Array(await input.file.arrayBuffer())
  const total = Math.ceil(bytes.length / PART_BYTES)
  const ref = doc(editions())
  try {
    await setDoc(ref, {
      title: input.title.trim(),
      date: input.date,
      format: input.format,
      access: input.access,
      cover: input.cover,
      file_name: input.file.name.slice(0, 200),
      size: bytes.length,
      parts: total,
      ready: false,
      created_by: user.uid,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })
    for (let index = 0; index < total; index++) {
      await setDoc(doc(ref, "partes", partId(index)), {
        data: Bytes.fromUint8Array(bytes.slice(index * PART_BYTES, (index + 1) * PART_BYTES)),
      })
      onProgress((index + 1) / total)
    }
    await updateDoc(ref, { ready: true, updated_at: serverTimestamp() })
    return { ok: true, message: "Edição publicada." }
  } catch (error) {
    // Não deixa pela metade um envio que falhou.
    await removeEdition({ id: ref.id, parts: total, cover: input.cover }).catch(() => {})
    return actionError(firestoreErrorMessage(error))
  }
}

async function removeEdition({ id, parts, cover }: Pick<Edition, "id" | "parts" | "cover">) {
  const ref = doc(editions(), id)
  // A ficha sai primeiro do site; as partes, em seguida.
  await updateDoc(ref, { ready: false, updated_at: serverTimestamp() })
  for (let start = 0; start < parts; start += 100) {
    const batch = writeBatch(getDb())
    for (let index = start; index < Math.min(parts, start + 100); index++) {
      batch.delete(doc(ref, "partes", partId(index)))
    }
    await batch.commit()
  }
  // A capa foi enviada só para esta edição.
  if (isStoredImage(cover)) await deleteDoc(doc(getDb(), "imagens", cover.split("/").pop()!))
  await deleteDoc(ref)
}

export async function deleteEdition(edition: Edition): Promise<ActionResult> {
  try {
    await removeEdition(edition)
    return { ok: true, message: "Edição excluída." }
  } catch (error) {
    return actionError(firestoreErrorMessage(error))
  }
}

export async function setEditionAccess(edition: Edition, access: EditionAccess): Promise<ActionResult> {
  try {
    await updateDoc(doc(editions(), edition.id), { access, updated_at: serverTimestamp() })
    return {
      ok: true,
      message: access === "public" ? "Edição liberada para todos." : "Edição só para assinantes.",
    }
  } catch (error) {
    return actionError(firestoreErrorMessage(error))
  }
}
