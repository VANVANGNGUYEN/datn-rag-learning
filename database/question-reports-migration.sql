USE datn_learning;
CREATE TABLE IF NOT EXISTS question_reports (
  report_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  question_snapshot TEXT NOT NULL,
  reason ENUM('answer','content','other') NOT NULL,
  details VARCHAR(1000) NOT NULL,
  status ENUM('open','reviewing','resolved') NOT NULL DEFAULT 'open',
  response_text VARCHAR(1000) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_question_reports_course (course_id, status, created_at),
  INDEX idx_question_reports_student (student_id, created_at),
  CONSTRAINT fk_report_course FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_report_question FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE SET NULL,
  CONSTRAINT fk_report_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
