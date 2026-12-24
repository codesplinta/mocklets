/**
 * A fake of the `electron` package for Jest tests (main process & preload scripts).
 *
 * @INFO: Why a fake (not a mock)?
 *
 * A mock like `BrowserWindow: () => ({})` lets tests pass while the code under
 * test is broken (e.g. a window that is never shown, an IPC channel with a typo,
 * an app that never quits). This fake keeps real state and fires real events, so
 * tests can drive the app the way Electron would. Every public function is still
 * a Jest stub, so calls can be asserted on (e.g. `expect(win.loadFile).toHaveBeenCalledWith('index.html')`).
 *
 * @INFO: What is faked
 *
 * - `app`: lifecycle (`ready`, `whenReady()`, `before-quit`, `will-quit`, `quit`, `window-all-closed`),
 *   paths, name/version, single-instance lock, `commandLine`, `dock`
 * - `BrowserWindow`: options, show/hide/focus/minimize/maximize/full screen, bounds, title,
 *   `loadURL()`/`loadFile()` (with `did-finish-load` & `ready-to-show`), `close()` (cancellable) & `destroy()`,
 *   `getAllWindows()`/`getFocusedWindow()`/`fromId()`/`fromWebContents()`, and a `webContents` object
 * - `ipcMain` & `ipcRenderer`: wired to each other (and to `webContents.send()`), so main process and
 *   preload code can be tested together: `ipcRenderer.invoke()` -> `ipcMain.handle()`,
 *   `ipcRenderer.send()` -> `ipcMain.on()`, `webContents.send()` -> `ipcRenderer.on()`
 * - `contextBridge`, `dialog`, `shell`, `Menu`/`MenuItem`, `Notification`, `nativeTheme`, `clipboard`
 *
 * @NOTE: Usage (in a test file)
 *
 *   jest.doMock('electron', () => fakeElectronPackageFactory({
 *     appName: 'MyApp',
 *     appVersion: '2.1.0'
 *   }))
 *
 *   const electron = require('electron')
 *
 *   afterEach(() => electron.$reset())
 *
 *   test('creates the main window when the app is ready', async () => {
 *     require('../src/main') // calls `app.whenReady().then(createWindow)`
 *
 *     await electron.app.whenReady()
 *     await electron.$flush() // let `.then(...)` callbacks & window loads run
 *
 *     const [win] = electron.BrowserWindow.getAllWindows()
 *     expect(win.loadFile).toHaveBeenCalledWith('index.html')
 *     expect(win.isVisible()).toBe(true)
 *   })
 *
 * @NOTE: `jest.mock(...)` factories can only use variables whose names start
 * with `mock`, hence the `require(...)` inside the factory above.
 *
 * @NOTE: Control helpers (not part of Electron) start with `$`, e.g. `ipcMain.$invoke(...)`.
 */

import { EventEmitter } from 'events'
import * as os from 'os'
import * as path from 'path'
import { pathToFileURL } from 'url'

/**
 * A stub that runs `implementation`: `jest.fn` under Jest, `vi.fn` under Vitest, otherwise a function that records
 * its calls in `.mock.calls` / `.mock.results` (the same shape Jest uses).
 *
 * @param {Function} implementation
 *
 * @returns {Function}
 */
const makeStub = (implementation = () => undefined) => {
  /* eslint-disable no-undef */
  if (typeof jest !== 'undefined' && typeof jest.fn === 'function') {
    return jest.fn(implementation)
  }

  if (typeof vi !== 'undefined' && typeof vi.fn === 'function') {
    return vi.fn(implementation)
  }
  /* eslint-enable no-undef */

  const stub = function (...args) {
    stub.mock.calls.push(args)

    try {
      const value = implementation.apply(this, args)
      stub.mock.results.push({ type: 'return', value })
      return value
    } catch (error) {
      stub.mock.results.push({ type: 'throw', value: error })
      throw error
    }
  }

  stub.mock = { calls: [], results: [] }
  return stub
}

/* @HINT: Every Jest stub this fake creates (so `$reset()` can clear their calls without touching other mocks) */
const createdStubs = []

const stub = (implementation) => {
  const theStub = makeStub(implementation)
  createdStubs.push(theStub)
  return theStub
}

/* @HINT: Async Electron work never completes synchronously; a microtask also works with Jest fake timers */
const nextTick = () => Promise.resolve()

/**
 * Turns the listener methods of an `EventEmitter` into Jest stubs (that still work).
 *
 * @param {EventEmitter} emitter
 *
 * @returns {EventEmitter}
 */
const stubEmitterMethods = (emitter) => {
  ['on', 'once', 'off', 'addListener', 'removeListener', 'removeAllListeners', 'emit'].forEach((method) => {
    const original = EventEmitter.prototype[method]

    emitter[method] = stub(function (...args) {
      return original.apply(emitter, args)
    })
  })

  return emitter
}

/**
 * Creates a cancellable Electron event object (e.g. for `close` & `will-quit`).
 *
 * @param {Object=} extras
 *
 * @returns {Object}
 */
const makeElectronEvent = (extras = {}) => {
  return Object.assign({
    defaultPrevented: false,
    preventDefault () {
      this.defaultPrevented = true
    }
  }, extras)
}

/**
 * Creates the fake `electron` module.
 *
 * @param {{ appName?: String, appVersion?: String, autoReady?: Boolean, platform?: String }=} options
 *
 * @returns {Object} the fake module exports
 */
export const fakeElectronPackageFactory = ({
  appName = 'Electron',
  appVersion = '1.0.0',
  /* @HINT: When `true`, the app becomes "ready" on its own once the code under test waits for it (`whenReady()` or a `ready` listener) */
  autoReady = true,
  platform = process.platform
} = {}) => {
  const state = {
    windows: new Map(),
    windowIdCounter: 0,
    webContentsIdCounter: 0,
    focusedWindow: null,
    ipcHandlers: new Map(),
    nextLoadFailure: null,
    applicationMenu: null,
    clipboardText: '',
    exposedInMainWorld: {}
  }

  /* -------------------------------------------------------------------------------------------- */
  /* app                                                                                           */
  /* -------------------------------------------------------------------------------------------- */

  const app = stubEmitterMethods(new EventEmitter())

  /* @HINT: Attaching a `ready` listener also triggers `autoReady` (see `scheduleAutoReady()`) */
  ;['on', 'once', 'addListener'].forEach((method) => {
    const listenerStub = app[method]
    app[method] = stub((event, listener) => {
      const result = listenerStub(event, listener)
      if (event === 'ready') {
        scheduleAutoReady()
      }
      return result
    })
  })

  let isReady = false
  let isQuitting = false
  let resolveReady = () => undefined
  let readyPromise = Promise.resolve(null);
  let hasSingleInstanceLock = false
  let paths = {}
  let name = appName

  let isReadyScheduled = false

  const resetReadyState = () => {
    isReady = false
    isReadyScheduled = false
    readyPromise = new Promise((resolve) => {
      resolveReady = resolve
    })
  }

  /* @HINT: With `autoReady`, the app gets ready (asynchronously) once something waits for it: `whenReady()` or a `ready` listener */
  const scheduleAutoReady = () => {
    if (autoReady && !isReady && !isReadyScheduled) {
      isReadyScheduled = true
      nextTick().then(() => app.$setReady())
    }
  }

  const resetPaths = () => {
    const base = path.join(os.tmpdir(), 'fake-electron', name)

    paths = {
      home: os.homedir(),
      appData: path.join(base, 'appData'),
      userData: path.join(base, 'userData'),
      sessionData: path.join(base, 'userData'),
      temp: os.tmpdir(),
      exe: process.execPath,
      module: process.execPath,
      desktop: path.join(base, 'desktop'),
      documents: path.join(base, 'documents'),
      downloads: path.join(base, 'downloads'),
      music: path.join(base, 'music'),
      pictures: path.join(base, 'pictures'),
      videos: path.join(base, 'videos'),
      logs: path.join(base, 'logs'),
      crashDumps: path.join(base, 'crashDumps')
    }
  }

  Object.assign(app, {
    isPackaged: false,

    isReady: stub(() => isReady),
    whenReady: stub(() => {
      scheduleAutoReady()
      return readyPromise
    }),

    /* @HINT: `before-quit` -> `will-quit` (both cancellable with `event.preventDefault()`) -> `quit` */
    quit: stub(() => {
      const beforeQuit = makeElectronEvent()
      app.emit('before-quit', beforeQuit)
      if (beforeQuit.defaultPrevented) {
        return
      }

      /* @HINT: Windows get closed first; a window can cancel its `close` event to stop quitting */
      isQuitting = true
      for (const win of Array.from(state.windows.values())) {
        win.close()
        if (!win.isDestroyed()) {
          isQuitting = false
          return
        }
      }
      isQuitting = false

      const willQuit = makeElectronEvent()
      app.emit('will-quit', willQuit)
      if (willQuit.defaultPrevented) {
        return
      }

      app.$hasQuit = true
      app.$exitCode = 0
      app.emit('quit', makeElectronEvent(), 0)
    }),

    /* @HINT: `exit()` skips all the quit events and closes windows without asking */
    exit: stub((exitCode = 0) => {
      Array.from(state.windows.values()).forEach((win) => win.destroy())
      app.$hasQuit = true
      app.$exitCode = exitCode
    }),

    relaunch: stub(),
    focus: stub(),
    hide: stub(),
    show: stub(),

    getName: stub(() => name),
    setName: stub((newName) => {
      name = String(newName)
    }),
    getVersion: stub(() => appVersion),
    getLocale: stub(() => 'en-US'),
    getSystemLocale: stub(() => 'en-US'),
    getAppPath: stub(() => process.cwd()),

    getPath: stub((pathName) => {
      if (!(pathName in paths)) {
        throw new Error(`Failed to get '${pathName}' path`)
      }
      return paths[pathName]
    }),
    setPath: stub((pathName, newPath) => {
      paths[pathName] = newPath
    }),

    requestSingleInstanceLock: stub(() => {
      hasSingleInstanceLock = true
      return true
    }),
    hasSingleInstanceLock: stub(() => hasSingleInstanceLock),
    releaseSingleInstanceLock: stub(() => {
      hasSingleInstanceLock = false
    }),

    setAppUserModelId: stub(),
    setAsDefaultProtocolClient: stub(() => true),
    removeAsDefaultProtocolClient: stub(() => true),
    isDefaultProtocolClient: stub(() => false),
    setBadgeCount: stub(() => true),
    getBadgeCount: stub(() => 0),
    setLoginItemSettings: stub(),
    getLoginItemSettings: stub(() => ({ openAtLogin: false, openAsHidden: false })),
    disableHardwareAcceleration: stub(),

    commandLine: {
      $switches: {},
      $arguments: [],
      appendSwitch: stub((switchName, value = '') => {
        app.commandLine.$switches[switchName] = String(value)
      }),
      appendArgument: stub((value) => {
        app.commandLine.$arguments.push(value)
      }),
      hasSwitch: stub((switchName) => switchName in app.commandLine.$switches),
      getSwitchValue: stub((switchName) => app.commandLine.$switches[switchName] || ''),
      removeSwitch: stub((switchName) => {
        delete app.commandLine.$switches[switchName]
      })
    },

    /* @HINT: `app.dock` only exists on macOS (like in Electron) */
    dock: platform === 'darwin'
      ? {
          bounce: stub(() => 0),
          cancelBounce: stub(),
          setBadge: stub(),
          getBadge: stub(() => ''),
          hide: stub(),
          show: stub(() => Promise.resolve()),
          isVisible: stub(() => true),
          setMenu: stub(),
          setIcon: stub()
        }
      : undefined,

    $hasQuit: false,
    $exitCode: null,

    /* @HINT: Makes the app "ready" (needed when `autoReady` is `false`) */
    $setReady (launchInfo = {}) {
      if (isReady) {
        return
      }
      isReady = true
      app.emit('will-finish-launching')
      app.emit('ready', makeElectronEvent(), launchInfo)
      resolveReady()
    },

    /* @HINT: Simulates the user starting the app again while it holds the single instance lock */
    $launchSecondInstance (argv = [], workingDirectory = process.cwd(), additionalData = {}) {
      app.emit('second-instance', makeElectronEvent(), argv, workingDirectory, additionalData)
    },

    /* @HINT: Simulates clicking the dock icon (macOS) */
    $activate (hasVisibleWindows = Array.from(state.windows.values()).some((win) => win.isVisible())) {
      app.emit('activate', makeElectronEvent(), hasVisibleWindows)
    }
  })

  /* -------------------------------------------------------------------------------------------- */
  /* ipcRenderer (declared early: `webContents.send()` delivers to it)                             */
  /* -------------------------------------------------------------------------------------------- */

  const ipcRenderer = stubEmitterMethods(new EventEmitter())

  /* -------------------------------------------------------------------------------------------- */
  /* webContents                                                                                   */
  /* -------------------------------------------------------------------------------------------- */

  const createWebContents = (ownerWindow) => {
    const webContents = stubEmitterMethods(new EventEmitter())
    let url = ''
    let title = ''
    let isDestroyed = false
    let isDevToolsOpened = false

    Object.assign(webContents, {
      id: ++state.webContentsIdCounter,
      session: {
        clearCache: stub(() => Promise.resolve()),
        clearStorageData: stub(() => Promise.resolve()),
        setPermissionRequestHandler: stub(),
        webRequest: { onBeforeRequest: stub(), onHeadersReceived: stub() }
      },

      getURL: stub(() => url),
      getTitle: stub(() => title || ownerWindow.getTitle()),
      isDestroyed: stub(() => isDestroyed),
      isLoading: stub(() => false),

      loadURL: stub((newURL) => {
        const failure = state.nextLoadFailure

        url = String(newURL)
        state.nextLoadFailure = null

        webContents.emit('did-start-loading')

        return nextTick().then(() => {
          if (isDestroyed) {
            return
          }

          if (failure) {
            const { errorCode = -105, errorDescription = 'ERR_NAME_NOT_RESOLVED' } = failure
            webContents.emit('did-fail-load', makeElectronEvent(), errorCode, errorDescription, url, true)
            webContents.emit('did-stop-loading')
            const error = new Error(`${errorDescription} (${errorCode}) loading '${url}'`)
            error.code = errorDescription
            error.errno = errorCode
            throw error
          }

          webContents.emit('dom-ready', makeElectronEvent())
          webContents.emit('did-finish-load')
          webContents.emit('did-stop-loading')
          ownerWindow.$onPageLoaded()
        })
      }),

      reload: stub(() => {
        webContents.loadURL(url)
      }),

      /* @HINT: Delivers the message to `ipcRenderer` listeners (i.e. the preload script / renderer) */
      send: stub((channel, ...args) => {
        if (isDestroyed) {
          throw new TypeError('Object has been destroyed')
        }
        ipcRenderer.emit(channel, { sender: ipcRenderer, senderId: 0 }, ...args)
      }),

      /* @HINT: Resolves with `undefined`; use `mockResolvedValueOnce(...)` to return something */
      executeJavaScript: stub(() => Promise.resolve(undefined)),
      insertCSS: stub(() => Promise.resolve('fake-css-key')),

      openDevTools: stub(() => {
        isDevToolsOpened = true
        webContents.emit('devtools-opened')
      }),
      closeDevTools: stub(() => {
        isDevToolsOpened = false
        webContents.emit('devtools-closed')
      }),
      isDevToolsOpened: stub(() => isDevToolsOpened),

      setWindowOpenHandler: stub((handler) => {
        webContents.$windowOpenHandler = handler
      }),
      setUserAgent: stub(),
      getUserAgent: stub(() => `Mozilla/5.0 Electron/${appVersion}`),
      setZoomFactor: stub(),
      getZoomFactor: stub(() => 1),
      print: stub(),
      printToPDF: stub(() => Promise.resolve(Buffer.from(''))),

      $windowOpenHandler: null,

      /* @HINT: Simulates the page calling `window.open(url)`; returns what the window open handler decided */
      $openWindow (targetURL, details = {}) {
        const handler = webContents.$windowOpenHandler
        return typeof handler === 'function'
          ? handler({ url: targetURL, frameName: '', features: '', disposition: 'new-window', ...details })
          : { action: 'allow' }
      },

      /* @HINT: Simulates the page changing its `<title>` */
      $setPageTitle (newTitle) {
        title = String(newTitle)
        const event = makeElectronEvent()
        ownerWindow.emit('page-title-updated', event, title, true)
        if (!event.defaultPrevented) {
          ownerWindow.setTitle(title)
        }
      },

      $destroy () {
        isDestroyed = true
        webContents.emit('destroyed')
      }
    })

    return webContents
  }

  /* -------------------------------------------------------------------------------------------- */
  /* BrowserWindow                                                                                 */
  /* -------------------------------------------------------------------------------------------- */

  /* @HINT: Methods that throw on a destroyed window (like in Electron) */
  const guardedMethods = [
    'show', 'hide', 'focus', 'blur', 'minimize', 'restore', 'maximize', 'unmaximize',
    'setFullScreen', 'setTitle', 'setBounds', 'setSize', 'setPosition', 'center',
    'loadURL', 'loadFile', 'setMenu', 'removeMenu', 'setMenuBarVisibility', 'setAlwaysOnTop'
  ]

  class BrowserWindow extends EventEmitter {
    constructor (options = {}) {
      super()
      stubEmitterMethods(this)

      if (!isReady) {
        /* @HINT: Real Electron crashes if a window is created before the app is ready */
        throw new Error('Cannot create BrowserWindow before app is ready')
      }

      const {
        width = 800,
        height = 600,
        x,
        y,
        title = name,
        show = true,
        fullscreen = false,
        alwaysOnTop = false,
        parent = null,
        modal = false
      } = options

      this.id = ++state.windowIdCounter
      this.$options = { ...options }
      this.$state = {
        title: String(title),
        bounds: {
          x: typeof x === 'number' ? x : 0,
          y: typeof y === 'number' ? y : 0,
          width,
          height
        },
        isVisible: false,
        isMinimized: false,
        isMaximized: false,
        isFullScreen: Boolean(fullscreen),
        isAlwaysOnTop: Boolean(alwaysOnTop),
        isDestroyed: false,
        hasShownReadyToShow: false,
        menu: null,
        isMenuBarVisible: true
      }
      this.$parent = parent
      this.$isModal = Boolean(modal)
      this.webContents = createWebContents(this)

      const prototypeMethods = Object.getOwnPropertyNames(BrowserWindow.prototype).filter((method) => {
        return method !== 'constructor' && !method.startsWith('$') && typeof BrowserWindow.prototype[method] === 'function'
      })

      /* @HINT: Every instance method is a Jest stub that runs the real (fake) implementation */
      prototypeMethods.forEach((method) => {
        const implementation = BrowserWindow.prototype[method]

        this[method] = stub((...args) => {
          if (this.$state.isDestroyed && guardedMethods.includes(method)) {
            throw new TypeError('Object has been destroyed')
          }
          return implementation.apply(this, args)
        })
      })

      state.windows.set(this.id, this)

      if (show) {
        this.show()
      }
    }

    /* ---- visibility & focus ---- */

    show () {
      const wasVisible = this.$state.isVisible
      this.$state.isVisible = true
      this.$state.isMinimized = false
      if (!wasVisible) {
        this.emit('show')
      }
      this.focus()
    }

    showInactive () {
      if (!this.$state.isVisible) {
        this.$state.isVisible = true
        this.emit('show')
      }
    }

    hide () {
      if (this.$state.isVisible) {
        this.$state.isVisible = false
        this.emit('hide')
      }
      if (state.focusedWindow === this) {
        this.blur()
      }
    }

    isVisible () {
      return this.$state.isVisible
    }

    focus () {
      if (state.focusedWindow === this) {
        return
      }
      if (state.focusedWindow && !state.focusedWindow.isDestroyed()) {
        state.focusedWindow.blur()
      }
      state.focusedWindow = this
      this.emit('focus')
    }

    blur () {
      if (state.focusedWindow === this) {
        state.focusedWindow = null
        this.emit('blur')
      }
    }

    isFocused () {
      return state.focusedWindow === this
    }

    /* ---- window state ---- */

    minimize () {
      this.$state.isMinimized = true
      this.emit('minimize')
      this.blur()
    }

    restore () {
      if (this.$state.isMinimized) {
        this.$state.isMinimized = false
        this.emit('restore')
      }
    }

    isMinimized () {
      return this.$state.isMinimized
    }

    maximize () {
      if (!this.$state.isMaximized) {
        this.$state.isMaximized = true
        this.emit('maximize')
      }
    }

    unmaximize () {
      if (this.$state.isMaximized) {
        this.$state.isMaximized = false
        this.emit('unmaximize')
      }
    }

    isMaximized () {
      return this.$state.isMaximized
    }

    setFullScreen (flag) {
      const isFullScreen = Boolean(flag)
      if (isFullScreen !== this.$state.isFullScreen) {
        this.$state.isFullScreen = isFullScreen
        this.emit(isFullScreen ? 'enter-full-screen' : 'leave-full-screen')
      }
    }

    isFullScreen () {
      return this.$state.isFullScreen
    }

    setAlwaysOnTop (flag) {
      this.$state.isAlwaysOnTop = Boolean(flag)
      this.emit('always-on-top-changed', makeElectronEvent(), this.$state.isAlwaysOnTop)
    }

    isAlwaysOnTop () {
      return this.$state.isAlwaysOnTop
    }

    /* ---- title, bounds & menu ---- */

    setTitle (title) {
      this.$state.title = String(title)
    }

    getTitle () {
      return this.$state.title
    }

    getBounds () {
      return { ...this.$state.bounds }
    }

    setBounds (bounds = {}) {
      this.$state.bounds = { ...this.$state.bounds, ...bounds }
      this.emit('resize')
      this.emit('move')
    }

    getSize () {
      return [this.$state.bounds.width, this.$state.bounds.height]
    }

    setSize (width, height) {
      this.setBounds({ width, height })
    }

    getPosition () {
      return [this.$state.bounds.x, this.$state.bounds.y]
    }

    setPosition (x, y) {
      this.setBounds({ x, y })
    }

    center () {
      /* @HINT: Centers on a fake 1920x1080 screen */
      this.setPosition(
        Math.round((1920 - this.$state.bounds.width) / 2),
        Math.round((1080 - this.$state.bounds.height) / 2)
      )
    }

    setMenu (menu) {
      this.$state.menu = menu
    }

    removeMenu () {
      this.$state.menu = null
    }

    setMenuBarVisibility (visible) {
      this.$state.isMenuBarVisible = Boolean(visible)
    }

    isMenuBarVisible () {
      return this.$state.isMenuBarVisible
    }

    getParentWindow () {
      return this.$parent
    }

    isModal () {
      return this.$isModal
    }

    /* ---- loading ---- */

    loadURL (url, options) {
      return this.webContents.loadURL(url, options)
    }

    /* @HINT: Loads `file://<absolute path>` (relative paths resolve from `app.getAppPath()`) */
    loadFile (filePath, { query, search, hash } = {}) {
      const fileURL = pathToFileURL(path.resolve(app.getAppPath(), filePath))

      if (query) {
        fileURL.search = new URLSearchParams(query).toString()
      } else if (search) {
        fileURL.search = search
      }

      if (hash) {
        fileURL.hash = hash
      }

      return this.webContents.loadURL(fileURL.href)
    }

    /* ---- closing ---- */

    /* @HINT: Emits `close` (cancellable with `event.preventDefault()`), then destroys the window */
    close () {
      if (this.$state.isDestroyed) {
        return
      }

      const event = makeElectronEvent()
      this.emit('close', event)

      if (!event.defaultPrevented) {
        this.destroy()
      }
    }

    /* @HINT: Destroys the window without emitting `close` (only `closed`) */
    destroy () {
      if (this.$state.isDestroyed) {
        return
      }

      this.$state.isDestroyed = true
      this.$state.isVisible = false

      if (state.focusedWindow === this) {
        state.focusedWindow = null
      }

      state.windows.delete(this.id)
      this.webContents.$destroy()
      this.emit('closed')

      /* @HINT: Like Electron, the app quits when the last window closes unless `window-all-closed` is handled */
      if (state.windows.size === 0 && !app.$hasQuit && !isQuitting) {
        if (app.listenerCount('window-all-closed') > 0) {
          app.emit('window-all-closed')
        } else {
          app.quit()
        }
      }
    }

    isDestroyed () {
      return this.$state.isDestroyed
    }

    /* ---- internal ---- */

    $onPageLoaded () {
      /* @HINT: `ready-to-show` only fires for the first page load */
      if (!this.$state.hasShownReadyToShow) {
        this.$state.hasShownReadyToShow = true
        this.emit('ready-to-show')
      }
    }
  }

  BrowserWindow.getAllWindows = stub(() => Array.from(state.windows.values()))
  BrowserWindow.getFocusedWindow = stub(() => state.focusedWindow)
  BrowserWindow.fromId = stub((id) => state.windows.get(id) || null)
  BrowserWindow.fromWebContents = stub((webContents) => {
    return Array.from(state.windows.values()).find((win) => win.webContents === webContents) || null
  })

  /* @HINT: `jest.spyOn(electron, 'BrowserWindow')` replaces the class; keep this one reachable */
  const BrowserWindowStub = stub(function (options) {
    return new BrowserWindow(options)
  })
  Object.setPrototypeOf(BrowserWindowStub, BrowserWindow)
  BrowserWindowStub.prototype = BrowserWindow.prototype

  /* -------------------------------------------------------------------------------------------- */
  /* ipcMain                                                                                       */
  /* -------------------------------------------------------------------------------------------- */

  const ipcMain = stubEmitterMethods(new EventEmitter())

  const getDefaultSender = () => {
    const win = state.focusedWindow || Array.from(state.windows.values())[0]
    return win ? win.webContents : null
  }

  const makeIpcMainEvent = (sender) => {
    return {
      sender,
      senderFrame: { url: sender ? sender.getURL() : '' },
      frameId: 1,
      processId: 1,
      returnValue: undefined,
      /* @HINT: `event.reply(...)` sends back to the renderer (i.e. `ipcRenderer.on(...)` listeners) */
      reply: stub((channel, ...args) => {
        ipcRenderer.emit(channel, { sender: ipcRenderer, senderId: 0 }, ...args)
      })
    }
  }

  Object.assign(ipcMain, {
    handle: stub((channel, listener) => {
      if (state.ipcHandlers.has(channel)) {
        throw new Error(`Attempted to register a second handler for '${channel}'`)
      }
      state.ipcHandlers.set(channel, { listener, once: false })
    }),

    handleOnce: stub((channel, listener) => {
      if (state.ipcHandlers.has(channel)) {
        throw new Error(`Attempted to register a second handler for '${channel}'`)
      }
      state.ipcHandlers.set(channel, { listener, once: true })
    }),

    removeHandler: stub((channel) => {
      state.ipcHandlers.delete(channel)
    }),

    /* @HINT: Simulates `ipcRenderer.invoke(channel, ...args)` from a renderer (sender defaults to the focused window) */
    $invoke (channel, ...args) {
      return ipcMain.$invokeFrom(getDefaultSender(), channel, ...args)
    },

    $invokeFrom (sender, channel, ...args) {
      const handler = state.ipcHandlers.get(channel)

      if (!handler) {
        return Promise.reject(new Error(`Error invoking remote method '${channel}': Error: No handler registered for '${channel}'`))
      }

      if (handler.once) {
        state.ipcHandlers.delete(channel)
      }

      return nextTick().then(() => handler.listener(makeIpcMainEvent(sender), ...args))
    },

    /* @HINT: Simulates `ipcRenderer.send(channel, ...args)`; returns the event (check `event.returnValue` for `sendSync`) */
    $send (channel, ...args) {
      return ipcMain.$sendFrom(getDefaultSender(), channel, ...args)
    },

    $sendFrom (sender, channel, ...args) {
      const event = makeIpcMainEvent(sender)
      ipcMain.emit(channel, event, ...args)
      return event
    },

    $hasHandler (channel) {
      return state.ipcHandlers.has(channel)
    }
  })

  /* -------------------------------------------------------------------------------------------- */
  /* ipcRenderer (wired to ipcMain)                                                                */
  /* -------------------------------------------------------------------------------------------- */

  Object.assign(ipcRenderer, {
    send: stub((channel, ...args) => {
      ipcMain.$send(channel, ...args)
    }),

    sendSync: stub((channel, ...args) => {
      return ipcMain.$send(channel, ...args).returnValue
    }),

    invoke: stub((channel, ...args) => ipcMain.$invoke(channel, ...args)),

    sendToHost: stub(),
    postMessage: stub()
  })

  /* -------------------------------------------------------------------------------------------- */
  /* contextBridge                                                                                 */
  /* -------------------------------------------------------------------------------------------- */

  const contextBridge = {
    /* @HINT: The API is also put on `window[apiKey]` when a `window` exists (e.g. the "jsdom" test environment) */
    exposeInMainWorld: stub((apiKey, api) => {
      if (apiKey in state.exposedInMainWorld) {
        throw new Error(`Cannot bind an API on top of an existing property on the window object: '${apiKey}'`)
      }

      state.exposedInMainWorld[apiKey] = api

      if (typeof window !== 'undefined') {
        window[apiKey] = api
      }
    }),
    exposeInIsolatedWorld: stub(),

    $getExposed (apiKey) {
      return state.exposedInMainWorld[apiKey]
    }
  }

  /* -------------------------------------------------------------------------------------------- */
  /* dialog, shell, Menu, Notification, nativeTheme, clipboard                                     */
  /* -------------------------------------------------------------------------------------------- */

  /* @HINT: Dialogs resolve as "cancelled" by default; use e.g. `dialog.showOpenDialog.mockResolvedValueOnce(...)` */
  const dialog = {
    showOpenDialog: stub(() => Promise.resolve({ canceled: true, filePaths: [] })),
    showOpenDialogSync: stub(() => undefined),
    showSaveDialog: stub(() => Promise.resolve({ canceled: true, filePath: '' })),
    showSaveDialogSync: stub(() => undefined),
    showMessageBox: stub(() => Promise.resolve({ response: 0, checkboxChecked: false })),
    showMessageBoxSync: stub(() => 0),
    showErrorBox: stub(),
    showCertificateTrustDialog: stub(() => Promise.resolve())
  }

  const shell = {
    openExternal: stub(() => Promise.resolve()),
    openPath: stub(() => Promise.resolve('')),
    showItemInFolder: stub(),
    trashItem: stub(() => Promise.resolve()),
    beep: stub()
  }

  class MenuItem {
    constructor (options = {}) {
      Object.assign(this, {
        type: options.submenu ? 'submenu' : 'normal',
        enabled: true,
        visible: true,
        checked: false
      }, options)

      if (Array.isArray(options.submenu)) {
        /* eslint-disable-next-line no-use-before-define */
        this.submenu = Menu.buildFromTemplate(options.submenu)
      }

      /* @HINT: `menuItem.click()` calls the template's `click` handler like a real click would */
      const onClick = typeof options.click === 'function' ? options.click : () => undefined
      this.click = stub((event = {}, focusedWindow = state.focusedWindow) => {
        if (this.type === 'checkbox') {
          this.checked = !this.checked
        }
        return onClick(this, focusedWindow, event)
      })
    }
  }

  class Menu {
    constructor () {
      this.items = []
      this.popup = stub()
      this.closePopup = stub()
    }

    append (menuItem) {
      this.items.push(menuItem instanceof MenuItem ? menuItem : new MenuItem(menuItem))
    }

    insert (position, menuItem) {
      this.items.splice(position, 0, menuItem instanceof MenuItem ? menuItem : new MenuItem(menuItem))
    }

    getMenuItemById (id) {
      for (const item of this.items) {
        if (item.id === id) {
          return item
        }
        const found = item.submenu && item.submenu.getMenuItemById(id)
        if (found) {
          return found
        }
      }
      return null
    }
  }

  Menu.buildFromTemplate = stub((template = []) => {
    const menu = new Menu()
    template.forEach((itemOptions) => menu.append(itemOptions))
    return menu
  })
  Menu.setApplicationMenu = stub((menu) => {
    state.applicationMenu = menu
  })
  Menu.getApplicationMenu = stub(() => state.applicationMenu)

  class Notification extends EventEmitter {
    constructor (options = {}) {
      super()
      stubEmitterMethods(this)
      Object.assign(this, { title: '', body: '', silent: false }, options)

      this.show = stub(() => {
        this.emit('show', makeElectronEvent())
      })
      this.close = stub(() => {
        this.emit('close', makeElectronEvent())
      })
    }

    /* @HINT: Simulates the user clicking the notification */
    $click () {
      this.emit('click', makeElectronEvent())
    }
  }

  Notification.isSupported = stub(() => true)

  const nativeTheme = stubEmitterMethods(new EventEmitter())
  Object.assign(nativeTheme, {
    themeSource: 'system',
    shouldUseDarkColors: false,
    shouldUseHighContrastColors: false,

    /* @HINT: Simulates the OS switching between light & dark mode (fires `updated`) */
    $setShouldUseDarkColors (flag) {
      nativeTheme.shouldUseDarkColors = Boolean(flag)
      nativeTheme.emit('updated')
    }
  })

  const clipboard = {
    readText: stub(() => state.clipboardText),
    writeText: stub((text) => {
      state.clipboardText = String(text)
    }),
    clear: stub(() => {
      state.clipboardText = ''
    })
  }

  /* -------------------------------------------------------------------------------------------- */
  /* module-level helpers                                                                          */
  /* -------------------------------------------------------------------------------------------- */

  /**
   * Waits for pending fake async work (`whenReady()` callbacks, page loads, IPC replies) to finish.
   *
   * @param {Number=} rounds
   *
   * @returns {Promise<void>}
   */
  const $flush = async (rounds = 10) => {
    for (let i = 0; i < rounds; i++) {
      await nextTick()
    }
  }

  /* @HINT: Makes the next `loadURL()`/`loadFile()` fail (fires `did-fail-load` and rejects) */
  const $setNextLoadToFail = ({ errorCode = -105, errorDescription = 'ERR_NAME_NOT_RESOLVED' } = {}) => {
    state.nextLoadFailure = { errorCode, errorDescription }
  }

  /**
   * Puts the fake back to its initial state (call it in `afterEach(...)`).
   */
  const $reset = () => {
    Array.from(state.windows.values()).forEach((win) => {
      EventEmitter.prototype.removeAllListeners.call(win)
      win.$state.isDestroyed = true
    })

    state.windows.clear()
    state.windowIdCounter = 0
    state.webContentsIdCounter = 0
    state.focusedWindow = null
    state.ipcHandlers.clear()
    state.nextLoadFailure = null
    state.applicationMenu = null
    state.clipboardText = ''

    Object.keys(state.exposedInMainWorld).forEach((apiKey) => {
      if (typeof window !== 'undefined') {
        delete window[apiKey]
      }
    })
    state.exposedInMainWorld = {}

    ;[app, ipcMain, ipcRenderer, nativeTheme].forEach((emitter) => {
      EventEmitter.prototype.removeAllListeners.call(emitter)
    })

    name = appName
    isQuitting = false
    hasSingleInstanceLock = false
    app.$hasQuit = false
    app.$exitCode = null
    app.commandLine.$switches = {}
    app.commandLine.$arguments = []
    nativeTheme.themeSource = 'system'
    nativeTheme.shouldUseDarkColors = false

    resetPaths()
    resetReadyState()

    /* @HINT: Clears recorded calls (only of this fake's stubs) but keeps the fake implementations */
    createdStubs.forEach((jestStub) => jestStub.mockClear())
  }

  resetPaths()
  resetReadyState()

  return {
    __esModule: true,
    app,
    BrowserWindow: BrowserWindowStub,
    ipcMain,
    ipcRenderer,
    contextBridge,
    dialog,
    shell,
    Menu,
    MenuItem,
    Notification,
    nativeTheme,
    clipboard,
    $flush,
    $setNextLoadToFail,
    $reset
  }
}
