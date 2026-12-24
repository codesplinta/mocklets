import { EventEmitter } from 'events'
import { STATUS_CODES } from 'http'
import { createRequire } from 'module'
import * as path from 'path'
import { Readable } from 'stream'

/* @HINT: Fakes of Fastify's `request`, `reply`, hook `done` and logger, for testing route handlers, hooks and
   plugins without starting a server. Modelled on mocklets' ExpressJS fake (src/jest/__mocks__/express/http.js):
   a factory of `make_*` functions, event-emitter objects, stubs that run real logic, and a `__mocks` view of what
   was sent. Written so it can also go into mocklets as `src/jest/__mocks__/fastify/http.js`. */

/* @INFO: Usage:

     import { fastifyFakesFactory as _ } from '../test-support/__mocks__/fastify/http.js'

     const request = _.make_fastifyRequest({ method: 'POST', url: '/api/v1/posts', body: { content: 'hi' }, user: { id: 'u1' } })
     const reply = _.make_fastifyReply({ request })

     await createPostHandler(request, reply)

     expect(reply.getStatusCode()).toBe(201)
     expect(reply.getBodyAsJSON()).toMatchObject({ id: expect.any(String) })

   - Every method is a stub (Jest `jest.fn`, Vitest `vi.fn`, or a small recording stub elsewhere, e.g. `node:test`)
     that runs the real behaviour, so calls can be asserted on AND the result is right.
   - Accessor methods (`getStatusCode()`, `getBodyAsText()`, `getBodyAsJSON()`, `getHeader()`) are the API to assert
     through, rather than framework fields that may be renamed.
   - `request.server` / `reply.server` is a real Fastify instance when `fastify` is installed (created once, never
     listening), otherwise `null`. Create fakes before a filesystem mock (e.g. `mock-fs`) hides `node_modules`. */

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

/* @HINT: Resolved from the project root, so this works from ES modules and from CommonJS (Babel) alike */
const requireFromProject = createRequire(path.join(process.cwd(), 'package.json'))

let _app

/**
 * @returns {Object | null} one real (never listening) Fastify instance, or null when `fastify` isn't installed
 */
const getFastifyApp = () => {
  if (_app !== undefined) {
    return _app
  }

  try {
    const fastify = requireFromProject('fastify')
    _app = (fastify.default || fastify)({ logger: false })
  } catch (_) {
    _app = null
  }

  return _app
}

let requestCounter = 0

const lowerCaseKeys = (object = {}) => {
  return Object.keys(object).reduce((lowered, key) => {
    lowered[key.toLowerCase()] = object[key]
    return lowered
  }, {})
}

/**
 * `?a=1&b=2&b=3` -> `{ a: '1', b: ['2', '3'] }` (Fastify's default query parser keeps repeated keys as arrays)
 *
 * @param {URLSearchParams} searchParams
 *
 * @returns {Object}
 */
const queryFromSearchParams = (searchParams) => {
  const query = {}

  for (const [key, value] of searchParams) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      query[key] = [].concat(query[key], value)
    } else {
      query[key] = value
    }
  }

  return query
}

const isStream = (value) => value !== null && typeof value === 'object' && typeof value.pipe === 'function'

/**
 * Fastify's JSON error body: `{ statusCode, code?, error, message }`
 *
 * @param {Error} error
 * @param {Number} statusCode
 *
 * @returns {Object}
 */
const errorToPayload = (error, statusCode) => {
  return {
    statusCode,
    ...(error.code ? { code: error.code } : {}),
    error: STATUS_CODES[statusCode] || 'Error',
    message: error.message
  }
}

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace']

/**
 * A pino-shaped logger (what Fastify gives as `request.log` / `reply.log`) that keeps every entry.
 *
 * @param {Object} [bindings] - fields added to every entry (as `logger.child(bindings)` does)
 * @param {Array} [entries] - shared with child loggers
 *
 * @returns {Object}
 */
const makeLogger = (bindings = {}, entries = []) => {
  const logger = {
    level: 'info',
    __mocks: {
      get entries () {
        return entries
      }
    }
  }

  LOG_LEVELS.forEach((level) => {
    logger[level] = makeStub((objectOrMessage, ...rest) => {
      const isObject = objectOrMessage !== null && typeof objectOrMessage === 'object'
      const fields = isObject
        ? (objectOrMessage instanceof Error ? { err: objectOrMessage } : objectOrMessage)
        : {}
      const message = isObject ? rest[0] : objectOrMessage

      entries.push({ level, ...bindings, ...fields, msg: message })
    })
  })

  logger.child = makeStub((childBindings = {}) => makeLogger({ ...bindings, ...childBindings }, entries))
  logger.silent = makeStub(() => undefined)

  return logger
}

export const fastifyFakesFactory = {
  /**
   * A hook / plugin `done` callback (like ExpressJS's `next`): a stub; an error passed to it is handed to
   * `callback`.
   *
   * @param {Function} [callback]
   *
   * @returns {Function}
   */
  make_fastifyDone: (callback) => {
    return makeStub((error) => {
      if (error && typeof callback === 'function') {
        callback(error)
      }
    })
  },

  make_fastifyLogger: (bindings = {}) => makeLogger(bindings),

  /**
   * A Fastify `request` (v4 / v5 shape).
   *
   * @param {Object} [options]
   * @param {String} [options.method='GET']
   * @param {String} [options.url='/'] - path and query, e.g. '/api/v1/posts?limit=10'
   * @param {String} [options.routeUrl] - the route pattern, e.g. '/api/v1/posts/:id' (default: the path)
   * @param {Object} [options.params]
   * @param {Object} [options.query] - default: parsed from `url`
   * @param {*} [options.body]
   * @param {Object} [options.headers]
   * @param {String} [options.ip='127.0.0.1']
   * @param {String} [options.hostname='localhost']
   * @param {Number} [options.port=3000]
   * @param {'http' | 'https'} [options.protocol='http']
   * @param {String} [options.id] - default: 'req-1', 'req-2', ...
   * @param {Object} [options.routeConfig] - route `config`
   * @param {Object} [options.user] - e.g. what @fastify/jwt puts on `request.user`
   * @param {Object} [options.decorators] - anything `fastify.decorateRequest(...)` adds
   * @param {Object} [options.server] - default: the shared Fastify instance (or null)
   * @param {Object} [options.log] - default: a new fake logger
   *
   * @returns {Object}
   */
  make_fastifyRequest: ({
    method = 'GET',
    url = '/',
    routeUrl = undefined,
    params = {},
    query = undefined,
    body = undefined,
    headers = {},
    ip = '127.0.0.1',
    hostname = 'localhost',
    port = 3000,
    protocol = 'http',
    id = undefined,
    routeConfig = {},
    user = undefined,
    decorators = {},
    server = undefined,
    log = undefined
  } = {}) => {
    const upperMethod = String(method).toUpperCase()
    const parsedUrl = new URL(url, `${protocol}://${hostname}:${port}`)
    const hasBody = body !== undefined && !['GET', 'HEAD'].includes(upperMethod)

    const _headers = {
      host: `${hostname}:${port}`,
      'user-agent': 'lightMyRequest',
      accept: 'application/json',
      ...(hasBody
        ? {
            'content-type': Buffer.isBuffer(body) || typeof body === 'string'
              ? 'text/plain; charset=utf-8'
              : 'application/json; charset=utf-8'
          }
        : {}),
      ...lowerCaseKeys(headers)
    }

    /* @HINT: `request.raw` / `request.socket`: event emitters, like Node's IncomingMessage and its Socket */
    const socket = Object.assign(new EventEmitter(), {
      remoteAddress: ip,
      remotePort: 52000,
      localAddress: ip,
      localPort: port,
      encrypted: protocol === 'https',
      destroyed: false,
      destroy: makeStub(function () {
        this.destroyed = true
        this.emit('close')
      })
    })

    const raw = Object.assign(new EventEmitter(), {
      method: upperMethod,
      url: `${parsedUrl.pathname}${parsedUrl.search}`,
      headers: _headers,
      httpVersion: '1.1',
      httpVersionMajor: 1,
      httpVersionMinor: 1,
      socket,
      connection: socket,
      aborted: false,
      complete: true
    })

    requestCounter += 1

    const request = Object.create(EventEmitter.prototype)
    EventEmitter.call(request)

    Object.assign(request, {
      id: id || `req-${requestCounter}`,
      params: { ...params },
      query: query !== undefined ? { ...query } : queryFromSearchParams(parsedUrl.searchParams),
      body,
      headers: _headers,
      raw,
      socket,
      method: upperMethod,
      url: `${parsedUrl.pathname}${parsedUrl.search}`,
      originalUrl: `${parsedUrl.pathname}${parsedUrl.search}`,
      protocol,
      hostname,
      host: `${hostname}:${port}`,
      port,
      ip,
      ips: [ip],
      is404: false,
      validationError: undefined,
      routeOptions: {
        method: upperMethod,
        url: routeUrl || parsedUrl.pathname,
        config: { ...routeConfig },
        bodyLimit: 1048576,
        attachValidation: false,
        logLevel: 'info',
        exposeHeadRoute: true,
        prefixTrailingSlash: 'both'
      },
      server: server !== undefined ? server : getFastifyApp(),
      log: log || makeLogger({ reqId: id || `req-${requestCounter}` })
    })

    if (user !== undefined) {
      request.user = user
    }

    /* @HINT: Fastify request methods (validation helpers are stubs that accept everything unless replaced) */
    request.getValidationFunction = makeStub(() => () => true)
    request.compileValidationSchema = makeStub(() => () => true)
    request.validateInput = makeStub(() => true)

    /* @HINT: Not a Fastify method: an accessor for tests and for code that reads headers case-insensitively */
    request.getHeader = makeStub((name) => _headers[String(name).toLowerCase()])

    Object.assign(request, decorators)

    return request
  },

  /**
   * A Fastify `reply` (v4 / v5 shape) that records what is sent.
   *
   * @param {Object} [options]
   * @param {Object} [options.request] - the request this reply answers (default: a new fake request)
   * @param {Object} [options.headers] - headers already set (e.g. by an earlier hook)
   * @param {Object} [options.decorators] - anything `fastify.decorateReply(...)` adds
   * @param {Object} [options.server]
   * @param {Object} [options.log] - default: the request's logger
   *
   * @returns {Object}
   */
  make_fastifyReply: ({
    request = undefined,
    headers = {},
    decorators = {},
    server = undefined,
    log = undefined
  } = {}) => {
    const _request = request || fastifyFakesFactory.make_fastifyRequest()
    const _headers = lowerCaseKeys(headers)
    const _body = []
    const startedAt = process.hrtime.bigint()

    let _statusCode = 200
    let _sent = false
    let _hijacked = false
    let _serializer = null
    let _payload

    /* @HINT: `reply.raw`: like Node's ServerResponse; whatever is written to it is kept */
    const raw = Object.assign(new EventEmitter(), {
      statusCode: 200,
      statusMessage: 'OK',
      headersSent: false,
      writableEnded: false,
      finished: false
    })

    raw.setHeader = makeStub((name, value) => {
      _headers[String(name).toLowerCase()] = value
      return raw
    })
    raw.getHeader = makeStub((name) => _headers[String(name).toLowerCase()])
    raw.getHeaders = makeStub(() => ({ ..._headers }))
    raw.removeHeader = makeStub((name) => {
      delete _headers[String(name).toLowerCase()]
    })
    raw.writeHead = makeStub((statusCode, statusMessageOrHeaders, maybeHeaders) => {
      const extraHeaders = typeof statusMessageOrHeaders === 'object' ? statusMessageOrHeaders : maybeHeaders
      raw.statusCode = statusCode
      raw.statusMessage = typeof statusMessageOrHeaders === 'string' ? statusMessageOrHeaders : (STATUS_CODES[statusCode] || '')
      Object.assign(_headers, lowerCaseKeys(extraHeaders || {}))
      raw.headersSent = true
      return raw
    })
    raw.write = makeStub((chunk, encoding) => {
      if (raw.writableEnded) {
        return false
      }

      raw.headersSent = true

      if (chunk !== undefined && chunk !== null) {
        _body.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof encoding === 'string' ? encoding : 'utf8'))
      }

      return true
    })
    raw.end = makeStub((chunk, encoding, callback) => {
      if (typeof chunk === 'function') {
        callback = chunk
        chunk = undefined
      }

      if (!raw.writableEnded) {
        if (chunk !== undefined && chunk !== null) {
          raw.write(chunk, encoding)
        }

        raw.headersSent = true
        raw.writableEnded = true
        raw.finished = true
        raw.emit('finish')
        raw.emit('close')
      }

      if (typeof callback === 'function') {
        callback()
      }

      return raw
    })

    const reply = Object.create(EventEmitter.prototype)
    EventEmitter.call(reply)

    Object.assign(reply, {
      raw,
      request: _request,
      server: server !== undefined ? server : _request.server,
      log: log || _request.log,
      context: { config: _request.routeOptions.config },
      routeOptions: _request.routeOptions
    })

    Object.defineProperty(reply, 'statusCode', {
      get () {
        return _statusCode
      },
      set (value) {
        reply.code(value)
      },
      enumerable: true
    })

    Object.defineProperty(reply, 'sent', {
      get () {
        return _sent || _hijacked
      },
      enumerable: true
    })

    Object.defineProperty(reply, 'elapsedTime', {
      get () {
        return Number(process.hrtime.bigint() - startedAt) / 1e6
      },
      enumerable: true
    })

    /* @HINT: Everything that was sent, for assertions (as in mocklets' ExpressJS fake) */
    reply.__mocks = {
      get body () {
        return Buffer.concat(_body).toString('utf8')
      },
      get payload () {
        return _payload
      },
      get headers () {
        return { ..._headers }
      },
      get statusCode () {
        return _statusCode
      },
      get sent () {
        return reply.sent
      },
      get hijacked () {
        return _hijacked
      }
    }

    reply.code = makeStub((statusCode) => {
      const code = Number(statusCode)

      if (!Number.isInteger(code) || code < 100 || code > 599) {
        const error = new Error(`Called reply with an invalid status code: ${statusCode}`)
        error.code = 'FST_ERR_BAD_STATUS_CODE'
        throw error
      }

      _statusCode = code
      return reply
    })
    reply.status = makeStub((statusCode) => reply.code(statusCode))

    reply.header = makeStub((name, value) => {
      const key = String(name).toLowerCase()

      if (key === 'set-cookie' && _headers[key] !== undefined) {
        _headers[key] = [].concat(_headers[key], value)
      } else {
        _headers[key] = value
      }

      return reply
    })
    reply.headers = makeStub((values = {}) => {
      Object.keys(values).forEach((name) => reply.header(name, values[name]))
      return reply
    })
    reply.getHeader = makeStub((name) => _headers[String(name).toLowerCase()])
    reply.getHeaders = makeStub(() => ({ ..._headers }))
    reply.hasHeader = makeStub((name) => Object.prototype.hasOwnProperty.call(_headers, String(name).toLowerCase()))
    reply.removeHeader = makeStub((name) => {
      delete _headers[String(name).toLowerCase()]
      return reply
    })
    reply.type = makeStub((contentType) => reply.header('content-type', contentType))

    reply.serializer = makeStub((serializerFunction) => {
      _serializer = serializerFunction
      return reply
    })
    reply.serialize = makeStub((payload) => (_serializer ? _serializer(payload) : JSON.stringify(payload)))

    /* @HINT: The real send rules: Errors become Fastify's JSON error body, objects are serialized as JSON, strings
       are text, Buffers are bytes, streams are read to the end. A second send is ignored (and logged), as in
       Fastify. */
    reply.send = makeStub((payload) => {
      if (_sent) {
        reply.log.warn({ err: new Error('Reply was already sent') }, 'Reply already sent')
        return reply
      }

      _payload = payload

      if (payload instanceof Error) {
        const statusCode = payload.statusCode || payload.status || (_statusCode >= 400 ? _statusCode : 500)
        reply.code(statusCode).type('application/json; charset=utf-8').send(errorToPayload(payload, statusCode))
        /* @HINT: `__mocks.payload` keeps the Error that was sent, not the body made from it */
        _payload = payload
        return reply
      }

      if (isStream(payload)) {
        if (!reply.hasHeader('content-type')) {
          reply.type('application/octet-stream')
        }

        _sent = true
        raw.writeHead(_statusCode)
        payload.on('data', (chunk) => raw.write(chunk))
        payload.on('end', () => raw.end())
        payload.on('error', (error) => {
          reply.log.error({ err: error }, 'stream error')
          raw.end()
        })
        return reply
      }

      let body

      if (payload === undefined || payload === null) {
        body = payload === null ? 'null' : ''
        if (payload === null && !reply.hasHeader('content-type')) {
          reply.type('application/json; charset=utf-8')
        }
      } else if (Buffer.isBuffer(payload)) {
        body = payload
        if (!reply.hasHeader('content-type')) {
          reply.type('application/octet-stream')
        }
      } else if (typeof payload === 'string') {
        body = payload
        if (!reply.hasHeader('content-type')) {
          reply.type('text/plain; charset=utf-8')
        }
      } else {
        body = reply.serialize(payload)
        if (!reply.hasHeader('content-type')) {
          reply.type('application/json; charset=utf-8')
        }
      }

      if (!reply.hasHeader('content-length')) {
        reply.header('content-length', String(Buffer.byteLength(body)))
      }

      _sent = true
      raw.writeHead(_statusCode)
      raw.end(_request.method === 'HEAD' ? undefined : body)
      reply.emit('sent', payload)

      return reply
    })

    /* @HINT: Fastify v5: `redirect(url, code = 302)`; Fastify v4: `redirect([code,] url)` */
    reply.redirect = makeStub((first, second) => {
      const [url, code] = typeof first === 'number' ? [second, first] : [first, second || 302]
      return reply.code(code).header('location', url).send()
    })

    reply.callNotFound = makeStub(() => {
      return reply.code(404).send({
        message: `Route ${_request.method}:${_request.url} not found`,
        error: 'Not Found',
        statusCode: 404
      })
    })

    reply.hijack = makeStub(() => {
      _hijacked = true
      return reply
    })

    reply.getResponseTime = makeStub(() => reply.elapsedTime)

    /* @HINT: Accessors for assertions (not Fastify methods) */
    reply.getStatusCode = makeStub(() => _statusCode)
    reply.getBodyAsText = makeStub(() => reply.__mocks.body)
    reply.getBodyAsJSON = makeStub(() => {
      const text = reply.__mocks.body
      return text === '' ? undefined : JSON.parse(text)
    })

    Object.assign(reply, decorators)

    return reply
  }
}

/* @HINT: A readable stream from a string / Buffer, e.g. to test `reply.send(stream)` */
export const makeReadableStream = (content) => {
  const buffer = Buffer.isBuffer(content)
    ? content
    : Buffer.from(typeof content === 'string' ? content : String(content))

  return Readable.from([buffer])
}
