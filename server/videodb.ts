/**
 * VideoDB Service — connection management, collections, capture sessions, token generation.
 * Mirrors the original chess-lens Electron app's videodb.service.ts adapted for our Express backend.
 */

import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const videodb = require('videodb')
const { connect } = videodb
type Connection = ReturnType<typeof connect>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Collection = any

interface CachedConnection {
  connection: Connection
  apiKey: string
  defaultCollection?: Collection
}

let cachedConnection: CachedConnection | null = null

export class VideoDBService {
  private apiKey: string
  private baseUrl?: string
  private collectionId?: string

  constructor(apiKey: string, baseUrl?: string, collectionId?: string) {
    this.apiKey = apiKey
    this.baseUrl = baseUrl
    this.collectionId = collectionId
  }

  getApiKey(): string {
    return this.apiKey
  }

  setCollectionId(collectionId: string): void {
    this.collectionId = collectionId
  }

  getCollectionId(): string | undefined {
    return this.collectionId
  }

  private getConnection(): Connection {
    if (cachedConnection && cachedConnection.apiKey === this.apiKey) {
      return cachedConnection.connection
    }
    console.log('[videodb] Creating new connection')
    const connection = this.baseUrl
      ? connect({ apiKey: this.apiKey, baseUrl: this.baseUrl })
      : connect({ apiKey: this.apiKey })
    cachedConnection = { connection, apiKey: this.apiKey }
    return connection
  }

  private async getDefaultCollection(): Promise<Collection> {
    const conn = this.getConnection()
    if (this.collectionId) {
      return conn.getCollection(this.collectionId)
    }
    if (cachedConnection && cachedConnection.defaultCollection) {
      return cachedConnection.defaultCollection
    }
    const collection = await conn.getCollection()
    if (cachedConnection) {
      cachedConnection.defaultCollection = collection
    }
    return collection
  }

  async verifyApiKey(): Promise<boolean> {
    try {
      const conn = this.getConnection()
      await conn.getCollection()
      console.log('[videodb] API key verified')
      return true
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      console.error('[videodb] API key verification failed:', msg)
      return false
    }
  }

  async findOrCreateChessLensCollection(): Promise<string> {
    const conn = this.getConnection()
    const COLLECTION_NAME = 'Chess Lens Recordings'

    try {
      const collections = await conn.getCollections()
      for (const collection of collections) {
        if (collection.name === COLLECTION_NAME) {
          console.log('[videodb] Found existing collection:', collection.id)
          return collection.id
        }
      }

      console.log('[videodb] Creating Chess Lens Recordings collection...')
      const newCollection = await conn.createCollection(
        COLLECTION_NAME,
        'Chess game recordings from Chess Lens app',
        false,
      )
      console.log('[videodb] Created collection:', newCollection.id)
      return newCollection.id
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      console.error('[videodb] Failed to find/create collection:', msg)
      throw error
    }
  }

  async createSessionToken(expiresIn: number = 86400): Promise<{
    sessionToken: string
    expiresIn: number
    expiresAt: number
  }> {
    const conn = this.getConnection()
    const sessionToken = await conn.generateClientToken(expiresIn)
    const expiresAt = Math.floor(Date.now() / 1000) + expiresIn
    return { sessionToken, expiresIn, expiresAt }
  }

  async createCaptureSession(endUserId: string, metadata?: Record<string, unknown>): Promise<{
    sessionId: string
    collectionId: string
    endUserId: string
    status: string
  }> {
    const conn = this.getConnection()
    const collection = await conn.getCollection(this.collectionId)

    const sessionOptions: { endUserId: string; metadata?: Record<string, unknown> } = { endUserId }
    if (metadata) sessionOptions.metadata = metadata

    const session = await collection.createCaptureSession(sessionOptions)
    console.log('[videodb] Capture session created:', session.id)
    return {
      sessionId: session.id,
      collectionId: collection.id,
      endUserId,
      status: 'created',
    }
  }

  async getVideo(videoId: string) {
    const collection = await this.getDefaultCollection()
    return collection.getVideo(videoId)
  }

  /**
   * Generate text via VideoDB's generateText API — used for coaching generation.
   */
  async generateCoachingText(
    prompt: string,
    modelName: 'basic' | 'pro' | 'ultra' = 'pro',
    responseType: 'text' | 'json' = 'text',
    timeoutMs = 30000,
  ): Promise<string | null> {
    const collection = await this.getDefaultCollection()

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`generateCoachingText timed out after ${timeoutMs}ms`)), timeoutMs),
    )

    try {
      const result = await Promise.race([
        collection.generateText(prompt, modelName, responseType),
        timeoutPromise,
      ])

      // Handle async job with output_url polling
      const extractOutputUrl = (obj: Record<string, unknown>): string | null => {
        if (typeof obj.output_url === 'string') return obj.output_url
        const data = obj.data as Record<string, unknown> | undefined
        if (data && typeof data.output_url === 'string') return data.output_url
        return null
      }

      const pollOutputUrl = async (url: string): Promise<string | null> => {
        const POLL_INTERVAL_MS = 3000
        const deadline = Date.now() + timeoutMs

        while (Date.now() < deadline) {
          await new Promise(r => setTimeout(r, POLL_INTERVAL_MS))
          try {
            const res = await fetch(url, { headers: { 'x-access-token': this.apiKey } })
            const pollData = await res.json() as Record<string, unknown>
            const status = (pollData.status as string | undefined)?.toLowerCase()
            if (status === 'processing' || status === 'in progress') continue
            if (pollData.success === false) return null

            const inner =
              (pollData.response as Record<string, unknown> | undefined)?.data as Record<string, unknown> | undefined
              ?? pollData.data as Record<string, unknown> | undefined
              ?? pollData
            return (inner.output as string | undefined) || (inner.text as string | undefined) || null
          } catch {
            continue
          }
        }
        return null
      }

      // Async path
      if (result !== null && result !== undefined && typeof result === 'object') {
        const obj = result as Record<string, unknown>
        const outputUrl = extractOutputUrl(obj)
        if (outputUrl) {
          const polledText = await Promise.race([pollOutputUrl(outputUrl), timeoutPromise])
          return polledText ?? null
        }
      }

      // Sync path
      let text: string
      if (typeof result === 'string') {
        text = result
      } else if (result !== null && result !== undefined) {
        const obj = result as Record<string, unknown>
        if ('say_this' in obj || 'ask_this' in obj) {
          text = JSON.stringify(obj)
        } else {
          text = (obj.output as string) || (obj.text as string) ||
                 ((obj.data as Record<string, unknown>)?.text as string) || JSON.stringify(obj)
        }
      } else {
        text = ''
      }

      if (!text) return null
      return typeof text === 'string' ? text.trim() : JSON.stringify(text)
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      console.error('[videodb] generateCoachingText failed:', msg)
      return null
    }
  }

  static clearCache(): void {
    cachedConnection = null
  }
}

export function createVideoDBService(apiKey: string, baseUrl?: string, collectionId?: string): VideoDBService {
  return new VideoDBService(apiKey, baseUrl, collectionId)
}
