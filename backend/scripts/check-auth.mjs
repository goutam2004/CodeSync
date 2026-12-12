import { io } from 'socket.io-client'

const BASE = process.env.BASE_URL || 'http://localhost:3000'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const createRoom = async () => (await (await fetch(`${BASE}/api/rooms`, { method: 'POST' })).json()).roomId

async function join(roomId, displayName) {
  const socket = io(BASE, { transports: ['websocket'] })
  const ack = await new Promise((resolve) => socket.emit('join-room', { roomId, displayName }, resolve))
  return { socket, ack }
}

async function check(label, roomId, token, expected) {
  const res = await fetch(`${BASE}/api/rooms/${roomId}/review`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const ok = res.status === expected
  if (!ok) process.exitCode = 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: got ${res.status}, expected ${expected}`)
}

const roomA = await createRoom()
const roomB = await createRoom()
const interviewer = await join(roomA, 'Interviewer')
const candidate = await join(roomA, 'Candidate')
const other = await join(roomB, 'Other interviewer')
const token = interviewer.ack.interviewerToken

await check('interviewer', roomA, token, 200)
await check('no token', roomA, undefined, 401)
await check('made-up token', roomA, 'abc123', 401)
await check("another room's interviewer", roomA, other.ack.interviewerToken, 403)
const leaked = candidate.ack.interviewerToken
console.log(`${leaked ? 'FAIL' : 'PASS'}  candidate received no token`)
if (leaked) process.exitCode = 1

interviewer.socket.disconnect()
await sleep(500)
await check('token after disconnect', roomA, token, 401)

candidate.socket.disconnect()
other.socket.disconnect()