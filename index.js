import { fakeReactJSTransitionGroupPackageFactory } from './src/jest/react-transition-group'
import { fakeReactHookFormPackageFactory } from './src/jest/react-hook-form'
import { fakeReacti18NextPackageFactory } from './src/jest/react-i18next'
import { fakePinoLoggerPackageFactory } from './src/jest/pino'
import { fakeElectronPackageFactory } from './src/jest/electron'
import { fakeWinstonLoggerPackageFactory } from './src/jest/winston'
import { fakeCloudinaryUploaderInstanceFactory } from './src/jest/cloudinary'
import { fakeWebSocketFactory } from './src/jest/WebSocket'
import { fakeMaterialUIKitPackageFactory } from './src/jest/@mui/material'
import { fakeNextJSRouterPackageFactory } from './src/jest/next/router'
import { fakeAdonisJSCachePackageFactory } from './src/jest/adonisjs-cache'
import { fakeIntersectionObserverFactory } from './src/jest/IntersectionObserver'
import { fakeResizeObserverFactory } from './src/jest/ResizeObserver'
import { fakeStorageInstanceFactory } from './src/jest/browserStorage'

import {
  /* eslint-disable-next-line */
  nextjsFakesFactory
} from './src/jest/__mocks__/next/api'

import {
  /* eslint-disable-next-line */
  expressjsFakesFactory
} from './src/jest/__mocks__/express/http'

import { $fixtures } from './src/jest/__fixtures__'
import {
  fakeNavigatorPermissionsFactory,
  fakeNavigatorGeolocationFactory,
  fakeNavigatorServiceWorkerFactory
} from './src/jest/navigator'
import {
  provisionFakeWebPageWindowObject,
  provisionFakeNavigatorObject,
  provisionFakeJSObject,
  getCurrentTestName
} from './src/jest/__provisioners__'

const $DELAYED_LOGGING = 2
const $NORMAL_LOGGING = -1
const $COMPACT_LOGGING = 3

/**
 * Removes all own keys of an object without changing its reference
 *
 * @param {Object} object
 *
 * @returns void
 * @private
 */
const clearObjectInPlace = (object) => {
  if (object === null || typeof object !== 'object') {
    return
  }

  Object.keys(object).forEach((key) => {
    delete object[key]
  })
}

/**
 * A helper utility that enables the use of static mock dates within tests
 *
 * @param {() => number | Date} callback
 * @param {1 | 0} resetAfterEach
 *
 * @return void
 * @api public
 */
export const provisionMockedDateForTests = (callback = () => Date.now(), resetAfterEach = 1) => {
  /* @CHECK: https://jestjs.io/docs/jest-object#jestsetsystemtimenow-number--date */
  const getMockedTime = () => {
    const time = callback()
    return time instanceof Date ? time.getTime() : time
  }

  let timekeeper = null

  const lockTime = () => {
    if (timekeeper !== null) {
      timekeeper.freeze(new Date(getMockedTime()))
      return
    }
    jest.setSystemTime(getMockedTime())
  }

  beforeAll(() => {
    /* @HINT: "modern" fake timers (Jest v26+) can control `Date` & `Date.now()` */
    jest.useFakeTimers('modern')

    if (typeof jest.setSystemTime !== 'function') {
      /* @HINT: Fallback for Jest v25.x which has no "modern" fake timers */
      timekeeper = require('timekeeper')
    }

    // Lock Time
    lockTime()
  })

  afterEach(() => {
    if (resetAfterEach) {
      // Lock Time (again)
      lockTime()
    }
  })

  afterAll(() => {
    // Unlock Time
    if (timekeeper !== null) {
      timekeeper.reset()
      timekeeper = null
    }
    jest.useRealTimers()
  })
}

/**
 * A helper utility that enables the use of controllable fake dates within tests
 *
 * @param {Date} date
 * @param {1 | 0} resetAfterEach
 *
 * @see https://stackoverflow.com/a/47781245
 *
 * @return Timekeeper
 * @api public
 */
export const provisionFakeDateForTests = (date = new Date(), resetAfterEach = 1) => {
  /* @HINT: Lock Time */
  let timekeeper = require('timekeeper')

  beforeAll(() => {
    timekeeper.freeze(date)
  })

  afterEach(() => {
    if (resetAfterEach) {
      // Unlock and Lock again
      timekeeper.reset()
      timekeeper.freeze(date)
    }
  })

  afterAll(() => {
    // Unlock Time
    timekeeper.reset()
    timekeeper = null
  })

  return {
    get timePiece () {
      return timekeeper
    }
  }
}

/**
 * A helper utility that enables the use of fake browser API: `window.localStorage` within tests
 *
 * @param {1 | 0} clearAfterEach
 *
 * @return void
 * @api public
 */
export const provisionFakeBrowserLocalStorageForTests = (clearAfterEach = 1) => {
  provisionFakeWebPageWindowObject(
    'localStorage',
    fakeStorageInstanceFactory()
  )

  afterEach(() => {
    if (clearAfterEach) {
      if (typeof window !== 'undefined') {
        window.localStorage.clear()
      }
    }
  })
}

/**
 * A helper utility that enables the use of fake browser API: `window.sessionStorage` within tests
 *
 * @param {1 | 0} clearAfterEach
 *
 * @return void
 * @api public
 */
export const provisionFakeBrowserSessionStorageForTests = (clearAfterEach = 1) => {
  provisionFakeWebPageWindowObject(
    'sessionStorage',
    fakeStorageInstanceFactory()
  )

  afterEach(() => {
    if (clearAfterEach) {
      if (typeof window !== 'undefined') {
        window.sessionStorage.clear()
      }
    }
  })
}

/**
 * A helper utility that enables the use of fake browser API: `window.IntersectionObserver` within tests
 *
 * @return void
 * @api public
 */
export const provisionFakeBrowserIntersectionObserverForTests = () => {
  provisionFakeWebPageWindowObject(
    'IntersectionObserver',
    fakeIntersectionObserverFactory()
  )
}

/**
 * A helper utility that enables the use of fake browser API: `window.alert()`, `window.confirm()`,
 * `window.open()` & `window.prompt()` within tests
 *
 * @param {String} type
 * @param {Boolean} returnType
 *
 * @returns void
 * @api public
 */
export const provisionFakeBrowserDialogForTests = (type, returnType) => {
  const dialogs = {
    /* @HINT: `window.open()` returns `null` when the popup is blocked/not opened */
    open: jest.fn(() => null),
    alert: jest.fn(() => undefined),
    /* @HINT: `window.prompt()` returns a string (`''` when the input is left empty) or `null` when cancelled */
    prompt: jest.fn((message, defaultValue = '') => String(defaultValue)),
    confirm: jest.fn(() => true)
  }

  switch (true) {
    case type === 'open':
    case type === 'alert':
    case type === 'prompt':
    case type === 'confirm':
      if (type === 'confirm' && typeof returnType === 'boolean') {
        (dialogs[type]).mockImplementation(() => returnType)
      }

      if (type === 'prompt' &&
        (typeof returnType === 'string' || returnType === null)) {
        (dialogs[type]).mockImplementation(() => returnType)
      }

      provisionFakeWebPageWindowObject(type, dialogs[type])
      break
    default:
      throw new TypeError(
        `"${type}" is not a supported dialog type; use one of: "alert", "confirm", "prompt" or "open"`
      )
  }

  return dialogs[type]
}

/**
 * A helper utility that enables the use of fake browser API: `window` URI-based APIs within tests
 *
 * @return {{ $setWindowOrigin_forThisTestCase: Function }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionFakeBrowserURILocationForTests_withAddons = () => {

  provisionFakeWebPageWindowObject(
    'location'
  )

  return {
    /* eslint-disable */
    $setWindowOrigin_forThisTestCase (newOrigin) {
      if (typeof newOrigin !== 'string') {
        return
      }

      let newOriginURL = null

      try {
        newOriginURL = new window.URL(newOrigin.trim())
      } catch (_) {
        throw new TypeError(
          `"${newOrigin}" is not a valid origin (e.g. "http://localhost:3000")`
        )
      }

      /* @HINT: Keep the current path, query & hash; change only the origin */
      window.location.protocol = newOriginURL.protocol
      window.location.hostname = newOriginURL.hostname
      /* @HINT: An empty string clears any port inherited from the previous origin */
      window.location.port = newOriginURL.port
    }
    /* eslint-enable */
  }
}

/**
 * A helper utility that enables the use of fake browser API: `window.ResizeObserver` within tests
 *
 * @return void
 * @api public
 */
export const provisionFakeBrowserResizeObserverForTests = () => {
  provisionFakeWebPageWindowObject(
    'ResizeObserver',
    fakeResizeObserverFactory()
  )
}

/**
 * Reads a permission state from the `navigator.permissions` fake (if provisioned)
 *
 * @param {String} name
 * @param {'granted' | 'denied' | 'prompt'} fallbackState
 *
 * @returns {'granted' | 'denied' | 'prompt'}
 * @private
 */
const getProvisionedPermissionState = (name, fallbackState) => {
  const navigatorObject = typeof window !== 'undefined'
    ? window.navigator
    : global.navigator

  const permissions = navigatorObject ? navigatorObject.permissions : undefined

  if (permissions && typeof permissions.$getPermissionState === 'function') {
    return permissions.$getPermissionState(name)
  }

  return fallbackState
}

/**
 * A helper utility that enables the use of fake browser API: `navigator.permissions` within tests
 *
 * @param {Object.<String, 'granted' | 'denied' | 'prompt'>=} initialPermissionStates
 *
 * @return {{ $setPermissionState_forThisTestCase: Function, permissionsFake: Permissions }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionFakeBrowserNavigatorPermissionsForTests_withAddons = (initialPermissionStates = {}) => {
  const permissionsFake = fakeNavigatorPermissionsFactory(initialPermissionStates)

  provisionFakeNavigatorObject(
    'permissions',
    permissionsFake,
    () => permissionsFake.$reset()
  )

  return {
    /* eslint-disable-next-line */
    $setPermissionState_forThisTestCase (permissionName, permissionState) {
      permissionsFake.$setPermissionState(permissionName, permissionState)
    },
    get permissionsFake () {
      return permissionsFake
    }
  }
}

/**
 * A helper utility that enables the use of fake browser API: `navigator.geolocation` within tests
 *
 * @NOTE: If `navigator.permissions` is also faked (using `provisionFakeBrowserNavigatorPermissionsForTests_withAddons()`),
 * a "denied" `geolocation` permission makes every position request fail with `PERMISSION_DENIED`.
 *
 * @param {{ latitude: Number, longitude: Number, accuracy?: Number }=} initialCoordinates
 *
 * @return {{ $setGeolocationPosition_forThisTestCase: Function, $setGeolocationPositionError_forThisTestCase: Function, geolocationFake: Geolocation }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionFakeBrowserGeolocationForTests_withAddons = (initialCoordinates) => {
  const geolocationFake = fakeNavigatorGeolocationFactory({
    coords: initialCoordinates,
    getPermissionState: () => getProvisionedPermissionState('geolocation', 'granted')
  })

  provisionFakeNavigatorObject(
    'geolocation',
    geolocationFake,
    () => geolocationFake.$reset()
  )

  return {
    /* eslint-disable-next-line */
    $setGeolocationPosition_forThisTestCase (coordinates) {
      geolocationFake.$setPosition(coordinates)
    },
    /* eslint-disable-next-line */
    $setGeolocationPositionError_forThisTestCase (errorCode, errorMessage) {
      geolocationFake.$setPositionError(errorCode, errorMessage)
    },
    get geolocationFake () {
      return geolocationFake
    }
  }
}

/**
 * A helper utility that enables the use of fake browser API: `navigator.serviceWorker` within tests
 *
 * @NOTE: If `navigator.permissions` is also faked (using `provisionFakeBrowserNavigatorPermissionsForTests_withAddons()`),
 * a "denied" `push` or `notifications` permission makes `registration.pushManager.subscribe(...)` reject.
 *
 * @return {{ $setServiceWorkerRegistrationToFail_forThisTestCase: Function, $activateServiceWorker_forThisTestCase: Function, $postMessageFromServiceWorker_forThisTestCase: Function, serviceWorkerFake: ServiceWorkerContainer }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionFakeBrowserServiceWorkerForTests_withAddons = () => {
  const serviceWorkerFake = fakeNavigatorServiceWorkerFactory({
    getPermissionState: (name) => getProvisionedPermissionState(name, 'prompt')
  })

  provisionFakeNavigatorObject(
    'serviceWorker',
    serviceWorkerFake,
    () => serviceWorkerFake.$reset()
  )

  return {
    /* eslint-disable-next-line */
    $setServiceWorkerRegistrationToFail_forThisTestCase (reason) {
      serviceWorkerFake.$setRegistrationFailure(
        typeof reason === 'undefined' ? true : reason
      )
    },
    /* eslint-disable-next-line */
    $activateServiceWorker_forThisTestCase (scope) {
      return serviceWorkerFake.$activate(scope)
    },
    /* eslint-disable-next-line */
    $postMessageFromServiceWorker_forThisTestCase (data) {
      serviceWorkerFake.$postMessage(data)
    },
    get serviceWorkerFake () {
      return serviceWorkerFake
    }
  }
}

/**
 * A helper utility that enables the use of fake browser API: `window.performance.navigation` within tests
 *
 * @return void
 * @api public
 */
export const provisionFakeBrowserPerformanceNavigationForTests = () => {
  /*
   * @HINT:
   *
   * JSDOM implements `window.performance` but not `window.performance.mark()` or `window.performance.navigation`
   */
  /* @CHECK: https://github.com/jsdom/jsdom/issues/2136 */
  return {

  }
}

/**
 * A helper utility that enables the use of mock AdonisJS v4 cache package : `require('adonis-cache')` within tests
 *
 * @return void
 * @api public
 */
export const provisionMockedAdonisJSv4CacheForTests = () => {
  const Cache = fakeAdonisJSCachePackageFactory()
  provisionFakeJSObject(
    'adonis-cache',
    () => new Cache()
  )
}

/**
 * A helper utility that enables the use of mock `cloudinary` package : require('cloudinary') & require('cloudinary').v2 within tests
 *
 * @NOTE: The `cloudinary` package must be installed in the project using this helper
 *
 * @return {{ cloudinaryFake: Object }}
 * @api public
 */
export const provisionMockedNodeJSCloudinaryForTests = () => {
  const cloudinaryFake = fakeCloudinaryUploaderInstanceFactory()
  const cloudinaryModule = require('cloudinary')
  const fakedMembers = ['v2', 'config', 'uploader', 'api', 'url', 'image']
  const originalDescriptors = {}

  /* @HINT: `jest.spyOn(...)` can't be used here because `cloudinary.v2` is an object (not a function) */
  fakedMembers.forEach((member) => {
    originalDescriptors[member] = Object.getOwnPropertyDescriptor(cloudinaryModule, member)
    Object.defineProperty(cloudinaryModule, member, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: cloudinaryFake[member]
    })
  })

  afterEach(() => {
    cloudinaryFake.uploader.__refresh()
  })

  afterAll(() => {
    fakedMembers.forEach((member) => {
      if (originalDescriptors[member]) {
        Object.defineProperty(cloudinaryModule, member, originalDescriptors[member])
      } else {
        delete cloudinaryModule[member]
      }
    })
  })

  return {
    get cloudinaryFake () {
      return cloudinaryFake
    }
  }
}

/**
 * A helper utility that enables the use of mock NextJS router package within tests
 *
 * @return void
 * @api public
 */
export const provisionMockedNextJSRouterForTests = () => {
  const ___eventsSubscribed = {}
  const routerFactory = fakeNextJSRouterPackageFactory(
    ___eventsSubscribed
  )

  /* @NOTE: This doesn't work for now */
  provisionFakeJSObject(
    'next/router',
    routerFactory
  )

  afterEach(() => {
    /* @HINT: Clear in-place so the router fake (which holds a reference to this map) sees the reset */
    clearObjectInPlace(___eventsSubscribed)
  })
}

/**
 * A helper utility that enables the use of mock NextJS router package within tests that returns addons
 *
 * @param {1 | 0} clearAfterEach
 *
 * @return {{ $getAllRouterEventsMap: Function, $setSpyOn_useRouter: Function, $setSpyOn_withRouter: Function, $setSpyOn_useRouter_WithReturnValueOnce: Function }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionMockedNextJSRouterForTests_withAddons = (clearAfterEach = 1) => {
  const ___eventsSubscribed = {}
  let routerFactory = fakeNextJSRouterPackageFactory(
    ___eventsSubscribed
  )

  /* @NOTE: This doesn't work for now */
  provisionFakeJSObject(
    'next/router',
    routerFactory
  )

  afterEach(() => {
    /* @HINT: Clear in-place so the router fake (which holds a reference to this map) sees the reset */
    clearObjectInPlace(___eventsSubscribed)
    if (clearAfterEach) {
      jest.restoreAllMocks()
    }
    routerFactory = fakeNextJSRouterPackageFactory(
      ___eventsSubscribed
    )
  })

  afterAll(() => {
    clearObjectInPlace(___eventsSubscribed)
    routerFactory = null
  })

  return {
    $getAllRouterEventsMap: () => ___eventsSubscribed,
    $setSpyOn_useRouter: () => {
      return jest.spyOn(
        require('next/router'),
        'useRouter'
      )
    },
    $setSpyOn_withRouter: () => {
      return jest.spyOn(
        require('next/router'),
        'withRouter'
      )
    },
    $setSpyOn_useRouter_withReturnValueOnce: ({
      query = {},
      pathname = '/',
      locale = 'en_US',
      isPreview = false,
      basePath = '/'
    }) => {
      const useRouter = jest.spyOn(
        require('next/router'),
        'useRouter'
      )
      const usePathname = jest.spyOn(
        require('next/navigation'),
        'usePathname'
      )
      const useSearchParams = jest.spyOn(
        require('next/navigation'),
        'useSearchParams'
      )

      const $routerFields = (routerFactory().useRouter())

      $routerFields.query = query
      $routerFields.locale = locale
      /* @HINT: Setting `asPath` initializes the fake router history (and `router.pathname`) */
      $routerFields.asPath = pathname
      $routerFields.basePath = basePath
      $routerFields.isPreview = isPreview

      useRouter.mockReturnValueOnce($routerFields)

      /* @HINT: `usePathname()` returns the pathname without the query string (unlike `router.asPath`) */
      usePathname.mockImplementation(() => {
        return $routerFields.pathname
      })

      useSearchParams.mockImplementation(() => {
        return new URLSearchParams($routerFields.query)
      })

      return $routerFields // returnValue
    }
  }
}

/**
 * A helper utility that enables the use of mock electron package within tests that returns addons
 *
 * @return {{ $setSpyOn_BrowserWindow: Function, $setSpyOn_app : Function }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionMockedElectronForTests_withAddons = () => {
  const electronFake = fakeElectronPackageFactory()

  /* @NOTE: This doesn't work for now */
  provisionFakeJSObject(
    'electron',
    () => electronFake
  )

  return {
    $setSpyOn_BrowserWindow: () => {
      return jest.spyOn(
        require('electron'),
        'BrowserWindow'
      )
    },
    $setSpyOn_app: () => {
      return jest.spyOn(
        require('electron'),
        'app'
      )
    }
  }
}

/**
 * A helper utility that enables the use of mock react-hook-form package within tests that returns addons
 *
 * @return {{ $setSpyOn_useForm: Function, $setSpyOn_useForm_withMockImplementation: Function }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionMockedReactHookFormForTests_withAddons = () => {
  const hookFormFactory = fakeReactHookFormPackageFactory()

  /* @NOTE: This doesn't work for now */
  provisionFakeJSObject(
    'react-hook-form',
    hookFormFactory
  )

  return {
    $setSpyOn_useForm: () => {
      return jest.spyOn(
        require('react-hook-form'),
        'useForm'
      )
    },
    $setSpyOn_useForm_withMockImplementation: (
      {
        formStateErrors = {},
        values = {}
      }
    ) => {
      const useForm = jest.spyOn(
        require('react-hook-form'),
        'useForm'
      )

      const $formContextFields = (hookFormFactory().useForm({ defaultValues: values }))

      $formContextFields.clearErrors()
      $formContextFields.reset(values)

      Object.keys(values).forEach((fieldName) => {
        if (fieldName in formStateErrors) {
          $formContextFields.setError(fieldName, formStateErrors[fieldName])
        }
      })

      useForm.mockImplementationOnce(() => $formContextFields)

      return $formContextFields // returnValue
    }
  }
}

/**
 * A helper utility that enables the use of mock Material UI kit: `@mui/material` within tests
 *
 * @return {{ $setSpyOn_useMediaQuery_withMockImplementation: Function, $setWindowInnerWidth_forThisTestCase: Function }}
 * @api public
 */
export const provisionMockedMaterialUIKitForTests = () => {
  const muiFactory = fakeMaterialUIKitPackageFactory()

  /* @HINT: This doesn't work for now */
  provisionFakeJSObject(
    '@mui/material',
    muiFactory
  )

  return {
    $setWindowInnerWidth_forThisTestCase (newInnerWidth) {
      if (typeof newInnerWidth !== 'number') {
        return
      }

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: newInnerWidth
      })

      /* @HINT: Let `window.matchMedia(...)` listeners know about the new viewport width */
      window.dispatchEvent(new window.Event('resize'))
    },
    $setSpyOn_useMediaQuery_withMockImplementation: () => {
      const useMediaQuery = jest.spyOn(
        require('@mui/material'),
        'useMediaQuery'
      )

      const $useMediaQuery = (muiFactory().useMediaQuery)

      useMediaQuery.mockImplementation((...args) => $useMediaQuery(...args))
    }
  }
}

/**
 * A helper utility that enables the use of mock server-side logger: `pino` within tests
 *
 * @return void
 * @api public
 */
export const provisionMockedPinoLoggerForTests = () => {
  /* @NOTE: This doesn't work for now */
  provisionFakeJSObject(
    'pino',
    fakePinoLoggerPackageFactory()
  )
}

/**
 * A helper utility that enables the use of mock server-side logger: `winston` within tests
 *
 * @return {{ $setSpyOn_winstonLogger_withMockImplementation: Function }}
 * @api public
 */
export const provisionMockedWinstonLoggerForTests = () => {
  const winstonFactory = fakeWinstonLoggerPackageFactory()
  /* @NOTE: This doesn't work for now */
  provisionFakeJSObject(
    'winston',
    winstonFactory
  )

  return {
    $setSpyOn_winstonLogger_withMockImplementation () {
      const createLogger = jest.spyOn(
        require('winston'),
        'createLogger'
      )

      createLogger.mockImplementation(function () {
        return {
          info: jest.fn(),
          warn: jest.fn(),
          error: jest.fn(),
          debug: jest.fn(),
          log: jest.fn(),
          add: jest.fn()
        }
      })
    }
  }
}

/**
 * A helper utility that enables the use of mock CSS transition for ReactJS: `react-transition-group` within tests
 *
 * @return void
 * @api public
 */
export const provisionMockedReactTransitionGroupForTests = () => {
  /* @HINT: This doesn't work for now */
  provisionFakeJSObject(
    'react-transition-group',
    fakeReactJSTransitionGroupPackageFactory()
  )
}

/**
 * A helper utility that enables the use of a fake i18n for ReactJS: `react-i18next` within tests
 *
 * @param {Function=} translationMapCallback - returns `{ [language]: { [namespace]: translations } }` or `{ [namespace]: translations }`
 * @param {String=} initialLanguage
 *
 * @return {{ $changeLanguage_forThisTestCase: Function, i18nFake: Object }}
 * @api public
 */
export const provisionMockedReacti18NextForTests = (translationMapCallback = () => ({}), initialLanguage = 'en') => {
  let moduleFactory = fakeReacti18NextPackageFactory(
    typeof translationMapCallback === 'function'
      ? translationMapCallback()
      : {},
    { language: initialLanguage }
  )

  provisionFakeJSObject(
    'react-i18next',
    moduleFactory
  )

  afterEach(() => {
    /* @HINT: Each test case starts with the initial language & translations */
    moduleFactory.__i18n.__reset()
  })

  afterAll(() => {
    if (moduleFactory) {
      moduleFactory = null
    }
  })

  return {
    /* eslint-disable-next-line */
    $changeLanguage_forThisTestCase (language) {
      return moduleFactory.__i18n.changeLanguage(language)
    },
    get i18nFake () {
      return moduleFactory.__i18n
    }
  }
}

/**
 * A helper utility that enables the use of mock filesystem targeting the 'node:fs' package only for test cases
 *
 * @param {Function} mockFactoryCallback
 *
 * @return {{ nodeJsFileSystemMock: Object }}
 * @api public
 */
export const provisionMockedNodeJSFileSystemForTests = (mockFactoryCallback = () => undefined) => {
  /* eslint-disable-next-line */
  const { Console } = global.console
  const $console = global.console

  let mock = require('mock-fs')

  /* @HINT:
   *
   * The mocked filesystem is ONLY active while each test case runs (i.e. from `beforeEach` to `afterEach`).
   *
   * Activating it any earlier (e.g. at the time this function is called) would hide the real filesystem
   * from Jest itself (and from `require(...)`) while it is still loading test files & modules.
   */
  beforeEach(() => {
    /* @CHECK: https://github.com/tschaub/mock-fs/issues/234 */
    if (typeof Console === 'function') {
      global.console = new Console(process.stdout, process.stderr)
    }

    mock = require('mock-fs')

    if (typeof mockFactoryCallback === 'function') {
      mockFactoryCallback(mock, require('path'), require)
    }
  })

  afterEach(() => {
    if (mock) {
      mock.restore()
    }

    global.console = $console
  })

  afterAll(() => {
    if (mock) {
      mock.restore()
    }

    mock = null
    global.console = $console
  })

  return {
    get nodeJsFileSystemMock () {
      return mock
    }
  }
}

/**
 * A helper utility that enables the use of `window.WebSocket` and a mock server for test cases
 *
 * @param {Function} mockFactoryCallback
 * @param {String} webSocketServerUrl
 *
 * @return {{ webSocketServerMock: Object }}
 * @api public
 */
export const provisionMockedWebSocketClientAndServerForTests = (mockFactoryCallback, webSocketServerUrl) => {
  let server = null

  const [, WebSocket] = fakeWebSocketFactory(webSocketServerUrl, false)

  /* @NOTE:
   *
   * The `WebSocket` spec-complaint API was implemented by
   * JSDOM in 2018. However, we want `mock-socket` to control
   * the faking of the `WebSocket` implementation so that the
   * client connects to the mock server (and not the network).
   */
  provisionFakeWebPageWindowObject(
    'WebSocket',
    WebSocket
  )

  beforeEach(() => {
    [server] = fakeWebSocketFactory(webSocketServerUrl)

    if (typeof mockFactoryCallback === 'function') {
      mockFactoryCallback(server)
    }
  })

  afterEach(() => {
    if (server !== null) {
      /* @HINT: closes all connected clients and frees up the url for the next test case */
      server.close()
      server.stop()
    }
    server = null
  })

  afterAll(() => {
    server = null
  })

  return {
    get webSocketServerMock () {
      return server
    }
  }
}

/**
 * A helper utility that enables the mocking of a HTTP server
 *
 * @param {Function} mockFactoryCallback
 * @param {String} type
 *
 * @returns void
 * @api public
 */
export const provisionMockedHttpServerForTests = (mockFactoryCallback, type = 'http') => {
  let server = {
    listen () {},
    resetHandlers () {},
    close () {}
  }

  // @CHECK: https://mswjs.io/docs/basics/mocking-responses
  const msw = require('msw')

  if (typeof mockFactoryCallback === 'function') {
    server = mockFactoryCallback(
      type === 'http' ? msw.http : msw.graphql,
      msw.passthrough
    ) || server
  }

  beforeAll(() => server.listen())

  /* @SEE: https://kentcdodds.com/blog/stop-mocking-fetch */

  // if you need to add a handler after calling setupServer for some specific test
  // this will remove that handler for the rest of them
  // (which is important for test isolation):
  afterEach(() => server.resetHandlers())

  afterAll(() => server.close())
}

/**
 * A helper utility that enables the use of fixtures loaded from this package and elsewhere
 *
 * @param {1 | 0} resetAfterEach
 *
 * @return {{ getTestFixtures: Function }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionFixturesForTests_withAddons = (resetAfterEach = 1) => {
  /* eslint-disable-next-line */
  let $__cachedExpressJSResponse = null
  /* eslint-disable-next-line */
  let $__cachedExpressJSRequest = null

  const state = {
    allFixtures: {},
    __fixturesCache: {}
  }

  try {
    /* @HINT: Create (and cache) the ExpressJS app used by the fixtures before a filesystem mock (e.g. `mock-fs`) can hide `node_modules` */
    expressjsFakesFactory.make_expressHttpRequest()
  } catch (_) {
    /* @HINT: ExpressJS isn't installed, so ExpressJS fixtures can't be used anyway */
  }

  const factoryFixtureKeys = [
    'nextApiRequest',
    'nextApiResponse',
    'expressHttpRequest',
    'expressHttpResponse'
  ]

  const getTestFixtures = (fixtureKey, extrasFixturesState) => {
    if (typeof fixtureKey !== 'undefined') {
      /* @HINT: Factory-made fixtures are created on first access even without extra state */
      /* @HINT: `instanceof Object` is avoided as Jest stubs can come from another realm (VM context) */
      const hasExtrasFixturesState = extrasFixturesState !== null &&
        (typeof extrasFixturesState === 'object' || typeof extrasFixturesState === 'function')
      const shouldMakeFixture = hasExtrasFixturesState || (
        factoryFixtureKeys.includes(fixtureKey) &&
          !(fixtureKey in state.allFixtures)
      )

      if (shouldMakeFixture) {
        switch (fixtureKey) {
          case 'nextApiRequest':
            mutateTestFixture(
              fixtureKey,
              nextjsFakesFactory.make_nextApiRequest(
                extrasFixturesState || {}
              )
            )
            break
          case 'nextApiResponse':
            mutateTestFixture(
              fixtureKey,
              nextjsFakesFactory.make_nextApiResponse(
                extrasFixturesState || {}
              )
            )
            break
          case 'expressHttpRequest': {
            mutateTestFixture(
              fixtureKey,
              hasExtrasFixturesState
                ? expressjsFakesFactory.make_expressHttpRequest(
                    extrasFixturesState
                  )
                : expressjsFakesFactory.make_expressHttpRequest()
            )

            const fixture = state.allFixtures[fixtureKey]

            /* eslint-disable-next-line */
            if ($__cachedExpressJSResponse) {
              /* eslint-disable-next-line */
              $__cachedExpressJSResponse.req = fixture;
            }

            /* eslint-disable-next-line */
            if ($__cachedExpressJSRequest === null) {
              /* eslint-disable-next-line */
              $__cachedExpressJSRequest = fixture;
            }

            break
          }
          case 'expressHttpResponse': {
            mutateTestFixture(
              fixtureKey,
              expressjsFakesFactory.make_expressHttpResponse(
                extrasFixturesState || {}
              )
            )

            const fixture = state.allFixtures[fixtureKey]

            /* eslint-disable-next-line */
            if ($__cachedExpressJSRequest) {
              /* eslint-disable-next-line */
              fixture.req = $__cachedExpressJSRequest
            }

            /* eslint-disable-next-line */
            if ($__cachedExpressJSResponse === null) {
              /* eslint-disable-next-line */
              $__cachedExpressJSResponse = fixture;
            }
            break
          }
          case 'expressNext': {
            if (typeof extrasFixturesState !== 'function' ||
              !('mock' in extrasFixturesState)) {
              throw new TypeError(
                'second argument: `extraFixturesState` is not a Jest spy function'
              )
            }

            mutateTestFixture(
              fixtureKey,
              expressjsFakesFactory.make_expressNext(
                extrasFixturesState
              )
            )
            break
          }
          default:
            return state.allFixtures[fixtureKey] || {}
        }
      }
    }

    return state.allFixtures[fixtureKey] || {}
  }
  const mutateTestFixture = (fixtureKey, currentFixtureState = {}) => {
    state.allFixtures[fixtureKey] = currentFixtureState
  }

  beforeAll(() => {
    state.__fixturesCache = Object.assign(
      {},
      $fixtures
    )
  })

  beforeEach(() => {
    const __fixturesCacheClone = Object.assign(
      {},
      state.__fixturesCache
    )

    const currentTestName = getCurrentTestName()

    /* eslint-disable-next-line */
    const [, fixtureKeys] = /\|(?:[\s]+)\[fixture\:([^\]]{1,}?)\](?:\s{0,})$/.exec(
      currentTestName.trim()
    ) || ['', '']

    if (fixtureKeys.trim() !== '') {
      fixtureKeys.replace(/ /g, '').trim().split(',').forEach((fixtureKey) => {
        if (fixtureKey in $fixtures) {
          state.allFixtures[fixtureKey] = __fixturesCacheClone[fixtureKey]
        }
      })
    } else {
      state.allFixtures = __fixturesCacheClone
    }
  })

  afterEach(() => {
    state.allFixtures = {}
    /* eslint-disable-next-line */
    if ($__cachedExpressJSResponse) {
      /* eslint-disable-next-line */
      $__cachedExpressJSResponse.req = null
      /* eslint-disable-next-line */
      $__cachedExpressJSResponse.app = null
    }

    /* eslint-disable-next-line */
    $__cachedExpressJSResponse = null
    /* eslint-disable-next-line */
    $__cachedExpressJSRequest = null
  })

  afterAll(() => {
    state.__fixturesCache = {}

    if (resetAfterEach) {
      jest.resetAllMocks()
    }
  })

  return {
    getTestFixtures
  }
}

/**
 * A helper utility that enables the use of mock/fakes for `console` logging only for test cases
 *
 * - `$EXECUTION.NORMAL_LOGGING`: logs print as usual (the console APIs are still Jest stubs)
 * - `$EXECUTION.DELAYED_LOGGING`: logs are held back and printed after all the test cases have run
 * - `$EXECUTION.COMPACT_LOGGING`: logs are redacted & prefixed with the name of the test case
 *
 * @param {(-1 | 2 | 3)=} loggingStrategy
 * @param {(Array.<String>)=} consoleAPIsToMock
 *
 * @return void
 * @api public
 */
/* eslint-disable-next-line */
export const provisionMockedJSConsoleLoggingForTests = (
  loggingStrategy = -1,
  consoleAPIsToMock = ['log', 'info', 'error', 'assert']
) => {
  /* @CHECK: https://github.com/tschaub/mock-fs/issues/234 */

  function format (entry) {
    if (typeof entry === 'object') {
      try {
        return JSON.stringify(entry)
      } catch (_) {}
    }

    return entry
  }

  let originalConsoleAPIs = {}
  let logsBuffer = []

  function log (currentTestName, type, ...messages) {
    const _messages = messages.slice(0)

    if (type === 'assert') {
      /* @HINT: `console.assert(condition, ...data)` only logs when the condition is falsy */
      if (_messages.shift()) {
        return
      }
    }

    if (loggingStrategy === $DELAYED_LOGGING) {
      /* @HINT: `loggingStrategy` as Delayed Logging means logs show up after all the tests run */
      logsBuffer.push({ type, testName: currentTestName, messages: _messages })
      return
    }

    if (loggingStrategy === $COMPACT_LOGGING) {
      /* @HINT: `loggingStrategy` as Compact Logging means logs are less verbose and mostly redacted */
      process.stdout.write(`${currentTestName} -> ${type}: [redacted]` + '\n')
      return
    }

    /* @HINT: `loggingStrategy` as Normal Logging means logs show up as usual */
    if (typeof originalConsoleAPIs[type] === 'function') {
      originalConsoleAPIs[type](..._messages)
    } else {
      process.stdout.write(_messages.map(format).join(' ') + '\n')
    }
  }

  beforeEach(() => {
    const currentTestName = getCurrentTestName()

    consoleAPIsToMock.forEach((api) => {
      originalConsoleAPIs[api] = global.console[api]
      global.console[api] = jest.fn(
        log.bind(null, currentTestName, api)
      )
    })
  })

  afterEach(() => {
    Object.keys(originalConsoleAPIs).forEach((api) => {
      global.console[api] = originalConsoleAPIs[api]
    })
    originalConsoleAPIs = {}
  })

  afterAll(() => {
    if (loggingStrategy === $DELAYED_LOGGING) {
      logsBuffer.forEach(({ type, testName, messages }) => {
        const _log = typeof global.console[type] === 'function'
          ? global.console[type]
          : global.console.log
        _log(`[${testName}]:`, ...messages)
      })
    }

    logsBuffer = []
    originalConsoleAPIs = {}
  })
}

/**
 * A helper utility that enables the use of environmental variables loaded only for test cases
 *
 * @param {1 | 0} resetAfterEach
 *
 * @return {{ $setEnv_forThisTestSuite: Function }}
 * @api public
 */
/* eslint-disable-next-line */
export const provisionEnvironmentalVariablesForTests_withAddons = (resetAfterEach = 1) => {
  /* @CHECK: https://jaketrent.com/post/mock-process-env-jest/ */
  const ORIGINAL_ENVS = process.env
  /* @HINT: Variables set outside a test case (i.e. for the whole test suite) survive the reset after each test case */
  const suiteEnvs = {}

  beforeEach(() => {
    if (resetAfterEach) {
      jest.resetModules()
      process.env = { ...ORIGINAL_ENVS, ...suiteEnvs }
    }
  })

  afterEach(() => {
    if (resetAfterEach) {
      process.env = ORIGINAL_ENVS
    }
  })

  afterAll(() => {
    process.env = ORIGINAL_ENVS
  })

  return {
    $setEnv_forThisTestSuite: (variableName, variableValue) => {
      if (process.env === ORIGINAL_ENVS) {
        /* @HINT: Never mutate the original `process.env` object; work on a copy that gets thrown away */
        process.env = { ...ORIGINAL_ENVS }
      }

      const name = String(variableName).toUpperCase()
      /* @HINT: Like the real `process.env`, values are always stored as strings */
      const value = String(variableValue)

      if (getCurrentTestName() === '') {
        suiteEnvs[name] = value
      }

      process.env[name] = value
    }
  }
}

export const $EXECUTION = {
  DELAYED_LOGGING: $DELAYED_LOGGING,
  COMPACT_LOGGING: $COMPACT_LOGGING,
  NORMAL_LOGGING: $NORMAL_LOGGING,
  RESET_AFTER_EACH_TEST_CASE: 1,
  IGNORE_RESET_AFTER_EACH_TEST_CASE: 0
}
