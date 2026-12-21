-- Tạo bảng mục tiêu học tập; không thay đổi dữ liệu hiện có.
USE datn_learning;
CREATE TABLE IF NOT EXISTS study_goals (
  student_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  daily_question_goal SMALLINT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_study_goals_student FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
