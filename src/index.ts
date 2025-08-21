
import { Elysia, t } from 'elysia'
import { cors } from '@elysiajs/cors'
import { swagger } from '@elysiajs/swagger'
import { sql, initDB } from './database/init'
import { authRoutes } from './routes/auth'
import { authMiddleware } from './middleware/auth'

await initDB()

const app = new Elysia()
  .use(cors())
  .use(swagger({
    documentation: {
      info: {
        title: 'Blog API',
        version: '1.0.0',
        description: 'Blog API with Bun + Elysia + PostgreSQL + JWT Auth'
      }
    }
  }))
  .get('/', () => ({ 
    message: 'Blog API with Authentication is running!',
    database: 'PostgreSQL',
    auth: 'JWT',
    endpoints: {
      register: 'POST /auth/register - Register new user',
      login: 'POST /auth/login - Login user',
      me: 'GET /auth/me - Get current user (requires token)',
      posts: 'GET /posts - Get all posts',
      createPost: 'POST /posts - Create new post (requires token)',
      getPost: 'GET /posts/:id - Get single post',
      updatePost: 'PUT /posts/:id - Update post (requires token)',
      deletePost: 'DELETE /posts/:id - Delete post (requires token)',
      docs: '/swagger'
    }
  }))
  
  .use(authRoutes)
  
  
  .get('/posts', async ({ query }: { query: Record<string, string | undefined> }) => {
    try {
      const search = query.search || ''
      
      let posts
      if (search) {
        
        posts = await sql`
          SELECT p.id, p.title, p.content, u.username as author, p.created_at, p.updated_at 
          FROM posts p
          JOIN users u ON p.user_id = u.id
          WHERE p.title ILIKE ${'%' + search + '%'} OR p.content ILIKE ${'%' + search + '%'}
          ORDER BY p.created_at DESC
        `
      } else {
        posts = await sql`
          SELECT p.id, p.title, p.content, u.username as author, p.created_at, p.updated_at 
          FROM posts p
          JOIN users u ON p.user_id = u.id
          ORDER BY p.created_at DESC
        `
      }
      
      return {
        posts,
        total: posts.length,
        search: search || null
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to fetch posts', details: errorMessage }
    }
  })
  
  
  .get('/posts/:id', async ({ params }: { params: { id: string } }) => {
    try {
      const id = parseInt(params.id)
      
      if (isNaN(id)) {
        return { error: 'Invalid post ID' }
      }
      
      const posts = await sql`
        SELECT p.id, p.title, p.content, u.username as author, p.created_at, p.updated_at 
        FROM posts p
        JOIN users u ON p.user_id = u.id
        WHERE p.id = ${id}
      `
      
      const post = posts[0]
      if (!post) {
        return { error: 'Post not found' }
      }

      
      const comments = await sql`
        SELECT c.id, c.content, u.username as author, c.created_at
        FROM comments c
        JOIN users u ON c.user_id = u.id
        WHERE c.post_id = ${id}
        ORDER BY c.created_at ASC
      `
      
      return { 
        post: {
          ...post,
          comments
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to fetch post', details: errorMessage }
    }
  })
  
  
  .post('/posts', async ({ body, headers }: { body: any, headers: Record<string, string | undefined> }) => {
    try {
      // Authenticate user
      const auth = authMiddleware(headers)
      const { title, content } = body
      
      const posts = await sql`
        INSERT INTO posts (title, content, user_id)
        VALUES (${title}, ${content}, ${auth.userId})
        RETURNING id, title, content, created_at, updated_at
      `
      
      const newPost = posts[0]
      if (!newPost) {
        return { error: 'Failed to create post' }
      }
      
      return { 
        message: 'Post created successfully!',
        post: {
          ...newPost,
          author: auth.username
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to create post', details: errorMessage }
    }
  }, {
    body: t.Object({
      title: t.String({ minLength: 1 }),
      content: t.String({ minLength: 1 })
    })
  })
  
  
  .put('/posts/:id', async ({ params, body, headers }: { params: { id: string }, body: any, headers: Record<string, string | undefined> }) => {
    try {
      const auth = authMiddleware(headers)
      const id = parseInt(params.id)
      const { title, content } = body
      
      if (isNaN(id)) {
        return { error: 'Invalid post ID' }
      }
      
      const posts = await sql`
        UPDATE posts 
        SET title = ${title}, content = ${content}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ${id} AND user_id = ${auth.userId}
        RETURNING id, title, content, created_at, updated_at
      `
      
      const updatedPost = posts[0]
      if (!updatedPost) {
        return { error: 'Post not found or you are not the author' }
      }
      
      return { 
        message: 'Post updated successfully!',
        post: {
          ...updatedPost,
          author: auth.username
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to update post', details: errorMessage }
    }
  }, {
    body: t.Object({
      title: t.String({ minLength: 1 }),
      content: t.String({ minLength: 1 })
    })
  })
  
 
  .delete('/posts/:id', async ({ params, headers }: { params: { id: string }, headers: Record<string, string | undefined> }) => {
    try {
      const auth = authMiddleware(headers)
      const id = parseInt(params.id)
      
      if (isNaN(id)) {
        return { error: 'Invalid post ID' }
      }
      
      const posts = await sql`
        DELETE FROM posts 
        WHERE id = ${id} AND user_id = ${auth.userId}
        RETURNING id, title
      `
      
      const deletedPost = posts[0]
      if (!deletedPost) {
        return { error: 'Post not found or you are not the author' }
      }
      
      return { 
        message: 'Post deleted successfully!',
        deletedPost
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to delete post', details: errorMessage }
    }
  })
  
  
  .post('/posts/:id/comments', async ({ params, body, headers }: { params: { id: string }, body: any, headers: Record<string, string | undefined> }) => {
    try {
      const auth = authMiddleware(headers)
      const postId = parseInt(params.id)
      const { content } = body
      
      if (isNaN(postId)) {
        return { error: 'Invalid post ID' }
      }

     
      const posts = await sql`SELECT id FROM posts WHERE id = ${postId}`
      if (posts.length === 0) {
        return { error: 'Post not found' }
      }
      
      const comments = await sql`
        INSERT INTO comments (content, user_id, post_id)
        VALUES (${content}, ${auth.userId}, ${postId})
        RETURNING id, content, created_at
      `
      
      const newComment = comments[0]
      if (!newComment) {
        return { error: 'Failed to create comment' }
      }
      
      return { 
        message: 'Comment added successfully!',
        comment: {
          ...newComment,
          author: auth.username
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to add comment', details: errorMessage }
    }
  }, {
    body: t.Object({
      content: t.String({ minLength: 1 })
    })
  })

  
  .delete('/comments/:id', async ({ params, headers }: { params: { id: string }, headers: Record<string, string | undefined> }) => {
    try {
      const auth = authMiddleware(headers)
      const commentId = parseInt(params.id)
      
      if (isNaN(commentId)) {
        return { error: 'Invalid comment ID' }
      }
      
      const comments = await sql`
        DELETE FROM comments 
        WHERE id = ${commentId} AND user_id = ${auth.userId}
        RETURNING id, content
      `
      
      const deletedComment = comments[0]
      if (!deletedComment) {
        return { error: 'Comment not found or you are not the author' }
      }
      
      return { 
        message: 'Comment deleted successfully!',
        deletedComment
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      return { error: 'Failed to delete comment', details: errorMessage }
    }
  })
  
  .listen(3000)

