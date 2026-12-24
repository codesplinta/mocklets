<a name="0.2.1"></a>
# 0.2.1 (2026-12-24)

### Feature Added
- Added fake for `election.BrowserWindow` and `electron.app` (`provisionMockedElectronForTests_withAddons()`).
- Added fake for `navigator.permissions` (`provisionFakeBrowserNavigatorPermissionsForTests_withAddons()`).
- Added fake for `navigator.geolocation` (`provisionFakeBrowserGeolocationForTests_withAddons()`).
- Added fake for `navigator.serviceWorker` including registrations, the service worker lifecycle & push subscriptions (`provisionFakeBrowserServiceWorkerForTests_withAddons()`).
- Added fake `config()`, `url()` methods on the fake `cloudinary` (and `cloudinary.v2`) object.
- Replaced the `react-i18next` fake with one that runs a translation engine (nested keys, namespaces, interpolation, plurals, `defaultValue`, `returnObjects`, `changeLanguage()`), plus `withTranslation()`, `<Trans />`, `<Translation />` & `I18nextProvider`; `provisionMockedReacti18NextForTests()` now returns `$changeLanguage_forThisTestCase()` & `i18nFake` and accepts an initial language.
- The fake `window.location` now updates the History API entries (same-origin URLs only) so `history.length`, `history.back()` & `document.location` stay in sync.
- The fake **ExpressJS** response is now a (minimal) writable stream with `setHeader()`, `getHeader()`, `hasHeader()`, `getHeaders()`, `getHeaderNames()`, `write()` & `res.__mocks.body`.

### Bug Fixes
- Fixed `provisionFixturesForTests_withAddons()` crashing (assignment to `const` variables & `null` dereference) and rejecting Jest stubs passed for `expressNext`.
- Fixed `provisionMockedJSConsoleLoggingForTests()` crashing in the `jsdom` test environment (and never mocking anything there); "Delayed Logging" now prints after all test cases.
- Fixed `provisionMockedWebSocketClientAndServerForTests()` crashing after the last test case and not installing the fake `window.WebSocket` (clients used the real network).
- Fixed `provisionEnvironmentalVariablesForTests_withAddons()` wiping all other `process.env` variables when setting one.
- Fixed `provisionMockedNodeJSCloudinaryForTests()` throwing (`jest.spyOn()` on an object) and many crashes in the fake `cloudinary` uploader (`path.existsSync()`, `fs.opendir()`, `fs.unlink()`, inverted `rename()` check, undeclared `end-of-stream` dependency).
- Fixed `provisionMockedNodeJSFileSystemForTests()` hiding the real filesystem from **Jest** while test files were still loading.
- Fixed `provisionMockedDateForTests()` only mocking the first `new Date()` call.
- Fixed `$setWindowOrigin_forThisTestCase()` ignoring ports (and trailing slashes) and `$setWindowInnerWidth_forThisTestCase()` throwing a `ReferenceError`.
- Fixed `$getAllRouterEventsMap()` returning a map the fake **NextJS** router never writes to.
- Fixed fake **ExpressJS** `res.sendFile()`, `res.json()`, `res.jsonp()`, `res.header()` & `res.sendStatus()` doing nothing, `res.set()` never setting headers and `res.download()` crashing.
- Fixed fake `localStorage`/`sessionStorage` duplicating keys, dropping empty-string values and not converting values to strings.
- Fixed fake `ResizeObserver` never calling its callback, fake `IntersectionObserver` requiring an `options` argument (and logging to the console).
- Fixed fake **AdonisJS** cache `remember()` never caching, `decrement()` incrementing and `increment()`/`decrement()` never storing the new value.
- Fixed fake `react-i18next` `t()` throwing without an options argument.
- Fixed the **Jest** setup file (`.export/jest.setup.js`) crashing in the `node` test environment; this project's own tests now use it too.
- Fixed the **Jest** coverage configuration (coverage was never collected, so `npm test` always failed).

### Enhancements
- Fakes for packages that aren't installed are now registered as "virtual" **Jest** mocks.

<a name="0.2.0"></a>
# 0.2.0 (2025-04-05)

### Feature Added
- Added proper JEST-based fake for `window.print()` while overriding JSDOM implementation.
- Added fake for `window.MediaQueryListEvent` as JSDOM has no implementation.

### Bug Fixes
- Fixed bug in fake **NextJS** `useRouter()` implementation.

### Enhancements
- [Added `example.env` file to document environmental variables](https://github.com/codesplinta/mocklets/pull/2) used in **mocklets**

### Breaking Changes
- Removed `provisionFakeBrowserMatchMediaForTests` public function.

### WIP (Work-in-progress)
- Adding `middleware` fake **Redux**
- Adding **NextJS** middleware request/response mock objects
- Adding fakes and mocks for `app` and `BrowserWindow` objects in **electron**

### Bug Fixes

<a name="0.1.0"></a>
# 0.1.0 (2024-09-30)

### Feature Added
- Refactored code logic to only include dynamic `require()` calls for testing-related third-party packages
- Added support for **NextJS** API routes request/response mock object
- [Breaking Change]; Public APIs modified: `provisionMockedMaterialUIKitForTests()`, `provisionMockedHttpServerForTests()`

### WIP (Work-in-progress)
- Adding `middleware` fake **Redux**
- Adding **NextJS** middleware request/response mock objects

### Bug Fixes
- Fixed invalid build in v0.0.6

<a name="0.0.6"></a>
# 0.0.6 (2024-09-18)

### Feature Added
- Added `provisionMockedNextJSRouterForTests_withAddons()` helper function
- Added `provisionMockedReactHookFormForTests_withAddons()` helper function
- Added `provisionFakeBrowserResizeObserverForTests()` helper function
- Added `provisionEnvironmentalVariablesForTests_withAddons()` helper function
- Added `provisionFixturesForTests_withAddons()` helper function (WIP: "`(req, res, next)` fakes for **ExpressJS**" - v0.0.5)
- Added `provisionMockedJSConsoleLoggingForTests()` helper function
- Added `provisionMockedNodeJSFileSystemForTests()` helper function
- Added `provisionFakeBrowserMatchMediaForTests()` helper function
- Added `provisionMockedReacti18NextForTests()` helper function
- Added `provisionFakeBrowserURILocationForTests_withAddons()` helper function
- Added `provisionFakeBrowserDialogForTests()` helper function
- Added `provisionMockedMaterialUIKitForTests()` helper function
- Added `provisionMockedWebSocketClientAndServerForTests()` helper function
- Added `provisionMockedHttpServerForTests()` helper function
- Added `provisionMockedNodeJSCloudinaryForTests()` helper function (WIP: "`Cloudinary.uploader` fake **Cloudinary**" - v0.0.5)

### WIP (Work-in-progress)
- Adding `middleware` fake **Redux**

### Bug Fixes
- Fixed bug in `provisionFakeBrowserIntersectionObserverForTests()` helper function

<a name="0.0.5"></a>
# 0.0.5 (2024-05-05)

### Feature Added
- Added `provisionMockedAdonisJSv4CacheForTests()` helper function

### WIP (Work-in-progress)
- Adding `Cloudinary.uploader` fake **Cloudinary**
- Adding `(req, res, next)` fakes for **ExpressJS**

### Bug Fixes
- Fixed issue (error) with `provisionFakeBrowserIntersectionObserverForTests()` helper function: **disconnect() is not defined**

<a name="0.0.4"></a>
# 0.0.4 (2024-04-17)

### Feature Added
- None

### Bug Fixes
- Fixed error `Cannot find module 'timekeeper' from 'node_modules/mocklets/dist/mocklets.cjs.js'`.

<a name="0.0.3"></a>
# 0.0.3 (2024-04-16)

### Feature Added
- None

### Bug Fixes
- Fixed bug with `browserStorage` fake object.

<a name="0.0.2"></a>
# 0.0.2 (2023-04-16)

### Feature Added
- None

### Bug Fixes
- Exposed missing TypeScript declaration file

<a name="0.0.1"></a>
# 0.0.1 (2023-04-16)

### Feature Added
- Added `provisionMockedDateForTests()` helper function.
- Added `provisionFakeBrowserSessionStorageForTests()` helper function.
- Added `provisionFakeBrowserLocalStorageForTests()` helper function.
- Added `provisionFakeBrowserIntersectionObserverForTests()` helper function.
- Added `provisionMockedNextJSRouterForTests()` helper function.
- Added `provisionMockedWinstonLoggerForTests()` helper function.
- Added `provisionMockedPinoLoggerForTests()` helper function.
- Added `provisionMockedReactTransitionGroupForTests()` helper function.
- Added `provisionFakeDateForTests()` helper function.

### Bug Fixes
- None
