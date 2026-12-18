/**
 * Fakes for the `navigator.permissions`, `navigator.geolocation` and
 * `navigator.serviceWorker` browser APIs (none of which JSDOM implements).
 *
 * Every method is a Jest stub (so calls can be asserted on) that is backed by
 * a working fake implementation. Each fake also has a few non-enumerable
 * `$`-prefixed control methods that tests use to drive its state.
 */

const PERMISSION_STATES = ['granted', 'denied', 'prompt']

const GEOLOCATION_ERROR_CODES = {
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3
}

const GEOLOCATION_ERROR_MESSAGES = {
  1: 'User denied Geolocation',
  2: 'Position update is unavailable',
  3: 'Timeout expired'
}

export const DEFAULT_GEOLOCATION_COORDINATES = {
  latitude: 51.129446,
  longitude: 45.337745,
  accuracy: 20
}

/* @HINT: Callbacks of async browser APIs never run synchronously; a microtask also works with Jest fake timers */
const runAsync = (callback) => {
  Promise.resolve().then(callback)
}

const getBaseURL = () => {
  return typeof window !== 'undefined' && window.location
    ? String(window.location.href)
    : 'http://localhost/'
}

/**
 * Creates a plain object event (works in both "jsdom" & "node" test environments)
 *
 * @param {String} type
 * @param {Object=} extras
 *
 * @returns {Object}
 * @private
 */
const makeEvent = (type, extras = {}) => {
  return Object.assign({
    type,
    target: null,
    currentTarget: null,
    defaultPrevented: false,
    preventDefault () {
      this.defaultPrevented = true
    }
  }, extras)
}

/**
 * Adds a minimal (but working) `EventTarget` implementation to an object.
 *
 * @param {Object} target
 * @param {Array.<String>} eventNames - event names that get an `on<event>` handler property
 *
 * @returns {Object}
 * @private
 */
const makeFakeEventTarget = (target, eventNames = []) => {
  let listeners = {}

  eventNames.forEach((eventName) => {
    if (!(`on${eventName}` in target)) {
      target[`on${eventName}`] = null
    }
  })

  target.addEventListener = jest.fn((type, listener, options) => {
    const isListener = typeof listener === 'function' ||
      (listener !== null && typeof listener === 'object' && typeof listener.handleEvent === 'function')

    if (!isListener) {
      return
    }

    listeners[type] = listeners[type] || []

    if (listeners[type].some((entry) => entry.listener === listener)) {
      return
    }

    listeners[type].push({
      listener,
      once: Boolean(options !== null && typeof options === 'object' && options.once)
    })
  })

  target.removeEventListener = jest.fn((type, listener) => {
    if (!listeners[type]) {
      return
    }

    listeners[type] = listeners[type].filter(
      (entry) => entry.listener !== listener
    )
  })

  target.dispatchEvent = jest.fn((event) => {
    const $event = typeof event === 'string' ? makeEvent(event) : event

    try {
      $event.target = target
      $event.currentTarget = target
    } catch (_) {}

    const handler = target[`on${$event.type}`]

    if (typeof handler === 'function') {
      handler.call(target, $event)
    }

    (listeners[$event.type] || []).slice(0).forEach((entry) => {
      if (entry.once) {
        target.removeEventListener($event.type, entry.listener)
      }

      if (typeof entry.listener === 'function') {
        entry.listener.call(target, $event)
      } else {
        entry.listener.handleEvent($event)
      }
    })

    return !$event.defaultPrevented
  })

  Object.defineProperty(target, '$removeAllEventListeners', {
    configurable: true,
    value: () => {
      listeners = {}
      eventNames.forEach((eventName) => {
        target[`on${eventName}`] = null
      })
    }
  })

  return target
}

/**
 * Fake for `navigator.permissions`
 *
 * @param {Object.<String, 'granted' | 'denied' | 'prompt'>=} initialPermissionStates
 *
 * @returns {Permissions}
 * @api public
 */
export const fakeNavigatorPermissionsFactory = (initialPermissionStates = {}) => {
  let permissionStates = { ...initialPermissionStates }
  let permissionStatuses = {}

  const getPermissionState = (name) => {
    return PERMISSION_STATES.includes(permissionStates[name])
      ? permissionStates[name]
      : 'prompt'
  }

  const makePermissionStatus = (name) => {
    const permissionStatus = makeFakeEventTarget({ name }, ['change'])

    Object.defineProperty(permissionStatus, 'state', {
      enumerable: true,
      get: () => getPermissionState(name)
    })

    return permissionStatus
  }

  const queryImplementation = (permissionDescriptor) => {
    if (typeof permissionDescriptor === 'undefined') {
      return Promise.reject(
        new TypeError("Failed to execute 'query' on 'Permissions': 1 argument required, but only 0 present.")
      )
    }

    if (permissionDescriptor === null ||
      typeof permissionDescriptor !== 'object' ||
        typeof permissionDescriptor.name !== 'string') {
      return Promise.reject(
        new TypeError("Failed to execute 'query' on 'Permissions': Failed to read the 'name' property from 'PermissionDescriptor': Required member is undefined.")
      )
    }

    const { name } = permissionDescriptor
    const permissionStatus = makePermissionStatus(name)

    permissionStatuses[name] = permissionStatuses[name] || []
    permissionStatuses[name].push(permissionStatus)

    return Promise.resolve(permissionStatus)
  }

  const permissions = {
    query: jest.fn(queryImplementation)
  }

  Object.defineProperties(permissions, {
    [Symbol.toStringTag]: { value: 'Permissions' },
    /* @HINT: Changes a permission state and fires `change` on all `PermissionStatus` objects for it */
    $setPermissionState: {
      value: (name, state) => {
        if (!PERMISSION_STATES.includes(state)) {
          throw new TypeError(
            `"${state}" is not a valid permission state; use one of: "granted", "denied" or "prompt"`
          )
        }

        const previousState = getPermissionState(name)
        permissionStates[name] = state

        if (previousState !== state) {
          (permissionStatuses[name] || []).forEach((permissionStatus) => {
            permissionStatus.dispatchEvent(makeEvent('change'))
          })
        }
      }
    },
    $getPermissionState: {
      value: getPermissionState
    },
    $reset: {
      value: () => {
        permissionStates = { ...initialPermissionStates }
        Object.keys(permissionStatuses).forEach((name) => {
          permissionStatuses[name].forEach((permissionStatus) => {
            permissionStatus.$removeAllEventListeners()
          })
        })
        permissionStatuses = {}
        /* @HINT: Drops any left over `mockImplementationOnce(...)` then restores the fake implementation */
        permissions.query.mockReset()
        permissions.query.mockImplementation(queryImplementation)
      }
    }
  })

  return permissions
}

/**
 * Fake for `navigator.geolocation`
 *
 * @param {{ coords?: Object, getPermissionState?: () => ('granted' | 'denied' | 'prompt') }=} options
 *
 * @returns {Geolocation}
 * @api public
 */
export const fakeNavigatorGeolocationFactory = ({
  coords: initialCoords = DEFAULT_GEOLOCATION_COORDINATES,
  getPermissionState = () => 'granted'
} = {}) => {
  let watchIdCounter = 0
  let watchers = new Map()

  const makePosition = (coords = {}) => {
    const $coords = Object.assign(
      {
        latitude: 0,
        longitude: 0,
        accuracy: 0,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null
      },
      coords
    )

    $coords.toJSON = function toJSON () {
      const { toJSON: _, ...json } = this
      return json
    }

    return {
      coords: $coords,
      timestamp: Date.now(),
      toJSON () {
        return { coords: $coords.toJSON(), timestamp: this.timestamp }
      }
    }
  }

  const makePositionError = (code, message) => {
    const $code = typeof code === 'string'
      ? GEOLOCATION_ERROR_CODES[code]
      : code

    if (![1, 2, 3].includes($code)) {
      throw new TypeError(
        `"${code}" is not a valid geolocation error code; use 1 (PERMISSION_DENIED), 2 (POSITION_UNAVAILABLE) or 3 (TIMEOUT)`
      )
    }

    return {
      code: $code,
      message: typeof message === 'string' ? message : GEOLOCATION_ERROR_MESSAGES[$code],
      ...GEOLOCATION_ERROR_CODES
    }
  }

  const initialOutcome = () => ({ type: 'position', coords: { ...initialCoords } })

  let outcome = initialOutcome()

  /* @HINT: A denied "geolocation" permission (see the permissions fake) always wins */
  const deliver = (successCallback, errorCallback) => {
    if (getPermissionState() === 'denied') {
      if (typeof errorCallback === 'function') {
        errorCallback(makePositionError(GEOLOCATION_ERROR_CODES.PERMISSION_DENIED))
      }
      return
    }

    if (outcome.type === 'error') {
      if (typeof errorCallback === 'function') {
        errorCallback(makePositionError(outcome.code, outcome.message))
      }
      return
    }

    successCallback(makePosition(outcome.coords))
  }

  const assertSuccessCallback = (methodName, successCallback) => {
    if (typeof successCallback !== 'function') {
      throw new TypeError(
        typeof successCallback === 'undefined'
          ? `Failed to execute '${methodName}' on 'Geolocation': 1 argument required, but only 0 present.`
          : `Failed to execute '${methodName}' on 'Geolocation': parameter 1 is not of type 'Function'.`
      )
    }
  }

  const getCurrentPositionImplementation = (successCallback, errorCallback/*, options */) => {
    assertSuccessCallback('getCurrentPosition', successCallback)
    runAsync(() => deliver(successCallback, errorCallback))
  }

  const watchPositionImplementation = (successCallback, errorCallback/*, options */) => {
    assertSuccessCallback('watchPosition', successCallback)

    const watchId = ++watchIdCounter

    watchers.set(watchId, { successCallback, errorCallback })

    runAsync(() => {
      if (watchers.has(watchId)) {
        deliver(successCallback, errorCallback)
      }
    })

    return watchId
  }

  const clearWatchImplementation = (watchId) => {
    watchers.delete(watchId)
  }

  const notifyWatchers = () => {
    watchers.forEach(({ successCallback, errorCallback }) => {
      deliver(successCallback, errorCallback)
    })
  }

  const geolocation = {
    getCurrentPosition: jest.fn(getCurrentPositionImplementation),
    watchPosition: jest.fn(watchPositionImplementation),
    clearWatch: jest.fn(clearWatchImplementation)
  }

  Object.defineProperties(geolocation, {
    [Symbol.toStringTag]: { value: 'Geolocation' },
    /* @HINT: Sets the device position and (synchronously) notifies active `watchPosition(...)` watchers */
    $setPosition: {
      value: (coords = {}) => {
        outcome = { type: 'position', coords: { ...coords } }
        notifyWatchers()
      }
    },
    /* @HINT: Makes the device position fail and (synchronously) notifies active `watchPosition(...)` watchers */
    $setPositionError: {
      value: (code = GEOLOCATION_ERROR_CODES.POSITION_UNAVAILABLE, message) => {
        const error = makePositionError(code, message)
        outcome = { type: 'error', code: error.code, message: error.message }
        notifyWatchers()
      }
    },
    $getActiveWatchersCount: {
      value: () => watchers.size
    },
    $reset: {
      value: () => {
        outcome = initialOutcome()
        watchers = new Map()
        watchIdCounter = 0;

        ['getCurrentPosition', 'watchPosition', 'clearWatch'].forEach((method) => {
          geolocation[method].mockReset()
        })

        geolocation.getCurrentPosition.mockImplementation(getCurrentPositionImplementation)
        geolocation.watchPosition.mockImplementation(watchPositionImplementation)
        geolocation.clearWatch.mockImplementation(clearWatchImplementation)
      }
    }
  })

  return geolocation
}

/**
 * Fake for `navigator.serviceWorker` (a `ServiceWorkerContainer`)
 *
 * @param {{ getPermissionState?: (name: String) => ('granted' | 'denied' | 'prompt') }=} options
 *
 * @returns {ServiceWorkerContainer}
 * @api public
 */
export const fakeNavigatorServiceWorkerFactory = ({
  getPermissionState = () => 'prompt'
} = {}) => {
  let registrations = new Map()
  let registrationFailure = null
  let resolveReady = () => undefined
  let ready = null

  const resetReady = () => {
    ready = new Promise((resolve) => {
      resolveReady = resolve
    })
  }

  const makeServiceWorker = (scriptURL) => {
    const serviceWorker = makeFakeEventTarget({
      scriptURL,
      state: 'parsed'
    }, ['statechange', 'error'])

    serviceWorker.postMessage = jest.fn()

    Object.defineProperty(serviceWorker, '$setState', {
      value: (state) => {
        serviceWorker.state = state
        serviceWorker.dispatchEvent(makeEvent('statechange'))
      }
    })

    return serviceWorker
  }

  const makePushSubscription = (pushManager, options = {}) => {
    const endpoint = `https://fcm.googleapis.com/fcm/send/fake-${Math.random().toString(36).slice(2, 14)}`
    const subscription = {
      endpoint,
      expirationTime: null,
      options: {
        userVisibleOnly: Boolean(options.userVisibleOnly),
        applicationServerKey: options.applicationServerKey || null
      },
      getKey: jest.fn(() => null),
      toJSON () {
        return { endpoint, expirationTime: null, keys: { p256dh: '', auth: '' } }
      },
      unsubscribe: jest.fn(() => {
        pushManager.$clearSubscription(subscription)
        return Promise.resolve(true)
      })
    }

    return subscription
  }

  const makePushManager = () => {
    let subscription = null

    const pushManager = {
      subscribe: jest.fn((options = {}) => {
        if (getPermissionState('push') === 'denied' ||
          getPermissionState('notifications') === 'denied') {
          const error = new Error('Registration failed - permission denied')
          error.name = 'NotAllowedError'
          return Promise.reject(error)
        }

        subscription = subscription || makePushSubscription(pushManager, options)
        return Promise.resolve(subscription)
      }),
      getSubscription: jest.fn(() => Promise.resolve(subscription)),
      permissionState: jest.fn(() => Promise.resolve(getPermissionState('push')))
    }

    Object.defineProperty(pushManager, '$clearSubscription', {
      value: (unsubscribed) => {
        if (subscription === unsubscribed) {
          subscription = null
        }
      }
    })

    return pushManager
  }

  const makeRegistration = (scope, scriptURL, options = {}) => {
    const registration = makeFakeEventTarget({
      scope,
      updateViaCache: options.updateViaCache || 'imports',
      installing: makeServiceWorker(scriptURL),
      waiting: null,
      active: null
    }, ['updatefound'])

    registration.installing.state = 'installing'

    registration.navigationPreload = {
      enable: jest.fn(() => Promise.resolve()),
      disable: jest.fn(() => Promise.resolve()),
      setHeaderValue: jest.fn(() => Promise.resolve()),
      getState: jest.fn(() => Promise.resolve({ enabled: false, headerValue: 'true' }))
    }
    registration.pushManager = makePushManager()
    registration.update = jest.fn(() => Promise.resolve(registration))
    registration.unregister = jest.fn(() => {
      const wasRegistered = registrations.get(scope) === registration
      registrations.delete(scope)
      return Promise.resolve(wasRegistered)
    })
    registration.showNotification = jest.fn(() => Promise.resolve())
    registration.getNotifications = jest.fn(() => Promise.resolve([]))

    return registration
  }

  const findRegistration = (clientURL = '') => {
    let href = ''

    try {
      href = new URL(clientURL, getBaseURL()).href
    } catch (_) {
      return undefined
    }

    /* @HINT: The registration with the longest matching scope wins (like in browsers) */
    return Array.from(registrations.values())
      .filter((registration) => href.indexOf(registration.scope) === 0)
      .sort((a, b) => b.scope.length - a.scope.length)[0]
  }

  const registerImplementation = (scriptURL, options = {}) => {
    if (typeof scriptURL === 'undefined') {
      return Promise.reject(
        new TypeError("Failed to execute 'register' on 'ServiceWorkerContainer': 1 argument required, but only 0 present.")
      )
    }

    if (registrationFailure !== null) {
      return Promise.reject(registrationFailure)
    }

    let scriptHref = ''
    let scope = ''

    try {
      scriptHref = new URL(String(scriptURL), getBaseURL()).href
      scope = new URL((options && options.scope) || './', scriptHref).href
    } catch (_) {
      return Promise.reject(
        new TypeError(`Failed to register a ServiceWorker: The URL provided ('${scriptURL}') is invalid.`)
      )
    }

    let registration = registrations.get(scope)

    if (!registration) {
      registration = makeRegistration(scope, scriptHref, options || {})
      registrations.set(scope, registration)
    }

    return Promise.resolve(registration)
  }

  const serviceWorkerContainer = makeFakeEventTarget({
    controller: null
  }, ['controllerchange', 'message', 'messageerror'])

  serviceWorkerContainer.register = jest.fn(registerImplementation)
  serviceWorkerContainer.getRegistration = jest.fn((clientURL) => Promise.resolve(findRegistration(clientURL)))
  serviceWorkerContainer.getRegistrations = jest.fn(() => Promise.resolve(Array.from(registrations.values())))
  serviceWorkerContainer.startMessages = jest.fn()

  Object.defineProperty(serviceWorkerContainer, 'ready', {
    enumerable: true,
    get: () => ready
  })

  Object.defineProperties(serviceWorkerContainer, {
    [Symbol.toStringTag]: { value: 'ServiceWorkerContainer' },
    /* @HINT: Makes the next `register(...)` calls reject (pass `null` to allow registrations again) */
    $setRegistrationFailure: {
      value: (reason) => {
        if (reason === null) {
          registrationFailure = null
          return
        }

        registrationFailure = reason instanceof Error
          ? reason
          : new TypeError(
            typeof reason === 'string'
              ? reason
              : 'Failed to register a ServiceWorker: An unknown error occurred when fetching the script.'
          )
      }
    },
    /* @HINT: Runs the service worker lifecycle (installing -> installed -> activating -> activated) to completion */
    $activate: {
      value: (scope) => {
        const registration = typeof scope === 'string'
          ? registrations.get(new URL(scope, getBaseURL()).href)
          : Array.from(registrations.values()).pop()

        if (!registration) {
          throw new Error(
            'No service worker registration found; call `navigator.serviceWorker.register(...)` first'
          )
        }

        const serviceWorker = registration.installing || registration.waiting || registration.active

        if (registration.installing) {
          registration.dispatchEvent(makeEvent('updatefound'))
          registration.installing = null
          registration.waiting = serviceWorker
          serviceWorker.$setState('installed')
        }

        if (registration.waiting) {
          registration.waiting = null
          registration.active = serviceWorker
          serviceWorker.$setState('activating')
          serviceWorker.$setState('activated')
        }

        if (serviceWorkerContainer.controller !== serviceWorker) {
          serviceWorkerContainer.controller = serviceWorker
          serviceWorkerContainer.dispatchEvent(makeEvent('controllerchange'))
        }

        resolveReady(registration)

        return registration
      }
    },
    /* @HINT: Simulates a message sent from the (active) service worker to the page */
    $postMessage: {
      value: (data) => {
        serviceWorkerContainer.dispatchEvent(
          makeEvent('message', {
            data,
            origin: new URL(getBaseURL()).origin,
            source: serviceWorkerContainer.controller,
            ports: []
          })
        )
      }
    },
    $reset: {
      value: () => {
        registrations = new Map()
        registrationFailure = null
        serviceWorkerContainer.controller = null
        serviceWorkerContainer.$removeAllEventListeners()
        resetReady();

        ['register', 'getRegistration', 'getRegistrations', 'startMessages'].forEach((method) => {
          serviceWorkerContainer[method].mockClear()
        })

        serviceWorkerContainer.register.mockReset()
        serviceWorkerContainer.register.mockImplementation(registerImplementation)
      }
    }
  })

  resetReady()

  return serviceWorkerContainer
}
