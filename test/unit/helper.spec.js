const assert = require('chai').assert
const crypto = require('crypto')
const { describeError } = require('../../src/helper')

const grpcError = (code, message) => Object.assign(new Error(message), { code })

describe('helper.describeError', function () {
  it('should explain a token endpoint rejection on UNAUTHENTICATED', async function () {
    const authClient = {
      getAccessToken: async () => {
        throw Object.assign(new Error('invalid_grant: account not found'), { response: { data: { error: 'invalid_grant' } } })
      }
    }
    const message = await describeError(grpcError(16, '16 UNAUTHENTICATED: generic'), 'Cannot send', { authClient })
    assert.equal(message, 'Cannot send: authentication failed, please check that the credentials are still valid. Original error: invalid_grant: account not found')
  })

  it('should say so if the reason can not be retrieved', async function () {
    const authClient = {
      getAccessToken: async () => {
        throw new Error('getaddrinfo ENOTFOUND oauth2.googleapis.com')
      }
    }
    const message = await describeError(grpcError(16, '16 UNAUTHENTICATED: generic'), 'Cannot send', { authClient })
    assert.equal(message, 'Cannot send: authentication failed, and failed to retrieve the reason. Original error: 16 UNAUTHENTICATED: generic')
  })

  it('should say the credentials are valid if the token is granted', async function () {
    const authClient = { getAccessToken: async () => ({ token: 'token' }) }
    const message = await describeError(grpcError(16, '16 UNAUTHENTICATED: generic'), 'Cannot send', { authClient })
    assert.equal(message, 'Cannot send: request failed, the credentials are valid, the problem is elsewhere. Original error: 16 UNAUTHENTICATED: generic')
  })

  it('should use the real token endpoint answer for an unknown service account', async function () {
    this.timeout(30000)
    const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
    const credentials = { client_email: 'nobody@nowhere.iam.gserviceaccount.com', private_key: privateKey }
    const message = await describeError(grpcError(16, '16 UNAUTHENTICATED: generic'), 'Cannot send', { credentials })
    assert.include(message, 'authentication failed, please check that the credentials are still valid. Original error: invalid_grant')
  })

  it('should add a hint for other known gRPC codes', async function () {
    assert.equal(await describeError(grpcError(7, '7 PERMISSION_DENIED: x'), 'Failed'), 'Failed: permission denied, please check the access rights of the credentials. Original error: 7 PERMISSION_DENIED: x')
    assert.include(await describeError(grpcError(5, '5 NOT_FOUND: x'), 'Failed'), 'Original error: 5 NOT_FOUND: x')
  })

  it('should keep the original message for unknown errors', async function () {
    assert.equal(await describeError(new Error('boom'), 'Failed'), 'Failed: boom')
    assert.equal(await describeError(grpcError(3, '3 INVALID_ARGUMENT: x'), 'Failed'), 'Failed: 3 INVALID_ARGUMENT: x')
  })
})
