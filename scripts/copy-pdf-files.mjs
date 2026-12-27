/**
 * Roda sozinho antes do `npm run dev` e do `npm run build`.
 *
 * Copia para public/pdfjs/ os arquivos que o leitor de PDF só baixa quando
 * precisa: o "worker" (que lê o arquivo sem travar a tela), as fontes padrão e
 * os decodificadores de fotos JPEG 2000 e de páginas escaneadas.
 *
 * O worker vira .js porque nem todo servidor entrega .mjs com o tipo certo, e
 * leva a versão no nome para o navegador nunca misturar duas versões.
 * Os decodificadores são as versões em JavaScript: as em WebAssembly exigiriam
 * afrouxar a política de segurança do site (CSP).
 */
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

const FROM = join("node_modules", "pdfjs-dist")
const TO = join("public", "pdfjs")

rmSync(TO, { recursive: true, force: true })
mkdirSync(TO, { recursive: true })
for (const name of [
  "openjpeg_nowasm_fallback.js",
  "jbig2_nowasm_fallback.js",
  "LICENSE_OPENJPEG",
  "LICENSE_JBIG2",
  "LICENSE_PDFJS_OPENJPEG",
  "LICENSE_PDFJS_JBIG2",
]) {
  cpSync(join(FROM, "wasm", name), join(TO, name))
}
const { version } = JSON.parse(readFileSync(join(FROM, "package.json"), "utf8"))
cpSync(join(FROM, "legacy", "build", "pdf.worker.min.mjs"), join(TO, `worker-${version}.js`))
cpSync(join(FROM, "standard_fonts"), join(TO, "fontes"), { recursive: true })
