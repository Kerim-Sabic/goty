// Resolve only against the admitted path set. Windows case folding, the full
// checkout and a parent node_modules directory must not mask missing files.
const fs = require('node:fs')
const path = require('node:path').posix
const ts = require('typescript')
const paths = new Set(JSON.parse(fs.readFileSync(0, 'utf8')))
const missing = []
let references = 0
for (const file of paths) {
  if (!/\.(?:[cm]?js|tsx?)$/.test(file)) continue
  const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
  function check(literal) {
    if (!literal || !ts.isStringLiteralLike(literal) || !/^\.{1,2}\//.test(literal.text)) return
    references++
    const asset = path.join(path.dirname(file), literal.text)
    const choices = [asset]
    for (const ext of ['.ts','.tsx','.js','.json']) {
      choices.push(asset + ext, asset + '/index' + ext)
    }
    if (!choices.some(candidate => paths.has(candidate))) missing.push([file, literal.text])
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) check(node.moduleSpecifier)
    else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
      || ts.isIdentifier(node.expression) && node.expression.text === 'require')) check(node.arguments[0])
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) check(node.argument.literal)
    else if (ts.isExternalModuleReference(node)) check(node.expression)
    ts.forEachChild(node, visit)
  }
  visit(tree)
}
process.stdout.write(JSON.stringify({references, missing}))
