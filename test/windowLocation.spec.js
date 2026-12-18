import {
  provisionFakeBrowserURILocationForTests_withAddons,
  provisionFakeBrowserDialogForTests,
  provisionFakeBrowserLocalStorageForTests,
  provisionMockedMaterialUIKitForTests
} from '../index'
/* eslint-env jest */

describe('Tests for the fake `window.location`', () => {
  const {
    $setWindowOrigin_forThisTestCase
  } = provisionFakeBrowserURILocationForTests_withAddons()

  it('should update the History API entries when `href` is set (same origin)', () => {
    const historyLength = window.history.length

    window.location.href = '/dashboard?tab=1#top'

    expect(window.location.href).toBe('http://localhost/dashboard?tab=1#top')
    expect(window.location.pathname).toBe('/dashboard')
    expect(window.location.search).toBe('?tab=1')
    expect(window.location.hash).toBe('#top')
    expect(window.history.length).toBe(historyLength + 1)
    expect(window.document.location.pathname).toBe('/dashboard')
  })

  it('should reset the location after each test case', () => {
    expect(window.location.href).toBe('http://localhost/')
    expect(window.document.location.href).toBe('http://localhost/')
  })

  it('should replace the current history entry on `location.replace(...)`', () => {
    const historyLength = window.history.length

    window.location.replace('/login')

    expect(window.location.replace).toHaveBeenCalledWith('/login')
    expect(window.location.pathname).toBe('/login')
    expect(window.history.length).toBe(historyLength)
    expect(window.document.location.pathname).toBe('/login')
  })

  it('should follow `history.back()` traversals', async () => {
    window.location.assign('/first')
    window.location.assign('/second')

    await new Promise((resolve) => {
      window.addEventListener('popstate', resolve, { once: true })
      window.history.back()
    })

    expect(window.location.pathname).toBe('/first')
  })

  it('should set a new origin (with or without a port) while keeping the path', () => {
    window.location.pathname = '/about'

    $setWindowOrigin_forThisTestCase('http://localhost:3000/')
    expect(window.location.origin).toBe('http://localhost:3000')
    expect(window.location.port).toBe('3000')
    expect(window.location.pathname).toBe('/about')

    $setWindowOrigin_forThisTestCase('https://example.com')
    expect(window.location.origin).toBe('https://example.com')
    expect(window.location.host).toBe('example.com')
    expect(window.location.port).toBe('')
    expect(window.location.toString()).toBe('https://example.com/about')
    expect(() => { window.location.origin = 'https://evil.com' }).toThrow(TypeError)
  })
})

describe('Tests for the fake `window.confirm` & `window.prompt` dialogs', () => {
  const confirm = provisionFakeBrowserDialogForTests('confirm', false)
  provisionFakeBrowserDialogForTests('prompt')

  it('should return the configured value', () => {
    expect(window.confirm('Are you sure?')).toBe(false)
    expect(window.prompt('Your name?', 'Ada')).toBe('Ada')
    expect(window.prompt('Your name?')).toBe('')
    expect(confirm).toHaveBeenCalledTimes(1)
  })

  it('should reject unsupported dialog types', () => {
    expect(() => provisionFakeBrowserDialogForTests('print')).toThrow(TypeError)
  })
})

describe('Tests for the fake `window.localStorage`', () => {
  provisionFakeBrowserLocalStorageForTests()

  it('should behave like the real `Storage`', () => {
    window.localStorage.setItem('a', 'x')
    window.localStorage.setItem('a', 'y')
    window.localStorage.setItem('b', '')
    window.localStorage.setItem('c', 5)

    expect(window.localStorage.length).toBe(3)
    expect(window.localStorage.getItem('a')).toBe('y')
    expect(window.localStorage.getItem('b')).toBe('')
    expect(window.localStorage.getItem('c')).toBe('5')
    expect(window.localStorage.key(0)).toBe('a')
    expect(window.localStorage.key(9)).toBe(null)
    expect(Object.keys(window.localStorage)).toEqual(['a', 'b', 'c'])
    expect(Object.prototype.toString.call(window.localStorage)).toBe('[object Storage]')
  })

  it('should be cleared after each test case', () => {
    expect(window.localStorage.length).toBe(0)
  })
})

describe('Tests for the `@mui/material` addons', () => {
  const { $setWindowInnerWidth_forThisTestCase } = provisionMockedMaterialUIKitForTests()

  it('should set `window.innerWidth` for `window.matchMedia(...)`', () => {
    $setWindowInnerWidth_forThisTestCase(500)

    expect(window.innerWidth).toBe(500)
    expect(window.matchMedia('(min-width: 640px)').matches).toBe(false)

    $setWindowInnerWidth_forThisTestCase(800)
    expect(window.matchMedia('(min-width: 640px)').matches).toBe(true)
  })
})
