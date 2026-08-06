'use strict';

const vscode = require('vscode');
const path = require('path');
const { ClassroomClient } = require('./classroomClient');
const { buildConsoleUrl, buildViewerUrl, isSecureConsoleOrigin, normalizeViewerUrl } = require('./protocol');
const { discoverClassroomServerUrl } = require('./serverDiscovery');
const { LifecycleGate } = require('./lifecycleGate');
const { RunManager } = require('./runManager');
const {
  buildTree,
  parsePath,
  safeResolve,
  realPathWithin,
  relIsExcluded,
  languageIdForFile,
  readForSnapshot,
} = require('./workspaceFiles');
const {
  findVenvPython,
  activatedEnv,
  platformDefaultCommand,
  venvRootToInterpreter,
  tokenizeCommand,
} = require('./pythonEnv');

let client = null;
let runManager = null;
let statusItem = null;
let pinItem = null;
let outputChannel = null;
let pinnedUri = null;
let studentCount = 0;
let readyViewerUrl = '';
let activeServerUrl = '';
let throttleTimer = null;
let treeTimer = null;
let pendingSnapshot = false;
let broadcastDisposables = [];
let stopping = false;
let extensionContext = null;
const startLifecycle = new LifecycleGate();

function activate(context) {
  extensionContext = context;
  runManager = new RunManager(null);
  outputChannel = vscode.window.createOutputChannel('Coding Lecture');
  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusItem.command = 'codingLecture.toggle';
  pinItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
  setIdleStatus();
  statusItem.show();
  setContext('broadcasting', false);
  setContext('pinned', false);
  setContext('runnable', false);

  context.subscriptions.push(
    statusItem,
    pinItem,
    outputChannel,
    { dispose: () => runManager && runManager.dispose() },
    vscode.commands.registerCommand('codingLecture.start', start),
    vscode.commands.registerCommand('codingLecture.stop', stop),
    vscode.commands.registerCommand('codingLecture.toggle', () => client ? stop() : start()),
    vscode.commands.registerCommand('codingLecture.copyUrl', copyStudentUrl),
    vscode.commands.registerCommand('codingLecture.pin', pinActiveFile),
    vscode.commands.registerCommand('codingLecture.unpin', () => unpin(false)),
    vscode.commands.registerCommand('codingLecture.runPython', runPythonFile),
    vscode.commands.registerCommand('codingLecture.stopRun', stopPythonRun),
    vscode.commands.registerCommand('codingLecture.openConsole', openInstructorConsole),
    vscode.window.onDidChangeActiveTextEditor(() => {
      scheduleSnapshot();
      updateRunnable();
    }),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document === currentDocument()) {
        scheduleSnapshot();
        updateRunnable();
      }
    }),
    vscode.window.onDidChangeTextEditorSelection((event) => {
      if (event.textEditor === vscode.window.activeTextEditor && event.textEditor.document === currentDocument()) {
        scheduleSnapshot();
      }
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      if (pinnedUri && document.uri.toString() === pinnedUri) unpin(true);
    })
  );
}

function deactivate() {
  startLifecycle.cancel();
  clearTimers();
  stopWorkspaceWatch();
  if (runManager) runManager.dispose();
  if (client) client.close();
  client = null;
  activeServerUrl = '';
}

function configuration() {
  const config = vscode.workspace.getConfiguration('codingLecture');
  const configuredTerms = config.get('keyterms', ['useEffect', 'Tree-sitter']);
  return {
    serverUrl: String(config.get('serverUrl', 'ws://127.0.0.1:3000')).trim(),
    sessionId: String(config.get('sessionId', '')).trim(),
    accessCode: String(config.get('accessCode', '')),
    throttleMs: Math.max(0, Math.min(5000, Number(config.get('throttleMs', 60)) || 0)),
    exposeAll: !!config.get('exposeAll', false),
    pythonCommand: String(config.get('pythonCommand', '') || '').trim(),
    keyterms: Array.isArray(configuredTerms)
      ? configuredTerms.filter((term) => typeof term === 'string' && term.trim()).map((term) => term.trim())
      : [],
  };
}

function start() {
  if (client) {
    vscode.window.showInformationMessage('수업 방송이 이미 실행 중입니다.');
    return Promise.resolve();
  }
  return startLifecycle.run(async (isCurrent) => {
    if (!isCurrent() || client) return;
    let classroomClient;
    let config;
    try {
      config = configuration();
      if (!config.sessionId) config.sessionId = await createSessionId();
      const discoveredUrl = await discoverClassroomServerUrl(config.serverUrl);
      if (!isCurrent() || client) return;
      activeServerUrl = discoveredUrl || config.serverUrl;
      config.serverUrl = activeServerUrl;
      log(discoveredUrl
        ? `수업 서버 자동 탐색: ${discoveredUrl}`
        : `수업 서버 자동 탐색 실패, 설정 주소로 연결: ${config.serverUrl}`);
      classroomClient = new ClassroomClient(config);
      // Force URL validation before mutating extension state.
      void classroomClient.url;
    } catch (error) {
      if (isCurrent()) showStartError(error);
      return;
    }
    if (!isCurrent() || client) {
      classroomClient.close();
      return;
    }
    client = classroomClient;
    runManager.setClient(classroomClient);
    studentCount = 0;
    readyViewerUrl = '';
    stopping = false;
    bindClient(classroomClient);
    startWorkspaceWatch();
    setContext('broadcasting', true);
    updateRunnable();
    updatePinItem();
    pinItem.show();
    setConnectingStatus('connecting');
    classroomClient.connect();
  });
}

async function createSessionId(now = new Date()) {
  const two = (value) => String(value).padStart(2, '0');
  const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
  const counterKey = `codingLecture.sessionCounter.${date}`;
  if (extensionContext?.globalState) {
    const next = Number(extensionContext.globalState.get(counterKey, 0)) + 1;
    await extensionContext.globalState.update(counterKey, next);
    return `class-${date}-${String(next).padStart(3, '0')}`;
  }
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}${String(now.getMilliseconds()).padStart(3, '0')}`;
  return `class-${date}-${time}`;
}

async function stop() {
  startLifecycle.cancel();
  if (stopping) return;
  const activeClient = client;
  if (!activeClient) return;
  stopping = true;
  if (runManager.isRunning()) runManager.kill();
  clearTimers();
  stopWorkspaceWatch();
  setConnectingStatus('ending');
  try {
    await activeClient.endSessionAndClose();
  } finally {
    activeClient.removeAllListeners();
    if (client === activeClient) client = null;
    runManager.setClient(null);
    studentCount = 0;
    readyViewerUrl = '';
    activeServerUrl = '';
    pinnedUri = null;
    setContext('broadcasting', false);
    setContext('pinned', false);
    setContext('runnable', false);
    setIdleStatus();
    pinItem.hide();
    stopping = false;
  }
}

function bindClient(classroomClient) {
  classroomClient.on('connected', ({ reconnect }) => {
    if (client !== classroomClient) return;
    log(reconnect ? '수업 서버에 다시 연결되었습니다.' : '수업 서버에 연결되었습니다.');
    setActiveStatus();
    pushTree();
    pushActiveSnapshot();
  });
  classroomClient.on('reconnecting', ({ attempt, delay }) => {
    if (client !== classroomClient || stopping) return;
    log(`연결 재시도 ${attempt}: ${delay}ms 후`);
    setConnectingStatus('reconnecting');
  });
  classroomClient.on('disconnected', ({ intentional, permanent, code, reason }) => {
    if (client !== classroomClient || intentional || stopping) return;
    log(`수업 서버 연결 종료 (${code || 'unknown'}${reason ? `: ${reason}` : ''})`);
    if (permanent) {
      statusItem.text = '$(error) 수업 방송: 연결 실패';
      statusItem.tooltip = code === 4429
        ? '수업 정원이 가득 찼습니다.'
        : '종료되었거나 이미 사용 중인 세션입니다. 수업을 다시 시작하면 새 ID가 생성됩니다.';
      statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
      void vscode.window.showErrorMessage(statusItem.tooltip);
      return;
    }
    setConnectingStatus('reconnecting');
  });
  classroomClient.on('error', (error) => {
    if (client !== classroomClient) return;
    log(`WebSocket 오류: ${error && error.message ? error.message : error}`);
  });
  classroomClient.on('session.ready', (message) => {
    if (client !== classroomClient) return;
    const firstReady = !readyViewerUrl;
    readyViewerUrl = normalizeViewerUrl(
      message.viewerUrl,
      activeServerUrl || classroomClient.serverUrl,
      classroomClient.sessionId,
      classroomClient.accessCode
    );
    const count = numericClientCount(message);
    if (count !== null) studentCount = count;
    setActiveStatus();
    if (firstReady) void offerStudentUrl(readyViewerUrl, classroomClient, classroomClient.sessionId);
  });
  classroomClient.on('clients', (message) => {
    if (client !== classroomClient) return;
    const count = numericClientCount(message);
    if (count !== null) studentCount = count;
    setActiveStatus();
  });
  classroomClient.on('file.request', (message) => {
    if (client !== classroomClient) return;
    const response = snapshotForRequest(message.path);
    const requestId = typeof message.requestId === 'string' || typeof message.requestId === 'number'
      ? message.requestId
      : undefined;
    classroomClient.sendEvent(response
      ? Object.assign({ type: 'file.snapshot', requestId }, response)
      : { type: 'file.snapshot', requestId, path: null, unavailable: true });
  });
}

function numericClientCount(message) {
  const value = message && (message.count !== undefined ? message.count : message.clients);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function setContext(key, value) {
  vscode.commands.executeCommand('setContext', `codingLecture.${key}`, value);
}

function currentDocument() {
  if (pinnedUri) {
    return vscode.workspace.textDocuments.find((document) => document.uri.toString() === pinnedUri) || null;
  }
  return vscode.window.activeTextEditor ? vscode.window.activeTextEditor.document : null;
}

function relativePathFor(uri) {
  const folders = vscode.workspace.workspaceFolders || [];
  const absolutePath = path.resolve(uri.fsPath);
  for (let index = 0; index < folders.length; index++) {
    const root = path.resolve(folders[index].uri.fsPath);
    const relative = path.relative(root, absolutePath);
    if (relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))) {
      return `${index}:${relative.split(path.sep).join('/')}`;
    }
  }
  return null;
}

function snapshotForDocument(document) {
  if (!document || document.isUntitled) return null;
  const filePath = relativePathFor(document.uri);
  const parsed = filePath && parsePath(filePath);
  if (!parsed) return null;
  const folders = vscode.workspace.workspaceFolders || [];
  const folder = folders[parsed.folderIndex];
  if (!folder || relIsExcluded(parsed.rel, configuration().exposeAll)) return null;
  const absolutePath = safeResolve(folder.uri.fsPath, parsed.rel);
  if (!absolutePath || !realPathWithin(folder.uri.fsPath, absolutePath)) return null;
  const activeEditor = vscode.window.activeTextEditor;
  const isActive = !!activeEditor && activeEditor.document === document;
  let selection = null;
  let cursorLine = -1;
  if (isActive) {
    cursorLine = activeEditor.selection.active.line;
    if (!activeEditor.selection.isEmpty) {
      selection = {
        startLine: activeEditor.selection.start.line,
        startChar: activeEditor.selection.start.character,
        endLine: activeEditor.selection.end.line,
        endChar: activeEditor.selection.end.character,
      };
    }
  }
  return {
    path: filePath,
    fileName: path.basename(document.fileName),
    languageId: document.languageId,
    content: document.getText(),
    cursorLine,
    selection,
    pinned: !!pinnedUri,
  };
}

function snapshotForRequest(pathString) {
  const parsed = parsePath(pathString);
  if (!parsed) return null;
  const folders = vscode.workspace.workspaceFolders || [];
  const folder = folders[parsed.folderIndex];
  if (!folder || !parsed.rel || relIsExcluded(parsed.rel, configuration().exposeAll)) return null;
  const absolutePath = safeResolve(folder.uri.fsPath, parsed.rel);
  if (!absolutePath || !realPathWithin(folder.uri.fsPath, absolutePath)) return null;
  const openDocument = vscode.workspace.textDocuments.find((document) => {
    if (document.isClosed || document.isUntitled) return false;
    return path.resolve(document.uri.fsPath) === path.resolve(absolutePath);
  });
  if (openDocument) {
    return {
      path: pathString,
      fileName: path.basename(absolutePath),
      languageId: openDocument.languageId,
      content: openDocument.getText(),
      cursorLine: -1,
      selection: null,
    };
  }
  try {
    const result = readForSnapshot(absolutePath);
    return {
      path: pathString,
      fileName: path.basename(absolutePath),
      languageId: result.isText ? languageIdForFile(absolutePath) : 'plaintext',
      content: result.content,
      cursorLine: -1,
      selection: null,
    };
  } catch (_) {
    return null;
  }
}

function pushActiveSnapshot() {
  if (!client || !client.connected) return;
  const snapshot = snapshotForDocument(currentDocument());
  if (snapshot) client.sendEvent(Object.assign({ type: 'file.snapshot' }, snapshot));
}

function scheduleSnapshot() {
  if (!client) return;
  pendingSnapshot = true;
  if (throttleTimer) return;
  throttleTimer = setTimeout(() => {
    throttleTimer = null;
    if (!pendingSnapshot) return;
    pendingSnapshot = false;
    const snapshot = snapshotForDocument(currentDocument());
    if (snapshot) client.sendEvent(Object.assign({ type: 'file.snapshot' }, snapshot));
  }, configuration().throttleMs);
}

function pushTree() {
  if (!client || !client.connected) return;
  const exposeAll = configuration().exposeAll;
  const roots = (vscode.workspace.workspaceFolders || []).map((folder, index) =>
    buildTree(folder.uri.fsPath, index, { exposeAll })
  );
  client.sendEvent({ type: 'tree', roots });
}

function scheduleTree() {
  if (!client || treeTimer) return;
  treeTimer = setTimeout(() => {
    treeTimer = null;
    pushTree();
  }, 300);
}

function startWorkspaceWatch() {
  stopWorkspaceWatch();
  const watcher = vscode.workspace.createFileSystemWatcher('**/*');
  broadcastDisposables.push(
    watcher,
    watcher.onDidCreate(scheduleTree),
    watcher.onDidDelete(scheduleTree),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      pushTree();
      pushActiveSnapshot();
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('codingLecture.exposeAll')) {
        pushTree();
        pushActiveSnapshot();
      }
    })
  );
}

function stopWorkspaceWatch() {
  for (const disposable of broadcastDisposables) {
    try { disposable.dispose(); } catch (_) { /* already disposed */ }
  }
  broadcastDisposables = [];
}

function clearTimers() {
  if (throttleTimer) clearTimeout(throttleTimer);
  if (treeTimer) clearTimeout(treeTimer);
  throttleTimer = null;
  treeTimer = null;
  pendingSnapshot = false;
}

function currentViewerUrl() {
  if (readyViewerUrl) return readyViewerUrl;
  const config = configuration();
  try {
    return buildViewerUrl(activeServerUrl || config.serverUrl, config.sessionId, config.accessCode);
  } catch (_) {
    return activeServerUrl || config.serverUrl;
  }
}

function errorMessage(error) {
  return error && error.message ? error.message : String(error);
}

function showStartError(error) {
  try {
    void Promise.resolve(vscode.window.showErrorMessage(errorMessage(error))).catch((notificationError) => {
      log(`시작 오류 알림 실패: ${errorMessage(notificationError)}`);
    });
  } catch (notificationError) {
    log(`시작 오류 알림 실패: ${errorMessage(notificationError)}`);
  }
}

async function offerStudentUrl(url, originatingClient, originatingSessionId) {
  try {
    const choice = await vscode.window.showInformationMessage(
      `수업 서버에 연결되었습니다. 학생 주소: ${url}`,
      '주소 복사'
    );
    if (choice !== '주소 복사') return;
    if (
      client !== originatingClient
      || originatingClient.sessionId !== originatingSessionId
      || readyViewerUrl !== url
    ) {
      log('만료된 수업의 학생 주소 복사를 건너뛰었습니다.');
      return;
    }
    await vscode.env.clipboard.writeText(url);
  } catch (error) {
    log(`학생 주소 알림 또는 복사 실패: ${errorMessage(error)}`);
  }
}

async function copyStudentUrl() {
  if (!client) {
    try {
      await vscode.window.showInformationMessage('먼저 수업 방송을 시작하세요.');
    } catch (error) {
      log(`학생 주소 알림 실패: ${errorMessage(error)}`);
    }
    return;
  }
  const url = currentViewerUrl();
  try {
    await vscode.env.clipboard.writeText(url);
    await vscode.window.showInformationMessage(`학생 주소를 복사했습니다: ${url}`);
  } catch (error) {
    log(`학생 주소 복사 또는 알림 실패: ${errorMessage(error)}`);
  }
}

function pinActiveFile() {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !snapshotForDocument(editor.document)) {
    vscode.window.showWarningMessage('작업공간 안의 방송 가능한 파일을 먼저 여세요.');
    return;
  }
  pinnedUri = editor.document.uri.toString();
  setContext('pinned', true);
  updatePinItem();
  updateRunnable();
  scheduleSnapshot();
}

function unpin(becauseClosed) {
  if (!pinnedUri) return;
  pinnedUri = null;
  setContext('pinned', false);
  updatePinItem();
  updateRunnable();
  scheduleSnapshot();
  if (becauseClosed) vscode.window.showInformationMessage('고정한 파일이 닫혀 활성 파일 따라가기로 전환했습니다.');
}

async function runPythonFile() {
  if (!client) {
    vscode.window.showWarningMessage('먼저 수업 방송을 시작하세요.');
    return;
  }
  const document = currentDocument();
  if (!document || document.languageId !== 'python') {
    vscode.window.showWarningMessage('방송 중인 Python 파일을 먼저 여세요.');
    return;
  }
  if (document.isUntitled || !snapshotForDocument(document)) {
    vscode.window.showWarningMessage('작업공간에 Python 파일을 저장한 뒤 실행하세요.');
    return;
  }
  await document.save();
  const interpreter = await resolveInterpreter(document.uri);
  const snapshot = snapshotForDocument(document);
  if (snapshot) client.sendEvent(Object.assign({ type: 'file.snapshot' }, snapshot));
  runManager.run(document.uri.fsPath, interpreter);
}

function stopPythonRun() {
  if (runManager && runManager.isRunning()) runManager.kill();
}

async function resolveInterpreter(uri) {
  const config = configuration();
  const baseEnvironment = Object.assign({}, process.env, { PYTHONUNBUFFERED: '1' });
  if (config.pythonCommand) {
    const [command, ...args] = tokenizeCommand(config.pythonCommand);
    if (!command) throw new Error('codingLecture.pythonCommand is empty after parsing.');
    return { command, args, env: activatedEnv(command, baseEnvironment), display: config.pythonCommand };
  }
  try {
    const selected = await selectedPythonInterpreter(uri);
    if (selected) return { command: selected, env: activatedEnv(selected, baseEnvironment), display: selected };
  } catch (_) { /* Python extension is optional */ }
  const fileDirectory = path.dirname(uri.fsPath);
  const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);
  const virtualEnvironment = findVenvPython(
    fileDirectory,
    workspaceFolder ? workspaceFolder.uri.fsPath : fileDirectory
  );
  if (virtualEnvironment) {
    return {
      command: virtualEnvironment,
      env: activatedEnv(virtualEnvironment, baseEnvironment),
      display: virtualEnvironment,
    };
  }
  if (process.env.VIRTUAL_ENV) {
    const inherited = venvRootToInterpreter(process.env.VIRTUAL_ENV);
    return { command: inherited, env: activatedEnv(inherited, baseEnvironment), display: inherited };
  }
  const fallback = platformDefaultCommand();
  return { command: fallback, env: baseEnvironment, display: fallback };
}

async function selectedPythonInterpreter(uri) {
  const extension = vscode.extensions.getExtension('ms-python.python');
  if (!extension) return null;
  if (!extension.isActive) await extension.activate();
  const environments = extension.exports && extension.exports.environments;
  if (!environments || typeof environments.getActiveEnvironmentPath !== 'function') return null;
  const environmentPath = environments.getActiveEnvironmentPath(uri);
  if (!environmentPath || !environmentPath.path || typeof environments.resolveEnvironment !== 'function') return null;
  const resolved = await environments.resolveEnvironment(environmentPath);
  return resolved && resolved.executable && resolved.executable.uri
    ? resolved.executable.uri.fsPath
    : null;
}

// Microphone capture lives in a browser page, not a webview panel: VS Code
// grants extension webviews neither the `microphone` permissions-policy on the
// iframe nor Electron's `media` permission for the vscode-webview:// origin, so
// getUserMedia can never succeed there (microsoft/vscode#250568).
async function openInstructorConsole() {
  if (!client) {
    vscode.window.showWarningMessage('먼저 수업 방송을 시작하세요. 강사 콘솔은 실행 중인 수업에만 접속합니다.');
    return;
  }
  let consoleUrl;
  try {
    consoleUrl = buildConsoleUrl(activeServerUrl || configuration().serverUrl, client.sessionId, client.accessCode);
  } catch (error) {
    vscode.window.showErrorMessage(`강사 콘솔 주소를 만들지 못했습니다: ${error && error.message ? error.message : error}`);
    return;
  }
  if (!isSecureConsoleOrigin(consoleUrl)) {
    const proceed = await vscode.window.showWarningMessage(
      `수업 서버 주소가 loopback(127.0.0.1)도 HTTPS도 아니어서 브라우저가 마이크를 차단합니다: ${consoleUrl}`,
      '그래도 열기',
      '취소'
    );
    if (proceed !== '그래도 열기') return;
  }
  log(`강사 콘솔 열기: ${consoleUrl}`);
  await vscode.env.openExternal(vscode.Uri.parse(consoleUrl));
}

function updateRunnable() {
  const document = currentDocument();
  setContext('runnable', !!(client && document && document.languageId === 'python'));
}

function updatePinItem() {
  if (!pinItem) return;
  if (pinnedUri) {
    const document = vscode.workspace.textDocuments.find((item) => item.uri.toString() === pinnedUri);
    pinItem.text = `$(pinned) ${document ? path.basename(document.fileName) : '고정 파일'}`;
    pinItem.tooltip = '클릭하면 활성 파일 따라가기로 돌아갑니다.';
    pinItem.command = 'codingLecture.unpin';
  } else {
    pinItem.text = '$(pin) 활성 파일 따라가기';
    pinItem.tooltip = '클릭하면 현재 파일을 고정합니다.';
    pinItem.command = 'codingLecture.pin';
  }
}

function setIdleStatus() {
  if (!statusItem) return;
  statusItem.text = '$(radio-tower) 수업 방송: 꺼짐';
  statusItem.tooltip = '클릭하여 수업을 시작합니다.';
  statusItem.backgroundColor = undefined;
}

function setConnectingStatus(state) {
  if (!statusItem) return;
  const label = state === 'ending' ? '종료 중' : state === 'reconnecting' ? '재연결 중' : '연결 중';
  statusItem.text = `$(sync~spin) 수업 방송: ${label}`;
  statusItem.tooltip = '수업 서버 WebSocket 상태';
  statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
}

function setActiveStatus() {
  if (!statusItem || !client || stopping) return;
  statusItem.text = `$(radio-tower) 수업 방송 중  $(eye) ${studentCount}`;
  statusItem.tooltip = `${studentCount}명의 학생이 연결됨. 클릭하면 수업을 종료합니다.`;
  statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
}

function log(message) {
  if (outputChannel) outputChannel.appendLine(`[${new Date().toISOString()}] ${message}`);
}

module.exports = {
  activate,
  deactivate,
  relativePathFor,
  snapshotForRequest,
};
