import { Router, Response } from 'express';
import { query } from '../config/database';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';

const router = Router();

// 取得活動列表
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user!;
    let result;

    if (user.role === 'admin') {
      result = await query(`
        SELECT a.*, u.name as created_by_name, g.name as group_name,
          (SELECT COUNT(*) FROM submissions s WHERE s.activity_id = a.id) as submission_count
        FROM activities a
        LEFT JOIN users u ON u.id = a.created_by
        LEFT JOIN groups g ON g.id = a.group_id
        ORDER BY a.created_at DESC
      `);
    } else {
      result = await query(`
        SELECT a.*, u.name as created_by_name, g.name as group_name,
          (SELECT COUNT(*) FROM submissions s WHERE s.activity_id = a.id) as submission_count
        FROM activities a
        LEFT JOIN users u ON u.id = a.created_by
        LEFT JOIN groups g ON g.id = a.group_id
        WHERE a.visibility = 'public'
          OR (a.visibility = 'group' AND (a.group_id = $1 OR $1 = ANY(a.visible_groups)))
        ORDER BY a.is_active DESC, a.created_at DESC
      `, [user.group_id]);
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Get activities error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得單一活動
router.get('/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const actResult = await query(`
      SELECT a.*, u.name as created_by_name, g.name as group_name
      FROM activities a
      LEFT JOIN users u ON u.id = a.created_by
      LEFT JOIN groups g ON g.id = a.group_id
      WHERE a.id = $1
    `, [id]);

    if (actResult.rows.length === 0) {
      return res.status(404).json({ error: '活動不存在' });
    }

    // 取得使用者的提交
    const mySubmission = await query(
      'SELECT * FROM submissions WHERE activity_id = $1 AND user_id = $2 ORDER BY submitted_at DESC LIMIT 1',
      [id, req.user!.id]
    );

    // 如果是教師/管理員，取得所有提交
    let allSubmissions = null;
    if (req.user!.role === 'admin' || req.user!.role === 'leader') {
      const subResult = await query(
        `SELECT s.*, u.name as user_name FROM submissions s
         JOIN users u ON u.id = s.user_id
         WHERE s.activity_id = $1 ORDER BY s.submitted_at DESC`,
        [id]
      );
      allSubmissions = subResult.rows;
    }

    res.json({
      ...actResult.rows[0],
      my_submission: mySubmission.rows[0] || null,
      submissions: allSubmissions,
    });
  } catch (err) {
    console.error('Get activity error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 建立活動 (admin/leader)
router.post('/', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { title, description, activityType, groupId, visibility, visibleGroups, dueDate, location } = req.body;
    const user = req.user!;

    if (!title) {
      return res.status(400).json({ error: '請輸入活動名稱' });
    }

    const targetGroupId = groupId || user.group_id;

    const result = await query(
      `INSERT INTO activities (title, description, activity_type, created_by, group_id, visibility, visible_groups, due_date, location)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [title, description || null, activityType || 'mission', user.id, targetGroupId,
       visibility || 'group', visibleGroups || (targetGroupId ? [targetGroupId] : []),
       dueDate || null, location || null]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Create activity error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 提交任務
router.post('/:id/submit', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { content, imageUrl } = req.body;

    if (!content) {
      return res.status(400).json({ error: '請輸入提交內容' });
    }

    const result = await query(
      `INSERT INTO submissions (activity_id, user_id, content, image_url)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, req.user!.id, content, imageUrl || null]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Submit error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 審核提交 (admin/leader)
router.patch('/submissions/:subId/review', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { subId } = req.params;
    const { status, feedback } = req.body;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: '無效的審核狀態' });
    }

    const result = await query(
      `UPDATE submissions SET status = $1, feedback = $2, reviewed_at = NOW()
       WHERE id = $3 RETURNING *`,
      [status, feedback || null, subId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '提交不存在' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Review submission error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 更新活動狀態
router.patch('/:id', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    const result = await query(
      'UPDATE activities SET is_active = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [isActive, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '活動不存在' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Update activity error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
