/**
 * @jest-environment node
 */
import os from 'os'
import fs from 'fs'
import path from 'path'
import { provisionMockedNodeJSCloudinaryForTests } from '../index'
/* eslint-env jest */

/* @HINT: `cloudinary` isn't a dependency of this package, so we stand in for it with a virtual module */
jest.mock('cloudinary', () => ({
  v2: { real: true },
  config: () => ({ real: true })
}), { virtual: true })

describe('Tests for the `cloudinary` fake', () => {
  const { cloudinaryFake } = provisionMockedNodeJSCloudinaryForTests()
  const sourceFilePath = path.join(os.tmpdir(), 'mocklets-cloudinary-test.txt')

  beforeAll(() => {
    fs.writeFileSync(sourceFilePath, 'Hello World!')
  })

  afterAll(() => {
    fs.unlinkSync(sourceFilePath)
  })

  it('should replace the `cloudinary` package exports', () => {
    const cloudinary = require('cloudinary')

    expect(cloudinary.v2).toBe(cloudinaryFake.v2)
    expect(cloudinary.config).toBe(cloudinaryFake.config)
  })

  it('should have a working fake `config(...)` method', () => {
    const { v2: cloudinary } = require('cloudinary')

    expect(cloudinary.config().cloud_name).toBe('demo')

    cloudinary.config({ cloud_name: 'my-cloud', api_key: '1234' })

    expect(cloudinary.config('cloud_name')).toBe('my-cloud')
    expect(cloudinary.config()).toEqual({ cloud_name: 'my-cloud', api_key: '1234' })
    expect(cloudinary.config('secure', true)).toEqual(expect.objectContaining({ secure: true }))
    expect(cloudinary.url('sample', { format: 'jpg' })).toBe(
      'https://res.cloudinary.com/my-cloud/image/upload/sample.jpg'
    )
    expect(cloudinary.config).toHaveBeenCalledTimes(5)
  })

  it('should reset the configuration after each test case', () => {
    expect(require('cloudinary').v2.config('cloud_name')).toBe('demo')
  })

  it('should upload, rename and destroy assets', async () => {
    const { v2: cloudinary } = require('cloudinary')

    const uploaded = await cloudinary.uploader.upload(sourceFilePath, {
      public_id: 'greeting',
      folder: 'docs'
    })

    expect(uploaded).toEqual(expect.objectContaining({
      public_id: 'greeting',
      format: 'txt',
      asset_folder: 'docs',
      secure_url: expect.stringContaining('https://res.cloudinary.com/demo/raw/upload/')
    }))
    expect(cloudinaryFake.uploader.__mocks.uploadedFileExists('greeting')).toBe(true)

    const renamed = await cloudinary.uploader.rename('greeting', 'salutation')

    expect(renamed.public_id).toBe('salutation')
    await expect(cloudinary.api.resource('salutation')).resolves.toHaveProperty('public_id', 'salutation')
    await expect(cloudinary.uploader.rename('greeting', 'other')).rejects.toHaveProperty('http_code', 404)

    await expect(cloudinary.uploader.destroy('salutation')).resolves.toEqual({ result: 'ok' })
    await expect(cloudinary.uploader.destroy('salutation')).resolves.toEqual({ result: 'not found' })
    expect(cloudinaryFake.uploader.__mocks.uploadedFileExists('salutation')).toBe(false)
  })

  it('should upload from a stream', (done) => {
    const { v2: cloudinary } = require('cloudinary')

    const stream = cloudinary.uploader.upload_stream({ public_id: 'streamed', format: 'txt' }, (error, result) => {
      expect(error).toBe(null)
      expect(result.public_id).toBe('streamed')
      done()
    })

    stream.end('streamed content')
  })
})
