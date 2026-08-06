'use strict';

const { spawn } = require('node:child_process');

const INSPECT_AST = String.raw`
import ast, json, sys
tree = ast.parse(sys.stdin.read())
node = tree.body[-1] if tree.body else tree
print(json.dumps({
  "unitKind": type(node).__name__,
  "range": {
    "startLine": getattr(node, "lineno", 1),
    "endLine": getattr(node, "end_lineno", getattr(node, "lineno", 1))
  }
}))
`;

function inspectPythonAst(content, options = {}) {
  const command = options.pythonCommand || (process.platform === 'win32' ? 'python' : 'python3');
  const timeoutMs = options.timeoutMs || 2_000;
  return new Promise((resolve) => {
    const child = spawn(command, ['-c', INSPECT_AST], {
      stdio: ['pipe', 'pipe', 'ignore']
    });
    const stdout = [];
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(null);
    }, timeoutMs);
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.on('error', () => finish(null));
    child.on('close', (code) => {
      if (code !== 0) return finish(null);
      try {
        finish(JSON.parse(Buffer.concat(stdout).toString('utf8')));
      } catch {
        finish(null);
      }
    });
    child.stdin.end(content);
  });
}

module.exports = { inspectPythonAst };
