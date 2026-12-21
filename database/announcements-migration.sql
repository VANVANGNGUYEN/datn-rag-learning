-- Thông báo và trạng thái đã đọc.
USE datn_learning;
CREATE TABLE IF NOT EXISTS announcements (
 announcement_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 created_by BIGINT UNSIGNED NULL,
 title VARCHAR(180) NOT NULL,
 content TEXT NOT NULL,
 audience ENUM('all','role','course','user') NOT NULL,
 target_role ENUM('student','teacher','admin') NULL,
 target_course_id BIGINT UNSIGNED NULL,
 target_user_id BIGINT UNSIGNED NULL,
 status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
 created_at DATETIME NOT NULL,
 published_at DATETIME NULL,
 CONSTRAINT fk_announcement_creator FOREIGN KEY(created_by) REFERENCES users(user_id) ON DELETE SET NULL,
 CONSTRAINT fk_announcement_course FOREIGN KEY(target_course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_announcement_target FOREIGN KEY(target_user_id) REFERENCES users(user_id) ON DELETE CASCADE,
 INDEX idx_announcement_published(status,published_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS announcement_reads (
 announcement_id BIGINT UNSIGNED NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL,
 read_at DATETIME NOT NULL,
 PRIMARY KEY(announcement_id,user_id),
 CONSTRAINT fk_announcement_read_announcement FOREIGN KEY(announcement_id) REFERENCES announcements(announcement_id) ON DELETE CASCADE,
 CONSTRAINT fk_announcement_read_user FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
