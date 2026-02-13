import { Router, Response } from 'express';
import { query } from '../config/database';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';

const router = Router();

// 取得貼文列表
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user!;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const offset = (page - 1) * limit;

    let whereClause: string;
    let params: any[];

    if (user.role === 'admin') {
      whereClause = '1=1';
      params = [limit, offset];
    } else if (user.group_id) {
      whereClause = `(p.visibility = 'public' OR (p.visibility = 'group' AND ($1 = ANY(p.visible_groups) OR p.author_id IN (SELECT id FROM users WHERE group_id = $1))))`;
      params = [user.group_id, limit, offset];
    } else {
      whereClause = `p.visibility = 'public'`;
      params = [limit, offset];
    }

    const paramOffset = user.group_id && user.role !== 'admin' ? 2 : 1;

    const result = await query(`
      SELECT p.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role,
        (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count
      FROM posts p
      JOIN users u ON u.id = p.author_id
      WHERE ${whereClause}
      ORDER BY p.is_pinned DESC, p.created_at DESC
      LIMIT $${paramOffset} OFFSET $${paramOffset + 1}
    `, params);

    res.json(result.rows);
  } catch (err) {
    console.error('Get posts error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 建立貼文
router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { title, content, imageUrl, visibility, visibleGroups } = req.body;
    const user = req.user!;

    if (!title || !content) {
      return res.status(400).json({ error: '請輸入標題和內容' });
    }

    const vis = visibility || 'group';
    let groups: number[] = [];

    if (vis === 'group') {
      if (visibleGroups && visibleGroups.length > 0) {
        groups = visibleGroups;
      } else if (user.group_id) {
        groups = [user.group_id];
      }
    }

    const result = await query(
      `INSERT INTO posts (author_id, title, content, image_url, visibility, visible_groups)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [user.id, title, content, imageUrl || null, vis, groups]
    );

    // 回傳包含作者資訊的貼文
    const post = await query(
      `SELECT p.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
       FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = $1`,
      [result.rows[0].id]
    );

    res.status(201).json(post.rows[0]);
  } catch (err) {
    console.error('Create post error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得單一貼文及留言
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const postResult = await query(
      `SELECT p.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
       FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = $1`,
      [id]
    );

    if (postResult.rows.length === 0) {
      return res.status(404).json({ error: '貼文不存在' });
    }

    const comments = await query(
      `SELECT c.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
       FROM comments c JOIN users u ON u.id = c.author_id
       WHERE c.post_id = $1 ORDER BY c.created_at ASC`,
      [id]
    );

    res.json({
      ...postResult.rows[0],
      comments: comments.rows,
    });
  } catch (err) {
    console.error('Get post error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 新增留言
router.post('/:id/comments', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ error: '請輸入留言內容' });
    }

    const result = await query(
      `INSERT INTO comments (post_id, author_id, content) VALUES ($1, $2, $3) RETURNING *`,
      [id, req.user!.id, content]
    );

    const comment = await query(
      `SELECT c.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
       FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = $1`,
      [result.rows[0].id]
    );

    // 建立通知：通知貼文作者有新留言
    const post = await query('SELECT author_id, title FROM posts WHERE id = $1', [id]);
    if (post.rows.length > 0 && post.rows[0].author_id !== req.user!.id) {
      const postTitle = post.rows[0].title;
      const snippet = content.length > 30 ? content.substring(0, 30) + '...' : content;
      await query(
        `INSERT INTO notifications (user_id, type, title, message, link, related_post_id, related_user_id)
         VALUES ($1, 'comment', $2, $3, $4, $5, $6)`,
        [
          post.rows[0].author_id,
          `${req.user!.name} 回覆了你的貼文`,
          `「${postTitle}」收到新留言：${snippet}`,
          `/community?post=${id}`,
          parseInt(id),
          req.user!.id,
        ]
      );
    }

    res.status(201).json(comment.rows[0]);
  } catch (err) {
    console.error('Create comment error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 編輯貼文 (作者本人)
router.patch('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;
    const { title, content } = req.body;

    const post = await query('SELECT author_id FROM posts WHERE id = $1', [id]);
    if (post.rows.length === 0) {
      return res.status(404).json({ error: '貼文不存在' });
    }

    if (post.rows[0].author_id !== user.id && user.role !== 'admin') {
      return res.status(403).json({ error: '無權編輯此貼文' });
    }

    const result = await query(
      `UPDATE posts SET title = COALESCE($1, title), content = COALESCE($2, content), updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [title || null, content || null, id]
    );

    const updated = await query(
      `SELECT p.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
       FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = $1`,
      [id]
    );

    res.json(updated.rows[0]);
  } catch (err) {
    console.error('Edit post error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 編輯留言 (作者本人)
router.patch('/comments/:commentId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { commentId } = req.params;
    const user = req.user!;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ error: '請輸入留言內容' });
    }

    const comment = await query('SELECT author_id FROM comments WHERE id = $1', [commentId]);
    if (comment.rows.length === 0) {
      return res.status(404).json({ error: '留言不存在' });
    }

    if (comment.rows[0].author_id !== user.id && user.role !== 'admin') {
      return res.status(403).json({ error: '無權編輯此留言' });
    }

    await query('UPDATE comments SET content = $1 WHERE id = $2', [content, commentId]);
    const updated = await query(
      `SELECT c.*, u.name as author_name, u.avatar_url as author_avatar, u.role as author_role
       FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = $1`,
      [commentId]
    );

    res.json(updated.rows[0]);
  } catch (err) {
    console.error('Edit comment error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 刪除貼文 (作者或管理員)
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;

    const post = await query('SELECT author_id FROM posts WHERE id = $1', [id]);
    if (post.rows.length === 0) {
      return res.status(404).json({ error: '貼文不存在' });
    }

    if (post.rows[0].author_id !== user.id && user.role !== 'admin' && user.role !== 'leader') {
      return res.status(403).json({ error: '無權刪除此貼文' });
    }

    await query('DELETE FROM posts WHERE id = $1', [id]);
    res.json({ message: '貼文已刪除' });
  } catch (err) {
    console.error('Delete post error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 置頂/取消置頂 (admin/leader)
router.patch('/:id/pin', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const result = await query(
      'UPDATE posts SET is_pinned = NOT is_pinned WHERE id = $1 RETURNING *',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '貼文不存在' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Pin post error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
