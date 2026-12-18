import { provisionMockedWebSocketClientAndServerForTests } from '../index'
import { fakeResizeObserverFactory } from '../src/jest/ResizeObserver'
import { provisionFakeWebPageWindowObject } from './.helpers/utils'
/* eslint-env jest */

const waitFor = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

describe('Tests for the mocked WebSocket client & server', () => {
  const handle = provisionMockedWebSocketClientAndServerForTests((server) => {
    server.on('connection', (socket) => {
      socket.on('message', (data) => {
        socket.send(`echo: ${data}`)
      })
    })
  }, 'ws://localhost:8080')

  it('should connect the (fake) `window.WebSocket` client to the mock server', async () => {
    const onMessage = jest.fn()
    const socket = new window.WebSocket('ws://localhost:8080')

    socket.addEventListener('message', (event) => onMessage(event.data))

    await new Promise((resolve) => socket.addEventListener('open', resolve))

    socket.send('Hello!')
    await waitFor(10)

    expect(handle.webSocketServerMock.clients().length).toBe(1)
    expect(onMessage).toHaveBeenCalledWith('echo: Hello!')
  })

  it('should give every test case a fresh mock server', () => {
    expect(handle.webSocketServerMock.clients().length).toBe(0)
  })
})

describe('Tests for the ResizeObserver fake', () => {
  provisionFakeWebPageWindowObject(
    'ResizeObserver',
    fakeResizeObserverFactory()
  )

  it('should call back observers when the window is resized', async () => {
    const callback = jest.fn()
    const element = window.document.createElement('div')
    const observer = new window.ResizeObserver(callback)

    window.document.body.appendChild(element)
    observer.observe(element, { box: 'border-box' })

    window.dispatchEvent(new window.Event('resize'))
    await waitFor(10)

    expect(callback).toHaveBeenCalledWith(
      [expect.objectContaining({ target: element, borderBoxSize: expect.any(Array) })],
      observer
    )
  })
})
