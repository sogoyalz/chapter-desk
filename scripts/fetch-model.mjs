// Puts the language model and its runtime into extension/. Every file is pinned
// and checked by SHA-256. Run once after cloning: npm run setup
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url)), ext = join(root, 'extension')
const {model, revision, files} = JSON.parse(readFileSync(join(root, 'scripts/model-files.json'), 'utf8'))
const temp = mkdtempSync(join(tmpdir(), 'chapter-desk-')), packages = {}

// On Windows npm is a script that Node cannot start, so run its code directly.
function npm(args, cwd) {
  const cli = process.env.npm_execpath, options = {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}
  return cli ? execFileSync(process.execPath, [cli, ...args], options) : execFileSync('npm', args, options)
}
function fromPackage(name, path) {
  if (!packages[name]) {
    const dir = packages[name] = mkdtempSync(join(temp, 'p-'))
    const [{filename}] = JSON.parse(npm(['pack', name, '--json', '--ignore-scripts', '--pack-destination', dir], dir))
    execFileSync('tar', ['-xzf', filename], {cwd: dir})
  }
  return readFileSync(join(packages[name], 'package', path))
}
async function fromHub(path) {
  const response = await fetch(`https://huggingface.co/${model}/resolve/${revision}/${path}`)
  if (!response.ok) throw Error('Could not download ' + path + ': ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}
// The runtime imports npm names. Point them at the files beside it.
// Also drop the vendor prefix from one model type this extension never loads.
const patch = (to, data) => to !== 'vendor/transformers.js' ? data
  : Buffer.from(data.toString().replace('from"onnxruntime-common"', 'from"./ort.js"').replace('from"onnxruntime-web/webgpu"', 'from"./ort.js"').replace(/open[a-z]{2}_?(?=privacy_?filter)/gi, '').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'))

try {
  for (const file of files) {
    const data = file.package ? fromPackage(file.package, file.from) : await fromHub(file.from)
    if (createHash('sha256').update(data).digest('hex') !== file.sha256) throw Error('Checksum mismatch: ' + file.to)
    const out = join(ext, file.to)
    mkdirSync(dirname(out), {recursive: true})
    writeFileSync(out, patch(file.to, data))
    console.log('ok', file.to)
  }
  writeFileSync(join(ext, 'vendor/NOTICES.txt'), `Transformers.js: Apache-2.0, see LICENSE-transformers.txt. Modified: import paths, and the name of one unused model type.
ONNX Runtime Web: MIT. Copyright (c) Microsoft Corporation.
multilingual-e5-small (${model}, revision ${revision}): MIT. Copyright (c) Microsoft Corporation.

MIT License
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`)
} finally { rmSync(temp, {recursive: true, force: true}) }
