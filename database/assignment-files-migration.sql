-- Tệp đính kèm của từng lần nộp bài. Các bài làm hiện có được giữ nguyên.
USE datn_learning;
CREATE TABLE IF NOT EXISTS assignment_submission_files (
 file_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 submission_id BIGINT UNSIGNED NOT NULL,
 stored_name CHAR(36) NOT NULL,
 original_name VARCHAR(180) NOT NULL,
 content_type VARCHAR(100) NOT NULL,
 file_size INT UNSIGNED NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_assignment_submission_file (submission_id),
 UNIQUE KEY uq_assignment_stored_name (stored_name),
 CONSTRAINT fk_assignment_file_submission FOREIGN KEY (submission_id)
  REFERENCES assignment_submissions(submission_id) ON DELETE CASCADE
) ENGINE=InnoDB;
