-- Bổ sung lịch sử chấm, không thay đổi các bài nộp hiện có.
USE datn_learning;
CREATE TABLE IF NOT EXISTS assignment_grade_history (
 grade_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 submission_id BIGINT UNSIGNED NOT NULL,
 graded_by BIGINT UNSIGNED NULL,
 score DECIMAL(7,2) NOT NULL,
 feedback TEXT NULL,
 graded_at DATETIME NOT NULL,
 CONSTRAINT fk_assignment_grade_submission FOREIGN KEY (submission_id) REFERENCES assignment_submissions(submission_id) ON DELETE CASCADE,
 CONSTRAINT fk_assignment_grade_user FOREIGN KEY (graded_by) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_assignment_grade_submission (submission_id,grade_id)
) ENGINE=InnoDB;
