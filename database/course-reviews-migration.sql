-- Yêu cầu kiểm duyệt và ảnh chụp nội dung gửi duyệt.
USE datn_learning;
CREATE TABLE IF NOT EXISTS course_reviews (
  review_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id BIGINT UNSIGNED NOT NULL,
  submitted_by BIGINT UNSIGNED NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  submit_note TEXT NULL,
  review_note TEXT NULL,
  snapshot_json JSON NOT NULL,
  snapshot_hash CHAR(64) NOT NULL,
  submitted_at DATETIME NOT NULL,
  reviewed_at DATETIME NULL,
  CONSTRAINT fk_course_review_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_course_review_submitter FOREIGN KEY(submitted_by) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT fk_course_review_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL,
  INDEX idx_course_reviews_course(course_id,review_id),
  INDEX idx_course_reviews_status(status,submitted_at)
) ENGINE=InnoDB;
