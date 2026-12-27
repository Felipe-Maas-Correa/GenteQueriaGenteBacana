/**
 * Roda sozinho depois do `npm run build` (postbuild).
 *
 * No Windows, o Next grava os arquivos de pré-carregamento em subpastas
 * (`__next.!X/noticias/__PAGE__.txt`), mas o site os pede com pontos
 * (`__next.!X.noticias.__PAGE__.txt`) e recebe 404. Aqui eles voltam ao nome
 * certo. Em outros sistemas não há nada a corrigir.
 */
import { existsSync, readdirSync, renameSync, rmSync } from "node:fs"
import { join, relative, sep } from "node:path"

const OUT = "out"
let fixed = 0

function filesIn(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    return entry.isDirectory() ? filesIn(path) : [path]
  })
}

function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const path = join(folder, entry.name)
    if (!entry.name.startsWith("__next.")) {
      walk(path)
      continue
    }
    for (const file of filesIn(path)) {
      const target = join(folder, relative(folder, file).split(sep).join("."))
      if (existsSync(target)) throw new Error(`Já existe: ${target}`)
      renameSync(file, target)
      fixed++
    }
    rmSync(path, { recursive: true })
  }
}

if (existsSync(OUT)) walk(OUT)
console.log(`Pré-carregamento: ${fixed} arquivo(s) com o nome corrigido.`)
