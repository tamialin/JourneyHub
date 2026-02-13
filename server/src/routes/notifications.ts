import { Router, Response } from 'express';
import { query } from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// 取得通知列表
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `SELECT n.*, u.name as from_user_name
       FROM notifications n
       LEFT JOIN users u ON u.id = n.related_user_id
       WHERE n.user_id = $1
       ORDER BY n.created_at DESC
       LIMIT 50`,
      [req.user!.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Get notifications error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得未讀通知數量
router.get('/unread-count', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.user!.id]
    );
    res.json({ count: parseInt(result.rows[0].count) });
  } catch (err) {
    console.error('Get unread count error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 標記單一通知為已讀
router.patch('/:id/read', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await query(
      'UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    res.json({ message: '已標記為已讀' });
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 全部標記為已讀
router.patch('/read-all', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false',
      [req.user!.id]
    );
    res.json({ message: '已全部標記為已讀' });
  } catch (err) {
    console.error('Mark all read error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
