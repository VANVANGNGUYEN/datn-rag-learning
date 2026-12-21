USE datn_learning;

CREATE TABLE IF NOT EXISTS javascript_practice_attempts (
  attempt_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  exercise_id VARCHAR(60) NOT NULL,
  code TEXT NOT NULL,
  passed_tests SMALLINT UNSIGNED NOT NULL,
  total_tests SMALLINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_javascript_attempt_student (student_id, created_at),
  CONSTRAINT fk_javascript_attempt_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
