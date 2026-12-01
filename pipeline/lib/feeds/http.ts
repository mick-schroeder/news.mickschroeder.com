const USER_AGENT =
  "news-shuffle (+https://github.com/mick-schroeder/news.mickschroeder.com)"

const RETRY_DELAY = 2000

class HttpError extends Error {
  status: number
  constructor(url: string, status: number) {
    super(`${url} returned HTTP ${status}`)
    this.status = status
  }
}

function decodeXml(buffer: Buffer) {
  const head = buffer.subarray(0, 200).toString("latin1")
  const encoding =
    head.match(/<\?xml[^>]*encoding=["']([^"']+)/i)?.[1] || "utf-8"
  return new TextDecoder(encoding).decode(buffer)
}

async function request(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new HttpError(url, response.status)
  return response
}

// One retry for timeouts, network errors and 5xx.
async function fetchResponse(url: string, retryDelay: number) {
  try {
    return await request(url)
  } catch (error) {
    if (error instanceof HttpError && error.status < 500) throw error
    await new Promise((resolve) => setTimeout(resolve, retryDelay))
    return request(url)
  }
}

export async function fetchBody(
  url: string,
  format?: string,
  { retryDelay = RETRY_DELAY } = {}
): Promise<unknown> {
  const response = await fetchResponse(url, retryDelay)

  if (format === "json") {
    return response.json()
  }
  if (format === "xml") {
    return decodeXml(Buffer.from(await response.arrayBuffer()))
  }
  return response.text()
}
