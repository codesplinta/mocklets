
export const fakeCloudinaryUploaderInstanceFactory = () => {
  /* @NOTE: It seems the rollup bundler cannot use `createRequire(...)` to properly bundle commonjs module imports in an ES context */
  /* @CHECK: https://github.com/rollup/rollup/issues/4274 */
  /* @CHECK: What is `createRequire(...)` ? | https://nodejs.org/dist/v17.9.1/docs/api/module.html#modulecreaterequirefilename */

  /* @HINT: So, we have to rely on require(...) used in the calling ES context within Jest */
  const path = require('path')
  const fs = require('fs')
  const { finished } = require('stream')

  const CLOUDINARY_URL_PATTERN = /^cloudinary:\/\/(?:([^:@]+)(?::([^@]+))?@)?([^?/]+)(?:\?.*)?$/

  /* @HINT: Mirrors how the real package reads `CLOUDINARY_URL` (or the cloud name env variables) */
  const getConfigurationFromEnvironment = () => {
    const [, apiKey, apiSecret, cloudNameFromURL] = CLOUDINARY_URL_PATTERN.exec(
      process.env.CLOUDINARY_URL || ''
    ) || []

    const configuration = {
      cloud_name: process.env.CLOUDINARY_NAME ||
        process.env.CLOUDINARY_CLOUD_NAME ||
          cloudNameFromURL ||
            'demo'
    }

    if (apiKey) {
      /* eslint-disable-next-line */
      configuration.api_key = apiKey
    }

    if (apiSecret) {
      /* eslint-disable-next-line */
      configuration.api_secret = apiSecret
    }

    return configuration
  }

  let configuration = getConfigurationFromEnvironment()

  const getCloudName = () => configuration.cloud_name || 'demo'

  const assetPublicIds = {}
  const assetLocalPaths = {}
  const __baseFolderName = '__cloudinary_fake_remote_placeholder_folder'
  const __baseLocation = path.resolve(process.cwd(), __baseFolderName)

  const makePublicId = (preferredName) => {
    if (typeof preferredName === 'string' && preferredName !== '') {
      return preferredName
    }
    return Math.random().toString(36).slice(2, 22)
  }

  const resolveFolderLocation = (folder) => {
    const location = typeof folder === 'string' && folder !== ''
      ? path.join(__baseLocation, folder)
      : __baseLocation

    if (!fs.existsSync(location)) {
      fs.mkdirSync(location, { recursive: true })
    }

    return location
  }

  const makeUploadResult = (publicId, fileName, options = {}) => {
    const createdAt = new Date()
    const version = Math.floor(createdAt.getTime() / 1000)
    /* eslint-disable-next-line */
    const resourceType = options.resource_type || 'raw'
    const baseName = path.basename(String(fileName || '').replace(/\\/g, '/'))
    const format = options.format || path.extname(baseName).replace(/^\./, '')

    return {
      version,
      /* eslint-disable-next-line */
      created_at: createdAt.toISOString(),
      format,
      /* eslint-disable-next-line */
      asset_folder: options.asset_folder || options.folder || '',
      url: `http://res.cloudinary.com/${getCloudName()}/${resourceType}/upload/v${version}/${baseName}`,
      /* eslint-disable-next-line */
      secure_url: `https://res.cloudinary.com/${getCloudName()}/${resourceType}/upload/v${version}/${baseName}`,
      /* eslint-disable-next-line */
      public_id: publicId,
      tags: Array.isArray(options.tags) ? options.tags.slice(0) : [],
      /* eslint-disable-next-line */
      resource_type: resourceType,
      /* eslint-disable-next-line */
      display_name: publicId,
      type: options.type || 'upload',
      placeholder: false
    }
  }

  const storeAsset = (publicId, result, localPath) => {
    assetPublicIds[publicId] = JSON.parse(JSON.stringify(result))
    assetLocalPaths[publicId] = localPath
  }

  const removeAsset = (publicId) => {
    const localPath = assetLocalPaths[publicId]
    const existed = publicId in assetPublicIds

    if (localPath && fs.existsSync(localPath)) {
      fs.unlinkSync(localPath)
    }

    delete assetPublicIds[publicId]
    delete assetLocalPaths[publicId]

    return { result: existed ? 'ok' : 'not found' }
  }

  const Cloudinary = { v2: {}, api: {} }

  /**
   * Fake for `cloudinary.config(...)` & `cloudinary.v2.config(...)`
   *
   * - `config()` returns the whole configuration
   * - `config(true)` resets the configuration from the environment variables
   * - `config('cloud_name')` returns a single configuration value
   * - `config('cloud_name', 'value')` sets a single configuration value
   * - `config({ cloud_name: 'value', ... })` merges into the configuration
   */
  Cloudinary.config = jest.fn(function config (newConfig, newValue) {
    if (newConfig === true) {
      configuration = getConfigurationFromEnvironment()
      return configuration
    }

    if (typeof newConfig === 'string') {
      if (typeof newValue === 'undefined') {
        return configuration[newConfig]
      }
      configuration[newConfig] = newValue
      return configuration
    }

    if (newConfig !== null && typeof newConfig === 'object') {
      Object.assign(configuration, newConfig)
    }

    return configuration
  })

  Cloudinary.url = jest.fn(function url (publicId, options = {}) {
    /* eslint-disable-next-line */
    const resourceType = options.resource_type || 'image'
    const type = options.type || 'upload'
    const extension = typeof options.format === 'string' ? `.${options.format}` : ''
    /* eslint-disable-next-line */
    const protocol = options.secure === false ? 'http' : 'https'

    return `${protocol}://res.cloudinary.com/${getCloudName()}/${resourceType}/${type}/${publicId}${extension}`
  })

  /* @HINT: Like the real package, `cloudinary.image(...)` returns an HTML `<img>` tag */
  Cloudinary.image = jest.fn(function image (publicId, options = {}) {
    return `<img src='${Cloudinary.url(publicId, options)}' />`
  })

  Cloudinary.api.resource = jest.fn(function resource (publicId, options = {}) {
    if (!(publicId in assetPublicIds)) {
      /* eslint-disable-next-line */
      return Promise.reject({ error: { message: `Resource not found - ${publicId}`, http_code: 404 } })
    }

    const result = Object.assign({}, assetPublicIds[publicId])

    if (typeof options.colors === 'boolean' && options.colors) {
      result.colors = []
    }

    return Promise.resolve(result)
  })

  Cloudinary.uploader = {
    /* eslint-disable-next-line */
    upload_stream: jest.fn(function (callback = () => undefined, options = {}) {
      /* @HINT: v1 API: `upload_stream(callback, options)` -> `callback(result)` */
      /* @HINT: v2 API: `upload_stream(options, callback)` -> `callback(error, result)` */
      const isV2Signature = typeof callback !== 'function'

      if (isV2Signature) {
        const $callback = options
        options = callback || {}
        callback = $callback
      }

      /* eslint-disable-next-line */
      const publicId = makePublicId(options.public_id)
      const fileName = `${path.basename(publicId)}${typeof options.format === 'string' ? '.' + options.format : ''}`
      const location = path.join(resolveFolderLocation(options.asset_folder || options.folder), fileName)

      const writableStream = fs.createWriteStream(location)

      finished(writableStream, (error) => {
        if (!error) {
          const result = makeUploadResult(publicId, location, options)

          storeAsset(publicId, result, location)

          if (typeof callback === 'function') {
            if (isV2Signature) {
              callback(null, result)
            } else {
              callback(result)
            }
          }
        } else {
          writableStream.destroy()
          fs.unlink(location, () => undefined)

          const $error = { message: error.message, http_code: 500 }

          if (typeof callback === 'function') {
            if (isV2Signature) {
              callback($error, undefined)
            } else {
              /* @HINT: v1 API callbacks get a single result argument (which holds the error) */
              const v1Result = { error: $error }
              callback(v1Result)
            }
          }
        }
      })

      return writableStream
    }),
    destroy: jest.fn(function destroy (publicId, callback, options = {}) {
      const result = removeAsset(publicId)

      if (typeof callback === 'function') {
        callback(result)
      }

      return Promise.resolve(result)
    }),
    upload: jest.fn(function upload (filePath, options = {}, callback) {
      return new Promise((resolve, reject) => {
        try {
          const fileName = path.basename(String(filePath).replace(/\\/g, '/'))
          /* eslint-disable-next-line */
          const publicId = makePublicId(options.public_id || (options.use_filename ? fileName.replace(/\.[^.]+$/, '') : ''))
          const location = path.join(
            resolveFolderLocation(options.asset_folder || options.folder),
            fileName
          )

          fs.copyFileSync(filePath, location)

          const result = makeUploadResult(publicId, fileName, options)
          storeAsset(publicId, result, location)

          if (typeof callback === 'function') {
            callback(null, result)
          }

          resolve(result)
        } catch (error) {
          const $error = { message: error.message, http_code: 400 }

          if (typeof callback === 'function') {
            callback($error, undefined)
          }
          reject($error)
        }
      })
    })
  }

  Cloudinary.v2.config = Cloudinary.config
  Cloudinary.v2.url = Cloudinary.url
  Cloudinary.v2.image = Cloudinary.image
  Cloudinary.v2.api = Cloudinary.api

  Cloudinary.v2.uploader = {
    /* eslint-disable-next-line */
    upload_stream: Cloudinary.uploader.upload_stream,
    rename: jest.fn(function (fromPublicId, toPublicId, options = {}) {
      return new Promise((resolve, reject) => {
        if (!(fromPublicId in assetPublicIds)) {
          /* eslint-disable-next-line */
          return reject({ message: `Resource not found - ${fromPublicId}`, http_code: 404 })
        }

        /* eslint-disable-next-line */
        if ((toPublicId in assetPublicIds) && !options.overwrite) {
          /* eslint-disable-next-line */
          return reject({ message: `to_public_id ${toPublicId} already exists`, http_code: 400 })
        }

        const formerAsset = assetPublicIds[fromPublicId]
        const formerLocalPath = assetLocalPaths[fromPublicId]
        const extension = formerAsset.format ? `.${formerAsset.format}` : ''

        /* eslint-disable-next-line */
        const resourceType = options.resource_type || formerAsset.resource_type || 'image'

        assetPublicIds[toPublicId] = Object.assign({}, formerAsset, {
          /* eslint-disable-next-line */
          public_id: toPublicId,
          /* eslint-disable-next-line */
          resource_type: resourceType,
          type: options.type || formerAsset.type || 'upload',
          url: `http://res.cloudinary.com/${getCloudName()}/${resourceType}/upload/v${formerAsset.version}/${toPublicId}${extension}`,
          /* eslint-disable-next-line */
          secure_url: `https://res.cloudinary.com/${getCloudName()}/${resourceType}/upload/v${formerAsset.version}/${toPublicId}${extension}`,
          /* eslint-disable-next-line */
          display_name: toPublicId
        })
        assetLocalPaths[toPublicId] = formerLocalPath

        delete assetPublicIds[fromPublicId]
        delete assetLocalPaths[fromPublicId]

        resolve(assetPublicIds[toPublicId])
      })
    }),
    /* eslint-disable-next-line */
    unsigned_upload: jest.fn(function (filePath, upload_preset = 'folder', options = {}) {
      return Cloudinary.uploader.upload(filePath, options).then((result) => {
        /* eslint-disable-next-line */
        return Object.assign({}, result, { upload_preset })
      })
    }),
    /* eslint-disable-next-line */
    download_backedup_asset: jest.fn(function (assetId, versionId) {
      return `https://api.cloudinary.com/v1_1/${getCloudName()}/download_backup?asset_id=${assetId}&version_id=${versionId}`
    }),
    upload: Cloudinary.uploader.upload,
    /* @HINT: The v2 API has the signature `destroy(publicId, options, callback)` */
    destroy: jest.fn(function (publicId, options = {}, callback) {
      if (typeof options === 'function') {
        callback = options
        options = {}
      }

      const result = removeAsset(publicId)

      if (typeof callback === 'function') {
        callback(null, result)
      }

      return Promise.resolve(result)
    })
  }

  Cloudinary.uploader.__mocks = Object.assign(
    {},
    Cloudinary.v2.uploader,
    {
      uploadedFileExists: (publicId) => {
        return publicId in assetLocalPaths &&
          fs.existsSync(assetLocalPaths[publicId])
      }
    }
  )

  Cloudinary.uploader.__refresh = () => {
    Object.keys(assetPublicIds).forEach((publicId) => {
      delete assetPublicIds[publicId]
      delete assetLocalPaths[publicId]
    })

    configuration = getConfigurationFromEnvironment()

    if (fs.existsSync(__baseLocation)) {
      if (typeof fs.rmSync === 'function') {
        fs.rmSync(__baseLocation, { recursive: true, force: true })
      } else {
        fs.rmdirSync(__baseLocation, { recursive: true })
      }
    }
  }

  return Cloudinary
}
