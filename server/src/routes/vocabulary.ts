import { Router, Response } from 'express';
import { query } from '../config/database';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';

const router = Router();

// 取得單字集列表
router.get('/sets', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user!;
    let result;

    if (user.role === 'admin') {
      result = await query(`
        SELECT vs.*, u.name as created_by_name, g.name as group_name,
          (SELECT COUNT(*) FROM vocabulary_words vw WHERE vw.set_id = vs.id) as word_count
        FROM vocabulary_sets vs
        LEFT JOIN users u ON u.id = vs.created_by
        LEFT JOIN groups g ON g.id = vs.group_id
        ORDER BY vs.created_at DESC
      `);
    } else {
      result = await query(`
        SELECT vs.*, u.name as created_by_name, g.name as group_name,
          (SELECT COUNT(*) FROM vocabulary_words vw WHERE vw.set_id = vs.id) as word_count
        FROM vocabulary_sets vs
        LEFT JOIN users u ON u.id = vs.created_by
        LEFT JOIN groups g ON g.id = vs.group_id
        WHERE vs.visibility = 'public'
          OR (vs.visibility = 'group' AND (vs.group_id = $1 OR $1 = ANY(vs.visible_groups)))
        ORDER BY vs.created_at DESC
      `, [user.group_id]);
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Get vocab sets error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得單字集詳細 (含單字)
router.get('/sets/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const setResult = await query(
      `SELECT vs.*, u.name as created_by_name, g.name as group_name
       FROM vocabulary_sets vs
       LEFT JOIN users u ON u.id = vs.created_by
       LEFT JOIN groups g ON g.id = vs.group_id
       WHERE vs.id = $1`,
      [id]
    );

    if (setResult.rows.length === 0) {
      return res.status(404).json({ error: '單字集不存在' });
    }

    const words = await query(
      'SELECT * FROM vocabulary_words WHERE set_id = $1 ORDER BY sort_order',
      [id]
    );

    // 取得使用者的測驗紀錄
    const attempts = await query(
      `SELECT * FROM quiz_attempts WHERE user_id = $1 AND set_id = $2 ORDER BY completed_at DESC LIMIT 5`,
      [req.user!.id, id]
    );

    res.json({
      ...setResult.rows[0],
      words: words.rows,
      my_attempts: attempts.rows,
    });
  } catch (err) {
    console.error('Get vocab set error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 建立單字集 (admin/leader)
router.post('/sets', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { title, description, groupId, category, visibility, visibleGroups, words } = req.body;
    const user = req.user!;

    if (!title) {
      return res.status(400).json({ error: '請輸入單字集名稱' });
    }

    const targetGroupId = groupId || user.group_id;

    const setResult = await query(
      `INSERT INTO vocabulary_sets (title, description, group_id, created_by, category, visibility, visible_groups)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [title, description || null, targetGroupId, user.id, category || null,
       visibility || 'group', visibleGroups || (targetGroupId ? [targetGroupId] : [])]
    );

    // 如果有提供單字，一起建立
    if (words && Array.isArray(words) && words.length > 0) {
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        await query(
          `INSERT INTO vocabulary_words (set_id, word, translation, pronunciation, example_sentence, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [setResult.rows[0].id, w.word, w.translation, w.pronunciation || null, w.exampleSentence || null, i + 1]
        );
      }
    }

    res.status(201).json(setResult.rows[0]);
  } catch (err) {
    console.error('Create vocab set error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 新增單字到單字集
router.post('/sets/:id/words', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { word, translation, pronunciation, exampleSentence } = req.body;

    if (!word || !translation) {
      return res.status(400).json({ error: '請輸入單字和翻譯' });
    }

    const maxOrder = await query('SELECT MAX(sort_order) as max_order FROM vocabulary_words WHERE set_id = $1', [id]);
    const nextOrder = (maxOrder.rows[0].max_order || 0) + 1;

    const result = await query(
      `INSERT INTO vocabulary_words (set_id, word, translation, pronunciation, example_sentence, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [id, word, translation, pronunciation || null, exampleSentence || null, nextOrder]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Add word error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 提交測驗結果
router.post('/sets/:id/quiz', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { score, totalQuestions } = req.body;

    const result = await query(
      `INSERT INTO quiz_attempts (user_id, set_id, score, total_questions)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user!.id, id, score, totalQuestions]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Submit quiz error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得測驗排行榜
router.get('/sets/:id/leaderboard', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const result = await query(`
      SELECT u.name, u.avatar_url, MAX(qa.score) as best_score,
        COUNT(qa.id) as attempt_count,
        MAX(qa.completed_at) as last_attempt
      FROM quiz_attempts qa
      JOIN users u ON u.id = qa.user_id
      WHERE qa.set_id = $1
      GROUP BY u.id, u.name, u.avatar_url
      ORDER BY best_score DESC, last_attempt ASC
      LIMIT 20
    `, [id]);

    res.json(result.rows);
  } catch (err) {
    console.error('Get leaderboard error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
