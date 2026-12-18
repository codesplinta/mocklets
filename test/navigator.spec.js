import {
  provisionFakeBrowserNavigatorPermissionsForTests_withAddons,
  provisionFakeBrowserGeolocationForTests_withAddons,
  provisionFakeBrowserServiceWorkerForTests_withAddons
} from '../index'
/* eslint-env jest */

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('Tests for Browser Navigator APIs', () => {
  const {
    $setPermissionState_forThisTestCase
  } = provisionFakeBrowserNavigatorPermissionsForTests_withAddons({
    notifications: 'granted'
  })

  const {
    $setGeolocationPosition_forThisTestCase,
    $setGeolocationPositionError_forThisTestCase
  } = provisionFakeBrowserGeolocationForTests_withAddons({
    latitude: 6.524379,
    longitude: 3.379206,
    accuracy: 10
  })

  const {
    $setServiceWorkerRegistrationToFail_forThisTestCase,
    $activateServiceWorker_forThisTestCase,
    $postMessageFromServiceWorker_forThisTestCase
  } = provisionFakeBrowserServiceWorkerForTests_withAddons()

  describe('navigator.permissions', () => {
    it('should resolve the initial (or default) permission states', async () => {
      await expect(navigator.permissions.query({ name: 'notifications' })).resolves.toEqual(
        expect.objectContaining({ name: 'notifications', state: 'granted' })
      )
      await expect(navigator.permissions.query({ name: 'camera' })).resolves.toEqual(
        expect.objectContaining({ name: 'camera', state: 'prompt' })
      )
      expect(navigator.permissions.query).toHaveBeenCalledTimes(2)
    })

    it('should reject invalid permission descriptors', async () => {
      await expect(navigator.permissions.query()).rejects.toThrow(TypeError)
      await expect(navigator.permissions.query({})).rejects.toThrow(TypeError)
    })

    it('should fire `change` on permission status objects when the state changes', async () => {
      const status = await navigator.permissions.query({ name: 'geolocation' })
      const onChange = jest.fn()
      const onChangeListener = jest.fn()

      status.onchange = onChange
      status.addEventListener('change', onChangeListener)

      $setPermissionState_forThisTestCase('geolocation', 'denied')

      expect(status.state).toBe('denied')
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChangeListener).toHaveBeenCalledTimes(1)
      expect(() => $setPermissionState_forThisTestCase('geolocation', 'blocked')).toThrow(TypeError)
    })

    it('should reset permission states and Jest stub implementations after each test case', async () => {
      await expect(navigator.permissions.query({ name: 'geolocation' })).resolves.toHaveProperty('state', 'prompt')

      navigator.permissions.query.mockImplementationOnce(() => Promise.resolve({ state: 'granted' }))
      await expect(navigator.permissions.query({ name: 'midi' })).resolves.toEqual({ state: 'granted' })
    })
  })

  describe('navigator.geolocation', () => {
    it('should asynchronously deliver the current position', async () => {
      const onSuccess = jest.fn()

      navigator.geolocation.getCurrentPosition(onSuccess)

      expect(onSuccess).not.toHaveBeenCalled()
      await flushMicrotasks()

      expect(onSuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          coords: expect.objectContaining({ latitude: 6.524379, longitude: 3.379206, accuracy: 10 }),
          timestamp: expect.any(Number)
        })
      )
    })

    it('should deliver position errors with the spec error codes', async () => {
      const onSuccess = jest.fn()
      const onError = jest.fn()

      $setGeolocationPositionError_forThisTestCase('TIMEOUT')
      navigator.geolocation.getCurrentPosition(onSuccess, onError)
      await flushMicrotasks()

      expect(onSuccess).not.toHaveBeenCalled()
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({ code: 3, TIMEOUT: 3, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2 })
      )
    })

    it('should fail with PERMISSION_DENIED when the faked "geolocation" permission is denied', async () => {
      const onError = jest.fn()

      $setPermissionState_forThisTestCase('geolocation', 'denied')
      navigator.geolocation.getCurrentPosition(jest.fn(), onError)
      await flushMicrotasks()

      expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 1, message: 'User denied Geolocation' }))
    })

    it('should notify watchers until the watch is cleared', async () => {
      const onPosition = jest.fn()
      const watchId = navigator.geolocation.watchPosition(onPosition)

      await flushMicrotasks()
      expect(onPosition).toHaveBeenCalledTimes(1)

      $setGeolocationPosition_forThisTestCase({ latitude: 9.0765, longitude: 7.3986 })
      expect(onPosition).toHaveBeenCalledTimes(2)
      expect(onPosition).toHaveBeenLastCalledWith(
        expect.objectContaining({ coords: expect.objectContaining({ latitude: 9.0765 }) })
      )

      navigator.geolocation.clearWatch(watchId)
      $setGeolocationPosition_forThisTestCase({ latitude: 1, longitude: 1 })
      expect(onPosition).toHaveBeenCalledTimes(2)
      expect(() => navigator.geolocation.getCurrentPosition()).toThrow(TypeError)
    })
  })

  describe('navigator.serviceWorker', () => {
    it('should register a service worker and run its lifecycle', async () => {
      const onControllerChange = jest.fn()
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
      const worker = registration.installing
      const onStateChange = jest.fn()
      const onUpdateFound = jest.fn()

      worker.addEventListener('statechange', () => onStateChange(worker.state))
      registration.addEventListener('updatefound', onUpdateFound)

      expect(navigator.serviceWorker.register).toHaveBeenCalledWith('/sw.js', { scope: '/' })
      expect(registration.scope).toBe('http://localhost/')
      expect(worker.scriptURL).toBe('http://localhost/sw.js')
      expect(worker.state).toBe('installing')
      expect(navigator.serviceWorker.controller).toBe(null)

      $activateServiceWorker_forThisTestCase()

      expect(onUpdateFound).toHaveBeenCalledTimes(1)
      expect(onStateChange.mock.calls).toEqual([['installed'], ['activating'], ['activated']])
      expect(registration.active).toBe(worker)
      expect(navigator.serviceWorker.controller).toBe(worker)
      expect(onControllerChange).toHaveBeenCalledTimes(1)
      await expect(navigator.serviceWorker.ready).resolves.toBe(registration)
      await expect(navigator.serviceWorker.getRegistration('/some/page')).resolves.toBe(registration)
    })

    it('should reject registrations when made to fail', async () => {
      $setServiceWorkerRegistrationToFail_forThisTestCase('Failed to register a ServiceWorker')

      await expect(navigator.serviceWorker.register('/sw.js')).rejects.toThrow('Failed to register a ServiceWorker')
      await expect(navigator.serviceWorker.getRegistrations()).resolves.toEqual([])
    })

    it('should support push subscriptions and honour a denied permission', async () => {
      const registration = await navigator.serviceWorker.register('/sw.js')
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true })

      expect(subscription.endpoint).toEqual(expect.stringContaining('https://'))
      await expect(registration.pushManager.getSubscription()).resolves.toBe(subscription)
      await expect(subscription.unsubscribe()).resolves.toBe(true)
      await expect(registration.pushManager.getSubscription()).resolves.toBe(null)

      $setPermissionState_forThisTestCase('push', 'denied')
      await expect(registration.pushManager.subscribe()).rejects.toHaveProperty('name', 'NotAllowedError')
    })

    it('should deliver messages from the service worker to the page', async () => {
      const onMessage = jest.fn()

      navigator.serviceWorker.onmessage = onMessage
      $postMessageFromServiceWorker_forThisTestCase({ type: 'CACHE_UPDATED' })

      expect(onMessage).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'message', data: { type: 'CACHE_UPDATED' } })
      )
    })

    it('should be reset after each test case', () => {
      expect(navigator.serviceWorker.controller).toBe(null)
      expect(navigator.serviceWorker.onmessage).toBe(null)
      expect(navigator.serviceWorker.register).not.toHaveBeenCalled()
    })
  })
})
