import crypto from 'crypto'
import type { RequestHandler } from 'express'
import { Room } from '../models/Room'

// token -> who it was issued to. Held in memory, so a server restart clears it.
const grants = new Map<string, { roomId: string; socketId: string }>()

export function revokeInterviewerToken(socketId: string) {
  for (const [token, grant] of grants) {
    if (grant.socketId === socketId) grants.delete(token)
  }
}

export function issueInterviewerToken(roomId: string, socketId: string): string {
  revokeInterviewerToken(socketId)
  const token = crypto.randomBytes(32).toString('hex')
  grants.set(token, { roomId, socketId })
  return token
}

export const requireInterviewer: RequestHandler = async (req, res, next) => {
  try {
    const token = req.get('authorization')?.replace(/^Bearer /, '')
    const grant = token ? grants.get(token) : undefined
    if (!grant) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Rejoin the room as interviewer.' })
    }

    const room = grant.roomId === req.params.roomId ? await Room.findOne({ roomId: grant.roomId }) : null
    const stillInterviewer = room?.participants.some(
      (p) => p.socketId === grant.socketId && p.role === 'Interviewer'
    )
    if (!stillInterviewer) {
      return res.status(403).json({ error: 'FORBIDDEN', message: 'Only this room\'s interviewer can do that.' })
    }

    res.locals.room = room
    next()
  } catch (error) {
    next(error)
  }
}