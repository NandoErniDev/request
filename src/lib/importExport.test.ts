import { describe, expect, it } from 'vitest'
import type { Collection, Environment, SavedRequest } from '../types'
import { buildExport, exportToJson, importFromText, ImportError, EXPORT_FORMAT } from './importExport'

function collection(): Collection {
  return {
    id: 'col-1',
    name: 'Team API',
    folders: [{ id: 'fld-1', name: 'Users' }],
    createdAt: 1,
  }
}

function saved(collectionId: string): SavedRequest {
  return {
    id: 'req-1',
    name: 'List users',
    method: 'GET',
    url: 'https://api.example.com/users',
    params: [{ id: 'p1', key: 'page', value: '2', enabled: true }],
    headers: [{ id: 'p2', key: 'Accept', value: 'application/json', enabled: true }],
    body: { mode: 'json', json: '{"a":1}', text: '', formData: [{ id: 'p3', key: '', value: '', enabled: true }] },
    extracts: [{ id: 'x1', name: 'userId', path: 'data[0].id' }],
    collectionId,
    folderId: 'fld-1',
    createdAt: 1,
    updatedAt: 2,
  }
}

function environment(): Environment {
  return {
    id: 'env-1',
    name: 'Staging',
    variables: [
      { id: 'v1', key: 'baseUrl', value: 'https://api.example.com', secret: false },
      { id: 'v2', key: 'token', value: 'super-secret', secret: true },
    ],
  }
}

describe('native export', () => {
  it('writes a versioned bundle and never includes secret values', () => {
    const bundle = buildExport([collection()], [saved('col-1')], [environment()])
    expect(bundle.format).toBe(EXPORT_FORMAT)
    expect(bundle.collections[0].requests[0].folder).toBe('Users')
    expect(bundle.collections[0].requests[0].extracts).toEqual([{ name: 'userId', path: 'data[0].id' }])
    expect(bundle.environments[0].variables[1]).toEqual({ key: 'token', value: '', secret: true })
    expect(exportToJson(bundle)).not.toContain('super-secret')
  })

  it('round-trips through JSON back into fresh ids', () => {
    const bundle = buildExport([collection()], [saved('col-1')], [environment()])
    const result = importFromText(exportToJson(bundle))

    expect(result.collections).toHaveLength(1)
    expect(result.collections[0].name).toBe('Team API')
    expect(result.collections[0].folders[0].name).toBe('Users')
    expect(result.requests).toHaveLength(1)
    expect(result.requests[0].folderId).toBe(result.collections[0].folders[0].id)
    expect(result.requests[0].collectionId).toBe(result.collections[0].id)
    expect(result.requests[0].params[0].key).toBe('page')
    expect(result.environments[0].variables[1].secret).toBe(true)
  })
})

describe('postman import', () => {
  it('imports items, nested folders and JSON bodies', () => {
    const postman = {
      info: { name: 'Postman demo', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
      item: [
        {
          name: 'Health',
          request: { method: 'GET', url: 'https://api.example.com/health?verbose=1' },
        },
        {
          name: 'Users',
          item: [
            {
              name: 'Create user',
              request: {
                method: 'POST',
                header: [{ key: 'Accept', value: 'application/json' }],
                url: { raw: 'https://api.example.com/users', query: [] },
                body: { mode: 'raw', raw: '{"name":"Ada"}', options: { raw: { language: 'json' } } },
              },
            },
          ],
        },
      ],
    }

    const result = importFromText(JSON.stringify(postman))
    expect(result.source).toBe('Postman collection v2')
    expect(result.collections[0].name).toBe('Postman demo')
    expect(result.collections[0].folders.map((folder) => folder.name)).toEqual(['Users'])
    expect(result.requests).toHaveLength(2)

    const health = result.requests.find((request) => request.name === 'Health')
    expect(health?.url).toBe('https://api.example.com/health')
    expect(health?.params[0]).toMatchObject({ key: 'verbose', value: '1' })

    const created = result.requests.find((request) => request.name === 'Create user')
    expect(created?.method).toBe('POST')
    expect(created?.body.mode).toBe('json')
    expect(created?.body.json).toBe('{"name":"Ada"}')
    expect(created?.folderId).toBe(result.collections[0].folders[0].id)
  })

  it('skips disabled postman headers', () => {
    const result = importFromText(
      JSON.stringify({
        info: { name: 'Headers' },
        item: [
          {
            name: 'Ping',
            request: {
              method: 'GET',
              header: [
                { key: 'Accept', value: 'text/plain', disabled: true },
                { key: 'X-Trace', value: 'abc' },
              ],
              url: 'https://api.example.com/ping',
            },
          },
        ],
      }),
    )
    expect(result.requests[0].headers[0]).toMatchObject({ key: 'Accept', enabled: false })
    expect(result.requests[0].headers[1]).toMatchObject({ key: 'X-Trace', enabled: true })
  })
})

describe('import errors', () => {
  it('reports malformed JSON', () => {
    expect(() => importFromText('{not json')).toThrow(ImportError)
    expect(() => importFromText('{not json')).toThrow(/not valid JSON/)
  })

  it('reports an unrecognised document', () => {
    expect(() => importFromText('{"hello":"world"}')).toThrow(/Unrecognised file/)
    expect(() => importFromText('[]')).toThrow(/collection object/)
  })
})
