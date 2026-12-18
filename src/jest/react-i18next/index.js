// export const fakeReacti18NextPackageFactory = (translationObjectMap = {
//   common: { }
// }) => {
//   /* @SEE: https://react.i18next.com/misc/testing */
//   const $translationObjectMap = translationObjectMap || {}

//   /* @HINT: Like `i18next`, a missing translation falls back to the translation key */
//   const translate = (translationKey, options = {}) => {
//     const { ns = 'common' } = options || {}
//     const translations = $translationObjectMap[ns] || {}

//     return Object.prototype.hasOwnProperty.call(translations, translationKey)
//       ? translations[translationKey]
//       : translationKey
//   }

//   return () => ({
//     __esModule: true,
//     withTranslation: () => Component => {
//       Component.defaultProps = { ...Component.defaultProps, t: jest.fn(translate) }
//       return Component
//     },
//     useTranslation: () => ({
//       t: jest.fn(translate),
//       i18n: {
//         language: 'en',
//         changeLanguage: jest.fn(() => Promise.resolve(translate))
//       }
//     }),
//     Trans: ({ children }) => children
//   })
// }

/**
 * A fake of the `react-i18next` package for Jest tests.
 *
 * @INFO: Why a fake (not a mock)?
 *
 * A mock (e.g. `t: jest.fn(key => key)`) only returns the key, so tests can't
 * catch a wrong namespace, a missing interpolation value or a wrong plural.
 * This fake runs a small but real translation engine over an in-memory
 * dictionary, while every public function is still a Jest stub so calls can
 * be asserted on (e.g. `expect(i18n.changeLanguage).toHaveBeenCalledWith('fr')`).
 *
 * @INFO: Supported `react-i18next` / `i18next` behaviour
 *
 * - `useTranslation(ns?, { keyPrefix? })` -> `{ t, i18n, ready }` (also iterable: `const [t, i18n] = ...`)
 * - `t(key, options?)` with:
 *     - nested keys: `t('form.errors.required')`
 *     - namespace prefix in the key: `t('auth:login.title')`
 *     - `options.ns` (a string or an array searched in order)
 *     - interpolation: `t('hello', { name: 'Ada' })` for "Hello, {{name}}!"
 *     - plurals: `t('item', { count: 2 })` looks up `item_one` / `item_other` (plus `item_zero` when count is 0)
 *     - `options.defaultValue` when the key is missing
 *     - `options.returnObjects` to get nested objects/arrays back
 *     - an array of keys (the first key found wins): `t(['error.404', 'error.unknown'])`
 * - Missing translations fall back to the key (like `i18next` does)
 * - `i18n.changeLanguage(lng)` resolves with `t`, updates `i18n.language` & fires "languageChanged"
 * - `i18n.exists(key, options?)`, `i18n.on/off(event, cb)`, `i18n.getFixedT(lng, ns)`
 * - `<Trans i18nKey="..." values={{...}} />` and `<Trans>children</Trans>`
 * - `withTranslation(ns?)(Component)` HOC, `I18nextProvider`, `initReactI18next`
 *
 * @NOTE: Usage (in a test file)
 *
 *   jest.mock('react-i18next', () => fakeReacti18NextPackageFactory({
 *     en: {
 *       common: { greeting: 'Hello, {{name}}!', item_one: '{{count}} item', item_other: '{{count}} items' },
 *       auth: { login: { title: 'Sign in' } }
 *     },
 *     fr: {
 *       common: { greeting: 'Bonjour, {{name}} !' }
 *     }
 *   }))
 *
 *   // In a component: const { t } = useTranslation()  ->  t('greeting', { name: 'Ada' }) === 'Hello, Ada!'
 *
 * @NOTE: `jest.mock(...)` factories can only use variables whose names start
 * with `mock`, hence the `require(...)` inside the factory above.
 */

const DEFAULT_NAMESPACE = 'common'
const DEFAULT_LANGUAGE = 'en'
const NAMESPACE_SEPARATOR = ':'
const KEY_SEPARATOR = '.'
const LANGUAGE_TAG_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/

const isPlainObject = (value) => {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Accepts both resource shapes and returns `{ [language]: { [namespace]: translations } }`:
 *
 * - `{ en: { common: { greeting: 'Hello' } } }` (language -> namespace -> translations), or
 * - `{ common: { greeting: 'Hello' } }` (namespace -> translations, used for `language`)
 *
 * @param {Object} resources
 * @param {String} language
 *
 * @returns {Object}
 */
export const normalizeResources = (resources, language) => {
  const $resources = isPlainObject(resources) ? resources : {}
  const keys = Object.keys($resources)

  const isKeyedByLanguage = keys.length > 0 && keys.every((key) => {
    return LANGUAGE_TAG_PATTERN.test(key) &&
      isPlainObject($resources[key]) &&
        Object.keys($resources[key]).every((namespace) => isPlainObject($resources[key][namespace]))
  })

  /* @HINT: Deep copy, so `addResourceBundle(...)` never changes the caller's object */
  const copy = JSON.parse(JSON.stringify($resources))

  return isKeyedByLanguage
    ? copy
    : { [language]: Object.keys(copy).length > 0 ? copy : { [DEFAULT_NAMESPACE]: {} } }
}

/**
  * Reads a nested value from an object using a dot-separated path.
  *
  * @param {Object} object
  * @param {String} path - e.g. "form.errors.required"
  *
  * @returns {*} the value found, or `undefined`
  */
const getByPath = (object, path) => {
  /* @HINT: A flat key that itself contains dots (e.g. { "a.b": "..." }) wins over nesting, like in `i18next` */
  if (object && Object.prototype.hasOwnProperty.call(object, path)) {
    return object[path]
  }

  return String(path).split(KEY_SEPARATOR).reduce((value, segment) => {
    return value !== null && typeof value === 'object' && segment in value
      ? value[segment]
      : undefined
  }, object)
}

/**
  * Replaces `{{placeholder}}` (and `{{- placeholder}}`, the "unescaped" form) with values.
  *
  * @param {String} text
  * @param {Object} values
  *
  * @returns {String}
  */
const interpolate = (text, values = {}) => {
  return text.replace(/\{\{-?\s*([\w.]+)\s*\}\}/g, (placeholder, name) => {
    const value = getByPath(values, name)

    /* @HINT: A missing value leaves the placeholder as is, which makes the problem visible in tests */
    return value === undefined || value === null ? placeholder : String(value)
  })
}

/**
  * The (tiny) translation engine shared by `useTranslation()`, `withTranslation()` & `<Trans>`.
  *
  * @param {Object.<String, Object.<String, Object>>} resources - `{ [language]: { [namespace]: translations } }`
  * @param {String} initialLanguage
  *
  * @returns {Object} the fake `i18n` instance
  */
const createFakeI18nInstance = (resources, initialLanguage) => {
  const listeners = {}

  /**
    * Finds the raw translation for a single key.
    *
    * @returns {*} the translation (string, object or array), or `undefined`
    */
  const lookup = (language, namespaces, key) => {
    let $namespaces = namespaces
    let $key = key

    /* @HINT: "auth:login.title" means key "login.title" in namespace "auth" */
    if ($key.includes(NAMESPACE_SEPARATOR)) {
      const [namespace, ...rest] = $key.split(NAMESPACE_SEPARATOR)
      $namespaces = [namespace]
      $key = rest.join(NAMESPACE_SEPARATOR)
    }

    /* @HINT: Search the current language first, then fall back to the default language */
    const languages = Array.from(new Set([language, DEFAULT_LANGUAGE]))

    for (const lng of languages) {
      for (const namespace of $namespaces) {
        const value = getByPath((resources[lng] || {})[namespace], $key)

        if (value !== undefined) {
          return value
        }
      }
    }

    return undefined
  }

  /**
    * Picks the plural form of a key (`key_zero`, `key_one`, `key_other`) based on `count`.
    *
    * @SMELL: Real `i18next` uses `Intl.PluralRules` (with forms like `_few`/`_many` for some languages);
    * this fake uses `Intl.PluralRules` too when available, with an English-like fallback.
    */
  const getPluralKeys = (language, key, count) => {
    let category = count === 1 ? 'one' : 'other'

    try {
      category = new Intl.PluralRules(language).select(count)
    } catch (_) {}

    return count === 0
      ? [`${key}_zero`, `${key}_${category}`, `${key}_other`, key]
      : [`${key}_${category}`, `${key}_other`, key]
  }

  const translate = (language, defaultNamespaces, keyPrefix, keys, options = {}) => {
    const $options = typeof options === 'string'
      ? { defaultValue: options } /* @HINT: `t('key', 'Default value')` shorthand */
      : (options || {})

    const namespaces = [].concat($options.ns || defaultNamespaces)
    const candidateKeys = [].concat(keys)

    for (const candidateKey of candidateKeys) {
      const prefixedKey = keyPrefix ? `${keyPrefix}${KEY_SEPARATOR}${candidateKey}` : String(candidateKey)

      const keysToTry = typeof $options.count === 'number'
        ? getPluralKeys(language, prefixedKey, $options.count)
        : [prefixedKey]

      for (const keyToTry of keysToTry) {
        const value = lookup(language, namespaces, keyToTry)

        if (value === undefined) {
          continue
        }

        if (typeof value === 'string') {
          return interpolate(value, $options)
        }

        /* @HINT: Objects/arrays are only returned when asked for; `i18next` warns and returns a message otherwise */
        return $options.returnObjects
          ? value
          : `key '${prefixedKey} (${language})' returned an object instead of string.`
      }
    }

    /* @HINT: Missing translations fall back to `defaultValue`, else to the (last) key, like `i18next` */
    if (typeof $options.defaultValue === 'string') {
      return interpolate($options.defaultValue, $options)
    }

    return String(candidateKeys[candidateKeys.length - 1])
  }

  const emit = (event, ...args) => {
    (listeners[event] || []).slice(0).forEach((listener) => listener(...args))
  }

  const i18n = {
    language: initialLanguage,
    get languages () {
      return Array.from(new Set([i18n.language, DEFAULT_LANGUAGE]))
    },
    resolvedLanguage: initialLanguage,
    isInitialized: true,
    options: {
      defaultNS: DEFAULT_NAMESPACE,
      fallbackLng: DEFAULT_LANGUAGE,
      resources
    },

    t: jest.fn((keys, options) => translate(i18n.language, [DEFAULT_NAMESPACE], '', keys, options)),

    /* @HINT: Resolves with a `t` function bound to the new language, like `i18next` */
    changeLanguage: jest.fn((language, callback) => {
      if (typeof language === 'string' && language !== i18n.language) {
        i18n.language = language
        i18n.resolvedLanguage = language
        emit('languageChanged', language)
      }

      const fixedT = i18n.getFixedT(i18n.language)

      if (typeof callback === 'function') {
        callback(null, fixedT)
      }

      return Promise.resolve(fixedT)
    }),

    getFixedT: jest.fn((language, namespace, keyPrefix) => {
      return (keys, options) => translate(
        language || i18n.language,
        [].concat(namespace || DEFAULT_NAMESPACE),
        keyPrefix || '',
        keys,
        options
      )
    }),

    exists: jest.fn((key, options = {}) => {
      return lookup(i18n.language, [].concat(options.ns || DEFAULT_NAMESPACE), key) !== undefined
    }),

    hasLoadedNamespace: jest.fn(() => true),
    loadNamespaces: jest.fn(() => Promise.resolve()),
    loadLanguages: jest.fn(() => Promise.resolve()),

    /* @HINT: Lets tests add translations on the fly (same signature as `i18next`) */
    addResourceBundle: jest.fn((language, namespace, bundle, deep, overwrite) => {
      resources[language] = resources[language] || {}
      resources[language][namespace] = overwrite || !resources[language][namespace]
        ? { ...(resources[language][namespace] || {}), ...bundle }
        : { ...bundle, ...resources[language][namespace] }
      return i18n
    }),

    on: jest.fn((event, listener) => {
      listeners[event] = listeners[event] || []
      listeners[event].push(listener)
      return i18n
    }),

    off: jest.fn((event, listener) => {
      listeners[event] = (listeners[event] || []).filter((entry) => entry !== listener)
      return i18n
    }),

    use: jest.fn(() => i18n),
    init: jest.fn((options, callback) => {
      if (typeof callback === 'function') {
        callback(null, i18n.t)
      }
      return Promise.resolve(i18n.t)
    }),

    /* @CHECK: Exposed for this fake only, so `t` functions built outside the instance share the engine */
    __translate: translate
  }

  return i18n
}

/**
  * Creates the fake `react-i18next` module (pass the result to `jest.mock(...)`).
  *
  * @param {Object.<String, Object.<String, Object>>=} resources - `{ [language]: { [namespace]: translations } }`
  * @param {{ language?: String }=} options
  *
  * @returns {Object} the fake module exports
  */
const fakeReacti18NextPackageFactory = (
  resources = { [DEFAULT_LANGUAGE]: { [DEFAULT_NAMESPACE]: {} } },
  { language = DEFAULT_LANGUAGE } = {}
) => {
  /* @HINT: Required lazily so this file can be loaded inside a `jest.mock(...)` factory */
  const React = jest.requireActual('react') // require('react')

  /* @HINT: Copy the resources so `addResourceBundle(...)` in one test file never leaks into another */
  const i18n = createFakeI18nInstance(JSON.parse(JSON.stringify(resources || {})), language)

  const requireReact = (apiName) => {
    if (React === null) {
      throw new Error(`The fake "${apiName}" from "react-i18next" requires the "react" package`)
    }
  }

  /**
    * Tells whether React is currently rendering a component (i.e. hooks can be called).
    *
    * @SMELL: Reads React internals (React v16-v18 & v19 names) to avoid "Invalid hook call"
    * warnings when the fake `useTranslation()` is called outside a component in a test.
    */
  const isRenderingAComponent = () => {
    const internalsV18 = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
    if (internalsV18 && internalsV18.ReactCurrentDispatcher) {
      return Boolean(internalsV18.ReactCurrentDispatcher.current)
    }

    const internalsV19 = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE
    if (internalsV19 && 'H' in internalsV19) {
      return Boolean(internalsV19.H)
    }

    /* @HINT: Unknown React version; assume we're rendering */
    return true
  }

  /**
    * Builds the `t` function returned by `useTranslation()` / passed by `withTranslation()`.
    */
  const makeT = (namespaces, keyPrefix) => {
    const $namespaces = [].concat(namespaces || DEFAULT_NAMESPACE)

    return jest.fn((keys, options) => {
      return i18n.__translate(i18n.language, $namespaces, keyPrefix || '', keys, options)
    })
  }

  /**
    * Fake `useTranslation(ns?, options?)`
    *
    * @NOTE: Re-renders on `i18n.changeLanguage(...)` (like the real hook) when used inside a React component
    */
  const useTranslation = jest.fn((namespaces, options = {}) => {
    let forceRender = () => undefined

    /* @HINT: Hooks only work while rendering; calling the fake outside a component still returns `t` */
    if (isRenderingAComponent()) {
      try {
        const [, setLanguage] = React.useState(i18n.language)
        forceRender = setLanguage
      } catch {
        /* @HINT: Outside a render, React may keep a "context-only" dispatcher that throws on hooks */
      }

      React.useEffect(() => {
        i18n.on('languageChanged', forceRender)
        return () => {
          i18n.off('languageChanged', forceRender)
        }
      }, [])
    }

    const t = makeT(namespaces, options && options.keyPrefix)
    const result = [t, i18n, true]

    /* @INFO: The real hook returns an array that also has named `t`, `i18n` & `ready` properties */
    result.t = t
    result.i18n = i18n
    result.ready = true

    return result
  })

  /**
    * Fake `withTranslation(ns?)(Component)`
    */
  const withTranslation = jest.fn((namespaces) => (Component) => {
    requireReact('withTranlation()')
    const WithTranslation = React.forwardRef((props, ref) => {
      const { t } = useTranslation(namespaces)

      return React.createElement(Component, {
        ...props,
        t,
        i18n,
        tReady: true,
        ref
      })
    })

    WithTranslation.displayName = `withI18nextTranslation(${Component.displayName || Component.name || 'Component'})`

    return WithTranslation
  })

  /**
    * Fake `<Trans />`
    *
    * @SMELL: The real `<Trans>` can map `<0>...</0>` tags in a translation onto child elements;
    * this fake renders the translated (interpolated) text, or the children when there's no `i18nKey`.
    */
  const Trans = jest.fn(({ i18nKey, ns, values = {}, count, defaults, children, t: customT }) => {
    requireReact('<Trans/>')
    if (!i18nKey) {
      return React.createElement(React.Fragment, null, children)
    }

    const t = customT || makeT(ns)
    const text = t(i18nKey, {
      ...values,
      ...(typeof count === 'number' ? { count } : {}),
      ...(typeof defaults === 'string' ? { defaultValue: defaults } : {})
    })

    return React.createElement(React.Fragment, null, text)
  })

  const I18nextProvider = jest.fn(({ children }) => {
    requireReact('<I18nextProvider />')
    return React.createElement(React.Fragment, null, children)
  })

  const Translation = jest.fn(({ children, ns }) => {
    const { t } = useTranslation(ns)
    return children(t, { i18n, lng: i18n.language })
  })

  return {
    __esModule: true,
    useTranslation,
    withTranslation,
    Trans,
    Translation,
    I18nextProvider,
    initReactI18next: { type: '3rdParty', init: jest.fn() },
    setI18n: jest.fn(),
    getI18n: jest.fn(() => i18n),
    /* @OTE: Not a real `react-i18next` export; it gives tests direct access to the fake instance */
    __i18n: i18n
  }
}

export {
  fakeReacti18NextPackageFactory,
  /* @HINT: Exported for unit-testing the engine without React */
  createFakeI18nInstance,
  interpolate,
  getByPath
}
