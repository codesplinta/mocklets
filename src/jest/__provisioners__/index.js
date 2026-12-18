/**
 * Shared (private) provisioning helpers used by the public `provision*` APIs
 * exported from the package entry (`index.js`) and by this repo's own tests.
 */

const readOnlyGlobalObjects = [
  'origin',
  'history',
  'clientInformation',
  'caches',
  'closed',
  'crypto',
  'fetch'
]

/**
 * Helps as an assertion signature for ensuring that readonly members
 * are not overwritten by assignment on the `globalThis: Window` object
 *
 * @param {String} property
 * @throws {Error}
 *
 * @returns void
 * @private
 */
export function assertReadonlyGlobalsNotMutable (property) {
  if (readOnlyGlobalObjects.includes(property)) {
    throw new Error(
      `Cannot override sensitive readonly global (window) object: "${property}"`
    )
  }
}

/**
 * Retrieves the full name of the currently running test case (works on
 * Jest v25.x - v29.x with or without `jasmine`).
 *
 * @returns {String}
 * @private
 */
export function getCurrentTestName () {
  let currentTestName = ''

  try {
    /* @HINT: Workaround for Jest v27.x and below (jasmine2 runner) */
    /* eslint-disable-next-line */
    currentTestName = jasmine.currentTest.fullName
  } catch (_) {
    currentTestName = ''
  }

  if (!currentTestName) {
    try {
      /* @HINT: Jest v26.x and above expose this on the `expect` state */
      currentTestName = expect.getState().currentTestName || ''
    } catch (_) {
      currentTestName = ''
    }
  }

  return currentTestName || ''
}

/**
 * Makes `JSDOM` reflect navigations done on the fake `window.location` object
 * using the History API so that `window.history` entries (and therefore the
 * native `document.location`) are updated too.
 *
 * @NOTE: JSDOM doesn't implement navigation (except hash changes) so this is
 * the only way to get the history entries updated without errors.
 *
 * @param {Location} nativeLocation
 * @param {String} href
 * @param {'push' | 'replace'} mode
 *
 * @returns {Boolean}
 * @private
 */
const syncNativeLocationWithHistory = (nativeLocation, href, mode = 'replace') => {
  const history = window.history

  try {
    const targetURL = new window.URL(href, nativeLocation.href)

    /* @HINT: The History API throws a `SecurityError` for cross-origin URLs */
    if (targetURL.origin !== nativeLocation.origin) {
      return false
    }

    if (mode === 'push') {
      history.pushState(null, '', targetURL.href)
    } else {
      history.replaceState(history.state, '', targetURL.href)
    }
    return true
  } catch (_) {
    return false
  }
}

/**
 * A helper utility for replacing native object and BOM APIs in web browsers
 * with a fake implementation/replica so as to make testing a lot easier.
 *
 * @param {String | keyof Window} property
 * @param {*} fakeOrMock
 *
 * @returns void
 * @private
 */
export const provisionFakeWebPageWindowObject = (property, fakeOrMock = null) => {
  const { [property]: originalProperty } = window
  const hadOwnProperty = Object.prototype.hasOwnProperty.call(window, property)
  const isWindowLocation = property === 'location'

  const origLocation = window.document.location.href

  let location = origLocation
  let syncFromNativeLocation = null

  beforeAll(() => {
    assertReadonlyGlobalsNotMutable(property)
    delete window[property]

    if (isWindowLocation) {
      /*! attribution */
      /* @CHECK: https://github.com/jestjs/jest/issues/890#issuecomment-347580414 */
      const fakeLocation = {
        assign: jest.fn((url) => {
          location = new window.URL(url, location).href
          syncNativeLocationWithHistory(originalProperty, location, 'push')
        }),
        reload: jest.fn(() => {
          /* @HINT: JSDOM doesn't implement a page reload, so we only fire the `beforeunload` event */
          window.dispatchEvent(new window.Event('beforeunload', { cancelable: true }))
        }),
        replace: jest.fn((url) => {
          location = new window.URL(url, location).href
          syncNativeLocationWithHistory(originalProperty, location, 'replace')
        }),
        toString () {
          return location
        }
      }

      const urlProperties = ['href', 'protocol', 'host', 'hostname', 'origin', 'port', 'pathname', 'search', 'hash']

      urlProperties.forEach((prop) => {
        Object.defineProperty(fakeLocation, prop, {
          enumerable: true,
          configurable: true,
          get: function () {
            return (new window.URL(location))[prop]
          },
          set: function (value) {
            if (prop === 'origin') {
              throw new window.TypeError('Cannot redefine property: origin')
            }

            if (prop === 'href') {
              /* @HINT: Setting `href` is a navigation, so it creates a new history entry */
              location = new window.URL(value, location).href
              syncNativeLocationWithHistory(originalProperty, location, 'push')
              return
            }

            const currentURL = new window.URL(location)
            currentURL[prop] = value
            location = currentURL.href

            if (prop === 'hash') {
              /* @HINT: JSDOM implements hash changes (fires `hashchange` too) */
              originalProperty.hash = value
              return
            }

            syncNativeLocationWithHistory(originalProperty, location, 'replace')
          }
        })
      })

      /* @HINT: Keep the fake in sync when the History API traverses entries (e.g. `history.back()`) */
      syncFromNativeLocation = () => {
        if ((new window.URL(location)).origin === originalProperty.origin) {
          location = originalProperty.href
        }
      }

      window.addEventListener('popstate', syncFromNativeLocation, false)

      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: fakeLocation
      })
    } else {
      Object.defineProperty(window, property, {
        configurable: true,
        writable: true,
        value: fakeOrMock
      })
    }
  })

  afterEach(() => {
    if (isWindowLocation) {
      location = origLocation
      syncNativeLocationWithHistory(originalProperty, origLocation, 'replace')
    } else {
      if (fakeOrMock &&
        ('mockClear' in fakeOrMock) &&
          typeof fakeOrMock.mockClear === 'function') {
        fakeOrMock.mockClear()
      }
    }
  })

  afterAll(() => {
    if (isWindowLocation && syncFromNativeLocation !== null) {
      window.removeEventListener('popstate', syncFromNativeLocation, false)
      syncFromNativeLocation = null
    }

    delete window[property]

    if (hadOwnProperty || isWindowLocation) {
      Object.defineProperty(window, property, {
        configurable: true,
        writable: true,
        value: originalProperty
      })
    }
  })
}

/**
 * A helper utility for replacing (or adding) properties on the `navigator`
 * object with a fake implementation.
 *
 * @param {String} property
 * @param {*} fake
 * @param {Function=} onReset - called after each test case to reset the fake state
 *
 * @returns void
 * @private
 */
export const provisionFakeNavigatorObject = (property, fake, onReset) => {
  let navigatorObject = null
  let ownDescriptor

  beforeAll(() => {
    if (typeof window !== 'undefined') {
      navigatorObject = window.navigator
    } else {
      if (typeof global.navigator === 'undefined') {
        Object.defineProperty(global, 'navigator', {
          configurable: true,
          writable: true,
          value: {}
        })
      }
      navigatorObject = global.navigator
    }

    ownDescriptor = Object.getOwnPropertyDescriptor(navigatorObject, property)

    Object.defineProperty(navigatorObject, property, {
      configurable: true,
      enumerable: true,
      get: () => fake
    })
  })

  afterEach(() => {
    if (typeof onReset === 'function') {
      onReset()
    }
  })

  afterAll(() => {
    if (navigatorObject === null) {
      return
    }

    if (ownDescriptor) {
      Object.defineProperty(navigatorObject, property, ownDescriptor)
    } else {
      delete navigatorObject[property]
    }

    navigatorObject = null
  })
}

/**
 * A helper utility for replacing global or exported object and APIs from
 * Nodejs / browser packages  with a fake implementation replica so as to make
 * testing a lot easier.
 *
 * @param {String} packageOrModuleName
 * @param {*} fakeOrMock
 *
 * @returns void
 * @private
 */
export const provisionFakeJSObject = (packageOrModuleName, fakeOrMock) => {
  const isUsableFactory = typeof fakeOrMock === 'function' &&
    fakeOrMock.length === 0

  const mockPackageOrModule = () => {
    let isInstalled = true

    try {
      require.resolve(packageOrModuleName)
    } catch (_) {
      isInstalled = false
    }

    /* @HINT: Silence automatic hoisting by Jest/Babel */
    /* @HINT: A "virtual" mock allows faking packages/modules that are not installed */
    jest.doMock(
      packageOrModuleName,
      fakeOrMock,
      isInstalled ? undefined : { virtual: true }
    )

    if (typeof require === 'function') {
      require(packageOrModuleName)
    }
  }

  if (isUsableFactory) {
    jest.resetModules()
    mockPackageOrModule()
  }

  afterEach(() => {
    if (isUsableFactory) {
      mockPackageOrModule()
    }
  })
}
