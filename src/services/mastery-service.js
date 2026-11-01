function clamp(value, minimum = 0, maximum = 1) {
  return Math.max(minimum, Math.min(maximum, Number(value) || 0));
}

function getClassification(score) {
  if (score < 40) return "urgent_review";
  if (score < 60) return "reinforce";
  if (score < 80) return "achieved";
  return "mastered";
}

function difficultyWeight(difficulty) {
  return { easy: 0.6, medium: 0.8, hard: 1 }[difficulty] || 0.6;
}

async function recalculateMastery(connection, studentId, courseId) {
  const [topicRows] = await connection.execute(
    `SELECT topic_id AS topicId FROM topics WHERE course_id = ? ORDER BY sort_order`,
    [courseId]
  );

  for (const topic of topicRows) {
    const [answerRows] = await connection.execute(
      `SELECT aa.is_correct AS isCorrect, aa.answered_at AS answeredAt,
              qb.difficulty, qa.attempt_id AS attemptId
       FROM attempt_answers aa
       JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id AND qa.status = 'graded'
       JOIN question_bank qb ON qb.question_id = aa.question_id
       JOIN quizzes q ON q.quiz_id = qa.quiz_id AND q.course_id = ?
       WHERE qa.student_id = ? AND qb.topic_id = ?
       ORDER BY aa.answered_at DESC, aa.answer_id DESC`,
      [courseId, studentId, topic.topicId]
    );

    const totalAnswers = answerRows.length;
    const correctAnswers = answerRows.filter(row => Number(row.isCorrect) === 1).length;
    const accuracy = totalAnswers ? correctAnswers / totalAnswers : 0;
    const weightedTotal = answerRows.reduce((sum, row) => sum + difficultyWeight(row.difficulty), 0);
    const weightedCorrect = answerRows.reduce(
      (sum, row) => sum + (Number(row.isCorrect) === 1 ? difficultyWeight(row.difficulty) : 0),
      0
    );
    const difficulty = weightedTotal ? weightedCorrect / weightedTotal : 0;
    const attemptCount = new Set(answerRows.map(row => row.attemptId)).size;
    const repetition = clamp(attemptCount / 3);
    const recentAnswers = answerRows.slice(0, 3);
    const history = recentAnswers.length
      ? recentAnswers.filter(row => Number(row.isCorrect) === 1).length / recentAnswers.length
      : 0;

    let time = 0;
    if (answerRows[0]?.answeredAt) {
      const days = Math.max(0, (Date.now() - new Date(answerRows[0].answeredAt).getTime()) / 86400000);
      time = clamp(1 - days / 30);
    }

    const score = Math.round((accuracy * 60 + difficulty * 15 + repetition * 10 + history * 10 + time * 5) * 100) / 100;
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

module.exports = { recalculateMastery };
