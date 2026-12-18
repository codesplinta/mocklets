export const fakeStorageInstanceFactory = () => (function () {
  let __keys = []
  let __map = {}

  const storageMethods = {
    setItem (key, value) {
      if (arguments.length < 2) {
        throw new TypeError(
          `Failed to execute 'setItem' on 'Storage': 2 arguments required, but only ${arguments.length} present.`
        )
      }

      /* @HINT: Like the real `Storage`, keys & values are always converted to strings */
      const $key = String(key)

      if (!Object.prototype.hasOwnProperty.call(__map, $key)) {
        __keys.push($key)
      }

      __map[$key] = String(value)
    },
    removeItem (key) {
      const $key = String(key)
      const index = __keys.indexOf($key)
      if (index === -1) {
        return
      }
      __keys.splice(index, 1)
      delete __map[$key]
    },
    key (keyIndex) {
      if (arguments.length === 0) {
        throw new TypeError("Failed to execute 'key' on 'Storage': 1 argument required, but only 0 present.")
      }
      const $keyIndex = Number(keyIndex)
      return Number.isInteger($keyIndex) && $keyIndex >= 0 && $keyIndex < __keys.length
        ? __keys[$keyIndex]
        : null
    },
    clear () {
      __keys = []
      __map = {}
    },
    getItem (key) {
      const $key = String(key)
      /* @HINT: Empty strings are valid stored values, so we can't use `||` here */
      return Object.prototype.hasOwnProperty.call(__map, $key)
        ? __map[$key]
        : null
    }
  }

  const storageFake = new Proxy(
    storageMethods,
    {
      get: (target, property) => {
        if (property === 'length') {
          return __keys.length
        }

        if (property === Symbol.toStringTag) {
          return 'Storage'
        }

        if (property === 'constructor') {
          return 'function Storage() { [native code] }'
        }

        return target[property]
      },
      set: (target, property) => {
        if (property === 'length' || property in target) {
          throw new TypeError(`Cannot assign to read only property '${String(property)}' of object '[object Storage]'`)
        }

        /* @HINT: Like the real `Storage`, `storage.foo = 'bar'` is not supported here; use `setItem(...)` */
        return true
      },
      has: (target, property) => {
        return property === 'length' || property in target
      },
      ownKeys: () => {
        return __keys.slice(0)
      },
      /* eslint-disable-next-line no-unused-vars */
      getOwnPropertyDescriptor: (target, property) => {
        if (Object.prototype.hasOwnProperty.call(__map, property)) {
          return {
            value: __map[property],
            writable: true,
            enumerable: true,
            configurable: true
          }
        }
        return undefined
      }
    }
  )

  return storageFake
}())
