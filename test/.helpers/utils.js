/* @HINT: Re-use the exact same (private) helpers the package entry (`index.js`) uses */
export {
  assertReadonlyGlobalsNotMutable,
  provisionFakeWebPageWindowObject,
  provisionFakeNavigatorObject
} from '../../src/jest/__provisioners__'

/**
 * A helper utility for instantiating a constructor/class for use
 * in test cases
 *
 * @param {Function} constructor
 *
 * @returns void
 */
export const provisionLocalClassInstance = (constructor) => {
  let instance = null;

  instance = (new constructor())

  afterEach(() => {
    instance = null

    instance = (new constructor())
  })

  afterAll(() => {
    instance = null
  })

  return instance;
}
