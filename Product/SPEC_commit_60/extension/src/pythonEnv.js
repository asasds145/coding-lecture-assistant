'use strict';

const fs = require('fs');
const path = require('path');

const VIRTUAL_ENV_DIRECTORIES = ['.venv', 'venv', 'env'];

function interpreterIn(virtualEnvironmentRoot) {
  const candidates = process.platform === 'win32'
    ? [path.join(virtualEnvironmentRoot, 'Scripts', 'python.exe')]
    : [path.join(virtualEnvironmentRoot, 'bin', 'python3'), path.join(virtualEnvironmentRoot, 'bin', 'python')];
  for (const candidate of candidates) {
    try { if (fs.existsSync(candidate)) return candidate; } catch (_) { /* ignore inaccessible entries */ }
  }
  return null;
}

function samePath(left, right) {
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function findVenvPython(startDirectory, stopDirectory) {
  let directory = startDirectory;
  for (let depth = 0; depth < 64 && directory; depth++) {
    for (const name of VIRTUAL_ENV_DIRECTORIES) {
      const interpreter = interpreterIn(path.join(directory, name));
      if (interpreter) return interpreter;
    }
    if (stopDirectory && samePath(directory, stopDirectory)) break;
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return null;
}

function isVenvInterpreter(interpreterPath) {
  if (!path.isAbsolute(interpreterPath)) return false;
  try {
    return fs.existsSync(path.join(path.dirname(path.dirname(interpreterPath)), 'pyvenv.cfg'));
  } catch (_) {
    return false;
  }
}

function prependPath(environment, directories) {
  const pathKey = Object.keys(environment).find((key) => key.toLowerCase() === 'path') || 'PATH';
  environment[pathKey] = `${directories.join(path.delimiter)}${path.delimiter}${environment[pathKey] || ''}`;
}

function activatedEnv(interpreterPath, baseEnvironment) {
  const environment = Object.assign({}, baseEnvironment);
  if (!path.isAbsolute(interpreterPath)) return environment;
  if (isVenvInterpreter(interpreterPath)) {
    const binaryDirectory = path.dirname(interpreterPath);
    environment.VIRTUAL_ENV = path.dirname(binaryDirectory);
    delete environment.PYTHONHOME;
    prependPath(environment, [binaryDirectory]);
    return environment;
  }
  const condaRoot = process.platform === 'win32'
    ? path.dirname(interpreterPath)
    : path.dirname(path.dirname(interpreterPath));
  try {
    if (fs.existsSync(path.join(condaRoot, 'conda-meta'))) {
      environment.CONDA_PREFIX = condaRoot;
      delete environment.PYTHONHOME;
      prependPath(environment, process.platform === 'win32'
        ? [
            condaRoot,
            path.join(condaRoot, 'Library', 'mingw-w64', 'bin'),
            path.join(condaRoot, 'Library', 'usr', 'bin'),
            path.join(condaRoot, 'Library', 'bin'),
            path.join(condaRoot, 'Scripts'),
            path.join(condaRoot, 'bin'),
          ]
        : [path.join(condaRoot, 'bin')]);
    }
  } catch (_) { /* not a conda environment */ }
  return environment;
}

function platformDefaultCommand() {
  return process.platform === 'win32' ? 'python' : 'python3';
}

function venvRootToInterpreter(virtualEnvironmentRoot) {
  return process.platform === 'win32'
    ? path.join(virtualEnvironmentRoot, 'Scripts', 'python.exe')
    : path.join(virtualEnvironmentRoot, 'bin', 'python');
}

function tokenizeCommand(commandLine) {
  const tokens = [];
  const tokenPattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = tokenPattern.exec(commandLine)) !== null) {
    tokens.push(match[1] !== undefined ? match[1] : match[2] !== undefined ? match[2] : match[3]);
  }
  return tokens;
}

module.exports = {
  findVenvPython,
  isVenvInterpreter,
  activatedEnv,
  platformDefaultCommand,
  venvRootToInterpreter,
  tokenizeCommand,
};
