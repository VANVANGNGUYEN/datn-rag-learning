-- Chạy một lần bằng tài khoản MySQL có quyền CREATE trên datn_learning.
-- Không xóa hoặc sửa dữ liệu hiện có.
USE datn_learning;

CREATE TABLE IF NOT EXISTS practice_answers (
  practice_answer_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  question_id BIGINT UNSIGNED NOT NULL,
  selected_option_id BIGINT UNSIGNED NOT NULL,
  is_correct BOOLEAN NOT NULL,
  answered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_practice_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_practice_question FOREIGN KEY (question_id) REFERENCES question_bank(question_id) ON DELETE RESTRICT,
  CONSTRAINT fk_practice_option FOREIGN KEY (selected_option_id) REFERENCES question_options(option_id) ON DELETE RESTRICT,
  INDEX idx_practice_student_question (student_id, question_id, answered_at)
) ENGINE=InnoDB;
