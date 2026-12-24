/// <reference types="./msw-custom" />
/// <reference types="./express-http-custom" />
/// <reference types="./next-router-custom" />
/// <reference types="./next-api-custom" />
/// <reference types="./next-auth-custom" />
/// <reference types="./react-hook-form-custom" />

// Type definitions for mocklets v0.2.1
// Project: https://github.com/codesplinta/mocklets

import { VirtualConsole } from 'jsdom';
//import { SetupServerApi } from 'msw/lib/node';

declare global {
  interface Window {
    _virtualConsole: VirtualConsole;
  }

  interface File extends Blob {
    readonly lastModified: number;
    readonly name: string;
  }
  
  interface FileList {
    readonly length: number;
    item(index: number): File | null;
    [index: number]: File;
  }
}

type JSObject = { [key: string]: unknown };

type JSONObject<D = JSObject> = object | Record<keyof D, string | boolean | number | null | undefined>;

// support TS under 3.5
type _Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;

/**
 * Represents the result of a single call to a mock function with a return value.
 */
 interface MockResultReturn<T> {
  type: "return";
  value: T;
}
/**
* Represents the result of a single incomplete call to a mock function.
*/
interface MockResultIncomplete {
  type: "incomplete";
  value: undefined;
}
/**
* Represents the result of a single call to a mock function with a thrown error.
*/
interface MockResultThrow {
  type: "throw";
  value: any;
}

type MockResult<T> = MockResultReturn<T> | MockResultThrow | MockResultIncomplete;

interface MockContext<T, Y extends any[], C = any> {
  /**
   * List of the call arguments of all calls that have been made to the mock.
   */
  calls: Y[];
  /**
   * List of the call contexts of all calls that have been made to the mock.
   */
  contexts: C[];
  /**
   * List of all the object instances that have been instantiated from the mock.
   */
  instances: T[];
  /**
   * List of the call order indexes of the mock. Jest is indexing the order of
   * invocations of all mocks in a test file. The index is starting with `1`.
   */
  invocationCallOrder: number[];
  /**
   * List of the call arguments of the last call that was made to the mock.
   * If the function was not called, it will return `undefined`.
   */
  lastCall?: Y;
  /**
   * List of the results of all calls that have been made to the mock.
   */
  results: Array<MockResult<T>>;
}

type RejectedValue<T> = T extends PromiseLike<any> ? any : never;
type ResolvedValue<T> = T extends PromiseLike<infer U> ? U | T : never;

interface MockInstance<T, Y extends any[], C = any> {
  /** Returns the mock name string set by calling `mockFn.mockName(value)`. */
  getMockName(): string;
  /** Provides access to the mock's metadata */
  mock: MockContext<T, Y, C>;
  /**
   * Resets all information stored in the mockFn.mock.calls and mockFn.mock.instances arrays.
   *
   * Often this is useful when you want to clean up a mock's usage data between two assertions.
   *
   * Beware that `mockClear` will replace `mockFn.mock`, not just `mockFn.mock.calls` and `mockFn.mock.instances`.
   * You should therefore avoid assigning mockFn.mock to other variables, temporary or not, to make sure you
   * don't access stale data.
   */
  mockClear(): this;
  /**
   * Resets all information stored in the mock, including any initial implementation and mock name given.
   *
   * This is useful when you want to completely restore a mock back to its initial state.
   *
   * Beware that `mockReset` will replace `mockFn.mock`, not just `mockFn.mock.calls` and `mockFn.mock.instances`.
   * You should therefore avoid assigning mockFn.mock to other variables, temporary or not, to make sure you
   * don't access stale data.
   */
  mockReset(): this;
  /**
   * Does everything that `mockFn.mockReset()` does, and also restores the original (non-mocked) implementation.
   *
   * This is useful when you want to mock functions in certain test cases and restore the original implementation in others.
   *
   * Beware that `mockFn.mockRestore` only works when mock was created with `jest.spyOn`. Thus you have to take care of restoration
   * yourself when manually assigning `jest.fn()`.
   *
   * The [`restoreMocks`](https://jestjs.io/docs/en/configuration.html#restoremocks-boolean) configuration option is available
   * to restore mocks automatically between tests.
   */
  mockRestore(): void;
  /**
   * Returns the function that was set as the implementation of the mock (using mockImplementation).
   */
  getMockImplementation(): ((...args: Y) => T) | undefined;
  /**
   * Accepts a function that should be used as the implementation of the mock. The mock itself will still record
   * all calls that go into and instances that come from itself – the only difference is that the implementation
   * will also be executed when the mock is called.
   *
   * Note: `jest.fn(implementation)` is a shorthand for `jest.fn().mockImplementation(implementation)`.
   */
  mockImplementation(fn?: (...args: Y) => T): this;
  /**
   * Accepts a function that will be used as an implementation of the mock for one call to the mocked function.
   * Can be chained so that multiple function calls produce different results.
   *
   * @example
   *
   * const myMockFn = jest
   *   .fn()
   *    .mockImplementationOnce(cb => cb(null, true))
   *    .mockImplementationOnce(cb => cb(null, false));
   *
   * myMockFn((err, val) => console.log(val)); // true
   *
   * myMockFn((err, val) => console.log(val)); // false
   */
  mockImplementationOnce(fn: (...args: Y) => T): this;
  /**
   * Temporarily overrides the default mock implementation within the callback,
   * then restores its previous implementation.
   *
   * @remarks
   * If the callback is async or returns a `thenable`, `withImplementation` will return a promise.
   * Awaiting the promise will await the callback and reset the implementation.
   */
  withImplementation(fn: (...args: Y) => T, callback: () => Promise<unknown>): Promise<void>;
  /**
   * Temporarily overrides the default mock implementation within the callback,
   * then restores its previous implementation.
   */
  withImplementation(fn: (...args: Y) => T, callback: () => void): void;
  /** Sets the name of the mock. */
  mockName(name: string): this;
  /**
   * Just a simple sugar function for:
   *
   * @example
   *
   *   jest.fn(function() {
   *     return this;
   *   });
   */
  mockReturnThis(): this;
  /**
   * Accepts a value that will be returned whenever the mock function is called.
   *
   * @example
   *
   * const mock = jest.fn();
   * mock.mockReturnValue(42);
   * mock(); // 42
   * mock.mockReturnValue(43);
   * mock(); // 43
   */
  mockReturnValue(value: T): this;
  /**
   * Accepts a value that will be returned for one call to the mock function. Can be chained so that
   * successive calls to the mock function return different values. When there are no more
   * `mockReturnValueOnce` values to use, calls will return a value specified by `mockReturnValue`.
   *
   * @example
   *
   * const myMockFn = jest.fn()
   *   .mockReturnValue('default')
   *   .mockReturnValueOnce('first call')
   *   .mockReturnValueOnce('second call');
   *
   * // 'first call', 'second call', 'default', 'default'
   * console.log(myMockFn(), myMockFn(), myMockFn(), myMockFn());
   */
  mockReturnValueOnce(value: T): this;
  /**
   * Simple sugar function for: `jest.fn().mockImplementation(() => Promise.resolve(value));`
   */
  mockResolvedValue(value: ResolvedValue<T>): this;
  /**
   * Simple sugar function for: `jest.fn().mockImplementationOnce(() => Promise.resolve(value));`
   *
   * @example
   *
   * test('async test', async () => {
   *  const asyncMock = jest
   *    .fn()
   *    .mockResolvedValue('default')
   *    .mockResolvedValueOnce('first call')
   *    .mockResolvedValueOnce('second call');
   *
   *  await asyncMock(); // first call
   *  await asyncMock(); // second call
   *  await asyncMock(); // default
   *  await asyncMock(); // default
   * });
   */
  mockResolvedValueOnce(value: ResolvedValue<T>): this;
  /**
   * Simple sugar function for: `jest.fn().mockImplementation(() => Promise.reject(value));`
   *
   * @example
   *
   * test('async test', async () => {
   *   const asyncMock = jest.fn().mockRejectedValue(new Error('Async error'));
   *
   *   await asyncMock(); // throws "Async error"
   * });
   */
  mockRejectedValue(value: RejectedValue<T>): this;

  /**
   * Simple sugar function for: `jest.fn().mockImplementationOnce(() => Promise.reject(value));`
   *
   * @example
   *
   * test('async test', async () => {
   *  const asyncMock = jest
   *    .fn()
   *    .mockResolvedValueOnce('first call')
   *    .mockRejectedValueOnce(new Error('Async error'));
   *
   *  await asyncMock(); // first call
   *  await asyncMock(); // throws "Async error"
   * });
   */
  mockRejectedValueOnce(value: RejectedValue<T>): this;
}

type ArgsType<T> = T extends (...args: infer A) => any ? A : never;

interface SpyInstance<T = any, Y extends any[] = any, C = any> extends MockInstance<T, Y, C> {}

/**
 * A function that is also a Jest stub (i.e. `jest.fn(...)`)
 */
type StubbedFunction<F extends (...args: any[]) => any> = F & MockInstance<ReturnType<F>, Parameters<F>>;

/**
 * Translations for one namespace: strings, or nested objects/arrays of them
 * (e.g. `{ greeting: 'Hello, {{name}}!', item_one: '{{count}} item', form: { title: 'Sign up' } }`)
 */
type FakeI18nTranslations = {
  [key: string]: string | string[] | FakeI18nTranslations | FakeI18nTranslations[];
};

/**
 * `{ [namespace]: translations }` (used for the initial language)
 */
 type FakeI18nNamespaces = Record<string, FakeI18nTranslations>;

/**
 * `{ [language]: { [namespace]: translations } }`
 */
type FakeI18nResources = Record<string, FakeI18nNamespaces>;

interface FakeI18nTOptions {
  /** A namespace (or namespaces, searched in order) to look the key up in */
  ns?: string | string[];
  /** Picks the plural form of the key: `key_zero` (for 0), `key_one`, `key_other` (e.t.c) */
  count?: number;
  /** Returned (interpolated) when the key is missing */
  defaultValue?: string;
  /** Returns nested objects/arrays instead of a "returned an object instead of string" message */
  returnObjects?: boolean;
  /** Values for `{{placeholders}}` */
  [interpolationValue: string]: unknown;
}

/**
 * The fake `t()` function (a Jest stub). Missing keys fall back to the key (like `i18next`).
 */
type FakeI18nTFunction = StubbedFunction<
  (key: string | string[], options?: FakeI18nTOptions | string) => any
>;

interface FakeI18n {
  language: string;
  resolvedLanguage: string;
  readonly languages: string[];
  readonly isInitialized: true;
  readonly options: { defaultNS: string, fallbackLng: string, resources: FakeI18nResources };
  t: FakeI18nTFunction;
  changeLanguage: StubbedFunction<(language?: string, callback?: (error: null, t: (key: string | string[], options?: FakeI18nTOptions | string) => any) => void) => Promise<(key: string | string[], options?: FakeI18nTOptions | string) => any>>;
  getFixedT: StubbedFunction<(language?: string | null, namespace?: string | string[] | null, keyPrefix?: string) => (key: string | string[], options?: FakeI18nTOptions | string) => any>;
  exists: StubbedFunction<(key: string, options?: { ns?: string | string[] }) => boolean>;
  hasLoadedNamespace: StubbedFunction<(namespace: string) => boolean>;
  loadNamespaces: StubbedFunction<(namespaces: string | string[]) => Promise<void>>;
  loadLanguages: StubbedFunction<(languages: string | string[]) => Promise<void>>;
  addResourceBundle: StubbedFunction<(language: string, namespace: string, bundle: FakeI18nTranslations, deep?: boolean, overwrite?: boolean) => FakeI18n>;
  on: StubbedFunction<(event: 'languageChanged' | string, listener: (...args: any[]) => void) => FakeI18n>;
  off: StubbedFunction<(event: 'languageChanged' | string, listener: (...args: any[]) => void) => FakeI18n>;
  use: StubbedFunction<(plugin: unknown) => FakeI18n>;
  init: StubbedFunction<(options?: Record<string, unknown>, callback?: (error: null, t: FakeI18nTFunction) => void) => Promise<FakeI18nTFunction>>;
}

/**
 * The fake `react-i18next` module (what `require('react-i18next')` returns in tests)
 */
interface FakeReactI18NextModule {
  useTranslation: StubbedFunction<(namespaces?: string | string[], options?: { keyPrefix?: string }) => [FakeI18nTFunction, FakeI18n, true] & { t: FakeI18nTFunction, i18n: FakeI18n, ready: true }>;
  withTranslation: StubbedFunction<(namespaces?: string | string[]) => <P>(component: import('react').ComponentType<P>) => import('react').ComponentType<Omit<P, 't' | 'i18n' | 'tReady'>>>;
  Trans: StubbedFunction<(props: { i18nKey?: string, ns?: string | string[], values?: Record<string, unknown>, count?: number, defaults?: string, children?: import('react').ReactNode, t?: FakeI18nTFunction }) => import('react').ReactElement>;
  Translation: StubbedFunction<(props: { ns?: string | string[], children: (t: FakeI18nTFunction, options: { i18n: FakeI18n, lng: string }) => import('react').ReactNode }) => import('react').ReactNode>;
  I18nextProvider: StubbedFunction<(props: { i18n?: unknown, children?: import('react').ReactNode }) => import('react').ReactElement>;
  initReactI18next: { type: '3rdParty', init: StubbedFunction<(...args: any[]) => void> };
  setI18n: StubbedFunction<(i18n: unknown) => void>;
  getI18n: StubbedFunction<() => FakeI18n>;
  /** Not a real `react-i18next` export: direct access to the fake `i18n` instance */
  __i18n: FakeI18n;
}

type FakePermissionState = 'granted' | 'denied' | 'prompt';

interface FakePermissionStatus extends EventTarget {
  readonly name: string;
  readonly state: FakePermissionState;
  onchange: ((this: FakePermissionStatus, event: { type: 'change' }) => any) | null;
}

interface FakePermissions {
  query: StubbedFunction<(permissionDescriptor: { name: string }) => Promise<FakePermissionStatus>>;
  $setPermissionState(name: string, state: FakePermissionState): void;
  $getPermissionState(name: string): FakePermissionState;
  $reset(): void;
}

interface FakeGeolocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
}

type FakeGeolocationErrorCode = 1 | 2 | 3 | 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT';

interface FakeGeolocation {
  getCurrentPosition: StubbedFunction<(successCallback: (position: { coords: Required<FakeGeolocationCoordinates>, timestamp: number }) => void, errorCallback?: (error: { code: 1 | 2 | 3, message: string, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) => void, options?: Record<string, unknown>) => void>;
  watchPosition: StubbedFunction<(successCallback: (position: { coords: Required<FakeGeolocationCoordinates>, timestamp: number }) => void, errorCallback?: (error: { code: 1 | 2 | 3, message: string, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) => void, options?: Record<string, unknown>) => number>;
  clearWatch: StubbedFunction<(watchId: number) => void>;
  $setPosition(coordinates: FakeGeolocationCoordinates): void;
  $setPositionError(code?: FakeGeolocationErrorCode, message?: string): void;
  $getActiveWatchersCount(): number;
  $reset(): void;
}

interface FakeServiceWorker extends EventTarget {
  readonly scriptURL: string;
  readonly state: 'parsed' | 'installing' | 'installed' | 'activating' | 'activated' | 'redundant';
  postMessage: StubbedFunction<(message: unknown, transfer?: unknown[]) => void>;
}

interface FakeServiceWorkerRegistration extends EventTarget {
  readonly scope: string;
  readonly updateViaCache: 'imports' | 'all' | 'none';
  installing: FakeServiceWorker | null;
  waiting: FakeServiceWorker | null;
  active: FakeServiceWorker | null;
  pushManager: {
    subscribe: StubbedFunction<(options?: { userVisibleOnly?: boolean, applicationServerKey?: unknown }) => Promise<{ endpoint: string, expirationTime: null, unsubscribe(): Promise<boolean>, toJSON(): Record<string, unknown> }>>;
    getSubscription: StubbedFunction<() => Promise<{ endpoint: string } | null>>;
    permissionState: StubbedFunction<() => Promise<FakePermissionState>>;
  };
  update: StubbedFunction<() => Promise<FakeServiceWorkerRegistration>>;
  unregister: StubbedFunction<() => Promise<boolean>>;
  showNotification: StubbedFunction<(title: string, options?: Record<string, unknown>) => Promise<void>>;
  getNotifications: StubbedFunction<() => Promise<unknown[]>>;
}

interface FakeServiceWorkerContainer extends EventTarget {
  controller: FakeServiceWorker | null;
  readonly ready: Promise<FakeServiceWorkerRegistration>;
  register: StubbedFunction<(scriptURL: string | URL, options?: { scope?: string, type?: 'classic' | 'module', updateViaCache?: 'imports' | 'all' | 'none' }) => Promise<FakeServiceWorkerRegistration>>;
  getRegistration: StubbedFunction<(clientURL?: string) => Promise<FakeServiceWorkerRegistration | undefined>>;
  getRegistrations: StubbedFunction<() => Promise<FakeServiceWorkerRegistration[]>>;
  startMessages: StubbedFunction<() => void>;
  $setRegistrationFailure(reason: Error | string | true | null): void;
  $activate(scope?: string): FakeServiceWorkerRegistration;
  $postMessage(data: unknown): void;
  $reset(): void;
}

interface Timekeeper {
  freeze(date?: Date | number | string): void;
  travel(date?: Date | number | string): void;
  reset(): void;
  isKeepingTime(): boolean;
  withFreeze<T>(date: Date | number | string | undefined, callback: ()=>T): T;
}

interface EventTarget {
  listeners: any;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  dispatchEvent(evt: Event): boolean;
  removeEventListener(type: string, listener?: EventListenerOrEventListenerObject | null, options?: EventListenerOptions | boolean): void;
}

interface WebSocketCallbackMap {
  close: () => void;
  error: (err: Error) => void;
  message: (message: string | Blob | ArrayBuffer | ArrayBufferView) => void;
}

interface CloseOptions {
  code: number;
  reason: string;
  wasClean: boolean;
}

interface EmitOptions {
  websockets: Client[];
}

interface ToReturnObject {
  to: (chainedRoom: any, chainedBroadcaster: any) => ToReturnObject;
  emit(event: Event, data: any): void;
}

interface ServerOptions {
  mock?: boolean;
  verifyClient?: () => boolean;
  selectProtocol?: (protocols: string[]) => string | null;
}

interface Client extends _Omit<WebSocket, 'close'> {
  target: WebSocket;
  close(options?: CloseOptions): void;
  on<K extends keyof WebSocketCallbackMap>(type: K, callback: WebSocketCallbackMap[K]): void;
  off<K extends keyof WebSocketCallbackMap>(type: K, callback: WebSocketCallbackMap[K]): void;
}

/* @CHECK: https://github.com/jestjs/jest/issues/7774#issuecomment-626217091 */
declare namespace jasmine {
  const currentTest: {
    id: string;
    description: string;
    fullName: string;
    failedExpectations: {
      actual: string;
      error: Error;
      expected: string;
      matcherName: string;
      message: string;
      passed: boolean;
      stack: string;
    }[];
    passedExpectations: unknown[];
    pendingReason: string;
    testPath: string;
  };
}

declare module 'mocklets' {
  function withRouter<P extends import('.next/router').WithRouterProps, C extends import('.next/router').BaseContext = import('.next/router').NextPageContext>(
    ComposedComponent: import('.next/router').NextComponentType<C, any, P>
  ): import('react').ComponentType<import('.next/router').ExcludeRouterProps<P>>;

  class WebSocketServer extends EventTarget {
    constructor(url: string, options?: ServerOptions);
  
    readonly options?: ServerOptions;
  
    stop(callback?: () => void): void;
    mockWebsocket(): void;
    restoreWebsocket(): void;
  
    on(type: string, callback: (socket: Client) => void): void;
    off(type: string, callback: (socket: Client) => void): void;
    close(options?: CloseOptions): void;
    emit(event: string, data: any, options?: EmitOptions): void;
  
    clients(): Client[];
    to(room: any, broadcaster: any, broadcastList?: object): ToReturnObject;
    in(any: any): ToReturnObject;
    simulate(event: string): void;
  
    static of(url: string): WebSocketServer;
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
  export function provisionMockedDateForTests(
    callback: (() => number | Date),
    resetAfterEach?: 1 | 0
  ): void;
/**
 * A helper utility that enables the use of fake browser API: `window.sessionStorage` within tests
 *
 * @param {1 | 0} clearAfterEach
 * 
 * @returns void
 * @api public
 */
  export function provisionFakeBrowserSessionStorageForTests(
    clearAfterEach?: 1 | 0
  ): void;
/**
 * A helper utility that enables the use of fake browser API: `window.localStorage` within tests
 * 
 * @param {1 | 0} clearAfterEach
 *
 * @return void
 * @api public
 */
  export function provisionFakeBrowserLocalStorageForTests(
    clearAfterEach?: 1 | 0
  ): void;
/**
 * A helper utility that enables the use of HTTP a mock server for test cases
 *
 * @param {Function} mockFactoryCallback
 * @param {String} type
 *
 * @returns void
 * @api public
 */
  export function provisionMockedHttpServerForTests(
    mockFactoryCallback: (router: import('.msw').router, passthrough?: typeof import('.msw').passthrough) => import('.msw').SetupServerApi,
    type?: 'http' | 'graphql'
  ): void;
/**
 * A helper utility that enables the use of `window.WebSocket` and a mock server for test cases
 *
 * @param {Function} mockFactoryCallback
 * @param {String} webSocketServerUrl
 *
 * @returns {{ webSocketServerMock: Object }}
 * @api public
 */
  export function provisionMockedWebSocketClientAndServerForTests(
    mockFactoryCallback: (server: WebSocketServer) => void,
    webSocketServerUrl: string
  ): { webSocketServerMock: WebSocketServer | null };
/**
 * A helper utility that enables the use of fake browser API: `window.IntersectionObserver` within tests
 *
 * @returns void
 * @api public
 */
  export function provisionFakeBrowserIntersectionObserverForTests(): void;
/**
 * A helper utility that enables the use of fake browser API: `window.ResizeObserver` within tests
 *
 * @returns void
 * @api public
 */
  export function provisionFakeBrowserResizeObserverForTests(): void;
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
  export function provisionFakeBrowserDialogForTests(
    type: 'alert' | 'confirm' | 'prompt' | 'open',
    returnType?: boolean | string | null
  ): StubbedFunction<(...args: any[]) => any>;
/**
 * A helper utility that enables the use of fake browser API: `navigator.permissions` within tests
 *
 * @param {Object.<String, 'granted' | 'denied' | 'prompt'>=} initialPermissionStates
 *
 * @return {{ $setPermissionState_forThisTestCase: Function, permissionsFake: Object }}
 * @api public
 */
  export function provisionFakeBrowserNavigatorPermissionsForTests_withAddons(
    initialPermissionStates?: Record<string, FakePermissionState>
  ): {
    $setPermissionState_forThisTestCase(permissionName: string, permissionState: FakePermissionState): void;
    readonly permissionsFake: FakePermissions;
  };
/**
 * A helper utility that enables the use of fake browser API: `navigator.geolocation` within tests
 *
 * @param {{ latitude: Number, longitude: Number, accuracy?: Number }=} initialCoordinates
 *
 * @return {{ $setGeolocationPosition_forThisTestCase: Function, $setGeolocationPositionError_forThisTestCase: Function, geolocationFake: Object }}
 * @api public
 */
  export function provisionFakeBrowserGeolocationForTests_withAddons(
    initialCoordinates?: FakeGeolocationCoordinates
  ): {
    $setGeolocationPosition_forThisTestCase(coordinates: FakeGeolocationCoordinates): void;
    $setGeolocationPositionError_forThisTestCase(errorCode?: FakeGeolocationErrorCode, errorMessage?: string): void;
    readonly geolocationFake: FakeGeolocation;
  };
/**
 * A helper utility that enables the use of fake browser API: `navigator.serviceWorker` within tests
 *
 * @return {{ $setServiceWorkerRegistrationToFail_forThisTestCase: Function, $activateServiceWorker_forThisTestCase: Function, $postMessageFromServiceWorker_forThisTestCase: Function, serviceWorkerFake: Object }}
 * @api public
 */
  export function provisionFakeBrowserServiceWorkerForTests_withAddons(): {
    $setServiceWorkerRegistrationToFail_forThisTestCase(reason?: Error | string | null): void;
    $activateServiceWorker_forThisTestCase(scope?: string): FakeServiceWorkerRegistration;
    $postMessageFromServiceWorker_forThisTestCase(data: unknown): void;
    readonly serviceWorkerFake: FakeServiceWorkerContainer;
  };
/**
 * A helper utility that enables the use of fake browser API: `window` URI-based APIs within tests
 *
 * @return {{ $setWindowOrigin_forThisTestCase: Function }}
 * @api public
 */
  export function provisionFakeBrowserURILocationForTests_withAddons(): {
    $setWindowOrigin_forThisTestCase (newOrigin: string): void;
  }
/**
 * A helper utility that enables the use of a fake i18n for ReactJS: `react-i18next` within tests
 *
 * The fake runs a small translation engine (nested keys, namespaces, `{{interpolation}}`,
 * plurals, `defaultValue`, `returnObjects`) and resets the language & translations after each test case.
 *
 * @param {Function=} translationMapCallback - returns `{ [language]: { [namespace]: translations } }` or `{ [namespace]: translations }`
 * @param {String=} initialLanguage - defaults to "en"
 *
 * @return {{ $changeLanguage_forThisTestCase: Function, i18nFake: Object }}
 * @api public
 */
  export function provisionMockedReacti18NextForTests(
    translationMapCallback?: () => FakeI18nResources | FakeI18nNamespaces,
    initialLanguage?: string
  ): {
    $changeLanguage_forThisTestCase(language: string): Promise<FakeI18nTFunction>;
    readonly i18nFake: FakeI18n;
  };
/**
 * A helper utility that enables the use of mock NextJS router package within tests
 *
 * @return void
 * @api public
 */
  export function provisionMockedNextJSRouterForTests(): void;
/**
 * A helper utility that enables the use of mock Material UI kit: `@mui/material` within tests
 *
 * @return {{ $setSpyOn_useMediaQuery_withMockImplementation: Function, $setWindowInnerWidth_forThisTestCase: Function }}
 * @api public
 */
  export function provisionMockedMaterialUIKitForTests(): {
    $setSpyOn_useMediaQuery_withMockImplementation (): void;
    $setWindowInnerWidth_forThisTestCase (newInnerWidth: number): void;
  };
/**
 * A helper utility that enables the use of mock electron package within tests that returns addons
 * 
 * @return {{ $setSpyOn_BrowserWindow: Function, $setSpyOn_app: Function }}
 * @api public
 */
  export function provisionMockedElectronForTests_withAddons(): {
    $setSpyOn_BrowserWindow(): SpyInstance<{ close: Function, destroy: Function, [x: string]: Function }, ArgsType<void>>
    $setSpyOn_app(): SpyInstance<{ isPackaged: boolean, isReady: () => boolean }>
  }
/**
 * A helper utility that enables the use of mock NextJS router package within tests that returns addons
 *
 * @param {1 | 0} clearAfterEach
 * 
 * @return {{ $getAllRouterEventsMap: Function, $setSpyOn_useRouter: Function, $setSpyOn_withRouter: Function, $setSpyOn_useRouter_WithReturnValueOnce: Function }}
 * @api public
 */
  export function provisionMockedNextJSRouterForTests_withAddons(clearAfterEach?: 1 | 0): {
    $getAllRouterEventsMap(): Record<import('.next/router').RouterEvent, -1 | 1>;
    $setSpyOn_useRouter(): SpyInstance<import('.next/router').NextRouter, ArgsType<void>>;
    $setSpyOn_withRouter(): SpyInstance<ReturnType<typeof withRouter>, ArgsType<typeof withRouter>>
    $setSpyOn_useRouter_withReturnValueOnce(
      options: {
        pathname: string,
        locale?: string,
        isPreview?: boolean,
        basePath?: string,
        query?: Record<string, string | string[]>
      }
    ): import('.next/router').NextRouter
  }
/**
 * A helper utility that enables the use of mock react-hook-form package within tests that returns addons
 *
 * @return {{ $setSpyOn_useForm: Function, $setSpyOn_useForm_withMockImplementation: Function }}
 * @api public
 */
  export function provisionMockedReactHookFormForTests_withAddons():{
    $setSpyOn_useForm(): SpyInstance<import('.react-hook-form').UseFormReturn, ArgsType<import('.react-hook-form').UseFormProps>>,
    $setSpyOn_useForm_withMockImplementation<V>(
      options: {
        formStateErrors?: import('.react-hook-form').FormState<JSONObject<V>>,
        values?: JSONObject<V>
      }
    ): import('.react-hook-form').UseFormReturn<V>
  }
/**
 * A helper utility that enables the use of mock `cloudinary` package : require('cloudinary') & require('cloudinary').v2 within tests
 *
 * @return {{ cloudinaryFake: Object }}
 * @api public
 */
  export function provisionMockedNodeJSCloudinaryForTests(): {
    readonly cloudinaryFake: {
      config: StubbedFunction<(newConfig?: boolean | string | Record<string, unknown>, newValue?: unknown) => any>;
      url: StubbedFunction<(publicId: string, options?: Record<string, unknown>) => string>;
      image: StubbedFunction<(publicId: string, options?: Record<string, unknown>) => string>;
      uploader: Record<string, any>;
      api: Record<string, any>;
      v2: Record<string, any>;
    }
  };
/**
 * A helper utility that enables the use of mock AdonisJS v4 cache package : `require('adonis-cache')` within tests
 *
 * @return void
 * @api public
 */
  export function provisionMockedAdonisJSv4CacheForTests(): void;
/**
 * A helper utility that enables the use of mock server-side logger: `winston` within tests
 *
 * @return {{ $setSpyOn_winstonLogger_withMockImplementation: Function }}
 * @api public
 */
  export function provisionMockedWinstonLoggerForTests(): {
    $setSpyOn_winstonLogger_withMockImplementation(): void
  };
/**
 * A helper utility that enables the use of mock server-side logger: `pino` within tests
 *
 * @return void
 * @api public
 */
  export function provisionMockedPinoLoggerForTests(): void;
/**
 * A helper utility that enables the use of mock CSS transition for ReactJS: `react-transition-group` within tests
 *
 * @return void
 * @api public
 */
  export function provisionMockedReactTransitionGroupForTests(): void;
/**
 * A helper utility that enables the use of controllable fake dates within tests
 *
 * @param {Date} date
 * @param {1 | 0} resetAfterEach
 *
 * @see https://stackoverflow.com/a/47781245
 * 
 * @return `{ timePiece: Timekeeper | null }`
 * @api public
 */
  export function provisionFakeDateForTests(
    date: Date,
    resetAfterEach?: 1 | 0
  ): { readonly timePiece : Timekeeper | null };

/**
 * A helper utility that enables the use of fixtures loaded from this package and elsewhere
 *
 * @param {1 | 0} resetAfterEach
 * 
 * @return {{ getTestFixtures: Function }}
 * @api public
 */
  export function provisionFixturesForTests_withAddons(
    resetAfterEach?: 1 | 0
  ): {
    getTestFixtures<F extends Function | Record<string, unknown>>(
      fixtureKey?: 'nextApiRequest' | 'nextApiResponse' | 'expressHttpRequest' | 'expressHttpResponse' |  'expressNext' | (string & {}),
      extraFixturesState?: Partial<F>
    ): F
  }

/**
 * A helper utility that enables the use of environmental variables loaded only for test cases
 *
 * @return {{ $setEnv_forThisTestSuite: Function }}
 * @api public
 */
  export function provisionEnvironmentalVariablesForTests_withAddons(
    resetAfterEach?: 1 | 0
  ): {
    $setEnv_forThisTestSuite(
      variableName: string,
      variableValue: string | number | boolean
    ): void;
  }

/**
 * A helper utility that enables the use of mock filesystem targeting the 'node:fs' package only for test cases
 * 
 * @param {Function} mockFactoryCallback
 * 
 * @return {{ nodeJsFileSystemMock: Object }}
 * @api public
 */
  export function provisionMockedNodeJSFileSystemForTests(
    mockFactoryCallback: (
      mock: typeof import('mock-fs'),
      path: import('path').PlatformPath
    ) => void
  ): { nodeJsFileSystemMock: typeof import('mock-fs') | null }

/**
 * A helper utility that enables the use of mock/fakes for `console` logging only for test cases
 * 
 * @param {(-1 | 2 | 3)=} loggingStrategy
 * @param {(Array.<String>)=} consoleAPIsToMock
 * 
 * @return void
 * @api public
 */
  export function provisionMockedJSConsoleLoggingForTests(
    loggingStrategy?: -1 | 2 | 3,
    consoleAPIsToMock?: ('log' | 'error' | 'info' | 'warn' | 'debug' | 'trace' | 'assert')[]
  ): void;

  export const enum $EXECUTION {
    DELAYED_LOGGING = 2,
    COMPACT_LOGGING = 3,
    NORMAL_LOGGING = -1,
    RESET_AFTER_EACH_TEST_CASE = 1,
    IGNORE_RESET_AFTER_EACH_TEST_CASE = 0
  }
}
