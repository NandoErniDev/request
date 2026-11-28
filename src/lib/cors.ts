export interface RequestFailure {
  title: string
  summary: string
  causes: string[]
  actions: string[]
  detail: string
  cancelled: boolean
}

function isAbort(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: string }).name === 'AbortError'
  )
}

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return host === 'localhost' || host.startsWith('127.') || host === '[::1]' || host === '::1' || host === '0.0.0.0'
}

/**
 * Turns a fetch rejection into an explanation a user can act on. The browser
 * hides the real reason behind a generic TypeError for policy and network
 * failures, so this explains the likely causes instead of guessing one.
 */
export function explainFetchFailure(
  error: unknown,
  context: { url: string; method: string },
): RequestFailure {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)

  if (isAbort(error)) {
    return {
      title: 'Request cancelled',
      summary: 'You stopped this request before the response arrived.',
      causes: [],
      actions: ['Send again when you are ready.'],
      detail,
      cancelled: true,
    }
  }

  let target: URL | null = null
  try {
    target = new URL(context.url)
  } catch {
    target = null
  }

  const pageOrigin = typeof window !== 'undefined' ? window.location.origin : 'this page'
  const pageIsSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
  const causes: string[] = []

  if (pageIsSecure && target?.protocol === 'http:') {
    causes.push(
      `Mixed content: this page is served over HTTPS and ${target.host} only speaks HTTP, so the browser blocked it before sending.`,
    )
  }

  if (target && isLoopbackHost(target.hostname) && pageIsSecure) {
    causes.push(
      `${target.hostname} only exists on your own machine. A page loaded from ${pageOrigin} cannot reach your localhost from the browser.`,
    )
  }

  causes.push(
    `${target?.origin ?? 'The server'} did not return an Access-Control-Allow-Origin header that allows ${pageOrigin}. Browsers hide the whole response — status, headers and body — when that header is missing.`,
    'A preflight failed. A custom header, a non-simple Content-Type such as application/json, or PUT/PATCH/DELETE makes the browser send an OPTIONS request first; the server must answer it with the right Access-Control-Allow-Methods and Access-Control-Allow-Headers.',
    'The server was unreachable: DNS failure, refused connection, TLS certificate problem, or you are offline.',
  )

  return {
    title: 'The browser blocked the response',
    summary:
      'The request was sent, but the browser did not hand the response to this page. For cross-origin APIs this is almost always a CORS policy; the server has to allow browser clients explicitly.',
    causes,
    actions: [
      'Check the API documentation for browser (CORS) support and use an endpoint that sends Access-Control-Allow-Origin.',
      'If the API has no CORS support, put a proxy you control in front of it. This app intentionally does not proxy requests for you, and adding a public proxy would expose your traffic.',
      'For a local API, start it on localhost and open this app on localhost too, or enable CORS in the server.',
      'A desktop HTTP client can make requests the browser forbids because it is not bound by CORS.',
    ],
    detail,
    cancelled: false,
  }
}
