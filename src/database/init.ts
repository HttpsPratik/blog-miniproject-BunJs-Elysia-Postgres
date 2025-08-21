import postgres from 'postgres'

// Database connection
const sql = postgres(process.env.DATABASE_URL || 'postgres://postgres:admin@localhost:5432/blog')

export async function initDB() {
  try {
    console.log('🔄 Initializing database...')

    // Create users table
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `

    // Check if posts table needs migration
    try {
      await sql`SELECT user_id FROM posts LIMIT 1`
      console.log('✅ Posts table already has user_id column')
    } catch (error) {
      console.log('🔄 Migrating posts table to use user_id...')
      
      // Drop and recreate posts table with correct structure
      await sql`DROP TABLE IF EXISTS comments CASCADE`
      await sql`DROP TABLE IF EXISTS posts CASCADE`
      
      // Create posts table with user_id reference
      await sql`
        CREATE TABLE posts (
          id SERIAL PRIMARY KEY,
          title VARCHAR(200) NOT NULL,
          content TEXT NOT NULL,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `
    }

    // Create comments table
    await sql`
      CREATE TABLE IF NOT EXISTS comments (
        id SERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        post_id INTEGER REFERENCES posts(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `

    // Insert sample data if tables are empty
    const existingUsers = await sql`SELECT COUNT(*) as count FROM users`
    const existingPosts = await sql`SELECT COUNT(*) as count FROM posts`
    
    if (existingUsers[0]?.count === '0') {
      // Create sample user (password: "password123")
      await sql`
        INSERT INTO users (username, email, password_hash) VALUES 
        ('admin', 'admin@blog.com', '$2b$10$rQZ9YmXf3zKjKgGvw1cjouXYzGt.fK8YhYw3zRz8VjU3zEf4xqtAW'),
        ('john', 'john@blog.com', '$2b$10$rQZ9YmXf3zKjKgGvw1cjouXYzGt.fK8YhYw3zRz8VjU3zEf4xqtAW')
      `
      console.log('👥 Sample users inserted (password: password123)')
    }

    if (existingPosts[0]?.count === '0') {
      await sql`
        INSERT INTO posts (title, content, user_id) VALUES 
        ('Welcome to our Blog!', 'This is the first blog post created with Bun, Elysia, and PostgreSQL.', 1),
        ('Getting Started', 'Learn how to build APIs with modern tools.', 2)
      `
      console.log('📝 Sample posts inserted')
    }

    console.log('✅ Database initialized successfully')
  } catch (error) {
    console.error('❌ Database initialization failed:', error)
    console.log('💡 Make sure PostgreSQL is running on localhost:5432')
    console.log('💡 Default connection: postgres://postgres:admin@localhost:5432/blog')
    
  }
}

export { sql }