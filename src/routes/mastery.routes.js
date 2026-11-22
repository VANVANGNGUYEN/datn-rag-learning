const express = require("express");
const { pool } = require("../db");
const { allowRoles, requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../utils/http");
const { refreshStudentMastery } = require("../services/mastery-service");

const router = express.Router();
router.use(requireAuth, allowRoles("student"));

router.get("/", asyncHandler(async (request, response) => {
  await refreshStudentMastery(pool, request.user.userId);
  const [[tableInfo]] = await pool.execute("SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'practice_answers'");
  const [rows] = await pool.execute(
    `SELECT tm.topic_id AS topicId, t.title AS topicTitle, c.title AS courseTitle,
            tm.mastery_score AS masteryScore, tm.classification,
            ROUND(tm.accuracy_component * 100, 1) AS accuracyPercent,
            ROUND(tm.difficulty_component * 100, 1) AS difficultyPercent,
            ROUND(tm.repetition_component * 100, 1) AS repetitionPercent,
            tm.calculated_at AS calculatedAt
     FROM topic_mastery tm
     JOIN topics t ON t.topic_id = tm.topic_id
     JOIN courses c ON c.course_id = t.course_id
     JOIN enrollments e ON e.course_id = c.course_id
     WHERE tm.student_id = ? AND e.student_id = ? AND e.status = 'active'
       AND (EXISTS (SELECT 1 FROM attempt_answers aa
                   JOIN quiz_attempts qa ON qa.attempt_id = aa.attempt_id
                   JOIN question_bank qb ON qb.question_id = aa.question_id
                   WHERE qa.student_id = tm.student_id AND qa.status = 'graded' AND qb.topic_id = tm.topic_id)
       ${Number(tableInfo.count) ? "OR EXISTS (SELECT 1 FROM practice_answers pa JOIN question_bank pq ON pq.question_id = pa.question_id WHERE pa.student_id = tm.student_id AND pq.topic_id = tm.topic_id)" : ""})
     ORDER BY tm.mastery_score ASC, t.sort_order`,
    [request.user.userId, request.user.userId]
  );
  response.json({ mastery: rows });
}));

module.exports = router;
