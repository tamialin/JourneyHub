import { Router, Response } from 'express';
import { query } from '../config/database';
import { authenticate, AuthRequest, requireRole } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// 取得遊戲房間列表
router.get('/rooms', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user!;
    let result;

    if (user.role === 'admin') {
      result = await query(`
        SELECT gr.*, u.name as host_name, g.name as group_name
        FROM game_rooms gr
        JOIN users u ON u.id = gr.host_id
        LEFT JOIN groups g ON g.id = gr.group_id
        ORDER BY gr.created_at DESC
      `);
    } else {
      result = await query(`
        SELECT gr.*, u.name as host_name, g.name as group_name
        FROM game_rooms gr
        JOIN users u ON u.id = gr.host_id
        LEFT JOIN groups g ON g.id = gr.group_id
        WHERE gr.group_id = $1
        ORDER BY gr.created_at DESC
      `, [user.group_id]);
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Get rooms error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 建立遊戲房間 (admin/leader)
router.post('/rooms', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { title, groupId, gameType, questions } = req.body;
    const user = req.user!;

    if (!title) {
      return res.status(400).json({ error: '請輸入房間名稱' });
    }

    const roomCode = uuidv4().substring(0, 6).toUpperCase();
    const targetGroupId = groupId || user.group_id;

    const roomResult = await query(
      `INSERT INTO game_rooms (title, host_id, group_id, game_type, room_code)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [title, user.id, targetGroupId, gameType || 'multiple_choice', roomCode]
    );

    const roomId = roomResult.rows[0].id;

    // 建立題目
    if (questions && Array.isArray(questions)) {
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        await query(
          `INSERT INTO game_questions (room_id, question_text, question_type, options, correct_answer, points, time_limit, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [roomId, q.questionText, q.questionType || 'multiple_choice',
           JSON.stringify(q.options || []), q.correctAnswer, q.points || 10, q.timeLimit || 30, i + 1]
        );
      }
    }

    res.status(201).json(roomResult.rows[0]);
  } catch (err) {
    console.error('Create room error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 透過房間代碼加入
router.get('/rooms/join/:code', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.params;

    const result = await query(`
      SELECT gr.*, u.name as host_name,
        (SELECT json_agg(gq ORDER BY gq.sort_order) FROM game_questions gq WHERE gq.room_id = gr.id) as questions
      FROM game_rooms gr
      JOIN users u ON u.id = gr.host_id
      WHERE gr.room_code = $1
    `, [code.toUpperCase()]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '找不到此遊戲房間' });
    }

    const room = result.rows[0];
    if (room.status === 'finished') {
      return res.status(400).json({ error: '此遊戲已結束' });
    }

    res.json(room);
  } catch (err) {
    console.error('Join room error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得房間詳情 (含題目)
router.get('/rooms/:id', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const roomResult = await query(`
      SELECT gr.*, u.name as host_name, g.name as group_name
      FROM game_rooms gr
      JOIN users u ON u.id = gr.host_id
      LEFT JOIN groups g ON g.id = gr.group_id
      WHERE gr.id = $1
    `, [id]);

    if (roomResult.rows.length === 0) {
      return res.status(404).json({ error: '房間不存在' });
    }

    const questions = await query(
      'SELECT * FROM game_questions WHERE room_id = $1 ORDER BY sort_order',
      [id]
    );

    // 取得排行榜
    const leaderboard = await query(`
      SELECT u.name, u.avatar_url, SUM(ga.points_earned) as total_points,
        COUNT(CASE WHEN ga.is_correct THEN 1 END) as correct_count,
        COUNT(ga.id) as answer_count
      FROM game_answers ga
      JOIN users u ON u.id = ga.user_id
      WHERE ga.room_id = $1
      GROUP BY u.id, u.name, u.avatar_url
      ORDER BY total_points DESC
    `, [id]);

    res.json({
      ...roomResult.rows[0],
      questions: questions.rows,
      leaderboard: leaderboard.rows,
    });
  } catch (err) {
    console.error('Get room error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 提交答案
router.post('/rooms/:roomId/answer', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { roomId } = req.params;
    const { questionId, answer, responseTimeMs } = req.body;

    // 取得正確答案
    const qResult = await query(
      'SELECT * FROM game_questions WHERE id = $1 AND room_id = $2',
      [questionId, roomId]
    );

    if (qResult.rows.length === 0) {
      return res.status(404).json({ error: '題目不存在' });
    }

    const question = qResult.rows[0];
    const isCorrect = answer.toString().toLowerCase().trim() === question.correct_answer.toLowerCase().trim();

    // 依據回答速度給分 (越快分數越高)
    let pointsEarned = 0;
    if (isCorrect) {
      const timeBonus = Math.max(0, question.time_limit * 1000 - (responseTimeMs || 0));
      pointsEarned = question.points + Math.floor(timeBonus / 100);
    }

    const result = await query(
      `INSERT INTO game_answers (room_id, question_id, user_id, answer, is_correct, points_earned, response_time_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [roomId, questionId, req.user!.id, answer, isCorrect, pointsEarned, responseTimeMs || 0]
    );

    res.status(201).json({
      ...result.rows[0],
      correct_answer: question.correct_answer,
    });
  } catch (err) {
    console.error('Submit answer error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 更新房間狀態
router.patch('/rooms/:id/status', authenticate, requireRole('admin', 'leader'), async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const updates: any = { status };
    if (status === 'finished') {
      const result = await query(
        'UPDATE game_rooms SET status = $1, ended_at = NOW() WHERE id = $2 RETURNING *',
        [status, id]
      );
      return res.json(result.rows[0]);
    }

    const result = await query(
      'UPDATE game_rooms SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '房間不存在' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Update room status error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
