// Audits extension/ and writes dist/chapter-desk-<version>.zip. Uses the system "zip".
import {execFileSync} from 'node:child_process'
import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname, join, relative, resolve} from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url)), ext = join(root, 'extension')
const files = readdirSync(ext, {recursive: true, withFileTypes: true}).filter(f => f.isFile()).map(f => relative(ext, join(f.parentPath, f.name))).filter(f => !f.endsWith('.DS_Store')).sort()
const read = f => readFileSync(join(ext, f), 'utf8')
const manifest = JSON.parse(read('manifest.json')), problems = []
const need = (f, by) => { if (!files.includes(f)) problems.push(by + ' needs missing file ' + f) }

for (const f of files) {
  if (!/^(manifest\.json|desk\.(html|css|js)|launch\.js|worker\.js|lib\/[\w/-]+\.js|vendor\/[\w.-]+|model\/e5\/[\w/]+\.(json|onnx)|icons\/\d+\.png)$/.test(f)) problems.push('Unexpected file ' + f)
  // Third-party files are pinned by checksum in scripts/model-files.json instead.
  if (f.endsWith('.png') || /^(vendor|model)\//.test(f)) continue
  const text = read(f)
  for (const url of text.match(/(?:https?|wss?):\/\/[^\s'"`)]*/g) ?? []) if (url !== 'https://www.youtube.com' && url !== 'https://www.youtube.com/watch?v=') problems.push(f + ' contains ' + url)
  if (/\b(?:eval|fetch|importScripts)\s*\(|new Function|XMLHttpRequest|WebSocket|sendBeacon|innerHTML|document\.write/.test(text)) problems.push(f + ' uses a forbidden API')
  if (f.endsWith('.js')) for (const [, path] of text.matchAll(/(?:from|import)\s*\(?'(\.[^']+)'/g)) need(relative(ext, resolve(ext, dirname(f), path)), f)
}
for (const f of [manifest.background.service_worker, ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon), 'desk.html', 'desk.css', 'desk.js', 'worker.js']) need(f, 'manifest')
for (const {to} of JSON.parse(readFileSync(join(root, 'scripts/model-files.json'), 'utf8')).files) need(to, 'the language model (npm run setup)')
if (manifest.content_security_policy.extension_pages !== "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; connect-src 'self'") problems.push('Content security policy changed')
if (JSON.stringify([manifest.permissions, manifest.optional_permissions, manifest.host_permissions]) !== '[["activeTab"],["storage"],null]') problems.push('Permissions changed. Update PRIVACY.md and this check.')
if (manifest.version !== JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version) problems.push('Versions differ between manifest.json and package.json')
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }

const out = join(root, 'dist', `chapter-desk-${manifest.version}.zip`)
mkdirSync(dirname(out), {recursive: true})
if (existsSync(out)) rmSync(out)
execFileSync('zip', ['-X', '-q', out, ...files], {cwd: ext})
console.log(files.length + ' files checked. Wrote ' + relative(root, out))
