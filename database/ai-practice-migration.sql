-- Lượt luyện tập AI riêng, không ảnh hưởng điểm kiểm tra chính thức.
USE datn_learning;
CREATE TABLE IF NOT EXISTS ai_practice_sessions (
 session_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 student_id BIGINT UNSIGNED NOT NULL,
 course_id BIGINT UNSIGNED NOT NULL,
 topic_id BIGINT UNSIGNED NOT NULL,
 difficulty ENUM('easy','medium','hard') NOT NULL,
 status ENUM('in_progress','submitted') NOT NULL DEFAULT 'in_progress',
 questions_json JSON NOT NULL,
 sources_json JSON NOT NULL,
 answers_json JSON NULL,
 correct_count SMALLINT UNSIGNED NULL,
 created_at DATETIME NOT NULL,
 submitted_at DATETIME NULL,
 CONSTRAINT fk_ai_practice_student FOREIGN KEY(student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 CONSTRAINT fk_ai_practice_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_ai_practice_topic FOREIGN KEY(topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
 INDEX idx_ai_practice_student(student_id,created_at),
 INDEX idx_ai_practice_topic(student_id,topic_id,created_at)
) ENGINE=InnoDB;
