function clamp(value, minimum = 0, maximum = 1) {
  return Math.max(minimum, Math.min(maximum, Number(value) || 0));
}

function getClassification(score) {
  if (score < 50) return "urgent_review";
  if (score < 70) return "reinforce";
  if (score < 85) return "achieved";
  return "mastered";
}

function difficultyWeight(difficulty) {
  return { easy: 1, medium: 1.5, hard: 2 }[difficulty] || 1;
}

async function recalculateMastery(connection, studentId, courseId) {
  const [[tableInfo]] = await connection.execute(
    "SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'practice_answers'"
  );
  const [topicRows] = await connection.execute(
    `SELECT topic_id AS topicId FROM topics WHERE course_id = ? ORDER BY sort_order`,
    [courseId]
  );

  for (const topic of topicRows) {
    const [answerRows] = await connection.execute(
      `SELECT aa.is_correct AS isCorrect, aa.answered_at AS answeredAt,
              qb.difficulty, qa.attempt_id AS attemptId, qb.question_id AS questionId
       FROM attempt_answers aa
       JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id AND qa.status = 'graded'
       JOIN question_bank qb ON qb.question_id = aa.question_id
       JOIN quizzes q ON q.quiz_id = qa.quiz_id AND q.course_id = ?
       WHERE qa.student_id = ? AND qb.topic_id = ?
       ORDER BY aa.answered_at DESC, aa.answer_id DESC`,
      [courseId, studentId, topic.topicId]
    );

    if (Number(tableInfo.count)) {
      const [practiceRows] = await connection.execute(
        `SELECT pa.is_correct AS isCorrect, pa.answered_at AS answeredAt, qb.difficulty,
                CONCAT('practice-', pa.practice_answer_id) AS attemptId, qb.question_id AS questionId
         FROM practice_answers pa JOIN question_bank qb ON qb.question_id = pa.question_id
         WHERE pa.student_id = ? AND qb.topic_id = ?`, [studentId, topic.topicId]
      );
      answerRows.push(...practiceRows);
      answerRows.sort((a, b) => new Date(b.answeredAt) - new Date(a.answeredAt));
    }

    const totalAnswers = answerRows.length;
    const correctAnswers = answerRows.filter(row => Number(row.isCorrect) === 1).length;
    const accuracy = totalAnswers ? correctAnswers / totalAnswers : 0;
    const weightedTotal = answerRows.reduce((sum, row) => sum + difficultyWeight(row.difficulty), 0);
    const weightedCorrect = answerRows.reduce(
      (sum, row) => sum + (Number(row.isCorrect) === 1 ? difficultyWeight(row.difficulty) : 0),
      0
    );
    const difficulty = weightedTotal ? weightedCorrect / weightedTotal : 0;
    const wrongCounts = new Map();
    for (const row of answerRows) {
      if (Number(row.isCorrect) === 0) wrongCounts.set(row.questionId, (wrongCounts.get(row.questionId) || 0) + 1);
    }
    const repeatedErrors = [...wrongCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0);
    const repetition = totalAnswers ? clamp(1 - repeatedErrors / 3) : 0;
    const attempts = new Map();
    for (const row of answerRows) {
      if (!attempts.has(row.attemptId)) attempts.set(row.attemptId, []);
      attempts.get(row.attemptId).push(Number(row.isCorrect));
    }
    const recentAttempts = [...attempts.values()].slice(0, 3);
    const weights = [0.6, 0.3, 0.1];
    const weightSum = weights.slice(0, recentAttempts.length).reduce((sum, value) => sum + value, 0);
    const history = weightSum ? recentAttempts.reduce((sum, answers, index) => sum + weights[index] * answers.reduce((a, b) => a + b, 0) / answers.length, 0) / weightSum : 0;

    let time = 0;
    const [[latestLesson]] = await connection.execute(
      `SELECT MAX(lp.last_accessed_at) AS lastAccessedAt FROM learning_progress lp
       JOIN lessons l ON l.lesson_id = lp.lesson_id WHERE lp.student_id = ? AND l.topic_id = ?`,
      [studentId, topic.topicId]
    );
    const dates = [answerRows[0]?.answeredAt, latestLesson.lastAccessedAt].filter(Boolean).map(value => new Date(value).getTime());
    if (dates.length && totalAnswers) {
      const days = Math.max(0, (Date.now() - Math.max(...dates)) / 86400000);
      time = clamp(1 - days / 30);
    }

    const score = Math.round((accuracy * 45 + difficulty * 20 + repetition * 15 + history * 10 + time * 10) * 100) / 100;
    await connection.execute(
      `INSERT INTO topic_mastery
         (student_id, topic_id, accuracy_component, difficulty_component, repetition_component,
          history_component, time_component, mastery_score, classification, calculated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE
         accuracy_component = VALUES(accuracy_component),
         difficulty_component = VALUES(difficulty_component),
         repetition_component = VALUES(repetition_component),
         history_component = VALUES(history_component),
         time_component = VALUES(time_component),
         mastery_score = VALUES(mastery_score),
         classification = VALUES(classification),
         calculated_at = UTC_TIMESTAMP()`,
      [studentId, topic.topicId, accuracy, difficulty, repetition, history, time, score, getClassification(score)]
    );
  }
}

async function refreshStudentMastery(pool, studentId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [courses] = await connection.execute("SELECT course_id FROM enrollments WHERE student_id = ? AND status = 'active'", [studentId]);
    for (const course of courses) await recalculateMastery(connection, studentId, course.course_id);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { recalculateMastery, refreshStudentMastery };
