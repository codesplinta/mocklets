/**
 * @jest-environment node
 */
import {
  provisionMockedJSConsoleLoggingForTests,
  provisionEnvironmentalVariablesForTests_withAddons,
  provisionFixturesForTests_withAddons,
  provisionMockedDateForTests,
  $EXECUTION
} from '../index'
import { fakeAdonisJSCachePackageFactory } from '../src/jest/adonisjs-cache'
import { fakeReacti18NextPackageFactory } from '../src/jest/react-i18next'
/* eslint-env jest */

describe('Tests for `console` logging in a "node" test environment', () => {
  const originalLog = console.log

  provisionMockedJSConsoleLoggingForTests(
    $EXECUTION.COMPACT_LOGGING,
    ['log', 'error']
  )

  it('should turn the console APIs into Jest stubs', () => {
    console.log('hello', { id: 1 })

    expect(console.log).not.toBe(originalLog)
    expect(console.log).toHaveBeenCalledWith('hello', { id: 1 })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('should give every test case fresh Jest stubs', () => {
    expect(console.log).not.toHaveBeenCalled()
  })
})

describe('Tests for environment variables', () => {
  const originalEnv = process.env
  const { $setEnv_forThisTestSuite } = provisionEnvironmentalVariablesForTests_withAddons()

  $setEnv_forThisTestSuite('next_public_api_url', 'http://localhost:3000/')

  it('should keep variables set for the whole test suite and all other variables', () => {
    expect(process.env.NEXT_PUBLIC_API_URL).toBe('http://localhost:3000/')
    expect(process.env.PATH).toBe(originalEnv.PATH)
  })

  it('should drop variables set inside a test case after the test case', () => {
    $setEnv_forThisTestSuite('PORT', 4000)
    expect(process.env.PORT).toBe('4000')
    expect(originalEnv.PORT).toBe(undefined)
  })

  it('should not see variables set inside an earlier test case', () => {
    expect(process.env.PORT).toBe(undefined)
    expect(process.env.NEXT_PUBLIC_API_URL).toBe('http://localhost:3000/')
  })
})

describe('Tests for fixtures', () => {
  const { getTestFixtures } = provisionFixturesForTests_withAddons()

  it('should create ExpressJS fixtures that are linked together | [fixture: expressHttpRequest, expressHttpResponse, expressNext]', () => {
    const req = getTestFixtures('expressHttpRequest', { params: { name: 'file' } })
    const res = getTestFixtures('expressHttpResponse')
    const nextErrorSpy = jest.fn()
    const next = getTestFixtures('expressNext', nextErrorSpy)
    const error = new Error('oops!')

    next(error)

    expect(req.params).toEqual({ name: 'file' })
    expect(res.req).toBe(req)
    expect(next).toHaveBeenCalledWith(error)
    expect(nextErrorSpy).toHaveBeenCalledWith(error)
    expect(() => getTestFixtures('expressNext', () => undefined)).toThrow(TypeError)
  })

  it('should provide fixtures from the package', () => {
    expect(getTestFixtures('nextImageObject')).toEqual(
      expect.objectContaining({ src: '/x.png' })
    )
  })
})

describe('Tests for mocked dates', () => {
  const fixedDate = new Date(Date.UTC(2024, 1, 4, 10, 24, 10))

  provisionMockedDateForTests(() => fixedDate)

  it('should freeze both `new Date()` & `Date.now()`', () => {
    expect(Date.now()).toBe(fixedDate.getTime())
    expect(new Date().toISOString()).toBe('2024-02-04T10:24:10.000Z')
    expect(new Date()).toBeInstanceOf(Date)
    expect(new Date(0).getTime()).toBe(0)
  })
})

describe('Tests for the AdonisJS v4 cache fake', () => {
  const Cache = fakeAdonisJSCachePackageFactory()

  it('should remember, increment & decrement values', async () => {
    const cache = new Cache()
    const callback = jest.fn(() => 5)

    await expect(cache.remember('count', 10, callback)).resolves.toBe(5)
    await expect(cache.remember('count', 10, callback)).resolves.toBe(5)
    expect(callback).toHaveBeenCalledTimes(1)

    await expect(cache.increment('count', 2)).resolves.toBe(7)
    await expect(cache.decrement('count')).resolves.toBe(6)
    await expect(cache.get('count')).resolves.toBe(6)
    await expect(cache.get('missing')).resolves.toBe(null)
  })
})

describe('Tests for the `react-i18next` fake', () => {
  it('should translate keys (falling back to the key) with or without options', () => {
    const { useTranslation } = fakeReacti18NextPackageFactory({
      en: {
        common: { greeting: 'Hello' },
        auth: { login: 'Sign in' }
      }
    })
    const { t } = useTranslation()

    expect(t('greeting')).toBe('Hello')
    expect(t('login', { ns: 'auth' })).toBe('Sign in')
    expect(t('unknown.key')).toBe('unknown.key')
  })
})
