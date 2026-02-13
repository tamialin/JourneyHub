import pool from '../config/database';
import bcrypt from 'bcryptjs';

async function seed() {
  try {
    console.log('Seeding database...');

    // 建立旅行團組
    const groups = await pool.query(`
      INSERT INTO groups (name, description) VALUES
        ('歐洲探索團', '探索歐洲歷史文化與著名地標'),
        ('美國文化團', '體驗美國多元文化與科技發展'),
        ('日本體驗團', '深入日本傳統文化與現代生活')
      RETURNING id, name
    `);
    console.log('Groups created:', groups.rows.map(g => g.name));

    const [euroId, usaId, japanId] = groups.rows.map(g => g.id);

    // 建立加入碼
    await pool.query(`
      INSERT INTO join_codes (code, group_id, max_uses) VALUES
        ('EURO-7H2K9', $1, 30),
        ('USA-3M8P2', $2, 30),
        ('JPN-5R1T4', $3, 30)
    `, [euroId, usaId, japanId]);
    console.log('Join codes created: EURO-7H2K9, USA-3M8P2, JPN-5R1T4');

    // 建立管理員
    const adminHash = await bcrypt.hash('admin123', 10);
    const adminResult = await pool.query(`
      INSERT INTO users (email, password_hash, name, role, is_approved)
      VALUES ('admin@journeyhub.com', $1, '系統管理員', 'admin', true)
      RETURNING id
    `, [adminHash]);
    const adminId = adminResult.rows[0].id;

    // 建立教師
    const teacherHash = await bcrypt.hash('teacher123', 10);
    const euroTeacher = await pool.query(`
      INSERT INTO users (email, password_hash, name, role, group_id, is_approved)
      VALUES ('euro.teacher@journeyhub.com', $1, '王老師', 'leader', $2, true)
      RETURNING id
    `, [teacherHash, euroId]);

    const usaTeacher = await pool.query(`
      INSERT INTO users (email, password_hash, name, role, group_id, is_approved)
      VALUES ('usa.teacher@journeyhub.com', $1, '李老師', 'leader', $2, true)
      RETURNING id
    `, [teacherHash, usaId]);

    // 建立測試學生
    const studentHash = await bcrypt.hash('student123', 10);
    await pool.query(`
      INSERT INTO users (email, password_hash, name, role, group_id, is_approved) VALUES
        ('student1@test.com', $1, '陳小明', 'student', $2, true),
        ('student2@test.com', $1, '林小華', 'student', $2, true),
        ('student3@test.com', $1, '張大偉', 'student', $3, true)
    `, [studentHash, euroId, usaId]);

    // 建立範例貼文
    await pool.query(`
      INSERT INTO posts (author_id, title, content, visibility, visible_groups) VALUES
        ($1, '歡迎來到歐洲探索團！', '大家好！歡迎加入我們的歐洲探索團。在這趟旅程中，我們將一起學習歐洲的歷史、文化和語言。請大家踴躍參與討論！', 'group', ARRAY[$2]::integer[]),
        ($3, '美國文化之旅即將啟程', '各位同學好！我們的美國文化之旅即將開始。請大家準備好你們的好奇心，我們將探索矽谷、紐約和華盛頓特區！', 'group', ARRAY[$4]::integer[]),
        ($1, '旅行安全須知', '所有同學請注意：出發前請確認護照有效期、保險資料，並下載離線地圖。有任何問題請在此留言。', 'public', '{}'::integer[])
    `, [euroTeacher.rows[0].id, euroId, usaTeacher.rows[0].id, usaId]);

    // 建立歐洲單字集
    const euroVocab = await pool.query(`
      INSERT INTO vocabulary_sets (title, description, group_id, created_by, category)
      VALUES ('歐洲地標單字', '歐洲著名地標相關英文單字', $1, $2, 'landmarks')
      RETURNING id
    `, [euroId, euroTeacher.rows[0].id]);

    await pool.query(`
      INSERT INTO vocabulary_words (set_id, word, translation, pronunciation, example_sentence, sort_order) VALUES
        ($1, 'Cathedral', '大教堂', '/kəˈθiːdrəl/', 'The cathedral was built in the 13th century.', 1),
        ($1, 'Monument', '紀念碑', '/ˈmɒnjʊmənt/', 'We visited the monument in the city center.', 2),
        ($1, 'Renaissance', '文藝復興', '/rɪˈneɪsəns/', 'Florence is known as the birthplace of the Renaissance.', 3),
        ($1, 'Architecture', '建築', '/ˈɑːrkɪtektʃər/', 'European architecture is diverse and beautiful.', 4),
        ($1, 'Heritage', '遺產', '/ˈherɪtɪdʒ/', 'This site is a UNESCO World Heritage Site.', 5),
        ($1, 'Gallery', '畫廊/美術館', '/ˈɡæləri/', 'The Louvre is the most visited art gallery in the world.', 6),
        ($1, 'Fortress', '堡壘', '/ˈfɔːrtrəs/', 'The ancient fortress overlooks the entire valley.', 7),
        ($1, 'Sculpture', '雕塑', '/ˈskʌlptʃər/', 'Michelangelo created the famous sculpture of David.', 8)
    `, [euroVocab.rows[0].id]);

    // 建立美國單字集
    const usaVocab = await pool.query(`
      INSERT INTO vocabulary_sets (title, description, group_id, created_by, category)
      VALUES ('美國文化單字', '美國文化與日常生活英文單字', $1, $2, 'culture')
      RETURNING id
    `, [usaId, usaTeacher.rows[0].id]);

    await pool.query(`
      INSERT INTO vocabulary_words (set_id, word, translation, pronunciation, example_sentence, sort_order) VALUES
        ($1, 'Democracy', '民主', '/dɪˈmɒkrəsi/', 'The United States is a representative democracy.', 1),
        ($1, 'Liberty', '自由', '/ˈlɪbərti/', 'The Statue of Liberty is a symbol of freedom.', 2),
        ($1, 'Innovation', '創新', '/ˌɪnəˈveɪʃən/', 'Silicon Valley is the center of technological innovation.', 3),
        ($1, 'Diversity', '多元性', '/daɪˈvɜːrsəti/', 'America is celebrated for its cultural diversity.', 4),
        ($1, 'Constitution', '憲法', '/ˌkɒnstɪˈtjuːʃən/', 'The Constitution was signed in 1787.', 5),
        ($1, 'Skyscraper', '摩天大樓', '/ˈskaɪskreɪpər/', 'New York is famous for its skyscrapers.', 6)
    `, [usaVocab.rows[0].id]);

    // 建立活動
    await pool.query(`
      INSERT INTO activities (title, description, activity_type, created_by, group_id, location) VALUES
        ('巴黎鐵塔打卡任務', '前往巴黎鐵塔並拍照打卡，用英文寫下你的感想（至少50字）', 'checkin', $1, $2, '巴黎鐵塔, Paris, France'),
        ('羅浮宮導覽任務', '在羅浮宮中找到蒙娜麗莎，並用英文描述這幅畫', 'mission', $1, $2, '羅浮宮, Paris, France'),
        ('自由女神探索', '參觀自由女神像，用英文寫一篇短文介紹其歷史意義', 'mission', $3, $4, 'Statue of Liberty, New York, USA')
    `, [euroTeacher.rows[0].id, euroId, usaTeacher.rows[0].id, usaId]);

    console.log('Seed completed successfully!');
    console.log('\n--- 測試帳號 ---');
    console.log('管理員: admin@journeyhub.com / admin123');
    console.log('歐洲教師: euro.teacher@journeyhub.com / teacher123');
    console.log('美國教師: usa.teacher@journeyhub.com / teacher123');
    console.log('學生1(歐洲): student1@test.com / student123');
    console.log('學生2(歐洲): student2@test.com / student123');
    console.log('學生3(美國): student3@test.com / student123');
    console.log('\n--- 加入碼 ---');
    console.log('歐洲團: EURO-7H2K9');
    console.log('美國團: USA-3M8P2');
    console.log('日本團: JPN-5R1T4');
  } catch (err) {
    console.error('Seed failed:', err);
  } finally {
    await pool.end();
  }
}

seed();
