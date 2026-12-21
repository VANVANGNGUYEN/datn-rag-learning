-- Phiên bản sửa bài học đã công bố; không sửa dữ liệu bài hiện tại.
USE datn_learning;
CREATE TABLE IF NOT EXISTS lesson_revisions (
 revision_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 course_id BIGINT UNSIGNED NOT NULL,
 lesson_id BIGINT UNSIGNED NOT NULL,
 submitted_by BIGINT UNSIGNED NULL,
 reviewed_by BIGINT UNSIGNED NULL,
 proposed_title VARCHAR(180) NOT NULL,
 proposed_content LONGTEXT NULL,
 proposed_status ENUM('draft','published') NOT NULL,
 base_hash CHAR(64) NOT NULL,
 state ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
 review_note TEXT NULL,
 submitted_at DATETIME NOT NULL,
 reviewed_at DATETIME NULL,
 CONSTRAINT fk_lesson_revision_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_lesson_revision_lesson FOREIGN KEY(lesson_id) REFERENCES lessons(lesson_id) ON DELETE CASCADE,
 CONSTRAINT fk_lesson_revision_submitter FOREIGN KEY(submitted_by) REFERENCES users(user_id) ON DELETE SET NULL,
 CONSTRAINT fk_lesson_revision_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_lesson_revision_lesson(lesson_id,state),
 INDEX idx_lesson_revision_state(state,submitted_at)
) ENGINE=InnoDB;
