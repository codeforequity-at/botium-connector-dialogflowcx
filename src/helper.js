const debug = require('debug')('botium-connector-dialogflowcx-helper')

const { GoogleAuth } = require('google-auth-library')

const { createOAuth2Client, validateOAuth2Caps } = require('./oauth2')

const GRPC_UNAUTHENTICATED = 16

const GRPC_ERROR_HINTS = {
  4: 'request timed out',
  5: 'project, agent or location not found, please check the project id, agent id and location',
  7: 'permission denied, please check the access rights of the credentials',
  14: 'service unavailable'
}

// requests a token with the same credentials as the client. Returns undefined if the token was granted,
// the error message of the token endpoint if it was rejected, and null if the reason can not be determined
const checkToken = async (sessionOpts = {}) => {
  try {
    if (sessionOpts.authClient) {
      await sessionOpts.authClient.getAccessToken()
    } else {
      await new GoogleAuth({
        credentials: sessionOpts.credentials,
        scopes: ['https://www.googleapis.com/auth/cloud-platform']
      }).getAccessToken()
    }
  } catch (err) {
    debug(`Token check failed: ${err && err.message}`)
    // the response is there only if the token endpoint answered
    return (err && err.response && err.response.data && err.message) || null
  }
}

module.exports.describeError = async (err, prefix, sessionOpts) => {
  const message = err && err.message
  if (err && err.code === GRPC_UNAUTHENTICATED) {
    const tokenError = await checkToken(sessionOpts)
    if (tokenError) {
      return `${prefix}: authentication failed, please check that the credentials are still valid. Original error: ${tokenError}`
    }
    if (tokenError === null) {
      return `${prefix}: authentication failed, and failed to retrieve the reason. Original error: ${message}`
    }
    return `${prefix}: request failed, the credentials are valid, the problem is elsewhere. Original error: ${message}`
  }
  if (err && GRPC_ERROR_HINTS[err.code]) {
    return `${prefix}: ${GRPC_ERROR_HINTS[err.code]}. Original error: ${message}`
  }
  return `${prefix}: ${message}`
}

module.exports.countList = async (client, fnc, params = {}) => {
  let nextPageToken
  let result = 0
  do {
    params = Object.assign({}, params, {
      pageToken: nextPageToken,
      pageSize: 2
    })
    const response = await client[fnc](params)
    result += response[0].length
    response[0] = `array length ${response[0].length}`
    nextPageToken = response[2]?.nextPageToken
  } while (nextPageToken)
  return result
}

module.exports.getList = async (client, fnc, params = {}, limit) => {
  let nextPageToken
  let result = []
  do {
    params = Object.assign({}, {
      pageToken: nextPageToken,
      pageSize: 100
    }, params)

    const response = await limit(() => client[fnc](params))
    result = result.concat(response[0])
    nextPageToken = response[2]?.nextPageToken
  } while (nextPageToken)

  return result
}

module.exports.isCommandPage = (pagePath) => {
  return pagePath.endsWith('/pages/END_SESSION') || pagePath.endsWith('/pages/PREVIOUS_PAGE') || pagePath.endsWith('/pages/CURRENT_PAGE') || pagePath.endsWith('/pages/START_PAGE') || pagePath.endsWith('/pages/END_FLOW') || pagePath.endsWith('/pages/END_FLOW_WITH_CANCELLATION') || pagePath.endsWith('/pages/END_FLOW_WITH_HUMAN_ESCALATION') || pagePath.endsWith('/pages/END_FLOW_WITH_FAILURE')
}

module.exports.targetCommand = (pagePath) => {
  if (pagePath.endsWith('/pages/END_SESSION')) {
    return 'End Session'
  }
  if (pagePath.endsWith('/pages/PREVIOUS_PAGE')) {
    return 'Previous Page'
  }
  if (pagePath.endsWith('/pages/CURRENT_PAGE')) {
    return 'Current Page'
  }
  if (pagePath.endsWith('/pages/START_PAGE')) {
    return 'Start Page'
  }
  if (pagePath.endsWith('/pages/END_FLOW')) {
    return 'End Flow'
  }
  if (pagePath.endsWith('/pages/END_FLOW_WITH_CANCELLATION')) {
    return 'End Flow With Cancellation'
  }
  if (pagePath.endsWith('/pages/END_FLOW_WITH_HUMAN_ESCALATION')) {
    return 'End Flow With Human Escalation'
  }
  if (pagePath.endsWith('/pages/END_FLOW_WITH_FAILURE')) {
    return 'End Flow With Failure'
  }
}

module.exports.authOpts = (caps) => {
  if (!caps) {
    return
  }

  if (caps.DIALOGFLOWCX_AUTH_MODE === 'OAuth2') {
    try {
      validateOAuth2Caps(caps)
      return {
        authClient: createOAuth2Client(caps)
      }
    } catch (err) {
      debug(`Error creating OAuth2 client: ${err.message}`)
    }
  } else {
    if (caps.DIALOGFLOWCX_CLIENT_EMAIL && caps.DIALOGFLOWCX_PRIVATE_KEY) {
      return {
        credentials: {
          client_email: caps.DIALOGFLOWCX_CLIENT_EMAIL,
          private_key: caps.DIALOGFLOWCX_PRIVATE_KEY
        }
      }
    }
  }
}
