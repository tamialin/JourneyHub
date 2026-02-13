import { Router, Response } from 'express';
import { query } from '../config/database';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// 取得所有群組 (admin only)
router.get('/', authenticate, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    const result = await query(`
      SELECT g.*, COUNT(u.id) as member_count
      FROM groups g
      LEFT JOIN users u ON u.group_id = g.id AND u.is_active = true
      GROUP BY g.id
      ORDER BY g.created_at DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Get groups error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得目前使用者的群組資訊
router.get('/my-group', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.group_id) {
      return res.status(404).json({ error: '您尚未加入任何群組' });
    }
    const result = await query(`
      SELECT g.*, COUNT(u.id) as member_count
      FROM groups g
      LEFT JOIN users u ON u.group_id = g.id AND u.is_active = true
      WHERE g.id = $1
      GROUP BY g.id
    `, [req.user!.group_id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '群組不存在' });
    }

    // 取得群組成員
    const members = await query(
      `SELECT id, name, avatar_url, role FROM users
       WHERE group_id = $1 AND is_active = true
       ORDER BY role DESC, name`,
      [req.user!.group_id]
    );

    res.json({
      ...result.rows[0],
      members: members.rows,
    });
  } catch (err) {
    console.error('Get my group error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 建立群組 (admin only)
router.post('/', authenticate, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  try {
    const { name, description, imageUrl } = req.body;
    if (!name) {
      return res.status(400).json({ error: '請輸入群組名稱' });
    }

    const result = await query(
      'INSERT INTO groups (name, description, image_url) VALUES ($1, $2, $3) RETURNING *',
      [name, description || null, imageUrl || null]
    );

    // 自動產生加入碼
    const code = `${name.substring(0, 4).toUpperCase()}-${uuidv4().substring(0, 5).toUpperCase()}`;
    await query(
      'INSERT INTO join_codes (code, group_id) VALUES ($1, $2)',
      [code, result.rows[0].id]
    );

    res.status(201).json({
      ...result.rows[0],
      join_code: code,
    });
  } catch (err) {
    console.error('Create group error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得群組的加入碼 (admin/leader)
router.get('/:groupId/codes', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { groupId } = req.params;
    const result = await query(
      'SELECT * FROM join_codes WHERE group_id = $1 ORDER BY created_at DESC',
      [groupId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Get codes error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 產生新加入碼 (admin/leader)
router.post('/:groupId/codes', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { groupId } = req.params;
    const { maxUses, expiresAt, requiresApproval } = req.body;

    const group = await query('SELECT name FROM groups WHERE id = $1', [groupId]);
    if (group.rows.length === 0) {
      return res.status(404).json({ error: '群組不存在' });
    }

    const prefix = group.rows[0].name.substring(0, 4).toUpperCase();
    const code = `${prefix}-${uuidv4().substring(0, 5).toUpperCase()}`;

    const result = await query(
      `INSERT INTO join_codes (code, group_id, max_uses, expires_at, requires_approval)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [code, groupId, maxUses || 50, expiresAt || null, requiresApproval || false]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Create code error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 切換加入碼狀態
router.patch('/codes/:codeId/toggle', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { codeId } = req.params;
    const result = await query(
      'UPDATE join_codes SET is_active = NOT is_active WHERE id = $1 RETURNING *',
      [codeId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '加入碼不存在' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Toggle code error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 審核待核准的使用者 (admin/leader)
router.get('/pending-users', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    let result;
    if (req.user!.role === 'admin') {
      result = await query(
        `SELECT u.id, u.email, u.name, u.group_id, g.name as group_name, u.created_at
         FROM users u LEFT JOIN groups g ON g.id = u.group_id
         WHERE u.is_approved = false ORDER BY u.created_at DESC`
      );
    } else {
      result = await query(
        `SELECT u.id, u.email, u.name, u.group_id, g.name as group_name, u.created_at
         FROM users u LEFT JOIN groups g ON g.id = u.group_id
         WHERE u.is_approved = false AND u.group_id = $1 ORDER BY u.created_at DESC`,
        [req.user!.group_id]
      );
    }
    res.json(result.rows);
  } catch (err) {
    console.error('Get pending users error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 核准使用者
router.patch('/approve-user/:userId', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const { approved } = req.body;

    if (approved) {
      await query('UPDATE users SET is_approved = true WHERE id = $1', [userId]);
      res.json({ message: '已核准使用者' });
    } else {
      await query('DELETE FROM users WHERE id = $1 AND is_approved = false', [userId]);
      res.json({ message: '已拒絕使用者' });
    }
  } catch (err) {
    console.error('Approve user error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
