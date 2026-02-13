import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/database';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// 註冊
router.post('/register', async (req, res: Response) => {
  try {
    const { email, password, name, joinCode } = req.body;

    if (!email || !password || !name || !joinCode) {
      return res.status(400).json({ error: '請填寫所有必填欄位' });
    }

    // 檢查 email 是否已存在
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: '此電子郵件已被註冊' });
    }

    // 驗證加入碼
    const codeResult = await query(
      `SELECT jc.*, g.name as group_name FROM join_codes jc
       JOIN groups g ON g.id = jc.group_id
       WHERE jc.code = $1 AND jc.is_active = true`,
      [joinCode.toUpperCase()]
    );

    if (codeResult.rows.length === 0) {
      return res.status(400).json({ error: '無效的加入碼' });
    }

    const joinCodeData = codeResult.rows[0];

    // 檢查是否過期
    if (joinCodeData.expires_at && new Date(joinCodeData.expires_at) < new Date()) {
      return res.status(400).json({ error: '此加入碼已過期' });
    }

    // 檢查使用次數
    if (joinCodeData.current_uses >= joinCodeData.max_uses) {
      return res.status(400).json({ error: '此加入碼已達使用上限' });
    }

    // 建立使用者
    const passwordHash = await bcrypt.hash(password, 10);
    const needsApproval = joinCodeData.requires_approval;

    const userResult = await query(
      `INSERT INTO users (email, password_hash, name, group_id, is_approved)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, name, role, group_id, is_approved`,
      [email, passwordHash, name, joinCodeData.group_id, !needsApproval]
    );

    // 更新加入碼使用次數
    await query(
      'UPDATE join_codes SET current_uses = current_uses + 1 WHERE id = $1',
      [joinCodeData.id]
    );

    const user = userResult.rows[0];

    if (needsApproval) {
      return res.status(201).json({
        message: '註冊成功！請等待管理員審核。',
        needsApproval: true,
      });
    }

    // 產生 JWT
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role, group_id: user.group_id },
      process.env.JWT_SECRET || 'secret',
      { expiresIn: '7d' as any }
    );

    res.status(201).json({
      message: '註冊成功！',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        group_id: user.group_id,
        group_name: joinCodeData.group_name,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 登入
router.post('/login', async (req, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: '請輸入電子郵件和密碼' });
    }

    const result = await query(
      `SELECT u.*, g.name as group_name FROM users u
       LEFT JOIN groups g ON g.id = u.group_id
       WHERE u.email = $1`,
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: '電子郵件或密碼錯誤' });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({ error: '此帳號已被停用' });
    }

    if (!user.is_approved) {
      return res.status(403).json({ error: '您的帳號尚在審核中，請耐心等候' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: '電子郵件或密碼錯誤' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role, group_id: user.group_id },
      process.env.JWT_SECRET || 'secret',
      { expiresIn: '7d' as any }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        group_id: user.group_id,
        group_name: user.group_name,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

// 取得目前使用者資料
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `SELECT u.id, u.email, u.name, u.avatar_url, u.role, u.group_id, g.name as group_name
       FROM users u LEFT JOIN groups g ON g.id = u.group_id
       WHERE u.id = $1`,
      [req.user!.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: '使用者不存在' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: '伺服器錯誤' });
  }
});

export default router;
