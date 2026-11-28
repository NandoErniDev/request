import type { RequestBody } from '../types'

export interface BuiltBody {
  body: BodyInit | undefined
  contentType: string | null
  warnings: string[]
  fields: number
}

/**
 * Builds the fetch body for the selected mode. Content types here are defaults;
 * a user-supplied Content-Type header still wins unless the body is form-data,
 * where the browser must set the multipart boundary itself.
 */
export function buildRequestBody(requestBody: RequestBody): BuiltBody {
  switch (requestBody.mode) {
    case 'none':
      return { body: undefined, contentType: null, warnings: [], fields: 0 }

    case 'json': {
      const text = requestBody.json
      if (!text.trim()) return { body: undefined, contentType: null, warnings: [], fields: 0 }
      const warnings: string[] = []
      try {
        JSON.parse(text)
      } catch (error) {
        warnings.push(
          `The body is not valid JSON (${(error as Error).message}). It will be sent exactly as written.`,
        )
      }
      return { body: text, contentType: 'application/json', warnings, fields: 1 }
    }

    case 'text': {
      const text = requestBody.text
      if (!text.trim()) return { body: undefined, contentType: null, warnings: [], fields: 0 }
      return { body: text, contentType: 'text/plain;charset=UTF-8', warnings: [], fields: 1 }
    }

    case 'form-data': {
      const form = new FormData()
      let fields = 0
      for (const pair of requestBody.formData) {
        if (!pair.enabled) continue
        const key = pair.key.trim()
        if (!key) continue
        form.append(key, pair.value)
        fields += 1
      }
      if (fields === 0) {
        return {
          body: undefined,
          contentType: null,
          warnings: ['No form-data fields are enabled, so the request is sent without a body.'],
          fields,
        }
      }
      return { body: form, contentType: null, warnings: [], fields }
    }
  }
}
