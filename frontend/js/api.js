(() => {
  const baseUrl = (
    window.SQL_INSIGHTS_API_BASE_URL || 'http://127.0.0.1:5000'
  ).replace(/\/+$/, '');

  class APIError extends Error {
    constructor(message, { code = 'api_error', status = null } = {}) {
      super(message);
      this.name = 'SQLInsightsAPIError';
      this.code = code;
      this.status = status;
    }
  }

  async function request(method, path, body) {
    const options = {
      method,
      credentials: 'include',
      headers: { Accept: 'application/json' },
    };

    if (body !== undefined) {
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        options.body = body;
      } else {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
      }
    }

    let response;
    try {
      const endpoint = String(path).replace(/^\/+/, '');
      response = await fetch(`${baseUrl}/${endpoint}`, options);
    } catch {
      throw new APIError(
        'Cannot reach the Flask API. Check that it is running and allows this frontend origin.',
        { code: 'network_error' }
      );
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new APIError('The Flask API returned an invalid JSON response.', {
        code: 'invalid_json_response',
        status: response.status,
      });
    }

    if (!response.ok) {
      const apiError = payload && typeof payload === 'object' ? payload.error : null;
      throw new APIError(
        typeof apiError?.message === 'string'
          ? apiError.message
          : `The Flask API request failed with HTTP ${response.status}.`,
        {
          code: typeof apiError?.code === 'string' ? apiError.code : 'http_error',
          status: response.status,
        }
      );
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      !Object.prototype.hasOwnProperty.call(payload, 'data')
    ) {
      throw new APIError('The Flask API returned an unexpected response.', {
        code: 'invalid_response',
        status: response.status,
      });
    }

    return payload.data;
  }

  window.SQLInsightsAPI = Object.freeze({
    baseUrl,
    get: path => request('GET', path),
    post: (path, body) => request('POST', path, body),
    delete: path => request('DELETE', path),
    APIError,
  });
})();
