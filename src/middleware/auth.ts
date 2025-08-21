import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key-change-in-production'

export function authMiddleware(headers: Record<string, string | undefined>) {
  const authHeader = headers.authorization
  
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('No token provided')
  }

  const token = authHeader.substring(7)
  
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any
    return {
      userId: decoded.userId,
      username: decoded.username
    }
  } catch (error) {
    throw new Error('Invalid token')
  }
}