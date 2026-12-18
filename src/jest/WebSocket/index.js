
/**
 * Creates a `mock-socket` server (for the given url) and returns it alongside
 * the fake `WebSocket` client constructor which connects to it.
 *
 * @param {String} url
 * @param {Boolean=} withServer
 *
 * @returns {[Server | null, typeof WebSocket]}
 */
export const fakeWebSocketFactory = (url, withServer = true) => {
  const { WebSocket, Server } = require('mock-socket')

  if (!withServer) {
    return [null, WebSocket]
  }

  return [new Server(url, { mock: false }), WebSocket]
}
