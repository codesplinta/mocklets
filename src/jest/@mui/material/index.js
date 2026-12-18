
export const createTheme = () => ({
  breakpoints: {
    up: (breakpoint) => {
      switch (breakpoint) {
        case 'sm':
          return '(min-width: 640px)'
        default:
          return '(min-width: 0px)'
      }
    }
  }
})
export const fakeMaterialUIKitPackageFactory = () => {
  return () => ({
    __esModule: true,
    useTheme: jest.fn().mockImplementation(() => createTheme()),
    useMediaQuery: (mediaQueryTagOrFunction, options = {}) => {
      let mediaQueryTag = ''

      /* @HINT: In tests there's no server-side rendering, so we always compute the match (as with `noSsr: true`) */

      if (typeof mediaQueryTagOrFunction === 'function') {
        mediaQueryTag = mediaQueryTagOrFunction(createTheme())
      } else {
        mediaQueryTag = mediaQueryTagOrFunction
      }

      return window.matchMedia(mediaQueryTag).matches
    }
  })
}
