
import { Elysia, t } from 'elysia'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { sql } from '../database/init'

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key-change-in-production'

export const authRoutes = new Elysia({ prefix: '/auth' })
  // Register new user
  .post('/register', async ({ body }) => {
    try {
      const { username, email, password } = body
      
      // Check if user already exists
      const existingUser = await sql`
        SELECT id FROM users WHERE username = ${username} OR email = ${email}
      `
      
      if (existingUser.length > 0) {
        return { error: 'Username or email already exists' }
      }

      // Hash password and create user
      const passwordHash = await bcrypt.hash(password, 10)
      const users = await sql`
        INSERT INTO users (username, email, password_hash)
        VALUES (${username}, ${email}, ${passwordHash})
        RETURNING id, username, email, created_at
      `

      const user = users[0]
      if (!user) {
        return { error: 'Failed to create user' }
      }

      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id, username: user.username },
        JWT_SECRET,
        { expiresIn: '7d' }
      )

      return { 
        message: 'User registered successfully!',
        user,
        token
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Registration failed', details: errorMessage }
    }
  }, {
    body: t.Object({
      username: t.String({ minLength: 3, maxLength: 50 }),
      email: t.String({ format: 'email' }),
      password: t.String({ minLength: 6 })
    })
  })

  // Login user
  .post('/login', async ({ body }) => {
    try {
      const { username, password } = body
      
      // Find user by username
      const users = await sql`
        SELECT id, username, email, password_hash, created_at 
        FROM users 
        WHERE username = ${username}
      `
      
      const user = users[0]
      if (!user) {
        return { error: 'Invalid username or password' }
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password_hash)
      if (!isValidPassword) {
        return { error: 'Invalid username or password' }
      }

      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id, username: user.username },
        JWT_SECRET,
        { expiresIn: '7d' }
      )

      return { 
        message: 'Login successful!',
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          created_at: user.created_at
        },
        token
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Login failed', details: errorMessage }
    }
  }, {
    body: t.Object({
      username: t.String(),
      password: t.String()
    })
  })

  // Get current user info (requires token)
  .get('/me', async ({ headers }) => {
    try {
      const authHeader = headers.authorization
      if (!authHeader?.startsWith('Bearer ')) {
        return { error: 'No token provided' }
      }

      const token = authHeader.substring(7)
      const decoded = jwt.verify(token, JWT_SECRET) as any
      
      const users = await sql`
        SELECT id, username, email, created_at 
        FROM users 
        WHERE id = ${decoded.userId}
      `

      const user = users[0]
      if (!user) {
        return { error: 'User not found' }
      }

      return { user }
    } catch (error) {
      return { error: 'Invalid token' }
    }
  })